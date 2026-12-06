import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export default function StepMeshPreview({
  filePath,
  format
}: {
  filePath: string
  format: 'STEP' | 'IGES' | 'BREP'
}): React.JSX.Element {
  const mountRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const initialCameraPosRef = useRef<Vector3>(new Vector3(3, 2, 3))
  const materialsRef = useRef<MeshStandardMaterial[]>([])
  const [wireframe, setWireframe] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<{ meshes: number; triangles: number } | null>(null)

  useEffect(() => {
    for (const mat of materialsRef.current) {
      mat.wireframe = wireframe
      mat.needsUpdate = true
    }
  }, [wireframe])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    let active = true
    let animationId = 0
    let renderer: WebGLRenderer | null = null
    let controls: OrbitControls | null = null
    const geometries: BufferGeometry[] = []
    const materials: MeshStandardMaterial[] = []

    void Promise.resolve().then(() => {
      if (active) {
        setLoading(true)
        setError(null)
        setStats(null)
      }
    })

    window.api
      .tessellateCad(filePath)
      .then((result) => {
        if (!active) return

        const scene = new Scene()
        scene.background = new Color(0x141820)
        scene.add(new AmbientLight(0xffffff, 0.85))
        const keyLight = new DirectionalLight(0xffffff, 1.1)
        keyLight.position.set(10, 15, 10)
        scene.add(keyLight)
        const fillLight = new DirectionalLight(0x9fc4ff, 0.5)
        fillLight.position.set(-10, -8, -10)
        scene.add(fillLight)

        const group = new Group()

        for (const item of result.meshes) {
          const geometry = new BufferGeometry()
          geometry.setAttribute(
            'position',
            new BufferAttribute(new Float32Array(item.positions), 3)
          )
          if (item.normals) {
            geometry.setAttribute('normal', new BufferAttribute(new Float32Array(item.normals), 3))
          } else {
            geometry.computeVertexNormals()
          }
          if (item.indices) {
            geometry.setIndex(new BufferAttribute(new Uint32Array(item.indices), 1))
          }

          const color = item.color
            ? new Color(item.color[0], item.color[1], item.color[2])
            : new Color(0x74a9f5)
          const material = new MeshStandardMaterial({
            color,
            roughness: 0.45,
            metalness: 0.15,
            wireframe
          })
          geometries.push(geometry)
          materials.push(material)
          group.add(new Mesh(geometry, material))
        }

        materialsRef.current = materials
        setStats({ meshes: result.meshes.length, triangles: result.triangleCount })

        const box = new Box3().setFromObject(group)
        const center = box.getCenter(new Vector3())
        const size = box.getSize(new Vector3())
        group.position.sub(center)
        scene.add(group)

        const width = Math.max(360, container.clientWidth || 640)
        const height = 380
        const camera = new PerspectiveCamera(45, width / height, 0.01, 10000)
        const maxDim = Math.max(size.x, size.y, size.z, 1)
        const distance = maxDim * 1.9
        const initialPos = new Vector3(distance * 0.75, distance * 0.6, distance * 0.85)
        camera.position.copy(initialPos)
        camera.lookAt(0, 0, 0)
        cameraRef.current = camera
        initialCameraPosRef.current = initialPos.clone()

        try {
          renderer = new WebGLRenderer({ antialias: true })
          renderer.setSize(width, height)
          container.innerHTML = ''
          container.appendChild(renderer.domElement)

          controls = new OrbitControls(camera, renderer.domElement)
          controls.enableDamping = true
          controlsRef.current = controls

          const renderLoop = (): void => {
            if (!active || !renderer) return
            animationId = requestAnimationFrame(renderLoop)
            controls?.update()
            renderer.render(scene, camera)
          }
          renderLoop()
        } catch (glError) {
          setError(
            `Ağ ayrıştırıldı (${result.meshes.length} parça, ${result.triangleCount} üçgen) ancak WebGL bağlamı başlatılamadı: ${
              glError instanceof Error ? glError.message : 'WebGL yok'
            }`
          )
        }
        setLoading(false)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setError(
          `3B ${format} ağ önizlemesi oluşturulamadı: ${
            cause instanceof Error ? cause.message : 'bilinmeyen hata'
          }`
        )
        setLoading(false)
      })

    return () => {
      active = false
      cancelAnimationFrame(animationId)
      controls?.dispose()
      controlsRef.current = null
      materialsRef.current = []
      for (const geo of geometries) geo.dispose()
      for (const mat of materials) mat.dispose()
      renderer?.dispose()
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
    // wireframe updates happen in dedicated effect without reloading OCCT WASM
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath, format])

  const resetCamera = (): void => {
    if (!cameraRef.current || !controlsRef.current) return
    cameraRef.current.position.copy(initialCameraPosRef.current)
    controlsRef.current.target.set(0, 0, 0)
    controlsRef.current.update()
  }

  return (
    <div className="cad-mesh-preview">
      <div className="analysis-toolbar">
        <strong>3B Ağ Önizlemesi ({format})</strong>
        {stats && (
          <span>
            Parçalar: {stats.meshes} · Üçgenler: {stats.triangles}
          </span>
        )}
        <button type="button" onClick={() => setWireframe((prev) => !prev)}>
          {wireframe ? 'Dolu yüzey' : 'Tel kafes'}
        </button>
        <button type="button" onClick={resetCamera}>
          Kamerayı sıfırla
        </button>
      </div>
      {loading && <p>3B B-Rep ağı WASM ile üçgenleştiriliyor…</p>}
      {error && (
        <p className="truncated-warning" role="status">
          {error}
        </p>
      )}
      <div
        ref={mountRef}
        className="cad-mesh-canvas-host"
        data-testid="step-mesh-viewport"
        style={{ width: '100%', minHeight: 380 }}
      />
    </div>
  )
}
