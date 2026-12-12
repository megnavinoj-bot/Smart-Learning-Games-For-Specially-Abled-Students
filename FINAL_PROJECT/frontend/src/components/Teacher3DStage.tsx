import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useSensoryStore } from '../store/sensoryStore'

export type Teacher3DVariant = 'compass' | 'crest' | 'cube' | 'vault' | 'beacon' | 'prism'

export interface Teacher3DStageProps {
  variant?: Teacher3DVariant
  sizePx?: number
  interactive?: boolean
  onClick?: () => void
  className?: string
  ariaLabel?: string
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape()
  const step = Math.PI / points
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR
    const angle = i * step - Math.PI / 2
    const x = Math.cos(angle) * r
    const y = Math.sin(angle) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

const FALLBACK_BADGE: Record<Teacher3DVariant, { icon: string; bg: string }> = {
  compass: { icon: '🧭', bg: 'from-sky-500/20 to-indigo-500/20' },
  crest: { icon: '🏅', bg: 'from-amber-400/25 to-slate-800/30' },
  cube: { icon: '🧩', bg: 'from-emerald-400/20 to-violet-500/20' },
  vault: { icon: '🛡️', bg: 'from-violet-500/20 to-emerald-500/20' },
  beacon: { icon: '💬', bg: 'from-sky-400/25 to-emerald-400/20' },
  prism: { icon: '🏆', bg: 'from-amber-400/25 to-indigo-500/25' },
}

export default function Teacher3DStage({
  variant = 'compass',
  sizePx = 96,
  interactive = true,
  onClick,
  className = '',
  ariaLabel,
}: Teacher3DStageProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)
  const calmMode = useSensoryStore((s) => s.calmMode)
  const calmRef = useRef(calmMode)
  const spinBoostRef = useRef(0)

  useEffect(() => {
    calmRef.current = calmMode
  }, [calmMode])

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
    renderer.setSize(sizePx, sizePx)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 0.96
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    pmremGenerator.compileEquirectangularShader()
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    scene.environmentIntensity = 0.58

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30)
    camera.position.set(0, 0.25, 4.9)
    camera.lookAt(0, 0, 0)

    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 0.5)
    scene.add(hemi)
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.0)
    keyLight.position.set(3.2, 4.0, 4.4)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72)
    rimLight.position.set(-3.2, 2.2, -3.0)
    scene.add(rimLight)

    const root = new THREE.Group()
    scene.add(root)

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.12,
      roughness: 0.2,
      metalness: 0.56,
      clearcoat: 0.9,
      envMap: envTarget.texture,
      envMapIntensity: 0.9,
    })

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.22,
      metalness: 0.32,
      clearcoat: 0.95,
      envMap: envTarget.texture,
      envMapIntensity: 0.75,
    })

    const cyanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.95,
    })

    const emeraldMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.16,
      roughness: 0.16,
      metalness: 0.2,
      clearcoat: 0.95,
      envMap: envTarget.texture,
      envMapIntensity: 0.9,
    })

    const gimbalRings: THREE.Mesh[] = []
    const helixBlocks: THREE.Mesh[] = []
    let trophyCore: THREE.Object3D | null = null

    if (variant === 'compass') {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.48, 0),
        new THREE.MeshPhysicalMaterial({
          color: 0x4f46e5,
          emissive: 0x312e81,
          emissiveIntensity: 0.28,
          roughness: 0.1,
          metalness: 0.25,
          clearcoat: 1.0,
          flatShading: true,
          envMap: envTarget.texture,
          envMapIntensity: 0.95,
        })
      )
      root.add(core)

      const ringSpecs = [
        { r: 0.84, tube: 0.036, mat: cyanMat, rx: 0.55, rz: 0.2 },
        { r: 1.02, tube: 0.032, mat: emeraldMat, rx: -0.62, rz: -0.4 },
        { r: 1.2, tube: 0.028, mat: goldMat, rx: 0.2, rz: 0.75 },
      ]
      ringSpecs.forEach((spec) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 14, 52), spec.mat)
        ring.rotation.set(spec.rx, 0, spec.rz)
        const nodeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), goldMat)
        nodeOrb.position.set(spec.r, 0, 0)
        ring.add(nodeOrb)
        root.add(ring)
        gimbalRings.push(ring)
      })
    } else if (variant === 'crest') {
      const sealBody = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.15, 42), obsidianMat)
      sealBody.rotation.x = Math.PI / 2
      root.add(sealBody)

      const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.065, 16, 48), goldMat)
      root.add(goldRim)

      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.025, 12, 44), cyanMat)
      innerRing.position.z = 0.08
      root.add(innerRing)

      const crestStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.46, 0.2, 5), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 5,
      })
      crestStarGeo.center()
      const crestStar = new THREE.Mesh(crestStarGeo, goldMat)
      crestStar.position.z = 0.09
      root.add(crestStar)

      const backStar = new THREE.Mesh(crestStarGeo.clone(), goldMat)
      backStar.position.z = -0.09
      root.add(backStar)
    } else if (variant === 'vault') {
      // Security & Access Octagonal Shield Plate + Counter-Rotating Lock Rings + Gold Key Core
      const shieldHex = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.14, 8), obsidianMat)
      shieldHex.rotation.x = Math.PI / 2
      root.add(shieldHex)

      const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 12, 8), emeraldMat)
      root.add(shieldRim)

      const violetMat = new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        emissive: 0x5b21b6,
        emissiveIntensity: 0.22,
        roughness: 0.15,
        metalness: 0.25,
        clearcoat: 1.0,
        envMap: envTarget.texture,
        envMapIntensity: 0.9,
      })

      const outerGuardRing = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.03, 14, 52), cyanMat)
      outerGuardRing.rotation.set(0.5, 0, 0.35)
      const lockGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat)
      lockGem.position.set(1.16, 0, 0)
      outerGuardRing.add(lockGem)
      root.add(outerGuardRing)
      gimbalRings.push(outerGuardRing)

      const innerGuardRing = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.028, 12, 48), violetMat)
      innerGuardRing.rotation.set(-0.48, 0.2, -0.35)
      root.add(innerGuardRing)
      gimbalRings.push(innerGuardRing)

      const keyDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), goldMat)
      keyDiamond.position.z = 0.14
      root.add(keyDiamond)
      trophyCore = keyDiamond
    } else if (variant === 'beacon') {
      // Floating Sapphire Communication Core + Dual Orbiting Signal Satellites
      const commCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), cyanMat)
      root.add(commCore)
      trophyCore = commCore

      const beaconRingA = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.034, 14, 52), emeraldMat)
      beaconRingA.rotation.set(0.66, 0.1, 0.25)
      const orbA = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), goldMat)
      orbA.position.set(0.88, 0, 0)
      beaconRingA.add(orbA)
      root.add(beaconRingA)
      gimbalRings.push(beaconRingA)

      const beaconRingB = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.03, 14, 52), goldMat)
      beaconRingB.rotation.set(-0.58, -0.15, 0.45)
      const orbB = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), cyanMat)
      orbB.position.set(-1.12, 0, 0)
      beaconRingB.add(orbB)
      root.add(beaconRingB)
      gimbalRings.push(beaconRingB)
    } else if (variant === 'prism') {
      // Cohort Championship Gold Faceted Prism + Obsidian Pedestal Ring
      const prismDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), goldMat)
      prismDiamond.scale.set(0.92, 1.24, 0.92)
      prismDiamond.position.y = 0.08
      root.add(prismDiamond)
      trophyCore = prismDiamond

      const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 14, 52), cyanMat)
      crownHalo.rotation.set(Math.PI / 2 - 0.35, 0.2, 0)
      const starOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), emeraldMat)
      starOrb.position.set(0.95, 0, 0)
      crownHalo.add(starOrb)
      root.add(crownHalo)
      gimbalRings.push(crownHalo)

      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.16, 24), obsidianMat)
      pedestal.position.y = -0.82
      root.add(pedestal)
    } else {
      // 5-Level Adaptive Curriculum Helix Blocks
      const levelColors = [0x3b82f6, 0x8b5cf6, 0xf59e0b, 0x10b981, 0xef4444]
      levelColors.forEach((col, i) => {
        const blockMat = new THREE.MeshPhysicalMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.12,
          roughness: 0.16,
          metalness: 0.12,
          clearcoat: 0.95,
          envMap: envTarget.texture,
          envMapIntensity: 0.85,
        })
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.86), blockMat)
        tile.position.y = (i - 2) * 0.3
        tile.rotation.y = i * 0.42
        root.add(tile)
        helixBlocks.push(tile)
      })
      root.rotation.x = 0.28
    }

    const pointerTarget = { x: 0, y: 0, hover: false }
    const handlePointerMove = (e: PointerEvent) => {
      if (!interactive || calmRef.current) return
      const rect = container.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
      pointerTarget.x = Math.max(-1, Math.min(1, nx)) * 0.46
      pointerTarget.y = Math.max(-1, Math.min(1, ny)) * 0.34
      pointerTarget.hover = true
    }
    const handlePointerLeave = () => {
      pointerTarget.x = 0
      pointerTarget.y = 0
      pointerTarget.hover = false
    }
    container.addEventListener('pointermove', handlePointerMove)
    container.addEventListener('pointerleave', handlePointerLeave)

    const clock = new THREE.Clock()
    let rafId = 0

    const animate = () => {
      rafId = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const calm = calmRef.current
      spinBoostRef.current *= 0.93

      const targetScale = pointerTarget.hover && !calm ? 1.07 : 1.0
      root.scale.setScalar(root.scale.x + (targetScale - root.scale.x) * 0.12)

      if (calm) {
        root.rotation.y += (0.24 - root.rotation.y) * 0.1
        root.position.y += (0 - root.position.y) * 0.1
      } else {
        const baseYaw =
          variant === 'crest' || variant === 'vault'
            ? Math.sin(t * 1.1) * 0.42 + spinBoostRef.current * 4.5
            : t * 0.52 + spinBoostRef.current * 4.5
        root.rotation.y = baseYaw + pointerTarget.x
        root.rotation.x = (variant === 'cube' ? 0.26 : 0.08) + pointerTarget.y
        root.position.y = Math.sin(t * 2.0) * 0.07

        gimbalRings.forEach((ring, idx) => {
          ring.rotation.z += 0.0085 * (idx % 2 === 0 ? 1 : -1)
          ring.rotation.x += 0.005 * (idx === 1 ? -1 : 1)
        })

        if (trophyCore) {
          trophyCore.rotation.y = t * 1.15
        }

        helixBlocks.forEach((b, idx) => {
          b.rotation.y = idx * 0.42 + Math.sin(t * 1.2 + idx * 0.5) * 0.35
        })
      }

      renderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      container.removeEventListener('pointermove', handlePointerMove)
      container.removeEventListener('pointerleave', handlePointerLeave)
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
  }, [variant, sizePx, interactive])

  const handleClick = () => {
    if (!calmRef.current) spinBoostRef.current = 0.28
    onClick?.()
  }

  if (webglFailed) {
    const fb = FALLBACK_BADGE[variant]
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label={ariaLabel || `Interactive 3D ${variant}`}
        style={{ width: sizePx, height: sizePx }}
        className={`rounded-2xl bg-gradient-to-br ${fb.bg} border border-white/50 flex items-center justify-center text-3xl cursor-pointer ${className}`}
      >
        <span>{fb.icon}</span>
      </button>
    )
  }

  return (
    <div
      ref={mountRef}
      onClick={handleClick}
      role={onClick ? 'button' : 'img'}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel || `Interactive 3D ${variant}`}
      style={{ width: sizePx, height: sizePx }}
      className={`inline-block select-none ${interactive || onClick ? 'cursor-pointer' : ''} ${className}`}
    />
  )
}
