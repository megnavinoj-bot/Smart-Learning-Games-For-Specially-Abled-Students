import { type ReactNode, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion'
import { useSensoryStore } from '../store/sensoryStore'
import { playFilterSelectSound, playTapSound } from '../utils/soundFx'

/**
 * Interactive 3D perspective glass container that tracks cursor position
 * without triggering React re-renders (pure MotionValues + spring physics).
 */
export function TiltCard3D({
  children,
  className = '',
  intensity = 7,
  onClick,
  glowColor = 'rgba(28, 176, 246, 0.16)',
}: {
  children: ReactNode
  className?: string
  intensity?: number
  onClick?: () => void
  glowColor?: string
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const ref = useRef<HTMLDivElement>(null)

  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const spotX = useMotionValue(50)
  const spotY = useMotionValue(50)

  const rotateX = useSpring(rx, { stiffness: 260, damping: 24, mass: 0.6 })
  const rotateY = useSpring(ry, { stiffness: 260, damping: 24, mass: 0.6 })
  const spotlight = useMotionTemplate`radial-gradient(320px circle at ${spotX}% ${spotY}%, ${glowColor}, transparent 70%)`

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (calmMode || e.pointerType === 'touch' || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    rx.set((0.5 - py) * intensity)
    ry.set((px - 0.5) * intensity)
    spotX.set(px * 100)
    spotY.set(py * 100)
  }

  const handlePointerLeave = () => {
    rx.set(0)
    ry.set(0)
    spotX.set(50)
    spotY.set(50)
  }

  return (
    <div style={{ perspective: '1100px' }} className="h-full">
      <motion.div
        ref={ref}
        onClick={onClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          calmMode
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        whileHover={calmMode ? undefined : { y: -4 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className={`group relative rounded-[26px] glass-surface-elevated overflow-hidden ${className}`}
      >
        {!calmMode && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            style={{ background: spotlight }}
          />
        )}
        <div className="relative z-10 h-full">{children}</div>
      </motion.div>
    </div>
  )
}

export type GlassVariant = 'frosted' | 'green' | 'blue' | 'amber' | 'purple'

const GLASS_VARIANT_CLASSES: Record<GlassVariant, string> = {
  frosted: 'glass-btn-frosted',
  green: 'glass-btn-green',
  blue: 'glass-btn-blue',
  amber: 'glass-btn-amber',
  purple: 'glass-btn-purple',
}

/**
 * Signature translucent 3D liquid-glass CTA button with physical press depth.
 */
export function GlassButton3D({
  children,
  variant = 'frosted',
  className = '',
  onClick,
  type = 'button',
  disabled = false,
  title,
}: {
  children: ReactNode
  variant?: GlassVariant
  className?: string
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      title={title}
      onClick={(e) => {
        if (!disabled) playTapSound()
        onClick?.(e)
      }}
      className={`glass-btn-3d ${GLASS_VARIANT_CLASSES[variant]} disabled:opacity-55 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  )
}

export function GlassLink3D({
  to,
  children,
  variant = 'green',
  className = '',
  onClick,
}: {
  to: string
  children: ReactNode
  variant?: GlassVariant
  className?: string
  onClick?: () => void
}) {
  return (
    <Link
      to={to}
      onClick={() => {
        playTapSound()
        onClick?.()
      }}
      className={`glass-btn-3d ${GLASS_VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </Link>
  )
}

export interface DockTabItem<T extends string> {
  id: T
  label: string
  icon?: ReactNode
  badge?: number
  dot?: boolean
}

/**
 * Floating translucent glass segmented page/workspace selector with spring-animated indicator.
 */
export function FloatingPageDock<T extends string>({
  items,
  activeId,
  onChange,
  layoutId = 'floating-dock-pill',
  className = '',
}: {
  items: DockTabItem<T>[]
  activeId: T
  onChange: (id: T) => void
  layoutId?: string
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={`glass-dock inline-flex items-center gap-1 overflow-x-auto max-w-full ${className}`}
    >
      {items.map((item) => {
        const isActive = activeId === item.id
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => {
              playFilterSelectSound()
              onChange(item.id)
            }}
            className={`relative px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 shrink-0 ${
              isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 bg-white/95 rounded-2xl border border-slate-200/80 shadow-[0_3px_10px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)]"
              />
            )}
            {item.icon && (
              <span className={`relative z-10 flex items-center ${isActive ? 'text-[#1CB0F6]' : 'text-slate-400'}`}>
                {item.icon}
              </span>
            )}
            <span className="relative z-10 font-[var(--font-display)] font-semibold tracking-tight">
              {item.label}
            </span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className="relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FF9600] text-white tabular-nums leading-none">
                {item.badge}
              </span>
            )}
            {item.dot && (
              <span className="relative z-10 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Subtle hardware-composited ambient daylight blobs that rest calm in Sensory Calm Mode.
 */
export function AmbientAuroraBg() {
  const calmMode = useSensoryStore((s) => s.calmMode)
  if (calmMode) return null

  return (
    <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      <div
        className="absolute -top-40 -left-32 w-[480px] h-[480px] rounded-full blur-3xl opacity-45 animate-aurora"
        style={{ background: 'radial-gradient(circle, rgba(48, 187, 250, 0.24), transparent 70%)' }}
      />
      <div
        className="absolute top-1/4 -right-36 w-[520px] h-[520px] rounded-full blur-3xl opacity-38 animate-aurora"
        style={{
          background: 'radial-gradient(circle, rgba(48, 187, 250, 0.18), transparent 70%)',
          animationDelay: '4s',
        }}
      />
      <div
        className="absolute -bottom-36 left-1/3 w-[440px] h-[440px] rounded-full blur-3xl opacity-32 animate-aurora"
        style={{
          background: 'radial-gradient(circle, rgba(14, 165, 233, 0.15), transparent 70%)',
          animationDelay: '8s',
        }}
      />
    </div>
  )
}

/**
 * Cursor-tracking frosted glass card with subtle refractive radial spotlight.
 * Uses pure MotionValues so hovering creates zero React re-renders.
 */
export function SpotlightGlassCard({
  children,
  className = '',
  glowColor = 'rgba(28, 176, 246, 0.14)',
  onClick,
}: {
  children: ReactNode
  className?: string
  glowColor?: string
  onClick?: () => void
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const ref = useRef<HTMLDivElement>(null)
  const spotX = useMotionValue(50)
  const spotY = useMotionValue(50)
  const spotlight = useMotionTemplate`radial-gradient(260px circle at ${spotX}% ${spotY}%, ${glowColor}, transparent 72%)`

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (calmMode || e.pointerType === 'touch' || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    spotX.set(((e.clientX - rect.left) / rect.width) * 100)
    spotY.set(((e.clientY - rect.top) / rect.height) * 100)
  }

  return (
    <div
      ref={ref}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      className={`group relative rounded-[24px] glass-surface-elevated overflow-hidden transition-transform duration-200 ${
        calmMode ? '' : 'hover:-translate-y-0.5'
      } ${className}`}
    >
      {!calmMode && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          style={{ background: spotlight }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}

/**
 * Hardware-composited scroll entrance wrapper; automatically static in Calm Mode.
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 16,
  className = '',
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  if (calmMode) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.44, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/**
 * Smooth spring-interpolated counter for stats, XP, stars, and KPI tiles.
 */
export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
}: {
  value: number
  prefix?: string
  suffix?: string
  decimals?: number
  className?: string
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const spanRef = useRef<HTMLSpanElement>(null)
  const mv = useMotionValue(calmMode ? value : 0)
  const spring = useSpring(mv, { stiffness: 120, damping: 22, mass: 0.7 })

  useEffect(() => {
    if (calmMode) {
      mv.jump(value)
      if (spanRef.current) {
        spanRef.current.textContent = `${prefix}${value.toFixed(decimals)}${suffix}`
      }
      return
    }
    mv.set(value)
  }, [value, calmMode, mv, prefix, suffix, decimals])

  useEffect(() => {
    const unsubscribe = spring.on('change', (latest) => {
      if (spanRef.current) {
        const formatted = decimals > 0 ? latest.toFixed(decimals) : Math.round(latest).toString()
        spanRef.current.textContent = `${prefix}${formatted}${suffix}`
      }
    })
    return () => unsubscribe()
  }, [spring, prefix, suffix, decimals])

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {prefix}
      {calmMode ? value.toFixed(decimals) : (0).toFixed(decimals)}
      {suffix}
    </span>
  )
}

/**
 * Smooth spring-animated SVG circular mastery ring.
 */
export function RadialProgressRing({
  percent,
  size = 64,
  strokeWidth = 6,
  colorHex = '#58CC02',
  trackHex = 'rgba(226, 232, 240, 0.8)',
  children,
}: {
  percent: number
  size?: number
  strokeWidth?: number
  colorHex?: string
  trackHex?: string
  children?: ReactNode
}) {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const clamped = Math.max(0, Math.min(100, percent))
  const r = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * r
  const targetOffset = circumference * (1 - clamped / 100)

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackHex}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colorHex}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: calmMode ? targetOffset : circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={calmMode ? { duration: 0 } : { type: 'spring', stiffness: 110, damping: 20 }}
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  )
}
