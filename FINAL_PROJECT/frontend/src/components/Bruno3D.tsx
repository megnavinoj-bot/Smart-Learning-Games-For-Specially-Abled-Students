import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export type Dog3DAction =
  | 'idle'
  | 'walk'
  | 'eat'
  | 'wave'
  | 'play-bow'
  | 'fetch'
  | 'chomp'
  | 'spin'
  | 'dance'
  | 'admire'
  | 'sleep'

export type BrunoAccessory = 'none' | 'shades' | 'bowtie' | 'crown'

interface Bruno3DProps {
  action?: Dog3DAction
  facingLeft?: boolean
  calmMode?: boolean
  sizePx?: number
  accessory?: BrunoAccessory
  heartBurstTick?: number
  className?: string
  onClick?: () => void
}

function createBrunoHeartGeo(): THREE.ExtrudeGeometry {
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
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60)
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)')
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)')
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

/** Rich silky plush Rottweiler puppy coat diffuse + micro-hair bump maps */
function createPuppyCoatTextures(
  baseHex: string,
  highlightHex: string,
  shadowHex: string
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256
  const cCanvas = document.createElement('canvas')
  cCanvas.width = size
  cCanvas.height = size
  const cCtx = cCanvas.getContext('2d')!

  const bCanvas = document.createElement('canvas')
  bCanvas.width = size
  bCanvas.height = size
  const bCtx = bCanvas.getContext('2d')!

  cCtx.fillStyle = baseHex
  cCtx.fillRect(0, 0, size, size)
  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, size, size)

  let seed = 4096
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 7 + rand() * 12
    const tilt = (rand() - 0.5) * 2.4
    const r = rand()
    cCtx.strokeStyle = r > 0.56 ? highlightHex : r < 0.22 ? shadowHex : baseHex
    cCtx.globalAlpha = 0.25 + rand() * 0.26
    cCtx.lineWidth = 1.2 + rand() * 1.6
    cCtx.lineCap = 'round'
    cCtx.beginPath()
    cCtx.moveTo(x, y)
    cCtx.lineTo(x + tilt, y + len)
    cCtx.stroke()

    const shade = Math.floor(110 + rand() * 82)
    bCtx.strokeStyle = `rgb(${shade},${shade},${shade})`
    bCtx.globalAlpha = 0.26
    bCtx.lineWidth = 1.4
    bCtx.beginPath()
    bCtx.moveTo(x, y)
    bCtx.lineTo(x + tilt, y + len)
    bCtx.stroke()
  }

  const map = new THREE.CanvasTexture(cCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(2, 2)

  const bumpMap = new THREE.CanvasTexture(bCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(2, 2)

  return { map, bumpMap }
}

export default function Bruno3D({
  action = 'idle',
  facingLeft = false,
  calmMode = false,
  sizePx = 168,
  accessory = 'none',
  heartBurstTick = 0,
  className = '',
  onClick,
}: Bruno3DProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  const actionRef = useRef<Dog3DAction>(action)
  const facingLeftRef = useRef<boolean>(facingLeft)
  const calmRef = useRef<boolean>(calmMode)
  const accessoryRef = useRef<BrunoAccessory>(accessory)
  const spinStartRef = useRef<number>(0)
  const spawnHeartsRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (action === 'spin' && actionRef.current !== 'spin') {
      spinStartRef.current = performance.now()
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
    renderer.toneMappingExposure = 1.2
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    pmremGenerator.compileEquirectangularShader()
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 30)
    camera.position.set(0, 1.24, 3.95)
    camera.lookAt(0, 0.94, 0)

    // Original Premium Studio 4-Light Rig (silky ebony coat contours & warm mahogany-tan markings)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xfde68a, 1.6)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85)
    keyLight.position.set(2.5, 4.8, 4.4)
    scene.add(keyLight)

    const skyRim = new THREE.DirectionalLight(0x93c5fd, 1.45)
    skyRim.position.set(-3.0, 2.8, -2.2)
    scene.add(skyRim)

    const bounceLight = new THREE.PointLight(0xfef08a, 0.9, 6)
    bounceLight.position.set(0.25, 0.4, 2.4)
    scene.add(bounceLight)

    // Original Silky Ebony & Toasted Mahogany-Tan Rottweiler Fur Textures
    const blackCoatTex = createPuppyCoatTextures('#1e293b', '#475569', '#0b1120')
    const tanCoatTex = createPuppyCoatTextures('#ea853f', '#ffba7a', '#b34812')

    const blackFurMat = new THREE.MeshPhysicalMaterial({
      map: blackCoatTex.map,
      bumpMap: blackCoatTex.bumpMap,
      bumpScale: 0.013,
      roughness: 0.56,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.65,
      sheen: 0.92,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0x93c5fd),
      emissive: new THREE.Color(0x0f172a),
      emissiveIntensity: 0.2,
    })

    const tanFurMat = new THREE.MeshPhysicalMaterial({
      map: tanCoatTex.map,
      bumpMap: tanCoatTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.66,
      sheen: 0.88,
      sheenRoughness: 0.46,
      sheenColor: new THREE.Color(0xffedd5),
      emissive: new THREE.Color(0x7c2d12),
      emissiveIntensity: 0.12,
    })

    const noseWetMat = new THREE.MeshPhysicalMaterial({
      color: 0x060911,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMap: envTarget.texture,
      envMapIntensity: 0.85,
    })
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x5c2406, roughness: 0.14 })
    const pupilMat = new THREE.MeshPhysicalMaterial({
      color: 0x050811,
      roughness: 0.02,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.85,
    })
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const pinkMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.48,
      emissive: new THREE.Color(0xe11d48),
      emissiveIntensity: 0.12,
    })
    const collarMat = new THREE.MeshPhysicalMaterial({
      color: 0xef4444,
      roughness: 0.25,
      clearcoat: 0.6,
      envMap: envTarget.texture,
      envMapIntensity: 0.4,
    })
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.58,
      roughness: 0.2,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.24,
      envMap: envTarget.texture,
      envMapIntensity: 0.85,
    })
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.55,
      roughness: 0.22,
      envMap: envTarget.texture,
      envMapIntensity: 0.8,
    })
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45 })
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 })
    const kibbleMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 })
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      roughness: 0.58,
      emissive: new THREE.Color(0x65a30d),
      emissiveIntensity: 0.12,
    })

    // Ground Contact Shadow
    const shadowTex = createShadowTexture()
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 1.12),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    )
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.set(0, 0.01, 0)
    scene.add(shadowMesh)

    const root = new THREE.Group()
    scene.add(root)

    // ─── Muscular Cute Rottweiler Puppy Torso ───
    const torsoGroup = new THREE.Group()
    torsoGroup.position.set(0, 0.48, 0)
    root.add(torsoGroup)

    const torsoProfile = [
      new THREE.Vector2(0.01, -0.35),
      new THREE.Vector2(0.33, -0.27),
      new THREE.Vector2(0.4, -0.05),
      new THREE.Vector2(0.38, 0.15),
      new THREE.Vector2(0.29, 0.31),
      new THREE.Vector2(0.19, 0.38),
      new THREE.Vector2(0.01, 0.41),
    ]
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 30), blackFurMat)
    torsoMesh.scale.set(1.03, 1.0, 1.18)
    torsoGroup.add(torsoMesh)

    // Iconic Symmetrical Mahogany-Tan Rottweiler Chest Shields
    const chestGeo = new THREE.SphereGeometry(0.145, 16, 14)
    ;[-1, 1].forEach((side) => {
      const patch = new THREE.Mesh(chestGeo, tanFurMat)
      patch.position.set(side * 0.115, 0.04, 0.385)
      patch.scale.set(0.76, 1.26, 0.54)
      patch.rotation.z = side * -0.26
      torsoGroup.add(patch)
    })

    // Bright Red Leather Collar + Silver Studs + Shining Gold Dog-Tag
    const collarGroup = new THREE.Group()
    collarGroup.position.set(0, 0.33, 0.07)
    collarGroup.rotation.x = Math.PI / 2 + 0.16
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.054, 12, 28), collarMat)
    collarGroup.add(collarRing)
    ;[0, 0.65, -0.65, 1.3, -1.3, Math.PI].forEach((ang) => {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), silverMat)
      stud.position.set(Math.sin(ang) * 0.318, Math.cos(ang) * 0.318, 0)
      collarGroup.add(stud)
    })
    torsoGroup.add(collarGroup)

    const medalTag = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 18), goldMat)
    medalTag.rotation.x = Math.PI / 2
    medalTag.position.set(0, 0.24, 0.375)
    torsoGroup.add(medalTag)

    // ─── Big Expressive Sculpted Cartoon Rottweiler Head ───
    const headPivot = new THREE.Group()
    headPivot.position.set(0, 0.42, 0.12)
    torsoGroup.add(headPivot)

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.425, 30, 24), blackFurMat)
    cranium.position.set(0, 0.22, 0)
    cranium.scale.set(1.06, 0.96, 1.03)
    headPivot.add(cranium)

    // Sculpted Forehead Brow Arch for expressive depth
    const browRidge = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), blackFurMat)
    browRidge.position.set(0, 0.31, 0.21)
    browRidge.scale.set(1.22, 0.62, 0.85)
    headPivot.add(browRidge)

    // Twin Soft Tan Muzzle Pads + Chin + Plump Cheek Jowls (Classic Puppy Bite Appeal)
    const muzzleBridge = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), blackFurMat)
    muzzleBridge.position.set(0, 0.145, 0.32)
    muzzleBridge.scale.set(1.02, 0.72, 0.95)
    headPivot.add(muzzleBridge)

    const muzzlePadGeo = new THREE.SphereGeometry(0.145, 18, 16)
    const muzzlePadL = new THREE.Mesh(muzzlePadGeo, tanFurMat)
    muzzlePadL.position.set(-0.088, 0.085, 0.365)
    muzzlePadL.scale.set(1.06, 0.86, 0.92)
    headPivot.add(muzzlePadL)

    const muzzlePadR = new THREE.Mesh(muzzlePadGeo, tanFurMat)
    muzzlePadR.position.set(0.088, 0.085, 0.365)
    muzzlePadR.scale.set(1.06, 0.86, 0.92)
    headPivot.add(muzzlePadR)

    const chinMesh = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), tanFurMat)
    chinMesh.position.set(0, 0.015, 0.34)
    chinMesh.scale.set(1.12, 0.72, 0.88)
    headPivot.add(chinMesh)

    const jowlGeo = new THREE.SphereGeometry(0.15, 16, 14)
    const jowlL = new THREE.Mesh(jowlGeo, tanFurMat)
    jowlL.position.set(-0.225, 0.07, 0.28)
    headPivot.add(jowlL)
    const jowlR = new THREE.Mesh(jowlGeo, tanFurMat)
    jowlR.position.set(0.225, 0.07, 0.28)
    headPivot.add(jowlR)

    // Signature Bright Mahogany-Tan "Peppercorn" Eyebrow Dots
    const browGeo = new THREE.SphereGeometry(0.06, 12, 10)
    const browL = new THREE.Mesh(browGeo, tanFurMat)
    browL.position.set(-0.148, 0.39, 0.388)
    browL.scale.set(1.24, 0.74, 0.45)
    browL.rotation.z = 0.22
    headPivot.add(browL)

    const browR = new THREE.Mesh(browGeo, tanFurMat)
    browR.position.set(0.148, 0.39, 0.388)
    browR.scale.set(1.24, 0.74, 0.45)
    browR.rotation.z = -0.22
    headPivot.add(browR)

    // Rosy Animated Puppy Cheeks
    const blushGeo = new THREE.SphereGeometry(0.058, 12, 10)
    const blushL = new THREE.Mesh(blushGeo, pinkMat)
    blushL.position.set(-0.26, 0.09, 0.415)
    blushL.rotation.y = -0.42
    blushL.scale.set(1.12, 0.68, 0.32)
    headPivot.add(blushL)
    const blushR = new THREE.Mesh(blushGeo, pinkMat)
    blushR.position.set(0.26, 0.09, 0.415)
    blushR.rotation.y = 0.42
    blushR.scale.set(1.12, 0.68, 0.32)
    headPivot.add(blushR)

    // Glossy Wet Clearcoat Puppy Nose
    const nosePivot = new THREE.Group()
    nosePivot.position.set(0, 0.158, 0.538)
    const noseMesh = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), noseWetMat)
    noseMesh.scale.set(1.28, 0.88, 0.86)
    nosePivot.add(noseMesh)
    const noseShine = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), shineMat)
    noseShine.position.set(-0.024, 0.025, 0.055)
    nosePivot.add(noseShine)
    headPivot.add(nosePivot)

    // Joyful ":3" Smile Arc + Bouncing Pink Puppy Tongue
    const smileL = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 14, Math.PI * 0.92), mouthMat)
    smileL.position.set(-0.042, 0.056, 0.525)
    smileL.rotation.z = Math.PI
    const smileR = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 8, 14, Math.PI * 0.92), mouthMat)
    smileR.position.set(0.042, 0.056, 0.525)
    smileR.rotation.z = Math.PI
    headPivot.add(smileL, smileR)

    const tonguePivot = new THREE.Group()
    tonguePivot.position.set(0, 0.024, 0.52)
    const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.052, 6, 10), pinkMat)
    tongue.position.set(0, -0.025, 0.01)
    tongue.scale.set(1.06, 1.0, 0.45)
    tongue.rotation.x = -0.35
    tonguePivot.add(tongue)
    headPivot.add(tonguePivot)

    // Giant Sparkling Puppy Eyes with Twin Catchlights & Eyelids
    const makeEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group()
      eyeGroup.position.set(side * 0.178, 0.248, 0.375)
      eyeGroup.rotation.y = side * 0.16

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.102, 22, 18), irisMat)
      iris.scale.set(1, 1.06, 0.7)
      eyeGroup.add(iris)

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.084, 20, 16), pupilMat)
      pupil.position.z = 0.02
      pupil.scale.set(1, 1.06, 0.65)
      eyeGroup.add(pupil)

      const specMain = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), shineMat)
      specMain.position.set(side * 0.019, 0.036, 0.066)
      eyeGroup.add(specMain)

      const specRim = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), shineMat)
      specRim.position.set(-side * 0.024, -0.025, 0.062)
      eyeGroup.add(specRim)

      const lidGeo = new THREE.SphereGeometry(0.108, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)
      const eyelid = new THREE.Mesh(lidGeo, blackFurMat)
      eyelid.rotation.x = -1.46
      eyeGroup.add(eyelid)

      headPivot.add(eyeGroup)
      return { eyeGroup, pupil, eyelid }
    }
    const eyeL = makeEye(-1)
    const eyeR = makeEye(1)

    // Sculpted Floppy Teardrop Rottweiler V-Ears
    const makeEar = (side: -1 | 1) => {
      const earPivot = new THREE.Group()
      earPivot.position.set(side * 0.36, 0.39, 0.04)
      earPivot.rotation.set(0.16, side * 0.18, side * 0.38)

      const flap = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), blackFurMat)
      flap.position.set(side * 0.03, -0.15, 0.02)
      flap.scale.set(0.85, 1.45, 0.38)
      earPivot.add(flap)

      headPivot.add(earPivot)
      return earPivot
    }
    const earL = makeEar(-1)
    const earR = makeEar(1)

    // ─── Live 3D Wardrobe Accessories for Bruno ───
    const shadeFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.16,
      metalness: 0.3,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 0.9,
    })
    const shadeLensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.04,
      metalness: 0.4,
      iridescence: 0.9,
      clearcoat: 1.0,
      envMap: envTarget.texture,
      envMapIntensity: 1.0,
    })
    const bowtieMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.48,
    })

    const shadesGroup = new THREE.Group()
    shadesGroup.position.set(0, 0.248, 0.455)
    const bridgeBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.14, 6, 8), shadeFrameMat)
    bridgeBar.rotation.z = Math.PI / 2
    shadesGroup.add(bridgeBar)
    ;[-1, 1].forEach((side) => {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.032), shadeFrameMat)
      rim.position.set(side * 0.16, 0, 0)
      rim.rotation.y = side * -0.15
      shadesGroup.add(rim)
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.088, 0.038), shadeLensMat)
      lens.position.set(side * 0.16, 0, 0.004)
      lens.rotation.y = side * -0.15
      shadesGroup.add(lens)
    })
    shadesGroup.visible = accessory === 'shades'
    headPivot.add(shadesGroup)

    const brunoCrownGroup = new THREE.Group()
    brunoCrownGroup.position.set(0, 0.59, 0.03)
    const bCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 12, 26), goldMat)
    bCrownRing.rotation.x = Math.PI / 2
    brunoCrownGroup.add(bCrownRing)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.125, 10), goldMat)
      peak.position.set(Math.sin(a) * 0.165, 0.068, Math.cos(a) * 0.165)
      brunoCrownGroup.add(peak)
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), i === 0 ? shadeLensMat : goldMat)
      tip.position.set(Math.sin(a) * 0.165, 0.135, Math.cos(a) * 0.165)
      brunoCrownGroup.add(tip)
    }
    brunoCrownGroup.visible = accessory === 'crown'
    headPivot.add(brunoCrownGroup)

    const bowtieGroup = new THREE.Group()
    bowtieGroup.position.set(0, 0.28, 0.395)
    ;[-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 12), bowtieMat)
      wing.rotation.z = side * (Math.PI / 2)
      wing.scale.set(1, 1, 0.45)
      wing.position.set(side * 0.075, 0, 0)
      bowtieGroup.add(wing)
    })
    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), bowtieMat)
    bowtieGroup.add(bowKnot)
    bowtieGroup.visible = accessory === 'bowtie'
    torsoGroup.add(bowtieGroup)

    // ─── Full-Stride Shoulder-Hinged Front Legs with Rounded Caramel Paws & 3 Toes ───
    const makeFrontLeg = (side: -1 | 1) => {
      const armPivot = new THREE.Group()
      armPivot.position.set(side * 0.23, 0.1, 0.22)

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.24, 8, 12), blackFurMat)
      leg.position.set(0, -0.22, 0.02)
      armPivot.add(leg)

      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), tanFurMat)
      sock.position.set(0, -0.49, 0.07)
      sock.scale.set(0.98, 0.64, 1.3)
      armPivot.add(sock)

      ;[-0.036, 0, 0.036].forEach((tx) => {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), tanFurMat)
        toe.position.set(tx, -0.5, 0.16)
        armPivot.add(toe)
      })

      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), pinkMat)
      pad.position.set(0, -0.51, 0.1)
      pad.scale.set(1.0, 0.4, 0.9)
      armPivot.add(pad)

      torsoGroup.add(armPivot)
      return armPivot
    }
    const armL = makeFrontLeg(-1)
    const armR = makeFrontLeg(1)

    const makeBackLeg = (side: -1 | 1) => {
      const legPivot = new THREE.Group()
      legPivot.position.set(side * 0.25, 0.28, -0.14)

      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), blackFurMat)
      haunch.scale.set(0.92, 1.0, 1.18)
      legPivot.add(haunch)

      const hindPaw = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), tanFurMat)
      hindPaw.position.set(0, -0.2, 0.13)
      hindPaw.scale.set(0.95, 0.58, 1.38)
      legPivot.add(hindPaw)

      root.add(legPivot)
      return legPivot
    }
    const legL = makeBackLeg(-1)
    const legR = makeBackLeg(1)

    // Happy Wagging Rottweiler Bobtail with Tan Tip
    const tailPivot = new THREE.Group()
    tailPivot.position.set(0, 0.36, -0.39)
    tailPivot.rotation.x = -0.82
    const tailMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.19, 8, 12), blackFurMat)
    tailMain.position.set(0, 0.11, 0)
    tailPivot.add(tailMain)
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), tanFurMat)
    tailTip.position.set(0, 0.23, 0)
    tailPivot.add(tailTip)
    root.add(tailPivot)

    // ─── Interactive 3D Props: Food Bowl with Kibble, Bouncy Tennis Ball & Bone ───
    const bowlGroup = new THREE.Group()
    const bowlBody = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 0.13, 24), collarMat)
    bowlBody.position.y = 0.065
    bowlGroup.add(bowlBody)
    const bowlInterior = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.02, 20), mouthMat)
    bowlInterior.position.y = 0.125
    bowlGroup.add(bowlInterior)
    ;[
      [-0.08, 0.145, 0.04],
      [0.08, 0.145, 0.03],
      [0.0, 0.16, 0.0],
      [-0.04, 0.15, -0.07],
      [0.05, 0.15, -0.06],
      [-0.09, 0.14, -0.02],
      [0.01, 0.152, 0.08],
    ].forEach(([kx, ky, kz]) => {
      const kibble = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), kibbleMat)
      kibble.position.set(kx, ky, kz)
      bowlGroup.add(kibble)
    })
    bowlGroup.position.set(0, 0.01, 0.62)
    bowlGroup.visible = false
    root.add(bowlGroup)

    const ballGroup = new THREE.Group()
    const tennisBall = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), ballMat)
    ballGroup.add(tennisBall)
    const ballSeam = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.012, 8, 24), shineMat)
    ballSeam.rotation.y = Math.PI * 0.35
    ballGroup.add(ballSeam)
    ballGroup.position.set(0.28, 0.15, 0.56)
    ballGroup.visible = false
    root.add(ballGroup)

    const boneGroup = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.26, 12), boneMat)
    shaft.rotation.z = Math.PI / 2
    boneGroup.add(shaft)
    ;[-0.14, 0.14].forEach((bx) => {
      ;[-0.036, 0.036].forEach((by) => {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), boneMat)
        knob.position.set(bx, by, 0)
        boneGroup.add(knob)
      })
    })
    boneGroup.position.set(0, 0.14, 0.56)
    boneGroup.visible = false
    root.add(boneGroup)

    // Floating 3D Heart, Kibble & Star Sparkles
    const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = []
    const particleGeo = new THREE.OctahedronGeometry(0.055, 0)
    const heartGeo = createBrunoHeartGeo()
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
        spawnParticle(i % 2 === 0 ? 0xfb7185 : 0x38bdf8, (Math.random() - 0.5) * 0.6, 1.4, 0.35, 0.026, i % 2 === 0)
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

      // Side 3/4 walk angle when trotting across entire screen!
      const targetYaw =
        curAction === 'walk'
          ? dirSign * 1.18
          : curAction === 'admire'
          ? 0.42
          : dirSign * 0.24
      root.rotation.y += (targetYaw - root.rotation.y) * 0.14

      // Head orientation + expressive gaze
      let headPitchTarget = -pointerTarget.y * 0.16
      let headYawTarget = curAction === 'walk' ? 0.18 : pointerTarget.x * 0.35
      let headRollTarget = isCalm ? 0 : Math.sin(t * 1.1) * 0.06
      if (curAction === 'admire') {
        headPitchTarget = -0.46
        headYawTarget = 0.22
        headRollTarget = 0.16
      } else if (curAction === 'play-bow') {
        headPitchTarget = -0.35
        headRollTarget = Math.sin(t * 2.5) * 0.18
      } else if (curAction === 'eat') {
        headPitchTarget = 0.52 + Math.sin(t * 15) * 0.12
        headYawTarget = 0
        headRollTarget = Math.sin(t * 7.5) * 0.08
      } else if (curAction === 'sleep') {
        headPitchTarget = 0.28
        headRollTarget = 0.12
      }

      headPivot.rotation.y += (headYawTarget - headPivot.rotation.y) * 0.16
      headPivot.rotation.x += (headPitchTarget - headPivot.rotation.x) * 0.16
      headPivot.rotation.z += (headRollTarget - headPivot.rotation.z) * 0.14

      const px = curAction === 'admire' ? 0.018 : pointerTarget.x * 0.018
      const py = curAction === 'admire' ? 0.022 : pointerTarget.y * 0.015
      eyeL.pupil.position.set(px, py, 0.02)
      eyeR.pupil.position.set(px, py, 0.02)
      const curAcc = accessoryRef.current
      shadesGroup.visible = curAcc === 'shades'
      brunoCrownGroup.visible = curAcc === 'crown'
      bowtieGroup.visible = curAcc === 'bowtie'

      const blinkCycle = t % 3.6
      const lidTarget =
        curAction === 'sleep'
          ? 0.08
          : curAction === 'dance' || curAction === 'eat'
          ? -0.58
          : blinkCycle > 3.42 && blinkCycle < 3.56
          ? 0.05
          : -1.46
      eyeL.eyelid.rotation.x += (lidTarget - eyeL.eyelid.rotation.x) * 0.35
      eyeR.eyelid.rotation.x += (lidTarget - eyeR.eyelid.rotation.x) * 0.35

      const browY =
        curAction === 'admire' || curAction === 'wave' || curAction === 'play-bow'
          ? 0.428 + Math.sin(t * 6) * 0.012
          : curAction === 'sleep'
          ? 0.368
          : 0.392
      browL.position.y += (browY - browL.position.y) * 0.2
      browR.position.y += (browY - browR.position.y) * 0.2

      tonguePivot.visible = curAction !== 'sleep' && curAction !== 'chomp' && curAction !== 'eat'
      tonguePivot.scale.y = isCalm ? 0.9 : 0.95 + Math.sin(t * 7.5) * 0.18

      const earBounce = isCalm
        ? 0
        : Math.sin(t * (curAction === 'walk' || curAction === 'dance' ? 11.5 : 3.4)) * 0.11
      earL.rotation.z = 0.38 + earBounce
      earR.rotation.z = -0.38 - earBounce

      bowlGroup.visible = curAction === 'eat'
      ballGroup.visible = curAction === 'fetch'
      boneGroup.visible = curAction === 'chomp'

      let rootY = 0
      let rootRotYAdd = 0
      let torsoPitch = 0
      let squashX = 1
      let squashY = 1
      const breath = 1 + Math.sin(t * (curAction === 'sleep' ? 1.5 : 3.0)) * (isCalm ? 0.012 : 0.03)

      if (curAction === 'walk' && !isCalm) {
        // Real 4-leg puppy bounding trot across the whole screen!
        const stride = t * 12.2
        const air = Math.max(0, Math.sin(stride))
        rootY = air * 0.22
        torsoPitch = 0.18 + Math.cos(stride) * 0.1
        squashY = 0.93 + air * 0.1
        squashX = 1.06 - air * 0.04
        armL.rotation.set(Math.sin(stride) * 0.78, 0, 0)
        armR.rotation.set(-Math.sin(stride) * 0.78, 0, 0)
        legL.rotation.x = -Math.sin(stride) * 0.72
        legR.rotation.x = Math.sin(stride) * 0.72
        if (now - lastParticleTime > 175) {
          lastParticleTime = now
          spawnParticle(0x86efac, -dirSign * 0.25, 0.06, -0.1, 0.016)
        }
      } else if (curAction === 'eat') {
        // Bruno happily dipping into his red 3D kibble food bowl!
        const munch = Math.sin(t * 15)
        rootY = -0.02
        torsoPitch = 0.44 + munch * 0.04
        armL.rotation.set(-0.35, 0, -0.12)
        armR.rotation.set(-0.35, 0, 0.12)
        legL.rotation.x = -0.12
        legR.rotation.x = -0.12
        if (!isCalm && now - lastParticleTime > 210) {
          lastParticleTime = now
          spawnParticle(0xfbbf24, (Math.random() - 0.5) * 0.22, 0.22, 0.62, 0.02)
        }
      } else if (curAction === 'wave') {
        rootY = isCalm ? 0.02 : Math.abs(Math.sin(t * 5.2)) * 0.12
        torsoPitch = -0.06
        armL.rotation.set(0, 0, -0.08)
        armR.rotation.set(-1.38, 0, 0.55 + Math.sin(t * 9) * 0.38)
        legL.rotation.x = 0
        legR.rotation.x = 0
        if (now - lastParticleTime > 240) {
          lastParticleTime = now
          spawnParticle(0xf43f5e, 0.25, 0.95, 0.25, 0.022)
        }
      } else if (curAction === 'play-bow') {
        rootY = -0.06
        torsoPitch = 0.44
        armL.rotation.set(-0.88, 0, -0.25)
        armR.rotation.set(-0.88, 0, 0.25)
        legL.rotation.x = -0.22
        legR.rotation.x = -0.22
        squashY = 0.94 + Math.sin(t * 7) * 0.04
      } else if (curAction === 'fetch') {
        const bounce = Math.abs(Math.sin(t * 8.5))
        rootY = bounce * 0.2
        torsoPitch = 0.14
        armL.rotation.set(-0.6 - bounce * 0.35, 0, -0.14)
        armR.rotation.set(-0.6 - bounce * 0.35, 0, 0.14)
        ballGroup.position.set(0.24, 0.16 + Math.abs(Math.sin(t * 6.5)) * 0.45, 0.58)
        ballGroup.rotation.x = t * 5
        ballGroup.rotation.y = t * 4
        if (now - lastParticleTime > 220) {
          lastParticleTime = now
          spawnParticle(0xa3e635, 0.25, 0.45, 0.45, 0.02)
        }
      } else if (curAction === 'chomp') {
        const chew = Math.sin(t * 14)
        torsoPitch = 0.26 + chew * 0.05
        headPivot.rotation.x += 0.25 + chew * 0.08
        armL.rotation.set(-0.55, 0.18, 0.15)
        armR.rotation.set(-0.55, -0.18, -0.15)
        boneGroup.position.y = 0.14 + Math.abs(chew) * 0.04
        boneGroup.rotation.z = Math.sin(t * 5) * 0.12
      } else if (curAction === 'spin' && !isCalm) {
        const elapsed = Math.min(1.0, (now - spinStartRef.current) / 880)
        const arc = Math.sin(elapsed * Math.PI)
        rootY = arc * 0.72
        rootRotYAdd = elapsed * Math.PI * 2
        armL.rotation.set(-0.4, 0, -0.8)
        armR.rotation.set(-0.4, 0, 0.8)
        if (now - lastParticleTime > 85) {
          lastParticleTime = now
          spawnParticle(0xfacc15, (Math.random() - 0.5) * 0.5, rootY + 0.55, 0.1, 0.03)
        }
      } else if (curAction === 'dance') {
        const beat = Math.sin(t * 7.8)
        rootY = Math.abs(beat) * 0.24
        rootRotYAdd = Math.cos(t * 3.9) * 0.35
        torsoPitch = -0.1
        armL.rotation.set(-0.9, 0, -0.65 + beat * 0.35)
        armR.rotation.set(-0.9, 0, 0.65 + beat * 0.35)
        legL.rotation.x = beat * 0.15
        legR.rotation.x = -beat * 0.15
        if (now - lastParticleTime > 200) {
          lastParticleTime = now
          spawnParticle(Math.random() > 0.5 ? 0xf43f5e : 0xfacc15, (Math.random() - 0.5) * 0.6, 1.0, 0.2, 0.024)
        }
      } else if (curAction === 'sleep') {
        rootY = -0.12
        torsoPitch = 0.22
        armL.rotation.set(-0.85, 0, -0.15)
        armR.rotation.set(-0.85, 0, 0.15)
        legL.rotation.x = -0.35
        legR.rotation.x = -0.35
      } else if (curAction === 'admire') {
        rootY = 0.03
        torsoPitch = -0.12
        armL.rotation.set(-0.25, 0, -0.12)
        armR.rotation.set(-0.95, 0, 0.45 + Math.sin(t * 5) * 0.18)
        if (now - lastParticleTime > 320) {
          lastParticleTime = now
          spawnParticle(0x38bdf8, 0.2, 1.05, 0.15, 0.02)
        }
      } else {
        rootY = isCalm ? 0 : Math.abs(Math.sin(t * 1.8)) * 0.03
        torsoPitch = isCalm ? 0 : Math.sin(t * 1.8) * 0.02
        armL.rotation.set(0, 0, -0.04)
        armR.rotation.set(0, 0, 0.04)
        legL.rotation.x = 0
        legR.rotation.x = 0
      }

      root.position.y += (rootY - root.position.y) * 0.24
      if ((curAction === 'spin' || curAction === 'dance') && !isCalm) {
        root.rotation.y = targetYaw + rootRotYAdd
      }
      root.scale.set(
        squashX + (breath - 1) * 0.45,
        squashY * breath,
        squashX + (breath - 1) * 0.45
      )
      torsoGroup.rotation.x += (torsoPitch - torsoGroup.rotation.x) * 0.2

      const heightRatio = Math.max(0.4, 1 - Math.max(0, root.position.y) * 0.5)
      shadowMesh.scale.setScalar(heightRatio)

      const wagSpeed =
        curAction === 'wave' || curAction === 'dance' || curAction === 'play-bow' || curAction === 'fetch' || curAction === 'eat'
          ? 16
          : curAction === 'sleep'
          ? 2.2
          : 7.8
      const wagAmp = curAction === 'sleep' ? 0.08 : isCalm ? 0.12 : 0.44
      tailPivot.rotation.z = Math.sin(t * wagSpeed) * wagAmp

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
      ;[blackCoatTex.map, blackCoatTex.bumpMap, tanCoatTex.map, tanCoatTex.bumpMap, shadowTex].forEach((tx) =>
        tx.dispose()
      )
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
    return (
      <div
        onClick={onClick}
        style={{ width: sizePx, height: sizePx }}
        className={`flex items-center justify-center text-6xl cursor-pointer select-none ${className}`}
        role="button"
        aria-label="Interactive 3D Bruno the Rottweiler"
      >
        🐶
      </div>
    )
  }

  return (
    <div
      ref={mountRef}
      onClick={onClick}
      className={`inline-block cursor-pointer select-none ${className}`}
      style={{ width: sizePx, height: sizePx }}
      role="button"
      aria-label="Interactive 3D Bruno the Rottweiler Puppy"
    />
  )
}
