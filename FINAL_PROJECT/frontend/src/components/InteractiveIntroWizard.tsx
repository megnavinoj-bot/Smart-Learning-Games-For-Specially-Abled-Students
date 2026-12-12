import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, CheckCircle2, Sparkles, X, Camera, Mic, Brain, Gamepad2, HeartHandshake, GraduationCap } from 'lucide-react'
import NutmegMascot, { MascotMood } from './NutmegMascot'
import { TrialOptionIcon, type TrialIconKind } from './QuestGlyph'
import ConfettiBurst from './ConfettiBurst'
import { GlassButton3D } from './PremiumMotion'
import { useSensoryStore } from '../store/sensoryStore'
import { playTapSound, playSuccessChime, playFanfare, playGentleNudge, playMascotChirp } from '../utils/soundFx'

interface InteractiveIntroWizardProps {
  open: boolean
  onClose: () => void
}

const ROLE_OPTIONS = [
  {
    id: 'kid',
    icon: Gamepad2,
    title: 'Student Explorer',
    sub: 'Camera & voice quests with calm stepping-stone rewards',
    color: 'border-[#1CB0F6] bg-sky-50/75',
    iconColor: 'text-[#1CB0F6]',
  },
  {
    id: 'parent',
    icon: HeartHandshake,
    title: 'Parent & Caregiver',
    sub: 'Track 6-domain skills & short daily home routines',
    color: 'border-[#FF9600] bg-amber-50/75',
    iconColor: 'text-[#FF9600]',
  },
  {
    id: 'teacher',
    icon: GraduationCap,
    title: 'Educator & Therapist',
    sub: 'Sequence 15 quests & export 1-click clinical reports',
    color: 'border-[#58CC02] bg-emerald-50/75',
    iconColor: 'text-[#58CC02]',
  },
] as const

export default function InteractiveIntroWizard({ open, onClose }: InteractiveIntroWizardProps) {
  const navigate = useNavigate()
  const { markIntroSeen, addHeroXp } = useSensoryStore()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [selectedRole, setSelectedRole] = useState<'kid' | 'parent' | 'teacher'>('kid')
  const [quizAnswer, setQuizAnswer] = useState<string | null>(null)
  const [quizCorrect, setQuizCorrect] = useState(false)
  const [wrongShake, setWrongShake] = useState(false)
  const [showConfetti, setShowConfetti] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTapSound()
        markIntroSeen()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, markIntroSeen, onClose])

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    setDirection(next >= step ? 1 : -1)
    setStep(next)
  }

  const slideVariants = {
    enter: (dir: number) => ({ opacity: 0, x: dir > 0 ? 40 : -40 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => ({ opacity: 0, x: dir > 0 ? -40 : 40 }),
  }

  if (!open) return null

  const progressPct = step * 25
  const mascotMood: MascotMood =
    step === 4 || quizCorrect ? 'cheering' : step === 3 ? 'excited' : 'happy'

  const handleClose = () => {
    playTapSound()
    markIntroSeen()
    onClose()
  }

  const handlePickRole = (role: 'kid' | 'parent' | 'teacher') => {
    playTapSound()
    setSelectedRole(role)
    goToStep(3)
  }

  const handleQuizPick = (id: string, isRight: boolean) => {
    setQuizAnswer(id)
    if (isRight) {
      playSuccessChime()
      setQuizCorrect(true)
      setWrongShake(false)
      setShowConfetti(true)
      addHeroXp(20)
      window.setTimeout(() => {
        setShowConfetti(false)
        playFanfare()
        goToStep(4)
      }, 900)
    } else {
      playGentleNudge()
      setWrongShake(true)
      window.setTimeout(() => setWrongShake(false), 450)
    }
  }

  const handleEnterPortal = () => {
    playFanfare()
    markIntroSeen()
    onClose()
    navigate(`/login?role=${selectedRole}`)
  }

  return (
    <div className="fixed inset-0 z-[90] bg-sky-900/25 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <ConfettiBurst active={showConfetti} count={30} />

      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        className="w-full max-w-xl glass-surface-elevated rounded-3xl overflow-hidden my-auto"
      >
        {/* Top Progress Header */}
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center gap-4 bg-white/80">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close intro"
            className="w-9 h-9 rounded-full glass-pill hover:bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-[#58CC02]"
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 220, damping: 24 }}
            />
          </div>

          <span className="text-xs font-mono font-bold text-slate-400 tabular-nums">
            {step}/4
          </span>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8 min-h-[380px] flex flex-col justify-between bg-white/70">
          <AnimatePresence mode="wait" custom={direction}>
            {step === 1 && (
              <motion.div
                key="intro-step-1"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="flex flex-col items-center text-center space-y-5 my-auto"
              >
                <NutmegMascot mood="happy" size="xl" onClick={() => playMascotChirp()} />
                <div className="space-y-2 max-w-md">
                  <h2 className="font-[var(--font-display)] font-bold text-3xl text-slate-900">
                    Welcome to <span className="text-[#58CC02]">SkillSpark</span>
                  </h2>
                  <p className="text-slate-600 text-sm font-medium leading-relaxed">
                    Calm, interactive quests combining webcam perception, voice support, and gentle adaptive pacing.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 w-full">
                  {[
                    { icon: <Camera className="w-5 h-5 text-[#1CB0F6]" />, label: 'Camera Play' },
                    { icon: <Mic className="w-5 h-5 text-[#8B5CF6]" />, label: 'Voice Support' },
                    { icon: <Brain className="w-5 h-5 text-[#FF9600]" />, label: 'Adaptive Pace' },
                  ].map((item) => (
                    <div key={item.label} className="p-3 rounded-2xl glass-pill flex flex-col items-center gap-1.5">
                      {item.icon}
                      <span className="text-xs font-bold text-slate-700">{item.label}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="intro-step-2"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="space-y-4 my-auto"
              >
                <div className="flex items-center gap-3.5">
                  <NutmegMascot mood="happy" size="md" />
                  <h3 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                    Who is signing in first?
                  </h3>
                </div>

                <div className="grid gap-2.5">
                  {ROLE_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const active = selectedRole === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handlePickRole(opt.id)}
                        className={`p-4 rounded-2xl border-2 border-b-4 text-left flex items-center gap-3.5 transition-all cursor-pointer active:translate-y-0.5 ${
                          active ? opt.color : 'border-slate-200 bg-white/85 hover:bg-white'
                        }`}
                      >
                        <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          <Icon className={`w-5 h-5 ${opt.iconColor}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-[var(--font-display)] font-bold text-base text-slate-900">
                            {opt.title}
                          </div>
                          <div className="text-xs text-slate-500 font-medium">{opt.sub}</div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="intro-step-3"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="space-y-4 my-auto"
              >
                <div className="flex items-center gap-3.5">
                  <NutmegMascot mood={mascotMood} size="md" />
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#1CB0F6]">
                      Sample Quest • +20 XP
                    </span>
                    <h3 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                      How is Nutmeg feeling?
                    </h3>
                  </div>
                </div>

                <motion.div
                  animate={wrongShake ? { x: [-6, 6, -5, 5, 0] } : {}}
                  transition={{ duration: 0.3 }}
                  className="grid grid-cols-2 gap-3"
                >
                  {[
                    { id: 'happy', kind: 'happy' as TrialIconKind, label: 'Happy & Proud', right: true },
                    { id: 'sleepy', kind: 'sleepy' as TrialIconKind, label: 'Super Sleepy', right: false },
                    { id: 'angry', kind: 'angry' as TrialIconKind, label: 'Grumpy', right: false },
                    { id: 'shy', kind: 'shy' as TrialIconKind, label: 'Hiding', right: false },
                  ].map((choice) => {
                    const picked = quizAnswer === choice.id
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => handleQuizPick(choice.id, choice.right)}
                        className={`p-3.5 rounded-2xl border-2 border-b-4 font-bold text-sm text-left transition-all cursor-pointer active:translate-y-0.5 flex items-center gap-2.5 ${
                          picked && choice.right
                            ? 'border-[#58CC02] bg-emerald-50 text-emerald-800'
                            : picked && !choice.right
                            ? 'border-rose-300 bg-rose-50 text-rose-700'
                            : 'border-slate-200 bg-white/90 hover:border-[#1CB0F6] text-slate-800'
                        }`}
                      >
                        <TrialOptionIcon kind={choice.kind} size={22} />
                        <span>{choice.label}</span>
                      </button>
                    )
                  })}
                </motion.div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="intro-step-4"
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="flex flex-col items-center text-center space-y-4 my-auto"
              >
                <NutmegMascot mood="cheering" size="xl" />
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-500/15 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 text-[#58CC02]" /> Ready to Explore • +20 XP
                </div>
                <h3 className="font-[var(--font-display)] font-bold text-3xl text-slate-900">
                  All Set!
                </h3>
                <p className="text-sm text-slate-600 font-medium max-w-sm">
                  Your sensory-safe quests across focus, emotions, speech, and real-world life skills are unlocked.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Footer Controls */}
          <div className="pt-5 mt-5 border-t border-slate-200/70 flex items-center justify-between gap-3">
            {step > 1 && step < 4 ? (
              <GlassButton3D
                variant="frosted"
                onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
                className="px-4 py-2.5 text-xs"
              >
                ← Back
              </GlassButton3D>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer px-2 py-2"
              >
                Browse Page
              </button>
            )}

            {step === 1 && (
              <GlassButton3D variant="green" onClick={() => goToStep(2)} className="px-6 py-3 text-sm">
                <span>Let&apos;s Begin</span>
                <ArrowRight className="w-4 h-4" />
              </GlassButton3D>
            )}
            {step === 2 && (
              <GlassButton3D variant="green" onClick={() => goToStep(3)} className="px-6 py-3 text-sm">
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </GlassButton3D>
            )}
            {step === 3 && (
              <GlassButton3D variant="blue" onClick={() => goToStep(4)} className="px-5 py-2.5 text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{quizCorrect ? 'Next →' : 'Skip →'}</span>
              </GlassButton3D>
            )}
            {step === 4 && (
              <GlassButton3D variant="green" onClick={handleEnterPortal} className="px-7 py-3 text-sm">
                <span>
                  Open {selectedRole === 'kid' ? 'Student' : selectedRole === 'parent' ? 'Parent' : 'Educator'} Portal →
                </span>
              </GlassButton3D>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
