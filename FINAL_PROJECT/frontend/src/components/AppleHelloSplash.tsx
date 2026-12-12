import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { getAccountProfileKey, useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import { playSuccessChime } from '../utils/soundFx'

const SPLASH_DURATION_MS = 6000

export default function AppleHelloSplash() {
  const { isLoggedIn, pendingGreeting, dismissGreeting, role, name, userId, childId, username, profiles } =
    useAuthStore()
  const calmMode = useSensoryStore((s) => s.calmMode)

  const accountKey = getAccountProfileKey(role, userId, childId, username)
  const profile = profiles[accountKey] || {}
  const displayName = (profile.displayName || name || 'Friend').trim()

  useEffect(() => {
    if (!isLoggedIn || !pendingGreeting) return
    playSuccessChime()

    const timer = window.setTimeout(() => {
      dismissGreeting()
    }, SPLASH_DURATION_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isLoggedIn, pendingGreeting, dismissGreeting])

  const showSplash = Boolean(isLoggedIn && pendingGreeting)

  return (
    <AnimatePresence>
      {showSplash && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={
            calmMode
              ? { opacity: 0, transition: { duration: 0.45, ease: 'easeOut' } }
              : { opacity: 0, scale: 1.02, filter: 'blur(8px)', transition: { duration: 0.72, ease: [0.22, 1, 0.36, 1] } }
          }
          transition={{ duration: calmMode ? 0.3 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] bg-[#FBFBFD] flex items-center justify-center p-8 select-none overflow-hidden"
          aria-live="polite"
        >
          {/* Ultra-Subtle Pearl Ambient Luminance (Zero Clutter) */}
          {!calmMode && (
            <div aria-hidden className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <motion.div
                initial={{ scale: 0.78, opacity: 0 }}
                animate={{ scale: [0.85, 1.08, 1.02], opacity: [0, 0.65, 0.5] }}
                transition={{ duration: 5.2, ease: 'easeInOut' }}
                className="w-[620px] h-[620px] rounded-full blur-3xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(28,176,246,0.14) 0%, rgba(16,185,129,0.09) 42%, rgba(245,158,11,0.08) 70%, transparent 100%)',
                }}
              />
            </div>
          )}

          {/* Strictly Centered Typographic Composition: Only "hello" & Name */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-4xl w-full">
            {/* Calligraphic "hello" Script Sweep */}
            <motion.div
              initial={
                calmMode
                  ? { opacity: 0 }
                  : { opacity: 0.15, clipPath: 'inset(0 100% 0 0)', y: 12, scale: 0.97 }
              }
              animate={
                calmMode
                  ? { opacity: 1 }
                  : { opacity: 1, clipPath: 'inset(0 0% 0 0)', y: 0, scale: 1 }
              }
              transition={
                calmMode
                  ? { duration: 0.6, ease: 'easeOut' }
                  : {
                      clipPath: { duration: 2.0, delay: 0.25, ease: [0.22, 1, 0.36, 1] },
                      y: { duration: 1.5, delay: 0.25, ease: [0.22, 1, 0.36, 1] },
                      scale: { duration: 2.2, delay: 0.25, ease: [0.22, 1, 0.36, 1] },
                      opacity: { duration: 0.4, delay: 0.25 },
                    }
              }
              className="px-10 py-3"
            >
              <span
                className="block leading-[1.08] tracking-normal font-normal text-transparent bg-clip-text"
                style={{
                  fontFamily: '"Sacramento", "Cormorant Garamond", Georgia, serif',
                  fontSize: 'clamp(5.25rem, 13.5vw, 10.25rem)',
                  backgroundImage:
                    'linear-gradient(125deg, #0369A1 0%, #0284C7 45%, #30BBFA 78%, #0284C7 100%)',
                  WebkitBackgroundClip: 'text',
                }}
              >
                hello
              </span>
            </motion.div>

            {/* User Name Only — Editorial Focus Dissolve */}
            <motion.h1
              initial={
                calmMode
                  ? { opacity: 0 }
                  : { opacity: 0, y: 18, filter: 'blur(12px)' }
              }
              animate={
                calmMode
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, filter: 'blur(0px)' }
              }
              transition={
                calmMode
                  ? { delay: 0.6, duration: 0.6 }
                  : { delay: 2.05, duration: 1.15, ease: [0.22, 1, 0.36, 1] }
              }
              className="mt-1 font-medium text-[#1D1D1F] tracking-[-0.03em] leading-tight text-balance"
              style={{
                fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
                fontSize: 'clamp(1.75rem, 3.8vw, 3.15rem)',
              }}
            >
              {displayName}
            </motion.h1>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
