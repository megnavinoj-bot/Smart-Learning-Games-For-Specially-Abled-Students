import { lazy, Suspense, useEffect, useState } from 'react'
import { CheckCircle2, FileText, RotateCcw, Save, Scale, Sparkles, Sliders } from 'lucide-react'
import {
  DEFAULT_BAND_WEIGHTS,
  getAccountProfileKey,
  useAuthStore,
  type BandSectionWeights,
} from '../store/authStore'
import { buildStudentAISynthesis } from '../utils/aiStudentInsights'
import { playSuccessChime, playTapSound } from '../utils/soundFx'
import UserAvatar from './UserAvatar'
import { GlassButton3D, TiltCard3D } from './PremiumMotion'

const Teacher3DStage = lazy(() => import('./Teacher3DStage'))

interface TeacherBandWeightsEditorProps {
  students: any[]
  selectedStudentId: string
  selectedStudentDetail: any
  dashboardData: any
  teacherDisplayName: string
  teacherSchoolName: string
  onOpenStudentReport: (studentId: string) => void
}

const PRESET_MATRICES: Array<{
  id: string
  label: string
  desc: string
  weights: BandSectionWeights
}> = [
  {
    id: 'balanced',
    label: 'Balanced Clinical (40/20/15/15/10)',
    desc: 'Even blend across 15 games, domains, teacher logs, parent home inputs & practice.',
    weights: { gamesScoreWeight: 40, domainProfileWeight: 20, teacherObsWeight: 15, parentObsWeight: 15, practiceVolumeWeight: 10 },
  },
  {
    id: 'games',
    label: 'Gameplay Mastery Focus (55/15/10/10/10)',
    desc: 'Emphasizes objective in-game telemetry and multi-level quest completion.',
    weights: { gamesScoreWeight: 55, domainProfileWeight: 15, teacherObsWeight: 10, parentObsWeight: 10, practiceVolumeWeight: 10 },
  },
  {
    id: 'observations',
    label: 'Teacher & Parent Evidence (25/15/25/25/10)',
    desc: 'Prioritizes educator classroom observations and parent home rating logs.',
    weights: { gamesScoreWeight: 25, domainProfileWeight: 15, teacherObsWeight: 25, parentObsWeight: 25, practiceVolumeWeight: 10 },
  },
  {
    id: 'consistency',
    label: 'Habits & Consistency (30/25/15/15/15)',
    desc: 'Highlights domain stability, steady attendance, and engagement stamina.',
    weights: { gamesScoreWeight: 30, domainProfileWeight: 25, teacherObsWeight: 15, parentObsWeight: 15, practiceVolumeWeight: 15 },
  },
]

const SECTION_META: Array<{
  field: keyof BandSectionWeights
  keyMatch: 'gamesScore' | 'domainProfile' | 'teacherObs' | 'parentObs' | 'practiceVolume'
  accent: string
  glow: string
}> = [
  { field: 'gamesScoreWeight', keyMatch: 'gamesScore', accent: 'text-[#1CB0F6]', glow: 'rgba(28, 176, 246, 0.14)' },
  { field: 'domainProfileWeight', keyMatch: 'domainProfile', accent: 'text-indigo-600', glow: 'rgba(99, 102, 241, 0.14)' },
  { field: 'teacherObsWeight', keyMatch: 'teacherObs', accent: 'text-emerald-600', glow: 'rgba(16, 185, 129, 0.14)' },
  { field: 'parentObsWeight', keyMatch: 'parentObs', accent: 'text-amber-600', glow: 'rgba(245, 158, 11, 0.14)' },
  { field: 'practiceVolumeWeight', keyMatch: 'practiceVolume', accent: 'text-violet-600', glow: 'rgba(139, 92, 246, 0.14)' },
]

export default function TeacherBandWeightsEditor({
  students,
  selectedStudentId,
  selectedStudentDetail,
  dashboardData,
  teacherDisplayName,
  teacherSchoolName,
  onOpenStudentReport,
}: TeacherBandWeightsEditorProps) {
  const {
    defaultBandWeights,
    studentBandWeights,
    uploadedStudentRecords,
    gamesCompleted,
    profiles,
    saveDefaultBandWeights,
    saveStudentBandWeights,
    clearStudentBandWeights,
  } = useAuthStore()

  // 'classroom' edits global default matrix; otherwise edits specific studentId override
  const [scopeTarget, setScopeTarget] = useState<'classroom' | string>('classroom')
  const [previewStuId, setPreviewStuId] = useState<string>(selectedStudentId || students[0]?.id || 'STU-1001')
  const [draftWeights, setDraftWeights] = useState<BandSectionWeights>({ ...defaultBandWeights })
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    if (scopeTarget === 'classroom') {
      setDraftWeights({ ...defaultBandWeights })
    } else {
      setDraftWeights({ ...(studentBandWeights[scopeTarget] || defaultBandWeights) })
      setPreviewStuId(scopeTarget)
    }
  }, [scopeTarget, defaultBandWeights, studentBandWeights])

  const previewStudent =
    (selectedStudentDetail && selectedStudentDetail.id === previewStuId ? selectedStudentDetail : null) ||
    students.find((s) => s.id === previewStuId) ||
    students[0]

  const stuCustom = previewStudent ? profiles[getAccountProfileKey('kid', undefined, previewStudent.id)] : undefined
  const stuName = stuCustom?.displayName || previewStudent?.full_name || 'Student'
  const stuAvatar = stuCustom?.avatar || previewStudent?.avatar || 'boy-1'

  const localUploads = uploadedStudentRecords[previewStuId] || []
  const teacherObsCombined = [
    ...(Array.isArray(previewStudent?.teacher_observations) ? previewStudent.teacher_observations : []),
    ...(dashboardData?.recent_teacher_observations || []).filter(
      (o: any) => !o.student_id || o.student_id === previewStuId
    ),
    ...localUploads.filter((r) => r.source === 'Educator'),
  ]
  const parentObsCombined = [
    ...(Array.isArray(previewStudent?.parent_observations) ? previewStudent.parent_observations : []),
    ...(dashboardData?.recent_parent_observations || []).filter(
      (o: any) => !o.student_id || o.student_id === previewStuId
    ),
    ...localUploads.filter((r) => r.source === 'Parent'),
  ]
  const parentFeedbackCombined = [
    ...(Array.isArray(previewStudent?.parent_feedback) ? previewStudent.parent_feedback : []),
    ...localUploads.filter((r) => r.source === 'Parent Feedback'),
  ]

  const liveSynthesis = buildStudentAISynthesis({
    student: previewStudent || {},
    assignments: previewStudent?.assignments || [],
    sessionHistory: previewStudent?.session_history || [],
    clientGamesCompleted: gamesCompleted,
    teacherObservations: teacherObsCombined,
    parentObservations: parentObsCombined,
    parentFeedback: parentFeedbackCombined,
    weights: draftWeights,
    weightSourceLabel:
      scopeTarget === 'classroom' ? 'Classroom Default Preview' : `Custom Weights (${stuName})`,
    portalSource: 'Teacher Educator Console',
    downloadedBy: teacherDisplayName,
    schoolName: teacherSchoolName,
    educatorName: teacherDisplayName,
    studentAvatarOverride: stuAvatar,
  })

  const rawSum =
    draftWeights.gamesScoreWeight +
    draftWeights.domainProfileWeight +
    draftWeights.teacherObsWeight +
    draftWeights.parentObsWeight +
    draftWeights.practiceVolumeWeight

  const handleAutoBalance100 = () => {
    playTapSound()
    if (rawSum <= 0) {
      setDraftWeights({ ...DEFAULT_BAND_WEIGHTS })
      return
    }
    const keys: Array<keyof BandSectionWeights> = [
      'gamesScoreWeight',
      'domainProfileWeight',
      'teacherObsWeight',
      'parentObsWeight',
      'practiceVolumeWeight',
    ]
    const scaled = keys.map((k) => Math.round((draftWeights[k] / rawSum) * 100))
    const diff = 100 - scaled.reduce((a, b) => a + b, 0)
    scaled[0] = Math.max(0, scaled[0] + diff)
    setDraftWeights({
      gamesScoreWeight: scaled[0],
      domainProfileWeight: scaled[1],
      teacherObsWeight: scaled[2],
      parentObsWeight: scaled[3],
      practiceVolumeWeight: scaled[4],
    })
  }

  const handleSaveWeights = () => {
    playSuccessChime()
    if (scopeTarget === 'classroom') {
      saveDefaultBandWeights(draftWeights)
      setSavedNotice('Classroom Default Band Weights saved cleanly across all unassigned students & PDFs.')
    } else {
      saveStudentBandWeights(scopeTarget, draftWeights)
      setSavedNotice(`Custom Band Weights saved specifically for ${stuName} (${scopeTarget}).`)
    }
    window.setTimeout(() => setSavedNotice(null), 4500)
  }

  const handleRevertStudent = () => {
    if (scopeTarget === 'classroom') return
    playTapSound()
    clearStudentBandWeights(scopeTarget)
    setDraftWeights({ ...defaultBandWeights })
    setSavedNotice(`${stuName} reverted to Classroom Default Matrix.`)
    window.setTimeout(() => setSavedNotice(null), 3500)
  }

  return (
    <div className="space-y-6">
      {/* 3D Hero Header (80% White / #30BBFA Azure Blue) */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-[0_20px_44px_-14px_rgba(48,187,250,0.42)] border-2 border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="shrink-0 -my-1">
            <Suspense fallback={<div className="w-[82px] h-[82px]" />}>
              <Teacher3DStage variant="compass" sizePx={82} ariaLabel="Educator Weighted Band Matrix 3D Stage" />
            </Suspense>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white text-[#0284C7] border border-white">
                <Scale className="w-3 h-3" /> Teacher-Only Calibration
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/20 text-white border border-white/30">
                Multi-Source Audit Equation
              </span>
            </div>
            <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl">
              Band Score Weights &amp; Formula Studio
            </h2>
            <p className="text-xs text-sky-50/95 max-w-2xl">
              Control exact weights across Game Marks, 6-Domain Profile, Teacher Notes, Parent Home Uploads &amp; Practice Time — per student or schoolwide. Reports automatically show parents and stakeholders how the final Band is calculated (read-only).
            </p>
          </div>
        </div>

        {/* Live Resulting Band Preview Box */}
        <div className="p-4 rounded-2xl bg-white/95 border border-white shadow-md shrink-0 flex items-center gap-4">
          <UserAvatar avatar={stuAvatar} name={stuName} size="sm" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
              Live Preview • {stuName.split(' ')[0]}
            </div>
            <div className="font-[var(--font-display)] font-bold text-3xl text-slate-900 tabular-nums leading-tight">
              {liveSynthesis.bandEvaluation.aiSuggestedBand.toFixed(1)}
              <span className="text-sm font-mono text-[#0284C7]"> / 10.0</span>
            </div>
            <div className="text-[10px] font-mono text-emerald-700 font-bold">
              Base Sum: {liveSynthesis.bandEvaluation.weightedBaseBand.toFixed(2)} pts
            </div>
          </div>
        </div>
      </div>

      {/* Editing Target Scope & Student Override Switcher */}
      <div className="glass-surface-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
              1. Choose What You Are Editing
            </h3>
            <p className="text-xs text-slate-500">
              Set the classroom-wide default or customize weights for an individual student.
            </p>
          </div>
          {scopeTarget !== 'classroom' && studentBandWeights[scopeTarget] && (
            <button
              type="button"
              onClick={handleRevertStudent}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Revert Student to Classroom Default</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound()
              setScopeTarget('classroom')
            }}
            className={`px-3.5 py-2 rounded-2xl border-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
              scopeTarget === 'classroom'
                ? 'border-[#1CB0F6] bg-sky-50 text-sky-950 shadow-sm'
                : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[#1CB0F6]" />
            <span>Classroom Default Matrix</span>
          </button>

          {students.map((stu) => {
            const cProf = profiles[getAccountProfileKey('kid', undefined, stu.id)]
            const sName = cProf?.displayName || stu.full_name
            const sAvatar = cProf?.avatar || stu.avatar
            const hasOverride = Boolean(studentBandWeights[stu.id])
            const active = scopeTarget === stu.id
            return (
              <button
                key={stu.id}
                type="button"
                onClick={() => {
                  playTapSound()
                  setScopeTarget(stu.id)
                }}
                className={`px-3.5 py-2 rounded-2xl border-2 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all ${
                  active
                    ? 'border-amber-400 bg-amber-50 text-amber-950 shadow-sm'
                    : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserAvatar avatar={sAvatar} name={sName} size="xs" />
                <span>{sName}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                    hasOverride ? 'bg-amber-200/80 text-amber-900' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {hasOverride ? 'Custom' : 'Default'}
                </span>
              </button>
            )
          })}
        </div>

        {/* If editing Classroom Default, let educator pick which student to preview live marks against */}
        {scopeTarget === 'classroom' && students.length > 1 && (
          <div className="pt-2 border-t border-slate-200/60 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Preview live calculation with learner:</span>
            {students.map((stu) => {
              const sName = profiles[getAccountProfileKey('kid', undefined, stu.id)]?.displayName || stu.full_name
              return (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => setPreviewStuId(stu.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    previewStuId === stu.id ? 'bg-[#0284C7] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {sName}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Quick Presets */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PRESET_MATRICES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              playTapSound()
              setDraftWeights({ ...p.weights })
            }}
            className="text-left p-4 rounded-2xl glass-surface hover:bg-white border border-slate-200/80 hover:border-[#1CB0F6] transition-all cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Sparkles className="w-3.5 h-3.5 text-[#1CB0F6] shrink-0" />
              <span>{p.label}</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">{p.desc}</p>
          </button>
        ))}
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#58CC02] shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Interactive 5-Section Weight Matrix Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {SECTION_META.map((meta) => {
          const item = liveSynthesis.bandEvaluation.weightBreakdown.find((w) => w.key === meta.keyMatch)
          if (!item) return null
          const val = draftWeights[meta.field]
          return (
            <TiltCard3D
              key={meta.field}
              intensity={3}
              glowColor={meta.glow}
              className="glass-surface-elevated p-5 space-y-3 border border-slate-200/80 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-[var(--font-display)] font-bold text-sm text-slate-900">{item.label}</h4>
                    <p className="text-[11px] text-slate-500">{item.dataSourceSummary}</p>
                  </div>
                  <span className={`font-mono font-bold text-lg tabular-nums ${meta.accent}`}>
                    {val}%
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-700 leading-snug">
                  <strong className="text-slate-900">Evidence:</strong> {item.rawEvidenceDetail}
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={val}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({ ...prev, [meta.field]: Math.max(0, Number(e.target.value)) }))
                    }
                    className="flex-1 accent-[#1CB0F6] cursor-pointer"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={val}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({
                        ...prev,
                        [meta.field]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-16 px-2 py-1 rounded-xl border border-slate-200 bg-white text-center font-mono text-xs font-bold"
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100">
                  <span className="text-slate-500">
                    Section Score: <strong className="text-slate-900">{item.sectionScoreOutOf10.toFixed(1)}/10</strong>
                  </span>
                  <span className="text-emerald-700 font-bold">
                    +{item.weightedPoints.toFixed(2)} pts ({item.normalizedWeightPct.toFixed(0)}% share)
                  </span>
                </div>
              </div>
            </TiltCard3D>
          )
        })}

        {/* Bottom Formula Total & Action Card */}
        <div className="rounded-3xl bg-gradient-to-br from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white p-5 border-2 border-white/75 flex flex-col justify-between gap-4 shadow-lg">
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-100">
              Complete Formula Sum
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-sky-50">Raw Weight Sum:</span>
              <span
                className={`font-mono font-bold text-base ${
                  rawSum === 100 ? 'text-white' : 'text-amber-200'
                }`}
              >
                {rawSum}% {rawSum !== 100 && '(Auto-normalized)'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-white bg-white/15 p-2.5 rounded-xl border border-white/25 leading-relaxed">
              {liveSynthesis.bandEvaluation.weightBreakdown
                .map((w) => `${w.sectionScoreOutOf10.toFixed(1)}×${w.normalizedWeightPct.toFixed(0)}%`)
                .join(' + ')}
              {liveSynthesis.bandEvaluation.rigorAdjustment !== 0
                ? ` ${liveSynthesis.bandEvaluation.rigorAdjustment.toFixed(2)} adj`
                : ''}{' '}
              = <strong className="text-amber-200">{liveSynthesis.bandEvaluation.aiSuggestedBand.toFixed(1)} / 10</strong>
            </p>
          </div>

          <div className="space-y-2">
            {rawSum !== 100 && (
              <button
                type="button"
                onClick={handleAutoBalance100}
                className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-amber-200 cursor-pointer transition-colors"
              >
                Auto-Balance Total to 100%
              </button>
            )}
            <GlassButton3D variant="amber" onClick={handleSaveWeights} className="w-full py-2.5 text-xs">
              <Save className="w-3.5 h-3.5" />
              <span>Save {scopeTarget === 'classroom' ? 'Classroom Matrix' : `${stuName.split(' ')[0]}'s Weights`}</span>
            </GlassButton3D>
            <GlassButton3D
              variant="blue"
              onClick={() => onOpenStudentReport(previewStuId)}
              className="w-full py-2.5 text-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Inspect Report With These Weights</span>
            </GlassButton3D>
          </div>
        </div>
      </div>
    </div>
  )
}
