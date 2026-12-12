import { useEffect, useState } from 'react'
import {
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Gamepad2,
  GraduationCap,
  Pencil,
  Printer,
  Save,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import {
  buildStudentAISynthesis,
  formatCurrentTimestamp,
  getBandTierLabel,
  type DownloadPortalSource,
} from '../utils/aiStudentInsights'
import { generateStudentProgressPdf } from '../utils/pdfReportGenerator'
import {
  apiGetStudentBandCertificate,
  apiSaveStudentBandCertificate,
  apiUpdateStudentSelfProfile,
  apiUpdateTeacherProfile,
  type BandCertificatePayload,
} from '../api/client'
import { getAccountProfileKey, useAuthStore } from '../store/authStore'
import { playSuccessChime, playTapSound } from '../utils/soundFx'
import UserAvatar from './UserAvatar'
import { GlassButton3D } from './PremiumMotion'

export default function AIStudentBriefCard({
  student,
  assignments = [],
  observations = [],
  teacherObservations = [],
  parentObservations = [],
  parentFeedback = [],
  behavioralInsights,
  attentionStatus,
  portalSource,
  downloadedBy,
  schoolName,
  educatorName,
  guardianName,
  studentAvatar,
  canEditBand = false,
  onEditWeights,
  onPrintView,
}: {
  student: any
  assignments?: any[]
  observations?: any[]
  teacherObservations?: any[]
  parentObservations?: any[]
  parentFeedback?: any[]
  behavioralInsights?: { strengths?: string[]; growth_areas?: string[]; confidence_score?: number } | null
  attentionStatus?: string
  portalSource: DownloadPortalSource
  downloadedBy: string
  schoolName?: string
  educatorName?: string
  guardianName?: string
  studentAvatar?: string
  canEditBand?: boolean
  onEditWeights?: () => void
  onPrintView?: () => void
}) {
  const {
    bandCertificates,
    saveBandCertificate,
    profiles,
    gamesCompleted,
    defaultBandWeights,
    studentBandWeights,
    uploadedStudentRecords,
    userId,
    username,
    schoolName: globalSchoolName,
    teacherName: globalTeacherName,
    updateAccountProfile,
    updateInstitutionInfo,
  } = useAuthStore()
  const studentId = student?.student_id || student?.id || 'STU-1001'
  const cachedCert = bandCertificates[studentId]
  const storedKidProfile = profiles[getAccountProfileKey('kid', undefined, studentId)] || {}

  const resolvedStudentAvatar = studentAvatar || storedKidProfile.avatar || student?.avatar || 'preset:boy'
  const resolvedStudentName = storedKidProfile.displayName || student?.full_name || student?.name || 'Alex Miller'

  const [serverCert, setServerCert] = useState<BandCertificatePayload | null>(null)
  const [showRubricDetails, setShowRubricDetails] = useState(true)
  const [showAllGamesTable, setShowAllGamesTable] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [lastDownloadInfo, setLastDownloadInfo] = useState<string | null>(null)

  const resolvedDefaultSchool = (
    storedKidProfile.schoolName ||
    schoolName ||
    student?.school_name ||
    cachedCert?.schoolName ||
    serverCert?.school_name ||
    globalSchoolName ||
    'SkillSpark Inclusive Learning Academy'
  ).trim()
  const resolvedDefaultTeacher = (
    storedKidProfile.teacherName ||
    educatorName ||
    student?.teacher_name ||
    cachedCert?.verifiedByTeacher ||
    serverCert?.verified_by_teacher ||
    globalTeacherName ||
    'Ms. Sarah Wilson (Lead Special Educator)'
  ).trim()

  const [editingAttribution, setEditingAttribution] = useState(false)
  const [draftSchoolName, setDraftSchoolName] = useState<string>(resolvedDefaultSchool)
  const [draftTeacherName, setDraftTeacherName] = useState<string>(resolvedDefaultTeacher)
  const [savingAttribution, setSavingAttribution] = useState(false)
  const [attributionToast, setAttributionToast] = useState<string | null>(null)

  const [draftBand, setDraftBand] = useState<number>(6.5)
  const [draftRemarks, setDraftRemarks] = useState<string>('')
  const [savingBand, setSavingBand] = useState(false)
  const [bandSavedToast, setBandSavedToast] = useState<string | null>(null)

  useEffect(() => {
    setDraftSchoolName(resolvedDefaultSchool)
  }, [studentId, resolvedDefaultSchool])

  useEffect(() => {
    setDraftTeacherName(resolvedDefaultTeacher)
  }, [studentId, resolvedDefaultTeacher])

  useEffect(() => {
    let cancelled = false
    apiGetStudentBandCertificate(studentId)
      .then((res) => {
        if (cancelled) return
        if (res && res.certified && typeof res.teacher_final_band === 'number') {
          setServerCert(res)
          saveBandCertificate(studentId, {
            aiSuggestedBand: Number(res.ai_suggested_band ?? res.teacher_final_band),
            teacherFinalBand: Number(res.teacher_final_band),
            bandTierLabel: res.band_tier_label || getBandTierLabel(Number(res.teacher_final_band)),
            educatorRemarks: res.educator_remarks || '',
            verifiedByTeacher: res.verified_by_teacher || educatorName || 'Lead Educator',
            schoolName: res.school_name || schoolName || globalSchoolName,
            certifiedAt: res.certified_at || formatCurrentTimestamp(),
          })
        } else {
          setServerCert(null)
        }
      })
      .catch(() => {
        // Offline / demo mode relies cleanly on persisted store
      })
    return () => {
      cancelled = true
    }
  }, [studentId, educatorName, schoolName, globalSchoolName, saveBandCertificate])

  const liveSchoolName = draftSchoolName.trim() || resolvedDefaultSchool
  const liveTeacherName = draftTeacherName.trim() || resolvedDefaultTeacher

  const activeOverride = cachedCert
    ? {
        teacherFinalBand: cachedCert.teacherFinalBand,
        educatorRemarks: cachedCert.educatorRemarks,
        verifiedByTeacher: liveTeacherName || cachedCert.verifiedByTeacher,
        schoolName: liveSchoolName || cachedCert.schoolName,
        certifiedAt: cachedCert.certifiedAt,
      }
    : serverCert?.certified
    ? {
        teacherFinalBand: serverCert.teacher_final_band,
        educatorRemarks: serverCert.educator_remarks,
        verifiedByTeacher: liveTeacherName || serverCert.verified_by_teacher,
        schoolName: liveSchoolName || serverCert.school_name,
        certifiedAt: serverCert.certified_at,
      }
    : null

  const activeWeights = studentBandWeights[studentId] || defaultBandWeights
  const activeWeightLabel = studentBandWeights[studentId]
    ? `Custom Profile (${resolvedStudentName})`
    : 'Classroom Default Matrix'
  const localRecords = uploadedStudentRecords[studentId] || []
  const mergedObservations = [...localRecords, ...observations]
  const mergedTeacherObs = [
    ...teacherObservations,
    ...localRecords.filter((r) => r.source === 'Educator'),
    ...(Array.isArray(student?.teacher_observations) ? student.teacher_observations : []),
  ]
  const mergedParentObs = [
    ...parentObservations,
    ...localRecords.filter((r) => r.source === 'Parent'),
    ...(Array.isArray(student?.parent_observations) ? student.parent_observations : []),
  ]
  const mergedParentFeedback = [
    ...parentFeedback,
    ...localRecords.filter((r) => r.source === 'Parent Feedback'),
    ...(Array.isArray(student?.parent_feedback) ? student.parent_feedback : []),
  ]

  const previewReport = buildStudentAISynthesis({
    student: { ...student, full_name: resolvedStudentName },
    assignments,
    sessionHistory: student?.session_history,
    clientGamesCompleted: gamesCompleted,
    observations: mergedObservations,
    teacherObservations: mergedTeacherObs,
    parentObservations: mergedParentObs,
    parentFeedback: mergedParentFeedback,
    weights: activeWeights,
    weightSourceLabel: activeWeightLabel,
    behavioralInsights,
    attentionStatus,
    portalSource,
    downloadedBy,
    schoolName: liveSchoolName,
    educatorName: liveTeacherName,
    guardianName,
    studentAvatarOverride: resolvedStudentAvatar,
    bandOverride: activeOverride,
  })

  const band = previewReport.bandEvaluation
  const marksSum = previewReport.platformMarksSummary

  useEffect(() => {
    setDraftBand(band.teacherFinalBand ?? band.aiSuggestedBand)
    setDraftRemarks(band.educatorRemarks)
    setBandSavedToast(null)
  }, [studentId, band.aiSuggestedBand, band.teacherFinalBand])

  const handleSaveAttribution = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const cleanSchool = draftSchoolName.trim() || 'SkillSpark Inclusive Learning Academy'
    const cleanTeacher = draftTeacherName.trim() || 'Ms. Sarah Wilson (Lead Special Educator)'
    setSavingAttribution(true)
    setAttributionToast(null)
    playTapSound()

    updateInstitutionInfo({ schoolName: cleanSchool, teacherName: cleanTeacher })
    updateAccountProfile(getAccountProfileKey('kid', undefined, studentId), {
      schoolName: cleanSchool,
      teacherName: cleanTeacher,
    })
    if (canEditBand) {
      const tKey = getAccountProfileKey('teacher', userId || 'usr-teacher-01', undefined, username || 'teacher')
      updateAccountProfile(tKey, {
        displayName: cleanTeacher,
        schoolName: cleanSchool,
      })
    }
    if (cachedCert) {
      saveBandCertificate(studentId, {
        ...cachedCert,
        verifiedByTeacher: cleanTeacher,
        schoolName: cleanSchool,
      })
    }

    try {
      await apiUpdateStudentSelfProfile(studentId, {
        school_name: cleanSchool,
        teacher_name: cleanTeacher,
      })
      if (canEditBand) {
        await apiUpdateTeacherProfile({
          display_name: cleanTeacher,
          school_name: cleanSchool,
        })
      }
      if (cachedCert || serverCert?.certified) {
        await apiSaveStudentBandCertificate(studentId, {
          ai_suggested_band: band.aiSuggestedBand,
          ai_breakdown_json: JSON.stringify(band.factors),
          teacher_final_band: band.teacherFinalBand ?? band.effectiveBand,
          band_tier_label: band.effectiveTierLabel,
          educator_remarks: band.educatorRemarks,
          verified_by_teacher: cleanTeacher,
          school_name: cleanSchool,
        })
      }
    } catch {
      // Offline mode safely persists via authStore
    }

    playSuccessChime()
    setDraftSchoolName(cleanSchool)
    setDraftTeacherName(cleanTeacher)
    setEditingAttribution(false)
    setSavingAttribution(false)
    setAttributionToast(`Updated report & certificate headers: ${cleanSchool} • ${cleanTeacher}`)
    window.setTimeout(() => setAttributionToast(null), 4500)
  }

  const handleCertifyBand = async () => {
    const cleanBand = Math.max(0, Math.min(10, Number(draftBand.toFixed(1))))
    const tierLabel = getBandTierLabel(cleanBand)
    const nowFormatted = formatCurrentTimestamp()
    const verifier = liveTeacherName || downloadedBy || 'Lead Educator'
    const cleanSchool = liveSchoolName

    setSavingBand(true)
    setBandSavedToast(null)
    playTapSound()

    updateInstitutionInfo({ schoolName: cleanSchool, teacherName: verifier })
    updateAccountProfile(getAccountProfileKey('kid', undefined, studentId), {
      schoolName: cleanSchool,
      teacherName: verifier,
    })

    saveBandCertificate(studentId, {
      aiSuggestedBand: band.aiSuggestedBand,
      teacherFinalBand: cleanBand,
      bandTierLabel: tierLabel,
      educatorRemarks: draftRemarks.trim() || band.educatorRemarks,
      verifiedByTeacher: verifier,
      schoolName: cleanSchool,
      certifiedAt: nowFormatted,
    })

    try {
      const saved = await apiSaveStudentBandCertificate(studentId, {
        ai_suggested_band: band.aiSuggestedBand,
        ai_breakdown_json: JSON.stringify(band.factors),
        teacher_final_band: cleanBand,
        band_tier_label: tierLabel,
        educator_remarks: draftRemarks.trim() || band.educatorRemarks,
        verified_by_teacher: verifier,
        school_name: cleanSchool,
      })
      setServerCert(saved)
    } catch {
      // Offline mode safely persists via authStore
    }

    playSuccessChime()
    setBandSavedToast(
      `Official Certificate Band ${cleanBand.toFixed(1)}/10 certified under ${cleanSchool} (${verifier}).`
    )
    setSavingBand(false)
    window.setTimeout(() => setBandSavedToast(null), 5000)
  }

  const handleDownloadPdf = async () => {
    try {
      setDownloading(true)
      playTapSound()
      const freshNow = new Date()
      const finalReport = buildStudentAISynthesis({
        student: { ...student, full_name: resolvedStudentName },
        assignments,
        sessionHistory: student?.session_history,
        clientGamesCompleted: gamesCompleted,
        observations: mergedObservations,
        teacherObservations: mergedTeacherObs,
        parentObservations: mergedParentObs,
        parentFeedback: mergedParentFeedback,
        weights: activeWeights,
        weightSourceLabel: activeWeightLabel,
        behavioralInsights,
        attentionStatus,
        portalSource,
        downloadedBy,
        schoolName: liveSchoolName,
        educatorName: liveTeacherName,
        guardianName,
        studentAvatarOverride: resolvedStudentAvatar,
        bandOverride: activeOverride,
        now: freshNow,
      })
      const result = await generateStudentProgressPdf(finalReport)
      playSuccessChime()
      setLastDownloadInfo(
        `Saved ${result.filename} (${result.pageCount} pages • ${liveSchoolName} • ${liveTeacherName}) • ${portalSource} • ${formatCurrentTimestamp(freshNow)}`
      )
    } finally {
      setDownloading(false)
    }
  }

  const previewTierLabel = getBandTierLabel(draftBand)

  return (
    <section className="glass-surface-elevated p-6 sm:p-8 space-y-6 relative overflow-hidden">
      <div className="h-1.5 bg-gradient-to-r from-[#1CB0F6] via-[#58CC02] to-[#FF9600] -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-6" />
      {/* Header Row with Student Photo & PDF Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/70 pb-5">
        <div className="flex items-start gap-4">
          <div className="p-0.5 rounded-2xl bg-gradient-to-br from-[#1CB0F6] via-emerald-400 to-amber-400 shadow-sm shrink-0">
            <UserAvatar avatar={resolvedStudentAvatar} name={resolvedStudentName} size="lg" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/12 text-sky-800 border border-sky-200/80">
                <Sparkles className="w-3.5 h-3.5 text-[#1CB0F6]" />
                <span>Executive AI Dossier &amp; 15-Game Marks</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-800 border border-emerald-200/70">
                <ShieldCheck className="w-3.5 h-3.5 text-[#58CC02]" />
                <span>4-Page PDF &amp; Gold Certificate Ready</span>
              </span>
            </div>
            <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-slate-900">
              {previewReport.aiSuggestionNote.headline}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Institution: <strong className="text-slate-700">{liveSchoolName}</strong> • Portal Stamp:{' '}
              <strong className="text-slate-700">{portalSource}</strong> • Downloaded By:{' '}
              <strong className="text-slate-700">{downloadedBy}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
          {onPrintView && (
            <GlassButton3D variant="frosted" onClick={onPrintView} className="px-4 py-2.5 text-xs">
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </GlassButton3D>
          )}
          <GlassButton3D
            variant="blue"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="px-5 py-2.5 text-xs shadow-[0_8px_22px_-6px_rgba(28,176,246,0.55)]"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Building 4-Page PDF...' : 'Download Report & Certificate PDF'}</span>
          </GlassButton3D>
        </div>
      </div>

      {/* 4-Tile Executive Telemetry Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 border-l-4 border-l-amber-500 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Performance Standing</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-[var(--font-display)] font-bold text-xl text-slate-900 tabular-nums">
              {band.effectiveBand.toFixed(1)}
              <span className="text-xs font-mono text-slate-400"> / 10</span>
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              {band.teacherCertified ? 'Certified ★' : 'AI Draft'}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/80 border-l-4 border-l-emerald-500 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">15-Game Total Marks</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-[var(--font-display)] font-bold text-xl text-slate-900 tabular-nums">
              {marksSum.totalScore.toFixed(1)}
              <span className="text-xs font-mono text-slate-400"> / {marksSum.maxPossibleScore}</span>
            </span>
            <span className="text-[10px] font-mono font-bold text-emerald-700">
              {Math.round((marksSum.totalScore / Math.max(1, marksSum.maxPossibleScore)) * 100)}%
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-sky-50/90 to-white border border-sky-200/80 border-l-4 border-l-sky-500 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">Curriculum Mastery</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-[var(--font-display)] font-bold text-xl text-slate-900 tabular-nums">
              {marksSum.masteredCount}
              <span className="text-xs font-mono text-slate-400"> / {marksSum.totalGames}</span>
            </span>
            <span className="text-[10px] font-mono font-bold text-sky-700">
              Avg {marksSum.attemptedAverageOutOf10.toFixed(1)}/10
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 border-l-4 border-l-indigo-500 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">Practice &amp; Engagement</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-[var(--font-display)] font-bold text-xl text-slate-900 tabular-nums">
              {previewReport.student.totalMinutes}
              <span className="text-xs font-mono text-slate-400"> mins</span>
            </span>
            <span className="text-[10px] font-bold text-indigo-700">
              {previewReport.student.sessionsCount} rounds
            </span>
          </div>
        </div>
      </div>

      {/* Inline Editable School & Teacher Attribution Bar */}
      <div className="p-3.5 sm:px-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="text-slate-400 font-semibold">School:</span>
              <strong className="text-slate-900">{liveSchoolName}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-slate-400 font-semibold">Teacher:</span>
              <strong className="text-slate-900">{liveTeacherName}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              playTapSound()
              setEditingAttribution((v) => !v)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-[11px] font-bold text-sky-700 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>{editingAttribution ? 'Close Editor' : 'Edit School & Teacher'}</span>
          </button>
        </div>

        {editingAttribution && (
          <form onSubmit={handleSaveAttribution} className="grid sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-200/70 text-xs">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                School / Institution Name
              </label>
              <input
                type="text"
                value={draftSchoolName}
                onChange={(e) => setDraftSchoolName(e.target.value)}
                placeholder="Enter school or center name..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Teacher / Lead Educator Name
              </label>
              <input
                type="text"
                value={draftTeacherName}
                onChange={(e) => setDraftTeacherName(e.target.value)}
                placeholder="Enter teacher full name..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <GlassButton3D type="submit" variant="green" disabled={savingAttribution} className="w-full py-2 text-xs">
                <Save className="w-3.5 h-3.5" />
                <span>{savingAttribution ? 'Saving...' : 'Save'}</span>
              </GlassButton3D>
            </div>
          </form>
        )}

        {attributionToast && (
          <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#58CC02] shrink-0" />
            <span>{attributionToast}</span>
          </div>
        )}
      </div>

      {lastDownloadInfo && (
        <div className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#58CC02] shrink-0" />
          <span>{lastDownloadInfo}</span>
        </div>
      )}

      {/* ── Band Score Certificate Plaque (80% White / #30BBFA Azure Blue) ───── */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white p-5 sm:p-6 shadow-[0_22px_48px_-14px_rgba(48,187,250,0.45)] border-2 border-white/80 ring-1 ring-sky-200/60 space-y-5 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-[88px] h-[88px] rounded-2xl bg-white/95 p-1 shadow-[0_12px_28px_-8px_rgba(3,105,161,0.4)] shrink-0">
              <div className="w-full h-full rounded-[12px] bg-gradient-to-b from-sky-50 to-white border border-sky-200 flex flex-col items-center justify-center">
                <span className="text-[9px] font-bold uppercase tracking-widest text-[#0284C7] mb-0.5">
                  Band
                </span>
                <span className="font-[var(--font-display)] font-bold text-2xl text-slate-900 tabular-nums leading-none">
                  {band.effectiveBand.toFixed(1)}
                </span>
                <span className="text-[10px] font-mono font-bold text-[#0284C7] mt-1">/ 10.0</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    band.teacherCertified
                      ? 'bg-white text-[#0284C7] border border-white'
                      : 'bg-white/20 text-white border border-white/40'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {band.teacherCertified ? 'Teacher-Certified Performance Band' : 'Awaiting Teacher Certification'}
                  </span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white/20 text-white border border-white/30">
                  Strict AI Valuation: {band.aiSuggestedBand.toFixed(1)} / 10
                </span>
              </div>

              <h3
                style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                className="font-bold text-xl sm:text-2xl tracking-tight text-white"
              >
                {band.effectiveTierLabel}
              </h3>

              <p className="text-xs text-sky-50/95 leading-relaxed max-w-2xl">
                {band.educatorRemarks}
              </p>

              {/* Inline 0.0–10.0 Visual Band Scale Bar */}
              <div className="pt-2.5 max-w-xl space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-sky-50">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white inline-block" />
                    AI Benchmark: <strong className="text-white">{band.aiSuggestedBand.toFixed(1)}</strong>
                  </span>
                  {band.teacherCertified ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-300 inline-block" />
                      Certified Final Band: <strong className="text-amber-200">{band.effectiveBand.toFixed(1)}</strong>
                    </span>
                  ) : (
                    <span className="text-sky-100">Pending Educator Certification</span>
                  )}
                </div>

                <div className="relative h-3.5 rounded-full bg-sky-900/35 border border-white/30 overflow-visible flex items-center px-0.5">
                  <div
                    className="h-2 rounded-full bg-gradient-to-r from-white via-amber-200 to-emerald-300 transition-all duration-500"
                    style={{ width: `${Math.min(Math.max(band.effectiveBand * 10, 2), 100)}%` }}
                  />
                  {[2, 4, 6, 8].map((tick) => (
                    <span
                      key={tick}
                      className="absolute top-0 bottom-0 w-px bg-white/30 pointer-events-none"
                      style={{ left: `${tick * 10}%` }}
                    />
                  ))}
                  {/* AI Benchmark pin */}
                  <span
                    title={`AI Benchmark: ${band.aiSuggestedBand.toFixed(1)} / 10`}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#0284C7] shadow-sm pointer-events-none"
                    style={{ left: `${Math.min(Math.max(band.aiSuggestedBand * 10, 2), 98)}%` }}
                  />
                  {/* Certified Final Band pin */}
                  {band.teacherCertified && (
                    <span
                      title={`Certified Final Band: ${band.effectiveBand.toFixed(1)} / 10`}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-slate-950 shadow-[0_0_10px_rgba(251,191,36,0.9)] pointer-events-none"
                      style={{ left: `${Math.min(Math.max(band.effectiveBand * 10, 2), 98)}%` }}
                    />
                  )}
                </div>

                <div className="flex justify-between text-[9px] font-mono text-slate-400 tabular-nums">
                  <span>0.0 Emerging</span>
                  <span>2.0</span>
                  <span>4.0 Developing</span>
                  <span>6.0 Proficient</span>
                  <span>8.0 Exemplary</span>
                  <span>10.0</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound()
              setShowRubricDetails((v) => !v)
            }}
            className="self-start md:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-sky-200 cursor-pointer shrink-0 transition-colors"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>{showRubricDetails ? 'Hide AI Rubric' : 'Inspect AI Rubric'}</span>
            {showRubricDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Transparent Multi-Source Weighted Band Formula Breakdown */}
        {showRubricDetails && (
          <div className="pt-4 border-t border-white/10 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-amber-300 uppercase tracking-wider text-[11px]">
                  How This Band Is Calculated (All Student &amp; Upload Data)
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/10 text-sky-200 border border-white/15">
                  {band.weightSourceLabel}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                {canEditBand && onEditWeights && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound()
                      onEditWeights()
                    }}
                    className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Edit Weights →
                  </button>
                )}
                <span className="font-mono text-[11px] text-slate-300">
                  Weighted Sum:{' '}
                  <strong className="text-white">{band.weightedBaseBand.toFixed(2)}</strong>
                  {band.rigorAdjustment !== 0 && (
                    <span className="text-amber-300"> ({band.rigorAdjustment.toFixed(2)} adj)</span>
                  )}{' '}
                  → <strong className="text-emerald-300">{band.aiSuggestedBand.toFixed(1)} / 10.0</strong>
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {band.weightBreakdown.map((wb) => (
                <div
                  key={wb.key}
                  className="p-3 rounded-2xl bg-white/8 border border-white/15 flex flex-col justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-white leading-snug">{wb.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-sky-400/20 text-sky-200 font-mono text-[10px] font-bold shrink-0">
                        {wb.normalizedWeightPct.toFixed(0)}% wt
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-300/90 leading-snug">{wb.rawEvidenceDetail}</div>
                  </div>

                  <div className="pt-1.5 border-t border-white/10 space-y-1">
                    <div className="flex items-baseline justify-between font-mono text-[11px]">
                      <span className="text-slate-300">Score: {wb.sectionScoreOutOf10.toFixed(1)}/10</span>
                      <span className="font-bold text-emerald-300">+{wb.weightedPoints.toFixed(2)}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                        style={{ width: `${Math.min(100, Math.max(4, wb.sectionScoreOutOf10 * 10))}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-white/6 border border-white/12 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200 font-mono">
              <span>
                {band.weightBreakdown.map((wb) => `(${wb.sectionScoreOutOf10.toFixed(1)}×${wb.normalizedWeightPct.toFixed(0)}%)`).join(' + ')}
                {band.rigorAdjustment !== 0 ? ` ${band.rigorAdjustment.toFixed(2)} adj` : ''}
                {' = '}
                <strong className="text-amber-300">{band.aiSuggestedBand.toFixed(1)} / 10.0</strong>
              </span>
              {!canEditBand && (
                <span className="text-[10px] text-sky-300 font-sans font-semibold">
                  Read-only transparency view • Weights managed by Educator
                </span>
              )}
            </div>

            {band.hardGatesTriggered.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-100 font-medium">
                <strong>Clinical Rigor &amp; Advisory Notes:</strong> {band.hardGatesTriggered.join(' • ')}
              </div>
            )}
          </div>
        )}

        {/* Teacher-Only Band Override & Certificate Issue Box */}
        {canEditBand && (
          <div className="pt-4 border-t border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-[var(--font-display)] font-bold text-sm text-amber-300">
                  Educator Final Band Authorization (Printed on Official Certificate)
                </h4>
                <p className="text-[11px] text-slate-300">
                  Review the strict AI benchmark ({band.aiSuggestedBand.toFixed(1)}/10), adjust the final score out of 10, and issue the official certificate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound()
                  setDraftBand(band.aiSuggestedBand)
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-sky-200 cursor-pointer"
              >
                Use AI Benchmark ({band.aiSuggestedBand.toFixed(1)})
              </button>
            </div>

            <div className="grid md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 p-3.5 rounded-2xl bg-white/8 border border-white/15 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">Teacher Final Band Score</span>
                  <span className="font-[var(--font-display)] font-bold text-xl text-amber-300 tabular-nums">
                    {draftBand.toFixed(1)} / 10
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  value={draftBand}
                  onChange={(e) => setDraftBand(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-emerald-300 font-semibold truncate">{previewTierLabel}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDraftBand((v) => Math.max(0, Number((v - 0.5).toFixed(1))))}
                      className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono cursor-pointer"
                    >
                      -0.5
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftBand((v) => Math.min(10, Number((v + 0.5).toFixed(1))))}
                      className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono cursor-pointer"
                    >
                      +0.5
                    </button>
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 space-y-2.5">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Authorizing Teacher Name
                    </label>
                    <input
                      type="text"
                      value={draftTeacherName}
                      onChange={(e) => setDraftTeacherName(e.target.value)}
                      placeholder="Teacher full name..."
                      className="w-full px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1">
                      Issuing School / Institution
                    </label>
                    <input
                      type="text"
                      value={draftSchoolName}
                      onChange={(e) => setDraftSchoolName(e.target.value)}
                      placeholder="School / Academy name..."
                      className="w-full px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                <label className="block text-[11px] font-bold text-slate-300">
                  Educator Certificate Citation &amp; Verification Note
                </label>
                <textarea
                  rows={2}
                  value={draftRemarks}
                  onChange={(e) => setDraftRemarks(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
                  placeholder="Write official commendation & next milestone printed on certificate..."
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    Signed by: <strong className="text-white">{liveTeacherName}</strong> • <strong className="text-amber-300">{liveSchoolName}</strong>
                  </span>
                  <GlassButton3D
                    variant="green"
                    disabled={savingBand}
                    onClick={handleCertifyBand}
                    className="px-5 py-2 text-xs"
                  >
                    <Award className="w-4 h-4" />
                    <span>{savingBand ? 'Certifying...' : 'Issue Official Band Certificate'}</span>
                  </GlassButton3D>
                </div>
              </div>
            </div>

            {bandSavedToast && (
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{bandSavedToast}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Interactive Live Official 4th-Page Certificate Preview ────────── */}
      <details
        open
        className="group rounded-3xl border border-sky-200 bg-gradient-to-br from-white via-[#F8FCFF] to-[#EBF7FF] shadow-[0_14px_38px_-14px_rgba(48,187,250,0.28)] overflow-hidden"
      >
        <summary
          onClick={() => playTapSound()}
          className="list-none cursor-pointer px-5 py-3.5 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/70 select-none"
        >
          <div className="flex items-center gap-2.5">
            <Award className="w-4 h-4 text-white shrink-0" />
            <span className="text-xs font-bold tracking-wider uppercase text-white">
              Official Performance Certificate — Live Preview
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/20 text-white border border-white/35">
              Page 4 of Export PDF
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white bg-white/20 px-3 py-1 rounded-full">
            <span>Toggle Preview</span>
            <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-open:rotate-180" />
          </span>
        </summary>

        <div className="p-4 sm:p-6">
          <div className="rounded-2xl border-2 border-[#30BBFA]/70 p-1.5 bg-white">
            <div className="rounded-xl border border-sky-200 bg-gradient-to-b from-white to-[#F4FAFF] p-5 sm:p-7 space-y-6 relative overflow-hidden">
              {/* Header Crest Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#0284C7]">
                    {liveSchoolName}
                  </div>
                  <h3
                    style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                    className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight"
                  >
                    Certificate of Adaptive Achievement &amp; Standing
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#0284C7] text-white font-mono text-[10px] font-bold border border-[#30BBFA]">
                  {previewReport.verification.verificationCode}
                </span>
              </div>

              {/* Center Student Portrait & Citation */}
              <div className="flex flex-col items-center text-center space-y-2.5">
                <div className="p-1 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 shadow-md">
                  <UserAvatar avatar={resolvedStudentAvatar} name={resolvedStudentName} size="lg" />
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-500">
                  Proudly Awarded To
                </div>
                <div
                  style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                  className="text-3xl sm:text-4xl font-bold text-slate-950 leading-none"
                >
                  {resolvedStudentName}
                </div>
                <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                  Having completed <strong className="text-slate-900">{marksSum.masteredCount}</strong> of{' '}
                  <strong className="text-slate-900">{marksSum.totalGames}</strong> curriculum quests across 5 adaptive
                  skill tiers with a cumulative score of{' '}
                  <strong className="text-emerald-800 font-mono">
                    {marksSum.totalScore.toFixed(1)} / {marksSum.maxPossibleScore}.0
                  </strong>{' '}
                  under <strong className="text-slate-900">{liveTeacherName}</strong>.
                </p>
              </div>

              {/* Tri-Column Ceremonial Medallion Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-4 pt-1">
                <div className="text-center p-3.5 rounded-2xl border-y border-amber-400/50 bg-white/75 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    15-Game Scorecard
                  </div>
                  <div className="font-[var(--font-display)] font-bold text-xl text-slate-900 tabular-nums">
                    {marksSum.totalScore.toFixed(1)} / {marksSum.maxPossibleScore}
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-sky-700">
                    Attempted Avg: {marksSum.attemptedAverageOutOf10.toFixed(1)}/10
                  </div>
                </div>

                <div className="flex flex-col items-center justify-center">
                  <div className="w-36 h-36 rounded-full bg-gradient-to-br from-[#30BBFA] via-[#0EA5E9] to-[#0284C7] p-1.5 shadow-[0_12px_28px_-8px_rgba(48,187,250,0.48)] flex items-center justify-center">
                    <div className="w-full h-full rounded-full bg-gradient-to-b from-[#0284C7] to-[#0EA5E9] border border-white/60 flex flex-col items-center justify-center text-center px-2">
                      <span className="text-[8px] font-bold uppercase tracking-wider text-sky-100">
                        {band.teacherCertified ? 'Final Certified Band' : 'AI Benchmark'}
                      </span>
                      <div className="flex items-baseline justify-center gap-1 mt-0.5">
                        <span className="font-[var(--font-display)] font-bold text-3xl text-white tabular-nums">
                          {band.effectiveBand.toFixed(1)}
                        </span>
                        <span className="text-xs font-bold text-sky-100">/ 10</span>
                      </div>
                      <span className="text-[9px] font-mono font-bold text-white/95 mt-1">
                        AI Strict: {band.aiSuggestedBand.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-center p-3.5 rounded-2xl border-y border-amber-400/50 bg-white/75 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Curriculum Standing
                  </div>
                  <div className="font-[var(--font-display)] font-bold text-xl text-emerald-700 tabular-nums">
                    {marksSum.masteredCount} / {marksSum.totalGames} Mastered
                  </div>
                  <div className="text-[11px] font-bold text-amber-700">
                    {band.teacherCertified ? '★ Educator Certified' : 'Awaiting Sign-Off'}
                  </div>
                </div>
              </div>

              {/* Standing Crest Ribbon */}
              <div className="flex justify-center">
                <div className="px-6 py-2 rounded-lg bg-[#0284C7] border border-[#30BBFA] shadow-sm text-center">
                  <span
                    style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                    className="text-base sm:text-lg font-bold text-white"
                  >
                    {band.effectiveTierLabel}
                  </span>
                </div>
              </div>

              {/* Citation Plaque */}
              <div className="p-4 rounded-xl bg-white/90 border border-amber-300/70 text-center space-y-1">
                <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-amber-800">
                  Official Educator Citation &amp; Evaluation Remarks
                </div>
                <p
                  style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                  className="text-base sm:text-lg italic font-semibold text-slate-800 leading-snug max-w-2xl mx-auto"
                >
                  “{(band.educatorRemarks || '').trim()}”
                </p>
              </div>

              {/* 3-Column Bottom Authorization Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-4 pt-3 border-t border-amber-200/80 text-center">
                <div className="space-y-0.5">
                  <div
                    style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
                    className="text-xl italic font-bold text-slate-900"
                  >
                    {band.certifiedBy}
                  </div>
                  <div className="h-px bg-slate-400/60 w-44 mx-auto" />
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Authorized Educator / Assessor
                  </div>
                </div>

                <div className="flex flex-col items-center">
                  <div className="w-16 h-16 rounded-full border-2 border-dashed border-[#30BBFA] bg-sky-50 flex flex-col items-center justify-center shadow-inner">
                    <span className="text-[7px] font-bold text-[#0284C7] tracking-wider">SKILLSPARK</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#0284C7] text-white text-[8px] font-bold my-0.5">
                      VERIFIED
                    </span>
                    <span className="text-[7px] font-bold text-[#0369A1]">OFFICIAL SEAL</span>
                  </div>
                </div>

                <div className="flex flex-col items-center sm:items-end gap-1.5 no-print">
                  <span className="text-[10px] font-bold text-sky-700">
                    {portalSource} • {band.certifiedAt}
                  </span>
                  <GlassButton3D
                    variant="blue"
                    disabled={downloading}
                    onClick={handleDownloadPdf}
                    className="px-4 py-1.5 text-[11px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloading ? 'Rendering PDF...' : 'Export Official PDF'}</span>
                  </GlassButton3D>
                </div>
              </div>
            </div>
          </div>
        </div>
      </details>

      {/* Executive AI Suggestion Narrative + Activity Description */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-sky-50/70 border border-sky-200/80 border-l-4 border-l-[#1CB0F6] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
              AI Executive Assessment
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white text-sky-800 border border-sky-200">
              {previewReport.aiSuggestionNote.focusStatusLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
            {previewReport.aiSuggestionNote.executiveParagraph}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 border-l-4 border-l-[#58CC02] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Detailed Activity Summary
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white text-emerald-800 border border-emerald-200 tabular-nums">
              {marksSum.masteredCount}/{marksSum.totalGames} Mastered
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
            {previewReport.aiSuggestionNote.activityDescription}
          </p>
        </div>
      </div>

      {/* ── All 15 Platform Games Marks Scorecard (/ 10 per Game & Difficulty) ── */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/85 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-4 h-4 text-[#1CB0F6]" />
            <div>
              <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                All {marksSum.totalGames} Platform Games — Marks Out of 10
              </h3>
              <p className="text-[11px] text-slate-500">
                Weighted by difficulty tier &amp; student performance • Platform Total:{' '}
                <strong className="text-slate-800 tabular-nums">
                  {marksSum.totalScore.toFixed(1)} / {marksSum.maxPossibleScore}.0
                </strong>{' '}
                (Attempted Avg:{' '}
                <strong className="text-[#1CB0F6] tabular-nums">
                  {marksSum.attemptedAverageOutOf10.toFixed(1)}/10
                </strong>
                )
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound()
              setShowAllGamesTable((v) => !v)
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-pill text-xs font-bold text-slate-600 cursor-pointer"
          >
            <span>{showAllGamesTable ? 'Collapse' : 'Show All 15 Marks'}</span>
            {showAllGamesTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* 5-Level Tier Mastery Summary Strip */}
        <div className="px-5 py-3 bg-slate-50/75 border-b border-slate-200/60 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { level: 1, label: 'L1 Focus' },
            { level: 2, label: 'L2 Emotion' },
            { level: 3, label: 'L3 Speech' },
            { level: 4, label: 'L4 Social' },
            { level: 5, label: 'L5 Real-World' },
          ].map((tier) => {
            const tierGames = previewReport.gameMarks.filter((g) => g.level === tier.level)
            const tierAvg =
              tierGames.length > 0
                ? tierGames.reduce((sum, g) => sum + g.markOutOf10, 0) / tierGames.length
                : 0
            const masteredInTier = tierGames.filter((g) => g.status === 'Mastered').length
            return (
              <div
                key={tier.level}
                className="px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-800 truncate">{tier.label}</div>
                    <div className="text-[10px] font-medium text-slate-400">
                      {masteredInTier}/{tierGames.length} mastered
                    </div>
                  </div>
                  <span
                    className={`font-[var(--font-display)] font-bold text-sm tabular-nums shrink-0 ${
                      tierAvg >= 7
                        ? 'text-emerald-700'
                        : tierAvg >= 4
                        ? 'text-sky-700'
                        : tierAvg > 0
                        ? 'text-amber-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {tierAvg.toFixed(1)}
                    <span className="text-[9px] font-mono text-slate-400">/10</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      tierAvg >= 7
                        ? 'bg-emerald-500'
                        : tierAvg >= 4
                        ? 'bg-[#1CB0F6]'
                        : tierAvg > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, tierAvg * 10))}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>

        {showAllGamesTable && (
          <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {previewReport.gameMarks.map((gm) => (
              <div
                key={gm.gameId}
                className={`p-3 rounded-2xl border space-y-2 text-xs transition-all hover:shadow-sm ${
                  gm.status === 'Mastered'
                    ? 'bg-emerald-50/70 border-emerald-200/80'
                    : gm.status === 'Active'
                    ? 'bg-sky-50/70 border-sky-200/80'
                    : gm.status === 'Assigned'
                    ? 'bg-amber-50/60 border-amber-200/80'
                    : 'bg-slate-50/80 border-slate-200/70 opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl shrink-0">{gm.icon}</span>
                    <div className="min-w-0">
                      <div className="font-[var(--font-display)] font-bold text-slate-900 truncate">
                        {gm.gameName}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        L{gm.level} • {gm.difficultyTierLabel} • {gm.status}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`font-[var(--font-display)] font-bold text-base tabular-nums ${
                        gm.markOutOf10 >= 7
                          ? 'text-emerald-700'
                          : gm.markOutOf10 >= 4
                          ? 'text-sky-700'
                          : gm.markOutOf10 > 0
                          ? 'text-amber-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {gm.markOutOf10.toFixed(1)}
                      <span className="text-[10px] font-mono text-slate-400">/10</span>
                    </div>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/90 border border-slate-200/50 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      gm.markOutOf10 >= 7
                        ? 'bg-emerald-500'
                        : gm.markOutOf10 >= 4
                        ? 'bg-[#1CB0F6]'
                        : gm.markOutOf10 > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, gm.markOutOf10 * 10))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Structured Improvement Plan */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#FF9600]" />
          <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
            Structured Improvements &amp; Daily Strategies
          </h3>
        </div>

        <div className="grid md:grid-cols-3 gap-3.5">
          {previewReport.improvements.map((imp) => (
            <div
              key={imp.domain}
              className="p-4 rounded-2xl glass-surface border border-slate-200/80 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      imp.priority === 'High Priority'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {imp.priority}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                    {imp.currentScore}% → {imp.targetScore}%
                  </span>
                </div>

                <h4 className="font-[var(--font-display)] font-bold text-sm text-slate-900">
                  {imp.domain}
                </h4>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {imp.whyItMatters}
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200/70 text-[11px]">
                <div className="text-slate-800">
                  <strong>Educator:</strong> {imp.classroomAction}
                </div>
                <div className="text-teal-800">
                  <strong>Home:</strong> {imp.homeCarryover}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Verification Preview Bar */}
      <div className="p-3.5 rounded-2xl bg-slate-50/85 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-700 font-semibold">
          <ShieldCheck className="w-4 h-4 text-[#58CC02] shrink-0" />
          <span>
            Verified By: <strong className="text-slate-900">{band.certifiedBy}</strong> &amp;{' '}
            <strong className="text-slate-900">SkillSpark Valuation Engine</strong>
          </span>
        </div>
        <span className="font-mono text-[11px] font-bold text-emerald-700">
          {previewReport.verification.verificationCode}
        </span>
      </div>
    </section>
  )
}
