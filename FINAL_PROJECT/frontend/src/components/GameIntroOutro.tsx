import React, { useEffect, useState, lazy, Suspense } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Star, Trophy, Sparkles } from 'lucide-react'
import { useSensoryStore } from '../store/sensoryStore'
import QuestGlyph, { XpStarEmblem } from './QuestGlyph'

const Kid3DOrb = lazy(() => import('./Kid3DOrb'))

export type IntroOutroType = 'intro' | 'outro'

interface GameIntroOutroProps {
  gameId: string
  gameTitle: string
  gameIcon: string
  type: IntroOutroType
  childName?: string
  onComplete: () => void
  onSkip?: () => void
}

// ─────────────────────────────────────────────────────────────────────────────
// Audio Synthesizers using browser Web Audio API
// ─────────────────────────────────────────────────────────────────────────────

let sharedIntroAudioCtx: AudioContext | null = null

function getIntroAudioCtx(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!sharedIntroAudioCtx) {
      sharedIntroAudioCtx = new AudioCtx()
    }
    if (sharedIntroAudioCtx.state === 'suspended') {
      sharedIntroAudioCtx.resume().catch(() => {})
    }
    return sharedIntroAudioCtx
  } catch {
    return null
  }
}

function playTone(freq: number, type: OscillatorType, duration: number, delay = 0, gainLevel = 0.2) {
  try {
    const { soundEnabled, calmMode } = useSensoryStore.getState()
    if (!soundEnabled) return
    const ctx = getIntroAudioCtx()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const effectiveGain = calmMode ? gainLevel * 0.55 : gainLevel
    osc.type = calmMode ? 'sine' : type
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay)

    gain.gain.setValueAtTime(0.001, ctx.currentTime + delay)
    gain.gain.exponentialRampToValueAtTime(effectiveGain, ctx.currentTime + delay + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(ctx.currentTime + delay)
    osc.stop(ctx.currentTime + delay + duration)
  } catch {
    // Restricted by gesture policy
  }
}

function playPopSound() {
  try {
    const { soundEnabled, calmMode } = useSensoryStore.getState()
    if (!soundEnabled) return
    const ctx = getIntroAudioCtx()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    // Pitch drop creates realistic bubble/balloon pop
    osc.frequency.setValueAtTime(calmMode ? 650 : 800, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.08)

    gain.gain.setValueAtTime(calmMode ? 0.14 : 0.24, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.09)
  } catch {
    /* ok */
  }
}

function playCelebrationFanfare(isStar = false) {
  if (isStar) {
    // Twinkling celestial arpeggio
    const notes = [659.25, 783.99, 987.77, 1318.51, 1567.98]
    notes.forEach((f, i) => playTone(f, 'sine', 0.28, i * 0.1, 0.18))
  } else {
    // Energetic brassy triumph
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => playTone(f, 'triangle', 0.22, i * 0.12, 0.25))
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Interactive Balloon Item (Click to Pop in Outro)
// ─────────────────────────────────────────────────────────────────────────────

interface BalloonData {
  id: number
  x: number // percent 5% to 92%
  speed: number // seconds to float up
  delay: number // seconds delay
  size: number // px
  color: string
  highlight: string
  popped: boolean
}

const BALLOON_PALETTE = [
  { color: '#EF4444', highlight: '#FCA5A5' }, // Crimson
  { color: '#3B82F6', highlight: '#93C5FD' }, // Sky
  { color: '#10B981', highlight: '#6EE7B7' }, // Emerald
  { color: '#F59E0B', highlight: '#FDE68A' }, // Amber
  { color: '#8B5CF6', highlight: '#C4B5FD' }, // Purple
  { color: '#EC4899', highlight: '#FBCFE8' }, // Pink
  { color: '#06B6D4', highlight: '#67E8F9' }, // Cyan
]

export default function GameIntroOutro({
  gameId,
  gameTitle,
  gameIcon,
  type,
  childName = 'Champion',
  onComplete,
  onSkip,
}: GameIntroOutroProps) {
  const [countdown, setCountdown] = useState(3)
  const [balloons, setBalloons] = useState<BalloonData[]>([])
  const [popCount, setPopCount] = useState(0)
  const [progress, setProgress] = useState(0)

  const isBubbleHunt = gameId.includes('bubble') || gameId.includes('hunt')
  const isFollowStar = gameId.includes('follow') || gameId.includes('star')
  const isPatternTrail = gameId.includes('pattern') || gameId.includes('trail')
  const isEmotionMirror = gameId.includes('emotion') || gameId.includes('mirror')
  const isBodySaysIt = gameId.includes('body')
  const isObjectQuestL3 = (gameId.includes('object') || gameId.includes('quest')) && (gameId.includes('3') || gameId.includes('see') || gameId.includes('say'))
  const isObjectQuest = (gameId.includes('object') || gameId.includes('quest')) && !isObjectQuestL3
  const isTalkAndBuild = gameId.includes('talk') || gameId.includes('build')
  const isDescribeScene = gameId.includes('describe') || gameId.includes('scene')
  const isLookPointShare = gameId.includes('look') || gameId.includes('point') || gameId.includes('share')
  const isMyTurnYourTurn = gameId.includes('turn')
  const isCopyMyMove = gameId.includes('copy') || gameId.includes('move')
  const isSchoolDay = gameId.includes('school')
  const isCommunityTravel = gameId.includes('travel') || gameId.includes('community')
  const isShoppingAdventure = gameId.includes('shop') || gameId.includes('adventure')

  // Generate balloons for Balloon Pop intro/outro
  useEffect(() => {
    if (isBubbleHunt) {
      const count = type === 'intro' ? 14 : 26
      const generated: BalloonData[] = Array.from({ length: count }, (_, i) => {
        const pal = BALLOON_PALETTE[i % BALLOON_PALETTE.length]
        return {
          id: i,
          x: Math.floor(6 + Math.random() * 88),
          speed: 3.5 + Math.random() * 3.0,
          delay: Math.random() * 1.6,
          size: 55 + Math.floor(Math.random() * 45),
          color: pal.color,
          highlight: pal.highlight,
          popped: false,
        }
      })
      setBalloons(generated)
    }
  }, [isBubbleHunt, type])

  // Play audio when mounting
  useEffect(() => {
    if (type === 'intro') {
      playTone(440, 'triangle', 0.15, 0.05)
      playTone(554.37, 'triangle', 0.15, 0.2)
      playTone(659.25, 'triangle', 0.35, 0.35)
    } else {
      playCelebrationFanfare(isFollowStar)
    }
  }, [type, isFollowStar])

  // Countdown timer for Intro (3 -> 2 -> 1 -> GO)
  useEffect(() => {
    if (type !== 'intro') return

    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          setTimeout(onComplete, 550)
          return 0
        }
        playTone(300 + prev * 120, 'sine', 0.12)
        return prev - 1
      })
    }, 900)

    return () => clearInterval(interval)
  }, [type, onComplete])

  // Outro auto-advance timer (e.g. 3.4 seconds)
  useEffect(() => {
    if (type !== 'outro') return

    const timer = setTimeout(() => {
      onComplete()
    }, 3400)

    // Progress bar fill
    const start = Date.now()
    const pInterval = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, (elapsed / 3400) * 100)
      setProgress(pct)
      if (pct >= 100) clearInterval(pInterval)
    }, 40)

    return () => {
      clearTimeout(timer)
      clearInterval(pInterval)
    }
  }, [type, onComplete])

  // User click on a balloon to pop it!
  const handlePopBalloon = (id: number, e: React.MouseEvent) => {
    e.stopPropagation()
    playPopSound()
    setBalloons((prev) =>
      prev.map((b) => (b.id === id ? { ...b, popped: true } : b))
    )
    setPopCount((c) => c + 1)
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 1. INTRO RENDERING
  // ───────────────────────────────────────────────────────────────────────────
  if (type === 'intro') {
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-[#F7FAFF]/94 via-white/92 to-[#EAF5FF]/94 backdrop-blur-md select-none animate-fadeIn overflow-hidden">
        
        {/* Floating Balloons Background (for Balloon Pop) */}
        {isBubbleHunt && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {balloons.map((b) => (
              <div
                key={b.id}
                className="absolute -bottom-24"
                style={{
                  left: `${b.x}%`,
                  animation: `floatUpward ${b.speed}s ease-in infinite`,
                  animationDelay: `${b.delay}s`,
                }}
              >
                <div
                  className="rounded-full shadow-lg relative flex items-center justify-center transition-transform hover:scale-110"
                  style={{
                    width: `${b.size}px`,
                    height: `${b.size * 1.25}px`,
                    backgroundColor: b.color,
                    boxShadow: `0 10px 25px ${b.color}66`,
                  }}
                >
                  {/* Gloss shine */}
                  <div
                    className="absolute top-2 left-3 rounded-full opacity-70"
                    style={{
                      width: `${b.size * 0.28}px`,
                      height: `${b.size * 0.45}px`,
                      backgroundColor: b.highlight,
                      transform: 'rotate(-25deg)',
                    }}
                  />
                  {/* String */}
                  <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-0.5 h-8 bg-slate-400/50" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Floating Vector Stars Background (for Follow the Star) */}
        {isFollowStar && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {[...Array(18)].map((_, i) => (
              <div
                key={i}
                className="absolute animate-pulse"
                style={{
                  top: `${8 + (i * 17) % 82}%`,
                  left: `${6 + (i * 23) % 88}%`,
                  animationDuration: `${1.5 + (i % 3) * 0.7}s`,
                  animationDelay: `${(i % 4) * 0.35}s`,
                }}
              >
                <XpStarEmblem size={16 + (i % 3) * 7} />
              </div>
            ))}
          </div>
        )}

        {/* Ambient Vector Orbs & Quest Medallions */}
        {(isEmotionMirror || isLookPointShare || isMyTurnYourTurn || isCopyMyMove || isTalkAndBuild || isDescribeScene || isObjectQuestL3 || isSchoolDay || isCommunityTravel || isShoppingAdventure) && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="absolute animate-float opacity-55"
                style={{
                  top: `${12 + (i * 11) % 76}%`,
                  left: `${8 + (i * 13) % 84}%`,
                  animationDuration: `${2.4 + (i % 3) * 0.8}s`,
                  animationDelay: `${i * 0.25}s`,
                }}
              >
                <QuestGlyph gameId={gameId} size={i % 2 === 0 ? 'sm' : 'md'} />
              </div>
            ))}
          </div>
        )}

        {/* Neon Light Ribbons (for Pattern Trail) */}
        {isPatternTrail && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <svg className="w-full h-full opacity-40">
              <path
                d="M 50 300 Q 300 50, 600 300 T 1200 300"
                fill="none"
                stroke="url(#neonGrad)"
                strokeWidth="16"
                strokeDasharray="20 10"
                className="animate-pulse"
              />
              <defs>
                <linearGradient id="neonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        )}

        {/* Center Intro Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative glass-surface-elevated p-6 sm:p-8 max-w-lg w-full text-center z-10"
        >
          {/* Badge Icon with 3D Star Corner */}
          <div className="relative w-24 h-24 mx-auto mb-4 flex items-center justify-center animate-float">
            <QuestGlyph gameId={gameId} size="xl" />
            <div className="absolute -top-5 -right-5 pointer-events-none drop-shadow-sm">
              <Suspense fallback={null}>
                <Kid3DOrb variant="star" sizePx={52} interactive={false} />
              </Suspense>
            </div>
          </div>

          {/* Level Pill */}
          <span
            className="inline-block px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-white shadow-xs mb-2.5"
            style={{
              backgroundColor:
                isSchoolDay || isCommunityTravel || isShoppingAdventure
                  ? '#0D9488'
                  : isLookPointShare || isMyTurnYourTurn || isCopyMyMove
                  ? '#6366F1'
                  : isTalkAndBuild || isDescribeScene || isObjectQuestL3
                  ? '#F59E0B'
                  : isEmotionMirror || isBodySaysIt || isObjectQuest
                  ? '#8B5CF6'
                  : '#0284C7',
            }}
          >
            {isSchoolDay || isCommunityTravel || isShoppingAdventure
              ? 'Level 5 • 3D Real-World Simulator'
              : isLookPointShare || isMyTurnYourTurn || isCopyMyMove
              ? 'Level 4 • Joint Attention & Social'
              : isTalkAndBuild || isDescribeScene || isObjectQuestL3
              ? 'Level 3 • Communication'
              : isEmotionMirror || isBodySaysIt || isObjectQuest
              ? 'Level 2 • Emotion & Visual'
              : 'Level 1 • Ready to Play!'}
          </span>

          <h2 className="text-3xl font-bold font-[var(--font-display)] text-slate-900 tracking-tight mb-2">
            {gameTitle}
          </h2>

          <p className="text-sm font-medium text-slate-600 mb-6 max-w-sm mx-auto leading-relaxed">
            {isBubbleHunt && 'Use your fingers to pinch or tap to pop the colorful balloons!'}
            {isFollowStar && 'Move your head and nose into the glowing Star Face and hold steady!'}
            {isPatternTrail && 'Trace along the glowing runway with your index finger!'}
            {isEmotionMirror && 'Watch the cartoon face and copy its emotion with your face!'}
            {isBodySaysIt && 'Watch how the character moves their body and identify their emotion using 1-4 fingers or by tapping!'}
            {isObjectQuest && 'Hold everyday objects up to your camera, let the AI scan them, and tap your answer!'}
            {isObjectQuestL3 && 'Watch the object in the video, speak its name into your microphone, or tap a candy card!'}
            {isTalkAndBuild && 'Watch the scene, listen to Nutmeg the Squirrel, and speak your answer aloud or tap a candy button!'}
            {isDescribeScene && 'Watch the video scene and describe what you see in your own words, or tap clue cards!'}
            {isLookPointShare && 'Look at the target animal, point directly at it with your index finger, or tap it on screen!'}
            {isMyTurnYourTurn && 'Wait calmly on the red signal, then raise your hand or press Space on the green turn signal!'}
            {isCopyMyMove && 'Mirror the social pose or hand gesture on screen and hold steady to score!'}
            {isSchoolDay && 'Walk around the 3D school campus, greet teachers and classmates politely, and finish your day!'}
            {isCommunityTravel && 'Check the bus route board, wait in line, pay your fare to the driver, and get off at the right stop!'}
            {isShoppingAdventure && 'Explore the 3D supermarket aisles, gather your shopping list items, chat with the cashier, and pay!'}
          </p>

          {/* Animated SVG Orbital Countdown Ring */}
          <div className="relative w-26 h-26 mx-auto mb-5 flex items-center justify-center">
            <svg width={104} height={104} className="absolute inset-0 -rotate-90 pointer-events-none">
              <circle
                cx={52}
                cy={52}
                r={44}
                fill="none"
                stroke="rgba(28, 176, 246, 0.2)"
                strokeWidth={5}
              />
              <motion.circle
                cx={52}
                cy={52}
                r={44}
                fill="none"
                stroke="#1CB0F6"
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 44}
                animate={{
                  strokeDashoffset: 2 * Math.PI * 44 * (countdown / 3),
                }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </svg>
            <motion.div
              key={countdown}
              initial={{ scale: 0.78, opacity: 0.4 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="w-20 h-20 rounded-full bg-gradient-to-br from-[#36C2FF] to-[#168AC4] text-white flex items-center justify-center text-4xl font-bold font-[var(--font-display)] shadow-lg tabular-nums"
            >
              {countdown > 0 ? countdown : 'GO!'}
            </motion.div>
          </div>

          {/* Frosted Skip Pill */}
          <button
            type="button"
            onClick={onSkip || onComplete}
            className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-slate-600 hover:text-slate-900 py-2 px-4 rounded-full glass-pill hover:bg-white transition-colors cursor-pointer"
          >
            <span>Skip Intro</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      </div>
    )
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. OUTRO RENDERING (Grand Celebration with Balloons / Stars / Ribbons)
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-[#F7FAFF]/95 via-white/92 to-[#EAF5FF]/95 backdrop-blur-lg select-none animate-fadeIn overflow-hidden">
      
      {/* ── Balloon Pop Outro: Massive Floating Balloon Fiesta ── */}
      {isBubbleHunt && (
        <div className="absolute inset-0 overflow-hidden">
          {balloons.map((b) => (
            <div
              key={b.id}
              onClick={(e) => handlePopBalloon(b.id, e)}
              className="absolute cursor-pointer transition-transform hover:scale-115 active:scale-95"
              style={{
                left: `${b.x}%`,
                bottom: '-120px',
                animation: `floatUpward ${b.speed * 0.9}s ease-in infinite`,
                animationDelay: `${b.delay}s`,
                display: b.popped ? 'none' : 'block',
              }}
              title="Pop me!"
            >
              <div
                className="rounded-full relative flex items-center justify-center shadow-2xl"
                style={{
                  width: `${b.size}px`,
                  height: `${b.size * 1.25}px`,
                  backgroundColor: b.color,
                  boxShadow: `0 12px 30px ${b.color}88`,
                }}
              >
                {/* Gloss highlight */}
                <div
                  className="absolute top-2.5 left-3.5 rounded-full opacity-80"
                  style={{
                    width: `${b.size * 0.3}px`,
                    height: `${b.size * 0.48}px`,
                    backgroundColor: b.highlight,
                    transform: 'rotate(-25deg)',
                  }}
                />
                {/* String */}
                <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 w-0.5 h-10 bg-slate-400/50" />
                <Sparkles className="w-3.5 h-3.5 text-white opacity-85" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Follow the Star Outro: Cosmic Star Shower ── */}
      {isFollowStar && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-80 h-80 rounded-full border-4 border-amber-400/40 animate-ping" />
            <div
              className="w-96 h-96 rounded-full border-2 border-sky-400/30 animate-ping"
              style={{ animationDelay: '0.4s' }}
            />
          </div>
          {[...Array(16)].map((_, i) => (
            <div
              key={i}
              className="absolute animate-pulse"
              style={{
                top: `${8 + (i * 19) % 84}%`,
                left: `${7 + (i * 23) % 86}%`,
                animationDuration: `${1.1 + (i % 3) * 0.6}s`,
              }}
            >
              <XpStarEmblem size={18 + (i % 3) * 8} />
            </div>
          ))}
        </div>
      )}

      {/* Ambient Floating Celebratory Quest Medallions */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-10 left-12 animate-bounce opacity-80">
          <QuestGlyph gameId={gameId} size="md" />
        </div>
        <div className="absolute top-12 right-14 animate-bounce opacity-80" style={{ animationDelay: '0.3s' }}>
          <XpStarEmblem size={36} />
        </div>
        <div className="absolute bottom-14 right-16 animate-bounce opacity-80" style={{ animationDelay: '0.6s' }}>
          <QuestGlyph gameId={gameId} size="sm" />
        </div>
      </div>

      {/* Center Outro Celebration Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative glass-surface-elevated border-2 border-amber-300/75 p-6 sm:p-9 max-w-lg w-full text-center z-10"
      >
        {/* Celebration 3D Trophy */}
        <div className="w-28 h-28 mx-auto mb-2 flex items-center justify-center">
          <Suspense
            fallback={
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-white flex items-center justify-center">
                <Trophy className="w-10 h-10" />
              </div>
            }
          >
            <Kid3DOrb variant="trophy" sizePx={116} spinBurst ariaLabel="3D Victory Trophy" />
          </Suspense>
        </div>

        {/* Outro Title */}
        <h2 className="text-3xl sm:text-4xl font-bold font-[var(--font-display)] text-slate-900 tracking-tight mb-2">
          {isBubbleHunt && 'Balloon Pop Victory!'}
          {isFollowStar && 'Star Catcher Champion!'}
          {isPatternTrail && 'Master Path Tracer!'}
          {isEmotionMirror && 'Emotion Mirror Master!'}
          {isBodySaysIt && 'Body Language Champion!'}
          {isObjectQuest && 'Object Detective Victory!'}
          {isObjectQuestL3 && 'Object Quest Champion!'}
          {isTalkAndBuild && 'Fantastic Storyteller!'}
          {isDescribeScene && 'Master Scene Narrator!'}
          {isLookPointShare && 'Joint Attention Champion!'}
          {isMyTurnYourTurn && 'Patient Turn-Taking Master!'}
          {isCopyMyMove && 'Gesture & Pose Champion!'}
          {isSchoolDay && 'School Day Routine Hero!'}
          {isCommunityTravel && 'Community Travel Explorer!'}
          {isShoppingAdventure && 'Supermarket Shopping Pro!'}
        </h2>

        {/* Personalized Praise */}
        <p className="text-base font-bold text-[#FF9600] mb-2 font-[var(--font-display)]">
          Sensational Job, {childName}!
        </p>

        <p className="text-sm font-medium text-slate-600 mb-6 max-w-xs mx-auto leading-relaxed">
          {isBubbleHunt && (popCount > 0 ? `You tapped and popped ${popCount} celebration balloons!` : 'You popped all the bubbles with incredible reflexes!')}
          {isFollowStar && 'Super steady head control and stellar tracking precision!'}
          {isPatternTrail && 'Silky-smooth ribbon tracing with razor-sharp accuracy!'}
          {isEmotionMirror && 'Brilliant facial expression control and empathetic mimicry!'}
          {isBodySaysIt && 'Superb postural decoding and body language perception!'}
          {isObjectQuest && 'Awesome object scanning and real-world clue discovery!'}
          {isObjectQuestL3 && 'Sensational spoken vocabulary and lightning-fast everyday object naming!'}
          {isTalkAndBuild && 'You helped Nutmeg discover every clue and built wonderful sentences!'}
          {isDescribeScene && 'Brilliant expressive language, vivid scene descriptions, and great storytelling!'}
          {isLookPointShare && 'Superb gaze following, swift visual search, and razor-sharp pointing accuracy!'}
          {isMyTurnYourTurn && 'Brilliant patience on red lights and quick reactions on green lights!'}
          {isCopyMyMove && 'Incredible movement mirroring, balance, and pose alignment!'}
          {isSchoolDay && 'Fantastic independence navigating daily classroom routines and asking for help!'}
          {isCommunityTravel && 'Wonderful transit navigation, safe community decisions, and bus travel skills!'}
          {isShoppingAdventure && 'Great focus finding items from your list, greeting the cashier, and checking out!'}
        </p>

        {/* Progress Bar auto-filling to Evaluation Card */}
        <div className="w-full bg-slate-200/80 h-2.5 rounded-full overflow-hidden mb-6 p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1CB0F6] via-[#FF9600] to-[#58CC02] transition-all duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Big Glass Action Button */}
        <button
          type="button"
          onClick={onComplete}
          className="glass-btn-3d glass-btn-green w-full py-4 px-6 rounded-2xl text-lg flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <Star className="w-5 h-5 fill-current" />
          <span>See My Score &amp; Awards</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </motion.div>

      {/* Global CSS for floating upward balloons */}
      <style>{`
        @keyframes floatUpward {
          0% {
            transform: translateY(0) rotate(0deg);
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          100% {
            transform: translateY(-110vh) rotate(15deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  )
}

