import { useState, useEffect, lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import {
  Sparkles,
  Play,
  ArrowRight,
  Camera,
  Mic,
  Box,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  CheckCircle2,
  Gamepad2,
  HeartHandshake,
  GraduationCap,
  ShieldCheck,
  Sliders,
  Users,
  RotateCcw,
  Menu,
  Eye,
  Compass,
  Award,
  FileText,
  Layers,
  Activity,
} from 'lucide-react'
import { LEVEL_INFO, GAME_CATALOGUE } from '../data/games'
import type { GameDefinition } from '../types/game'
import { apiSystemTelemetry } from '../api/client'
import NutmegMascot from '../components/NutmegMascot'
import type { Squirrel3DAction } from '../components/Nutmeg3D'
import ConfettiBurst from '../components/ConfettiBurst'
import BackendStatusPill from '../components/BackendStatusPill'
import InteractiveIntroWizard from '../components/InteractiveIntroWizard'
import SlideDrawer from '../components/SlideDrawer'
import QuestGlyph, {
  AcornTreatIcon,
  FlipMotionIcon,
  SkillSparkMark,
  TrialOptionIcon,
  XpStarEmblem,
  type TrialIconKind,
} from '../components/QuestGlyph'
import {
  AmbientAuroraBg,
  AnimatedCounter,
  FloatingPageDock,
  GlassButton3D,
  GlassLink3D,
  ScrollReveal,
  SpotlightGlassCard,
  TiltCard3D,
} from '../components/PremiumMotion'
import { useSensoryStore } from '../store/sensoryStore'
import { useAuthStore } from '../store/authStore'
import {
  playTapSound,
  playSuccessChime,
  playFanfare,
  playGentleNudge,
  playMascotChirp,
  playSquirrelChirp,
  playSquirrelNibble,
  playSquirrelSpinYay,
  playGameLaunchSound,
} from '../utils/soundFx'

const Nutmeg3D = lazy(() => import('../components/Nutmeg3D'))
const Kid3DOrb = lazy(() => import('../components/Kid3DOrb'))

const LEVEL_STYLES: Record<
  number,
  { hex: string; pill: string; barGradient: string; glow: string; short: string }
> = {
  1: {
    hex: '#1CB0F6',
    pill: 'bg-sky-500/12 text-sky-700 border-sky-300/60',
    barGradient: 'from-[#1CB0F6] to-[#38BDF8]',
    glow: 'rgba(28, 176, 246, 0.18)',
    short: 'Focus & Motor',
  },
  2: {
    hex: '#8B5CF6',
    pill: 'bg-violet-500/12 text-violet-700 border-violet-300/60',
    barGradient: 'from-[#8B5CF6] to-[#C084FC]',
    glow: 'rgba(139, 92, 246, 0.18)',
    short: 'Emotion Cues',
  },
  3: {
    hex: '#FF9600',
    pill: 'bg-amber-500/12 text-amber-800 border-amber-300/60',
    barGradient: 'from-[#FF9600] to-[#FBBF24]',
    glow: 'rgba(255, 150, 0, 0.18)',
    short: 'Speech & Story',
  },
  4: {
    hex: '#58CC02',
    pill: 'bg-emerald-500/12 text-emerald-800 border-emerald-300/60',
    barGradient: 'from-[#58CC02] to-[#34D399]',
    glow: 'rgba(88, 204, 2, 0.18)',
    short: 'Social Sync',
  },
  5: {
    hex: '#14B8A6',
    pill: 'bg-teal-500/12 text-teal-800 border-teal-300/60',
    barGradient: 'from-[#14B8A6] to-[#0EA5E9]',
    glow: 'rgba(20, 184, 166, 0.18)',
    short: '3D Life Sims',
  },
}

const CAPABILITY_BADGES = [
  'Sensory-Safe Learning for Autism',
  '60 FPS Vision Hand & Face Tracking',
  'Voice, Touch & Keyboard Friendly',
  'Unified Home & Educator Insights',
]

const MINI_TRIALS: {
  id: number
  tag: string
  prompt: string
  options: { id: string; kind: TrialIconKind; label: string; correct: boolean }[]
  successMsg: string
}[] = [
  {
    id: 1,
    tag: 'Emotion Cue',
    prompt: 'How is Nutmeg feeling right now?',
    options: [
      { id: 'happy', kind: 'happy', label: 'Happy & Bright', correct: true },
      { id: 'sleepy', kind: 'sleepy', label: 'Super Sleepy', correct: false },
    ],
    successMsg: 'Nice catch! Mirroring joyful smiles builds confidence.',
  },
  {
    id: 2,
    tag: 'Turn-Taking',
    prompt: 'The signal just turned GREEN. What comes next?',
    options: [
      { id: 'look-go', kind: 'calm', label: 'Look calmly, then go', correct: true },
      { id: 'rush', kind: 'rush', label: 'Rush right away', correct: false },
    ],
    successMsg: 'Awesome! Calm pauses make everyday transitions easier.',
  },
]

type PaceMode = 'gentle' | 'balanced' | 'challenge'
type ModalityMode = 'camera' | 'voice' | 'touch'
type PortalTab = 'kid' | 'parent' | 'teacher'
type LevelFilterId = 'all' | '1' | '2' | '3' | '4' | '5'

const PACING_PROFILES: Record<
  PaceMode,
  {
    label: string
    path: string
    area: string
    points: [number, number][]
    color: string
    cueWindow: string
    scaffold: string
    summary: string
  }
> = {
  gentle: {
    label: 'Gentle Pace',
    path: 'M 20 106 C 110 102, 180 86, 260 72 C 330 60, 380 48, 420 44',
    area: 'M 20 106 C 110 102, 180 86, 260 72 C 330 60, 380 48, 420 44 L 420 128 L 20 128 Z',
    points: [
      [120, 95],
      [255, 73],
      [410, 45],
    ],
    color: '#1CB0F6',
    cueWindow: '1,400 ms',
    scaffold: 'High Visual Hints',
    summary: 'Extra calm dwell time and soft visual halos keep early attempts stress-free.',
  },
  balanced: {
    label: 'Balanced Flow',
    path: 'M 20 110 C 105 92, 195 62, 275 46 C 345 32, 390 26, 420 22',
    area: 'M 20 110 C 105 92, 195 62, 275 46 C 345 32, 390 26, 420 22 L 420 128 L 20 128 Z',
    points: [
      [120, 82],
      [265, 48],
      [410, 23],
    ],
    color: '#58CC02',
    cueWindow: '820 ms',
    scaffold: 'Adaptive Guidance',
    summary: 'Gradually fades helper prompts as hand steadiness and response fluency climb.',
  },
  challenge: {
    label: 'Challenge Mode',
    path: 'M 20 114 C 95 76, 175 38, 255 24 C 330 14, 380 12, 420 10',
    area: 'M 20 114 C 95 76, 175 38, 255 24 C 330 14, 380 12, 420 10 L 420 128 L 20 128 Z',
    points: [
      [120, 56],
      [255, 24],
      [410, 11],
    ],
    color: '#8B5CF6',
    cueWindow: '480 ms',
    scaffold: 'Independent Mastery',
    summary: 'Brisk transitions, finer target paths, and independent turn-taking prompts.',
  },
}

const MODALITY_SPECS: Record<
  ModalityMode,
  {
    title: string
    headline: string
    desc: string
    badge: string
    color: string
    bullets: string[]
  }
> = {
  camera: {
    title: 'Camera Vision',
    headline: '60 FPS Hand, Face & Posture Perception',
    desc: 'Runs local computer vision overlays with rounded daylight HUD guidance and forgiving hit zones.',
    badge: 'Levels 1, 2 & 4',
    color: '#1CB0F6',
    bullets: ['Pinch, finger trace & nose targets', 'Smile & pose mirror matching'],
  },
  voice: {
    title: 'Voice & Cards',
    headline: 'Whisper-Ready Speech & Candy Starter Cards',
    desc: 'Children can speak freely at their own pace or tap crisp starter word chips at any time.',
    badge: 'Level 3 Quests',
    color: '#FF9600',
    bullets: ['Zero rush timers or harsh buzzers', 'Instant visual transcript feedback'],
  },
  touch: {
    title: '3D Worlds & Touch',
    headline: 'Interactive 3D Life Simulators in Browser',
    desc: 'Practice school mornings, public bus travel, and grocery shopping in safe daylight 3D worlds.',
    badge: 'Level 5 + Universal Fallback',
    color: '#14B8A6',
    bullets: ['WASD, arrows, pointer or tap', 'Every camera game works by touch too'],
  },
}

export default function LandingPage() {
  const {
    calmMode,
    soundEnabled,
    heroXp,
    toggleCalmMode,
    toggleSound,
    addHeroXp,
  } = useSensoryStore()
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn)

  const [introOpen, setIntroOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [inspectedGame, setInspectedGame] = useState<GameDefinition | null>(null)
  const [levelFilter, setLevelFilter] = useState<LevelFilterId>('all')
  const [trialIndex, setTrialIndex] = useState(0)
  const [pickedOption, setPickedOption] = useState<string | null>(null)
  const [trialDone, setTrialDone] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const [wrongNudge, setWrongNudge] = useState(false)
  const [confettiActive, setConfettiActive] = useState(false)
  const [hero3dTrick, setHero3dTrick] = useState<Squirrel3DAction | null>(null)

  const [capIdx, setCapIdx] = useState(0)
  const [paceMode, setPaceMode] = useState<PaceMode>('balanced')
  const [modalityMode, setModalityMode] = useState<ModalityMode>('camera')
  const [portalPreview, setPortalPreview] = useState<PortalTab>('kid')
  const [bentoOrbBurst, setBentoOrbBurst] = useState(false)

  useEffect(() => {
    if (calmMode) return
    const timer = window.setInterval(() => {
      setCapIdx((i) => (i + 1) % CAPABILITY_BADGES.length)
    }, 3400)
    return () => window.clearInterval(timer)
  }, [calmMode])

  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 })

  const { data: telemetry } = useQuery({
    queryKey: ['system-telemetry'],
    queryFn: apiSystemTelemetry,
    staleTime: 30_000,
    retry: 1,
  })

  const currentTrial = MINI_TRIALS[trialIndex]
  const filteredGames =
    levelFilter === 'all'
      ? GAME_CATALOGUE
      : GAME_CATALOGUE.filter((g) => g.level === Number(levelFilter))

  const activePace = PACING_PROFILES[paceMode]
  const activeModality = MODALITY_SPECS[modalityMode]
  const activeTierNum = levelFilter === 'all' ? 0 : Number(levelFilter)

  const handleTrialAnswer = (optId: string, isCorrect: boolean) => {
    setPickedOption(optId)
    if (isCorrect) {
      playSuccessChime()
      setWrongNudge(false)
      setTrialDone(true)
      setHero3dTrick('cheer')
      setConfettiActive(true)
      addHeroXp(15)
      window.setTimeout(() => {
        setConfettiActive(false)
        setHero3dTrick(null)
      }, 1200)
    } else {
      playGentleNudge()
      setWrongNudge(true)
      window.setTimeout(() => setWrongNudge(false), 450)
    }
  }

  const handleNextTrial = () => {
    playTapSound()
    if (trialIndex < MINI_TRIALS.length - 1) {
      setTrialIndex((i) => i + 1)
      setPickedOption(null)
      setTrialDone(false)
    } else {
      playFanfare()
      setAllDone(true)
      setConfettiActive(true)
      window.setTimeout(() => setConfettiActive(false), 1200)
    }
  }

  const handleResetTrial = () => {
    playTapSound()
    setTrialIndex(0)
    setPickedOption(null)
    setTrialDone(false)
    setAllDone(false)
  }

  const triggerTrick = (action: Squirrel3DAction, ms: number) => {
    setHero3dTrick(action)
    if (action === 'nibble') playSquirrelNibble()
    else if (action === 'flip') playSquirrelSpinYay()
    else playSquirrelChirp()
    window.setTimeout(() => setHero3dTrick(null), ms)
  }

  const triggerOrbCelebrate = () => {
    playSuccessChime()
    setBentoOrbBurst(true)
    window.setTimeout(() => setBentoOrbBurst(false), 850)
  }

  return (
    <div
      className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${
        calmMode ? 'calm-theme bg-[#F4F7F3] text-slate-800' : 'hero-mesh-bg text-slate-900'
      }`}
    >
      <AmbientAuroraBg />

      {/* Subtle architectural spatial dot matrix */}
      {!calmMode && (
        <div
          aria-hidden
          className="fixed inset-0 pointer-events-none z-0 opacity-60"
          style={{
            backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(ellipse 85% 70% at 50% 20%, black 35%, transparent 100%)',
          }}
        />
      )}

      <ConfettiBurst active={confettiActive} count={32} />
      <InteractiveIntroWizard open={introOpen} onClose={() => setIntroOpen(false)} />

      {/* Mobile Navigation Drawer */}
      <SlideDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        side="left"
        title="SkillSpark"
        subtitle="Quick navigation"
        icon={<SkillSparkMark size={28} animated={false} />}
        widthClass="max-w-xs"
      >
        <div className="space-y-2.5">
          {[
            { href: '#features', label: 'Capabilities', icon: <Layers className="w-4 h-4 text-[#8B5CF6]" /> },
            { href: '#games', label: 'All 15 Quests', icon: <Gamepad2 className="w-4 h-4 text-[#1CB0F6]" /> },
            { href: '#how', label: 'How It Works', icon: <Sliders className="w-4 h-4 text-[#FF9600]" /> },
            { href: '#portals', label: 'Portals', icon: <Users className="w-4 h-4 text-[#58CC02]" /> },
          ].map((nav) => (
            <a
              key={nav.href}
              href={nav.href}
              onClick={() => {
                playTapSound()
                setMobileMenuOpen(false)
              }}
              className="flex items-center gap-3 p-3.5 rounded-2xl glass-pill hover:bg-white text-slate-800 font-bold text-sm no-underline transition-all"
            >
              {nav.icon}
              <span>{nav.label}</span>
            </a>
          ))}
          <div className="pt-4 border-t border-slate-200/70 space-y-2.5">
            <GlassButton3D
              variant="frosted"
              onClick={() => {
                setMobileMenuOpen(false)
                setIntroOpen(true)
              }}
              className="w-full py-3 text-xs uppercase tracking-wider"
            >
              <Sparkles className="w-4 h-4 text-[#1CB0F6]" />
              <span>30s Tour</span>
            </GlassButton3D>
            <GlassLink3D
              to="/login"
              variant="green"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-3 text-xs uppercase tracking-wider"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Sign In</span>
            </GlassLink3D>
          </div>
        </div>
      </SlideDrawer>

      {/* Quest Quick Preview Drawer */}
      <SlideDrawer
        open={Boolean(inspectedGame)}
        onClose={() => setInspectedGame(null)}
        side="right"
        title={inspectedGame?.name}
        subtitle={inspectedGame ? `Level ${inspectedGame.level} • ${LEVEL_INFO[inspectedGame.level]?.name}` : ''}
        icon={inspectedGame ? <QuestGlyph gameId={inspectedGame.id} size="sm" framed={false} /> : undefined}
      >
        {inspectedGame && (
          <div className="space-y-5">
            <div className="p-5 rounded-3xl glass-surface flex items-center gap-4">
              <QuestGlyph gameId={inspectedGame.id} size="xl" />
              <p className="text-sm font-medium text-slate-700 leading-relaxed">
                {inspectedGame.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200/80 font-bold text-sky-900 flex items-center gap-2">
                {inspectedGame.needs.camera ? <Camera className="w-4 h-4 text-sky-600" /> : <Gamepad2 className="w-4 h-4 text-sky-600" />}
                <span>{inspectedGame.needs.camera ? 'Camera + Touch' : 'Touch & Keyboard'}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-violet-50/80 border border-violet-200/80 font-bold text-violet-900 flex items-center gap-2">
                {inspectedGame.needs.microphone ? <Mic className="w-4 h-4 text-violet-600" /> : <ShieldCheck className="w-4 h-4 text-violet-600" />}
                <span>{inspectedGame.needs.microphone ? 'Voice + Choice Cards' : 'Calm Mode Ready'}</span>
              </div>
            </div>

            <GlassLink3D
              to={isLoggedIn ? `/kid/games/${inspectedGame.id}` : '/login?role=kid'}
              variant="green"
              onClick={() => playGameLaunchSound(inspectedGame.level)}
              className="w-full py-3.5 text-sm uppercase tracking-wider"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isLoggedIn ? `Launch ${inspectedGame.name}` : 'Sign In to Play'}</span>
            </GlassLink3D>
          </div>
        )}
      </SlideDrawer>

      {/* ── Floating Liquid-Glass Header ──────────────────────────────────── */}
      <div className="sticky top-0 z-50 px-3 sm:px-6 pt-3 pointer-events-none">
        <header className="max-w-7xl mx-auto rounded-2xl glass-surface px-4 sm:px-5 h-16 flex items-center justify-between gap-3 pointer-events-auto relative overflow-hidden">
          <motion.div
            style={{ scaleX, transformOrigin: '0%' }}
            className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#FF9600]"
          />

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setMobileMenuOpen(true)
              }}
              aria-label="Open menu"
              className="md:hidden w-9 h-9 rounded-xl glass-pill text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <Link to="/" className="flex items-center gap-2.5 no-underline shrink-0 group">
              <SkillSparkMark size={40} animated />
              <div className="leading-none">
                <span className="font-[var(--font-display)] font-bold text-xl sm:text-2xl tracking-tight text-slate-900">
                  Skill<span className="text-[#58CC02]">Spark</span>
                </span>
                <span className="hidden sm:block text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                  Adaptive Learning
                </span>
              </div>
            </Link>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs font-bold uppercase tracking-wider text-slate-500">
            <a href="#features" className="hover:text-[#8B5CF6] transition-colors no-underline text-inherit">
              Engine
            </a>
            <a href="#games" className="hover:text-[#1CB0F6] transition-colors no-underline text-inherit">
              Quests
            </a>
            <a href="#how" className="hover:text-[#FF9600] transition-colors no-underline text-inherit">
              How It Works
            </a>
            <a href="#portals" className="hover:text-[#58CC02] transition-colors no-underline text-inherit">
              Portals
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <BackendStatusPill />

            <button
              type="button"
              onClick={() => toggleSound()}
              aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
              title={soundEnabled ? 'Sounds ON' : 'Sounds OFF'}
              className="w-9 h-9 rounded-xl glass-pill hover:bg-white text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#58CC02]" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                toggleCalmMode()
              }}
              aria-label="Toggle sensory calm mode"
              title={calmMode ? 'Calm Mode ON' : 'Calm Mode'}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all border ${
                calmMode
                  ? 'bg-teal-500/15 border-teal-400/60 text-teal-800'
                  : 'glass-pill text-slate-600 hover:bg-white'
              }`}
            >
              {calmMode ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-[#FF9600]" />}
              <span className="hidden xl:inline">{calmMode ? 'Calm ON' : 'Calm'}</span>
            </button>

            <GlassLink3D
              to="/login"
              variant="frosted"
              className="hidden sm:inline-flex px-4 py-2 text-xs uppercase tracking-wider"
            >
              Sign In
            </GlassLink3D>

            <GlassLink3D
              to="/login"
              variant="green"
              className="px-4 sm:px-5 py-2 text-xs uppercase tracking-wider"
            >
              <span>Start</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </GlassLink3D>
          </div>
        </header>
      </div>

      {/* ── Hero Section: Editorial Kinetic Left + Spatial Interactive Stage ── */}
      <section className="relative pt-10 pb-14 sm:pt-16 sm:pb-20 px-4 sm:px-6 z-10">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Narrative */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full glass-pill text-xs font-bold text-emerald-800 min-w-[260px] justify-center lg:justify-start">
              <span className={`w-2 h-2 rounded-full bg-[#58CC02] ${calmMode ? '' : 'animate-pulse'}`} />
              <AnimatePresence mode="wait">
                <motion.span
                  key={capIdx}
                  initial={calmMode ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={calmMode ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                >
                  {CAPABILITY_BADGES[capIdx]}
                </motion.span>
              </AnimatePresence>
            </div>

            <h1 className="font-[var(--font-display)] font-bold text-4xl sm:text-5xl xl:text-[3.7rem] text-slate-900 leading-[1.05] tracking-tight">
              Build social &amp; life skills through{' '}
              <span className="relative inline-block">
                <span className="bg-gradient-to-r from-[#58CC02] via-[#10B981] to-[#1CB0F6] bg-clip-text text-transparent">
                  calm, joyful play.
                </span>
                <svg
                  aria-hidden
                  viewBox="0 0 280 18"
                  fill="none"
                  className="w-full h-3.5 -mt-1 pointer-events-none"
                  preserveAspectRatio="none"
                >
                  <motion.path
                    d="M4 12 C 70 3, 185 3, 276 11"
                    stroke="#58CC02"
                    strokeWidth="4"
                    strokeLinecap="round"
                    initial={{ pathLength: calmMode ? 1 : 0, opacity: 0.2 }}
                    animate={{ pathLength: 1, opacity: 0.85 }}
                    transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 font-medium max-w-xl mx-auto lg:mx-0 leading-relaxed">
              Camera, voice, and 3D quests that adapt gently to each child—keeping kids motivated while uniting parents and special educators.
            </p>

            {/* Glass 3D CTA Row */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-1">
              <GlassLink3D
                to="/login"
                variant="green"
                className="w-full sm:w-auto px-8 py-4 text-base"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start Free Quest</span>
              </GlassLink3D>

              <GlassButton3D
                variant="frosted"
                onClick={() => {
                  playMascotChirp()
                  setIntroOpen(true)
                }}
                className="w-full sm:w-auto px-7 py-4 text-base"
              >
                <Sparkles className="w-5 h-5 text-[#1CB0F6]" />
                <span>30s Guided Tour</span>
              </GlassButton3D>
            </div>

            {/* Quiet 3-Point Trust Strip */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2 text-xs font-bold text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#58CC02]" /> No harsh buzzers
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#1CB0F6]" /> Camera, voice or touch
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#FF9600]" /> Printable IEP reports
              </span>
            </div>
          </motion.div>

          {/* Right: Spatial Interactive Studio Stage */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.52, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative"
          >
            {/* Floating Spatial Telemetry Chips around the stage */}
            <motion.div
              animate={calmMode ? undefined : { y: [0, -7, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl glass-surface text-xs font-bold text-slate-700 absolute -top-4 right-5 z-20 shadow-lg"
            >
              <Eye className="w-4 h-4 text-[#1CB0F6]" />
              <span>60 FPS Vision Ready</span>
            </motion.div>

            <motion.div
              animate={calmMode ? undefined : { y: [0, 6, 0] }}
              transition={{ duration: 4.8, delay: 0.5, repeat: Infinity, ease: 'easeInOut' }}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl glass-surface text-xs font-bold text-emerald-800 absolute -bottom-4 left-6 z-20 shadow-lg"
            >
              <ShieldCheck className="w-4 h-4 text-[#58CC02]" />
              <span>Sensory-First Pacing</span>
            </motion.div>

            <TiltCard3D intensity={5} glowColor="rgba(88, 204, 2, 0.16)" className="p-6 sm:p-7">
              {/* Stage Header */}
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200/70">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/12 border border-sky-300/60 text-sky-700 text-[11px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1CB0F6]" />
                    <span>Live Interactive Preview</span>
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/12 border border-amber-300/60 text-amber-800 text-xs font-bold tabular-nums">
                  <XpStarEmblem size={15} />
                  <AnimatedCounter value={heroXp} suffix=" XP" />
                </div>
              </div>

              {/* Split inside Card: 3D WebGL Nutmeg + Quick Interactive Prompt */}
              <div className="grid sm:grid-cols-12 gap-5 items-center pt-5">
                <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-sky-50/90 via-white/80 to-emerald-50/75 border border-white p-3 shadow-inner relative overflow-hidden">
                  <div
                    aria-hidden
                    className="absolute inset-x-6 bottom-6 h-8 rounded-full bg-emerald-400/15 blur-xl pointer-events-none"
                  />
                  <Suspense
                    fallback={
                      <NutmegMascot
                        size="xl"
                        mood={trialDone || allDone ? 'cheering' : 'happy'}
                        onClick={() => playMascotChirp()}
                      />
                    }
                  >
                    <Nutmeg3D
                      sizePx={164}
                      calmMode={calmMode}
                      action={hero3dTrick || (trialDone || allDone ? 'cheer' : 'idle')}
                      onClick={() => triggerTrick('flip', 960)}
                    />
                  </Suspense>
                  <div className="flex items-center gap-1.5 mt-1 relative z-10">
                    <button
                      type="button"
                      onClick={() => triggerTrick('nibble', 2600)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold glass-pill hover:bg-white text-amber-800 cursor-pointer transition-transform active:scale-95"
                    >
                      <AcornTreatIcon size={14} />
                      <span>Nibble</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerTrick('flip', 960)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold glass-pill hover:bg-white text-sky-700 cursor-pointer transition-transform active:scale-95"
                    >
                      <FlipMotionIcon size={14} />
                      <span>Flip</span>
                    </button>
                  </div>
                </div>

                {/* Mini-Trial Controls */}
                <div className="sm:col-span-7 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#1CB0F6]"
                        animate={{
                          width: allDone
                            ? '100%'
                            : trialDone
                              ? `${((trialIndex + 1) / MINI_TRIALS.length) * 100}%`
                              : `${((trialIndex + 0.4) / MINI_TRIALS.length) * 100}%`,
                        }}
                        transition={{ type: 'spring', stiffness: 240, damping: 24 }}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                      {allDone ? '2/2' : `${trialIndex + 1}/${MINI_TRIALS.length}`}
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    {allDone ? (
                      <motion.div
                        key="done"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="space-y-3 py-2"
                      >
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-800 text-xs font-bold">
                          <CheckCircle2 className="w-4 h-4 text-[#58CC02]" /> Warm-Up Complete!
                        </div>
                        <p className="text-sm font-medium text-slate-600">
                          Ready to explore camera quests, Magic Mic games, or the educator console.
                        </p>
                        <div className="flex items-center gap-2.5">
                          <GlassLink3D to="/login" variant="green" className="flex-1 py-2.5 text-xs">
                            <span>Enter Portal</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </GlassLink3D>
                          <GlassButton3D variant="frosted" onClick={handleResetTrial} className="px-3.5 py-2.5 text-xs">
                            <RotateCcw className="w-3.5 h-3.5" />
                          </GlassButton3D>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={currentTrial.id}
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        className="space-y-3"
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5CF6] block">
                          {currentTrial.tag}
                        </span>
                        <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                          {currentTrial.prompt}
                        </h3>

                        <motion.div
                          animate={wrongNudge ? { x: [-5, 5, -4, 4, 0] } : {}}
                          transition={{ duration: 0.28 }}
                          className="space-y-2"
                        >
                          {currentTrial.options.map((opt) => {
                            const isPicked = pickedOption === opt.id
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={trialDone}
                                onClick={() => handleTrialAnswer(opt.id, opt.correct)}
                                className={`w-full p-3 rounded-2xl border-2 border-b-4 text-left text-xs sm:text-sm font-bold flex items-center justify-between transition-all cursor-pointer active:translate-y-0.5 ${
                                  isPicked && opt.correct
                                    ? 'border-[#58CC02] bg-emerald-50 text-emerald-800'
                                    : isPicked && !opt.correct
                                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                                      : 'border-slate-200/90 bg-white/90 hover:border-[#1CB0F6] text-slate-800'
                                }`}
                              >
                                <span className="flex items-center gap-2.5">
                                  <TrialOptionIcon kind={opt.kind} size={24} />
                                  <span>{opt.label}</span>
                                </span>
                                {isPicked && opt.correct && <CheckCircle2 className="w-4 h-4 text-[#58CC02]" />}
                              </button>
                            )
                          })}
                        </motion.div>

                        {trialDone && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-bold text-emerald-800">{currentTrial.successMsg}</span>
                            <GlassButton3D variant="green" onClick={handleNextTrial} className="px-3.5 py-1.5 text-xs shrink-0">
                              <span>{trialIndex < MINI_TRIALS.length - 1 ? 'Next' : 'Finish'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </GlassButton3D>
                          </motion.div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </TiltCard3D>
          </motion.div>
        </div>
      </section>

      {/* ── Bento 2.0 Interactive Architecture Showcase ────────────────────── */}
      <section id="features" className="py-10 sm:py-14 px-4 sm:px-6 relative z-10">
        <div className="max-w-7xl mx-auto space-y-6">
          <ScrollReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-pill text-xs font-bold text-violet-700">
                <Activity className="w-3.5 h-3.5" />
                <span>Interactive Architecture</span>
              </span>
              <h2 className="font-[var(--font-display)] font-bold text-3xl sm:text-4xl text-slate-900">
                Engineered for Calm Progress
              </h2>
            </div>
            <p className="text-sm text-slate-600 font-medium max-w-md">
              Switch pacing modes, test multi-modal inputs, and inspect live 3D reward physics right inside the overview.
            </p>
          </ScrollReveal>

          {/* Top Bento Row: Adaptive Pacing Spline (7 cols) + 3D Rewards Orb (5 cols) */}
          <div className="grid lg:grid-cols-12 gap-5">
            <ScrollReveal delay={0.04} className="lg:col-span-7">
              <SpotlightGlassCard glowColor="rgba(28, 176, 246, 0.16)" className="p-6 h-full flex flex-col justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-sky-600">
                      Real-Time Scaffolding
                    </div>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900 mt-0.5">
                      Adaptive Pacing Curve
                    </h3>
                  </div>

                  <FloatingPageDock<PaceMode>
                    layoutId="bento-pace-dock"
                    activeId={paceMode}
                    onChange={setPaceMode}
                    items={[
                      { id: 'gentle', label: 'Gentle' },
                      { id: 'balanced', label: 'Balanced' },
                      { id: 'challenge', label: 'Challenge' },
                    ]}
                  />
                </div>

                {/* Live Animated SVG Spline Curve */}
                <div className="rounded-2xl bg-gradient-to-br from-slate-50/90 via-white/95 to-sky-50/70 border border-slate-200/75 p-4 relative overflow-hidden">
                  <svg viewBox="0 0 440 132" className="w-full h-32 overflow-visible" fill="none">
                    <defs>
                      <linearGradient id="bento-curve-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={activePace.color} stopOpacity="0.28" />
                        <stop offset="100%" stopColor={activePace.color} stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {[28, 62, 96].map((yPos) => (
                      <line key={yPos} x1="16" y1={yPos} x2="424" y2={yPos} stroke="#E2E8F0" strokeDasharray="4 4" strokeWidth="1" />
                    ))}
                    <motion.path
                      d={activePace.area}
                      fill="url(#bento-curve-fill)"
                      animate={{ d: activePace.area }}
                      transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                    />
                    <motion.path
                      d={activePace.path}
                      stroke={activePace.color}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      animate={{ d: activePace.path, stroke: activePace.color }}
                      transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                    />
                    {activePace.points.map(([cx, cy], idx) => (
                      <motion.g
                        key={idx}
                        animate={{ x: cx, y: cy }}
                        transition={{ type: 'spring', stiffness: 180, damping: 20 }}
                      >
                        <circle r="8" fill={activePace.color} fillOpacity="0.2" />
                        <circle r="4.5" fill="#FFFFFF" stroke={activePace.color} strokeWidth="2.5" />
                      </motion.g>
                    ))}
                  </svg>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 text-xs">
                    <span className="font-semibold text-slate-600">{activePace.summary}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-bold text-slate-700">
                        {activePace.cueWindow}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 font-bold text-emerald-700">
                        {activePace.scaffold}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live KPI Strip inside Bento Card */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {[
                    { num: telemetry?.total_games ?? 15, suffix: '', label: 'Curated Quests', color: 'text-[#58CC02]' },
                    { num: 5, suffix: '', label: 'Skill Tiers', color: 'text-[#1CB0F6]' },
                    { num: 6, suffix: '', label: 'Core Domains', color: 'text-[#8B5CF6]' },
                    { num: 60, suffix: ' FPS', label: 'Smooth Stream', color: 'text-[#FF9600]' },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl bg-white/80 border border-slate-200/75 px-3.5 py-2.5">
                      <AnimatedCounter
                        value={stat.num}
                        suffix={stat.suffix}
                        className={`font-[var(--font-display)] font-bold text-2xl ${stat.color} block`}
                      />
                      <span className="text-[11px] font-bold text-slate-500">{stat.label}</span>
                    </div>
                  ))}
                </div>
              </SpotlightGlassCard>
            </ScrollReveal>

            {/* Top Right: Interactive 3D Collectible Star & Sensory Comfort */}
            <ScrollReveal delay={0.1} className="lg:col-span-5">
              <TiltCard3D intensity={5} glowColor="rgba(255, 150, 0, 0.2)" className="p-6 h-full flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-600">
                      Positive Reinforcement
                    </div>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900 mt-0.5">
                      3D Milestone Rewards
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={triggerOrbCelebrate}
                    className="px-3 py-1.5 rounded-full glass-pill hover:bg-white text-xs font-bold text-amber-700 cursor-pointer transition-transform active:scale-95"
                  >
                    Spin Star
                  </button>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-amber-50/90 via-white to-sky-50/80 border border-white py-4 px-3 shadow-inner relative overflow-hidden">
                  <div
                    aria-hidden
                    className="w-36 h-36 rounded-full bg-amber-300/20 blur-2xl absolute pointer-events-none"
                  />
                  <Suspense fallback={<XpStarEmblem size={64} />}>
                    <Kid3DOrb
                      variant="star"
                      sizePx={124}
                      spinBurst={bentoOrbBurst}
                      onClick={triggerOrbCelebrate}
                    />
                  </Suspense>
                  <p className="text-xs font-semibold text-slate-500 mt-1 text-center">
                    Click the 3D star for gentle celebratory physics—never harsh error buzzers.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Soft Audio Chimes
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 inline-flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5" /> 1-Click Calm Mode
                  </span>
                </div>
              </TiltCard3D>
            </ScrollReveal>
          </div>

          {/* Bottom Bento Row: Multi-Modal Engine / 4-Step Loop / Unified Band Engine */}
          <div id="how" className="grid md:grid-cols-3 gap-5">
            {/* Tile 1: Multi-Modal Switcher */}
            <ScrollReveal delay={0.05}>
              <SpotlightGlassCard glowColor="rgba(139, 92, 246, 0.16)" className="p-6 h-full flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-violet-600">
                      Inclusive Input
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {activeModality.badge}
                    </span>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-slate-100/90 border border-slate-200/70 gap-1 w-full">
                    {(
                      [
                        { id: 'camera', label: 'Camera', icon: <Camera className="w-3.5 h-3.5" /> },
                        { id: 'voice', label: 'Voice', icon: <Mic className="w-3.5 h-3.5" /> },
                        { id: 'touch', label: '3D / Touch', icon: <Box className="w-3.5 h-3.5" /> },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          playTapSound()
                          setModalityMode(m.id)
                        }}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          modalityMode === m.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {m.icon}
                        <span>{m.label}</span>
                      </button>
                    ))}
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={modalityMode}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-2"
                    >
                      <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                        {activeModality.headline}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{activeModality.desc}</p>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                  {activeModality.bullets.map((b) => (
                    <div key={b} className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#58CC02] shrink-0" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </SpotlightGlassCard>
            </ScrollReveal>

            {/* Tile 2: Animated 4-Stage Session Flow */}
            <ScrollReveal delay={0.1}>
              <SpotlightGlassCard glowColor="rgba(255, 150, 0, 0.16)" className="p-6 h-full flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                    Session Rhythm
                  </span>
                  <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                    Predictable 4-Step Flow
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Every quest uses a clear schedule strip so kids always know what comes next.
                  </p>
                </div>

                {/* Animated Connected SVG Pipeline */}
                <div className="rounded-2xl bg-white/85 border border-slate-200/80 p-4 space-y-3">
                  <div className="relative flex items-center justify-between">
                    <svg
                      aria-hidden
                      viewBox="0 0 260 12"
                      className="absolute inset-x-4 top-2.5 w-[calc(100%-2rem)] h-3 pointer-events-none"
                      preserveAspectRatio="none"
                    >
                      <line x1="0" y1="6" x2="260" y2="6" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                      <line
                        x1="0"
                        y1="6"
                        x2="260"
                        y2="6"
                        stroke="#1CB0F6"
                        strokeWidth="3"
                        strokeDasharray="8 8"
                        strokeLinecap="round"
                        className={calmMode ? '' : 'animate-flow-dash'}
                      />
                    </svg>
                    {[
                      { label: 'Warm-Up', col: 'bg-sky-500 text-white' },
                      { label: 'Play', col: 'bg-violet-500 text-white' },
                      { label: 'Stars', col: 'bg-amber-500 text-white' },
                      { label: 'Sync', col: 'bg-[#58CC02] text-white' },
                    ].map((s, i) => (
                      <div key={s.label} className="relative z-10 flex flex-col items-center gap-1.5">
                        <div className={`w-8 h-8 rounded-xl ${s.col} font-mono text-xs font-bold flex items-center justify-center shadow-sm`}>
                          0{i + 1}
                        </div>
                        <span className="text-[11px] font-bold text-slate-700">{s.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-xs font-semibold text-slate-500 flex items-center gap-2 pt-1 border-t border-slate-200/70">
                  <Compass className="w-4 h-4 text-[#FF9600]" />
                  <span>Built-in Take a Break pause button at every step</span>
                </div>
              </SpotlightGlassCard>
            </ScrollReveal>

            {/* Tile 3: Unified Home & School Band Insights */}
            <ScrollReveal delay={0.15}>
              <SpotlightGlassCard glowColor="rgba(88, 204, 2, 0.16)" className="p-6 h-full flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Home + Educator Loop
                    </span>
                    <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900 mt-0.5">
                      Weighted Band Reporting
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#0284C7] to-[#30BBFA] text-white text-[11px] font-bold">
                    4-Page PDF
                  </span>
                </div>

                <div className="space-y-2.5">
                  {[
                    { label: 'In-Game Telemetry', pct: 45, col: 'bg-[#58CC02]' },
                    { label: 'Teacher Observations', pct: 30, col: 'bg-[#1CB0F6]' },
                    { label: 'Parent Daily Updates', pct: 15, col: 'bg-[#FF9600]' },
                    { label: 'Student Profile Baseline', pct: 10, col: 'bg-[#8B5CF6]' },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>{row.label}</span>
                        <span className="tabular-nums">{row.pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <motion.div
                          initial={{ width: calmMode ? `${Math.min(100, row.pct * 1.9)}%` : 0 }}
                          whileInView={{ width: `${Math.min(100, row.pct * 1.9)}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                          className={`h-full rounded-full ${row.col}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="text-xs font-semibold text-slate-600 flex items-center gap-2 pt-2 border-t border-slate-200/70">
                  <FileText className="w-4 h-4 text-[#58CC02]" />
                  <span>Educators customize section weights &amp; export reports</span>
                </div>
              </SpotlightGlassCard>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ── Interactive 5-Tier Pathway + All 15 Quests ────────────────────── */}
      <section id="games" className="py-14 px-4 sm:px-6 relative z-10">
        <div className="max-w-7xl mx-auto space-y-7">
          <ScrollReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-pill text-xs font-bold text-sky-700">
                5 Developmental Tiers
              </span>
              <h2 className="font-[var(--font-display)] font-bold text-3xl sm:text-4xl text-slate-900">
                Explore All 15 Quests
              </h2>
            </div>

            <FloatingPageDock<LevelFilterId>
              layoutId="landing-level-dock"
              activeId={levelFilter}
              onChange={setLevelFilter}
              items={[
                { id: 'all', label: 'All (15)' },
                { id: '1', label: 'L1 Focus' },
                { id: '2', label: 'L2 Emotion' },
                { id: '3', label: 'L3 Speech' },
                { id: '4', label: 'L4 Social' },
                { id: '5', label: 'L5 Life Sims' },
              ]}
            />
          </ScrollReveal>

          {/* Connected 5-Stage Developmental Spine */}
          <div className="glass-surface rounded-2xl p-4 relative overflow-hidden">
            <div className="hidden md:block absolute left-14 right-14 top-9 h-1 bg-slate-200/80 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-[#1CB0F6] via-[#8B5CF6] to-[#14B8A6] rounded-full"
                animate={{
                  width: activeTierNum === 0 ? '100%' : `${((activeTierNum - 1) / 4) * 100}%`,
                }}
                transition={{ type: 'spring', stiffness: 220, damping: 26 }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 relative z-10">
              {[1, 2, 3, 4, 5].map((lvlNum) => {
                const info = LEVEL_INFO[lvlNum]
                const st = LEVEL_STYLES[lvlNum]
                const isSelected = levelFilter === String(lvlNum)
                return (
                  <button
                    key={lvlNum}
                    type="button"
                    onClick={() => {
                      playTapSound()
                      setLevelFilter(isSelected ? 'all' : (String(lvlNum) as LevelFilterId))
                    }}
                    className={`p-3 rounded-xl text-left transition-all cursor-pointer border flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-white border-sky-300 shadow-md -translate-y-0.5'
                        : 'bg-white/70 hover:bg-white border-white/90'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="w-7 h-7 rounded-lg text-white text-xs font-extrabold flex items-center justify-center shadow-xs"
                        style={{ backgroundColor: st.hex }}
                      >
                        L{lvlNum}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        3 Quests
                      </span>
                    </div>
                    <div className="font-[var(--font-display)] font-bold text-sm text-slate-900 truncate">
                      {info?.name}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 line-clamp-1">
                      {info?.description}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Quest Cards with Bespoke Studio Vector Icons & Linear Edge Accent */}
          <motion.div layout className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <AnimatePresence mode="popLayout">
              {filteredGames.map((game) => {
                const lvl = LEVEL_INFO[game.level]
                const st = LEVEL_STYLES[game.level] || LEVEL_STYLES[1]

                return (
                  <motion.div
                    key={game.id}
                    layout
                    initial={calmMode ? false : { opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={calmMode ? undefined : { opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <TiltCard3D
                      intensity={5}
                      glowColor={st.glow}
                      onClick={() => {
                        playTapSound()
                        setInspectedGame(game)
                      }}
                      className="p-6 cursor-pointer flex flex-col justify-between gap-4 relative h-full"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.pill}`}>
                            Level {game.level} • {lvl?.name}
                          </span>
                          <div className="flex items-center gap-1.5 text-slate-400">
                            {game.needs.camera && (
                              <span title="Camera Vision" className="w-6 h-6 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center">
                                <Camera className="w-3.5 h-3.5 text-sky-500" />
                              </span>
                            )}
                            {game.needs.microphone && (
                              <span title="Voice & Mic" className="w-6 h-6 rounded-lg bg-violet-50 border border-violet-100 flex items-center justify-center">
                                <Mic className="w-3.5 h-3.5 text-violet-500" />
                              </span>
                            )}
                            {game.needs.webgl && (
                              <span title="Interactive 3D World" className="w-6 h-6 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center">
                                <Box className="w-3.5 h-3.5 text-teal-500" />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <QuestGlyph gameId={game.id} size="lg" />
                          <div className="min-w-0">
                            <h3 className="font-[var(--font-display)] font-bold text-xl text-slate-900 leading-tight">
                              {game.name}
                            </h3>
                            <span className="text-[11px] font-bold text-slate-400">
                              {st.short}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-600 font-medium line-clamp-2 leading-relaxed">
                          {game.description}
                        </p>
                      </div>

                      <div
                        className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound()
                            setInspectedGame(game)
                          }}
                          className="px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-xs font-bold text-slate-600 cursor-pointer transition-colors"
                        >
                          Quick View
                        </button>
                        <Link
                          to={isLoggedIn ? `/kid/games/${game.id}` : '/login?role=kid'}
                          onClick={() => playGameLaunchSound(game.level)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#1CB0F6] hover:text-[#168AC4] no-underline group/link"
                        >
                          <span>Play Quest</span>
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/link:translate-x-0.5" />
                        </Link>
                      </div>

                      {/* Linear-inspired bottom edge gradient accent reveal on hover */}
                      <div
                        aria-hidden
                        className={`absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r ${st.barGradient} origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300`}
                      />
                    </TiltCard3D>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* ── Interactive Workspace Switcher & Role Portals ────────────────── */}
      <section id="portals" className="py-16 px-4 sm:px-6 relative z-10">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-pill text-xs font-bold text-emerald-700">
                Unified Ecosystem
              </span>
              <h2 className="font-[var(--font-display)] font-bold text-3xl sm:text-4xl text-slate-900">
                Choose Your Portal
              </h2>
              <p className="text-sm text-slate-600 font-medium">
                Preview each tailored experience below or sign directly into your dedicated workspace.
              </p>
            </div>

            <FloatingPageDock<PortalTab>
              layoutId="landing-portal-dock"
              activeId={portalPreview}
              onChange={setPortalPreview}
              items={[
                { id: 'kid', label: 'Student' },
                { id: 'parent', label: 'Parent' },
                { id: 'teacher', label: 'Educator' },
              ]}
            />
          </div>

          {/* Interactive Live Workspace Mockup Preview */}
          <SpotlightGlassCard glowColor="rgba(88, 204, 2, 0.14)" className="p-6 sm:p-8">
            <AnimatePresence mode="wait">
              {portalPreview === 'kid' && (
                <motion.div
                  key="pv-kid"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="grid md:grid-cols-12 gap-6 items-center"
                >
                  <div className="md:col-span-5 space-y-3">
                    <span className="px-3 py-1 rounded-full bg-sky-500/12 border border-sky-300/60 text-sky-700 text-xs font-bold inline-block">
                      Explorer View
                    </span>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                      Guided Quest Path &amp; 3D Companion
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      A predictable stepping-stone adventure path with instant Sensory Calm toggle, breather breaks, and collectible 3D yard pets.
                    </p>
                    <GlassLink3D to="/login?role=kid" variant="blue" className="px-5 py-2.5 text-xs">
                      <span>Launch Student Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </GlassLink3D>
                  </div>
                  <div className="md:col-span-7 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 border border-white p-5 shadow-inner space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <QuestGlyph gameId="emotion-mirror" size="md" />
                        <div>
                          <div className="text-xs font-bold text-slate-900">Up Next: Emotion Mirror</div>
                          <div className="text-[11px] font-semibold text-slate-500">Level 2 • Expression Mimicry</div>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#58CC02] text-white text-xs font-bold">+25 XP</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5 pt-2">
                      {['bubble-hunt', 'talk-and-build', 'school-day-simulator'].map((gid) => (
                        <div key={gid} className="p-2.5 rounded-xl bg-white border border-slate-200/80 flex items-center gap-2">
                          <QuestGlyph gameId={gid} size="sm" />
                          <span className="text-[11px] font-bold text-slate-700 truncate capitalize">
                            {gid.replace(/-/g, ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {portalPreview === 'parent' && (
                <motion.div
                  key="pv-parent"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="grid md:grid-cols-12 gap-6 items-center"
                >
                  <div className="md:col-span-5 space-y-3">
                    <span className="px-3 py-1 rounded-full bg-amber-500/12 border border-amber-300/60 text-amber-800 text-xs font-bold inline-block">
                      Family View
                    </span>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                      6-Domain Digest &amp; Daily Carryover
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Translate classroom sessions into calm 5-minute home activities, upload observations, and message educators directly.
                    </p>
                    <GlassLink3D to="/login?role=parent" variant="amber" className="px-5 py-2.5 text-xs">
                      <span>Launch Parent Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </GlassLink3D>
                  </div>
                  <div className="md:col-span-7 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-sky-50 border border-white p-5 shadow-inner space-y-3">
                    {[
                      { label: 'Joint Attention & Gaze', val: 84, col: 'bg-[#1CB0F6]' },
                      { label: 'Emotion Identification', val: 78, col: 'bg-[#8B5CF6]' },
                      { label: 'Expressive Storytelling', val: 72, col: 'bg-[#FF9600]' },
                    ].map((d) => (
                      <div key={d.label} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold text-slate-700">
                          <span>{d.label}</span>
                          <span>{d.val}%</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div className={`h-full rounded-full ${d.col}`} style={{ width: `${d.val}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {portalPreview === 'teacher' && (
                <motion.div
                  key="pv-teacher"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22 }}
                  className="grid md:grid-cols-12 gap-6 items-center"
                >
                  <div className="md:col-span-5 space-y-3">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/12 border border-emerald-300/60 text-emerald-800 text-xs font-bold inline-block">
                      Clinical Console
                    </span>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                      Quest Sequencing &amp; Band Evaluation
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Reorder therapy pathways with zero drag-friction, calibrate Band weighting across evidence sources, and export 4-page PDF reports.
                    </p>
                    <GlassLink3D to="/login?role=teacher" variant="green" className="px-5 py-2.5 text-xs">
                      <span>Launch Educator Console</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </GlassLink3D>
                  </div>
                  <div className="md:col-span-7 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-teal-50 border border-white p-5 shadow-inner grid sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                        <Award className="w-4 h-4" /> Overall Band Formula
                      </div>
                      <div className="text-2xl font-[var(--font-display)] font-bold text-slate-900">6.8 / 10</div>
                      <div className="text-[11px] font-medium text-slate-500">Live weighted synthesis across all inputs</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-sky-700">
                        <FileText className="w-4 h-4" /> Report Studio Ready
                      </div>
                      <div className="text-sm font-bold text-slate-900">4-Page Printable Brief</div>
                      <div className="text-[11px] font-medium text-slate-500">Radar profile, IEP goals &amp; Band breakdown</div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightGlassCard>

          {/* 3 Direct Role Cards */}
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                role: 'kid',
                title: 'Student Explorer',
                sub: 'Guided quest path & stickers',
                icon: <Gamepad2 className="w-7 h-7 text-[#1CB0F6]" />,
                tile: 'bg-sky-500/12 border-sky-300/60',
                variant: 'blue' as const,
                points: ['Winding stepping-stone map', 'Calm Mode & break button', 'Collectible 3D yard pets'],
                cta: 'Open Student Portal',
                glow: 'rgba(28, 176, 246, 0.16)',
              },
              {
                role: 'parent',
                title: 'Parent & Caregiver',
                sub: 'Daily home carryover & chat',
                icon: <HeartHandshake className="w-7 h-7 text-[#FF9600]" />,
                tile: 'bg-amber-500/12 border-amber-300/60',
                variant: 'amber' as const,
                points: ['6-domain progress tracker', 'Short daily home activities', 'Direct educator messaging'],
                cta: 'Open Parent Portal',
                glow: 'rgba(255, 150, 0, 0.16)',
              },
              {
                role: 'teacher',
                title: 'Teacher & Therapist',
                sub: 'Curriculum & 360° insights',
                icon: <GraduationCap className="w-7 h-7 text-[#58CC02]" />,
                tile: 'bg-emerald-500/12 border-emerald-300/60',
                variant: 'green' as const,
                points: ['Click-clean quest sequencing', 'Customizable Band weighting', '1-click printable IEP reports'],
                cta: 'Open Educator Console',
                glow: 'rgba(88, 204, 2, 0.16)',
              },
            ].map((p) => (
              <TiltCard3D key={p.role} glowColor={p.glow} className="p-7 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className={`w-14 h-14 rounded-2xl border ${p.tile} flex items-center justify-center`}>
                    {p.icon}
                  </div>
                  <div>
                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                      {p.title}
                    </h3>
                    <p className="text-xs font-bold text-slate-500 mt-0.5">{p.sub}</p>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm font-medium text-slate-600 pl-0 list-none">
                    {p.points.map((pt) => (
                      <li key={pt} className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#58CC02] shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <GlassLink3D to={`/login?role=${p.role}`} variant={p.variant} className="w-full py-3.5 text-sm">
                  <span>{p.cta}</span>
                  <ArrowRight className="w-4 h-4" />
                </GlassLink3D>
              </TiltCard3D>
            ))}
          </div>
        </div>
      </section>

      {/* ── Elevated Bottom CTA Band ──────────────────────────────────────── */}
      <section className="py-10 px-4 sm:px-6 relative z-10">
        <ScrollReveal className="max-w-5xl mx-auto">
          <SpotlightGlassCard glowColor="rgba(28, 176, 246, 0.18)" className="p-8 sm:p-10 text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-300/60 text-emerald-800 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-[#58CC02]" />
              <span>Ready to begin in seconds</span>
            </div>
            <h2 className="font-[var(--font-display)] font-bold text-3xl sm:text-4xl text-slate-900 max-w-2xl mx-auto">
              Turn daily practice into calm, measurable milestones.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 font-medium max-w-xl mx-auto">
              Jump directly into Student Explorer mode or open the Educator Console to configure personalized quest weights and reports.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <GlassLink3D to="/login" variant="green" className="w-full sm:w-auto px-8 py-4 text-base">
                <Play className="w-5 h-5 fill-current" />
                <span>Start Free Quest</span>
              </GlassLink3D>
              <GlassButton3D
                variant="frosted"
                onClick={() => {
                  playMascotChirp()
                  setIntroOpen(true)
                }}
                className="w-full sm:w-auto px-7 py-4 text-base"
              >
                <Sparkles className="w-5 h-5 text-[#1CB0F6]" />
                <span>Take 30s Interactive Tour</span>
              </GlassButton3D>
            </div>
          </SpotlightGlassCard>
        </ScrollReveal>
      </section>

      {/* ── Clean Studio Footer ───────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-slate-200/80 glass-surface py-10 px-4 sm:px-6 mt-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="flex items-center gap-3">
            <SkillSparkMark size={38} animated={false} />
            <div>
              <div className="font-[var(--font-display)] font-bold text-base text-slate-900">
                SkillSpark
              </div>
              <div className="text-xs text-slate-500 font-medium">
                Sensory-Safe Adaptive Learning Platform
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 font-medium max-w-md">
            Supplemental developmental &amp; educational support tool for children with ASD. Not a medical or clinical diagnostic substitute.
          </p>
        </div>
      </footer>
    </div>
  )
}
