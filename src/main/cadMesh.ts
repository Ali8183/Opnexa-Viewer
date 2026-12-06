import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import type { OcctModule, OcctReadResult } from 'occt-import-js'
import type { CadMeshDocument, CadMeshPart } from '../shared/types'

const MAX_CAD_MESH_BYTES = 32 * 1024 * 1024
const MAX_CAD_MESH_TRIANGLES = 2_000_000
const SUPPORTED_MESH_EXTENSIONS = new Set(['step', 'stp', 'iges', 'igs', 'brep'])

const nodeRequire = createRequire(import.meta.url)
let occtPromise: Promise<OcctModule> | null = null

async function getOcctModule(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = (async () => {
      const resourcesPath = typeof process.resourcesPath === 'string' ? process.resourcesPath : null
      const unpackedDist = resourcesPath
        ? join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'occt-import-js', 'dist')
        : null
      const unpackedJs = unpackedDist ? join(unpackedDist, 'occt-import-js.js') : null
      const unpackedWasm = unpackedDist ? join(unpackedDist, 'occt-import-js.wasm') : null

      const initOcct = nodeRequire(
        unpackedJs && existsSync(unpackedJs) ? unpackedJs : 'occt-import-js'
      ) as (options?: { wasmBinary?: Uint8Array }) => Promise<OcctModule>
      const wasmPath =
        unpackedWasm && existsSync(unpackedWasm)
          ? unpackedWasm
          : nodeRequire.resolve('occt-import-js/dist/occt-import-js.wasm')
      const wasmBinary = new Uint8Array(await readFile(wasmPath))
      return initOcct({ wasmBinary })
    })().catch((error) => {
      occtPromise = null
      throw error
    })
  }
  return occtPromise
}

export async function tessellateCadFile(filePath: string): Promise<CadMeshDocument> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!SUPPORTED_MESH_EXTENSIONS.has(extension)) {
    throw new TypeError('Yalnızca STEP/IGES/BREP dosyaları 3B ağ okuyucusuna aktarılabilir.')
  }
  const info = await stat(filePath)
  if (info.size > MAX_CAD_MESH_BYTES) {
    throw new RangeError('CAD 3B ağ dosyası 32 MB okuma sınırını aşıyor.')
  }

  const [bytes, occt] = await Promise.all([readFile(filePath), getOcctModule()])
  const input = new Uint8Array(bytes)

  let result: OcctReadResult
  if (extension === 'igs' || extension === 'iges') {
    result = occt.ReadIgesFile(input, null)
  } else if (extension === 'brep') {
    result = occt.ReadBrepFile(input, null)
  } else {
    result = occt.ReadStepFile(input, null)
  }

  if (!result.success || result.meshes.length === 0) {
    throw new Error('Dosyada üçgenleştirilebilir 3B katı veya yüzey bulunamadı.')
  }

  const meshes: CadMeshPart[] = []
  let triangleCount = 0

  for (const item of result.meshes) {
    const positions = new Float32Array(item.attributes.position.array)
    const normals = item.attributes.normal?.array
      ? new Float32Array(item.attributes.normal.array)
      : null
    const indices = item.index?.array ? new Uint32Array(item.index.array) : null
    const partTris = indices ? Math.floor(indices.length / 3) : Math.floor(positions.length / 9)
    triangleCount += partTris
    if (triangleCount > MAX_CAD_MESH_TRIANGLES) {
      throw new RangeError(`3B CAD ağı üçgen sınırı (${MAX_CAD_MESH_TRIANGLES}) aşıldı.`)
    }

    meshes.push({
      name: item.name || 'Part',
      color: item.color ? [item.color[0], item.color[1], item.color[2]] : null,
      positions,
      normals,
      indices
    })
  }

  return { meshes, triangleCount }
}
