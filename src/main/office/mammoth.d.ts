declare module 'mammoth' {
  export function convertToHtml(input: { path: string }): Promise<{
    value: string
    messages: Array<{ type: string; message: string }>
  }>
}
