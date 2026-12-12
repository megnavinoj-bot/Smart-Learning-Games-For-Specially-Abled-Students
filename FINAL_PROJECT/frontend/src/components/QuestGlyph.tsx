import { useId } from 'react'
import { motion } from 'framer-motion'
import { useSensoryStore } from '../store/sensoryStore'

export type GlyphSize = 'sm' | 'md' | 'lg' | 'xl'

const SIZE_PX: Record<GlyphSize, number> = {
  sm: 36,
  md: 44,
  lg: 54,
  xl: 68,
}

const FRAME_THEME: Record<string, { bg: string; border: string; shadow: string }> = {
  'bubble-hunt': {
    bg: 'from-sky-100 via-cyan-50 to-blue-100',
    border: 'border-sky-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(28,176,246,0.38)]',
  },
  'follow-the-star': {
    bg: 'from-amber-100 via-sky-50 to-indigo-100',
    border: 'border-amber-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(245,158,11,0.34)]',
  },
  'pattern-trail': {
    bg: 'from-cyan-100 via-teal-50 to-emerald-100',
    border: 'border-teal-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(20,184,166,0.34)]',
  },
  'emotion-mirror': {
    bg: 'from-fuchsia-100 via-purple-50 to-violet-100',
    border: 'border-violet-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(139,92,246,0.36)]',
  },
  'body-says-it': {
    bg: 'from-indigo-100 via-violet-50 to-sky-100',
    border: 'border-indigo-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(99,102,241,0.36)]',
  },
  'object-quest': {
    bg: 'from-violet-100 via-fuchsia-50 to-cyan-100',
    border: 'border-purple-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(168,85,247,0.36)]',
  },
  'talk-and-build': {
    bg: 'from-amber-100 via-orange-50 to-yellow-100',
    border: 'border-amber-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(255,150,0,0.36)]',
  },
  'describe-the-scene': {
    bg: 'from-orange-100 via-amber-50 to-rose-100',
    border: 'border-orange-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(249,115,22,0.35)]',
  },
  'object-quest-see-say': {
    bg: 'from-amber-100 via-emerald-50 to-sky-100',
    border: 'border-amber-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(245,158,11,0.32)]',
  },
  'object-quest-3': {
    bg: 'from-amber-100 via-emerald-50 to-sky-100',
    border: 'border-amber-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(245,158,11,0.32)]',
  },
  'look-point-share': {
    bg: 'from-emerald-100 via-lime-50 to-teal-100',
    border: 'border-emerald-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(88,204,2,0.34)]',
  },
  'my-turn-your-turn': {
    bg: 'from-emerald-100 via-teal-50 to-rose-100',
    border: 'border-emerald-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(16,185,129,0.34)]',
  },
  'copy-my-move': {
    bg: 'from-lime-100 via-emerald-50 to-cyan-100',
    border: 'border-lime-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(101,163,13,0.3)]',
  },
  'school-day-simulator': {
    bg: 'from-teal-100 via-sky-50 to-amber-100',
    border: 'border-teal-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(20,184,166,0.34)]',
  },
  'community-travel-simulator': {
    bg: 'from-cyan-100 via-teal-50 to-emerald-100',
    border: 'border-cyan-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(6,182,212,0.34)]',
  },
  'shopping-adventure': {
    bg: 'from-emerald-100 via-teal-50 to-orange-100',
    border: 'border-teal-200/90',
    shadow: 'shadow-[0_10px_22px_-8px_rgba(20,184,166,0.34)]',
  },
}

/**
 * Custom studio-grade geometric squircle brand emblem replacing cartoon navbar sprites.
 */
export function SkillSparkMark({
  size = 42,
  animated = true,
  className = '',
}: {
  size?: number
  animated?: boolean
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const calmMode = useSensoryStore((s) => s.calmMode)
  const canAnimate = animated && !calmMode

  return (
    <motion.div
      whileHover={canAnimate ? { scale: 1.07, rotate: -3 } : undefined}
      whileTap={canAnimate ? { scale: 0.94 } : undefined}
      transition={{ type: 'spring', stiffness: 380, damping: 20 }}
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 48 48" fill="none" className="w-full h-full drop-shadow-[0_6px_14px_rgba(28,176,246,0.28)]">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="6" y1="4" x2="44" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#58CC02" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#1CB0F6" />
          </linearGradient>
          <linearGradient id={`${uid}-rim`} x1="10" y1="6" x2="36" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-prism`} x1="16" y1="12" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>
          <linearGradient id={`${uid}-orb`} x1="30" y1="10" x2="38" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="42" height="42" rx="14" fill={`url(#${uid}-bg)`} />
        <rect x="4" y="4" width="40" height="40" rx="13" stroke={`url(#${uid}-rim)`} strokeWidth="1.8" />
        <path
          d="M6 15C6 9.5 10.5 5 16 5H32C35 5 37.5 6.3 39.2 8.4C31.4 13.5 19 15.8 6 15Z"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />
        <motion.path
          d="M23.5 11.5C24.2 18.2 26.8 20.8 33.5 21.5C26.8 22.2 24.2 24.8 23.5 31.5C22.8 24.8 20.2 22.2 13.5 21.5C20.2 20.8 22.8 18.2 23.5 11.5Z"
          fill={`url(#${uid}-prism)`}
          animate={canAnimate ? { scale: [1, 1.05, 1] } : undefined}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '23.5px 21.5px' }}
        />
        <motion.circle
          cx="34"
          cy="14"
          r="3.4"
          fill={`url(#${uid}-orb)`}
          stroke="#FFFFFF"
          strokeWidth="1.2"
          animate={canAnimate ? { scale: [1, 1.18, 1], opacity: [0.95, 1, 0.95] } : undefined}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '34px 14px' }}
        />
        <path
          d="M15.5 33.5C18.5 36.2 25.5 36.2 31.5 32.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeOpacity="0.88"
        />
      </svg>
    </motion.div>
  )
}

/**
 * Tactile 3D-lit faceted gold star replacing Unicode star emojis.
 */
export function XpStarEmblem({ size = 16, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-g`} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.4L14.85 8.18L21.22 9.11L16.61 13.6L17.7 19.95L12 16.95L6.3 19.95L7.39 13.6L2.78 9.11L9.15 8.18L12 2.4Z"
        fill={`url(#${uid}-g)`}
        stroke="#B45309"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M12 3.8L14.1 8.4L9.9 8.4L12 3.8Z" fill="#FEF9C3" fillOpacity="0.7" />
    </svg>
  )
}

export function AcornTreatIcon({ size = 15, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-nut`} x1="6" y1="10" x2="18" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={`${uid}-cap`} x1="5" y1="5" x2="19" y2="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#92400E" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      <path d="M12 3.2C12.7 3.2 13.4 4 13.4 5.2" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
      <path d="M6.5 11C6.5 16.2 9.2 20 12 21C14.8 20 17.5 16.2 17.5 11H6.5Z" fill={`url(#${uid}-nut)`} />
      <path d="M5 10.5C5 7.4 8.1 5.4 12 5.4C15.9 5.4 19 7.4 19 10.5C19 11.3 18.2 11.8 17.3 11.8H6.7C5.8 11.8 5 11.3 5 10.5Z" fill={`url(#${uid}-cap)`} />
      <path d="M8.5 13.5C8.5 15.6 9.5 17.2 10.6 18" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.7" />
    </svg>
  )
}

export function FlipMotionIcon({ size = 15, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <path
        d="M4.5 10.5C5.4 6.5 9 4 13 4C16.7 4 19.7 6.3 20.6 9.6"
        stroke="#0EA5E9"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path d="M18.2 8.2L20.8 10L22 7" stroke="#0EA5E9" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M19.5 13.5C18.6 17.5 15 20 11 20C7.3 20 4.3 17.7 3.4 14.4"
        stroke="#8B5CF6"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path d="M5.8 15.8L3.2 14L2 17" stroke="#8B5CF6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.4" fill="#1CB0F6" />
    </svg>
  )
}

export type TrialIconKind = 'happy' | 'sleepy' | 'calm' | 'rush' | 'angry' | 'shy'

/**
 * Custom vector badges replacing raw emojis inside interactive warm-up choice tiles.
 */
export function TrialOptionIcon({ kind, size = 24 }: { kind: TrialIconKind; size?: number }) {
  const uid = useId().replace(/:/g, '')

  if (kind === 'happy') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`${uid}-h`} x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle cx="14" cy="14" r="11" fill={`url(#${uid}-h)`} stroke="#D97706" strokeWidth="1.2" />
        <circle cx="10.2" cy="11.5" r="1.4" fill="#451A03" />
        <circle cx="17.8" cy="11.5" r="1.4" fill="#451A03" />
        <path d="M9.6 15.8C10.8 18.2 17.2 18.2 18.4 15.8" stroke="#451A03" strokeWidth="2" strokeLinecap="round" />
        <circle cx="8" cy="14.5" r="1.5" fill="#FB7185" fillOpacity="0.45" />
        <circle cx="20" cy="14.5" r="1.5" fill="#FB7185" fillOpacity="0.45" />
      </svg>
    )
  }

  if (kind === 'sleepy') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`${uid}-s`} x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C7D2FE" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        <circle cx="14" cy="14" r="11" fill={`url(#${uid}-s)`} />
        <path
          d="M16.8 8.2C13.3 8.8 11.4 12.6 12.7 15.9C13.7 18.5 16.4 19.9 19.2 19.3C16.8 21.1 13.1 21 10.6 18.7C8 16.2 7.8 12 10.2 9.3C11.9 7.3 14.6 6.8 16.8 8.2Z"
          fill="#FFFFFF"
        />
        <circle cx="19.5" cy="9.5" r="1.3" fill="#FEF08A" />
      </svg>
    )
  }

  if (kind === 'calm') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`${uid}-c`} x1="4" y1="4" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <circle cx="14" cy="14" r="11" fill={`url(#${uid}-c)`} />
        <path d="M7.5 14C9.4 10.8 11.7 9.5 14 9.5C16.3 9.5 18.6 10.8 20.5 14C18.6 17.2 16.3 18.5 14 18.5C11.7 18.5 9.4 17.2 7.5 14Z" fill="#FFFFFF" />
        <circle cx="14" cy="14" r="2.7" fill="#065F46" />
        <circle cx="14.9" cy="13.1" r="0.9" fill="#FFFFFF" />
      </svg>
    )
  }

  if (kind === 'angry') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
        <circle cx="14" cy="14" r="11" fill="#FCA5A5" stroke="#EF4444" strokeWidth="1.2" />
        <path d="M9 10.5L12 12" stroke="#7F1D1D" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M19 10.5L16 12" stroke="#7F1D1D" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="10.5" cy="13.2" r="1.2" fill="#7F1D1D" />
        <circle cx="17.5" cy="13.2" r="1.2" fill="#7F1D1D" />
        <path d="M10.5 18.2C12 16.8 16 16.8 17.5 18.2" stroke="#7F1D1D" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    )
  }

  if (kind === 'shy') {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
        <circle cx="14" cy="14" r="11" fill="#DDD6FE" stroke="#8B5CF6" strokeWidth="1.2" />
        <path d="M8.5 13C9.6 11.4 11.6 11.4 12.6 13" stroke="#4C1D95" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M15.4 13C16.4 11.4 18.4 11.4 19.5 13" stroke="#4C1D95" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M11.5 17C12.8 18 15.2 18 16.5 17" stroke="#4C1D95" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    )
  }

  // rush
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className="shrink-0">
      <defs>
        <linearGradient id={`${uid}-r`} x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <circle cx="14" cy="14" r="11" fill={`url(#${uid}-r)`} />
      <path d="M15.2 7.2L9.5 14.8H13.8L12.7 20.8L18.5 13.2H14.2L15.2 7.2Z" fill="#FFFFFF" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Bespoke multi-layer gradient + specular highlight vector artworks for all 15 quests.
 */
export default function QuestGlyph({
  gameId,
  size = 'lg',
  framed = true,
  className = '',
}: {
  gameId: string
  size?: GlyphSize
  framed?: boolean
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const calmMode = useSensoryStore((s) => s.calmMode)
  const px = SIZE_PX[size]
  const frame = FRAME_THEME[gameId] || FRAME_THEME['bubble-hunt']

  const svgArt = (() => {
    switch (gameId) {
      case 'bubble-hunt':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <radialGradient id={`${uid}-b1`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#7DD3FC" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0.95" />
              </radialGradient>
              <radialGradient id={`${uid}-b2`} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#2563EB" />
              </radialGradient>
            </defs>
            <motion.circle
              cx="21"
              cy="26"
              r="13"
              fill={`url(#${uid}-b1)`}
              stroke="#0EA5E9"
              strokeWidth="1.5"
              animate={calmMode ? undefined : { y: [0, -1.6, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <path d="M13.5 22C14.5 18 17.5 15.8 21 15.6" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="34.5" cy="14.5" r="7" fill={`url(#${uid}-b2)`} stroke="#0284C7" strokeWidth="1.2" />
            <path d="M31.4 12.2C32 10.6 33.4 9.7 35 9.7" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="36" cy="33" r="4.8" fill={`url(#${uid}-b1)`} stroke="#38BDF8" strokeWidth="1.2" />
          </svg>
        )

      case 'follow-the-star':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-st`} x1="12" y1="8" x2="36" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
              <linearGradient id={`${uid}-arc`} x1="6" y1="36" x2="40" y2="12" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1CB0F6" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
            </defs>
            <path d="M8 34C14 38 30 35 39 20" stroke={`url(#${uid}-arc)`} strokeWidth="3.2" strokeLinecap="round" strokeDasharray="5 4" />
            <motion.path
              d="M24 9L27.9 17.2L37 18.4L30.3 24.8L32 33.8L24 29.4L16 33.8L17.7 24.8L11 18.4L20.1 17.2L24 9Z"
              fill={`url(#${uid}-st)`}
              stroke="#B45309"
              strokeWidth="1.5"
              strokeLinejoin="round"
              animate={calmMode ? undefined : { rotate: [-2, 3, -2], scale: [1, 1.04, 1] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '24px 23px' }}
            />
            <circle cx="24" cy="22" r="3" fill="#FEF9C3" fillOpacity="0.7" />
          </svg>
        )

      case 'pattern-trail':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-tr`} x1="8" y1="36" x2="38" y2="10" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1CB0F6" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
              <linearGradient id={`${uid}-pen`} x1="25" y1="8" x2="40" y2="23" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
            </defs>
            <path d="M9 34C14 21 21 34 27 21C29.5 15.5 34 14 38 14" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
            <motion.path
              d="M9 34C14 21 21 34 27 21C29.5 15.5 34 14 38 14"
              stroke={`url(#${uid}-tr)`}
              strokeWidth="4"
              strokeLinecap="round"
              initial={{ pathLength: 0.7 }}
              animate={calmMode ? { pathLength: 1 } : { pathLength: [0.45, 1, 0.45] }}
              transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
            />
            <circle cx="9" cy="34" r="3.8" fill="#1CB0F6" stroke="#FFFFFF" strokeWidth="1.5" />
            <path d="M29 19L37 11C38.2 9.8 40 9.8 41 10.8C42 11.8 42 13.6 40.8 14.8L32.8 22.8L27.2 24.4L29 19Z" fill={`url(#${uid}-pen)`} stroke="#FFFFFF" strokeWidth="1.3" />
          </svg>
        )

      case 'emotion-mirror':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-mr`} x1="12" y1="6" x2="36" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E9D5FF" />
                <stop offset="50%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#7C3AED" />
              </linearGradient>
              <linearGradient id={`${uid}-gl`} x1="15" y1="10" x2="33" y2="31" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#DDD6FE" />
              </linearGradient>
            </defs>
            <rect x="21" y="32" width="6" height="10" rx="3" fill="#7C3AED" />
            <rect x="15" y="40" width="18" height="3.5" rx="1.75" fill="#6D28D9" />
            <ellipse cx="24" cy="21" rx="13" ry="15" fill={`url(#${uid}-mr)`} />
            <ellipse cx="24" cy="21" rx="9.5" ry="11.6" fill={`url(#${uid}-gl)`} />
            <path d="M17.5 14L27 11.5L19 25L16.5 22Z" fill="#FFFFFF" fillOpacity="0.65" />
            <circle cx="20.6" cy="18.6" r="1.4" fill="#5B21B6" />
            <circle cx="27.4" cy="18.6" r="1.4" fill="#5B21B6" />
            <path d="M19.8 23C21.1 25.2 26.9 25.2 28.2 23" stroke="#5B21B6" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
        )

      case 'body-says-it':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-bd`} x1="16" y1="8" x2="32" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#818CF8" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
            </defs>
            <circle cx="24" cy="24" r="17" stroke="#A5B4FC" strokeWidth="1.8" strokeDasharray="4 4" />
            <circle cx="24" cy="12" r="4.6" fill={`url(#${uid}-bd)`} />
            <path d="M11 19.5C15 16.5 19.5 18 24 18C28.5 18 33 15.5 37 12.5" stroke="#4F46E5" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M24 18V30" stroke="#4F46E5" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M24 29L18 39" stroke="#6366F1" strokeWidth="3.8" strokeLinecap="round" />
            <path d="M24 29L30 39" stroke="#6366F1" strokeWidth="3.8" strokeLinecap="round" />
            <circle cx="37" cy="12.5" r="2.6" fill="#22C55E" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
        )

      case 'object-quest':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-sc`} x1="8" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>
            </defs>
            <path d="M9 15V10C9 9.4 9.4 9 10 9H15M33 9H38C38.6 9 39 9.4 39 10V15M39 33V38C39 38.6 38.6 39 38 39H33M15 39H10C9.4 39 9 38.6 9 38V33" stroke="#7C3AED" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="22.5" cy="22.5" r="9" fill="#F5F3FF" stroke={`url(#${uid}-sc)`} strokeWidth="3.2" />
            <path d="M29.2 29.2L35.5 35.5" stroke="#6D28D9" strokeWidth="4" strokeLinecap="round" />
            <polygon points="22.5,17 27,20 27,25 22.5,28 18,25 18,20" fill="#0EA5E9" fillOpacity="0.82" />
          </svg>
        )

      case 'talk-and-build':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-mc`} x1="14" y1="8" x2="30" y2="30" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
            </defs>
            <rect x="16" y="9" width="12" height="19" rx="6" fill={`url(#${uid}-mc)`} />
            <path d="M11.5 23C11.5 28.8 16.2 33 22 33C27.8 33 32.5 28.8 32.5 23" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M22 33V39M16.5 39H27.5" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
            <motion.path
              d="M35.5 16.5C37.8 19 37.8 25 35.5 27.5"
              stroke="#58CC02"
              strokeWidth="2.6"
              strokeLinecap="round"
              animate={calmMode ? undefined : { opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            />
            <motion.path
              d="M39.5 13C42.8 17.5 42.8 26.5 39.5 31"
              stroke="#1CB0F6"
              strokeWidth="2.6"
              strokeLinecap="round"
              animate={calmMode ? undefined : { opacity: [0.3, 0.95, 0.3] }}
              transition={{ duration: 1.6, delay: 0.35, repeat: Infinity }}
            />
          </svg>
        )

      case 'describe-the-scene':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-ds`} x1="8" y1="10" x2="40" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB923C" />
                <stop offset="100%" stopColor="#E11D48" />
              </linearGradient>
            </defs>
            <rect x="7" y="13" width="34" height="25" rx="6" fill={`url(#${uid}-ds)`} />
            <rect x="10" y="19" width="28" height="16" rx="3" fill="#FFFBEB" fillOpacity="0.95" />
            <path d="M9 13L13 8H19L15 13M21 13L25 8H31L27 13" fill="#FDE047" />
            <polygon points="21,22 29,27 21,32" fill="#EA580C" />
          </svg>
        )

      case 'object-quest-see-say':
      case 'object-quest-3':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-ss`} x1="8" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
            </defs>
            <circle cx="21" cy="21" r="11" fill="#ECFDF5" stroke={`url(#${uid}-ss)`} strokeWidth="3.2" />
            <path d="M29 29L37 37" stroke="#059669" strokeWidth="4.2" strokeLinecap="round" />
            <rect x="15.5" y="18" width="2.6" height="6" rx="1.3" fill="#F59E0B" />
            <rect x="19.7" y="14.5" width="2.6" height="13" rx="1.3" fill="#10B981" />
            <rect x="23.9" y="17" width="2.6" height="8" rx="1.3" fill="#0284C7" />
          </svg>
        )

      case 'look-point-share':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-lp`} x1="10" y1="10" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#58CC02" />
                <stop offset="100%" stopColor="#14B8A6" />
              </linearGradient>
            </defs>
            <circle cx="30" cy="18" r="11" stroke="#34D399" strokeWidth="2.4" fill="#ECFDF5" />
            <circle cx="30" cy="18" r="5.5" fill={`url(#${uid}-lp)`} />
            <path
              d="M11 33L26 22L22.5 34.5L18.5 29.5L11 33Z"
              fill="#0284C7"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        )

      case 'my-turn-your-turn':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <rect x="14" y="6" width="20" height="36" rx="10" fill="#1E293B" />
            <rect x="15" y="7" width="18" height="34" rx="9" stroke="#64748B" strokeWidth="1.4" />
            <circle cx="24" cy="16" r="5.5" fill="#F43F5E" />
            <circle cx="22.5" cy="14.5" r="1.5" fill="#FFE4E6" />
            <motion.circle
              cx="24"
              cy="31"
              r="5.5"
              fill="#22C55E"
              animate={calmMode ? undefined : { scale: [1, 1.12, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '24px 31px' }}
            />
            <circle cx="22.5" cy="29.5" r="1.5" fill="#DCFCE7" />
          </svg>
        )

      case 'copy-my-move':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-cm1`} x1="8" y1="10" x2="24" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1CB0F6" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
              <linearGradient id={`${uid}-cm2`} x1="24" y1="10" x2="40" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#58CC02" />
                <stop offset="100%" stopColor="#16A34A" />
              </linearGradient>
            </defs>
            <line x1="24" y1="9" x2="24" y2="39" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="3 3" />
            <path d="M18 13L10 24L18 35" stroke={`url(#${uid}-cm1)`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M30 13L38 24L30 35" stroke={`url(#${uid}-cm2)`} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="24" cy="24" r="4" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.5" />
          </svg>
        )

      case 'school-day-simulator':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-scb`} x1="10" y1="16" x2="38" y2="40" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
              <linearGradient id={`${uid}-rf`} x1="12" y1="8" x2="36" y2="20" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#14B8A6" />
                <stop offset="100%" stopColor="#0F766E" />
              </linearGradient>
            </defs>
            <rect x="8" y="21" width="32" height="19" rx="3" fill={`url(#${uid}-scb)`} />
            <path d="M6 22L24 10L42 22H6Z" fill={`url(#${uid}-rf)`} stroke="#0F766E" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M20 40V30C20 27.8 21.8 26 24 26C26.2 26 28 27.8 28 30V40H20Z" fill="#0284C7" />
            <circle cx="24" cy="18.5" r="3" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.2" />
            <path d="M24 6V10M24 6L30 7.8L24 9.5" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" fill="#EF4444" />
          </svg>
        )

      case 'community-travel-simulator':
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-bs`} x1="8" y1="10" x2="40" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2DD4BF" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
            </defs>
            <rect x="9" y="10" width="30" height="26" rx="7" fill={`url(#${uid}-bs)`} />
            <rect x="12" y="14" width="24" height="11" rx="3" fill="#E0F2FE" />
            <circle cx="15" cy="30" r="2.2" fill="#FEF08A" />
            <circle cx="33" cy="30" r="2.2" fill="#FEF08A" />
            <rect x="13" y="36" width="5" height="4.5" rx="2" fill="#1E293B" />
            <rect x="30" y="36" width="5" height="4.5" rx="2" fill="#1E293B" />
            <line x1="18" y1="12" x2="30" y2="12" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )

      case 'shopping-adventure':
      default:
        return (
          <svg viewBox="0 0 48 48" fill="none" className="w-3/4 h-3/4">
            <defs>
              <linearGradient id={`${uid}-sh`} x1="10" y1="18" x2="38" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#0D9488" />
              </linearGradient>
            </defs>
            <circle cx="20" cy="18" r="4.5" fill="#EF4444" />
            <circle cx="28.5" cy="17.5" r="4" fill="#F59E0B" />
            <circle cx="24.5" cy="14" r="3.6" fill="#58CC02" />
            <path d="M9 21H39L35.5 34.5C35.1 36 33.7 37 32.1 37H15.9C14.3 37 12.9 36 12.5 34.5L9 21Z" fill={`url(#${uid}-sh)`} stroke="#FFFFFF" strokeWidth="1.5" />
            <path d="M16 21L20 11M32 21L28 11" stroke="#0F766E" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="17" cy="40.5" r="2.6" fill="#0F172A" />
            <circle cx="31" cy="40.5" r="2.6" fill="#0F172A" />
          </svg>
        )
    }
  })()

  if (!framed) {
    return (
      <div
        className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
        style={{ width: px, height: px }}
      >
        {svgArt}
      </div>
    )
  }

  return (
    <motion.div
      whileHover={calmMode ? undefined : { scale: 1.07, rotate: -2 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      className={`relative rounded-2xl border bg-gradient-to-br ${frame.bg} ${frame.border} ${frame.shadow} flex items-center justify-center shrink-0 select-none overflow-hidden ${className}`}
      style={{ width: px, height: px }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-1 top-1 h-1/3 rounded-t-xl bg-gradient-to-b from-white/75 to-transparent"
      />
      {svgArt}
    </motion.div>
  )
}

export function CelebrationBadgeIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-cb`} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path d="M5 19L9 8L16 15L5 19Z" fill={`url(#${uid}-cb)`} />
      <circle cx="16.5" cy="6.5" r="2.1" fill="#1CB0F6" />
      <circle cx="20" cy="11.5" r="1.6" fill="#58CC02" />
      <path d="M12.5 3.5V6.5M11 5H14" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function BoltSparkIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-bs`} x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path d="M13.5 2.5L5.5 13H12L10.5 21.5L18.5 11H12L13.5 2.5Z" fill={`url(#${uid}-bs)`} stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

export function TreasureChestIcon({ size = 20, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-tc`} x1="3" y1="5" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <rect x="3" y="8" width="18" height="12" rx="3.5" fill={`url(#${uid}-tc)`} stroke="#78350F" strokeWidth="1.2" />
      <path d="M3 11.5H21" stroke="#FDE047" strokeWidth="2.2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1.5" fill="#FEF08A" stroke="#92400E" strokeWidth="1.1" />
      <circle cx="12" cy="12" r="1" fill="#78350F" />
    </svg>
  )
}

export function CalmLeafIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-cl`} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <path d="M5 19C5 10.5 11.5 5 19.5 4.5C19 12.5 13.5 19 5 19Z" fill={`url(#${uid}-cl)`} />
      <path d="M5 19C8.5 15.5 12 12 16 9" stroke="#ECFDF5" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function StreakFlameIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${uid}-sf`} x1="7" y1="2" x2="17" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#FF9600" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path d="M12.5 2.5C13.5 6 16.5 8 17.5 11.5C18.5 15 16.5 20.5 12 20.5C7.5 20.5 5.5 16.5 6.8 12.2C7.4 10.2 9 8.8 9.2 6.8C10.5 7.4 11.5 5.2 12.5 2.5Z" fill={`url(#${uid}-sf)`} />
      <path d="M12 13C13.4 14.5 13.8 17 12 18.2C10.2 17 10.6 14.5 12 13Z" fill="#FEF9C3" />
    </svg>
  )
}

