import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useSensoryStore } from '../store/sensoryStore'

export type Kid3DOrbVariant = 'star' | 'gem' | 'trophy' | 'chest'

export interface Kid3DOrbProps {
  variant?: Kid3DOrbVariant
  sizePx?: number
  interactive?: boolean
  spinBurst?: boolean
  unlocked?: boolean
  onClick?: () => void
  className?: string
  ariaLabel?: string
}

interface BurstParticle {
  mesh: THREE.Mesh
  vx: number
  vy: number
  vz: number
  life: number
}

function createRoundedStarShape(outerRadius: number, innerRadius: number, points = 5): THREE.Shape {
  const vertices: { x: number; y: number }[] = []
  const total = points * 2
  const step = Math.PI / points
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius
    const angle = i * step - Math.PI / 2
    vertices.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r })
  }

  const shape = new THREE.Shape()
  const roundness = 0.16
  for (let i = 0; i < total; i++) {
    const prev = vertices[(i - 1 + total) % total]
    const curr = vertices[i]
    const next = vertices[(i + 1) % total]

    const inX = curr.x + (prev.x - curr.x) * roundness
    const inY = curr.y + (prev.y - curr.y) * roundness
    const outX = curr.x + (next.x - curr.x) * roundness
    const outY = curr.y + (next.y - curr.y) * roundness

    if (i === 0) shape.moveTo(inX, inY)
    else shape.lineTo(inX, inY)
    shape.quadraticCurveTo(curr.x, curr.y, outX, outY)
  }
  shape.closePath()
  return shape
}

function createPuffyStarGeometry(
  outerRadius = 0.86,
  innerRadius = 0.35,
  points = 5,
  bevelThickness = 0.16,
  bevelSize = 0.065,
  puffDome = 0.11
): THREE.BufferGeometry {
  const shape = createRoundedStarShape(outerRadius, innerRadius, points)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 10,
    curveSegments: 18,
  })
  geo.center()

  const pos = geo.attributes.position
  const normLimit = outerRadius + bevelSize
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const radial = Math.min(1, Math.hypot(x, y) / normLimit)
    const swell = Math.cos(radial * Math.PI * 0.5) * puffDome
    pos.setZ(i, z + (z >= 0 ? swell : -swell))
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62)
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)')
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.10)')
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const FALLBACK_EMOJI: Record<Kid3DOrbVariant, { icon: string; bg: string }> = {
  star: { icon: '🌟', bg: 'from-amber-200/80 via-yellow-100 to-orange-200/80' },
  gem: { icon: '💎', bg: 'from-sky-200/80 via-cyan-100 to-violet-200/80' },
  trophy: { icon: '🏆', bg: 'from-amber-200/80 via-orange-100 to-rose-200/80' },
  chest: { icon: '🧰', bg: 'from-emerald-200/80 via-amber-100 to-yellow-200/80' },
}

export default function Kid3DOrb({
  variant = 'star',
  sizePx = 112,
  interactive = true,
  spinBurst = false,
  unlocked = true,
  onClick,
  className = '',
  ariaLabel,
}: Kid3DOrbProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)
  const calmMode = useSensoryStore((s) => s.calmMode)

  const calmRef = useRef(calmMode)
  const spinVelRef = useRef(0)
  const bounceRef = useRef(0)
  const chestOpenTargetRef = useRef(unlocked ? 0.56 : 0.06)
  const spawnBurstRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    calmRef.current = calmMode
  }, [calmMode])

  useEffect(() => {
    if (spinBurst && !calmRef.current) {
      spinVelRef.current = 0.24
      bounceRef.current = 0.22
      spawnBurstRef.current?.()
    }
  }, [spinBurst])

  useEffect(() => {
    chestOpenTargetRef.current = unlocked ? 0.56 : 0.06
  }, [unlocked])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglFailed(true)
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(sizePx, sizePx)
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 0.94
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    pmremGenerator.compileEquirectangularShader()
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    scene.environmentIntensity = 0.62

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40)
    camera.position.set(0, 0.2, 5.15)
    camera.lookAt(0, -0.02, 0)

    // Controlled studio lights with crisp contrast (no whiteout over bright backgrounds)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x475569, 0.48)
    scene.add(hemi)

    const warmKey = new THREE.DirectionalLight(0xfff8e1, 0.95)
    warmKey.position.set(3.2, 4.2, 4.6)
    scene.add(warmKey)

    const skyRim = new THREE.DirectionalLight(0x38bdf8, 0.72)
    skyRim.position.set(-3.6, 2.0, -3.2)
    scene.add(skyRim)

    const bottomFill = new THREE.PointLight(0xd97706, 0.35, 10)
    bottomFill.position.set(0, -2.0, 2.6)
    scene.add(bottomFill)

    // Soft contact shadow disc
    const shadowTex = createContactShadowTexture()
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.72, depthWrite: false })
    )
    shadowDisc.rotation.x = -Math.PI / 2
    shadowDisc.position.set(0, -1.16, 0)
    scene.add(shadowDisc)

    const root = new THREE.Group()
    scene.add(root)

    let lidGroup: THREE.Group | null = null
    let ringGroup: THREE.Group | null = null
    const orbitMotes: THREE.Object3D[] = []

    // Rich, deep-saturated gold & sapphire materials with studio contrast
    const honeyGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.14,
      roughness: 0.2,
      metalness: 0.48,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      ior: 1.6,
    })

    const brushedBrassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.1,
      roughness: 0.24,
      metalness: 0.58,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })

    const jewelCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.24,
      roughness: 0.08,
      metalness: 0.08,
      transmission: 0.32,
      thickness: 0.9,
      ior: 1.85,
      iridescence: 0.75,
      iridescenceIOR: 1.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
    })

    if (variant === 'star') {
      const puffyStarGeo = createPuffyStarGeometry(0.86, 0.35, 5, 0.16, 0.065, 0.11)
      const starMesh = new THREE.Mesh(puffyStarGeo, honeyGoldMat)
      root.add(starMesh)

      // Glossy iridescent sky-blue halo floating cleanly around the puffy star
      ringGroup = new THREE.Group()
      ringGroup.rotation.set(0.45, 0.18, -0.25)
      const haloMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.18,
        roughness: 0.1,
        metalness: 0.15,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.85,
      })
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.022, 16, 64), haloMat)
      ringGroup.add(haloRing)

      const sparkleMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0xfef08a,
        emissiveIntensity: 0.55,
        roughness: 0.08,
        clearcoat: 1.0,
      })
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), sparkleMat)
        pearl.position.set(Math.cos(ang) * 1.14, Math.sin(ang) * 1.14, 0)
        ringGroup.add(pearl)
        orbitMotes.push(pearl)
      }
      root.add(ringGroup)
    } else if (variant === 'gem') {
      // Faceted brilliant-cut diamond/crystal via 8-sided LatheGeometry
      const diamondProfile = [
        new THREE.Vector2(0.0, -0.96),
        new THREE.Vector2(0.76, 0.12),
        new THREE.Vector2(0.76, 0.24),
        new THREE.Vector2(0.48, 0.62),
        new THREE.Vector2(0.0, 0.62),
      ]
      const gemGeo = new THREE.LatheGeometry(diamondProfile, 8)
      const gemMesh = new THREE.Mesh(gemGeo, jewelCrystalMat)
      gemMesh.rotation.x = 0.16
      root.add(gemMesh)

      const innerHeart = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshPhysicalMaterial({
          color: 0xa855f7,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.55,
          roughness: 0.1,
          clearcoat: 1.0,
        })
      )
      innerHeart.position.y = 0.02
      root.add(innerHeart)
      orbitMotes.push(innerHeart)

      ringGroup = new THREE.Group()
      ringGroup.rotation.set(0.55, -0.2, 0.3)
      const ringMat = new THREE.MeshPhysicalMaterial({
        color: 0xc4b5fd,
        emissive: 0x8b5cf6,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        clearcoat: 1.0,
      })
      ringGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.022, 14, 60), ringMat))
      root.add(ringGroup)
    } else if (variant === 'trophy') {
      const chaliceProfile = [
        new THREE.Vector2(0.0, -0.78),
        new THREE.Vector2(0.42, -0.78),
        new THREE.Vector2(0.4, -0.68),
        new THREE.Vector2(0.24, -0.62),
        new THREE.Vector2(0.11, -0.52),
        new THREE.Vector2(0.09, -0.14),
        new THREE.Vector2(0.21, 0.02),
        new THREE.Vector2(0.49, 0.28),
        new THREE.Vector2(0.57, 0.64),
        new THREE.Vector2(0.6, 0.69),
        new THREE.Vector2(0.51, 0.69),
        new THREE.Vector2(0.43, 0.32),
        new THREE.Vector2(0.0, 0.14),
      ]
      const chalice = new THREE.Mesh(new THREE.LatheGeometry(chaliceProfile, 40), honeyGoldMat)
      root.add(chalice)

      // Smooth sweeping ribbon handles anchored into cup body
      ;[-1, 1].forEach((side) => {
        const handleCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.48, 0.56, 0),
          new THREE.Vector3(side * 0.84, 0.58, 0),
          new THREE.Vector3(side * 0.82, 0.24, 0),
          new THREE.Vector3(side * 0.4, 0.1, 0),
        ])
        const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 28, 0.048, 12, false), brushedBrassMat)
        root.add(handle)
      })

      const obsidianMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
      const baseBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.22, 36), obsidianMat)
      baseBlock.position.y = -0.89
      root.add(baseBlock)

      const goldPlaque = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.018, 12, 48), brushedBrassMat)
      goldPlaque.rotation.x = Math.PI / 2
      goldPlaque.position.y = -0.82
      root.add(goldPlaque)

      const miniCrownStar = new THREE.Mesh(
        createPuffyStarGeometry(0.24, 0.125, 5, 0.08, 0.05, 0.05),
        honeyGoldMat
      )
      miniCrownStar.position.set(0, 0.94, 0)
      root.add(miniCrownStar)
      orbitMotes.push(miniCrownStar)
    } else {
      // Storybook Crafted Treasure Chest
      const chestGroup = new THREE.Group()
      chestGroup.position.y = -0.14
      root.add(chestGroup)

      const emeraldLacquerMat = new THREE.MeshPhysicalMaterial({
        color: unlocked ? 0x059669 : 0x64748b,
        roughness: 0.26,
        metalness: 0.1,
        clearcoat: 0.88,
        clearcoatRoughness: 0.1,
      })
      const darkWoodMat = new THREE.MeshPhysicalMaterial({
        color: 0x78350f,
        roughness: 0.45,
        clearcoat: 0.45,
      })

      const baseBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 0.8), emeraldLacquerMat)
      baseBox.position.y = -0.18
      chestGroup.add(baseBox)

      // Gold vertical straps & top rim frame
      ;[-0.4, 0.4].forEach((bx) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.84), brushedBrassMat)
        band.position.set(bx, -0.18, 0)
        chestGroup.add(band)
      })
      const rimCollar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.08, 0.84), brushedBrassMat)
      rimCollar.position.set(0, 0.08, 0)
      chestGroup.add(rimCollar)

      // Interior cushion + gleaming multi-gem treasure cluster when unlocked
      const innerBed = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 0.68), darkWoodMat)
      innerBed.position.set(0, 0.06, 0)
      chestGroup.add(innerBed)

      if (unlocked) {
        const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), jewelCrystalMat)
        centerGem.position.set(0, 0.24, 0.05)
        chestGroup.add(centerGem)
        orbitMotes.push(centerGem)

        ;[-0.28, 0.28].forEach((gx, idx) => {
          const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 20), honeyGoldMat)
          coin.position.set(gx, 0.15, idx === 0 ? 0.12 : -0.04)
          coin.rotation.set(0.35, 0.2, (idx === 0 ? 1 : -1) * 0.25)
          chestGroup.add(coin)
        })
      }

      // Vaulted hinged chest lid
      const chestLid = new THREE.Group()
      chestLid.position.set(0, 0.12, -0.4)
      chestGroup.add(chestLid)
      lidGroup = chestLid

      const lidShell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 1.18, 28, 1, false, 0, Math.PI),
        emeraldLacquerMat
      )
      lidShell.rotation.z = Math.PI / 2
      lidShell.rotation.x = Math.PI / 2
      lidShell.position.set(0, 0, 0.4)
      chestLid.add(lidShell)

      ;[-0.4, 0.4].forEach((bx) => {
        const lidBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.11, 24, 1, false, 0, Math.PI),
          brushedBrassMat
        )
        lidBand.rotation.z = Math.PI / 2
        lidBand.rotation.x = Math.PI / 2
        lidBand.position.set(bx, 0, 0.4)
        chestLid.add(lidBand)
      })

      const claspPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.1), brushedBrassMat)
      claspPlate.position.set(0, -0.02, 0.81)
      chestLid.add(claspPlate)

      const claspJewel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 16), jewelCrystalMat)
      claspJewel.position.set(0, -0.02, 0.86)
      chestLid.add(claspJewel)
    }

    // Burst sparkle system
    const burstParticles: BurstParticle[] = []
    const burstColors = [0xffd028, 0x38bdf8, 0x58cc02, 0xc084fc, 0xfb7185]

    const spawnBurst = () => {
      if (calmRef.current) return
      for (let i = 0; i < 12; i++) {
        const pMat = new THREE.MeshPhysicalMaterial({
          color: burstColors[i % burstColors.length],
          emissive: burstColors[i % burstColors.length],
          emissiveIntensity: 0.45,
          roughness: 0.1,
          transparent: true,
          opacity: 1,
        })
        const pMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), pMat)
        const angle = (i / 12) * Math.PI * 2
        pMesh.position.set(0, 0.08, 0.2)
        scene.add(pMesh)
        burstParticles.push({
          mesh: pMesh,
          vx: Math.cos(angle) * (0.042 + Math.random() * 0.025),
          vy: Math.sin(angle) * (0.042 + Math.random() * 0.025) + 0.02,
          vz: (Math.random() - 0.5) * 0.04,
          life: 1,
        })
      }
    }
    spawnBurstRef.current = spawnBurst

    const pointerTarget = { x: 0, y: 0 }
    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive || calmRef.current) return
      const rect = container.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      pointerTarget.x = Math.max(-1, Math.min(1, nx)) * 0.48
      pointerTarget.y = Math.max(-1, Math.min(1, ny)) * 0.32
    }
    const handlePointerLeave = () => {
      pointerTarget.x = 0
      pointerTarget.y = 0
    }
    container.addEventListener('pointermove', handlePointerMove)
    container.addEventListener('pointerleave', handlePointerLeave)

    const clock = new THREE.Clock()
    let rafId = 0

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const isCalm = calmRef.current

      if (isCalm) {
        root.rotation.y += (0.28 - root.rotation.y) * 0.1
        root.rotation.x += (0.12 - root.rotation.x) * 0.1
        root.position.y += (0 - root.position.y) * 0.12
        shadowDisc.scale.setScalar(1)
      } else {
        spinVelRef.current *= 0.94
        bounceRef.current *= 0.9
        const bob = Math.sin(t * 2.1) * 0.08 + bounceRef.current * 0.28
        const gentleYaw =
          variant === 'chest'
            ? Math.sin(t * 1.05) * 0.34
            : variant === 'star'
            ? Math.sin(t * 1.15) * 0.36
            : Math.sin(t * 0.95) * 0.42 + t * 0.45
        root.rotation.y = gentleYaw + pointerTarget.x + spinVelRef.current * 4.8
        root.rotation.x += (pointerTarget.y + Math.sin(t * 1.3) * 0.07 - root.rotation.x) * 0.1
        root.position.y = bob

        // Keep shadow responsive to float height
        const shadowScale = 1 - bob * 0.45
        shadowDisc.scale.set(shadowScale, shadowScale, 1)

        if (ringGroup) {
          ringGroup.rotation.z = t * 0.55
        }
        orbitMotes.forEach((m, i) => {
          m.rotation.y = t * 1.45 + i
        })
      }

      if (lidGroup) {
        const lidPulse = !isCalm && unlocked ? Math.sin(t * 2.2) * 0.045 : 0
        lidGroup.rotation.x += (-chestOpenTargetRef.current - lidPulse - lidGroup.rotation.x) * 0.12
      }

      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const p = burstParticles[i]
        p.mesh.position.x += p.vx
        p.mesh.position.y += p.vy
        p.mesh.position.z += p.vz
        p.vy -= 0.0014
        p.mesh.rotation.y += 0.1
        p.life -= 0.026
        const pMat = p.mesh.material as THREE.MeshPhysicalMaterial
        pMat.opacity = Math.max(0, p.life)
        p.mesh.scale.setScalar(Math.max(0.08, p.life))
        if (p.life <= 0) {
          scene.remove(p.mesh)
          p.mesh.geometry.dispose()
          pMat.dispose()
          burstParticles.splice(i, 1)
        }
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      container.removeEventListener('pointermove', handlePointerMove)
      container.removeEventListener('pointerleave', handlePointerLeave)
      burstParticles.forEach((p) => {
        scene.remove(p.mesh)
        p.mesh.geometry.dispose()
        ;(p.mesh.material as THREE.Material).dispose()
      })
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
          else obj.material.dispose()
        }
      })
      shadowTex.dispose()
      envTarget.dispose()
      roomEnv.dispose()
      pmremGenerator.dispose()
      renderer.dispose()
      container.innerHTML = ''
    }
  }, [variant, sizePx, interactive, unlocked])

  const handleTrigger = () => {
    if (!calmRef.current) {
      spinVelRef.current = 0.28
      bounceRef.current = 0.24
      spawnBurstRef.current?.()
    }
    onClick?.()
  }

  if (webglFailed) {
    const fb = FALLBACK_EMOJI[variant]
    return (
      <button
        type="button"
        onClick={handleTrigger}
        aria-label={ariaLabel || `Interactive 3D ${variant}`}
        style={{ width: sizePx, height: sizePx }}
        className={`rounded-full bg-gradient-to-br ${fb.bg} border-2 border-white shadow-lg flex items-center justify-center text-3xl cursor-pointer transition-transform active:scale-95 ${className}`}
      >
        <span>{fb.icon}</span>
      </button>
    )
  }

  return (
    <div
      ref={mountRef}
      onClick={handleTrigger}
      role={onClick ? 'button' : 'img'}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          handleTrigger()
        }
      }}
      aria-label={ariaLabel || `Interactive 3D ${variant}`}
      style={{ width: sizePx, height: sizePx }}
      className={`inline-block select-none ${interactive || onClick ? 'cursor-pointer' : ''} ${className}`}
    />
  )
}
