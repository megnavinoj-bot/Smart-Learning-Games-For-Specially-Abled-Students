import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const CONFETTI_COLORS = [
  '#58CC02', // Green
  '#1CB0F6', // Sky
  '#FF9600', // Orange
  '#CE82FF', // Purple
  '#FF4B4B', // Coral
  '#FACC15', // Sunshine
]

interface ConfettiBurstProps {
  active: boolean
  count?: number
}

export default function ConfettiBurst({ active, count = 28 }: ConfettiBurstProps) {
  const pieces = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2
      const distance = 90 + (i % 5) * 38
      return {
        id: i,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance - 40,
        rotate: (i * 67) % 360,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 8 + (i % 4) * 3,
        isCircle: i % 3 === 0,
      }
    })
  }, [count])

  return (
    <AnimatePresence>
      {active && (
        <div
          className="fixed inset-0 pointer-events-none z-[100] flex items-center justify-center overflow-hidden"
          aria-hidden="true"
        >
          {pieces.map((p) => (
            <motion.div
              key={p.id}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 1, rotate: 0 }}
              animate={{
                x: p.dx,
                y: p.dy + 120,
                scale: [0.6, 1.2, 0.7],
                opacity: [1, 1, 0],
                rotate: p.rotate + 240,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                width: p.size,
                height: p.isCircle ? p.size : p.size * 0.6,
                backgroundColor: p.color,
                borderRadius: p.isCircle ? '9999px' : '3px',
                boxShadow: `0 2px 6px ${p.color}55`,
              }}
            />
          ))}
        </div>
      )}
    </AnimatePresence>
  )
}
