import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  GridHelper,
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer
} from 'three'
import type { BufferGeometry, Object3D } from 'three'
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { TDSLoader } from 'three/examples/jsm/loaders/TDSLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Material, Texture } from 'three'
import type { FileInfo, ViewerRenderContext } from '../../../shared/types'

interface ModelMetrics {
  vertices: number
  triangles: number
  bounds: Vector3
}

interface LoadedModel {
  object: Object3D
  urls: string[]
}

const MAX_MODEL_REFERENCES = 64
const MAX_MODEL_REFERENCE_BYTES = 100 * 1024 * 1024

function decodeReference(uri: string): string {
  const withoutSuffix = uri.split(/[?#]/, 1)[0]
  return decodeURIComponent(withoutSuffix)
}

function collectGltfReferences(file: FileInfo, bytes: Uint8Array): string[] {
  let documentBytes: Uint8Array | null = null
  if (file.extension.toLowerCase() === 'gltf') {
    documentBytes = bytes
  } else if (bytes.length >= 20 && String.fromCharCode(...bytes.subarray(0, 4)) === 'glTF') {
    const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
      12,
      true
    )
    const jsonEnd = 20 + jsonLength
    if (jsonEnd <= bytes.length) documentBytes = bytes.subarray(20, jsonEnd)
  }
  if (!documentBytes) return []

  const json = JSON.parse(new TextDecoder().decode(documentBytes)) as {
    buffers?: Array<{ uri?: string }>
    images?: Array<{ uri?: string }>
  }
  return [...(json.buffers ?? []), ...(json.images ?? [])]
    .map((resource) => resource.uri)
    .filter((uri): uri is string => Boolean(uri) && !uri!.startsWith('data:'))
}

function collectInitialReferences(file: FileInfo, bytes: Uint8Array): string[] {
  const extension = file.extension.toLowerCase()
  if (extension === 'gltf' || extension === 'glb') return collectGltfReferences(file, bytes)
  const text = new TextDecoder().decode(bytes)
  if (extension === 'obj') {
    return text.split(/\r?\n/).flatMap((line) => {
      const match = /^\s*mtllib\s+(.+?)\s*$/.exec(line)
      return match ? match[1].split(/\s+/) : []
    })
  }
  if (extension === 'dae') {
    return Array.from(text.matchAll(/<init_from[^>]*>([^<]+)<\/init_from>/gi), (match) =>
      match[1].trim()
    )
  }
  if (extension === 'fbx') {
    return Array.from(text.matchAll(/RelativeFilename:\s*"([^"]+)"/gi), (match) => match[1])
  }
  return []
}

function collectMaterialReferences(text: string): string[] {
  return text.split(/\r?\n/).flatMap((line) => {
    if (!/^\s*(?:map_\w+|bump|disp|decal|norm)\s+/i.test(line)) return []
    const filename = line.trim().split(/\s+/).at(-1)
    return filename ? [filename] : []
  })
}

function resourceName(url: string): string {
  const withoutBase = url.replace(/^model:\//, '')
  return decodeReference(withoutBase)
}

async function loadModel(
  file: FileInfo,
  bytes: Uint8Array,
  onProgress: (percent: number) => void
): Promise<LoadedModel> {
  const assetUrls = new Map<string, string>()
  const createdUrls: string[] = []
  let totalReferenceBytes = 0
  const fetchReference = async (rawUri: string): Promise<void> => {
    const name = decodeReference(rawUri)
    if (name.startsWith('data:') || name.startsWith('blob:')) return
    if (/^[a-z][a-z\d+.-]*:/i.test(name) || name.startsWith('//')) {
      throw new Error('Model harici ağ veya URL kaynaklarına erişemez.')
    }
    if (assetUrls.has(name)) return
    if (assetUrls.size >= MAX_MODEL_REFERENCES) {
      throw new RangeError('Model en fazla 64 harici kaynak içerebilir.')
    }
    const content = await window.api.readModelAsset(file.path, name)
    totalReferenceBytes += content.byteLength
    if (totalReferenceBytes > MAX_MODEL_REFERENCE_BYTES) {
      throw new RangeError('Modelin harici kaynakları 100 MB sınırını aşıyor.')
    }
    const objectUrl = URL.createObjectURL(
      new Blob([Uint8Array.from(content)], { type: 'application/octet-stream' })
    )
    createdUrls.push(objectUrl)
    assetUrls.set(name, objectUrl)
    onProgress(Math.round((assetUrls.size / MAX_MODEL_REFERENCES) * 90))
  }

  const initialReferences = collectInitialReferences(file, bytes)
  await Promise.all(initialReferences.map(fetchReference))
  for (const reference of initialReferences) {
    if (!reference.toLowerCase().endsWith('.mtl')) continue
    const url = assetUrls.get(decodeReference(reference))
    if (!url) continue
    const materialText = await fetch(url).then((response) => response.text())
    await Promise.all(collectMaterialReferences(materialText).map(fetchReference))
  }

  const manager = new LoadingManager()
  manager.setURLModifier((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) return url
    const name = resourceName(url)
    const resolved = assetUrls.get(name)
    if (!resolved) throw new Error(`Model kaynağı aynı klasörde bulunamadı: ${name}`)
    return resolved
  })

  let object: Object3D
  const extension = file.extension.toLowerCase()
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  switch (extension) {
    case 'gltf':
    case 'glb': {
      const gltf = await new GLTFLoader(manager).parseAsync(buffer, 'model:/')
      if (!gltf.scene) throw new Error('glTF dosyasında görüntülenecek sahne yok.')
      object = gltf.scene
      break
    }
    case 'obj': {
      const text = new TextDecoder().decode(bytes)
      const materialName = initialReferences[0]
      const materials = materialName
        ? new MTLLoader(manager).parse(
            await fetch(assetUrls.get(decodeReference(materialName))!).then((response) =>
              response.text()
            ),
            'model:/'
          )
        : null
      materials?.preload()
      const loader = new OBJLoader(manager)
      if (materials) loader.setMaterials(materials)
      object = loader.parse(text)
      break
    }
    case 'stl': {
      const geometry = new STLLoader(manager).parse(buffer)
      object = createMesh(geometry)
      break
    }
    case 'ply': {
      const geometry = new PLYLoader(manager).parse(buffer)
      geometry.computeVertexNormals()
      object = createMesh(geometry)
      break
    }
    case 'fbx':
      object = new FBXLoader(manager).parse(buffer, 'model:/')
      break
    case 'dae': {
      const collada = new ColladaLoader(manager).parse(new TextDecoder().decode(bytes), 'model:/')
      if (!collada?.scene) throw new Error('Collada dosyasında görüntülenecek sahne yok.')
      object = collada.scene
      break
    }
    case '3mf':
      object = new ThreeMFLoader(manager).parse(buffer)
      break
    case '3ds':
      object = new TDSLoader(manager).parse(buffer, 'model:/')
      break
    default:
      throw new Error(`3D biçimi desteklenmiyor: .${extension}`)
  }
  onProgress(100)
  return { object, urls: createdUrls }
}

function createMesh(geometry: BufferGeometry): Mesh {
  return new Mesh(
    geometry,
    new MeshStandardMaterial({ color: 0xb9c6d8, metalness: 0.1, roughness: 0.7 })
  )
}

function collectMetrics(object: Object3D): ModelMetrics {
  let vertices = 0
  let triangles = 0
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const position = child.geometry.getAttribute('position')
    if (position) {
      vertices += position.count
      triangles += child.geometry.index ? child.geometry.index.count / 3 : position.count / 3
    }
  })
  const box = new Box3().setFromObject(object)
  return {
    vertices,
    triangles: Math.floor(triangles),
    bounds: box.isEmpty() ? new Vector3() : box.getSize(new Vector3())
  }
}

function setWireframe(object: Object3D, enabled: boolean): void {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if ('wireframe' in material) {
        ;(material as Material & { wireframe: boolean }).wireframe = enabled
        material.needsUpdate = true
      }
    }
  })
}

function disposeModel(object: Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.geometry.dispose()
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value) {
          ;(value as Texture).dispose()
        }
      }
      material.dispose()
    }
  })
}

export function ModelViewerView({
  file,
  content,
  context
}: {
  file: FileInfo
  content: Uint8Array
  context?: ViewerRenderContext
}): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const controlsRef = useRef<{ update(): void; target: Vector3 } | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const loadedObjectRef = useRef<Object3D | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadProgress, setLoadProgress] = useState(0)
  const [wireframe, setWireframeState] = useState(false)
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null)
  const largeFile = file.size > 100 * 1024 * 1024

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let active = true
    let animationFrame = 0
    let controls: OrbitControls | null = null
    let loaded: LoadedModel | null = null
    let resizeObserver: ResizeObserver | null = null
    try {
      const scene = new Scene()
      scene.background = null
      const camera = new PerspectiveCamera(45, 1, 0.01, 100000)
      camera.position.set(4, 3, 5)
      const renderer = new WebGLRenderer({
        canvas: host.querySelector('canvas') ?? undefined,
        antialias: true,
        preserveDrawingBuffer: true
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      rendererRef.current = renderer
      cameraRef.current = camera
      scene.add(new AmbientLight(0xffffff, 1.5))
      const keyLight = new DirectionalLight(0xffffff, 2)
      keyLight.position.set(5, 8, 6)
      scene.add(keyLight)
      scene.add(new GridHelper(10, 10, 0x64748b, 0x334155))

      controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controlsRef.current = controls
      const resize = (): void => {
        if (!host.clientWidth || !host.clientHeight) return
        camera.aspect = host.clientWidth / host.clientHeight
        camera.updateProjectionMatrix()
        renderer.setSize(host.clientWidth, host.clientHeight, false)
      }
      resize()
      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(host)

      const render = (): void => {
        if (!active) return
        animationFrame = requestAnimationFrame(render)
        controls?.update()
        renderer.render(scene, camera)
      }
      render()

      void loadModel(file, content, setLoadProgress)
        .then((result) => {
          loaded = result
          if (!active) {
            disposeModel(result.object)
            result.urls.forEach(URL.revokeObjectURL)
            return
          }
          loadedObjectRef.current = result.object
          scene.add(result.object)
          const box = new Box3().setFromObject(result.object)
          const center = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3())
          const size = box.isEmpty() ? new Vector3(1, 1, 1) : box.getSize(new Vector3())
          const radius = Math.max(size.x, size.y, size.z, 1) * 1.8
          camera.position.copy(center).add(new Vector3(radius, radius * 0.75, radius))
          camera.near = Math.max(radius / 10000, 0.001)
          camera.far = radius * 100
          camera.updateProjectionMatrix()
          controls?.target.copy(center)
          controls?.update()
          setMetrics(collectMetrics(result.object))
          setLoading(false)
        })
        .catch((cause: unknown) => {
          if (!active) return
          setError(cause instanceof Error ? cause.message : '3D model yüklenemedi.')
          setLoading(false)
        })
    } catch (cause) {
      void Promise.resolve().then(() => {
        if (!active) return
        setError(
          cause instanceof Error && cause.message.toLowerCase().includes('webgl')
            ? 'Bu cihazda WebGL kullanılamıyor. Dosyayı Hex olarak açabilirsiniz.'
            : cause instanceof Error
              ? cause.message
              : '3D görüntüleyici başlatılamadı.'
        )
        setLoading(false)
      })
    }

    return () => {
      active = false
      cancelAnimationFrame(animationFrame)
      resizeObserver?.disconnect()
      controls?.dispose()
      rendererRef.current?.dispose()
      rendererRef.current = null
      controlsRef.current = null
      cameraRef.current = null
      loadedObjectRef.current = null
      if (loaded) disposeModel(loaded.object)
      loaded?.urls.forEach(URL.revokeObjectURL)
    }
  }, [file, content])

  const fitModel = (): void => {
    const object = loadedObjectRef.current
    const camera = cameraRef.current
    const controls = controlsRef.current
    if (!object || !camera || !controls) return
    const box = new Box3().setFromObject(object)
    if (box.isEmpty()) return
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    const radius = Math.max(size.x, size.y, size.z, 1) * 1.8
    camera.position.copy(center).add(new Vector3(radius, radius * 0.75, radius))
    controls.target.copy(center)
    controls.update()
  }

  const toggleWireframe = (): void => {
    const next = !wireframe
    setWireframeState(next)
    if (loadedObjectRef.current) setWireframe(loadedObjectRef.current, next)
  }

  return (
    <section className="file-viewer model-viewer" aria-label={`${file.name} 3D görüntüleyici`}>
      {largeFile && (
        <p role="status">Model 100 MB’tan büyük; yükleme sürebilir ve fazla bellek kullanabilir.</p>
      )}
      {loading && (
        <p role="status">
          3D model yükleniyor… {loadProgress > 0 ? `${loadProgress}%` : ''}
          <progress max={100} value={loadProgress > 0 ? loadProgress : undefined} />
        </p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => context?.openAsHex?.()}>
            Hex olarak aç
          </button>
        </div>
      )}
      {metrics && (
        <p className="model-metrics">
          Üçgen: {metrics.triangles.toLocaleString()} · Köşe: {metrics.vertices.toLocaleString()} ·
          Sınırlar: {metrics.bounds.x.toFixed(2)} × {metrics.bounds.y.toFixed(2)} ×{' '}
          {metrics.bounds.z.toFixed(2)}
        </p>
      )}
      <nav className="model-toolbar" aria-label="3D kontrolleri">
        <button type="button" onClick={fitModel} disabled={!metrics}>
          Sığdır
        </button>
        <button type="button" onClick={toggleWireframe} disabled={!metrics}>
          {wireframe ? 'Düz gölgeleme' : 'Tel kafes'}
        </button>
      </nav>
      <div className="model-canvas-host" ref={hostRef}>
        <canvas aria-label="3D model canvas" />
      </div>
    </section>
  )
}
