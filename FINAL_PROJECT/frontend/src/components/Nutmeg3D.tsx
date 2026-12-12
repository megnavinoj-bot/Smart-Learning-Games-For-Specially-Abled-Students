import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import NutmegMascot from './NutmegMascot'

export type Squirrel3DAction =
  | 'idle'
  | 'walk'
  | 'climb'
  | 'wave'
  | 'dance'
  | 'sleep'
  | 'cheer'
  | 'nibble'
  | 'flip'
  | 'guide'
  | 'hide'
  | 'peek'

export type NutmegAccessory = 'none' | 'crown' | 'beret' | 'scarf'

interface Nutmeg3DProps {
  action?: Squirrel3DAction
  facingLeft?: boolean
  calmMode?: boolean
  sizePx?: number
  accessory?: NutmegAccessory
  heartBurstTick?: number
  className?: string
  onClick?: () => void
}

function createHeartParticleGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, -0.04)
  s.bezierCurveTo(0.05, -0.01, 0.065, 0.045, 0.032, 0.055)
  s.bezierCurveTo(0.01, 0.06, 0, 0.035, 0, 0.025)
  s.bezierCurveTo(0, 0.035, -0.01, 0.06, -0.032, 0.055)
  s.bezierCurveTo(-0.065, 0.045, -0.05, -0.01, 0, -0.04)
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 4,
  })
  g.center()
  return g
}

function createShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60)
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)')
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.1)')
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

/** Soft plush stylized cartoon fur diffuse + gentle tactile bump maps */
function createPlushFurTextures(
  baseHex: string,
  highlightHex: string,
  shadowHex: string
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256
  const colorCanvas = document.createElement('canvas')
  colorCanvas.width = size
  colorCanvas.height = size
  const cCtx = colorCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bCtx = bumpCanvas.getContext('2d')!

  cCtx.fillStyle = baseHex
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, size, size)

  // Gentle velvety directional fur wisps (soft stylized plush feel)
  let seed = 2026
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let i = 0; i < 2200; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 8 + rand() * 14
    const tilt = (rand() - 0.5) * 2.6
    const roll = rand()
    cCtx.strokeStyle = roll > 0.54 ? highlightHex : roll < 0.22 ? shadowHex : baseHex
    cCtx.globalAlpha = 0.2 + rand() * 0.26
    cCtx.lineWidth = 1.4 + rand() * 1.8
    cCtx.lineCap = 'round'
    cCtx.beginPath()
    cCtx.moveTo(x, y)
    cCtx.lineTo(x + tilt, y + len)
    cCtx.stroke()

    const bumpShade = Math.floor(108 + rand() * 88)
    bCtx.strokeStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`
    bCtx.globalAlpha = 0.28
    bCtx.lineWidth = 1.6
    bCtx.lineCap = 'round'
    bCtx.beginPath()
    bCtx.moveTo(x, y)
    bCtx.lineTo(x + tilt, y + len)
    bCtx.stroke()
  }

  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(2, 2)

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(2, 2)

  return { map, bumpMap }
}

/** Cute knitted waffle-pattern acorn cap texture */
function createAcornCapTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 128
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#854d0e'
  ctx.fillRect(0, 0, size, size)

  const b = document.createElement('canvas')
  b.width = size
  b.height = size
  const bCtx = b.getContext('2d')!
  bCtx.fillStyle = '#606060'
  bCtx.fillRect(0, 0, size, size)

  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = (col + (row % 2) * 0.5) * (size / 9)
      const cy = row * (size / 9)
      ctx.fillStyle = row % 2 === 0 ? '#a16207' : '#713f12'
      ctx.beginPath()
      ctx.arc(cx, cy, 5.4, 0, Math.PI * 2)
      ctx.fill()

      bCtx.fillStyle = '#d4d4d4'
      bCtx.beginPath()
      bCtx.arc(cx, cy, 4.4, 0, Math.PI * 2)
      bCtx.fill()
    }
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.CanvasTexture(b)
  return { map, bumpMap }
}

/** Plump stylized rounded 3D cartoon leaf geometry */
function createCartoonLeafGeometry(scale = 1): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.22 * scale, 0.1 * scale, 0.34 * scale, 0.25 * scale, 0.2 * scale, 0.4 * scale)
  s.bezierCurveTo(0.32 * scale, 0.5 * scale, 0.26 * scale, 0.72 * scale, 0, 0.88 * scale)
  s.bezierCurveTo(-0.26 * scale, 0.72 * scale, -0.32 * scale, 0.5 * scale, -0.2 * scale, 0.4 * scale)
  s.bezierCurveTo(-0.34 * scale, 0.25 * scale, -0.22 * scale, 0.1 * scale, 0, 0)

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.032 * scale,
    bevelEnabled: true,
    bevelThickness: 0.014 * scale,
    bevelSize: 0.014 * scale,
    bevelSegments: 3,
  })
  geo.center()
  return geo
}

export default function Nutmeg3D({
  action = 'idle',
  facingLeft = false,
  calmMode = false,
  sizePx = 156,
  accessory = 'none',
  heartBurstTick = 0,
  className = '',
  onClick,
}: Nutmeg3DProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  const actionRef = useRef<Squirrel3DAction>(action)
  const facingLeftRef = useRef<boolean>(facingLeft)
  const calmRef = useRef<boolean>(calmMode)
  const accessoryRef = useRef<NutmegAccessory>(accessory)
  const flipStartRef = useRef<number>(0)
  const spawnHeartsRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (action === 'flip' && actionRef.current !== 'flip') {
      flipStartRef.current = performance.now()
    }
    actionRef.current = action
  }, [action])

  useEffect(() => {
    facingLeftRef.current = facingLeft
  }, [facingLeft])

  useEffect(() => {
    calmRef.current = calmMode
  }, [calmMode])

  useEffect(() => {
    accessoryRef.current = accessory
  }, [accessory])

  useEffect(() => {
    if (heartBurstTick > 0) spawnHeartsRef.current?.()
  }, [heartBurstTick])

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

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(sizePx, sizePx)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.12
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    pmremGenerator.compileEquirectangularShader()
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30)
    camera.position.set(0, 1.24, 4.35)
    camera.lookAt(0, 1.1, 0)

    // Original Bright Toybox Studio 3-Point Lighting (without RoomEnvironment flooding fur)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xfdba74, 1.5)
    scene.add(hemiLight)

    const sunKey = new THREE.DirectionalLight(0xfffbeb, 1.65)
    sunKey.position.set(2.4, 4.5, 4.4)
    scene.add(sunKey)

    const skyRim = new THREE.DirectionalLight(0xbae6fd, 0.95)
    skyRim.position.set(-2.8, 2.8, -2.2)
    scene.add(skyRim)

    const warmBounce = new THREE.PointLight(0xfef08a, 0.72, 6)
    warmBounce.position.set(0.2, 0.25, 2.2)
    scene.add(warmBounce)

    // Original Warm Honey-Tangerine Plush Cartoon Pelt Textures
    const mainPeltTex = createPlushFurTextures('#f07324', '#ffb15e', '#c2410c')
    const headPeltTex = createPlushFurTextures('#f57e2d', '#ffc078', '#c94a12')
    const dorsalTex = createPlushFurTextures('#b84514', '#ea580c', '#7c2d12')
    const creamPeltTex = createPlushFurTextures('#fffaf0', '#ffffff', '#fde6c8')
    const tailPeltTex = createPlushFurTextures('#ec681e', '#ffc278', '#9a3412')
    const capTex = createAcornCapTextures()

    // Original Velvety Stylized Plush Materials
    const furMainMat = new THREE.MeshPhysicalMaterial({
      map: mainPeltTex.map,
      bumpMap: mainPeltTex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.9,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0xfff7ed),
      emissive: new THREE.Color(0x7c2d12),
      emissiveIntensity: 0.08,
    })

    const furHeadMat = new THREE.MeshPhysicalMaterial({
      map: headPeltTex.map,
      bumpMap: headPeltTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.74,
      sheen: 0.92,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0xfffbeb),
      emissive: new THREE.Color(0x7c2d12),
      emissiveIntensity: 0.09,
    })

    const furDorsalMat = new THREE.MeshPhysicalMaterial({
      map: dorsalTex.map,
      bumpMap: dorsalTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.8,
      sheen: 0.72,
      sheenColor: new THREE.Color(0xfdba74),
      emissive: new THREE.Color(0x431407),
      emissiveIntensity: 0.06,
    })

    const furCreamMat = new THREE.MeshPhysicalMaterial({
      map: creamPeltTex.map,
      bumpMap: creamPeltTex.bumpMap,
      bumpScale: 0.01,
      roughness: 0.82,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xffffff),
      emissive: new THREE.Color(0xfef3c7),
      emissiveIntensity: 0.06,
    })

    const furTailMat = new THREE.MeshPhysicalMaterial({
      map: tailPeltTex.map,
      bumpMap: tailPeltTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.82,
      sheen: 0.95,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0xfef3c7),
      emissive: new THREE.Color(0x7c2d12),
      emissiveIntensity: 0.08,
    })

    const peachEarMat = new THREE.MeshStandardMaterial({
      color: 0xffb3c1,
      roughness: 0.72,
      emissive: new THREE.Color(0xfb7185),
      emissiveIntensity: 0.08,
    })
    const noseCandyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0xe11d48),
      emissiveIntensity: 0.12,
      envMap: envTarget.texture,
      envMapIntensity: 0.6,
    })
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x3b1b0a, roughness: 0.15 })
    const pupilMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1020,
      roughness: 0.03,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.75,
    })
    const lashMat = new THREE.MeshStandardMaterial({ color: 0x2c1205, roughness: 0.5 })
    const browMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 })
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x6c240c, roughness: 0.45 })
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const whiskerMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      roughness: 0.35,
      transparent: true,
      opacity: 0.92,
    })
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 })
    const cheekBlushMat = new THREE.MeshStandardMaterial({
      color: 0xff7b89,
      roughness: 0.75,
      emissive: new THREE.Color(0xf43f5e),
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0.88,
    })
    const acornCapMat = new THREE.MeshStandardMaterial({
      map: capTex.map,
      bumpMap: capTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.65,
    })
    const acornNutMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      roughness: 0.22,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    })
    const starGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    })
    const leafMatRich = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6, side: THREE.DoubleSide })
    const leafMatBright = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.56, side: THREE.DoubleSide })
    const leafMatAutumn = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.58, side: THREE.DoubleSide })

    // Ground Contact Shadow
    const shadowTex = createShadowTexture()
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.05),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    )
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.set(0, 0.01, 0)
    scene.add(shadowMesh)

    const root = new THREE.Group()
    scene.add(root)

    // ─── Cute Chubby Acorn-Shaped Cartoon Torso (1:1.3 Chibi Appeal Ratio!) ───
    const torsoGroup = new THREE.Group()
    torsoGroup.position.set(0, 0.5, 0)
    root.add(torsoGroup)

    const torsoProfile = [
      new THREE.Vector2(0.01, -0.36),
      new THREE.Vector2(0.3, -0.29),
      new THREE.Vector2(0.41, -0.1),
      new THREE.Vector2(0.37, 0.1),
      new THREE.Vector2(0.29, 0.26),
      new THREE.Vector2(0.19, 0.36),
      new THREE.Vector2(0.01, 0.4),
    ]
    const torsoLathe = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 28), furMainMat)
    torsoLathe.scale.set(0.98, 1, 1.04)
    torsoGroup.add(torsoLathe)

    // Warm Dorsal Saddle
    const dorsalCoat = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 16), furDorsalMat)
    dorsalCoat.position.set(0, 0.02, -0.15)
    dorsalCoat.scale.set(0.84, 1.04, 0.68)
    torsoGroup.add(dorsalCoat)

    // Fluffy Heart-Shaped Cream Tummy Bib (set proud of torso so it displays cleanly)
    const bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), furCreamMat)
    bellyMesh.position.set(0, -0.015, 0.248)
    bellyMesh.scale.set(0.88, 1.0, 0.64)
    torsoGroup.add(bellyMesh)

    // ─── Oversized Huggable Kawaii Squirrel Head ───
    const headPivot = new THREE.Group()
    headPivot.position.set(0, 0.38, 0.04)
    torsoGroup.add(headPivot)

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.44, 30, 24), furHeadMat)
    cranium.position.set(0, 0.23, 0)
    cranium.scale.set(1.06, 0.94, 1.0)
    headPivot.add(cranium)

    // Soft Chubby Muzzle Pads (short cute button-muzzle with ':3' puff!)
    const snoutPadL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 16), furCreamMat)
    snoutPadL.position.set(-0.082, 0.088, 0.335)
    snoutPadL.scale.set(1.05, 0.88, 0.92)
    headPivot.add(snoutPadL)

    const snoutPadR = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 16), furCreamMat)
    snoutPadR.position.set(0.082, 0.088, 0.335)
    snoutPadR.scale.set(1.05, 0.88, 0.92)
    headPivot.add(snoutPadR)

    const chinMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), furCreamMat)
    chinMesh.position.set(0, 0.015, 0.31)
    chinMesh.scale.set(1.12, 0.72, 0.88)
    headPivot.add(chinMesh)

    // Plump Rosy Cheeks & Soft Glowing Blush Circles
    const cheekGeo = new THREE.SphereGeometry(0.175, 20, 16)
    const cheekL = new THREE.Mesh(cheekGeo, furCreamMat)
    cheekL.position.set(-0.27, 0.08, 0.23)
    cheekL.scale.set(1.08, 0.92, 0.88)
    headPivot.add(cheekL)

    const cheekR = new THREE.Mesh(cheekGeo, furCreamMat)
    cheekR.position.set(0.27, 0.08, 0.23)
    cheekR.scale.set(1.08, 0.92, 0.88)
    headPivot.add(cheekR)

    const blushGeo = new THREE.SphereGeometry(0.068, 14, 14)
    const blushL = new THREE.Mesh(blushGeo, cheekBlushMat)
    blushL.position.set(-0.305, 0.082, 0.362)
    blushL.rotation.y = -0.45
    blushL.scale.set(1.18, 0.72, 0.32)
    headPivot.add(blushL)
    const blushR = new THREE.Mesh(blushGeo, cheekBlushMat)
    blushR.position.set(0.305, 0.082, 0.362)
    blushR.rotation.y = 0.45
    blushR.scale.set(1.18, 0.72, 0.32)
    headPivot.add(blushR)

    // Cute Rosy Candy Button Nose (heart-rounded pill + specular sparkle)
    const nosePivot = new THREE.Group()
    nosePivot.position.set(0, 0.16, 0.49)
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 16), noseCandyMat)
    noseTip.scale.set(1.25, 0.92, 0.88)
    nosePivot.add(noseTip)
    const noseShine = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), shineMat)
    noseShine.position.set(-0.02, 0.024, 0.048)
    nosePivot.add(noseShine)
    headPivot.add(nosePivot)

    // Irresistible Cartoon ":3" Smile Arc + Cute Single Rounded Tooth!
    const smileGroup = new THREE.Group()
    smileGroup.position.set(0, 0.058, 0.478)
    const smileL = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 14, Math.PI * 0.95), mouthMat)
    smileL.position.set(-0.042, 0.01, 0)
    smileL.rotation.z = Math.PI
    const smileR = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 14, Math.PI * 0.95), mouthMat)
    smileR.position.set(0.042, 0.01, 0)
    smileR.rotation.z = Math.PI
    smileGroup.add(smileL, smileR)
    headPivot.add(smileGroup)

    const teethGroup = new THREE.Group()
    teethGroup.position.set(0, 0.022, 0.466)
    const toothMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.018, 4, 10), toothMat)
    toothMesh.scale.set(1.15, 1.0, 0.55)
    teethGroup.add(toothMesh)
    headPivot.add(teethGroup)

    // ─── Live 3D Wardrobe Accessories for Nutmeg ───
    const accGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd028,
      metalness: 0.45,
      roughness: 0.14,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.9,
    })
    const accGemMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.95,
    })
    const accCrimsonMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.62,
    })

    const crownGroup = new THREE.Group()
    crownGroup.position.set(0, 0.58, 0.02)
    crownGroup.rotation.x = -0.1
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 12, 28), accGoldMat)
    crownBand.rotation.x = Math.PI / 2
    crownGroup.add(crownBand)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 12), accGoldMat)
      peak.position.set(Math.sin(a) * 0.165, 0.07, Math.cos(a) * 0.165)
      crownGroup.add(peak)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), i === 0 ? accGemMat : accGoldMat)
      tip.position.set(Math.sin(a) * 0.165, 0.14, Math.cos(a) * 0.165)
      crownGroup.add(tip)
    }
    crownGroup.visible = accessory === 'crown'
    headPivot.add(crownGroup)

    const beretGroup = new THREE.Group()
    beretGroup.position.set(0.04, 0.56, 0.0)
    beretGroup.rotation.set(-0.08, 0, -0.22)
    const beretMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      roughness: 0.65,
      sheen: 0.85,
      sheenColor: new THREE.Color(0xa7f3d0),
    })
    const beretCap = new THREE.Mesh(new THREE.SphereGeometry(0.29, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), beretMat)
    beretCap.scale.set(1.08, 0.52, 1.05)
    beretGroup.add(beretCap)
    const beretRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 10, 24), accGoldMat)
    beretRim.rotation.x = Math.PI / 2
    beretGroup.add(beretRim)
    const beretStem = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.06, 6, 8), acornCapMat)
    beretStem.position.set(0, 0.15, 0)
    beretGroup.add(beretStem)
    beretGroup.visible = accessory === 'beret'
    headPivot.add(beretGroup)

    const scarfGroup = new THREE.Group()
    scarfGroup.position.set(0, 0.34, 0.04)
    const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.052, 12, 26), accCrimsonMat)
    scarfCollar.rotation.x = Math.PI / 2 + 0.18
    scarfGroup.add(scarfCollar)
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.045), accCrimsonMat)
    scarfTail.position.set(0.11, -0.14, 0.26)
    scarfTail.rotation.set(-0.22, 0, -0.18)
    scarfGroup.add(scarfTail)
    const scarfPin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), accGoldMat)
    scarfPin.position.set(0.1, -0.02, 0.28)
    scarfGroup.add(scarfPin)
    scarfGroup.visible = accessory === 'scarf'
    torsoGroup.add(scarfGroup)

    // Cute Curved Cartoon Whiskers (3 per cheek)
    const whiskerGroupL = new THREE.Group()
    whiskerGroupL.position.set(-0.19, 0.1, 0.42)
    const whiskerGroupR = new THREE.Group()
    whiskerGroupR.position.set(0.19, 0.1, 0.42)
    ;[-0.2, 0, 0.2].forEach((angleY, idx) => {
      const len = idx === 1 ? 0.24 : 0.2
      const wGeo = new THREE.CylinderGeometry(0.004, 0.007, len, 6)
      wGeo.rotateZ(Math.PI / 2)

      const wL = new THREE.Mesh(wGeo, whiskerMat)
      wL.position.set(-len * 0.5, (idx - 1) * 0.022, 0)
      wL.rotation.set(0, 0.15 + angleY * 0.35, angleY)
      whiskerGroupL.add(wL)

      const wR = new THREE.Mesh(wGeo, whiskerMat)
      wR.position.set(len * 0.5, (idx - 1) * 0.022, 0)
      wR.rotation.set(0, -0.15 - angleY * 0.35, -angleY)
      whiskerGroupR.add(wR)
    })
    headPivot.add(whiskerGroupL, whiskerGroupR)

    // Big Sparkling Kawaii Cartoon Eyes + Expressive Rounded Eyebrows!
    const makeEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group()
      eyeGroup.position.set(side * 0.195, 0.25, 0.375)
      eyeGroup.rotation.y = side * 0.14

      // Soft bright eye-ring border
      const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.022, 10, 24), furCreamMat)
      eyeRing.position.z = -0.018
      eyeGroup.add(eyeRing)

      // Thick cute lash-line halo
      const lashArc = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.015, 8, 20, Math.PI * 0.9), lashMat)
      lashArc.position.z = 0.025
      lashArc.rotation.z = Math.PI * 0.05
      eyeGroup.add(lashArc)

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.106, 22, 18), irisMat)
      iris.scale.set(1, 1.08, 0.68)
      eyeGroup.add(iris)

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 16), pupilMat)
      pupil.position.z = 0.02
      pupil.scale.set(1, 1.08, 0.62)
      eyeGroup.add(pupil)

      // Oversized Anime/Pixar Twin Catchlights!
      const specMain = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), shineMat)
      specMain.position.set(side * 0.02, 0.038, 0.068)
      eyeGroup.add(specMain)

      const specRim = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), shineMat)
      specRim.position.set(-side * 0.026, -0.028, 0.064)
      eyeGroup.add(specRim)

      const specTiny = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), shineMat)
      specTiny.position.set(side * 0.038, -0.008, 0.064)
      eyeGroup.add(specTiny)

      // Smooth Rotating Plush Eyelid Hood (wide open bright eyes by default)
      const lidGeo = new THREE.SphereGeometry(0.114, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)
      const eyelid = new THREE.Mesh(lidGeo, furHeadMat)
      eyelid.rotation.x = -1.45
      eyeGroup.add(eyelid)

      // Expressive Floating Plush Eyebrow Pill
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.068, 6, 10), browMat)
      brow.position.set(side * 0.01, 0.158, 0.048)
      brow.rotation.z = Math.PI / 2 - side * 0.15
      eyeGroup.add(brow)

      headPivot.add(eyeGroup)
      return { eyeGroup, pupil, eyelid, brow }
    }
    const eyeL = makeEye(-1)
    const eyeR = makeEye(1)

    // Plump Rounded Plush Cartoon Ears with Cute Curled Tuft Puffs
    const makeEar = (side: -1 | 1) => {
      const earPivot = new THREE.Group()
      earPivot.position.set(side * 0.29, 0.51, -0.02)
      earPivot.rotation.set(-0.06, side * 0.16, side * -0.26)

      const outerShell = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 16), furDorsalMat)
      outerShell.position.set(0, 0.14, 0)
      outerShell.scale.set(0.88, 1.32, 0.52)
      earPivot.add(outerShell)

      const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 14), peachEarMat)
      innerEar.position.set(0, 0.13, 0.058)
      innerEar.scale.set(0.8, 1.2, 0.36)
      earPivot.add(innerEar)

      // Adorable rounded ear-tip curl puffs (3 soft drops instead of sharp cones)
      ;[
        { x: -0.032, y: 0.33, r: 0.03, rz: 0.25 },
        { x: 0, y: 0.35, r: 0.038, rz: 0 },
        { x: 0.032, y: 0.33, r: 0.03, rz: -0.25 },
      ].forEach((puff) => {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(puff.r, 12, 10), furHeadMat)
        drop.position.set(puff.x, puff.y, 0)
        drop.scale.set(0.8, 1.55, 0.75)
        drop.rotation.z = puff.rz
        earPivot.add(drop)
      })

      headPivot.add(earPivot)
      return earPivot
    }
    const earL = makeEar(-1)
    const earR = makeEar(1)

    // Chubby Little Toy-Like Arms with Soft Rounded Paws
    const makeArm = (side: -1 | 1) => {
      const armPivot = new THREE.Group()
      armPivot.position.set(side * 0.3, 0.12, 0.14)

      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.12, 8, 14), furHeadMat)
      upper.position.set(side * 0.02, -0.06, 0.06)
      upper.rotation.x = -0.45
      armPivot.add(upper)

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), furCreamMat)
      paw.position.set(side * 0.03, -0.15, 0.14)
      paw.scale.set(0.95, 0.78, 1.1)
      armPivot.add(paw)

      // 3 cozy nubby cream paw-toes + cute pink palm pad
      ;[-0.028, 0, 0.028].forEach((fx) => {
        const finger = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), furCreamMat)
        finger.position.set(side * 0.03 + fx, -0.155, 0.228)
        armPivot.add(finger)
      })
      const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), peachEarMat)
      pawPad.position.set(side * 0.03, -0.185, 0.16)
      pawPad.scale.set(1.1, 0.45, 1.0)
      armPivot.add(pawPad)

      torsoGroup.add(armPivot)
      return armPivot
    }
    const armL = makeArm(-1)
    const armR = makeArm(1)

    // Oversized Cute Golden Cartoon Acorn (for 'nibble')
    const acornGroup = new THREE.Group()
    const acornNut = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 18), acornNutMat)
    acornNut.scale.set(0.9, 1.12, 0.9)
    acornGroup.add(acornNut)
    const acornPoint = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), acornNutMat)
    acornPoint.position.set(0, -0.15, 0)
    acornPoint.scale.set(0.8, 1.4, 0.8)
    acornGroup.add(acornPoint)
    const acornCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      acornCapMat
    )
    acornCap.position.set(0, 0.045, 0)
    acornGroup.add(acornCap)
    const acornStem = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.06, 6, 8), acornCapMat)
    acornStem.position.set(0.015, 0.21, 0)
    acornStem.rotation.z = -0.2
    acornGroup.add(acornStem)
    acornGroup.position.set(0, 0.12, 0.5)
    acornGroup.visible = false
    torsoGroup.add(acornGroup)

    // Glowing Star Companion Beacon (for 'guide')
    const starBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.135, 0), starGlowMat)
    starBeacon.position.set(0.32, 0.24, 0.48)
    starBeacon.visible = false
    torsoGroup.add(starBeacon)

    // Chubby Rounded Hips & Soft Cushion Paws
    const makeLeg = (side: -1 | 1) => {
      const legPivot = new THREE.Group()
      legPivot.position.set(side * 0.26, 0.25, -0.02)

      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.185, 18, 16), furMainMat)
      haunch.scale.set(0.92, 1.05, 1.15)
      legPivot.add(haunch)

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), furCreamMat)
      foot.position.set(0, -0.17, 0.14)
      foot.scale.set(0.94, 0.55, 1.42)
      legPivot.add(foot)

      root.add(legPivot)
      return legPivot
    }
    const legL = makeLeg(-1)
    const legR = makeLeg(1)

    // ─── Seamless Thick Plush 9-Segment Squirrel Tail (Zero Pinch Rings, Safely Behind Head!) ───
    const tailAnchor = new THREE.Group()
    tailAnchor.position.set(0, 0.24, -0.38)
    tailAnchor.rotation.set(-1.48, -0.38, 0.16)
    root.add(tailAnchor)

    const tailSpecs = [
      { r: 0.13, len: 0.19, mat: furDorsalMat, curl: 0.0 },
      { r: 0.19, len: 0.21, mat: furTailMat, curl: 0.34 },
      { r: 0.25, len: 0.22, mat: furTailMat, curl: 0.36 },
      { r: 0.3, len: 0.23, mat: furMainMat, curl: 0.32 },
      { r: 0.33, len: 0.23, mat: furHeadMat, curl: 0.24 },
      { r: 0.32, len: 0.21, mat: furHeadMat, curl: 0.12 },
      { r: 0.27, len: 0.19, mat: furTailMat, curl: -0.14 },
      { r: 0.2, len: 0.17, mat: furCreamMat, curl: -0.28 },
      { r: 0.12, len: 0.13, mat: furCreamMat, curl: -0.34 },
    ]
    const tailSegs: THREE.Group[] = []
    let parentJoint: THREE.Group = tailAnchor

    tailSpecs.forEach((spec, idx) => {
      const segGroup = new THREE.Group()
      if (idx > 0) {
        segGroup.position.set(0, tailSpecs[idx - 1].len, 0)
      }

      // Seamless overlapping CapsuleGeometry bridges joints smoothly with no segmented ring creases!
      const core = new THREE.Mesh(
        new THREE.CapsuleGeometry(spec.r, spec.len * 0.94, 10, 18),
        spec.mat
      )
      core.scale.set(0.96, 1.0, 1.2)
      core.position.set(0, spec.len * 0.5, 0)
      segGroup.add(core)

      // Lush elongated fur-pillow wraps for extra-thick plush volume
      if (idx >= 1 && idx <= 7) {
        const tuftMat = idx >= 6 ? furCreamMat : idx >= 4 ? furHeadMat : furTailMat
        const crestPlume = new THREE.Mesh(
          new THREE.SphereGeometry(spec.r * 0.88, 16, 14),
          tuftMat
        )
        crestPlume.position.set(0, spec.len * 0.55, -spec.r * 0.36)
        crestPlume.scale.set(0.9, 1.65, 1.02)
        segGroup.add(crestPlume)

        // Subtle soft side fur feathers along tail contour
        ;[-0.45, 0.45].forEach((sideAng) => {
          const wisp = new THREE.Mesh(
            new THREE.SphereGeometry(spec.r * 0.58, 12, 10),
            idx >= 6 ? furCreamMat : furTailMat
          )
          wisp.position.set(Math.sin(sideAng) * spec.r * 0.62, spec.len * 0.5, -spec.r * 0.12)
          wisp.scale.set(0.75, 1.55, 0.85)
          segGroup.add(wisp)
        })
      }

      // Lush rounded cream brush tip
      if (idx === tailSpecs.length - 1) {
        const tipBrush = new THREE.Mesh(
          new THREE.ConeGeometry(spec.r * 1.05, spec.len * 1.65, 14),
          furCreamMat
        )
        tipBrush.position.set(0, spec.len * 0.9, -0.02)
        tipBrush.rotation.x = -0.22
        segGroup.add(tipBrush)
      }

      parentJoint.add(segGroup)
      tailSegs.push(segGroup)
      parentJoint = segGroup
    })

    // ─── Foreground Chubby 3D Cartoon Leaf Bush (for Hide & Peek) ───
    const bushGroup = new THREE.Group()
    bushGroup.position.set(0, -1.25, 0.72)
    const leafGeoLarge = createCartoonLeafGeometry(0.72)
    const leafGeoSmall = createCartoonLeafGeometry(0.55)

    const leafDefs = [
      { x: -0.46, y: 0.28, rz: 0.52, rx: -0.22, geo: leafGeoLarge, mat: leafMatRich },
      { x: -0.18, y: 0.36, rz: 0.16, rx: -0.16, geo: leafGeoLarge, mat: leafMatBright },
      { x: 0.18, y: 0.36, rz: -0.18, rx: -0.18, geo: leafGeoLarge, mat: leafMatRich },
      { x: 0.46, y: 0.28, rz: -0.5, rx: -0.22, geo: leafGeoLarge, mat: leafMatBright },
      { x: -0.32, y: 0.22, rz: 0.4, rx: -0.3, geo: leafGeoSmall, mat: leafMatAutumn },
      { x: 0.02, y: 0.24, rz: 0.04, rx: -0.28, geo: leafGeoSmall, mat: leafMatBright },
      { x: 0.34, y: 0.22, rz: -0.36, rx: -0.3, geo: leafGeoSmall, mat: leafMatRich },
    ]
    leafDefs.forEach((ld) => {
      const m = new THREE.Mesh(ld.geo, ld.mat)
      m.position.set(ld.x, ld.y, 0)
      m.rotation.set(ld.rx, 0, ld.rz)
      bushGroup.add(m)
    })
    scene.add(bushGroup)

    // Floating Pastel Sparkles, Magic Dust & 3D Hearts
    const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = []
    const particleGeo = new THREE.OctahedronGeometry(0.052, 0)
    const heartGeo = createHeartParticleGeo()
    const spawnParticle = (color: number, x: number, y: number, z: number, vyBoost = 0.025, useHeart = false) => {
      if (particles.length > 22 || calmRef.current) return
      const m = new THREE.Mesh(
        useHeart ? heartGeo : particleGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
      )
      m.position.set(x, y, z)
      scene.add(m)
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 0.034,
        vy: vyBoost + Math.random() * 0.022,
        vz: (Math.random() - 0.5) * 0.025,
        life: 1.0,
      })
    }
    spawnHeartsRef.current = () => {
      for (let i = 0; i < 6; i++) {
        spawnParticle(i % 2 === 0 ? 0xfb7185 : 0xfbbf24, (Math.random() - 0.5) * 0.55, 1.35, 0.35, 0.026, i % 2 === 0)
      }
    }

    const pointerTarget = { x: 0, y: 0 }
    const handlePointer = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      pointerTarget.x = Math.max(-1, Math.min(1, (e.clientX - cx) / 280))
      pointerTarget.y = Math.max(-1, Math.min(1, (cy - e.clientY) / 240))
    }
    window.addEventListener('pointermove', handlePointer, { passive: true })

    let rafId = 0
    let lastParticleTime = 0
    const startClock = performance.now()

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)
      const t = (now - startClock) * 0.001
      const curAction = actionRef.current
      const isCalm = calmRef.current
      const dirSign = facingLeftRef.current ? -1 : 1

      // Hero three-quarter cute angle (shows full tail S-curve silhouette + bright face!)
      const targetYaw =
        curAction === 'walk'
          ? dirSign * 0.78
          : curAction === 'climb'
          ? dirSign * 1.18
          : curAction === 'guide'
          ? dirSign * 0.34
          : dirSign * 0.24
      root.rotation.y += (targetYaw - root.rotation.y) * 0.11

      // Playful curious head tilt + smooth pointer gaze
      const curiousTilt = isCalm ? 0 : Math.sin(t * 1.1) * 0.09
      const lookYaw = curAction === 'hide' ? Math.sin(t * 1.6) * 0.22 : pointerTarget.x * 0.36
      const lookPitch = curAction === 'climb' ? -0.45 : curAction === 'hide' ? -0.04 : -pointerTarget.y * 0.18
      headPivot.rotation.y += (lookYaw - headPivot.rotation.y) * 0.14
      headPivot.rotation.x += (lookPitch - headPivot.rotation.x) * 0.14
      headPivot.rotation.z += (curiousTilt - headPivot.rotation.z) * 0.1

      // Expressive Big Pupil Gaze
      const pxShift = pointerTarget.x * 0.02
      const pyShift = pointerTarget.y * 0.016
      eyeL.pupil.position.x = pxShift
      eyeL.pupil.position.y = pyShift
      eyeR.pupil.position.x = pxShift
      eyeR.pupil.position.y = pyShift

      // Smooth Rotating Cartoon Eyelids (wide bright open eye by default + blink/squint/sleep)
      const blinkCycle = t % 3.4
      const lidTarget =
        curAction === 'sleep'
          ? 0.08
          : curAction === 'cheer' || curAction === 'dance'
          ? -0.62
          : blinkCycle > 3.24 && blinkCycle < 3.38
          ? 0.06
          : -1.44
      eyeL.eyelid.rotation.x += (lidTarget - eyeL.eyelid.rotation.x) * 0.36
      eyeR.eyelid.rotation.x += (lidTarget - eyeR.eyelid.rotation.x) * 0.36

      // Expressive Floating Eyebrow Reactions
      const browBounce =
        curAction === 'cheer' || curAction === 'peek'
          ? 0.194 + Math.sin(t * 8) * 0.012
          : curAction === 'guide'
          ? 0.186
          : curAction === 'hide'
          ? 0.15
          : 0.158 + Math.sin(t * 2.2) * 0.005
      eyeL.brow.position.y += (browBounce - eyeL.brow.position.y) * 0.2
      eyeR.brow.position.y += (browBounce - eyeR.brow.position.y) * 0.2

      // Cute Nose-Boop Sniff & Whisker Wiggle
      const isSniffing = Math.sin(t * 1.5) > 0.4 && !isCalm
      const sniffPulse = isSniffing || curAction === 'nibble' ? Math.sin(t * 20) * 0.02 : 0
      nosePivot.position.y = 0.16 + sniffPulse
      nosePivot.rotation.x = sniffPulse * 4.0
      whiskerGroupL.rotation.z = sniffPulse * 5.0
      whiskerGroupR.rotation.z = -sniffPulse * 5.0

      // Springy Plush Ear Wiggles
      const earBob = isCalm ? 0 : Math.sin(t * 4.2) * 0.055
      const earDroop = curAction === 'hide' ? 0.22 : 0
      earL.rotation.z = 0.26 + earBob - earDroop * 0.5
      earR.rotation.z = -0.26 - earBob + earDroop * 0.5
      earL.rotation.x = -0.06 + earDroop
      earR.rotation.x = -0.06 + earDroop

      acornGroup.visible = curAction === 'nibble'
      starBeacon.visible = curAction === 'guide'
      teethGroup.scale.y = curAction === 'nibble' || curAction === 'cheer' ? 1.2 : 0.9
      const curAcc = accessoryRef.current
      crownGroup.visible = curAcc === 'crown'
      beretGroup.visible = curAcc === 'beret'
      scarfGroup.visible = curAcc === 'scarf'

      let rootY = 0
      let rootRotX = 0
      let rootRotYAdd = 0
      let torsoPitch = 0
      let squashX = 1
      let squashY = 1
      const breath = 1 + Math.sin(t * (curAction === 'sleep' ? 1.5 : 2.8)) * (isCalm ? 0.012 : 0.032)

      if (curAction === 'walk' && !isCalm) {
        // Bouncy Pixar-Style Hop Scamper
        const stride = t * 11.4
        const boundAir = Math.max(0, Math.sin(stride))
        rootY = boundAir * 0.3
        torsoPitch = 0.24 + Math.cos(stride) * 0.12
        squashY = 0.9 + boundAir * 0.16
        squashX = 1.1 - boundAir * 0.08
        legL.rotation.x = Math.sin(stride) * 0.78
        legR.rotation.x = Math.sin(stride + 0.55) * 0.78
        armL.rotation.x = -Math.sin(stride) * 0.72
        armR.rotation.x = -Math.sin(stride + 0.55) * 0.72
        armL.rotation.z = -0.1
        armR.rotation.z = 0.1

        if (now - lastParticleTime > 170) {
          lastParticleTime = now
          spawnParticle(0xfde68a, -dirSign * 0.3, 0.08, -0.1, 0.018)
        }
      } else if (curAction === 'climb') {
        // Authentic bark-hugging double-hitch squirrel tree climb!
        const climbPhase = t * (isCalm ? 6.5 : 15.5)
        const reach = Math.sin(climbPhase)
        const hitchPulse = Math.max(0, Math.sin(climbPhase * 0.5))
        rootY = 0.04 + hitchPulse * 0.1
        torsoPitch = 0.52 + Math.cos(climbPhase) * 0.08
        squashY = 1.05 + Math.abs(reach) * 0.07
        squashX = 0.95 - Math.abs(reach) * 0.03
        armL.rotation.set(-1.68 + reach * 0.62, 0.18, -0.14)
        armR.rotation.set(-1.68 - reach * 0.62, -0.18, 0.14)
        legL.rotation.set(0.28 - reach * 0.72, 0, 0)
        legR.rotation.set(0.28 + reach * 0.72, 0, 0)
        if (!isCalm && now - lastParticleTime > 180) {
          lastParticleTime = now
          spawnParticle(0x4ade80, (Math.random() - 0.5) * 0.45, 0.85, 0.1, 0.016)
        }
      } else if (curAction === 'nibble') {
        const chew = Math.sin(t * 15)
        torsoPitch = -0.03 + chew * 0.03
        headPivot.rotation.x += 0.12 + chew * 0.06
        cheekL.scale.set(1.1 + Math.max(0, chew) * 0.2, 0.94 + Math.max(0, chew) * 0.12, 0.9)
        cheekR.scale.set(1.1 + Math.max(0, chew) * 0.2, 0.94 + Math.max(0, chew) * 0.12, 0.9)
        armL.rotation.set(-0.98 + chew * 0.14, 0.34, 0.36)
        armR.rotation.set(-0.98 - chew * 0.14, -0.34, -0.36)
        acornGroup.rotation.y = t * 2.4
        acornGroup.position.y = 0.14 + chew * 0.02
        legL.rotation.x = -0.16
        legR.rotation.x = -0.16
        if (now - lastParticleTime > 260) {
          lastParticleTime = now
          spawnParticle(0xfbbf24, 0, 0.55, 0.5, 0.016)
        }
      } else if (curAction === 'flip' && !isCalm) {
        const elapsed = Math.min(1.0, (now - flipStartRef.current) / 900)
        const arc = Math.sin(elapsed * Math.PI)
        rootY = arc * 0.72
        rootRotX = -elapsed * Math.PI * 2
        squashY = elapsed > 0.86 ? 0.8 + (1 - elapsed) * 0.2 : 1 + arc * 0.1
        squashX = elapsed > 0.86 ? 1.2 : 1 - arc * 0.05
        armL.rotation.set(-0.5, 0, -0.95)
        armR.rotation.set(-0.5, 0, 0.95)
        if (now - lastParticleTime > 90) {
          lastParticleTime = now
          spawnParticle(0xf472b6, (Math.random() - 0.5) * 0.5, rootY + 0.55, 0.1, 0.03)
        }
      } else if (curAction === 'cheer') {
        const hop = Math.abs(Math.sin(t * 6.8))
        rootY = hop * 0.26
        squashY = 0.92 + hop * 0.14
        squashX = 1.08 - hop * 0.06
        torsoPitch = Math.sin(t * 6.8) * 0.08
        armL.rotation.set(-0.72, 0, -0.92 + Math.sin(t * 10) * 0.28)
        armR.rotation.set(-0.72, 0, 0.92 - Math.sin(t * 10) * 0.28)
        legL.rotation.x = -hop * 0.2
        legR.rotation.x = -hop * 0.2
        if (now - lastParticleTime > 210) {
          lastParticleTime = now
          spawnParticle(Math.random() > 0.5 ? 0xfbbf24 : 0xf472b6, (Math.random() - 0.5) * 0.65, 0.95, 0.2, 0.024)
        }
      } else if (curAction === 'wave') {
        rootY = isCalm ? 0.02 : Math.abs(Math.sin(t * 5.2)) * 0.12
        torsoPitch = -0.04
        armL.rotation.set(-0.5, 0.2, 0.16)
        armR.rotation.set(-1.35, 0, 0.6 + Math.sin(t * 9.5) * 0.38)
        if (now - lastParticleTime > 260) {
          lastParticleTime = now
          spawnParticle(0xf472b6, 0.2, 0.95, 0.2, 0.022)
        }
      } else if (curAction === 'dance') {
        const beat = Math.sin(t * 7.8)
        rootY = Math.abs(beat) * 0.25
        rootRotYAdd = Math.cos(t * 3.9) * 0.35
        torsoPitch = Math.sin(t * 7.8) * 0.1
        armL.rotation.set(-0.9, 0, -0.75 + beat * 0.4)
        armR.rotation.set(-0.9, 0, 0.75 + beat * 0.4)
        legL.rotation.x = beat * 0.22
        legR.rotation.x = -beat * 0.22
        if (now - lastParticleTime > 200) {
          lastParticleTime = now
          spawnParticle(Math.random() > 0.5 ? 0xfacc15 : 0x38bdf8, (Math.random() - 0.5) * 0.65, 1.0, 0.2, 0.024)
        }
      } else if (curAction === 'sleep') {
        rootY = -0.1
        torsoPitch = 0.24
        headPivot.rotation.x += 0.26
        armL.rotation.set(-0.75, 0.2, 0.15)
        armR.rotation.set(-0.75, -0.2, -0.15)
        legL.rotation.x = -0.28
        legR.rotation.x = -0.28
      } else if (curAction === 'guide') {
        torsoPitch = 0.05
        armR.rotation.set(-0.98 + Math.sin(t * 4.5) * 0.16, 0, 0.48)
        armL.rotation.set(-0.26, 0, -0.15)
        starBeacon.rotation.y = t * 2.5
        starBeacon.position.y = 0.24 + Math.sin(t * 3.5) * 0.06
        starBeacon.position.x = dirSign * 0.36
      } else if (curAction === 'hide') {
        rootY = -0.22
        torsoPitch = 0.08
        armL.rotation.set(-0.75, 0.22, 0.28)
        armR.rotation.set(-0.75, -0.22, -0.28)
        legL.rotation.x = -0.32
        legR.rotation.x = -0.32
      } else if (curAction === 'peek') {
        rootY = 0.02 + Math.sin(t * 3.4) * 0.04
        torsoPitch = 0.03
        armR.rotation.set(-0.82, 0, 0.84 + Math.sin(t * 7.5) * 0.32)
        armL.rotation.set(-0.44, 0, -0.16)
      } else {
        // Super Cute Bouncy Plush Idle (happy gentle bob + paws tucked lovingly)
        rootY = isCalm ? 0 : Math.abs(Math.sin(t * 1.9)) * 0.03
        torsoPitch = isCalm ? 0 : Math.sin(t * 1.9) * 0.025
        cheekL.scale.set(1.08, 0.92, 0.88)
        cheekR.scale.set(1.08, 0.92, 0.88)
        armL.rotation.set(-0.56 + Math.sin(t * 2.2) * 0.04, 0.24, 0.18)
        armR.rotation.set(-0.56 + Math.cos(t * 2.2) * 0.04, -0.24, -0.18)
        legL.rotation.x = 0
        legR.rotation.x = 0
      }

      // Stylized Chubby 3D Foliage Bush Emergence
      const bushTargetY = curAction === 'hide' || curAction === 'peek' ? 0.1 : -1.15
      bushGroup.position.y += (bushTargetY - bushGroup.position.y) * 0.14
      bushGroup.visible = bushGroup.position.y > -0.95
      if (bushGroup.visible && !isCalm) {
        bushGroup.rotation.z = Math.sin(t * 2.4) * 0.03
      }

      root.position.y += (rootY - root.position.y) * 0.26
      if (curAction === 'flip' && !isCalm) {
        root.rotation.x = rootRotX
      } else {
        root.rotation.x += (0 - root.rotation.x) * 0.25
      }
      if (curAction === 'dance' && !isCalm) {
        root.rotation.y = targetYaw + rootRotYAdd
      }
      root.scale.set(
        squashX + (breath - 1) * 0.45,
        squashY * breath,
        squashX + (breath - 1) * 0.45
      )
      torsoGroup.rotation.x += (torsoPitch - torsoGroup.rotation.x) * 0.2

      const heightRatio = Math.max(0.35, 1 - Math.max(0, root.position.y) * 0.52)
      shadowMesh.visible = curAction !== 'climb'
      shadowMesh.scale.setScalar(curAction === 'hide' ? 0.95 : heightRatio)

      // Sculpted 9-Segment Squirrel Tail S-Wave (strictly clear behind head at all times)
      const tailSpeed =
        curAction === 'walk' || curAction === 'climb'
          ? 10.2
          : curAction === 'cheer' || curAction === 'nibble'
          ? 7.2
          : curAction === 'hide'
          ? 1.5
          : 2.8
      const baseTailBackPitch =
        curAction === 'climb'
          ? -1.78
          : curAction === 'walk'
          ? -1.68
          : curAction === 'hide'
          ? -1.36
          : -1.48
      tailAnchor.rotation.x += (baseTailBackPitch - tailAnchor.rotation.x) * 0.14
      const targetTailSideYaw = -dirSign * (curAction === 'walk' ? 0.16 : 0.38)
      tailAnchor.rotation.y += (targetTailSideYaw - tailAnchor.rotation.y) * 0.12
      tailAnchor.rotation.z += (dirSign * 0.16 - tailAnchor.rotation.z) * 0.12

      tailSegs.forEach((seg, i) => {
        const wave = isCalm ? 0.012 : Math.sin(t * tailSpeed - i * 0.5)
        const baseCurl = tailSpecs[i].curl
        seg.rotation.x = baseCurl + wave * (curAction === 'walk' ? 0.055 : 0.04)
        seg.rotation.z = Math.sin(t * (tailSpeed * 0.72) - i * 0.52) * (isCalm ? 0.01 : 0.075)
      })

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.mesh.position.x += p.vx
        p.mesh.position.y += p.vy
        p.mesh.position.z += p.vz
        p.mesh.rotation.y += 0.08
        p.mesh.rotation.x += 0.06
        p.life -= 0.024
        const mat = p.mesh.material as THREE.MeshBasicMaterial
        mat.opacity = Math.max(0, p.life)
        p.mesh.scale.setScalar(Math.max(0.1, p.life))
        if (p.life <= 0) {
          scene.remove(p.mesh)
          mat.dispose()
          particles.splice(i, 1)
        }
      }

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', handlePointer)
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
          else obj.material.dispose()
        }
      })
      ;[
        mainPeltTex.map,
        mainPeltTex.bumpMap,
        headPeltTex.map,
        headPeltTex.bumpMap,
        dorsalTex.map,
        dorsalTex.bumpMap,
        creamPeltTex.map,
        creamPeltTex.bumpMap,
        tailPeltTex.map,
        tailPeltTex.bumpMap,
        capTex.map,
        capTex.bumpMap,
        shadowTex,
      ].forEach((tx) => tx.dispose())
      particleGeo.dispose()
      heartGeo.dispose()
      envTarget.dispose()
      roomEnv.dispose()
      pmremGenerator.dispose()
      renderer.dispose()
      container.innerHTML = ''
    }
  }, [sizePx])

  if (webglFailed) {
    const fallbackMood =
      action === 'walk' || action === 'climb'
        ? 'walking'
        : action === 'hide' || action === 'peek'
        ? 'hiding'
        : action === 'guide'
        ? 'guiding'
        : action === 'cheer' || action === 'flip'
        ? 'cheering'
        : 'happy'
    return <NutmegMascot mood={fallbackMood} size="lg" flipX={facingLeft} onClick={onClick} />
  }

  return (
    <div
      ref={mountRef}
      onClick={onClick}
      className={`inline-block cursor-pointer select-none ${className}`}
      style={{ width: sizePx, height: sizePx }}
      role="button"
      aria-label="Interactive 3D Nutmeg the Squirrel"
    />
  )
}
