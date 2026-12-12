import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Nutmeg3D, { type Squirrel3DAction, type NutmegAccessory } from './Nutmeg3D'
import Bruno3D, { type Dog3DAction, type BrunoAccessory } from './Bruno3D'
import BackyardSideWorld, { type TreePerch } from './BackyardSideWorld'
import { useSensoryStore } from '../store/sensoryStore'
import {
  playSquirrelChirp,
  playSquirrelCuteSqueak,
  playSquirrelHidePeek,
  playSquirrelGuideDing,
  playSquirrelNibble,
  playSquirrelSpinYay,
  playTreeClimbStep,
  playDogBark,
  playSoftBoing,
  playStreakBonus,
  playGentleNudge,
  playTapSound,
  unlockAudioContext,
} from '../utils/soundFx'

export interface SquirrelGuideTarget {
  id: string
  selector: string
  label: string
  message: string
  icon: ReactNode
}

interface SquirrelGuideCompanionProps {
  studentName?: string
  guideTargets: SquirrelGuideTarget[]
  passiveIdleMs?: number
}

type DuoPlayMode =
  | null
  | 'highfive'
  | 'dance-party'
  | 'tag-chase'
  | 'fetch-flip'
  | 'hide-seek'
  | 'feed-time'
  | 'nap'

type ClimbPhase = 'none' | 'approach-trunk' | 'bark-climb' | 'perched' | 'climb-down'

const COZY_QUOTES = [
  'Watch Bruno and me roam across the green meadow—tapping any chip makes us play right away!',
  'Bruno eats from his kibble bowl, fetches his ball, and cheers when I climb the oak tree!',
  'We do cute 3D dances, high-fives, hide-and-seek, and chases all on our own across the yard!',
  'Tap any Guide button below anytime and I will walk straight up to help you!',
]

const PET_CARE_STORAGE_KEY = 'skillspark-pet-care'

interface PetCareState {
  xp: number
  happiness: number
  fullness: number
  nutmegAccessory: NutmegAccessory
  brunoAccessory: BrunoAccessory
}

function loadInitialPetCare(): PetCareState {
  try {
    const raw = window.localStorage.getItem(PET_CARE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        xp: typeof parsed.xp === 'number' ? parsed.xp : 140,
        happiness: typeof parsed.happiness === 'number' ? parsed.happiness : 88,
        fullness: typeof parsed.fullness === 'number' ? parsed.fullness : 76,
        nutmegAccessory: parsed.nutmegAccessory || 'none',
        brunoAccessory: parsed.brunoAccessory || 'none',
      }
    }
  } catch {
    // fallback default
  }
  return {
    xp: 140,
    happiness: 88,
    fullness: 76,
    nutmegAccessory: 'none',
    brunoAccessory: 'none',
  }
}

export default function SquirrelGuideCompanion({
  studentName = 'friend',
  guideTargets,
  passiveIdleMs = 55000,
}: SquirrelGuideCompanionProps) {
  const { calmMode } = useSensoryStore()

  // Persisted Pet Bond, Care Meters & Live 3D Wardrobe
  const [petCare, setPetCare] = useState<PetCareState>(loadInitialPetCare)
  const [heartBurstTick, setHeartBurstTick] = useState(0)

  useEffect(() => {
    try {
      window.localStorage.setItem(PET_CARE_STORAGE_KEY, JSON.stringify(petCare))
    } catch {
      // ignore storage quota errors
    }
  }, [petCare])

  const petLevel = 1 + Math.floor(petCare.xp / 100)
  const levelProgressPct = petCare.xp % 100

  const boostBond = useCallback((xpDelta: number, happyDelta = 4, foodDelta = 0, burst = true) => {
    setPetCare((prev) => ({
      ...prev,
      xp: prev.xp + xpDelta,
      happiness: Math.min(100, prev.happiness + happyDelta),
      fullness: Math.min(100, prev.fullness + foodDelta),
    }))
    if (burst) setHeartBurstTick((t) => t + 1)
  }, [])

  // Nutmeg 3D position & real tree-climbing states (kept in open side meadows clear of center cards)
  const [xPct, setXPct] = useState<number>(89)
  const [facingLeft, setFacingLeft] = useState<boolean>(true)
  const [phase, setPhase] = useState<'roam' | 'pause' | 'idle-hide' | 'guiding'>('pause')
  const [trickAction, setTrickAction] = useState<Squirrel3DAction | null>(null)
  const [treePerch, setTreePerch] = useState<TreePerch>('ground')
  const [climbPhase, setClimbPhase] = useState<ClimbPhase>('none')

  // Bruno 3D position & actions (roams side meadow zones cleanly clear of page content!)
  const [brunoXPct, setBrunoXPct] = useState<number>(8)
  const [brunoFacingLeft, setBrunoFacingLeft] = useState<boolean>(false)
  const [brunoPhase, setBrunoPhase] = useState<'roam' | 'pause'>('pause')
  const [brunoTrick, setBrunoTrick] = useState<Dog3DAction | null>(null)
  const [brunoBadge, setBrunoBadge] = useState<string | null>(null)

  // Coordinated best-friend choreography
  const [duoMode, setDuoMode] = useState<DuoPlayMode>(null)
  const [bubbleOpen, setBubbleOpen] = useState<boolean>(false)
  const [activeGuide, setActiveGuide] = useState<SquirrelGuideTarget | null>(null)
  const [guideRect, setGuideRect] = useState<DOMRect | null>(null)
  const [quoteIdx, setQuoteIdx] = useState<number>(0)
  const [parked, setParked] = useState<boolean>(false)
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 800,
  })

  const bubblePanelRef = useRef<HTMLDivElement>(null)
  const studioDockRef = useRef<HTMLDivElement>(null)
  const nutmegPetRef = useRef<HTMLDivElement>(null)
  const brunoPetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onResize = () => setViewport({ vw: window.innerWidth, vh: window.innerHeight })
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Hide popup automatically whenever clicking anywhere outside the pets & menu
  useEffect(() => {
    if (!bubbleOpen) return
    const handleOutsideClick = (e: PointerEvent) => {
      const targetNode = e.target as Node | null
      if (!targetNode) return
      if (
        bubblePanelRef.current?.contains(targetNode) ||
        studioDockRef.current?.contains(targetNode) ||
        nutmegPetRef.current?.contains(targetNode) ||
        brunoPetRef.current?.contains(targetNode)
      ) {
        return
      }
      setBubbleOpen(false)
    }
    document.addEventListener('pointerdown', handleOutsideClick, true)
    return () => document.removeEventListener('pointerdown', handleOutsideClick, true)
  }, [bubbleOpen])

  const lastActivityRef = useRef<number>(Date.now())
  const lastMouseMoveRef = useRef<number>(Date.now())
  const lastIdleSoundRef = useRef<number>(Date.now())
  const idleAudioTurnRef = useRef<'dog' | 'squirrel'>('dog')
  const hideSoundPlayedRef = useRef<boolean>(false)
  const autoStoryTickRef = useRef<number>(0)
  const timersRef = useRef<number[]>([])

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
    return id
  }, [])

  useEffect(() => clearScheduledTimers, [clearScheduledTimers])

  const triggerTrick = useCallback(
    (action: Squirrel3DAction, durationMs: number, silent = false) => {
      if (!silent) {
        lastActivityRef.current = Date.now()
        boostBond(action === 'nibble' ? 12 : 8, 4, action === 'nibble' ? 10 : 0, true)
      }
      setTrickAction(action)
      if (!silent) {
        if (action === 'nibble') playSquirrelNibble()
        else if (action === 'flip' || action === 'dance') playSquirrelSpinYay()
        else if (action === 'hide' || action === 'peek') playSquirrelHidePeek()
        else if (action === 'sleep') playGentleNudge()
        else if (action === 'cheer' || action === 'wave') playSquirrelCuteSqueak()
        else playSquirrelChirp()
      }
      if (durationMs > 0) {
        scheduleTimer(() => {
          setTrickAction((cur) => (cur === action ? null : cur))
        }, durationMs)
      }
    },
    [scheduleTimer, boostBond]
  )

  const triggerBrunoTrick = useCallback(
    (action: Dog3DAction, durationMs: number, caption?: string, silent = false) => {
      if (!silent) {
        lastActivityRef.current = Date.now()
        boostBond(action === 'eat' || action === 'chomp' ? 14 : 9, 4, action === 'eat' || action === 'chomp' ? 12 : 0, true)
      }
      setBrunoTrick(action)
      if (caption) {
        setBrunoBadge(caption)
        scheduleTimer(() => setBrunoBadge(null), Math.max(2400, durationMs))
      }
      if (!silent) {
        if (action === 'fetch' || action === 'play-bow') playSoftBoing()
        else if (action === 'chomp' || action === 'eat') playSquirrelNibble()
        else if (action === 'spin' || action === 'dance') playStreakBonus()
        else if (action === 'sleep') playGentleNudge()
        else playDogBark()
      }
      if (durationMs > 0) {
        scheduleTimer(() => {
          setBrunoTrick((cur) => (cur === action ? null : cur))
        }, durationMs)
      }
    },
    [scheduleTimer]
  )

  const startDuoPlay = useCallback(
    (mode: Exclude<DuoPlayMode, null>, silent = false) => {
      if (!silent) {
        lastActivityRef.current = Date.now()
        boostBond(mode === 'feed-time' ? 18 : 14, 6, mode === 'feed-time' ? 14 : 2, true)
      }
      clearScheduledTimers()
      setActiveGuide(null)
      setGuideRect(null)
      setParked(false)
      setTreePerch('ground')
      setClimbPhase('none')
      setTrickAction(null)
      setBrunoTrick(null)
      setDuoMode(mode)

      const useRightClearing = autoStoryTickRef.current % 2 === 1 && window.innerWidth >= 1280
      const duoNutmegX = useRightClearing ? 92.5 : 12.5
      const duoBrunoX = useRightClearing ? 87 : 7

      if (mode === 'highfive') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(duoNutmegX)
        setBrunoXPct(duoBrunoX)
        if (!silent) playDogBark()
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setTrickAction('wave')
          setBrunoTrick('wave')
          setBrunoBadge('High-Five, bestie! ❤️')
          if (!silent) playSquirrelChirp()
        }, calmMode ? 450 : 1200)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 4200)
      } else if (mode === 'dance-party') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(duoNutmegX)
        setBrunoXPct(duoBrunoX)
        if (!silent) playStreakBonus()
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setTrickAction('dance')
          setBrunoTrick('dance')
          setBrunoBadge('3D Dance Party! 💃')
        }, calmMode ? 450 : 1100)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 4600)
      } else if (mode === 'tag-chase') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(false)
        setBrunoFacingLeft(false)
        setXPct(91)
        setBrunoXPct(85)
        if (!silent) playDogBark()
        setBrunoBadge('Tag! Running across the grass! 🐾')
        scheduleTimer(() => {
          setFacingLeft(true)
          setBrunoFacingLeft(true)
          setXPct(7)
          setBrunoXPct(12.5)
          if (!silent) playSquirrelChirp()
        }, calmMode ? 700 : 1750)
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setTrickAction('cheer')
          setBrunoTrick('play-bow')
          setBrunoBadge('Caught up! Play-bow! 🎉')
        }, calmMode ? 1400 : 3600)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 5400)
      } else if (mode === 'fetch-flip') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(12.5)
        setBrunoXPct(7)
        if (!silent) playSoftBoing()
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setBrunoTrick('fetch')
          setTrickAction('flip')
          setBrunoBadge('Boing! Catching my ball! 🎾')
          if (!silent) playSquirrelSpinYay()
        }, calmMode ? 450 : 1050)
        scheduleTimer(() => {
          setTrickAction('cheer')
        }, 2050)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 4400)
      } else if (mode === 'feed-time') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(13)
        setBrunoXPct(7)
        if (!silent) playSquirrelNibble()
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setBrunoTrick('eat')
          setTrickAction('nibble')
          setBrunoBadge('Crunch! Yummy food bowl! 🥣')
        }, calmMode ? 450 : 1100)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 4800)
      } else if (mode === 'hide-seek') {
        setPhase('pause')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(duoNutmegX)
        setBrunoXPct(duoBrunoX)
        setTrickAction('hide')
        if (!silent) playSquirrelHidePeek()
        scheduleTimer(() => {
          setBrunoPhase('pause')
          setBrunoTrick('play-bow')
          setBrunoBadge('Arf? Where did Nutmeg hide? 👀')
          if (!silent) playDogBark()
        }, 900)
        scheduleTimer(() => {
          setTrickAction('cheer')
          setBrunoTrick('wave')
          setBrunoBadge('Peekaboo! Found you! 🎉')
          if (!silent) playSquirrelChirp()
        }, 2800)
        scheduleTimer(() => {
          setDuoMode(null)
          setTrickAction(null)
          setBrunoTrick(null)
          setBrunoBadge(null)
        }, 4600)
      } else if (mode === 'nap') {
        setPhase('roam')
        setBrunoPhase('roam')
        setFacingLeft(true)
        setBrunoFacingLeft(false)
        setXPct(duoNutmegX)
        setBrunoXPct(duoBrunoX)
        if (!silent) playGentleNudge()
        scheduleTimer(() => {
          setPhase('pause')
          setBrunoPhase('pause')
          setTrickAction('sleep')
          setBrunoTrick('sleep')
          setBrunoBadge('Zzz... cozy grass nap 🌿')
        }, calmMode ? 450 : 1150)
      }
    },
    [calmMode, clearScheduledTimers, scheduleTimer]
  )

  const handleSelectTreePerch = useCallback(
    (nextPerch: TreePerch, silent = false) => {
      if (!silent) {
        lastActivityRef.current = Date.now()
        boostBond(nextPerch === 'ground' ? 6 : 12, 4, 0, nextPerch !== 'ground')
      }
      hideSoundPlayedRef.current = false
      clearScheduledTimers()

      setDuoMode(null)
      setActiveGuide(null)
      setGuideRect(null)
      setParked(false)

      if (nextPerch === 'ground') {
        // Real reverse climb down the oak trunk before landing on meadow
        setClimbPhase('climb-down')
        setFacingLeft(false)
        setTreePerch('ground')
        if (!silent) playTreeClimbStep()
        scheduleTimer(() => {
          setClimbPhase('none')
          setPhase('pause')
          setFacingLeft(true)
          setBrunoTrick(null)
          setBrunoBadge(null)
          triggerTrick('cheer', 1000, silent)
        }, 800)
        return
      }

      // Authentic 3-Stage Tree Climb: Run to trunk base -> Vertical bark hitch -> Step onto branch!
      setPhase('roam')
      setTreePerch(nextPerch)
      setClimbPhase('approach-trunk')
      setFacingLeft(false)
      setTrickAction(null)

      // Bruno trots over to the right oak yard clearing to admire Nutmeg climbing!
      setBrunoPhase('roam')
      setBrunoFacingLeft(false)
      setBrunoXPct(87)
      setBrunoBadge('Watch Nutmeg climb! 🌳')

      scheduleTimer(() => {
        setPhase('pause')
        setClimbPhase('bark-climb')
        setFacingLeft(false)
        if (!silent) playTreeClimbStep()
      }, calmMode ? 350 : 850)

      scheduleTimer(() => {
        setClimbPhase('perched')
        setFacingLeft(true)
        setBrunoPhase('pause')
        setBrunoTrick('admire')
        if (!silent) playDogBark()
        triggerTrick(nextPerch === 'hollow' ? 'nibble' : 'cheer', 2100, silent)
      }, calmMode ? 750 : 2050)
    },
    [calmMode, clearScheduledTimers, scheduleTimer, triggerTrick]
  )

  const syncGuideRect = useCallback((target: SquirrelGuideTarget | null) => {
    if (!target) {
      setGuideRect(null)
      return
    }
    const el = document.querySelector(target.selector) as HTMLElement | null
    if (!el) {
      setGuideRect(null)
      return
    }
    setGuideRect(el.getBoundingClientRect())
  }, [])

  const guideToTarget = useCallback(
    (target: SquirrelGuideTarget) => {
      lastActivityRef.current = Date.now()
      hideSoundPlayedRef.current = false
      clearScheduledTimers()
      setDuoMode(null)
      setTrickAction(null)
      setBrunoTrick('wave')
      setTreePerch('ground')
      setClimbPhase('none')

      const el = document.querySelector(target.selector) as HTMLElement | null
      setActiveGuide(target)
      setPhase('guiding')
      setBubbleOpen(false)
      playSquirrelGuideDing()

      if (el) {
        el.scrollIntoView({ behavior: calmMode ? 'auto' : 'smooth', block: 'center' })
        scheduleTimer(() => {
          const rect = el.getBoundingClientRect()
          setGuideRect(rect)
          const centerXPct = ((rect.left + rect.width / 2) / Math.max(window.innerWidth, 320)) * 100
          const clampedPct = Math.max(10, Math.min(82, centerXPct))
          setFacingLeft(clampedPct < xPct)
          setXPct(clampedPct)
          setBrunoFacingLeft(clampedPct < brunoXPct)
          setBrunoXPct(clampedPct > 50 ? clampedPct - 18 : clampedPct + 18)
        }, 300)
      }
    },
    [calmMode, clearScheduledTimers, scheduleTimer, xPct, brunoXPct]
  )

  const clearGuide = useCallback(() => {
    setActiveGuide(null)
    setGuideRect(null)
    setPhase('pause')
    setBrunoTrick(null)
  }, [])

  useEffect(() => {
    if (!activeGuide) return
    const update = () => syncGuideRect(activeGuide)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    const timer = window.setInterval(update, 450)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      window.clearInterval(timer)
    }
  }, [activeGuide, syncGuideRect])

  // Gentle long-idle hide + infrequent cute puppy/squirrel sounds ONLY when kid is NOT moving the mouse!
  useEffect(() => {
    const onPointerOrKeyUnlock = () => {
      unlockAudioContext()
    }

    const onUserActivity = () => {
      const now = Date.now()
      lastActivityRef.current = now
      lastMouseMoveRef.current = now
      if (phase === 'idle-hide') {
        hideSoundPlayedRef.current = false
        setPhase('pause')
        triggerTrick('cheer', 1200)
        setQuoteIdx((i) => (i + 1) % COZY_QUOTES.length)
      }
    }

    const events = ['mousemove', 'pointermove', 'touchmove', 'mousedown', 'keydown', 'touchstart', 'scroll']
    const unlockEvents = ['pointerdown', 'keydown', 'touchstart']
    events.forEach((ev) => window.addEventListener(ev, onUserActivity, { passive: true }))
    unlockEvents.forEach((ev) => window.addEventListener(ev, onPointerOrKeyUnlock, { passive: true }))

    const idleInterval = window.setInterval(() => {
      const now = Date.now()
      const idleFor = now - lastActivityRef.current
      const mouseStillFor = now - lastMouseMoveRef.current
      const sinceLastIdleSound = now - lastIdleSoundRef.current

      // Infrequent, soft puppy & squirrel vocalizations ONLY while mouse is still (>= 9s, 22s cooldown)
      if (
        !calmMode &&
        !parked &&
        !activeGuide &&
        duoMode !== 'nap' &&
        phase !== 'idle-hide' &&
        mouseStillFor >= 9000 &&
        sinceLastIdleSound >= 22000
      ) {
        lastIdleSoundRef.current = now
        if (idleAudioTurnRef.current === 'dog') {
          idleAudioTurnRef.current = 'squirrel'
          playDogBark()
          if (!duoMode && climbPhase === 'none') {
            setBrunoBadge('Yip-arf! 🐶')
            scheduleTimer(() => setBrunoBadge(null), 2000)
          }
        } else {
          idleAudioTurnRef.current = 'dog'
          playSquirrelCuteSqueak()
          if (!duoMode && !trickAction && climbPhase === 'none') {
            triggerTrick('wave', 1100, true)
          }
        }
      }

      if (activeGuide || parked || trickAction || duoMode || climbPhase !== 'none') return
      if (idleFor >= passiveIdleMs) {
        if (!hideSoundPlayedRef.current) {
          hideSoundPlayedRef.current = true
          playSquirrelHidePeek()
        }
        setPhase('idle-hide')
      }
    }, 2000)

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onUserActivity))
      unlockEvents.forEach((ev) => window.removeEventListener(ev, onPointerOrKeyUnlock))
      window.clearInterval(idleInterval)
    }
  }, [calmMode, phase, activeGuide, parked, trickAction, duoMode, climbPhase, passiveIdleMs, scheduleTimer, triggerTrick])

  // Autonomous Living Backyard Story Loop: full-screen walking, oak tree climbing, eating, chasing & dancing!
  useEffect(() => {
    if (
      calmMode ||
      parked ||
      activeGuide ||
      trickAction ||
      brunoTrick ||
      duoMode ||
      climbPhase !== 'none' ||
      phase === 'idle-hide'
    ) {
      return
    }

    const advanceStoryBeat = () => {
      const beat = autoStoryTickRef.current % 9
      autoStoryTickRef.current += 1

      if (beat === 0) {
        // Walk neatly to left & right clearings (never blocking center cards)
        setPhase('roam')
        setBrunoPhase('roam')
        setXPct((cur) => {
          setFacingLeft(11 < cur)
          return 11
        })
        setBrunoXPct((cur) => {
          setBrunoFacingLeft(88 < cur)
          return 88
        })
      } else if (beat === 1) {
        // Early automatic oak tree climb while Bruno trots over to watch!
        if (window.innerWidth >= 1280) {
          handleSelectTreePerch('hollow', true)
          scheduleTimer(() => {
            handleSelectTreePerch('ground', true)
          }, 4600)
        } else {
          startDuoPlay('tag-chase', true)
        }
      } else if (beat === 2) {
        // Autonomous Meal Time: Bruno eats kibble from 3D bowl, Nutmeg nibbles acorn!
        startDuoPlay('feed-time', true)
      } else if (beat === 3) {
        // Swap back across open side yards
        setPhase('roam')
        setBrunoPhase('roam')
        setXPct((cur) => {
          setFacingLeft(90 < cur)
          return 90
        })
        setBrunoXPct((cur) => {
          setBrunoFacingLeft(8 < cur)
          return 8
        })
      } else if (beat === 4) {
        startDuoPlay('highfive', true)
      } else if (beat === 5) {
        startDuoPlay('tag-chase', true)
      } else if (beat === 6) {
        if (window.innerWidth >= 1280) {
          handleSelectTreePerch('crown', true)
          scheduleTimer(() => {
            handleSelectTreePerch('ground', true)
          }, 4800)
        } else {
          startDuoPlay('dance-party', true)
        }
      } else if (beat === 7) {
        startDuoPlay('fetch-flip', true)
      } else {
        startDuoPlay(autoStoryTickRef.current % 18 >= 9 ? 'dance-party' : 'hide-seek', true)
      }
    }

    const initialTimer = autoStoryTickRef.current === 0 ? window.setTimeout(advanceStoryBeat, 1400) : undefined
    const runBeat = window.setInterval(advanceStoryBeat, 3600)

    return () => {
      if (initialTimer !== undefined) window.clearTimeout(initialTimer)
      window.clearInterval(runBeat)
    }
  }, [
    calmMode,
    parked,
    activeGuide,
    trickAction,
    brunoTrick,
    duoMode,
    climbPhase,
    phase,
    startDuoPlay,
    handleSelectTreePerch,
    scheduleTimer,
  ])

  const active3DAction: Squirrel3DAction =
    climbPhase === 'approach-trunk'
      ? 'walk'
      : climbPhase === 'bark-climb' || climbPhase === 'climb-down'
      ? 'climb'
      : trickAction
      ? trickAction
      : phase === 'idle-hide'
      ? 'hide'
      : phase === 'guiding'
      ? 'guide'
      : phase === 'roam'
      ? 'walk'
      : 'idle'

  const activeBrunoAction: Dog3DAction =
    climbPhase === 'bark-climb' || climbPhase === 'perched'
      ? brunoPhase === 'roam'
        ? 'walk'
        : 'admire'
      : brunoTrick
      ? brunoTrick
      : brunoPhase === 'roam'
      ? 'walk'
      : 'idle'

  const { vw, vh } = viewport
  const isWideDesktop = vw >= 1280
  const gutterW = Math.max(124, Math.min(275, (vw - 1048) / 2))
  const treeH = Math.max(300, Math.min(440, vh * 0.56))

  const trunkClimbLeftPct = isWideDesktop ? ((vw - 8 - gutterW * 0.62) / vw) * 100 : 86
  const perchedLeftPct =
    treePerch === 'low'
      ? isWideDesktop
        ? ((vw - 8 - gutterW * 0.72) / vw) * 100
        : 84
      : isWideDesktop
      ? ((vw - 8 - gutterW * 0.5) / vw) * 100
      : 86

  const targetLeftPct =
    climbPhase === 'approach-trunk' || climbPhase === 'bark-climb' || climbPhase === 'climb-down'
      ? trunkClimbLeftPct
      : climbPhase === 'perched'
      ? perchedLeftPct
      : parked
      ? 90
      : xPct

  const targetBrunoPct =
    parked && !duoMode && climbPhase === 'none' ? 7 : brunoXPct

  const targetBottomPx =
    climbPhase === 'bark-climb' || climbPhase === 'perched'
      ? treePerch === 'low'
        ? Math.round(32 + treeH * 0.25)
        : treePerch === 'hollow'
        ? Math.round(32 + treeH * 0.44)
        : Math.round(Math.min(Math.max(160, vh - 235), 32 + treeH * 0.68))
      : 22

  const activeMessage =
    duoMode === 'dance-party'
      ? `Woohoo! 3D Dance Party on the green meadow grass, ${studentName}!`
      : duoMode === 'highfive'
      ? `Best friends High-Five! Bruno & I love cheering you on!`
      : duoMode === 'tag-chase'
      ? `Haha! Catch me across the whole grassy yard, Bruno!`
      : duoMode === 'fetch-flip'
      ? `Look at Bruno catch that neon ball while I backflip!`
      : duoMode === 'feed-time'
      ? `Yummy snack break! Bruno is crunching kibble while I nibble my acorn!`
      : duoMode === 'hide-seek'
      ? `Shhh... playing 3D Hide-and-Seek with Bruno in the oak leaves!`
      : duoMode === 'nap'
      ? `Zzz... resting calmly side-by-side on the soft meadow grass.`
      : climbPhase === 'approach-trunk'
      ? `Running over to the oak tree trunk!`
      : climbPhase === 'bark-climb' || climbPhase === 'climb-down'
      ? `Hitch-hitch! Clinging right onto the oak bark climbing up!`
      : treePerch === 'crown'
      ? `Look ${studentName}! Made it up to the canopy while Bruno watches below!`
      : treePerch === 'hollow'
      ? `Cozy oak tree hollow! Secret golden acorns inside!`
      : treePerch === 'low'
      ? `Perched right on the oak branch! Tap Treetop to go higher!`
      : active3DAction === 'hide'
      ? `Peek-a-boo! Hiding in the 3D oak leaves—move or tap me anytime, ${studentName}!`
      : active3DAction === 'nibble'
      ? `Munch munch... delicious golden acorn! Ready for your next quest?`
      : active3DAction === 'flip'
      ? `Weee! 3D Spin Jump! Let's bring that joyful energy into your games!`
      : activeGuide
      ? activeGuide.message
      : COZY_QUOTES[quoteIdx]

  return (
    <>
      <BackyardSideWorld
        calmMode={calmMode}
        activePerch={treePerch}
        onSelectTreePerch={(p) => handleSelectTreePerch(p, false)}
        onBallPlay={() => startDuoPlay('fetch-flip', false)}
        onBoneTreat={() => startDuoPlay('feed-time', false)}
      />

      {/* Interactive Glowing Spotlight Ring around Guided Option */}
      <AnimatePresence>
        {activeGuide && guideRect && (
          <motion.div
            key={`spotlight-${activeGuide.id}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="fixed z-40 pointer-events-none rounded-3xl border-4 border-amber-400 shadow-[0_0_0_6px_rgba(251,191,36,0.28),0_18px_40px_rgba(245,158,11,0.3)]"
            style={{
              top: Math.max(8, guideRect.top - 8),
              left: Math.max(8, guideRect.left - 8),
              width: guideRect.width + 16,
              height: guideRect.height + 16,
            }}
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 1.1, repeat: Infinity }}
              className="absolute -top-9 left-4 px-3 py-1 rounded-full bg-amber-400 text-amber-950 font-black text-xs shadow-md border-2 border-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>🐿️</span>
              <span>Here! {activeGuide.label}</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════════════════════════════════════
          LARGER ROAMING 3D ROTTWEILER ("BRUNO") WALKING THE ENTIRE GRASS SCREEN
          ════════════════════════════════════════════════════════════════════════ */}
      <div className="fixed inset-x-0 bottom-0 h-0 z-[44] pointer-events-none select-none">
        <motion.div
          animate={{ left: `${targetBrunoPct}%`, bottom: 20 }}
          transition={{
            duration: calmMode ? 0.4 : duoMode === 'tag-chase' ? 1.55 : 2.7,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="fixed pointer-events-auto"
        >
            <div ref={brunoPetRef} className="-translate-x-1/2 flex flex-col items-center relative">
              <AnimatePresence>
                {brunoBadge && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.9 }}
                    className="mb-0.5 px-2.5 py-1 rounded-2xl bg-white/95 border-2 border-amber-300 shadow-lg text-[10px] font-black text-slate-800 whitespace-nowrap"
                  >
                    {brunoBadge}
                  </motion.div>
                )}
              </AnimatePresence>

              <Bruno3D
                key="bruno-studio-v3"
                action={activeBrunoAction}
                facingLeft={brunoFacingLeft}
                calmMode={calmMode}
                sizePx={isWideDesktop ? 166 : 116}
                accessory={petCare.brunoAccessory}
                heartBurstTick={heartBurstTick}
                onClick={() => {
                  clearScheduledTimers()
                  setDuoMode(null)
                  boostBond(10, 5, 0, true)
                  const dogActions: { act: Dog3DAction; msg: string }[] = [
                    { act: 'eat', msg: 'Crunch! Eating from my bowl! 🥣' },
                    { act: 'wave', msg: 'Arf! High-Five friend! 🐾' },
                    { act: 'play-bow', msg: 'Play-bow! Chase me! 🎉' },
                    { act: 'fetch', msg: 'Boing! Neon ball catch! 🎾' },
                    { act: 'spin', msg: 'Weee! 3D Puppy Spin! ⭐' },
                    { act: 'dance', msg: 'Dancing on the meadow! 💃' },
                  ]
                  const next = dogActions[autoStoryTickRef.current % dogActions.length]
                  autoStoryTickRef.current += 1
                  triggerBrunoTrick(next.act, 2600, next.msg, false)
                  setBubbleOpen((open) => !open)
                }}
              />
            </div>
        </motion.div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          ROAMING & REAL BARK-CLIMBING 3D SQUIRREL COMPANION ("NUTMEG")
          ════════════════════════════════════════════════════════════════════════ */}
      <div className="fixed inset-x-0 bottom-0 h-0 z-[45] pointer-events-none select-none">
        <motion.div
          animate={{ left: `${targetLeftPct}%`, bottom: targetBottomPx }}
          transition={{
            duration:
              calmMode
                ? 0.35
                : climbPhase === 'approach-trunk'
                ? 0.82
                : climbPhase === 'bark-climb' || climbPhase === 'climb-down'
                ? 1.05
                : climbPhase === 'perched'
                ? 0.45
                : duoMode === 'tag-chase'
                ? 1.45
                : phase === 'guiding'
                ? 1.0
                : 2.2,
            ease: climbPhase === 'bark-climb' ? [0.33, 1, 0.68, 1] : [0.22, 1, 0.36, 1],
          }}
          className="fixed pointer-events-auto"
        >
          <div className="-translate-x-1/2 flex items-end gap-2">
            {/* Transparent Real-Time 3D WebGL Squirrel Character */}
            <div ref={nutmegPetRef} className="relative flex flex-col items-center">
              <Nutmeg3D
                key="nutmeg-studio-v3"
                action={active3DAction}
                facingLeft={facingLeft}
                calmMode={calmMode}
                sizePx={isWideDesktop ? 136 : 98}
                accessory={petCare.nutmegAccessory}
                heartBurstTick={heartBurstTick}
                onClick={() => {
                  lastActivityRef.current = Date.now()
                  setDuoMode(null)
                  boostBond(10, 5, 0, true)
                  if (phase === 'idle-hide' || trickAction === 'hide') {
                    clearGuide()
                    triggerTrick('cheer', 1400, false)
                  } else {
                    const nextTricks: Squirrel3DAction[] = ['cheer', 'nibble', 'flip', 'dance', 'wave']
                    const pick = nextTricks[quoteIdx % nextTricks.length]
                    triggerTrick(pick, pick === 'flip' ? 960 : 2200, false)
                  }
                  setBubbleOpen((open) => !open)
                  setQuoteIdx((q) => (q + 1) % COZY_QUOTES.length)
                }}
              />
            </div>
          </div>
        </motion.div>
      </div>

      {/* Fixed Spatial Pet Studio Drawer (anchored steadily above bottom grass bar — never clips or shifts!) */}
      <AnimatePresence>
        {bubbleOpen && (
          <motion.div
            ref={bubblePanelRef}
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            className="fixed bottom-16 right-4 sm:right-6 z-[52] p-4 bg-white/95 backdrop-blur-xl rounded-3xl border-2 border-amber-300 shadow-2xl w-80 sm:w-[22rem] max-h-[75vh] overflow-y-auto text-xs text-slate-800 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-[11px] uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                <span>🐿️🐶</span>
                <span>
                  {duoMode
                    ? 'Best Friends Playtime!'
                    : phase === 'guiding'
                    ? 'Nutmeg 3D Guide'
                    : 'Nutmeg & Bruno 3D'}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                {activeGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound()
                      clearGuide()
                    }}
                    className="px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-600 cursor-pointer"
                  >
                    Done
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playTapSound()
                    setBubbleOpen(false)
                  }}
                  title="Hide Pet Studio"
                  className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-[10px] font-black text-slate-500 cursor-pointer flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            </div>

            <p className="font-bold text-slate-700 leading-snug">{activeMessage}</p>

            {/* Best-Friend XP, Care Meters & Instant 3D Pet Love */}
            <div className="p-2.5 rounded-2xl bg-gradient-to-br from-amber-50/90 via-white to-sky-50/90 border border-amber-200/75 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-[10px]">
                    Lv.{petLevel} Pals
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                    {levelProgressPct}/100 XP
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playSquirrelCuteSqueak()
                    triggerTrick('cheer', 1800, false)
                    triggerBrunoTrick('wave', 1800, 'We love you! ❤️', false)
                    boostBond(12, 8, 2, true)
                  }}
                  className="px-2.5 py-1 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-black shadow-xs cursor-pointer transition-transform active:scale-95"
                >
                  ❤️ Pet Pals
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] font-bold">
                <div>
                  <div className="flex justify-between text-slate-600 mb-0.5">
                    <span>Joy</span>
                    <span>{petCare.happiness}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-300"
                      style={{ width: `${petCare.happiness}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-slate-600 mb-0.5">
                    <span>Tummy</span>
                    <span>{petCare.fullness}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
                      style={{ width: `${petCare.fullness}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live 3D Wardrobe Closet (Equips on 3D WebGL Models!) */}
            <div className="p-2 rounded-2xl bg-sky-50/75 border border-sky-200/75 space-y-1.5">
              <div className="text-[9px] font-black uppercase tracking-wider text-sky-700">
                Live 3D Wardrobe:
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-black text-amber-800 mr-0.5">🐿️</span>
                {(
                  [
                    { id: 'none', label: 'Natural' },
                    { id: 'crown', label: '👑 Crown' },
                    { id: 'beret', label: '🎨 Cap' },
                    { id: 'scarf', label: '🧣 Scarf' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      playTapSound()
                      setPetCare((prev) => ({ ...prev, nutmegAccessory: opt.id }))
                    }}
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition-all ${
                      petCare.nutmegAccessory === opt.id
                        ? 'bg-sky-500 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-sky-100/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-black text-slate-700 mr-0.5">🐶</span>
                {(
                  [
                    { id: 'none', label: 'Classic' },
                    { id: 'shades', label: '😎 Shades' },
                    { id: 'bowtie', label: '🎀 Bowtie' },
                    { id: 'crown', label: '👑 Crown' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      playTapSound()
                      setPetCare((prev) => ({ ...prev, brunoAccessory: opt.id }))
                    }}
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer transition-all ${
                      petCare.brunoAccessory === opt.id
                        ? 'bg-violet-500 text-white border-violet-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-violet-100/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Play Together 3D Pet Actions */}
            <div className="space-y-1">
              <div className="text-[9px] font-black uppercase tracking-wider text-amber-600">
                Auto &amp; Manual Playtime:
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => startDuoPlay('feed-time', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'feed-time'
                      ? 'bg-orange-500 text-white border-orange-600'
                      : 'bg-orange-50 hover:bg-orange-100 text-orange-900 border-orange-200'
                  }`}
                >
                  🥣 Feed
                </button>
                <button
                  type="button"
                  onClick={() => startDuoPlay('dance-party', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'dance-party'
                      ? 'bg-pink-500 text-white border-pink-600'
                      : 'bg-pink-50 hover:bg-pink-100 text-pink-900 border-pink-200'
                  }`}
                >
                  💃 Dance
                </button>
                <button
                  type="button"
                  onClick={() => startDuoPlay('highfive', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'highfive'
                      ? 'bg-rose-500 text-white border-rose-600'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
                  }`}
                >
                  🤝 High-Five
                </button>
                <button
                  type="button"
                  onClick={() => startDuoPlay('tag-chase', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'tag-chase'
                      ? 'bg-emerald-500 text-white border-emerald-600'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                  }`}
                >
                  🏃 Chase
                </button>
                <button
                  type="button"
                  onClick={() => startDuoPlay('fetch-flip', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'fetch-flip'
                      ? 'bg-lime-500 text-white border-lime-600'
                      : 'bg-lime-50 hover:bg-lime-100 text-lime-900 border-lime-200'
                  }`}
                >
                  🎾 Fetch
                </button>
                <button
                  type="button"
                  onClick={() => startDuoPlay('hide-seek', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'hide-seek'
                      ? 'bg-teal-500 text-white border-teal-600'
                      : 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200'
                  }`}
                >
                  🌿 Hide &amp; Seek
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTreePerch(treePerch === 'ground' ? 'crown' : 'ground', false)}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    treePerch !== 'ground'
                      ? 'bg-amber-400 text-amber-950 border-amber-500'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                  }`}
                >
                  {treePerch === 'ground' ? '🌳 Climb' : '⬇️ Down'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (duoMode === 'nap') {
                      setDuoMode(null)
                      setTrickAction(null)
                      setBrunoTrick(null)
                      setBrunoBadge(null)
                    } else {
                      startDuoPlay('nap', false)
                    }
                  }}
                  className={`px-2 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all ${
                    duoMode === 'nap'
                      ? 'bg-indigo-500 text-white border-indigo-600'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200'
                  }`}
                >
                  😴 Nap
                </button>
              </div>
            </div>

            {/* Quick Individual Tricks */}
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setDuoMode(null)
                  triggerTrick('nibble', 2800, false)
                }}
                className="px-2 py-0.5 rounded-lg text-[10px] font-black border bg-orange-50 hover:bg-orange-100 text-orange-900 border-orange-200 cursor-pointer"
              >
                🌰 Nibble
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuoMode(null)
                  triggerTrick('flip', 960, false)
                }}
                className="px-2 py-0.5 rounded-lg text-[10px] font-black border bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-200 cursor-pointer"
              >
                🤸 Flip!
              </button>
              <button
                type="button"
                onClick={() => triggerBrunoTrick('play-bow', 2000, 'Play-bow! Woof! 🐾', false)}
                className="px-2 py-0.5 rounded-lg text-[10px] font-black border bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200 cursor-pointer"
              >
                🐶 Bow
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  if (treePerch !== 'ground') {
                    handleSelectTreePerch('ground', false)
                  } else {
                    clearScheduledTimers()
                    setDuoMode(null)
                    setParked((p) => !p)
                  }
                }}
                className="px-2 py-0.5 rounded-lg text-[10px] font-black border bg-white hover:bg-slate-100 text-slate-700 border-slate-200 cursor-pointer"
              >
                {treePerch !== 'ground' ? '⬇️ Ground' : parked ? '🐾 Walk' : '🏠 Rest'}
              </button>
            </div>

            {/* Student Option Guide Chips */}
            {guideTargets.length > 0 && (
              <div className="pt-1.5 border-t border-amber-100 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Guide Me To An Option:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {guideTargets.map((target) => {
                    const isGuidingThis = activeGuide?.id === target.id
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => guideToTarget(target)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-black transition-all cursor-pointer flex items-center gap-1 border ${
                          isGuidingThis
                            ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-xs'
                            : 'bg-white hover:bg-amber-50 text-slate-800 border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <span>{target.icon}</span>
                        <span>{target.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Bottom Meadow Grass Toolbar Dock (Zero Overlap with Oak Tree or 3D Toys!) */}
      <div
        ref={studioDockRef}
        className="fixed bottom-2 left-1/2 -translate-x-1/2 z-[46] flex items-center gap-1.5 pointer-events-auto"
      >
        <button
          type="button"
          onClick={() => {
            playSquirrelCuteSqueak()
            triggerTrick('cheer', 1600, false)
            triggerBrunoTrick('wave', 1600, 'Love! ❤️', false)
            boostBond(10, 6, 1, true)
          }}
          className="px-3 py-1.5 rounded-full bg-white/95 hover:bg-rose-50 text-rose-600 text-[11px] font-black shadow-md border border-rose-200 cursor-pointer transition-transform hover:scale-105 active:scale-95 flex items-center gap-1"
          title="Pet Nutmeg & Bruno for 3D Hearts"
        >
          <span>❤️</span>
          <span className="hidden sm:inline">Pet</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound()
            setBubbleOpen((v) => !v)
          }}
          className="px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-800 text-xs font-bold shadow-md border border-amber-200/90 cursor-pointer transition-transform hover:scale-105 active:scale-95 flex items-center gap-2"
          title="Open 3D Pet Studio, Wardrobe & Guides"
        >
          <span>🐿️🐶</span>
          <span className="font-[var(--font-display)]">3D Pets Studio</span>
          <span className="px-1.5 py-0.5 rounded-full bg-amber-400/90 text-amber-950 text-[10px] font-black">
            Lv.{petLevel}
          </span>
          <span className="text-rose-500 text-[11px] font-black tabular-nums">♥ {petCare.happiness}%</span>
        </button>
      </div>
    </>
  )
}
