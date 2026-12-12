import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { playTapSound } from '../utils/soundFx'

export interface SlideDrawerProps {
  open: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  icon?: React.ReactNode
  side?: 'right' | 'left'
  widthClass?: string
  children: React.ReactNode
}

export default function SlideDrawer({
  open,
  onClose,
  title,
  subtitle,
  icon,
  side = 'right',
  widthClass = 'max-w-lg',
  children,
}: SlideDrawerProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTapSound()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const initialX = side === 'right' ? '100%' : '-100%'

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex overflow-hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              playTapSound()
              onClose()
            }}
            className="fixed inset-0 bg-sky-900/25 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: initialX, opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: initialX, opacity: 0.8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className={`relative z-10 flex flex-col w-full ${widthClass} bg-white/92 backdrop-blur-2xl h-full shadow-2xl border-white/90 ${
              side === 'right' ? 'ml-auto border-l-2 rounded-l-3xl' : 'mr-auto border-r-2 rounded-r-3xl'
            }`}
          >
            <div className="px-6 py-5 border-b border-slate-200/70 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50/80 to-white/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {icon && (
                  <div className="w-11 h-11 rounded-2xl glass-pill flex items-center justify-center text-2xl shrink-0">
                    {icon}
                  </div>
                )}
                <div className="min-w-0">
                  {title && (
                    <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900 truncate">
                      {title}
                    </h3>
                  )}
                  {subtitle && (
                    <p className="text-xs font-medium text-slate-500 truncate mt-0.5">{subtitle}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  onClose()
                }}
                aria-label="Close panel"
                className="w-9 h-9 rounded-xl glass-pill hover:bg-white text-slate-600 hover:text-slate-900 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
