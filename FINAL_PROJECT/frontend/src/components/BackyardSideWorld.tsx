import { useState, lazy, Suspense } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  playBirdTweet,
  playSoftBoing,
  playWindChime,
  playSquirrelNibble,
} from '../utils/soundFx'

const PetYard3DProp = lazy(() => import('./PetYard3DProp'))

export type TreePerch = 'ground' | 'low' | 'hollow' | 'crown'

interface BackyardSideWorldProps {
  calmMode: boolean
  activePerch: TreePerch
  onSelectTreePerch: (perch: TreePerch) => void
  onBallPlay: () => void
  onBoneTreat: () => void
}

export default function BackyardSideWorld({
  calmMode,
  activePerch,
  onSelectTreePerch,
  onBallPlay,
  onBoneTreat,
}: BackyardSideWorldProps) {
  const [chimeRing, setChimeRing] = useState(false)
  const [swingBounce, setSwingBounce] = useState(false)
  const [birdOut, setBirdOut] = useState(false)
  const [shroomBounce, setShroomBounce] = useState(false)
  const [leftNote, setLeftNote] = useState<string | null>(null)
  const [treeNote, setTreeNote] = useState<string | null>(null)

  const handleChimeClick = () => {
    playWindChime()
    setChimeRing(true)
    window.setTimeout(() => setChimeRing(false), 1100)
  }

  const handleBallClick = () => {
    playSoftBoing()
    setLeftNote('Boing! Bruno is fetching the ball! 🎾')
    onBallPlay()
    window.setTimeout(() => setLeftNote(null), 2600)
  }

  const handleTreatClick = () => {
    playSquirrelNibble()
    setLeftNote('Crunch crunch! Bruno is eating from his food bowl! 🥣')
    onBoneTreat()
    window.setTimeout(() => setLeftNote(null), 2800)
  }

  const handleBirdhouseClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    playBirdTweet()
    setBirdOut(true)
    setTreeNote('Tweet-tweet! Cheerful neighbor! 🐦')
    window.setTimeout(() => setBirdOut(false), 2600)
    window.setTimeout(() => setTreeNote(null), 3200)
  }

  const handleSwingClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    playSoftBoing()
    setSwingBounce(true)
    window.setTimeout(() => setSwingBounce(false), 1800)
  }

  const handleMushroomClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    playSoftBoing()
    setShroomBounce(true)
    setTreeNote('Boing! Soft woodland toadstools! 🍄')
    window.setTimeout(() => setShroomBounce(false), 900)
    window.setTimeout(() => setTreeNote(null), 2600)
  }

  const handleBalloonClick = () => {
    playWindChime()
  }

  const gutterStyle: React.CSSProperties = {
    width: 'clamp(124px, calc((100vw - 1048px) / 2), 275px)',
    height: 'calc(100vh - 88px)',
  }

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════════════
          FULL-WIDTH LAYERED 3D GRASS MEADOW STRIP (All Screens — Pet Walk Floor!)
          ════════════════════════════════════════════════════════════════════════ */}
      <div
        className="fixed inset-x-0 bottom-0 h-14 z-[34] pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        {/* Back Undulating Soft Sunlit Meadow Hill */}
        <svg
          viewBox="0 0 1440 70"
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          <defs>
            <linearGradient id="meadowBackGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="45%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#16a34a" />
            </linearGradient>
            <linearGradient id="meadowFrontGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
          </defs>

          {/* Distant Rolling Grass Ridge */}
          <path
            d="M0 30 Q180 12 360 28 T720 26 T1080 30 T1440 24 L1440 70 L0 70 Z"
            fill="url(#meadowBackGrad)"
          />
          {/* Main Foreground 3D Lawn Turf */}
          <path
            d="M0 38 Q120 28 240 38 T480 36 T720 40 T960 35 T1200 39 T1440 36 L1440 70 L0 70 Z"
            fill="url(#meadowFrontGrad)"
          />
          {/* Sunlit Grass Highlight Lip */}
          <path
            d="M0 38 Q120 28 240 38 T480 36 T720 40 T960 35 T1200 39 T1440 36"
            fill="none"
            stroke="#bbf7d0"
            strokeWidth="2.5"
            opacity="0.7"
          />

          {/* Tufts, Daisies & Meadow Pebbles Across the Grass Strip */}
          {[70, 190, 315, 455, 590, 735, 880, 1020, 1165, 1315, 1395].map((gx, i) => (
            <g key={gx} transform={`translate(${gx}, ${i % 2 === 0 ? 44 : 41})`}>
              <path
                d="M-8 6 Q-10 -6 -3 0 Q0 -9 3 1 Q9 -5 8 6 Z"
                fill="#16a34a"
                opacity="0.75"
              />
              {i % 2 === 0 ? (
                <g transform="translate(14, 4)">
                  <circle cx="0" cy="0" r="4.2" fill="#ffffff" />
                  <circle cx="0" cy="0" r="1.8" fill="#facc15" />
                </g>
              ) : (
                <g transform="translate(-14, 6)">
                  <circle cx="0" cy="0" r="3.6" fill="#fbcfe8" />
                  <circle cx="0" cy="0" r="1.5" fill="#f43f5e" />
                </g>
              )}
            </g>
          ))}
        </svg>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          LEFT BLANK SPACE: Sky Wind-Chimes + Puppy Meadow Toy Patch
          ════════════════════════════════════════════════════════════════════════ */}
      <div
        className="fixed bottom-4 left-2 z-[35] pointer-events-none select-none hidden xl:flex flex-col items-center justify-between"
        style={gutterStyle}
        aria-label="Meadow sky chimes and puppy play toys"
      >
        {/* Top Sky 3D Entertainment: Glowing Sun + Cloud + Metallic Rainbow Chime */}
        <div
          className="pointer-events-auto mt-1 relative flex flex-col items-center group"
          title="Tap 3D Sky Wind-Chimes!"
        >
          <Suspense fallback={<div className="w-36 h-32" />}>
            <PetYard3DProp
              variant="chime"
              widthPx={148}
              heightPx={136}
              calmMode={calmMode}
              onActivate={handleChimeClick}
              ariaLabel="3D Sun Cloud Wind Chime"
            />
          </Suspense>
          {chimeRing && (
            <motion.span
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: [1, 0], y: -16 }}
              className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-xs font-black text-sky-600 whitespace-nowrap"
            >
              ♪ Chime! ♫
            </motion.span>
          )}
        </div>

        {/* Left Lawn Interactive 3D Toy Station (Pro Tennis Ball, Ceramic Food Bowl & Golden Acorn) */}
        <div className="relative w-full flex flex-col items-center pointer-events-auto mb-3">
          <AnimatePresence>
            {leftNote && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.9 }}
                className="mb-1 px-3 py-1.5 rounded-2xl bg-white/95 border-2 border-amber-300 shadow-lg text-[11px] font-black text-slate-800 text-center max-w-[200px] leading-tight z-20"
              >
                {leftNote}
              </motion.div>
            )}
          </AnimatePresence>

          <Suspense fallback={<div className="w-40 h-28" />}>
            <PetYard3DProp
              variant="toys"
              widthPx={172}
              heightPx={112}
              calmMode={calmMode}
              onActivate={handleBallClick}
              onSecondaryActivate={handleTreatClick}
              ariaLabel="3D Ball and Food Bowl"
            />
          </Suspense>
        </div>
      </div>

      {/* Left-yard Toy Pills anchored neatly onto the bottom grass strip clear of pet paws */}
      <div className="hidden xl:flex fixed bottom-2 left-4 z-[46] items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          onClick={handleBallClick}
          className="px-2.5 py-1 rounded-full bg-white/95 shadow-sm border border-emerald-200 text-[10px] font-black text-emerald-900 hover:bg-white cursor-pointer transition-transform active:scale-95"
        >
          🎾 Fetch
        </button>
        <button
          type="button"
          onClick={handleTreatClick}
          className="px-2.5 py-1 rounded-full bg-white/95 shadow-sm border border-rose-200 text-[10px] font-black text-rose-900 hover:bg-white cursor-pointer transition-transform active:scale-95"
        >
          🥣 Feed
        </button>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          RIGHT BLANK SPACE: Interactive Cartoon Climbing Oak Tree & Backyard Fun
          ════════════════════════════════════════════════════════════════════════ */}
      <div
        className="fixed bottom-4 right-2 z-[35] pointer-events-none select-none hidden xl:flex flex-col items-center justify-between"
        style={gutterStyle}
        aria-label="Interactive climbing oak tree for Nutmeg the Squirrel"
      >
        {/* Upper Sky Fun: 3D Striped Hot-Air Balloon */}
        <div className="pointer-events-auto mt-1" title="Tap the 3D hot-air balloon!">
          <Suspense fallback={<div className="w-28 h-28" />}>
            <PetYard3DProp
              variant="balloon"
              widthPx={126}
              heightPx={124}
              calmMode={calmMode}
              onActivate={handleBalloonClick}
              ariaLabel="3D Hot Air Balloon"
            />
          </Suspense>
        </div>

        {/* Interactive Storybook Cartoon Climbing Oak Tree */}
        <div className="relative w-full flex flex-col items-center pointer-events-auto">
          <AnimatePresence>
            {treeNote && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.9 }}
                className="mb-1 px-3 py-1.5 rounded-2xl bg-white/95 border-2 border-emerald-300 shadow-lg text-[11px] font-black text-emerald-950 text-center max-w-[205px] leading-tight z-20"
              >
                {treeNote}
              </motion.div>
            )}
          </AnimatePresence>

          <svg
            viewBox="0 0 260 470"
            preserveAspectRatio="xMidYMax meet"
            className="w-full h-[clamp(300px,56vh,440px)] drop-shadow-[0_14px_24px_rgba(15,23,42,0.14)] overflow-visible"
          >
            <defs>
              <linearGradient id="barkGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#b45309" />
                <stop offset="50%" stopColor="#92400e" />
                <stop offset="100%" stopColor="#6c3109" />
              </linearGradient>
              <radialGradient id="canopyDark" cx="45%" cy="35%" r="60%">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#15803d" />
              </radialGradient>
              <radialGradient id="canopyBright" cx="45%" cy="30%" r="62%">
                <stop offset="0%" stopColor="#86efac" />
                <stop offset="55%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#16a34a" />
              </radialGradient>
            </defs>

            <ellipse cx="130" cy="448" rx="112" ry="20" fill="#22c55e" stroke="#15803d" strokeWidth="2.5" />

            <g transform="translate(52, 442)">
              <ellipse cx="0" cy="0" rx="8" ry="10" fill="#d97706" stroke="#78350f" strokeWidth="1.6" />
              <path d="M-9 -2 C-9 -10 9 -10 9 -2 Z" fill="#78350f" />
              <ellipse cx="12" cy="4" rx="7" ry="8" fill="#f59e0b" stroke="#78350f" strokeWidth="1.5" />
              <path d="M5 1 C5 -6 19 -6 19 1 Z" fill="#78350f" />
            </g>

            <path
              d="M78 446 C96 432 104 404 102 340 L94 210 C82 180 62 174 44 166 L52 150 C74 156 90 162 104 176 L112 110 L148 110 L156 178 C174 164 196 154 216 156 L220 174 C194 178 170 190 158 214 L156 340 C156 404 166 432 188 446 C158 450 106 450 78 446 Z"
              fill="url(#barkGrad)"
              stroke="#5c2807"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            <path
              d="M104 334 C76 326 52 328 36 336 L44 352 C64 344 82 346 104 354 Z"
              fill="url(#barkGrad)"
              stroke="#5c2807"
              strokeWidth="2.4"
            />
            <ellipse cx="38" cy="336" rx="22" ry="14" fill="#4ade80" stroke="#15803d" strokeWidth="2" />

            <g onClick={() => onSelectTreePerch('hollow')} className="cursor-pointer">
              <ellipse cx="130" cy="252" rx="20" ry="26" fill="#451a03" stroke="#d97706" strokeWidth="3" />
              <ellipse cx="130" cy="254" rx="14" ry="20" fill="#fde047" opacity={activePerch === 'hollow' ? 0.85 : 0.45} />
              <circle cx="130" cy="248" r="8" fill="#fef08a" opacity="0.7" />
              <path d="M106 232 Q130 214 154 232" stroke="#16a34a" strokeWidth="5" strokeLinecap="round" fill="none" />
            </g>

            <path d="M114 390 Q122 365 116 335" stroke="#5c2807" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.65" />
            <path d="M142 365 Q136 330 144 300" stroke="#5c2807" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.65" />
            {/* Climbing Bark Grip Knots & Moss Tufts Along Trunk */}
            <path d="M104 375 Q111 372 114 378" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.7" />
            <path d="M106 305 Q113 300 116 308" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.7" />
            <ellipse cx="101" cy="406" rx="7" ry="4" fill="#22c55e" opacity="0.75" />
            <ellipse cx="152" cy="396" rx="8" ry="4.5" fill="#16a34a" opacity="0.75" />

            <motion.g
              onClick={handleSwingClick}
              animate={
                swingBounce
                  ? { rotate: [-18, 16, -12, 8, 0] }
                  : calmMode
                  ? { rotate: 0 }
                  : { rotate: [-4, 4, -4] }
              }
              transition={swingBounce ? { duration: 1.6 } : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '204px 172px' }}
              className="cursor-pointer"
            >
              <line x1="192" y1="172" x2="192" y2="254" stroke="#d97706" strokeWidth="2.4" />
              <line x1="216" y1="170" x2="216" y2="254" stroke="#d97706" strokeWidth="2.4" />
              <rect x="184" y="252" width="40" height="8" rx="4" fill="#92400e" stroke="#451a03" strokeWidth="2" />
            </motion.g>

            <g transform="translate(48, 168)" onClick={handleBirdhouseClick} className="cursor-pointer">
              <line x1="16" y1="-6" x2="16" y2="8" stroke="#78350f" strokeWidth="2.5" />
              <polygon points="0,16 16,2 32,16" fill="#0ea5e9" stroke="#0369a1" strokeWidth="2" />
              <rect x="4" y="16" width="24" height="26" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
              <circle cx="16" cy="27" r="6" fill="#451a03" />
              <rect x="13" y="36" width="6" height="3" rx="1.5" fill="#b45309" />
              {birdOut && (
                <motion.g initial={{ scale: 0, y: 4 }} animate={{ scale: 1, y: -4 }}>
                  <circle cx="16" cy="26" r="6.5" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.5" />
                  <polygon points="21,25 27,27 21,29" fill="#f59e0b" />
                  <circle cx="18" cy="24.5" r="1.4" fill="#0f172a" />
                </motion.g>
              )}
            </g>

            <motion.g
              animate={calmMode ? { rotate: 0 } : { rotate: [-1.2, 1.2, -1.2] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '130px 140px' }}
            >
              <circle cx="72" cy="118" r="52" fill="url(#canopyDark)" stroke="#14532d" strokeWidth="2.5" />
              <circle cx="188" cy="122" r="50" fill="url(#canopyDark)" stroke="#14532d" strokeWidth="2.5" />
              <circle cx="130" cy="68" r="58" fill="url(#canopyDark)" stroke="#14532d" strokeWidth="2.5" />

              <circle cx="88" cy="108" r="44" fill="url(#canopyBright)" />
              <circle cx="174" cy="112" r="42" fill="url(#canopyBright)" />
              <circle cx="130" cy="76" r="48" fill="url(#canopyBright)" />
              <ellipse cx="128" cy="128" rx="64" ry="38" fill="#4ade80" />

              {[
                [78, 96],
                [168, 92],
                [122, 54],
              ].map(([ax, ay], i) => (
                <g key={i}>
                  <circle cx={ax} cy={ay} r="6.5" fill="#ef4444" stroke="#991b1b" strokeWidth="1.5" />
                  <circle cx={ax - 2} cy={ay - 2} r="2" fill="#ffffff" opacity="0.7" />
                </g>
              ))}
            </motion.g>

            {/* Note: separate static translate wrapper from animated squash group so SVG transform is preserved */}
            <g transform="translate(200, 440)" onClick={handleMushroomClick} className="cursor-pointer">
              <motion.g
                animate={shroomBounce ? { scaleY: [1, 0.72, 1.22, 1] } : { scaleY: 1 }}
                transition={{ duration: 0.45 }}
                style={{ transformOrigin: '0px 8px' }}
              >
                <rect x="-5" y="-12" width="10" height="18" rx="4" fill="#fef3c7" stroke="#d97706" strokeWidth="1.5" />
                <path d="M-16 -10 C-16 -26 16 -26 16 -10 Z" fill="#ef4444" stroke="#991b1b" strokeWidth="2" />
                <circle cx="-6" cy="-16" r="2.6" fill="#ffffff" />
                <circle cx="5" cy="-18" r="2.2" fill="#ffffff" />
                <circle cx="7" cy="-13" r="1.8" fill="#ffffff" />
              </motion.g>
            </g>

            {(
              [
                { id: 'low' as const, x: 58, y: 332 },
                { id: 'hollow' as const, x: 162, y: 248 },
                { id: 'crown' as const, x: 130, y: 120 },
              ] as const
            ).map((spot) => {
              const isSelected = activePerch === spot.id
              return (
                <g
                  key={spot.id}
                  onClick={() => onSelectTreePerch(isSelected ? 'ground' : spot.id)}
                  className="cursor-pointer group"
                >
                  <circle
                    cx={spot.x}
                    cy={spot.y}
                    r={isSelected ? 15 : 13}
                    fill={isSelected ? '#fbbf24' : 'rgba(255,255,255,0.85)'}
                    stroke={isSelected ? '#b45309' : '#16a34a'}
                    strokeWidth="2.2"
                    strokeDasharray={isSelected ? 'none' : '4 3'}
                  />
                  <text x={spot.x} y={spot.y + 4} textAnchor="middle" fontSize="11">
                    {spot.id === 'crown' ? '🌿' : spot.id === 'hollow' ? '🌰' : '🐾'}
                  </text>
                </g>
              )
            })}
          </svg>

          <div className="flex flex-wrap items-center justify-center gap-1 -mt-1">
            <button
              type="button"
              onClick={() => onSelectTreePerch(activePerch === 'ground' ? 'crown' : 'ground')}
              className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black shadow-xs cursor-pointer transition-all ${
                activePerch !== 'ground'
                  ? 'bg-emerald-500 text-white border-emerald-600'
                  : 'bg-white/95 hover:bg-emerald-50 text-emerald-900 border-emerald-300'
              }`}
            >
              {activePerch === 'ground' ? '🌳 Climb Tree' : '⬇️ Hop Down'}
            </button>
            {activePerch !== 'ground' && (
              <button
                type="button"
                onClick={() =>
                  onSelectTreePerch(
                    activePerch === 'low' ? 'hollow' : activePerch === 'hollow' ? 'crown' : 'low'
                  )
                }
                className="px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-300 text-[10px] font-black text-amber-950 shadow-xs cursor-pointer"
              >
                ✨ Next Branch
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
