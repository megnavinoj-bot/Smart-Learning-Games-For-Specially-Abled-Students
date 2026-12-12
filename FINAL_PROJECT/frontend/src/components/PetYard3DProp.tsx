import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export type PetYardPropVariant = 'chime' | 'toys' | 'balloon'

interface PetYard3DPropProps {
  variant: PetYardPropVariant
  widthPx?: number
  heightPx?: number
  calmMode?: boolean
  onActivate?: () => void
  onSecondaryActivate?: () => void
  className?: string
  ariaLabel?: string
}

export default function PetYard3DProp({
  variant,
  widthPx = 150,
  heightPx = 135,
  calmMode = false,
  onActivate,
  onSecondaryActivate,
  className = '',
  ariaLabel,
}: PetYard3DPropProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  const calmRef = useRef(calmMode)
  const boostRef = useRef(0)
  const ballHopRef = useRef(0)
  const bowlHopRef = useRef(0)
  const onActivateRef = useRef(onActivate)
  const onSecondaryRef = useRef(onSecondaryActivate)

  useEffect(() => {
    calmRef.current = calmMode
  }, [calmMode])

  useEffect(() => {
    onActivateRef.current = onActivate
    onSecondaryRef.current = onSecondaryActivate
  }, [onActivate, onSecondaryActivate])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    } catch {
      setWebglFailed(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(widthPx, heightPx)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 0.94
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    pmremGenerator.compileEquirectangularShader()
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    scene.environmentIntensity = 0.56

    const camera = new THREE.PerspectiveCamera(34, widthPx / heightPx, 0.1, 30)
    camera.position.set(0, variant === 'toys' ? 1.0 : 0.2, variant === 'toys' ? 3.55 : 4.2)
    camera.lookAt(0, variant === 'toys' ? 0.22 : 0.0, 0)

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.45)
    scene.add(hemi)
    const key = new THREE.DirectionalLight(0xfff8e1, 0.95)
    key.position.set(2.8, 3.8, 4.2)
    scene.add(key)

    const root = new THREE.Group()
    scene.add(root)

    let chimeBarGroup: THREE.Group | null = null
    let ballMeshGroup: THREE.Group | null = null
    let bowlMeshGroup: THREE.Group | null = null
    const chimeTubes: THREE.Mesh[] = []

    if (variant === 'chime') {
      const sunMat = new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.18,
        clearcoat: 0.85,
      })
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 20), sunMat)
      sun.position.set(-0.52, 0.48, -0.22)
      root.add(sun)

      const cloudMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.4,
        sheen: 0.8,
        sheenColor: new THREE.Color(0x0284c7),
        clearcoat: 0.35,
      })
      const cloudGroup = new THREE.Group()
      ;[
        [0, 0.44, 0, 0.42],
        [-0.38, 0.34, 0.04, 0.31],
        [0.4, 0.36, 0.02, 0.33],
        [-0.18, 0.56, -0.02, 0.3],
        [0.2, 0.55, -0.03, 0.28],
      ].forEach(([cx, cy, cz, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), cloudMat)
        puff.position.set(cx, cy, cz)
        cloudGroup.add(puff)
      })
      root.add(cloudGroup)

      chimeBarGroup = new THREE.Group()
      chimeBarGroup.position.set(0.02, 0.1, 0.06)
      const woodMat = new THREE.MeshPhysicalMaterial({ color: 0x92400e, roughness: 0.38, clearcoat: 0.4 })
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.96, 14), woodMat)
      bar.rotation.z = Math.PI / 2
      chimeBarGroup.add(bar)

      const tubeColors = [0xe11d48, 0xd97706, 0x059669, 0x0284c7]
      const tubeLens = [0.46, 0.58, 0.52, 0.42]
      tubeColors.forEach((col, i) => {
        const tubeMat = new THREE.MeshPhysicalMaterial({
          color: col,
          metalness: 0.58,
          roughness: 0.18,
          clearcoat: 0.95,
        })
        const len = tubeLens[i]
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, len, 14), tubeMat)
        tube.position.set(-0.3 + i * 0.2, -0.06 - len / 2, 0)
        chimeBarGroup!.add(tube)
        chimeTubes.push(tube)
      })
      root.add(chimeBarGroup)
    } else if (variant === 'toys') {
      // Interactive Neon Pro Tennis Ball (left side)
      const bGroup = new THREE.Group()
      bGroup.position.set(-0.56, 0.32, 0.14)
      ballMeshGroup = bGroup
      root.add(bGroup)

      const ballMat = new THREE.MeshPhysicalMaterial({
        color: 0x84cc16,
        emissive: 0x4d7c0f,
        emissiveIntensity: 0.16,
        roughness: 0.42,
        sheen: 0.7,
        sheenColor: new THREE.Color(0xd9f99d),
      })
      const ballSphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), ballMat)
      ballSphere.userData = { propRole: 'ball' }
      bGroup.add(ballSphere)

      const seamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
      const seam = new THREE.Mesh(new THREE.TorusGeometry(0.316, 0.02, 10, 32), seamMat)
      seam.rotation.set(0.45, Math.PI * 0.3, 0.2)
      bGroup.add(seam)

      // Glazed Ceramic Pet Bowl overflowing with Treats & Golden Acorn (right side)
      const bowlG = new THREE.Group()
      bowlG.position.set(0.42, 0.05, 0.0)
      bowlG.scale.setScalar(1.16)
      bowlMeshGroup = bowlG
      root.add(bowlG)

      const ceramicMat = new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.08,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
      const bowlProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.44, 0.0),
        new THREE.Vector2(0.4, 0.28),
        new THREE.Vector2(0.36, 0.28),
        new THREE.Vector2(0.34, 0.1),
        new THREE.Vector2(0.0, 0.1),
      ]
      const bowlMesh = new THREE.Mesh(new THREE.LatheGeometry(bowlProfile, 30), ceramicMat)
      bowlMesh.userData = { propRole: 'bowl' }
      bowlG.add(bowlMesh)

      const kibbleMat = new THREE.MeshPhysicalMaterial({ color: 0xd97706, roughness: 0.32, clearcoat: 0.35 })
      ;[
        [-0.12, 0.2, 0.06],
        [0.08, 0.22, -0.05],
        [0.0, 0.26, 0.04],
        [-0.04, 0.2, -0.1],
        [0.14, 0.19, 0.08],
      ].forEach(([kx, ky, kz]) => {
        const k = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), kibbleMat)
        k.position.set(kx, ky, kz)
        k.userData = { propRole: 'bowl' }
        bowlG.add(k)
      })

      // Golden Acorn resting next to bowl
      const acornMat = new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 0.9,
      })
      const acornCapMat = new THREE.MeshPhysicalMaterial({ color: 0x78350f, roughness: 0.55 })
      const acorn = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), acornMat)
      acorn.position.set(-0.2, 0.11, 0.45)
      acorn.scale.set(0.9, 1.15, 0.9)
      acorn.userData = { propRole: 'bowl' }
      root.add(acorn)
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        acornCapMat
      )
      cap.position.set(-0.2, 0.15, 0.45)
      cap.userData = { propRole: 'bowl' }
      root.add(cap)
    } else {
      // Striped 3D Hot-Air Balloon
      const balloonProfile = [
        new THREE.Vector2(0.02, -0.35),
        new THREE.Vector2(0.18, -0.3),
        new THREE.Vector2(0.38, -0.06),
        new THREE.Vector2(0.56, 0.24),
        new THREE.Vector2(0.54, 0.52),
        new THREE.Vector2(0.34, 0.74),
        new THREE.Vector2(0.0, 0.8),
      ]
      const envGeo = new THREE.LatheGeometry(balloonProfile, 28)
      const envMat = new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e,
        roughness: 0.2,
        clearcoat: 0.95,
        sheen: 0.5,
      })
      const envMesh = new THREE.Mesh(envGeo, envMat)
      root.add(envMesh)

      // Glossy gold & sky vertical rib bands
      ;[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].forEach((ang, idx) => {
        const ribMat = new THREE.MeshPhysicalMaterial({
          color: idx % 2 === 0 ? 0xfbbf24 : 0x38bdf8,
          roughness: 0.18,
          clearcoat: 0.95,
        })
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.535, 0.024, 10, 32, Math.PI * 1.15), ribMat)
        rib.position.y = 0.24
        rib.rotation.y = ang
        rib.rotation.z = -Math.PI * 0.08
        root.add(rib)
      })

      const wickerMat = new THREE.MeshPhysicalMaterial({ color: 0xd97706, roughness: 0.6 })
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), wickerMat)
      basket.position.set(0, -0.62, 0)
      root.add(basket)

      const cordMat = new THREE.MeshStandardMaterial({ color: 0x92400e })
      ;[
        [-0.1, -0.1],
        [0.1, -0.1],
        [-0.1, 0.1],
        [0.1, 0.1],
      ].forEach(([cx, cz]) => {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 6), cordMat)
        cord.position.set(cx, -0.45, cz)
        root.add(cord)
      })
    }

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    const handleCanvasClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)

      if (variant === 'toys') {
        const hits = raycaster.intersectObjects(root.children, true)
        const role = hits[0]?.object?.userData?.propRole
        if (role === 'bowl') {
          bowlHopRef.current = 1.0
          onSecondaryRef.current?.()
          return
        }
        if (role === 'ball') {
          ballHopRef.current = 1.0
          onActivateRef.current?.()
          return
        }
        if (pointer.x < -0.08) {
          ballHopRef.current = 1.0
          onActivateRef.current?.()
        } else {
          bowlHopRef.current = 1.0
          onSecondaryRef.current?.()
        }
      } else {
        boostRef.current = 1.0
        onActivateRef.current?.()
      }
    }
    renderer.domElement.addEventListener('click', handleCanvasClick)

    const clock = new THREE.Clock()
    let rafId = 0

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const calm = calmRef.current
      boostRef.current *= 0.93
      ballHopRef.current *= 0.91
      bowlHopRef.current *= 0.91

      if (!calm) {
        if (variant === 'chime') {
          root.position.y = Math.sin(t * 1.5) * 0.06
          root.rotation.y = Math.sin(t * 0.8) * 0.14
          if (chimeBarGroup) {
            chimeBarGroup.rotation.z = Math.sin(t * 2.2) * 0.04 + Math.sin(t * 12) * boostRef.current * 0.24
          }
          chimeTubes.forEach((tube, idx) => {
            tube.rotation.z = Math.sin(t * 3 + idx * 0.7) * (0.04 + boostRef.current * 0.28)
          })
        } else if (variant === 'toys') {
          if (ballMeshGroup) {
            ballMeshGroup.position.y = 0.28 + Math.abs(Math.sin(t * 7)) * ballHopRef.current * 0.45
            ballMeshGroup.rotation.y = t * (0.65 + ballHopRef.current * 4.5)
            ballMeshGroup.rotation.x = Math.sin(t * 1.6) * 0.15
          }
          if (bowlMeshGroup) {
            bowlMeshGroup.position.y = 0.06 + Math.abs(Math.sin(t * 9)) * bowlHopRef.current * 0.18
            bowlMeshGroup.rotation.z = Math.sin(t * 11) * bowlHopRef.current * 0.14
          }
          root.rotation.y = Math.sin(t * 0.45) * 0.1
        } else {
          root.position.y = Math.sin(t * 1.4) * 0.09 + boostRef.current * 0.26
          root.rotation.y = t * 0.32 + boostRef.current * 1.5
          root.rotation.z = Math.sin(t * 1.1) * 0.07
        }
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      renderer.domElement.removeEventListener('click', handleCanvasClick)
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
          else obj.material.dispose()
        }
      })
      envTarget.dispose()
      roomEnv.dispose()
      pmremGenerator.dispose()
      renderer.dispose()
      container.innerHTML = ''
    }
  }, [variant, widthPx, heightPx])

  if (webglFailed) {
    const icon = variant === 'chime' ? '🌤️' : variant === 'balloon' ? '🎈' : '🎾'
    return (
      <button
        type="button"
        onClick={onActivate}
        style={{ width: widthPx, height: heightPx }}
        className={`flex items-center justify-center text-4xl cursor-pointer ${className}`}
        aria-label={ariaLabel || `Interactive 3D ${variant}`}
      >
        {icon}
      </button>
    )
  }

  return (
    <div
      ref={mountRef}
      style={{ width: widthPx, height: heightPx }}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel || `Interactive 3D ${variant}`}
      className={`inline-block select-none cursor-pointer ${className}`}
    />
  )
}
