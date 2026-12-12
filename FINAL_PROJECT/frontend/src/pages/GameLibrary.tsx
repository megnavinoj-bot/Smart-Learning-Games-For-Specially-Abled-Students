import { Link } from 'react-router-dom'
import { useState, useEffect, lazy, Suspense } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, LayoutGrid, Target, CheckCircle2, Wind, Compass } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import { getGameById, LEVEL_INFO } from '../data/games'
import { apiGetStudentAssignments, apiGetStudentProfile } from '../api/client'
import { SkeletonCard } from '../components/SkeletonLoader'
import QuestGlyph, { SkillSparkMark, XpStarEmblem } from '../components/QuestGlyph'
import PremiumGameCard from '../components/PremiumGameCard'
import SquirrelGuideCompanion, { type SquirrelGuideTarget } from '../components/SquirrelGuideCompanion'
import CalmBreatherModal from '../components/CalmBreatherModal'
import { AmbientAuroraBg, FloatingPageDock } from '../components/PremiumMotion'
import { playTapSound } from '../utils/soundFx'

const Kid3DOrb = lazy(() => import('../components/Kid3DOrb'))

export default function GameLibrary() {
  const [assignments, setAssignments] = useState<any[]>([])
  const [studentProfile, setStudentProfile] = useState<any>(null)
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'completed'>('all')
  const [levelFilter, setLevelFilter] = useState<number | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [showBreather, setShowBreather] = useState(false)
  const { name, childId, role } = useAuthStore()
  const calmMode = useSensoryStore((s) => s.calmMode)
  const isTeacher = role === 'teacher'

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

  const activeAssignment =
    assignments.find(
      (a) => a.status !== 'completed' && (a.is_unlocked === 1 || a.is_unlocked === true)
    ) ||
    assignments.find((a) => a.status !== 'completed') ||
    assignments[0]

  const filteredAssignments = assignments.filter((asg) => {
    const game = getGameById(asg.game_id)
    if (levelFilter !== 'all' && game?.level !== levelFilter) return false
    if (filterStatus === 'completed') return asg.status === 'completed'
    if (filterStatus === 'active') return asg.id === activeAssignment?.id || asg.is_unlocked === 1
    return true
  })

  return (
    <div
      className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${calmMode ? 'calm-theme bg-[#F4F7F3]' : 'hero-mesh-bg'
        }`}
    >
      <AmbientAuroraBg />

      {/* Top Glass Header */}
      <div className="sticky top-0 z-50 px-3 sm:px-6 pt-3 pointer-events-none">
        <nav className="max-w-5xl mx-auto rounded-2xl glass-surface px-4 h-16 flex items-center justify-between pointer-events-auto">
          <Link
            to={isTeacher ? '/teacher' : '/kid'}
            onClick={() => playTapSound()}
            className="inline-flex items-center gap-2 no-underline text-slate-600 hover:text-slate-900 font-bold text-xs sm:text-sm px-3 py-1.5 rounded-xl glass-pill"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isTeacher ? 'Educator Console' : 'Quest Map'}</span>
          </Link>

          <div className="flex items-center gap-2">
            <SkillSparkMark size={36} animated />
            <span className="font-[var(--font-display)] font-bold text-lg text-slate-900">
              Skill<span className="text-[#58CC02]">Spark</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isTeacher && (
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  setShowBreather(true)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-pill hover:bg-white text-xs font-bold text-teal-700 cursor-pointer"
              >
                <Wind className="w-3.5 h-3.5 text-teal-600" />
                <span className="hidden sm:inline">20s Breather</span>
              </button>
            )}
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-full glass-pill text-indigo-700">
              {isTeacher ? 'Teacher All-Access' : studentProfile?.student_id || childId || 'STU-1001'}
            </span>
          </div>
        </nav>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 relative z-10 space-y-6">
        {/* Clean Header Banner + Level Chapter Strip */}
        <div className="glass-surface-elevated p-6 sm:p-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center justify-center shrink-0 -my-2">
                <Suspense fallback={<XpStarEmblem size={40} />}>
                  <Kid3DOrb variant="gem" sizePx={70} ariaLabel="Interactive Quest Crystal" />
                </Suspense>
              </div>
              <div>
                <h1 className="font-[var(--font-display)] font-bold text-2xl sm:text-3xl text-slate-900">
                  {isTeacher ? 'Quest Testing Library' : 'My Assigned Quests'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                  {isTeacher
                    ? 'Launch and test any game freely without sequence locks.'
                    : 'Activities curated step-by-step across 5 developmental units.'}
                </p>
              </div>
            </div>

            <div data-guide="library-filters" className="shrink-0">
              <FloatingPageDock<'all' | 'active' | 'completed'>
                layoutId="library-filter-dock"
                activeId={filterStatus}
                onChange={setFilterStatus}
                items={[
                  {
                    id: 'all',
                    label: `All (${assignments.length})`,
                    icon: <LayoutGrid className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'active',
                    label: `Ready (${assignments.filter((a) => a.is_unlocked === 1 && a.status !== 'completed').length})`,
                    icon: <Target className="w-3.5 h-3.5" />,
                  },
                  {
                    id: 'completed',
                    label: `Mastered (${assignments.filter((a) => a.status === 'completed').length})`,
                    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                  },
                ]}
              />
            </div>
          </div>

          {/* 5-Level Chapter Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setLevelFilter('all')
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
                levelFilter === 'all'
                  ? 'bg-[#0284C7] text-white border-[#30BBFA] shadow-sm'
                  : 'bg-white/80 text-slate-600 border-slate-200 hover:bg-white'
              }`}
            >
              All 5 Units
            </button>
            {[1, 2, 3, 4, 5].map((lvl) => {
              const info = LEVEL_INFO[lvl]
              const inLevel = assignments.filter((a) => getGameById(a.game_id)?.level === lvl)
              const doneInLevel = inLevel.filter((a) => a.status === 'completed').length
              const active = levelFilter === lvl
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    playTapSound()
                    setLevelFilter(lvl)
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'text-white shadow-sm'
                      : 'bg-white/80 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                  style={active ? { backgroundColor: info?.color || '#1CB0F6', borderColor: info?.color || '#1CB0F6' } : undefined}
                >
                  <span>Unit {lvl}: {info?.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {doneInLevel}/{inLevel.length}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-5">
            <SkeletonCard count={6} />
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="glass-surface-elevated p-12 text-center text-slate-400">
            <p className="font-bold text-slate-600">No quests match this filter yet.</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${filterStatus}-${levelFilter}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="grid sm:grid-cols-2 md:grid-cols-3 gap-5"
            >
              {filteredAssignments.map((asg, idx) => {
                const game = getGameById(asg.game_id)
                if (!game) return null
                const isCompleted = asg.status === 'completed'
                const isCurrent = asg.id === activeAssignment?.id
                const isUnlocked = isTeacher || isCompleted || isCurrent || asg.is_unlocked === 1

                return (
                  <motion.div
                    key={asg.id || idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.035, 0.24), duration: 0.25 }}
                  >
                    <PremiumGameCard
                      game={game}
                      stepOrder={asg.sequence_order || idx + 1}
                      difficulty={asg.difficulty}
                      isCompleted={isCompleted}
                      isCurrent={isCurrent}
                      isUnlocked={isUnlocked}
                      isTeacher={isTeacher}
                      guideTag={isCurrent ? 'active-mission' : undefined}
                      unlockAfterStep={asg.sequence_order ? asg.sequence_order - 1 : idx}
                    />
                  </motion.div>
                )
              })}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {!isTeacher && (() => {
        const activeGame = activeAssignment ? getGameById(activeAssignment.game_id) : undefined
        const targets: SquirrelGuideTarget[] = [
          ...(activeGame
            ? [
              {
                id: 'active-mission',
                selector: '[data-guide="active-mission"]',
                label: `Play ${activeGame.name}`,
                message: `Here is your next adventure "${activeGame.name}". Tap Play when ready.`,
                icon: <QuestGlyph gameId={activeGame.id} size="sm" framed={false} className="!w-4 !h-4" />,
              },
            ]
            : []),
          {
            id: 'library-filters',
            selector: '[data-guide="library-filters"]',
            label: 'Filter Quests',
            message: 'Switch between All, Ready, and Mastered quests here.',
            icon: <Compass className="w-3.5 h-3.5 text-sky-600" />,
          },
        ]
        return (
          <SquirrelGuideCompanion
            studentName={(studentProfile?.full_name || name || 'Alex').split(' ')[0]}
            guideTargets={targets}
          />
        )
      })()}
      <CalmBreatherModal open={showBreather} onClose={() => setShowBreather(false)} />
    </div>
  )
}
