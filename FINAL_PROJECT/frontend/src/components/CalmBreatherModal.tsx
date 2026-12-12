import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Pause, Play, RotateCcw, Sparkles, Wind, X } from 'lucide-react'
import { useSensoryStore } from '../store/sensoryStore'
import { playBreathingCue, playSuccessChime, playTapSound } from '../utils/soundFx'
import { GlassButton3D } from './PremiumMotion'

type BreathPhase = 'inhale' | 'hold' | 'exhale'

interface PhaseConfig {
  id: BreathPhase
  label: string
  hint: string
  seconds: number
  scale: number
  tint: string
  ringHex: string
}

const PHASES: PhaseConfig[] = [
  {
    id: 'inhale',
    label: 'Breathe In',
    hint: 'Slowly fill your belly like a soft balloon',
    seconds: 4,
    scale: 1.14,
    tint: 'from-sky-400/35 via-cyan-300/25 to-emerald-300/30',
    ringHex: '#1CB0F6',
  },
  {
    id: 'hold',
    label: 'Hold Softly',
    hint: 'Rest quietly for two calm counts',
    seconds: 2,
    scale: 1.14,
    tint: 'from-teal-400/35 via-emerald-300/25 to-sky-300/30',
    ringHex: '#14B8A6',
  },
  {
    id: 'exhale',
    label: 'Breathe Out',
    hint: 'Let your shoulders drop gently',
    seconds: 4,
    scale: 0.76,
    tint: 'from-emerald-400/35 via-lime-300/25 to-sky-200/25',
    ringHex: '#58CC02',
  },
]

const TOTAL_CYCLES = 2

export default function CalmBreatherModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const [running, setRunning] = useState(true)
  const [phaseIdx, setPhaseIdx] = useState(0)
  const [remaining, setRemaining] = useState(PHASES[0].seconds)
  const [cycle, setCycle] = useState(1)
  const [completed, setCompleted] = useState(false)

  const currentPhase = PHASES[phaseIdx]

  useEffect(() => {
    if (!open) return
    setRunning(true)
    setPhaseIdx(0)
    setRemaining(PHASES[0].seconds)
    setCycle(1)
    setCompleted(false)
    playBreathingCue('inhale')
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open || !running || completed) return
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev > 1) return prev - 1
        setPhaseIdx((currIdx) => {
          const nextIdx = (currIdx + 1) % PHASES.length
          if (nextIdx === 0) {
            setCycle((c) => {
              if (c >= TOTAL_CYCLES) {
                setCompleted(true)
                setRunning(false)
                playSuccessChime()
                return TOTAL_CYCLES
              }
              playBreathingCue(PHASES[0].id)
              return c + 1
            })
          } else {
            playBreathingCue(PHASES[nextIdx].id)
          }
          setRemaining(PHASES[nextIdx].seconds)
          return nextIdx
        })
        return 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [open, running, completed])

  const handleRestart = () => {
    playTapSound()
    setCompleted(false)
    setRunning(true)
    setCycle(1)
    setPhaseIdx(0)
    setRemaining(PHASES[0].seconds)
    playBreathingCue('inhale')
  }

  const circleCircumference = 2 * Math.PI * 66
  const phaseProgress = (currentPhase.seconds - remaining + 1) / currentPhase.seconds
  const strokeOffset = circleCircumference * (1 - phaseProgress)

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 bg-sky-900/25 backdrop-blur-md flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={calmMode ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={calmMode ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface-elevated max-w-md w-full p-6 sm:p-8 text-center relative overflow-hidden"
          >
            {/* Header Row */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-xs font-bold text-teal-800">
                <Wind className="w-3.5 h-3.5 text-teal-600" />
                <span>20s Calm Breather</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  onClose()
                }}
                aria-label="Close calmer breather"
                className="p-2 rounded-xl glass-pill hover:bg-white text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {completed ? (
              <div className="py-6 space-y-5">
                <div className="w-24 h-24 mx-auto rounded-3xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shadow-lg">
                  <Sparkles className="w-11 h-11" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                    Steady &amp; Ready
                  </h3>
                  <p className="text-sm text-slate-600 font-medium max-w-xs mx-auto">
                    You completed {TOTAL_CYCLES} calm breaths. Ready whenever you feel good to continue.
                  </p>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <GlassButton3D variant="frosted" onClick={handleRestart} className="flex-1 py-3 text-xs">
                    <RotateCcw className="w-4 h-4" />
                    <span>Again</span>
                  </GlassButton3D>
                  <GlassButton3D variant="green" onClick={onClose} className="flex-1 py-3 text-xs">
                    <span>Back to Quests</span>
                  </GlassButton3D>
                </div>
              </div>
            ) : (
              <>
                {/* Expanding Layered Liquid-Glass Breathing Halo */}
                <div className="relative h-56 flex items-center justify-center my-2">
                  {/* Outer atmospheric ring */}
                  <motion.div
                    animate={{
                      scale: calmMode ? 1 : currentPhase.scale * 1.15,
                      opacity: currentPhase.id === 'hold' ? 0.55 : 0.4,
                    }}
                    transition={{
                      duration: calmMode ? 0.25 : currentPhase.seconds,
                      ease: 'easeInOut',
                    }}
                    className={`absolute w-44 h-44 rounded-full bg-gradient-to-br ${currentPhase.tint} blur-xl pointer-events-none`}
                  />

                  {/* Frosted breathing glass orb */}
                  <motion.div
                    animate={{ scale: calmMode ? 1 : currentPhase.scale }}
                    transition={{
                      duration: calmMode ? 0.25 : currentPhase.seconds,
                      ease: 'easeInOut',
                    }}
                    className={`relative w-38 h-38 rounded-full bg-gradient-to-br ${currentPhase.tint} backdrop-blur-xl border-2 border-white/90 shadow-[0_14px_34px_-10px_rgba(28,176,246,0.28),inset_0_2px_8px_rgba(255,255,255,0.95)] flex flex-col items-center justify-center`}
                  >
                    <svg width={152} height={152} className="absolute inset-0 -rotate-90 pointer-events-none">
                      <circle
                        cx={76}
                        cy={76}
                        r={66}
                        fill="none"
                        stroke="rgba(255,255,255,0.55)"
                        strokeWidth={4}
                      />
                      <motion.circle
                        cx={76}
                        cy={76}
                        r={66}
                        fill="none"
                        stroke={currentPhase.ringHex}
                        strokeWidth={5}
                        strokeLinecap="round"
                        strokeDasharray={circleCircumference}
                        animate={{ strokeDashoffset: strokeOffset }}
                        transition={{ duration: calmMode ? 0.1 : 0.85, ease: 'linear' }}
                      />
                    </svg>

                    <span className="font-[var(--font-display)] font-bold text-3xl text-slate-900 tabular-nums relative z-10">
                      {remaining}
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 relative z-10">
                      {currentPhase.label}
                    </span>
                  </motion.div>
                </div>

                {/* Phase Prompt & Cycle Pills */}
                <div className="space-y-2 mb-6">
                  <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                    {currentPhase.label}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium min-h-[2.25rem]">
                    {currentPhase.hint}
                  </p>
                  <div className="inline-flex items-center gap-2 pt-1">
                    {Array.from({ length: TOTAL_CYCLES }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          i + 1 === cycle
                            ? 'w-7 bg-[#1CB0F6]'
                            : i + 1 < cycle
                            ? 'w-3 bg-[#58CC02]'
                            : 'w-3 bg-slate-200'
                        }`}
                      />
                    ))}
                    <span className="text-[11px] font-bold text-slate-400 tabular-nums ml-1">
                      Breath {cycle} of {TOTAL_CYCLES}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <GlassButton3D
                    variant="frosted"
                    onClick={() => {
                      playTapSound()
                      setRunning((r) => !r)
                    }}
                    className="flex-1 py-3 text-xs"
                  >
                    {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                    <span>{running ? 'Pause' : 'Resume'}</span>
                  </GlassButton3D>
                  <GlassButton3D
                    variant="green"
                    onClick={onClose}
                    className="flex-1 py-3 text-xs"
                  >
                    <span>I Feel Ready</span>
                  </GlassButton3D>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
