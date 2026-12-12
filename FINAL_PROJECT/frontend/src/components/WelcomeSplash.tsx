import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, ArrowRight, Play, ShieldCheck, Layers } from 'lucide-react'
import { Link } from 'react-router-dom'
import NutmegMascot from './NutmegMascot'
import QuestGlyph from './QuestGlyph'
import { useSensoryStore } from '../store/sensoryStore'
import { playTapSound, playMascotChirp, playGameLaunchSound } from '../utils/soundFx'

interface WelcomeSplashProps {
  onStartTour: () => void
  onEnterHomepage: () => void
}

const SLIDE_HIGHLIGHTS = [
  {
    badge: 'Levels 1–2 • Attention & Emotion Vision',
    title: 'Play with Hands, Gaze & Expressions',
    desc: 'Camera quests respond smoothly as children pop balloons, trace letters, and mirror emotions safely.',
    gameId: 'emotion-mirror',
    accent: 'from-sky-50 to-indigo-50 border-sky-200',
  },
  {
    badge: 'Level 3 • Dual Speech Engine',
    title: 'Confidence Through Voice & Stories',
    desc: 'Nutmeg listens patiently with supportive prompts—zero harsh buzzers, always encouraging next tries.',
    gameId: 'talk-and-build',
    accent: 'from-amber-50 to-orange-50 border-amber-200',
  },
  {
    badge: 'Levels 4–5 • Social & Real-World Sims',
    title: 'Practice Everyday Life in 3D Worlds',
    desc: 'Take reciprocal turns, explore a 3D school day, ride community transit, and shop independently.',
    gameId: 'community-travel-simulator',
    accent: 'from-emerald-50 to-teal-50 border-emerald-200',
  },
]

export default function WelcomeSplash({ onStartTour, onEnterHomepage }: WelcomeSplashProps) {
  const { hasSeenIntro, markIntroSeen } = useSensoryStore()
  const [visible, setVisible] = useState(!hasSeenIntro)
  const [slideIdx, setSlideIdx] = useState(0)

  useEffect(() => {
    if (!visible) return
    const timer = setInterval(() => {
      setSlideIdx((i) => (i + 1) % SLIDE_HIGHLIGHTS.length)
    }, 3600)
    return () => clearInterval(timer)
  }, [visible])

  const dismiss = () => {
    playTapSound()
    markIntroSeen()
    setVisible(false)
    onEnterHomepage()
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, y: -24 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[85] bg-gradient-to-br from-[#F0F9FF] via-white to-[#F0FDF4] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          {/* Ambient Soft Floating Orbs */}
          <div className="fixed inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-sky-200/40 blur-3xl animate-float" />
            <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-emerald-200/40 blur-3xl animate-float" style={{ animationDelay: '1.2s' }} />
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -16 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="relative z-10 w-full max-w-3xl duo-card p-6 sm:p-10 bg-white/95 backdrop-blur-xl shadow-2xl space-y-6 my-auto"
          >
            {/* Top Header Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAFCE0] border border-[#BCEE9B] text-[#3B8700] text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Welcome to SkillSpark</span>
              </div>
              <button
                onClick={dismiss}
                className="text-xs font-black text-slate-400 hover:text-slate-700 px-3 py-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Skip to Page →
              </button>
            </div>

            {/* Hero Mascot + Headline */}
            <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
              <div className="shrink-0">
                <NutmegMascot mood="cheering" size="xl" onClick={() => playMascotChirp()} />
              </div>
              <div className="space-y-2.5">
                <h1 className="font-[var(--font-fun)] font-black text-3xl sm:text-4xl text-slate-900 leading-tight">
                  Calm, Joyful <span className="text-[#58CC02]">Adaptive Play</span> for Every Child
                </h1>
                <p className="text-sm sm:text-base text-slate-600 font-semibold leading-relaxed">
                  Explore 15 sensory-friendly games uniting computer vision, voice coaching, and Q-Learning—designed for children, parents, and educators.
                </p>
              </div>
            </div>

            {/* Sliding Highlight Window Showcase */}
            <div className="relative">
              <AnimatePresence mode="wait">
                <motion.div
                  key={slideIdx}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  className={`p-5 rounded-2xl border-2 bg-gradient-to-r ${SLIDE_HIGHLIGHTS[slideIdx].accent} flex items-center gap-4`}
                >
                  <QuestGlyph gameId={SLIDE_HIGHLIGHTS[slideIdx].gameId} size="lg" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                      {SLIDE_HIGHLIGHTS[slideIdx].badge}
                    </span>
                    <h2 className="font-[var(--font-fun)] font-black text-lg text-slate-900 mt-0.5">
                      {SLIDE_HIGHLIGHTS[slideIdx].title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium mt-0.5 leading-snug">
                      {SLIDE_HIGHLIGHTS[slideIdx].desc}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Slide Dot Controls */}
              <div className="flex items-center justify-center gap-2 mt-3">
                {SLIDE_HIGHLIGHTS.map((item, idx) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      playTapSound()
                      setSlideIdx(idx)
                    }}
                    aria-label={`Preview slide ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all cursor-pointer ${
                      slideIdx === idx ? 'w-8 bg-[#1CB0F6]' : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Action Buttons Row */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                onClick={() => {
                  playGameLaunchSound(2)
                  markIntroSeen()
                  setVisible(false)
                  onStartTour()
                }}
                className="duo-btn duo-btn-blue w-full sm:flex-1 py-3.5 px-6 text-sm uppercase tracking-wider"
              >
                <Sparkles className="w-4 h-4" />
                <span>Start Interactive Walkthrough</span>
              </button>
              <Link
                to="/login"
                onClick={() => {
                  playTapSound()
                  markIntroSeen()
                }}
                className="duo-btn duo-btn-green w-full sm:flex-1 py-3.5 px-6 text-sm uppercase tracking-wider no-underline"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Enter Portal Directly</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                onClick={dismiss}
                className="duo-btn duo-btn-white w-full sm:w-auto py-3.5 px-5 text-xs uppercase tracking-wider"
              >
                Browse Overview
              </button>
            </div>

            {/* Trust Micro-Badges */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-[11px] font-bold text-slate-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#58CC02]" /> Calm Sensory Mode Built-In
              </span>
              <span className="flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#1CB0F6]" /> 15 Progressive Quests
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
