declare module 'js-yaml' {
  export interface DumpOptions {
    indent?: number
    noRefs?: boolean
    lineWidth?: number
    sortKeys?: boolean
  }

  export interface LoadOptions {
    filename?: string
    schema?: unknown
  }

  export const JSON_SCHEMA: unknown
  export function load(str: string, opts?: LoadOptions): unknown
  export function loadAll(
    str: string,
    iterator?: (doc: unknown) => void,
    opts?: LoadOptions
  ): unknown[]
  export function dump(obj: unknown, opts?: DumpOptions): string
}
