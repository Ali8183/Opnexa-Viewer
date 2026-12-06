declare module 'jsfive' {
  export class Group {
    name: string
    keys: string[]
    attrs: Record<string, unknown>
    get(key: string): Group | Dataset
  }

  export class Dataset {
    name: string
    shape: number[]
    dtype: string
    size: number
    attrs: Record<string, unknown>
    value: unknown
  }

  export class File extends Group {
    filename: string
    constructor(fh: ArrayBuffer, filename?: string)
  }
}
