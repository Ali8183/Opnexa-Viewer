declare module 'occt-import-js' {
  export interface OcctMeshData {
    name?: string
    color?: [number, number, number]
    attributes: {
      position: { array: ArrayLike<number> }
      normal?: { array: ArrayLike<number> }
    }
    index?: { array: ArrayLike<number> }
  }

  export interface OcctReadResult {
    success: boolean
    meshes: OcctMeshData[]
  }

  export interface OcctModule {
    ReadStepFile(content: Uint8Array, params: Record<string, unknown> | null): OcctReadResult
    ReadIgesFile(content: Uint8Array, params: Record<string, unknown> | null): OcctReadResult
    ReadBrepFile(content: Uint8Array, params: Record<string, unknown> | null): OcctReadResult
  }

  export interface OcctInitOptions {
    locateFile?: (path: string, scriptDirectory?: string) => string
    wasmBinary?: Uint8Array | ArrayBuffer
  }

  export default function initOcctImportJs(options?: OcctInitOptions): Promise<OcctModule>
}
