import { motion } from 'framer-motion'

export type MascotMood =
  | 'happy'
  | 'cheering'
  | 'thinking'
  | 'excited'
  | 'calm'
  | 'walking'
  | 'hiding'
  | 'guiding'
export type MascotSize = 'sm' | 'md' | 'lg' | 'xl'

interface NutmegMascotProps {
  mood?: MascotMood
  size?: MascotSize
  flipX?: boolean
  className?: string
  onClick?: () => void
  interactive?: boolean
}

const SIZE_MAP: Record<MascotSize, number> = {
  sm: 44,
  md: 72,
  lg: 112,
  xl: 156,
}

export default function NutmegMascot({
  mood = 'happy',
  size = 'lg',
  flipX = false,
  className = '',
  onClick,
  interactive = true,
}: NutmegMascotProps) {
  const px = SIZE_MAP[size]
  const isCheering = mood === 'cheering' || mood === 'excited'
  const isThinking = mood === 'thinking'
  const isCalm = mood === 'calm'
  const isWalking = mood === 'walking'
  const isHiding = mood === 'hiding'
  const isGuiding = mood === 'guiding'

  return (
    <motion.div
      onClick={onClick}
      animate={
        isCheering
          ? { y: [0, -10, 0], rotate: [0, -3, 3, 0] }
          : isWalking
          ? { y: [0, -5, 0, -5, 0], rotate: [-2.5, 2, -2.5, 2, -2.5] }
          : isHiding
          ? { y: [6, 9, 6] }
          : isGuiding
          ? { y: [0, -6, 0], rotate: [-2, 1, -2] }
          : isCalm
          ? { y: [0, -3, 0] }
          : { y: [0, -6, 0] }
      }
      transition={{
        duration: isCheering ? 1.4 : isWalking ? 0.65 : isCalm ? 4 : 2.8,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      whileHover={interactive ? { scale: 1.08, rotate: 2 } : undefined}
      whileTap={interactive ? { scale: 0.94, y: 2 } : undefined}
      className={`inline-flex items-center justify-center select-none ${
        interactive ? 'cursor-pointer' : ''
      } ${className}`}
      style={{ width: px, height: px }}
      role={interactive ? 'button' : 'img'}
      aria-label="Nutmeg the Squirrel Companion"
    >
      <svg
        viewBox="0 0 160 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-[0_10px_14px_rgba(245,158,11,0.22)]"
        style={{ transform: flipX ? 'scaleX(-1)' : undefined, transition: 'transform 0.25s ease' }}
      >
        {/* Fluffy Curling Squirrel Tail */}
        <motion.path
          d="M114 128 C148 122, 155 76, 134 52 C121 37, 102 46, 108 66 C113 82, 127 72, 122 92 C118 106, 104 110, 102 120 Z"
          fill="#EA580C"
          stroke="#9A3412"
          strokeWidth="3.5"
          strokeLinecap="round"
          animate={
            isCheering || isWalking
              ? { rotate: [-5, 7, -5] }
              : isHiding
              ? { rotate: [-1, 1, -1] }
              : { rotate: [-1.5, 2.5, -1.5] }
          }
          transition={{ duration: isCheering || isWalking ? 0.65 : 2.6, repeat: Infinity }}
          style={{ transformOrigin: '108px 118px' }}
        />
        <path
          d="M132 62 C142 74, 140 96, 126 108"
          stroke="#FED7AA"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* Cute Stepping Feet when Walking */}
        {isWalking && (
          <>
            <motion.ellipse
              cx="58"
              cy="146"
              rx="11"
              ry="6"
              fill="#EA580C"
              stroke="#9A3412"
              strokeWidth="2.8"
              animate={{ x: [-4, 5, -4], y: [0, -4, 0] }}
              transition={{ duration: 0.48, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.ellipse
              cx="94"
              cy="146"
              rx="11"
              ry="6"
              fill="#EA580C"
              stroke="#9A3412"
              strokeWidth="2.8"
              animate={{ x: [5, -4, 5], y: [-4, 0, -4] }}
              transition={{ duration: 0.48, repeat: Infinity, ease: 'easeInOut' }}
            />
          </>
        )}

        {/* Body */}
        <motion.g
          animate={isHiding ? { y: 18 } : { y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
        <ellipse
          cx="76"
          cy="115"
          rx="36"
          ry="30"
          fill="#F97316"
          stroke="#9A3412"
          strokeWidth="3.5"
        />
        {/* Cozy Cream Belly */}
        <ellipse cx="76" cy="119" rx="22" ry="20" fill="#FFFBEB" />

        {/* Acorn Badge on Chest */}
        <circle cx="76" cy="117" r="9" fill="#58CC02" stroke="#15803D" strokeWidth="2.5" />
        <path
          d="M72 117 L75 120 L81 113.5"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ears with Tufts */}
        <motion.g
          animate={isWalking || isGuiding ? { rotate: [-2, 3, -2] } : undefined}
          transition={{ duration: 1.1, repeat: Infinity }}
          style={{ transformOrigin: '76px 40px' }}
        >
        <path
          d="M42 48 L30 18 C43 22, 54 30, 58 40 Z"
          fill="#EA580C"
          stroke="#9A3412"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path d="M43 42 L36 25 L52 36 Z" fill="#FED7AA" />
        <path
          d="M110 48 L122 18 C109 22, 98 30, 94 40 Z"
          fill="#EA580C"
          stroke="#9A3412"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path d="M109 42 L116 25 L100 36 Z" fill="#FED7AA" />
        </motion.g>

        {/* Head */}
        <ellipse
          cx="76"
          cy="64"
          rx="41"
          ry="34"
          fill="#FB923C"
          stroke="#9A3412"
          strokeWidth="3.5"
        />

        {/* Facial Cream Mask */}
        <path
          d="M40 68 C40 49, 58 44, 76 54 C94 44, 112 49, 112 68 C112 85, 96 95, 76 95 C56 95, 40 85, 40 68 Z"
          fill="#FFFBEB"
        />

        {/* Forehead Tuft */}
        <path
          d="M68 31 C73 20, 82 22, 84 31"
          stroke="#9A3412"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="#FB923C"
        />

        {/* Eyes */}
        {isCheering ? (
          <>
            <path
              d="M52 62 Q58 54 64 62"
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M88 62 Q94 54 100 62"
              stroke="#1E293B"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          </>
        ) : (
          <motion.g
            animate={
              isHiding
                ? { scaleY: [1, 0.25, 0.25, 1], y: [2, 2, 2, 2] }
                : { scaleY: [1, 1, 0.1, 1, 1] }
            }
            transition={{ duration: isHiding ? 3.2 : 4.2, repeat: Infinity, times: [0, 0.46, 0.49, 0.52, 1] }}
            style={{ transformOrigin: '76px 61px' }}
          >
            {/* Left Eye */}
            <circle cx="58" cy="61" r="7.5" fill="#1E293B" />
            <circle cx="60.5" cy="58.5" r="2.6" fill="#FFFFFF" />
            <circle cx="56" cy="63" r="1.2" fill="#FFFFFF" opacity="0.7" />
            {/* Right Eye */}
            <circle cx="94" cy="61" r="7.5" fill="#1E293B" />
            <circle cx="96.5" cy="58.5" r="2.6" fill="#FFFFFF" />
            <circle cx="92" cy="63" r="1.2" fill="#FFFFFF" opacity="0.7" />
          </motion.g>
        )}

        {/* Thinking Brow */}
        {isThinking && (
          <>
            <path d="M50 49 Q58 46 65 50" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" />
            <path d="M87 51 Q95 45 103 48" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" />
          </>
        )}

        {/* Rosy Cheeks */}
        <ellipse cx="47" cy="73" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.85" />
        <ellipse cx="105" cy="73" rx="6.5" ry="4" fill="#FDA4AF" opacity="0.85" />

        {/* Cute Nose */}
        <ellipse cx="76" cy="71" rx="5.5" ry="4" fill="#7C2D12" />
        <ellipse cx="74.5" cy="69.8" rx="1.8" ry="1" fill="#FDBA74" opacity="0.8" />

        {/* Expressive Smile */}
        {isCheering ? (
          <path
            d="M66 79 Q76 92 86 79 Z"
            fill="#F43F5E"
            stroke="#7C2D12"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
        ) : isThinking || isHiding ? (
          <circle cx="77" cy="81" r="3" fill="#7C2D12" />
        ) : (
          <path
            d="M67 79 Q76 87 85 79"
            stroke="#7C2D12"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* Left Paw */}
        <motion.ellipse
          cx="43"
          cy="115"
          rx="10"
          ry="7.5"
          transform="rotate(-18 43 115)"
          fill="#FB923C"
          stroke="#9A3412"
          strokeWidth="3"
          animate={isWalking ? { rotate: [-28, 6, -28] } : undefined}
          transition={{ duration: 0.48, repeat: Infinity }}
          style={{ transformOrigin: '48px 115px' }}
        />

        {/* Right Waving / Guiding Paw */}
        <motion.ellipse
          cx={isGuiding ? '116' : '111'}
          cy={isCheering || isGuiding ? '92' : '112'}
          rx="10.5"
          ry="7.5"
          fill="#FB923C"
          stroke="#9A3412"
          strokeWidth="3"
          animate={
            isCheering
              ? { rotate: [-28, -5, -28] }
              : isGuiding
              ? { y: [0, -6, 0], rotate: [-38, -22, -38] }
              : isWalking
              ? { rotate: [20, -14, 20] }
              : { rotate: [12, 24, 12] }
          }
          transition={{ duration: isCheering || isWalking ? 0.55 : 1.9, repeat: Infinity }}
          style={{ transformOrigin: '102px 112px' }}
        />

        {/* Glowing Guide Acorn Lantern when Guiding */}
        {isGuiding && (
          <motion.g
            animate={{ scale: [0.9, 1.15, 0.9], y: [0, -4, 0] }}
            transition={{ duration: 1.2, repeat: Infinity }}
            style={{ transformOrigin: '132px 74px' }}
          >
            <circle cx="132" cy="74" r="11" fill="#FDE047" opacity="0.4" />
            <path d="M132 61 L135 70 L144 73 L135 76 L132 85 L129 76 L120 73 L129 70 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
          </motion.g>
        )}

        {/* Sparkle Star when Excited / Cheering */}
        {isCheering && (
          <motion.path
            d="M22 44 L25 35 L28 44 L37 47 L28 50 L25 59 L22 50 L13 47 Z"
            fill="#FBBF24"
            stroke="#D97706"
            strokeWidth="1.5"
            animate={{ scale: [0.85, 1.2, 0.85], rotate: [0, 15, 0] }}
            transition={{ duration: 1.2, repeat: Infinity }}
            style={{ transformOrigin: '25px 47px' }}
          />
        )}
        </motion.g>

        {/* Cozy Oak-Leaf Bush Overlay when Hiding/Peeking */}
        {isHiding && (
          <motion.g
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <path
              d="M14 148 C14 118, 42 106, 62 118 C74 102, 102 102, 114 118 C134 108, 152 122, 148 148 Z"
              fill="#22C55E"
              stroke="#15803D"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M26 150 C30 130, 52 122, 70 132 C84 120, 110 122, 126 134 C138 128, 145 140, 142 150 Z"
              fill="#4ADE80"
              opacity="0.7"
            />
            {/* Tiny Golden Acorn nestled in bush */}
            <ellipse cx="44" cy="134" rx="7" ry="8" fill="#D97706" stroke="#78350F" strokeWidth="2" />
            <path d="M36 128 Q44 122 52 128 Z" fill="#78350F" />
          </motion.g>
        )}
      </svg>
    </motion.div>
  )
}
