import iconv from 'iconv-lite'

export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8 BOM' }
  }

  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: iconv.decode(Buffer.from(bytes.subarray(2)), 'utf16-le'), encoding: 'UTF-16 LE' }
  }

  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const littleEndian = new Uint8Array(bytes.length - 2)
    for (let index = 2; index + 1 < bytes.length; index += 2) {
      littleEndian[index - 2] = bytes[index + 1]
      littleEndian[index - 1] = bytes[index]
    }
    return {
      text: iconv.decode(Buffer.from(littleEndian), 'utf16-le'),
      encoding: 'UTF-16 BE'
    }
  }

  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' }
  } catch {
    return {
      text: iconv.decode(Buffer.from(bytes), 'windows-1254'),
      encoding: 'Windows-1254'
    }
  }
}
