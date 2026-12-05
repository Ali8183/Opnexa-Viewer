export function formatHexRows(content: Uint8Array, maxBytes = 64 * 1024, baseOffset = 0): string[] {
  const rows: string[] = []
  const visibleContent = content.subarray(0, maxBytes)

  for (let offset = 0; offset < visibleContent.length; offset += 16) {
    const bytes = visibleContent.slice(offset, offset + 16)
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(bytes, (byte) =>
      byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'
    ).join('')
    const displayOffset = (baseOffset + offset).toString(16).padStart(8, '0')

    rows.push(`${displayOffset} | ${hex.padEnd(47, ' ')} | ${ascii}`)
  }

  return rows
}
