import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Camera, Mic, Box, Play, Lock, CheckCircle2, RotateCcw } from 'lucide-react'
import type { GameDefinition } from '../types/game'
import { LEVEL_INFO } from '../data/games'
import { useSensoryStore } from '../store/sensoryStore'
import { playGameLaunchSound, playGentleNudge } from '../utils/soundFx'
import QuestGlyph from './QuestGlyph'

export interface PremiumGameCardProps {
  game: GameDefinition
  stepOrder: number
  difficulty?: string
  isCompleted: boolean
  isCurrent: boolean
  isUnlocked: boolean
  isTeacher?: boolean
  compact?: boolean
  guideTag?: string
  unlockAfterStep?: number
}

export interface PremiumCardTheme {
  bannerBg: string
  borderAccent: string
  glowColor: string
  ringClass: string
  pillText: string
  skillBadge: string
  skillBadgeClass: string
  skillIcon: string
  playHint: string
  goalText: string
  iconBg: string
  btnClass: string
  launchBorder: string
}

const DEFAULT_THEME_CONFIG = {
  bannerBg: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 48%, #1D4ED8 100%)',
  borderAccent: 'border-sky-300/95',
  glowColor: 'rgba(56, 189, 248, 0.38)',
  ringClass: 'ring-sky-200/80 border-sky-400 shadow-[0_18px_38px_-12px_rgba(14,165,233,0.38)]',
  pillText: 'text-sky-50 bg-white/15 border-sky-200/40',
  skillBadge: 'Fine Motor • Pinch',
  skillBadgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  skillIcon: '🫧',
  playHint: 'Finger pinch + Tap',
  goalText: 'Build smooth focus & precision',
  iconBg: 'from-sky-100 via-cyan-50 to-blue-100 border-sky-300',
  launchBorder: 'border-sky-300/80 shadow-[0_22px_50px_-14px_rgba(14,165,233,0.3)]',
}

const GAME_THEME_MAP: Record<string, Partial<typeof DEFAULT_THEME_CONFIG>> = {
  'bubble-hunt': DEFAULT_THEME_CONFIG,
  'follow-the-star': {
    bannerBg: 'linear-gradient(135deg, #0284C7 0%, #30BBFA 55%, #4F46E5 100%)',
    borderAccent: 'border-indigo-300/90',
    glowColor: 'rgba(251, 191, 36, 0.32)',
    pillText: 'text-amber-100 bg-white/15 border-amber-300/40',
    skillBadge: 'Smooth Pursuit • Head',
    skillIcon: '🧭',
    playHint: 'Nose target + Tap',
    iconBg: 'from-amber-100 via-yellow-50 to-indigo-100 border-amber-300',
  },
  'pattern-trail': {
    bannerBg: 'linear-gradient(135deg, #065F46 0%, #0D9488 54%, #0284C7 100%)',
    borderAccent: 'border-teal-300/90',
    glowColor: 'rgba(45, 212, 191, 0.34)',
    pillText: 'text-teal-50 bg-white/15 border-teal-200/40',
    skillBadge: 'Motor Precision • Finger',
    skillIcon: '📐',
    playHint: 'Finger path + Tap',
    iconBg: 'from-emerald-100 via-teal-50 to-cyan-100 border-teal-300',
  },
  'emotion-mirror': {
    bannerBg: 'linear-gradient(135deg, #4C1D95 0%, #7E22CE 52%, #C026D3 100%)',
    borderAccent: 'border-purple-300/95',
    glowColor: 'rgba(192, 38, 211, 0.38)',
    ringClass: 'ring-purple-200/85 border-fuchsia-400 shadow-[0_18px_40px_-12px_rgba(168,85,247,0.42)]',
    pillText: 'text-fuchsia-100 bg-white/15 border-fuchsia-300/45',
    skillBadge: 'Facial Mimicry • AI',
    skillBadgeClass: 'bg-purple-50 text-purple-900 border-purple-200',
    skillIcon: '🪞',
    playHint: 'Face AR + Tap Assist',
    goalText: 'Recognize & mirror expressive feelings',
    iconBg: 'from-fuchsia-100 via-purple-50 to-indigo-100 border-purple-300',
    launchBorder: 'border-purple-300/85 shadow-[0_22px_50px_-14px_rgba(168,85,247,0.34)]',
  },
  'body-says-it': {
    bannerBg: 'linear-gradient(135deg, #1E1B4B 0%, #4338CA 52%, #0891B2 100%)',
    borderAccent: 'border-indigo-300/95',
    glowColor: 'rgba(99, 102, 241, 0.38)',
    ringClass: 'ring-indigo-200/85 border-indigo-400 shadow-[0_18px_40px_-12px_rgba(79,70,229,0.4)]',
    pillText: 'text-indigo-100 bg-white/15 border-indigo-200/45',
    skillBadge: 'Body Cues • Gesture',
    skillBadgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    skillIcon: '🧍',
    playHint: '1-4 Fingers + Tap',
    goalText: 'Decode feelings from posture & gestures',
    iconBg: 'from-indigo-100 via-sky-50 to-cyan-100 border-indigo-300',
    launchBorder: 'border-indigo-300/85 shadow-[0_22px_50px_-14px_rgba(79,70,229,0.34)]',
  },
  'object-quest': {
    bannerBg: 'linear-gradient(135deg, #3B0764 0%, #6D28D9 52%, #0D9488 100%)',
    borderAccent: 'border-violet-300/95',
    glowColor: 'rgba(139, 92, 246, 0.4)',
    ringClass: 'ring-violet-200/85 border-violet-400 shadow-[0_18px_40px_-12px_rgba(139,92,246,0.4)]',
    pillText: 'text-violet-100 bg-white/15 border-violet-200/45',
    skillBadge: 'AI Vision • Naming',
    skillBadgeClass: 'bg-violet-50 text-violet-900 border-violet-200',
    skillIcon: '🔍',
    playHint: 'Camera Scan + Voice/Tap',
    goalText: 'Scan everyday objects & build naming speed',
    iconBg: 'from-violet-100 via-fuchsia-50 to-teal-100 border-violet-300',
    launchBorder: 'border-violet-300/85 shadow-[0_22px_50px_-14px_rgba(139,92,246,0.34)]',
  },
  'talk-and-build': {
    bannerBg: 'linear-gradient(135deg, #B45309 0%, #D97706 48%, #F59E0B 100%)',
    borderAccent: 'border-amber-300/95',
    glowColor: 'rgba(245, 158, 11, 0.38)',
    ringClass: 'ring-amber-200/85 border-amber-400 shadow-[0_18px_40px_-12px_rgba(217,119,6,0.4)]',
    pillText: 'text-amber-50 bg-white/15 border-amber-200/45',
    skillBadge: 'Verbal Builder • Speech',
    skillBadgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    skillIcon: '🐿️',
    playHint: 'Voice + Starter Cards',
    goalText: 'Answer questions & grow complete sentences',
    iconBg: 'from-amber-100 via-yellow-50 to-orange-100 border-amber-300',
    launchBorder: 'border-amber-300/85 shadow-[0_22px_50px_-14px_rgba(217,119,6,0.34)]',
  },
  'describe-the-scene': {
    bannerBg: 'linear-gradient(135deg, #9A3412 0%, #EA580C 52%, #F59E0B 100%)',
    borderAccent: 'border-orange-300/95',
    glowColor: 'rgba(234, 88, 12, 0.38)',
    ringClass: 'ring-orange-200/85 border-orange-400 shadow-[0_18px_40px_-12px_rgba(234,88,12,0.4)]',
    pillText: 'text-orange-50 bg-white/15 border-orange-200/45',
    skillBadge: 'Storytelling • Scene',
    skillBadgeClass: 'bg-orange-50 text-orange-900 border-orange-200',
    skillIcon: '🎬',
    playHint: 'Narrate + Tap Cards',
    goalText: 'Observe live action & describe rich details',
    iconBg: 'from-orange-100 via-amber-50 to-rose-100 border-orange-300',
    launchBorder: 'border-orange-300/85 shadow-[0_22px_50px_-14px_rgba(234,88,12,0.34)]',
  },
  'object-quest-see-say': {
    bannerBg: 'linear-gradient(135deg, #92400E 0%, #059669 52%, #0284C7 100%)',
    borderAccent: 'border-emerald-300/95',
    glowColor: 'rgba(16, 185, 129, 0.36)',
    ringClass: 'ring-amber-200/85 border-emerald-400 shadow-[0_18px_40px_-12px_rgba(5,150,105,0.38)]',
    pillText: 'text-emerald-50 bg-white/15 border-emerald-200/45',
    skillBadge: 'Rapid Naming • Mic',
    skillBadgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    skillIcon: '🎙️',
    playHint: 'Say Name + Quick Pick',
    goalText: 'Practice rapid vocabulary & vocal clarity',
    iconBg: 'from-amber-100 via-emerald-50 to-sky-100 border-emerald-300',
    launchBorder: 'border-emerald-300/85 shadow-[0_22px_50px_-14px_rgba(5,150,105,0.32)]',
  },
  'object-quest-3': {
    bannerBg: 'linear-gradient(135deg, #92400E 0%, #059669 52%, #0284C7 100%)',
    borderAccent: 'border-emerald-300/95',
    glowColor: 'rgba(16, 185, 129, 0.36)',
    ringClass: 'ring-amber-200/85 border-emerald-400 shadow-[0_18px_40px_-12px_rgba(5,150,105,0.38)]',
    pillText: 'text-emerald-50 bg-white/15 border-emerald-200/45',
    skillBadge: 'Rapid Naming • Mic',
    skillBadgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    skillIcon: '🎙️',
    playHint: 'Say Name + Quick Pick',
    goalText: 'Practice rapid vocabulary & vocal clarity',
    iconBg: 'from-amber-100 via-emerald-50 to-sky-100 border-emerald-300',
    launchBorder: 'border-emerald-300/85 shadow-[0_22px_50px_-14px_rgba(5,150,105,0.32)]',
  },
  'look-point-share': {
    bannerBg: 'linear-gradient(135deg, #064E3B 0%, #059669 52%, #0D9488 100%)',
    borderAccent: 'border-emerald-300/95',
    glowColor: 'rgba(16, 185, 129, 0.4)',
    ringClass: 'ring-emerald-200/85 border-emerald-400 shadow-[0_18px_40px_-12px_rgba(16,185,129,0.4)]',
    pillText: 'text-emerald-50 bg-white/15 border-emerald-200/45',
    skillBadge: 'Joint Attention • Point',
    skillBadgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    skillIcon: '👆',
    playHint: 'Finger Point + Tap Animal',
    goalText: 'Find matching animals & share attention together',
    iconBg: 'from-emerald-100 via-teal-50 to-cyan-100 border-emerald-300',
    launchBorder: 'border-emerald-300/85 shadow-[0_22px_50px_-14px_rgba(16,185,129,0.34)]',
  },
  'my-turn-your-turn': {
    bannerBg: 'linear-gradient(135deg, #0D9488 0%, #0284C7 55%, #30BBFA 100%)',
    borderAccent: 'border-teal-300/95',
    glowColor: 'rgba(20, 184, 166, 0.38)',
    ringClass: 'ring-teal-200/85 border-teal-400 shadow-[0_18px_40px_-12px_rgba(20,184,166,0.4)]',
    pillText: 'text-teal-50 bg-white/15 border-teal-200/45',
    skillBadge: 'Turn-Taking • Impulse',
    skillBadgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
    skillIcon: '🚦',
    playHint: 'Wait on Red + Raise on Green',
    goalText: 'Build patient waiting & quick green-light turns',
    iconBg: 'from-teal-100 via-emerald-50 to-amber-100 border-teal-300',
    launchBorder: 'border-teal-300/85 shadow-[0_22px_50px_-14px_rgba(20,184,166,0.34)]',
  },
  'copy-my-move': {
    bannerBg: 'linear-gradient(135deg, #047857 0%, #0D9488 52%, #2563EB 100%)',
    borderAccent: 'border-cyan-300/95',
    glowColor: 'rgba(6, 182, 212, 0.38)',
    ringClass: 'ring-cyan-200/85 border-emerald-400 shadow-[0_18px_40px_-12px_rgba(5,150,105,0.4)]',
    pillText: 'text-cyan-50 bg-white/15 border-cyan-200/45',
    skillBadge: 'Motor Mimicry • Pose',
    skillBadgeClass: 'bg-cyan-50 text-cyan-900 border-cyan-200',
    skillIcon: '🤹',
    playHint: 'Hold Pose + Hand Signs',
    goalText: 'Copy social waves, claps, and friendly gestures',
    iconBg: 'from-cyan-100 via-emerald-50 to-sky-100 border-cyan-300',
    launchBorder: 'border-cyan-300/85 shadow-[0_22px_50px_-14px_rgba(6,182,212,0.32)]',
  },
  'school-day-simulator': {
    bannerBg: 'linear-gradient(135deg, #1E3A8A 0%, #0F766E 52%, #D97706 100%)',
    borderAccent: 'border-amber-300/95',
    glowColor: 'rgba(245, 158, 11, 0.36)',
    ringClass: 'ring-amber-200/85 border-teal-400 shadow-[0_18px_40px_-12px_rgba(15,118,110,0.4)]',
    pillText: 'text-amber-50 bg-white/15 border-amber-200/45',
    skillBadge: '3D Campus • Routine',
    skillBadgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
    skillIcon: '🏫',
    playHint: 'WASD / Touch + Dialogue',
    goalText: 'Practice school routines, asking help & teamwork',
    iconBg: 'from-amber-100 via-teal-50 to-sky-100 border-teal-300',
    launchBorder: 'border-teal-300/85 shadow-[0_22px_50px_-14px_rgba(15,118,110,0.34)]',
  },
  'community-travel-simulator': {
    bannerBg: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 52%, #30BBFA 100%)',
    borderAccent: 'border-sky-300/95',
    glowColor: 'rgba(14, 165, 233, 0.38)',
    ringClass: 'ring-sky-200/85 border-emerald-400 shadow-[0_18px_40px_-12px_rgba(2,132,199,0.4)]',
    pillText: 'text-sky-50 bg-white/15 border-sky-200/45',
    skillBadge: '3D Transit • Navigation',
    skillBadgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    skillIcon: '🚌',
    playHint: 'Read Routes + Pay Fare',
    goalText: 'Board the right bus & travel safely in town',
    iconBg: 'from-sky-100 via-emerald-50 to-amber-100 border-sky-300',
    launchBorder: 'border-sky-300/85 shadow-[0_22px_50px_-14px_rgba(2,132,199,0.34)]',
  },
  'shopping-adventure': {
    bannerBg: 'linear-gradient(135deg, #115E59 0%, #059669 50%, #B45309 100%)',
    borderAccent: 'border-emerald-300/95',
    glowColor: 'rgba(16, 185, 129, 0.38)',
    ringClass: 'ring-emerald-200/85 border-amber-400 shadow-[0_18px_40px_-12px_rgba(5,150,105,0.4)]',
    pillText: 'text-emerald-50 bg-white/15 border-emerald-200/45',
    skillBadge: '3D Market • Checkout',
    skillBadgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    skillIcon: '🛒',
    playHint: '3D Aisles + Cashier Pay',
    goalText: 'Collect groceries, talk politely & pay at checkout',
    iconBg: 'from-emerald-100 via-amber-50 to-teal-100 border-emerald-300',
    launchBorder: 'border-emerald-300/85 shadow-[0_22px_50px_-14px_rgba(5,150,105,0.34)]',
  },
}

export function getPremiumCardTheme(
  gameId: string,
  level: number,
  isCompleted: boolean,
  isTeacher: boolean
): PremiumCardTheme {
  const cfg = { ...DEFAULT_THEME_CONFIG, ...(GAME_THEME_MAP[gameId] || {}) }
  const btnClass = isTeacher
    ? 'btn-3d-purple text-white'
    : isCompleted
    ? 'btn-3d-green text-white'
    : gameId === 'pattern-trail'
    ? 'btn-3d-teal text-white'
    : level === 2
    ? 'btn-3d-purple text-white'
    : level === 3
    ? 'btn-3d-amber text-white'
    : level === 4
    ? 'btn-3d-green text-white'
    : level === 5
    ? 'btn-3d-teal text-white'
    : 'btn-3d-blue text-white'

  return {
    ...cfg,
    borderAccent: isCompleted ? 'border-emerald-300' : cfg.borderAccent,
    btnClass,
  }
}

export function PremiumSceneArtwork({ gameId, calmMode }: { gameId: string; calmMode: boolean }) {
  if (gameId === 'follow-the-star') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        <defs>
          <radialGradient id="l1StarHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.65" />
            <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M 24 82 Q 72 48 118 68 T 170 46"
          fill="none"
          stroke="#93C5FD"
          strokeWidth="2"
          strokeDasharray="4 6"
          strokeOpacity="0.55"
        />
        <circle cx="24" cy="82" r="3" fill="#BAE6FD" opacity="0.8" />
        <circle cx="78" cy="57" r="2.5" fill="#FDE68A" opacity="0.85" />
        <circle cx="122" cy="68" r="3.5" fill="#6EE7B7" opacity="0.8" />
        <circle cx="46" cy="28" r="2" fill="#FFFFFF" opacity="0.7" />
        <circle cx="198" cy="24" r="2.5" fill="#FDE68A" opacity="0.85" />

        <g transform="translate(170, 50)">
          <circle cx="0" cy="0" r="36" fill="url(#l1StarHalo)" />
          <motion.g
            animate={calmMode ? undefined : { rotate: [-4, 4, -4], scale: [1, 1.05, 1] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            <polygon
              points="0,-26 7,-9 25,-9 11,3 16,21 0,11 -16,21 -11,3 -25,-9 -7,-9"
              fill="#FBBF24"
              stroke="#FEF08A"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="-5.5" cy="-2" r="2.1" fill="#1E1B4B" />
            <circle cx="5.5" cy="-2" r="2.1" fill="#1E1B4B" />
            <path d="M -5 5 Q 0 9 5 5" fill="none" stroke="#1E1B4B" strokeWidth="2" strokeLinecap="round" />
          </motion.g>
        </g>
      </svg>
    )
  }

  if (gameId === 'pattern-trail') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        <path d="M 28 84 C 60 24, 118 22, 134 56 C 148 86, 178 78, 192 34" fill="none" stroke="#064E3B" strokeWidth="18" strokeLinecap="round" strokeOpacity="0.42" />
        <path d="M 28 84 C 60 24, 118 22, 134 56 C 148 86, 178 78, 192 34" fill="none" stroke="#CCFBF1" strokeWidth="10" strokeLinecap="round" strokeOpacity="0.35" />
        <path d="M 28 84 C 60 24, 118 22, 134 56" fill="none" stroke="#6EE7B7" strokeWidth="8" strokeLinecap="round" />
        <path d="M 134 56 C 148 86, 178 78, 192 34" fill="none" stroke="#FEF08A" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round" />
        <circle cx="28" cy="84" r="7" fill="#34D399" stroke="#FFFFFF" strokeWidth="2.5" />
        <motion.circle
          cx="134"
          cy="56"
          r="8"
          fill="#FDE047"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          animate={calmMode ? undefined : { scale: [1, 1.18, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <polygon
          transform="translate(192, 34)"
          points="0,-10 2.8,-3.5 9.8,-3.5 4.2,1.2 6.2,8 0,4.2 -6.2,8 -4.2,1.2 -9.8,-3.5 -2.8,-3.5"
          fill="#FBBF24"
          stroke="#FFFFFF"
          strokeWidth="1.4"
        />
      </svg>
    )
  }

  if (gameId === 'emotion-mirror') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        <defs>
          <radialGradient id="l2MirrorGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F5D0FE" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="l2MirrorGlass" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FAF5FF" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#E9D5FF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <circle cx="166" cy="54" r="46" fill="url(#l2MirrorGlow)" />
        {/* Crystal Mirror Oval */}
        <ellipse cx="166" cy="54" rx="28" ry="34" fill="url(#l2MirrorGlass)" stroke="#FDE047" strokeWidth="3" />
        <path d="M 148 34 L 160 22 M 146 44 L 168 24" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
        {/* Happy Face inside Mirror */}
        <circle cx="158" cy="48" r="3" fill="#4C1D95" />
        <circle cx="174" cy="48" r="3" fill="#4C1D95" />
        <path d="M 156 59 Q 166 69 176 59" fill="none" stroke="#4C1D95" strokeWidth="2.8" strokeLinecap="round" />
        {/* Floating Star Props */}
        <motion.g animate={calmMode ? undefined : { y: [0, -4, 0] }} transition={{ duration: 2.8, repeat: Infinity }}>
          <polygon transform="translate(122, 42)" points="0,-9 2.5,-3 8.8,-3 3.6,1.2 5.4,7.5 0,4 -5.4,7.5 -3.6,1.2 -8.8,-3 -2.5,-3" fill="#FDE047" />
        </motion.g>
        <motion.g animate={calmMode ? undefined : { y: [0, 4, 0] }} transition={{ duration: 3.2, repeat: Infinity, delay: 0.4 }}>
          <circle cx="104" cy="70" r="9" fill="#F472B6" fillOpacity="0.85" stroke="#FCE7F3" strokeWidth="1.5" />
          <circle cx="101" cy="68" r="1.5" fill="#FFFFFF" />
          <circle cx="107" cy="68" r="1.5" fill="#FFFFFF" />
          <circle cx="104" cy="73" r="2.2" fill="#831843" />
        </motion.g>
      </svg>
    )
  }

  if (gameId === 'body-says-it') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Stage Spotlight Cone */}
        <polygon points="168,4 126,104 210,104" fill="#38BDF8" fillOpacity="0.2" />
        {/* Expressive Jumping Silhouette */}
        <motion.g
          transform="translate(168, 52)"
          animate={calmMode ? undefined : { y: [0, -4, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="-20" r="10" fill="#FDE047" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M 0 -10 L 0 14 M -18 -14 L 0 -2 L 18 -14 M -10 34 L 0 14 L 10 34" stroke="#E0F2FE" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
        {/* Gesture Cue Number Pills 1-4 */}
        {[1, 2, 3, 4].map((num, idx) => (
          <g key={num} transform={`translate(${84 + idx * 18}, ${72 - (idx % 2) * 14})`}>
            <circle cx="0" cy="0" r="7.5" fill="#FFFFFF" fillOpacity="0.92" stroke="#38BDF8" strokeWidth="1.5" />
            <text x="0" y="3" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#1E1B4B">
              {num}
            </text>
          </g>
        ))}
      </svg>
    )
  }

  if (gameId === 'object-quest') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Futuristic AI Scanner Bracket Box */}
        <rect x="132" y="20" width="66" height="66" rx="12" fill="#0284C7" fillOpacity="0.28" stroke="#5EEAD4" strokeWidth="2" strokeDasharray="10 6" />
        {/* Corner Bracket Accents */}
        <path d="M 132 32 L 132 20 L 144 20 M 186 20 L 198 20 L 198 32 M 132 74 L 132 86 L 144 86 M 186 86 L 198 86 L 198 74" fill="none" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
        {/* Target Cup / Apple Core Icon inside Scanner */}
        <circle cx="165" cy="54" r="14" fill="#FB7185" stroke="#FFF1F2" strokeWidth="2" />
        <path d="M 165 40 Q 169 32 175 34" fill="none" stroke="#4ADE80" strokeWidth="3" strokeLinecap="round" />
        {/* Animated Laser Scan Sweep */}
        <motion.line
          x1="136"
          x2="194"
          y1="32"
          y2="32"
          stroke="#2DD4BF"
          strokeWidth="2.5"
          animate={calmMode ? undefined : { y1: [26, 78, 26], y2: [26, 78, 26] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Question Badge */}
        <circle cx="198" cy="22" r="10" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="2" />
        <text x="198" y="26" textAnchor="middle" fontSize="12" fontWeight="900" fill="#1E1B4B">
          ?
        </text>
      </svg>
    )
  }

  if (gameId === 'talk-and-build') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Warm Speech Bubble & Story Cards */}
        <motion.g
          animate={calmMode ? undefined : { y: [0, -3, 0] }}
          transition={{ duration: 3.0, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="118" y="18" width="84" height="50" rx="14" fill="#FFFBEB" fillOpacity="0.92" stroke="#FDE68A" strokeWidth="2.5" />
          <path d="M 142 68 L 134 80 L 154 68" fill="#FFFBEB" stroke="#FDE68A" strokeWidth="2" strokeLinejoin="round" />
          {/* Sound Wave Equalizer Bars inside bubble */}
          {[0, 1, 2, 3, 4].map((bar) => (
            <motion.rect
              key={bar}
              x={134 + bar * 12}
              y={43 - (bar % 2 === 0 ? 11 : 6)}
              width="6.5"
              height={bar % 2 === 0 ? 22 : 12}
              rx="3.2"
              fill={bar % 2 === 0 ? '#F59E0B' : '#EA580C'}
              animate={calmMode ? undefined : { scaleY: [0.65, 1.2, 0.65] }}
              transition={{ duration: 1.4, repeat: Infinity, delay: bar * 0.14 }}
              style={{ transformOrigin: `${137 + bar * 12}px 43px` }}
            />
          ))}
        </motion.g>
        {/* Starter Builder Chips */}
        <g transform="translate(88, 74)">
          <rect x="0" y="0" width="24" height="16" rx="6" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="28" y="0" width="24" height="16" rx="6" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="56" y="0" width="24" height="16" rx="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.5" />
        </g>
        <circle cx="96" cy="24" r="3" fill="#FEF08A" opacity="0.9" />
        <circle cx="206" cy="82" r="2.5" fill="#FDE047" opacity="0.85" />
      </svg>
    )
  }

  if (gameId === 'describe-the-scene') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Storybook Cinema Frame */}
        <rect x="122" y="20" width="80" height="58" rx="12" fill="#431407" fillOpacity="0.65" stroke="#FED7AA" strokeWidth="2.5" />
        <rect x="130" y="34" width="64" height="36" rx="8" fill="#FEF3C7" fillOpacity="0.22" />
        {/* Clapperboard top stripes */}
        <path d="M 122 30 L 202 30" stroke="#FDBA74" strokeWidth="2" />
        <line x1="138" y1="20" x2="144" y2="30" stroke="#FDBA74" strokeWidth="2.5" />
        <line x1="158" y1="20" x2="164" y2="30" stroke="#FDBA74" strokeWidth="2.5" />
        <line x1="178" y1="20" x2="184" y2="30" stroke="#FDBA74" strokeWidth="2.5" />
        {/* Play Star Triangle */}
        <motion.g
          transform="translate(162, 52)"
          animate={calmMode ? undefined : { scale: [1, 1.1, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="0" r="13" fill="#F97316" stroke="#FFFFFF" strokeWidth="2" />
          <polygon points="-3,-5 7,0 -3,5" fill="#FFFFFF" />
        </motion.g>
        <circle cx="98" cy="30" r="3" fill="#FDE68A" opacity="0.9" />
        <circle cx="106" cy="74" r="2.5" fill="#FED7AA" opacity="0.85" />
      </svg>
    )
  }

  if (gameId === 'object-quest-see-say' || gameId === 'object-quest-3') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Flashcard Ring + Speaking Waves */}
        <motion.g
          transform="translate(168, 52)"
          animate={calmMode ? undefined : { rotate: [0, 360] }}
          transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
        >
          <circle cx="0" cy="0" r="32" fill="none" stroke="#A7F3D0" strokeWidth="2" strokeDasharray="6 6" opacity="0.7" />
        </motion.g>
        <rect x="142" y="26" width="52" height="52" rx="16" fill="#ECFDF5" fillOpacity="0.92" stroke="#FDE047" strokeWidth="2.5" />
        {/* Illustrated Apple Target inside card */}
        <circle cx="168" cy="54" r="13" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.8" />
        <path d="M 168 41 Q 172 34 177 36" fill="none" stroke="#10B981" strokeWidth="2.6" strokeLinecap="round" />
        {/* Sound Pulse Arcs */}
        <motion.path
          d="M 118 42 Q 112 52 118 62 M 108 35 Q 100 52 108 69"
          fill="none"
          stroke="#FEF08A"
          strokeWidth="2.6"
          strokeLinecap="round"
          animate={calmMode ? undefined : { opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
      </svg>
    )
  }

  if (gameId === 'look-point-share') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* 3 Animal Target Medallions + Animated Pointing Ring */}
        <g transform="translate(95, 42)">
          <circle cx="0" cy="0" r="14" fill="#ECFDF5" fillOpacity="0.92" stroke="#6EE7B7" strokeWidth="2" />
          <text x="0" y="5" textAnchor="middle" fontSize="14">🐶</text>
        </g>
        <motion.g
          transform="translate(142, 42)"
          animate={calmMode ? undefined : { scale: [1, 1.09, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="0" r="19" fill="none" stroke="#FDE047" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="0" cy="0" r="15" fill="#FFFBEB" fillOpacity="0.95" stroke="#F59E0B" strokeWidth="2" />
          <text x="0" y="5" textAnchor="middle" fontSize="15">🐱</text>
        </motion.g>
        <g transform="translate(188, 42)">
          <circle cx="0" cy="0" r="14" fill="#ECFDF5" fillOpacity="0.92" stroke="#6EE7B7" strokeWidth="2" />
          <text x="0" y="5" textAnchor="middle" fontSize="14">🐰</text>
        </g>
        {/* Pointing Finger Indicator */}
        <motion.g
          transform="translate(142, 78)"
          animate={calmMode ? undefined : { y: [0, -5, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="0" r="11" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
          <text x="0" y="4" textAnchor="middle" fontSize="12">👆</text>
        </motion.g>
      </svg>
    )
  }

  if (gameId === 'my-turn-your-turn') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Traffic Signal Housing */}
        <rect x="148" y="14" width="38" height="82" rx="12" fill="#0284C7" fillOpacity="0.88" stroke="#E0F2FE" strokeWidth="2" />
        {/* Red Wait Light */}
        <circle cx="167" cy="34" r="10" fill="#EF4444" stroke="#FCA5A5" strokeWidth="2" />
        {/* Amber Ready Dim Light */}
        <circle cx="167" cy="56" r="8" fill="#78350F" opacity="0.6" />
        {/* Pulsing Green Go Light */}
        <motion.circle
          cx="167"
          cy="78"
          r="11"
          fill="#22C55E"
          stroke="#BBF7D0"
          strokeWidth="2.5"
          animate={calmMode ? undefined : { scale: [0.95, 1.15, 0.95], opacity: [0.8, 1, 0.8] }}
          transition={{ duration: 2.0, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Signal Waves */}
        <motion.path
          d="M 134 66 Q 125 78 134 90 M 122 60 Q 110 78 122 96"
          fill="none"
          stroke="#86EFAC"
          strokeWidth="2.4"
          strokeLinecap="round"
          animate={calmMode ? undefined : { opacity: [0.35, 1, 0.35] }}
          transition={{ duration: 2.0, repeat: Infinity }}
        />
      </svg>
    )
  }

  if (gameId === 'copy-my-move') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Mirror Pose Frame + Stick Figure + Hand Badges */}
        <rect x="128" y="16" width="76" height="78" rx="16" fill="#0284C7" fillOpacity="0.32" stroke="#E0F2FE" strokeWidth="2.2" />
        <motion.g
          transform="translate(166, 54)"
          animate={calmMode ? undefined : { y: [0, -3, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="-20" r="9.5" fill="#FDE047" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M 0 -10 L 0 14 M -20 -18 L 0 -2 L 20 -18 M -10 30 L 0 14 L 10 30" stroke="#E0F2FE" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="-20" cy="-18" r="4" fill="#34D399" />
          <circle cx="20" cy="-18" r="4" fill="#38BDF8" />
        </motion.g>
        <circle cx="104" cy="34" r="3" fill="#A7F3D0" opacity="0.9" />
        <circle cx="112" cy="74" r="2.5" fill="#BAE6FD" opacity="0.85" />
      </svg>
    )
  }

  if (gameId === 'school-day-simulator') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* School Roof, Tower & Classroom Window */}
        <polygon points="122,46 164,18 206,46" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="2" strokeLinejoin="round" />
        <rect x="130" y="46" width="68" height="44" rx="6" fill="#FFFFFF" fillOpacity="0.92" stroke="#BAE6FD" strokeWidth="2" />
        <rect x="155" y="64" width="18" height="26" rx="4" fill="#0F766E" />
        <circle cx="164" cy="34" r="6" fill="#FEF08A" stroke="#1E3A8A" strokeWidth="1.8" />
        <rect x="137" y="54" width="12" height="12" rx="2.5" fill="#38BDF8" />
        <rect x="179" y="54" width="12" height="12" rx="2.5" fill="#38BDF8" />
        {/* Floating Star Checkmark */}
        <motion.g
          transform="translate(102, 54)"
          animate={calmMode ? undefined : { y: [0, -5, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle cx="0" cy="0" r="12" fill="#FDE047" stroke="#FFFFFF" strokeWidth="2" />
          <text x="0" y="4" textAnchor="middle" fontSize="12">🎒</text>
        </motion.g>
      </svg>
    )
  }

  if (gameId === 'community-travel-simulator') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Route Dashed Line & Destination Pin */}
        <path d="M 88 82 Q 130 68 188 80" fill="none" stroke="#BAE6FD" strokeWidth="2.5" strokeDasharray="5 5" />
        {/* Animated Transit Bus */}
        <motion.g
          animate={calmMode ? undefined : { x: [-4, 4, -4] }}
          transition={{ duration: 3.0, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="112" y="34" width="68" height="36" rx="10" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2.2" />
          <rect x="120" y="41" width="16" height="14" rx="3" fill="#0EA5E9" />
          <rect x="140" y="41" width="16" height="14" rx="3" fill="#0EA5E9" />
          <rect x="160" y="41" width="14" height="14" rx="3" fill="#0EA5E9" />
          <circle cx="127" cy="70" r="6.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="165" cy="70" r="6.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2" />
        </motion.g>
        {/* Pulsing Stop Beacon */}
        <motion.circle
          cx="192"
          cy="34"
          r="10"
          fill="#10B981"
          stroke="#FFFFFF"
          strokeWidth="2"
          animate={calmMode ? undefined : { scale: [1, 1.15, 1] }}
          transition={{ duration: 2.0, repeat: Infinity }}
        />
        <circle cx="192" cy="34" r="4" fill="#FFFFFF" />
      </svg>
    )
  }

  if (gameId === 'shopping-adventure') {
    return (
      <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
        {/* Animated Supermarket Cart + Produce Badges */}
        <motion.g
          transform="translate(160, 56)"
          animate={calmMode ? undefined : { y: [0, -3, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path d="M -36 -20 L -26 -20 L -18 10 L 24 10 L 32 -12 L -22 -12" fill="#ECFDF5" fillOpacity="0.28" stroke="#FDE68A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="-12" cy="20" r="5.5" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="18" cy="20" r="5.5" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.8" />
          {/* Groceries inside cart */}
          <circle cx="-4" cy="-6" r="8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="12" cy="-6" r="8" fill="#4ADE80" stroke="#FFFFFF" strokeWidth="1.5" />
        </motion.g>
        {/* Golden Receipt / Checkmark Pill */}
        <motion.g
          transform="translate(104, 38)"
          animate={calmMode ? undefined : { scale: [1, 1.08, 1] }}
          transition={{ duration: 2.2, repeat: Infinity }}
        >
          <circle cx="0" cy="0" r="13" fill="#10B981" stroke="#FEF08A" strokeWidth="2" />
          <path d="M -5 0.5 L -1.5 4.2 L 5.2 -3.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
      </svg>
    )
  }

  // bubble-hunt default
  return (
    <svg viewBox="0 0 220 110" className="w-full h-full pointer-events-none select-none opacity-95">
      <defs>
        <radialGradient id="l1BubA" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#7DD3FC" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0.85" />
        </radialGradient>
        <radialGradient id="l1BubB" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="40%" stopColor="#FDE68A" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.85" />
        </radialGradient>
        <radialGradient id="l1BubC" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="40%" stopColor="#F9A8D4" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#EC4899" stopOpacity="0.85" />
        </radialGradient>
      </defs>

      <motion.g animate={calmMode ? undefined : { y: [0, -5, 0] }} transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}>
        <circle cx="172" cy="52" r="28" fill="url(#l1BubA)" stroke="#E0F2FE" strokeWidth="2.2" />
        <ellipse cx="161" cy="40" rx="8" ry="4.5" transform="rotate(-28 161 40)" fill="#FFFFFF" opacity="0.85" />
        <path d="M 172 80 Q 168 92 174 102" stroke="#E0F2FE" strokeWidth="1.6" strokeOpacity="0.7" fill="none" />
      </motion.g>

      <motion.g animate={calmMode ? undefined : { y: [0, 4, 0] }} transition={{ duration: 2.9, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}>
        <circle cx="122" cy="44" r="18" fill="url(#l1BubB)" stroke="#FEF08A" strokeWidth="1.8" />
        <ellipse cx="115" cy="36" rx="5" ry="3" transform="rotate(-25 115 36)" fill="#FFFFFF" opacity="0.85" />
      </motion.g>

      <motion.g animate={calmMode ? undefined : { y: [0, -4, 0] }} transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut', delay: 0.9 }}>
        <circle cx="88" cy="72" r="13" fill="url(#l1BubC)" stroke="#FCE7F3" strokeWidth="1.5" />
        <ellipse cx="83" cy="67" rx="3.8" ry="2.2" transform="rotate(-25 83 67)" fill="#FFFFFF" opacity="0.85" />
      </motion.g>
    </svg>
  )
}

export default function PremiumGameCard({
  game,
  stepOrder,
  difficulty,
  isCompleted,
  isCurrent,
  isUnlocked,
  isTeacher = false,
  compact = false,
  guideTag,
  unlockAfterStep,
}: PremiumGameCardProps) {
  const { calmMode } = useSensoryStore()
  const theme = getPremiumCardTheme(game.id, game.level, isCompleted, isTeacher)
  const levelInfo = LEVEL_INFO[game.level] || { name: `Level ${game.level}` }

  const glassBtnClass = isTeacher
    ? 'glass-btn-purple'
    : isCompleted
    ? 'glass-btn-green'
    : game.level === 2
    ? 'glass-btn-purple'
    : game.level === 3
    ? 'glass-btn-amber'
    : game.level === 4
    ? 'glass-btn-green'
    : 'glass-btn-blue'

  return (
    <motion.div
      data-guide={guideTag}
      whileHover={isUnlocked ? { y: -5, scale: 1.015 } : undefined}
      whileTap={isUnlocked ? { scale: 0.985 } : undefined}
      transition={{ duration: 0.2 }}
      className={`group relative rounded-[1.75rem] glass-surface-elevated flex flex-col justify-between overflow-hidden transition-all ${
        isCurrent
          ? `ring-4 ${theme.ringClass}`
          : isCompleted
          ? 'border-emerald-300/90'
          : isUnlocked
          ? `${theme.borderAccent}`
          : 'opacity-75'
      }`}
    >
      <div
        className="pointer-events-none absolute -top-12 right-0 w-44 h-44 rounded-full blur-2xl opacity-0 group-hover:opacity-75 transition-opacity duration-300"
        style={{ background: theme.glowColor }}
      />

      <div>
        <div
          className={`relative w-full ${compact ? 'h-24' : 'h-28'} overflow-hidden`}
          style={{ background: theme.bannerBg }}
        >
          <div className="absolute inset-0">
            <PremiumSceneArtwork gameId={game.id} calmMode={calmMode} />
          </div>

          <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-2 p-3.5">
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono border backdrop-blur-md ${theme.pillText}`}>
              L{game.level} • #{stepOrder}
            </span>

            {isCompleted ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-400 text-emerald-950 shadow-sm">
                <CheckCircle2 className="w-3 h-3" /> Mastered
              </span>
            ) : isTeacher ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/90 text-indigo-900 shadow-sm">
                Ready
              </span>
            ) : isCurrent ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-300 text-amber-950 shadow-sm animate-pulse">
                Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/90 text-[#0369A1] border border-sky-200 shadow-xs backdrop-blur-sm">
                <Lock className="w-2.5 h-2.5" /> Locked
              </span>
            )}
          </div>
        </div>

        <div className={compact ? 'px-4 pb-4 pt-0 relative z-10' : 'px-5 pb-4 pt-0 relative z-10'}>
          <div className="flex items-end justify-between gap-3 -mt-6 mb-2.5">
            <div className="shrink-0 group-hover:scale-105 transition-transform drop-shadow-md">
              <QuestGlyph gameId={game.id} size={compact ? 'md' : 'lg'} />
            </div>

            <div className="flex items-center gap-1.5 text-slate-400">
              {game.needs?.camera && <Camera className="w-3.5 h-3.5 text-sky-500" />}
              {game.needs?.microphone && <Mic className="w-3.5 h-3.5 text-violet-500" />}
              {game.needs?.webgl && <Box className="w-3.5 h-3.5 text-teal-500" />}
            </div>
          </div>

          <div className="mb-1.5">
            <h3 className={`font-[var(--font-display)] font-bold ${compact ? 'text-lg' : 'text-xl'} text-slate-900 leading-tight`}>
              {game.name}
            </h3>
            <span className="text-[11px] font-semibold text-slate-500 mt-0.5 block">
              {levelInfo.name} • {difficulty || 'Standard'}
            </span>
          </div>

          {!compact && (
            <p className="text-xs text-slate-600 line-clamp-2 mb-3 leading-relaxed font-medium">
              {game.description}
            </p>
          )}
        </div>
      </div>

      <div className={compact ? 'px-4 pb-4' : 'px-5 pb-5'}>
        {isUnlocked ? (
          <Link
            to={`/kid/games/${game.id}`}
            onClick={() => playGameLaunchSound(game.level)}
            className={`w-full ${compact ? 'py-2.5 text-xs' : 'py-3 text-sm'} glass-btn-3d ${glassBtnClass} no-underline flex items-center justify-center gap-1.5`}
          >
            {isCompleted ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>
              {isTeacher ? 'Test Game' : isCompleted ? 'Replay' : 'Play Now'}
            </span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => playGentleNudge()}
            className={`w-full ${compact ? 'py-2.5 text-[11px]' : 'py-3 text-xs'} rounded-2xl font-bold bg-slate-100 hover:bg-slate-200/80 text-slate-400 flex items-center justify-center gap-1.5 cursor-pointer`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Finish Step #{unlockAfterStep || Math.max(1, stepOrder - 1)}</span>
          </button>
        )}
      </div>
    </motion.div>
  )
}
