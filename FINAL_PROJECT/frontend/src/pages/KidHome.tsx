import { Link, useNavigate } from 'react-router-dom'
import { useState, useEffect, lazy, Suspense } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Gamepad2,
  SlidersHorizontal,
  Trophy,
  Play,
  Map,
  LayoutGrid,
  Lock,
  LogOut,
  CheckCircle2,
  X,
  Wind,
  Pencil,
  Award,
  Crown,
  Gift,
  Sparkles,
} from 'lucide-react'
import { getAccountProfileKey, useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import { getGameById, LEVEL_INFO } from '../data/games'
import { apiGetStudentAssignments, apiGetStudentProfile } from '../api/client'
import { SkeletonCard, SkeletonCurriculum } from '../components/SkeletonLoader'
import NutmegMascot from '../components/NutmegMascot'
import PremiumGameCard, { getPremiumCardTheme, PremiumSceneArtwork } from '../components/PremiumGameCard'
import SquirrelGuideCompanion, { type SquirrelGuideTarget } from '../components/SquirrelGuideCompanion'
import QuestGlyph, {
  BoltSparkIcon,
  CalmLeafIcon,
  SkillSparkMark,
  StreakFlameIcon,
  TreasureChestIcon,
  XpStarEmblem,
} from '../components/QuestGlyph'

const Kid3DOrb = lazy(() => import('../components/Kid3DOrb'))
import ConfettiBurst from '../components/ConfettiBurst'
import SlideDrawer from '../components/SlideDrawer'
import CalmBreatherModal from '../components/CalmBreatherModal'
import UserAvatar from '../components/UserAvatar'
import ProfileSettingsModal from '../components/ProfileSettingsModal'
import {
  AmbientAuroraBg,
  AnimatedCounter,
  FloatingPageDock,
  GlassButton3D,
  GlassLink3D,
  RadialProgressRing,
  TiltCard3D,
} from '../components/PremiumMotion'
import {
  playMascotChirp,
  playFanfare,
  playTapSound,
  playGameLaunchSound,
  playGentleNudge,
} from '../utils/soundFx'

const STICKER_COLLECTION = [
  { id: 'bubble', gameId: 'bubble-hunt', title: 'Bubble Popping Ace', desc: 'Popped 15+ bubbles with precision.', unlocked: true, color: 'from-sky-100 to-cyan-100' },
  { id: 'star', gameId: 'follow-the-star', title: 'Star Gazer Navigator', desc: 'Sustained smooth head tracking.', unlocked: true, color: 'from-amber-100 to-yellow-100' },
  { id: 'pattern', gameId: 'pattern-trail', title: 'Pattern Trail Tracer', desc: 'Traced shape ribbons smoothly.', unlocked: true, color: 'from-emerald-100 to-teal-100' },
  { id: 'emotion', gameId: 'emotion-mirror', title: 'Emotion Detective', desc: 'Mirrored expressive facial clues.', unlocked: true, color: 'from-purple-100 to-fuchsia-100' },
  { id: 'story', gameId: 'talk-and-build', title: 'Nutmeg Storyteller', desc: 'Described lively scenes clearly.', unlocked: true, color: 'from-orange-100 to-amber-100' },
  { id: 'turn', gameId: 'my-turn-your-turn', title: 'Turn-Taking Champion', desc: 'Practiced calm green-light turns.', unlocked: false, color: 'from-slate-100 to-slate-200' },
]

export default function KidHome() {
  const {
    name,
    logout,
    childId,
    userId,
    username,
    profiles,
    bandCertificates,
    schoolName: globalSchoolName,
    teacherName: globalTeacherName,
  } = useAuthStore()
  const {
    calmMode: softTheme,
    largeText,
    soundEnabled,
    toggleCalmMode,
    toggleLargeText,
    toggleSound,
  } = useSensoryStore()
  const navigate = useNavigate()

  const [studentProfile, setStudentProfile] = useState<any>(null)
  const [assignments, setAssignments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<'winding' | 'grid'>('winding')
  const [showStickers, setShowStickers] = useState(false)
  const [showComfortDrawer, setShowComfortDrawer] = useState(false)
  const [showBreather, setShowBreather] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [confettiBurst, setConfettiBurst] = useState(false)

  useEffect(() => {
    const studentTarget = childId || 'STU-1001'
    setLoading(true)
    Promise.allSettled([
      apiGetStudentAssignments(studentTarget),
      apiGetStudentProfile(studentTarget),
    ]).then(([asgRes, profRes]) => {
      if (asgRes.status === 'fulfilled' && Array.isArray(asgRes.value)) {
        setAssignments(asgRes.value)
      }
      if (profRes.status === 'fulfilled') {
        setStudentProfile(profRes.value)
      }
      setLoading(false)
    })
  }, [childId])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const activeAssignment =
    assignments.find(
      (a) => a.status !== 'completed' && (a.is_unlocked === 1 || a.is_unlocked === true)
    ) ||
    assignments.find((a) => a.status !== 'completed') ||
    assignments[0]

  const activeGame = activeAssignment ? getGameById(activeAssignment.game_id) : undefined
  const completedCount = assignments.filter((a) => a.status === 'completed').length
  const progressPercent = assignments.length > 0 ? Math.round((completedCount / assignments.length) * 100) : 0
  const kidProfileKey = getAccountProfileKey('kid', userId, studentProfile?.student_id || childId, username)
  const kidCustom = profiles[kidProfileKey] || {}
  const kidFullName = kidCustom.displayName || studentProfile?.full_name || name || 'Alex Miller'
  const studentFirstName = kidFullName.split(' ')[0]
  const kidAvatar = kidCustom.avatar || studentProfile?.avatar || 'preset:boy'
  const kidClassName = kidCustom.className || studentProfile?.class_name || 'Sunflower Room'
  const kidSchoolName =
    kidCustom.schoolName || studentProfile?.school_name || globalSchoolName || 'SkillSpark Inclusive Learning Academy'
  const kidTeacherName =
    kidCustom.teacherName || studentProfile?.teacher_name || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)'
  const kidBio = kidCustom.bio || 'Ready for your next quest'
  const sid = studentProfile?.student_id || childId || 'STU-1001'
  const earnedBand =
    bandCertificates[sid]?.teacherFinalBand ??
    studentProfile?.band_certificate?.teacher_final_band ??
    null

  const squirrelGuideTargets: SquirrelGuideTarget[] = [
    ...(activeGame
      ? [
        {
          id: 'start-quest',
          selector: '[data-guide="start-quest"]',
          label: `Play ${activeGame.name}`,
          message: `Tap "Start Adventure" to jump into "${activeGame.name}"!`,
          icon: <QuestGlyph gameId={activeGame.id} size="sm" framed={false} className="!w-4 !h-4" />,
        },
      ]
      : []),
    {
      id: 'learning-path',
      selector: '[data-guide="learning-path"]',
      label: 'Quest Map',
      message: 'Follow the stepping stones one quest at a time.',
      icon: <Map className="w-3.5 h-3.5 text-sky-600" />,
    },
    {
      id: 'sticker-album',
      selector: '[data-guide="sticker-album"]',
      label: 'Stickers',
      message: 'Open your Trophy Cabinet to view unlocked stickers!',
      icon: <Trophy className="w-3.5 h-3.5 text-amber-500" />,
    },
    {
      id: 'all-missions',
      selector: '[data-guide="all-missions"]',
      label: 'All Games',
      message: 'Browse all of your assigned activities in one place.',
      icon: <Gamepad2 className="w-3.5 h-3.5 text-violet-600" />,
    },
    {
      id: 'comfort-settings',
      selector: '[data-guide="comfort-settings"]',
      label: 'Calm Controls',
      message: 'Adjust calmer colors, larger text, or gentle audio anytime.',
      icon: <CalmLeafIcon size={14} />,
    },
  ]

  return (
    <div
      className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${softTheme ? 'calm-theme bg-[#F4F7F3] text-slate-800' : 'hero-mesh-bg text-slate-900'
        } ${largeText ? 'text-lg' : 'text-base'}`}
    >
      <AmbientAuroraBg />
      <ConfettiBurst active={confettiBurst} count={28} />

      {/* ── Floating Liquid-Glass Kid HUD Bar ────────────────────────────── */}
      <div className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pointer-events-none">
        <nav className="max-w-5xl mx-auto rounded-2xl glass-surface px-4 h-16 flex items-center justify-between gap-2 pointer-events-auto">
          <Link to="/kid" className="flex items-center gap-2.5 no-underline">
            <SkillSparkMark size={38} animated />
            <div>
              <span className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                Skill<span className="text-[#58CC02]">Spark</span>
              </span>
              <span className="hidden sm:block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Explorer Map
              </span>
            </div>
          </Link>

          {/* Essential HUD Stats & Comfort Controls */}
          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/12 border border-amber-300/60 text-amber-800"
              title="Daily Streak"
            >
              <StreakFlameIcon size={16} />
              <span className="font-[var(--font-display)] font-bold text-xs tabular-nums">3d</span>
            </div>

            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/12 border border-sky-300/60 text-sky-800"
              title="Stars Earned"
            >
              <XpStarEmblem size={16} />
              <AnimatedCounter
                value={studentProfile?.stars_earned ?? 15}
                className="font-[var(--font-display)] font-bold text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowBreather(true)
              }}
              title="20s Calm Breather"
              className="px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-teal-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-all"
            >
              <Wind className="w-3.5 h-3.5 text-teal-600" />
              <span className="hidden md:inline">Breather</span>
            </button>

            <GlassLink3D
              to="/kid/games"
              variant="frosted"
              className="hidden sm:inline-flex px-3 py-1.5 text-xs"
            >
              <Gamepad2 className="w-4 h-4 text-[#1CB0F6]" />
              <span>Library</span>
            </GlassLink3D>

            <button
              type="button"
              data-guide="comfort-settings"
              onClick={() => {
                playTapSound()
                setShowComfortDrawer(true)
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 border transition-all ${softTheme
                ? 'bg-teal-500/15 border-teal-400/60 text-teal-800'
                : 'glass-pill hover:bg-white text-slate-700'
                }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{softTheme ? 'Calm ON' : 'Comfort'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowProfileModal(true)
              }}
              title="Edit Profile & Display Picture"
              className="px-2.5 py-1.5 rounded-xl glass-pill hover:bg-white text-slate-700 text-xs font-bold cursor-pointer inline-flex items-center gap-2 transition-all"
            >
              <UserAvatar avatar={kidAvatar} name={kidFullName} size="xs" />
              <span className="hidden lg:inline">DP &amp; Profile</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                handleLogout()
              }}
              aria-label="Sign out"
              className="p-2 rounded-xl glass-pill hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </nav>
      </div>

      {/* Comfort & Play Controls Drawer */}
      <SlideDrawer
        open={showComfortDrawer}
        onClose={() => setShowComfortDrawer(false)}
        side="right"
        title="Comfort Controls"
        subtitle="Adjust colors, sounds & font size anytime"
        icon={<CalmLeafIcon size={22} />}
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl glass-surface flex items-center gap-3.5">
            <NutmegMascot mood="happy" size="sm" onClick={() => playMascotChirp()} />
            <p className="text-xs font-medium text-slate-600 leading-relaxed">
              Customize how SkillSpark looks and sounds whenever you want.
            </p>
          </div>

          {[
            {
              title: 'Sensory Calm Colors',
              desc: 'Softer pastel tones with zero decorative motion',
              on: softTheme,
              action: toggleCalmMode,
              activeCls: 'border-teal-400 bg-teal-50/80',
              pillCls: 'bg-teal-600 text-white',
            },
            {
              title: 'Gentle Sound Effects',
              desc: 'Soft chimes & positive celebration audio',
              on: soundEnabled,
              action: toggleSound,
              activeCls: 'border-sky-400 bg-sky-50/80',
              pillCls: 'bg-[#1CB0F6] text-white',
            },
            {
              title: 'Larger Friendly Text',
              desc: 'Extra-clear typography on cards',
              on: largeText,
              action: () => {
                playTapSound()
                toggleLargeText()
              },
              activeCls: 'border-amber-400 bg-amber-50/80',
              pillCls: 'bg-[#FF9600] text-white',
            },
          ].map((ctrl) => (
            <button
              key={ctrl.title}
              type="button"
              onClick={ctrl.action}
              className={`w-full p-4 rounded-2xl border-2 text-left flex items-center justify-between cursor-pointer transition-all ${ctrl.on ? ctrl.activeCls : 'border-slate-200 bg-white/80 hover:bg-white'
                }`}
            >
              <div>
                <div className="font-[var(--font-display)] font-bold text-sm text-slate-900">
                  {ctrl.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{ctrl.desc}</div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${ctrl.on ? ctrl.pillCls : 'bg-slate-200 text-slate-600'
                  }`}
              >
                {ctrl.on ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              playTapSound()
              setShowComfortDrawer(false)
              setShowBreather(true)
            }}
            className="w-full p-4 rounded-2xl border-2 border-teal-300/80 bg-teal-50/70 hover:bg-teal-50 text-left flex items-center justify-between cursor-pointer transition-all"
          >
            <div>
              <div className="font-[var(--font-display)] font-bold text-sm text-teal-950">
                20-Second Calm Breather
              </div>
              <div className="text-xs text-teal-700 mt-0.5">Guided 4-2-4 glass halo reset</div>
            </div>
            <Wind className="w-5 h-5 text-teal-600 shrink-0" />
          </button>

          <GlassLink3D
            to="/kid/games"
            data-guide="all-missions"
            variant="blue"
            onClick={() => setShowComfortDrawer(false)}
            className="w-full py-3 text-xs uppercase tracking-wider"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Open Assigned Library</span>
          </GlassLink3D>
        </div>
      </SlideDrawer>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 relative z-10 space-y-6">
        {/* ── Essential Student Hero Strip ───────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38 }}
          className="glass-surface-elevated p-6 sm:p-7"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  setShowProfileModal(true)
                }}
                title="Change Display Picture & Name"
                className="relative group cursor-pointer bg-transparent border-0 p-0"
              >
                <RadialProgressRing percent={progressPercent} size={88} strokeWidth={5} colorHex="#58CC02">
                  <UserAvatar avatar={kidAvatar} name={kidFullName} size="lg" />
                </RadialProgressRing>
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 group-hover:text-[#1CB0F6]">
                  <Pencil className="w-3 h-3" />
                </span>
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-[var(--font-display)] font-bold text-2xl sm:text-3xl text-slate-900">
                    Hi, {studentFirstName}!
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/12 text-indigo-700 border border-indigo-200">
                    {studentProfile?.student_id || childId || 'STU-1001'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                  {kidSchoolName} • {kidClassName} • Teacher: {kidTeacherName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 self-start sm:self-center shrink-0">
              <div
                className="hidden sm:flex items-center justify-center shrink-0 -my-3"
                title="Tap 3D Star for sparkle cheer"
              >
                <Suspense fallback={<div className="w-16 h-16" />}>
                  <Kid3DOrb
                    variant="star"
                    sizePx={84}
                    ariaLabel="Interactive 3D Explorer Star"
                    onClick={() => {
                      playMascotChirp()
                      setConfettiBurst(true)
                      window.setTimeout(() => setConfettiBurst(false), 900)
                    }}
                  />
                </Suspense>
              </div>

              {earnedBand !== null && (
                <div
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#30BBFA] text-white border border-sky-200 shadow-sm text-xs font-bold"
                  title="Official Educator-Certified Performance Band"
                >
                  <Award className="w-4 h-4 text-white shrink-0" />
                  <span className="tabular-nums">Band {Number(earnedBand).toFixed(1)} / 10</span>
                </div>
              )}

              <GlassButton3D
                variant="amber"
                onClick={() => {
                  playFanfare()
                  setConfettiBurst(true)
                  setShowStickers(true)
                  window.setTimeout(() => setConfettiBurst(false), 1100)
                }}
                className="px-4 py-2.5 text-xs"
              >
                <Trophy className="w-4 h-4" />
                <span>Stickers</span>
                <span
                  data-guide="sticker-album"
                  className="px-2 py-0.5 rounded-full bg-white/90 text-amber-900 text-[11px] font-bold tabular-nums"
                >
                  5/6
                </span>
              </GlassButton3D>
            </div>
          </div>

          {/* Quest Progress Meter & Daily Explorer Missions */}
          <div className="mt-5 pt-4 border-t border-slate-200/70 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Quest Path Progress</span>
              <span className="tabular-nums text-emerald-700">
                {completedCount} of {assignments.length} mastered ({progressPercent}%)
              </span>
            </div>
            <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden p-0.5">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#58CC02] via-[#1CB0F6] to-[#8B5CF6]"
                animate={{ width: `${Math.max(6, progressPercent)}%` }}
                transition={{ type: 'spring', stiffness: 180, damping: 24 }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {[
                {
                  label: 'Warmup Quest',
                  done: completedCount >= 1 || assignments.length > 0,
                  detail: completedCount >= 1 ? 'Completed today' : 'Ready to launch',
                  icon: <BoltSparkIcon size={20} />,
                },
                {
                  label: 'Collect 5 Stars',
                  done: completedCount >= 5,
                  detail: `${Math.min(5, completedCount)} / 5 stars`,
                  icon: <XpStarEmblem size={20} />,
                },
                {
                  label: 'Treasure Chest',
                  done: completedCount >= 1,
                  detail: completedCount >= 1 ? 'Chest unlocked below' : 'Finish 1 quest',
                  icon: <TreasureChestIcon size={20} />,
                },
              ].map((goal) => (
                <div
                  key={goal.label}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-2xl border text-xs font-bold transition-colors ${
                    goal.done
                      ? 'bg-emerald-50/75 border-emerald-200/80 text-emerald-900'
                      : 'bg-white/75 border-slate-200/70 text-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-xs">
                      {goal.icon}
                    </div>
                    <div className="truncate">
                      <div className="leading-tight truncate">{goal.label}</div>
                      <div className="text-[10px] font-semibold opacity-75">{goal.detail}</div>
                    </div>
                  </div>
                  {goal.done && <CheckCircle2 className="w-4 h-4 text-[#58CC02] shrink-0" />}
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* ── Up Next Spotlight Mission ──────────────────────────────────── */}
        {loading ? (
          <SkeletonCard count={1} />
        ) : activeAssignment && activeGame ? (
          (() => {
            const spotlightTheme = getPremiumCardTheme(activeGame.id, activeGame.level, false, false)
            const spotlightLevel = LEVEL_INFO[activeGame.level]
            return (
              <TiltCard3D intensity={4} glowColor={spotlightTheme.glowColor} className="overflow-hidden">
                <div
                  className="relative p-6 sm:p-7 text-white rounded-[1.75rem]"
                  style={{ background: spotlightTheme.bannerBg }}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/20 to-transparent" />
                  <div className="pointer-events-none absolute right-2 top-0 bottom-0 w-56 opacity-45">
                    <PremiumSceneArtwork gameId={activeGame.id} calmMode={softTheme} />
                  </div>
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex items-center gap-4">
                      <QuestGlyph gameId={activeGame.id} size="xl" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/25 text-white border border-white/30 backdrop-blur-xs">
                            <Sparkles className="w-3 h-3" />
                            Up Next • Step #{activeAssignment.sequence_order || 1}
                          </span>
                          {spotlightLevel && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/35">
                              Level {activeGame.level}: {spotlightLevel.name}
                            </span>
                          )}
                        </div>
                        <h2 className="font-[var(--font-display)] font-bold text-2xl sm:text-3xl text-white drop-shadow-xs">
                          {activeGame.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-white/90 font-medium line-clamp-1 mt-0.5">
                          {activeGame.description}
                        </p>
                      </div>
                    </div>

                    <div data-guide="start-quest" className="shrink-0">
                      <GlassLink3D
                        to={`/kid/games/${activeGame.id}`}
                        variant="green"
                        onClick={() => playGameLaunchSound(activeGame.level)}
                        className="w-full md:w-auto px-7 py-4 text-base shadow-xl"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        <span>Play Now</span>
                      </GlassLink3D>
                    </div>
                  </div>
                </div>
              </TiltCard3D>
            )
          })()
        ) : null}

        {/* ── Quest Map & Page Mode Selector ─────────────────────────────── */}
        <div data-guide="learning-path" className="glass-surface-elevated p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/70">
            <div>
              <h3 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                Your Adventure Path
              </h3>
              <p className="text-xs font-medium text-slate-500 mt-0.5">
                Complete one stepping stone to unlock the next.
              </p>
            </div>

            <FloatingPageDock<'winding' | 'grid'>
              layoutId="kid-view-dock"
              activeId={viewMode}
              onChange={setViewMode}
              items={[
                { id: 'winding', label: 'Path Map', icon: <Map className="w-3.5 h-3.5" /> },
                { id: 'grid', label: 'Cards', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>

          {loading ? (
            <SkeletonCurriculum count={4} />
          ) : assignments.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm font-medium bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
              No quests assigned yet. Check back with your teacher soon.
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {viewMode === 'winding' ? (
                <motion.div
                  key="kid-path"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.2 }}
                  className="py-4 max-w-lg mx-auto flex flex-col items-center"
                >
                  {assignments.map((asg, idx) => {
                    const g = getGameById(asg.game_id)
                    const prevGame = idx > 0 ? getGameById(assignments[idx - 1].game_id) : undefined
                    const levelNum = g?.level || 1
                    const showUnitBanner = idx === 0 || (prevGame && prevGame.level !== levelNum)
                    const unitMeta = LEVEL_INFO[levelNum] || {
                      name: `Unit ${levelNum}`,
                      color: '#1CB0F6',
                      description: 'Keep building skills step by step',
                    }

                    const isCompleted = asg.status === 'completed'
                    const isCurrent = asg.id === activeAssignment?.id
                    const isPlayable = isCompleted || isCurrent || asg.is_unlocked === 1
                    const offsetPattern = [0, -54, -22, 34, 54, 18]
                    const xOffset = offsetPattern[idx % offsetPattern.length]
                    const prevXOffset = idx > 0 ? offsetPattern[(idx - 1) % offsetPattern.length] : 0
                    const svgCenter = 120
                    const x1 = svgCenter + prevXOffset
                    const x2 = svgCenter + xOffset
                    const strokeColor = isCompleted ? '#58CC02' : isCurrent ? '#1CB0F6' : '#CBD5E1'
                    const stepBg = isCompleted
                      ? 'bg-gradient-to-b from-[#66DE0A] to-[#4FB802] text-white border-2 border-emerald-300'
                      : isCurrent
                      ? 'bg-gradient-to-b from-[#2CC2FF] to-[#0A98DC] text-white border-2 border-sky-200'
                      : 'bg-white/95 text-slate-800 border-2 border-slate-200'
                    const stepLip = isCompleted ? '#3D8E02' : isCurrent ? '#0369A1' : '#94A3B8'

                    return (
                      <div key={asg.id || idx} className="w-full flex flex-col items-center">
                        {showUnitBanner && (
                          <div
                            className={`w-full mb-5 ${idx > 0 ? 'mt-7' : 'mt-1'} px-5 py-3.5 rounded-2xl text-white quest-chapter-banner quest-gleam-sweep flex items-center justify-between gap-3`}
                            style={{
                              background: `linear-gradient(135deg, ${unitMeta.color}, #0284C7 145%)`,
                            }}
                          >
                            <div>
                              <div className="text-[10px] font-black uppercase tracking-widest opacity-85">
                                Unit {levelNum} • Chapter
                              </div>
                              <div className="font-[var(--font-display)] font-bold text-base sm:text-lg leading-tight">
                                {unitMeta.name}
                              </div>
                              <div className="text-[11px] opacity-85 font-medium line-clamp-1">
                                {unitMeta.description}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-white/20 border border-white/30 text-[11px] font-bold whitespace-nowrap">
                              L{levelNum}
                            </span>
                          </div>
                        )}

                        {idx > 0 && !showUnitBanner && (
                          <svg
                            width={240}
                            height={48}
                            viewBox="0 0 240 48"
                            className="overflow-visible pointer-events-none my-0.5"
                            aria-hidden
                          >
                            <path
                              d={`M ${x1} 2 C ${x1} 24, ${x2} 24, ${x2} 46`}
                              fill="none"
                              stroke={strokeColor}
                              strokeOpacity={isCompleted || isCurrent ? 0.3 : 0.4}
                              strokeWidth={6}
                              strokeLinecap="round"
                            />
                            <path
                              d={`M ${x1} 2 C ${x1} 24, ${x2} 24, ${x2} 46`}
                              fill="none"
                              stroke={strokeColor}
                              strokeWidth={3.2}
                              strokeLinecap="round"
                              strokeDasharray="6 6"
                              className={!softTheme && (isCompleted || isCurrent) ? 'animate-flow-dash' : ''}
                            />
                          </svg>
                        )}

                        <div
                          className="relative flex flex-col items-center my-2"
                          style={{ transform: `translateX(${xOffset}px)` }}
                        >
                          {isCurrent && (
                            <motion.div
                              animate={softTheme ? undefined : { y: [0, -5, 0] }}
                              transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
                              className="relative mb-2.5 px-3.5 py-1 rounded-full bg-white text-[#1CB0F6] border-2 border-[#1CB0F6] text-[11px] font-black uppercase tracking-wider shadow-md flex items-center gap-1"
                            >
                              <span>Start</span>
                              <XpStarEmblem size={13} />
                              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-white border-r-2 border-b-2 border-[#1CB0F6] rotate-45" />
                            </motion.div>
                          )}

                          <div className="relative flex items-center justify-center">
                            {isCurrent && (
                              <div className="absolute -inset-3 rounded-full border-4 border-[#1CB0F6]/45 duo-pulse-ring pointer-events-none" />
                            )}

                            {isCompleted && (
                              <span
                                className="absolute -top-2 -right-2 z-10 w-7 h-7 rounded-full bg-amber-400 border-2 border-white shadow-sm flex items-center justify-center text-white"
                                title="Mastered Quest"
                              >
                                <Crown className="w-3.5 h-3.5 fill-current" />
                              </span>
                            )}

                            {isPlayable && g ? (
                              <Link
                                to={`/kid/games/${g.id}`}
                                onClick={() => playGameLaunchSound(g.level)}
                                style={{ '--step-lip': stepLip } as React.CSSProperties}
                                className={`w-22 h-22 rounded-full flex flex-col items-center justify-center no-underline quest-step-3d ${stepBg}`}
                              >
                                <div className="w-12 h-12 rounded-2xl bg-white/95 shadow-xs flex items-center justify-center">
                                  {isCompleted ? (
                                    <XpStarEmblem size={30} />
                                  ) : (
                                    <QuestGlyph gameId={g.id} size="sm" framed={false} />
                                  )}
                                </div>
                                <span className="text-[10px] font-mono font-bold mt-1 tabular-nums opacity-95">
                                  #{asg.sequence_order || idx + 1}
                                </span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => playGentleNudge()}
                                title="Finish the earlier step first"
                                style={{ '--step-lip': '#cbd5e1' } as React.CSSProperties}
                                className="w-20 h-20 rounded-full bg-slate-100 border-2 border-slate-200 flex flex-col items-center justify-center text-slate-400 cursor-pointer quest-step-3d hover:bg-slate-200/70"
                              >
                                <Lock className="w-5 h-5" />
                                <span className="text-[10px] font-mono font-bold mt-0.5 tabular-nums">
                                  #{asg.sequence_order || idx + 1}
                                </span>
                              </button>
                            )}
                          </div>

                          <div className="mt-2.5 text-center max-w-[156px]">
                            <div className="font-[var(--font-display)] font-bold text-xs text-slate-900 leading-tight">
                              {g?.name || asg.game_id}
                            </div>
                            <div className="text-[11px] font-semibold mt-0.5">
                              {isCompleted ? (
                                <span className="text-[#58CC02]">Mastered</span>
                              ) : isCurrent ? (
                                <span className="text-[#1CB0F6]">Ready to Play</span>
                              ) : (
                                <span className="text-slate-400">Locked</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}

                  {/* End-of-Path 3D Milestone Treasure Chest */}
                  <div className="mt-7 pt-5 border-t border-dashed border-slate-200/80 w-full flex flex-col items-center text-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                      <Gift className="w-3.5 h-3.5" />
                      Milestone Treasure Chest
                    </span>
                    <Suspense fallback={<div className="w-24 h-24 rounded-3xl bg-emerald-100/70" />}>
                      <Kid3DOrb
                        variant="chest"
                        sizePx={116}
                        unlocked={completedCount > 0}
                        ariaLabel="Open Milestone Sticker Vault"
                        onClick={() => {
                          playFanfare()
                          setConfettiBurst(true)
                          setShowStickers(true)
                          window.setTimeout(() => setConfettiBurst(false), 1100)
                        }}
                      />
                    </Suspense>
                    <p className="text-xs font-medium text-slate-500 max-w-xs">
                      Tap the 3D treasure chest anytime to open your earned Sticker Vault.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="kid-grid"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.2 }}
                  className="grid sm:grid-cols-2 md:grid-cols-3 gap-4"
                >
                  {assignments.map((asg, idx) => {
                    const g = getGameById(asg.game_id)
                    if (!g) return null
                    const isCompleted = asg.status === 'completed'
                    const isCurrent = asg.id === activeAssignment?.id
                    const isPlayable = isCompleted || isCurrent || asg.is_unlocked === 1

                    return (
                      <PremiumGameCard
                        key={asg.id || idx}
                        game={g}
                        stepOrder={asg.sequence_order || idx + 1}
                        difficulty={asg.difficulty}
                        isCompleted={isCompleted}
                        isCurrent={isCurrent}
                        isUnlocked={isPlayable}
                        compact
                        unlockAfterStep={asg.sequence_order ? asg.sequence_order - 1 : idx}
                      />
                    )
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Interactive 3D Pets Companion */}
      <SquirrelGuideCompanion studentName={studentFirstName} guideTargets={squirrelGuideTargets} />

      {/* Sticker Album Modal */}
      <AnimatePresence>
        {showStickers && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sky-900/25 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="glass-surface-elevated p-6 sm:p-8 max-w-2xl w-full rounded-3xl space-y-5 relative"
            >
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 flex items-center justify-center shrink-0 -my-1">
                    <Suspense fallback={<Trophy className="w-7 h-7 text-[#FF9600]" />}>
                      <Kid3DOrb variant="trophy" sizePx={68} ariaLabel="3D Explorer Trophy" />
                    </Suspense>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold font-[var(--font-display)] text-slate-900">
                      {studentFirstName}&apos;s Sticker Vault
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      3D Badges &amp; rewards unlocked through daily quests
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStickers(false)}
                  className="w-9 h-9 rounded-full glass-pill hover:bg-white text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {STICKER_COLLECTION.map((badge) => (
                  <div
                    key={badge.id}
                    className={`p-4 rounded-2xl border text-center flex flex-col items-center gap-2 ${badge.unlocked
                      ? 'glass-surface border-amber-200/80'
                      : 'bg-slate-50/70 border-slate-200/70 opacity-60'
                      }`}
                  >
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm bg-gradient-to-tr border border-white ${badge.color}`}
                    >
                      {badge.unlocked ? (
                        <QuestGlyph gameId={badge.gameId} size="sm" framed={false} />
                      ) : (
                        <Lock className="w-6 h-6 text-slate-400" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-[var(--font-display)] font-bold text-xs text-slate-900">
                        {badge.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{badge.desc}</p>
                    </div>
                    {badge.unlocked && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3 text-[#58CC02]" /> Unlocked
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <GlassButton3D
                  variant="blue"
                  onClick={() => {
                    playFanfare()
                    setShowStickers(false)
                  }}
                  className="px-6 py-2.5 text-xs"
                >
                  Back to Quests →
                </GlassButton3D>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <CalmBreatherModal open={showBreather} onClose={() => setShowBreather(false)} />

      <ProfileSettingsModal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        portalRole="kid"
        accountKeyOverride={kidProfileKey}
        seed={{
          displayName: kidFullName,
          avatar: kidAvatar,
          className: kidClassName,
          schoolName: kidSchoolName,
          teacherName: kidTeacherName,
          age: studentProfile?.age ?? 7,
          bio: kidBio,
          learningGoals: studentProfile?.learning_objectives,
          studentId: studentProfile?.student_id || childId || 'STU-1001',
        }}
        onSaved={(saved) =>
          setStudentProfile((prev: any) =>
            prev
              ? {
                ...prev,
                full_name: saved.displayName,
                avatar: saved.avatar,
                age: saved.age,
                class_name: saved.className,
                school_name: saved.schoolName,
                teacher_name: saved.teacherName,
              }
              : prev
          )
        }
      />
    </div>
  )
}
