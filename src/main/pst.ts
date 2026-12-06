import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { PSTFile, PSTFolder, PSTMessage } from 'pst-extractor'
import type {
  PstAttachmentInfo,
  PstDocument,
  PstFolderNode,
  PstMessageDetail,
  PstMessageSummary
} from '../shared/types'

const MAX_PST_FOLDERS = 500
const MAX_PST_MESSAGES_PER_FOLDER = 500
const MAX_PST_BODY_CHARS = 512 * 1024

function formatPstDate(date: Date | null): string | null {
  if (!date || Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

function getFileTypeLabel(fileType: number): string {
  if (fileType === PSTFile.PST_TYPE_ANSI || fileType === PSTFile.PST_TYPE_ANSI_2) {
    return 'ANSI (32-bit PST)'
  }
  if (fileType === PSTFile.PST_TYPE_UNICODE) {
    return 'Unicode (64-bit PST)'
  }
  if (fileType === PSTFile.PST_TYPE_2013_UNICODE) {
    return 'Unicode 2013+ (OST/PST)'
  }
  return `Bilinmeyen (${fileType})`
}

function getSubFoldersSafe(folder: PSTFolder): PSTFolder[] {
  try {
    return folder.getSubFolders()
  } catch {
    return []
  }
}

function buildFolderTree(
  folder: PSTFolder,
  state: { count: number; truncated: boolean; firstNonEmptyFolderId: string | null }
): PstFolderNode | null {
  if (state.count >= MAX_PST_FOLDERS) {
    state.truncated = true
    return null
  }
  state.count += 1
  const id = folder.descriptorNodeId.toString()
  const emailCount = Math.max(0, folder.contentCount || 0)
  if (!state.firstNonEmptyFolderId && emailCount > 0) {
    state.firstNonEmptyFolderId = id
  }

  const children: PstFolderNode[] = []
  for (const child of getSubFoldersSafe(folder)) {
    const childNode = buildFolderTree(child, state)
    if (childNode) children.push(childNode)
  }

  return {
    id,
    name: folder.displayName || '(Kök Klasör)',
    emailCount,
    unreadCount: Math.max(0, folder.unreadCount || 0),
    children
  }
}

function findFolderById(
  folder: PSTFolder,
  targetId: string,
  visited = { count: 0 }
): PSTFolder | null {
  if (visited.count >= MAX_PST_FOLDERS) return null
  visited.count += 1
  if (folder.descriptorNodeId.toString() === targetId) return folder

  for (const child of getSubFoldersSafe(folder)) {
    const found = findFolderById(child, targetId, visited)
    if (found) return found
  }
  return null
}

function extractFolderMessages(folder: PSTFolder): PstMessageSummary[] {
  const summaries: PstMessageSummary[] = []
  folder.moveChildCursorTo(0)
  for (let i = 0; i < MAX_PST_MESSAGES_PER_FOLDER; i += 1) {
    const child = folder.getNextChild()
    if (!child) break
    if (!(child instanceof PSTMessage)) continue

    const sender =
      child.senderName && child.senderEmailAddress && child.senderName !== child.senderEmailAddress
        ? `${child.senderName} <${child.senderEmailAddress}>`
        : child.senderName || child.senderEmailAddress || '—'

    summaries.push({
      id: child.descriptorNodeId.toString(),
      subject: child.subject || '(Konu yok)',
      sender,
      sentAt: formatPstDate(child.clientSubmitTime ?? child.messageDeliveryTime),
      hasAttachments: child.numberOfAttachments > 0,
      sizeBytes: child.messageSize ? child.messageSize.toNumber() : 0
    })
  }
  return summaries
}

function extractMessageDetail(message: PSTMessage): PstMessageDetail {
  const sender =
    message.senderName &&
    message.senderEmailAddress &&
    message.senderName !== message.senderEmailAddress
      ? `${message.senderName} <${message.senderEmailAddress}>`
      : message.senderName || message.senderEmailAddress || '—'

  const recipientList: string[] = []
  const recipientTotal = Math.min(message.numberOfRecipients || 0, 100)
  for (let i = 0; i < recipientTotal; i += 1) {
    const recipient = message.getRecipient(i)
    if (!recipient) continue
    const addr = recipient.smtpAddress || recipient.emailAddress || recipient.displayName
    if (addr) recipientList.push(addr)
  }

  const attachments: PstAttachmentInfo[] = []
  const attachmentTotal = Math.min(message.numberOfAttachments || 0, 100)
  for (let i = 0; i < attachmentTotal; i += 1) {
    try {
      const attachment = message.getAttachment(i)
      attachments.push({
        name: attachment.longFilename || attachment.filename || `ek-${i + 1}`,
        mimeType: attachment.mimeTag || 'application/octet-stream',
        sizeBytes: Math.max(0, attachment.filesize || attachment.size || 0)
      })
    } catch {
      attachments.push({
        name: `ek-${i + 1}`,
        mimeType: 'application/octet-stream',
        sizeBytes: 0
      })
    }
  }

  const rawText = message.body || ''
  const rawHtml = message.bodyHTML || ''

  return {
    id: message.descriptorNodeId.toString(),
    subject: message.subject || '(Konu yok)',
    sender,
    recipients: message.displayTo || recipientList.join('; ') || '—',
    cc: message.displayCC || '',
    sentAt: formatPstDate(message.clientSubmitTime ?? message.messageDeliveryTime),
    bodyText: rawText ? rawText.slice(0, MAX_PST_BODY_CHARS) : null,
    bodyHtml: rawHtml ? rawHtml.slice(0, MAX_PST_BODY_CHARS) : null,
    attachments
  }
}

function findMessageById(
  folder: PSTFolder,
  messageId: string,
  visited = { folders: 0 }
): PSTMessage | null {
  if (visited.folders >= MAX_PST_FOLDERS) return null
  visited.folders += 1

  folder.moveChildCursorTo(0)
  for (let i = 0; i < MAX_PST_MESSAGES_PER_FOLDER; i += 1) {
    const child = folder.getNextChild()
    if (!child) break
    if (child instanceof PSTMessage && child.descriptorNodeId.toString() === messageId) {
      return child
    }
  }

  for (const child of getSubFoldersSafe(folder)) {
    const found = findMessageById(child, messageId, visited)
    if (found) return found
  }
  return null
}

export async function openPstFile(filePath: string): Promise<PstDocument> {
  await stat(filePath)
  const format = extname(filePath).slice(1).toLowerCase() === 'ost' ? 'OST' : 'PST'
  let pstFile: PSTFile | null = null
  try {
    pstFile = new PSTFile(filePath)
    const rootFolder = pstFile.getRootFolder()
    const state = {
      count: 0,
      truncated: false,
      firstNonEmptyFolderId: null as string | null
    }
    const rootTree = buildFolderTree(rootFolder, state)
    const folders = rootTree ? [rootTree] : []
    const initialFolderId = state.firstNonEmptyFolderId ?? rootTree?.id ?? null

    let initialMessages: PstMessageSummary[] = []
    if (initialFolderId) {
      const targetFolder = findFolderById(rootFolder, initialFolderId)
      if (targetFolder) {
        initialMessages = extractFolderMessages(targetFolder)
      }
    }

    const warnings: string[] = []
    if (state.truncated) {
      warnings.push(`Klasör sınırı (${MAX_PST_FOLDERS}) nedeniyle ağaç kısaltıldı.`)
    }
    if (initialMessages.length >= MAX_PST_MESSAGES_PER_FOLDER) {
      warnings.push(`İlk ${MAX_PST_MESSAGES_PER_FOLDER} ileti listeleniyor.`)
    }

    return {
      kind: 'pst',
      format,
      fileTypeLabel: getFileTypeLabel(pstFile.pstFileType),
      rootName: rootFolder.displayName || 'Outlook Arşivi',
      folders,
      initialFolderId,
      initialMessages,
      truncated: state.truncated || initialMessages.length >= MAX_PST_MESSAGES_PER_FOLDER,
      warnings
    }
  } catch (error) {
    throw new Error(
      `${format} dosyası açılamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    try {
      pstFile?.close()
    } catch {
      // Zaten kapalı dosya tanıtıcısını yoksay
    }
  }
}

export async function readPstFolder(
  filePath: string,
  rawFolderId: unknown
): Promise<PstMessageSummary[]> {
  if (typeof rawFolderId !== 'string' || !/^\d+$/.test(rawFolderId)) {
    throw new TypeError('PST klasör kimliği geçersiz.')
  }
  let pstFile: PSTFile | null = null
  try {
    pstFile = new PSTFile(filePath)
    const folder = findFolderById(pstFile.getRootFolder(), rawFolderId)
    if (!folder) {
      throw new Error('Seçilen PST klasörü bulunamadı.')
    }
    return extractFolderMessages(folder)
  } catch (error) {
    if (error instanceof TypeError) throw error
    throw new Error(
      `PST klasörü okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    try {
      pstFile?.close()
    } catch {
      // Yoksay
    }
  }
}

export async function readPstMessage(
  filePath: string,
  rawMessageId: unknown
): Promise<PstMessageDetail> {
  if (typeof rawMessageId !== 'string' || !/^\d+$/.test(rawMessageId)) {
    throw new TypeError('PST ileti kimliği geçersiz.')
  }
  let pstFile: PSTFile | null = null
  try {
    pstFile = new PSTFile(filePath)
    const message = findMessageById(pstFile.getRootFolder(), rawMessageId)
    if (!message) {
      throw new Error('Seçilen PST iletisi bulunamadı.')
    }
    return extractMessageDetail(message)
  } catch (error) {
    if (error instanceof TypeError) throw error
    throw new Error(
      `PST iletisi okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    try {
      pstFile?.close()
    } catch {
      // Yoksay
    }
  }
}
