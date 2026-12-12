import { GAME_CATALOGUE, LEVEL_INFO, getGameById } from '../data/games'
import { DEFAULT_BAND_WEIGHTS, type BandSectionWeights } from '../store/authStore'

export type DownloadPortalSource = 'Parent Portal' | 'Teacher Educator Console'

export interface DomainInsight {
  key: string
  label: string
  shortLabel: string
  score: number
  status: 'Strength' | 'Developing' | 'Priority Focus'
  interpretation: string
}

export interface ImprovementActionItem {
  domain: string
  currentScore: number
  targetScore: number
  priority: 'High Priority' | 'Moderate Priority' | 'Maintenance'
  whyItMatters: string
  classroomAction: string
  homeCarryover: string
  recommendedGameName: string
  recommendedGameId: string
}

export interface ActivityLogRow {
  order: number
  level: number
  levelName: string
  gameId: string
  gameName: string
  domain: string
  difficulty: string
  status: 'Mastered' | 'Active' | 'Upcoming'
}

export interface GamePerformanceMarkRow {
  index: number
  gameId: string
  gameName: string
  icon: string
  level: number
  levelName: string
  domainLabel: string
  difficulty: string
  difficultyTierLabel: string
  status: 'Mastered' | 'Active' | 'Assigned' | 'Not Attempted'
  performanceSource: string
  markOutOf10: number
}

export interface PlatformMarksSummary {
  totalGames: number
  attemptedCount: number
  masteredCount: number
  totalScore: number
  maxPossibleScore: number
  attemptedAverageOutOf10: number
  platformAverageOutOf10: number
}

export interface ObservationSummaryItem {
  source: 'Educator' | 'Parent'
  date: string
  note: string
}

export interface StrictValuationFactor {
  criterion: string
  observed: string
  impact: string
  assessment: string
}

export type BandWeightKey =
  | 'gamesScore'
  | 'domainProfile'
  | 'teacherObs'
  | 'parentObs'
  | 'practiceVolume'

export interface BandWeightBreakdownItem {
  key: BandWeightKey
  label: string
  dataSourceSummary: string
  rawEvidenceDetail: string
  rawWeightInput: number
  normalizedWeightPct: number
  sectionScoreOutOf10: number
  weightedPoints: number
  calculationFormula: string
}

export interface BandEvaluationSummary {
  aiSuggestedBand: number // out of 10.0
  teacherFinalBand: number | null // out of 10.0 once issued
  effectiveBand: number
  teacherCertified: boolean
  aiTierLabel: string
  effectiveTierLabel: string
  educatorRemarks: string
  certifiedBy: string
  schoolName: string
  certifiedAt: string
  rubricSummary: string
  weightSourceLabel: string
  appliedWeights: BandSectionWeights
  weightedBaseBand: number
  rigorAdjustment: number
  weightBreakdown: BandWeightBreakdownItem[]
  hardGatesTriggered: string[]
  factors: StrictValuationFactor[]
}

export interface StudentAISynthesisReport {
  appName: string
  appSubtitle: string
  schoolName: string
  reportId: string
  portalSource: DownloadPortalSource
  downloadedBy: string
  downloadedAt: string
  student: {
    name: string
    studentId: string
    avatar: string
    age: number
    className: string
    guardianName: string
    educatorName: string
    learningObjectives: string
    supportRequirements: string
    sessionsCount: number
    starsEarned: number
    totalMinutes: number
    masteredCount: number
    totalAssigned: number
  }
  aiSuggestionNote: {
    headline: string
    focusStatusLabel: string
    executiveParagraph: string
    activityDescription: string
  }
  bandEvaluation: BandEvaluationSummary
  domains: DomainInsight[]
  improvements: ImprovementActionItem[]
  activities: ActivityLogRow[]
  gameMarks: GamePerformanceMarkRow[]
  platformMarksSummary: PlatformMarksSummary
  observations: ObservationSummaryItem[]
  verification: {
    verifiedByEngine: string
    verifiedByEducator: string
    verificationCode: string
    verifiedTimestamp: string
  }
}

const GAME_TO_DOMAIN_KEY: Record<string, string> = {
  'bubble-hunt': 'motor_skills',
  'follow-the-star': 'attention_focus',
  'pattern-trail': 'motor_skills',
  'emotion-mirror': 'emotion_recognition',
  'body-says-it': 'emotion_recognition',
  'object-quest': 'attention_focus',
  'talk-and-build': 'speech_communication',
  'describe-the-scene': 'speech_communication',
  'object-quest-see-say': 'speech_communication',
  'look-point-share': 'social_interaction',
  'my-turn-your-turn': 'social_interaction',
  'copy-my-move': 'motor_skills',
  'school-day-simulator': 'daily_living',
  'community-travel-simulator': 'daily_living',
  'shopping-adventure': 'daily_living',
}

const DOMAIN_STRATEGIES: Record<
  string,
  {
    whyItMatters: string
    classroomAction: string
    homeCarryover: string
    gameId: string
  }
> = {
  motor_skills: {
    whyItMatters: 'Steady fine-motor control supports handwriting readiness, tablet interaction accuracy, and self-care independence.',
    classroomAction: 'Begin sessions with 2 minutes of Pattern Trail warm-ups at Easy difficulty before advancing speed.',
    homeCarryover: 'Practice finger tracing geometric paths on paper or sand trays with gentle verbal encouragement.',
    gameId: 'pattern-trail',
  },
  attention_focus: {
    whyItMatters: 'Sustained visual focus strengthens classroom task completion without sensory fatigue.',
    classroomAction: 'Use visual countdown cues and short 20-second breathing breaks between Follow the Star rounds.',
    homeCarryover: 'Play brief 3-minute eye-hand tracking routines in a quiet, distraction-light spot.',
    gameId: 'follow-the-star',
  },
  emotion_recognition: {
    whyItMatters: 'Recognizing facial expressions and posture builds social confidence and emotional self-awareness.',
    classroomAction: 'Pair Emotion Mirror & Body Says It with concrete visual emotion cards and gentle modeling.',
    homeCarryover: 'Name everyday emotions during storybook reading ("Look, Nutmeg feels proud!").',
    gameId: 'emotion-mirror',
  },
  speech_communication: {
    whyItMatters: 'Expressive naming and short phrase building reduce communication frustration across school and home.',
    classroomAction: 'Use Talk & Build prompt scaffolding alongside tap-card alternatives so effort is always rewarded.',
    homeCarryover: 'Model clear two- to four-word phrases during snack and play routines with pause time.',
    gameId: 'talk-and-build',
  },
  social_interaction: {
    whyItMatters: 'Joint attention and turn-taking underpin peer friendships and cooperative classroom routines.',
    classroomAction: 'Reinforce patient wait cues in My Turn / Your Turn and gaze-pointing in Look-Point-Share.',
    homeCarryover: 'Practice simple pass-the-ball turn games ("My turn, your turn") for 5 minutes daily.',
    gameId: 'my-turn-your-turn',
  },
  daily_living: {
    whyItMatters: 'Practicing school, bus transit, and shopping sequences in safe 3D builds real-world confidence.',
    classroomAction: 'Rehearse multi-step routines inside School Day Simulator before real campus transitions.',
    homeCarryover: 'Let your child check off 2 simple picture items alongside you during grocery trips.',
    gameId: 'shopping-adventure',
  },
}

export function getBandTierLabel(band: number): string {
  if (band >= 9.0) return 'Band 9–10 • Exemplary Independent Mastery'
  if (band >= 8.0) return 'Band 8 • High Proficient Practitioner'
  if (band >= 7.0) return 'Band 7 • Competent & Steady Practitioner'
  if (band >= 6.0) return 'Band 6 • Developing Practitioner'
  if (band >= 5.0) return 'Band 5 • Emerging Core Foundations'
  return 'Band 1–4 • Intensive Guided Support'
}

function getDifficultyPolicy(rawDiff: string, level: number): {
  label: string
  multiplier: number
  cap: number
} {
  const d = (rawDiff || '').toLowerCase()
  if (d === 'hard' || d === 'sentence' || d === 'control') {
    return { label: d.charAt(0).toUpperCase() + d.slice(1), multiplier: 1.05, cap: 10.0 }
  }
  if (d === 'medium' || d === 'phrase' || d === 'follow') {
    return { label: d.charAt(0).toUpperCase() + d.slice(1), multiplier: 0.94, cap: 9.4 }
  }
  if (d === 'easy' || d === 'word' || d === 'see' || d === 'standard') {
    return {
      label: d === 'standard' ? `L${level} Standard` : d.charAt(0).toUpperCase() + d.slice(1),
      multiplier: level >= 4 ? 0.88 : 0.85,
      cap: level >= 4 ? 8.8 : 8.5,
    }
  }
  return { label: `L${level} Standard`, multiplier: 0.86, cap: 8.6 }
}

function extractSessionTelemetryScore(metrics: Record<string, any> | undefined): number | null {
  if (!metrics || typeof metrics !== 'object') return null
  const candidates = [
    metrics.accuracy_pct,
    metrics.stability_pct,
    metrics.smoothness_pct,
    metrics.naming_accuracy,
    metrics.receptive_accuracy,
    metrics.concept_coverage_pct,
    metrics.sentence_completeness,
    metrics.mimicry_score,
    metrics.joint_attention_score,
    metrics.social_score,
  ]
    .map((v) => Number(v))
    .filter((v) => !Number.isNaN(v) && v > 0)
    .map((v) => (v <= 1 ? v * 100 : Math.min(100, v)))

  if (candidates.length > 0) {
    return candidates.reduce((a, b) => a + b, 0) / candidates.length
  }
  if (typeof metrics.score === 'number' && metrics.score > 0) {
    // Normalize typical raw point counts conservatively onto 0-100
    return Math.min(95, 45 + metrics.score * 4)
  }
  return null
}

/**
 * Evaluates ALL 15 games across the platform and assigns each game a tough, transparent
 * mark out of 10.0 based on real session performance, domain proficiency, and difficulty tier.
 */
export function computeAllGameMarks(params: {
  domains: DomainInsight[]
  assignments: any[]
  sessionHistory: any[]
  clientGamesCompleted?: Record<string, number>
}): {
  gameMarks: GamePerformanceMarkRow[]
  platformMarksSummary: PlatformMarksSummary
} {
  const { domains, assignments, sessionHistory, clientGamesCompleted = {} } = params
  const domainMap = new Map(domains.map((d) => [d.key, d]))

  const rows: GamePerformanceMarkRow[] = GAME_CATALOGUE.map((game, idx) => {
    const asg = assignments.find((a) => a.game_id === game.id)
    const sessions = sessionHistory.filter((s) => s.game_id === game.id)
    const clientRuns = Number(clientGamesCompleted[game.id] || 0)
    const domKey = GAME_TO_DOMAIN_KEY[game.id] || 'attention_focus'
    const dom = domainMap.get(domKey) || domains[0]
    const domainScore = dom?.score ?? 68

    const bestDifficulty =
      sessions.find((s) => s.difficulty)?.difficulty ||
      asg?.difficulty ||
      (game.difficultyScale.includes('easy') ? 'easy' : game.difficultyScale[0] || 'standard')

    const diffPolicy = getDifficultyPolicy(bestDifficulty, game.level)

    let status: GamePerformanceMarkRow['status'] = 'Not Attempted'
    if (asg?.status === 'completed' || clientRuns > 0 || sessions.some((s) => s.status === 'completed')) {
      status = 'Mastered'
    } else if (asg?.status === 'in_progress' || sessions.length > 0) {
      status = 'Active'
    } else if (asg) {
      status = asg.is_unlocked === 1 || asg.is_unlocked === true ? 'Active' : 'Assigned'
    }

    // Extract observed telemetry score across sessions for this game
    const sessionScores = sessions
      .map((s) => extractSessionTelemetryScore(s.metrics))
      .filter((v): v is number => v !== null)
    const telemetryAvg =
      sessionScores.length > 0
        ? sessionScores.reduce((a, b) => a + b, 0) / sessionScores.length
        : null

    let rawMark = 0
    let performanceSource = 'Not attempted yet'

    if (status === 'Mastered') {
      const perfPct =
        telemetryAvg !== null ? telemetryAvg * 0.7 + domainScore * 0.3 : Math.min(98, domainScore * 1.03)
      // Strict power scaling + difficulty multiplier
      const nonLinearOutOf10 = Math.pow(perfPct / 100, 1.12) * 10 * diffPolicy.multiplier
      rawMark = Math.min(diffPolicy.cap, Math.max(3.5, nonLinearOutOf10))
      performanceSource =
        telemetryAvg !== null
          ? `Session telemetry (${Math.round(telemetryAvg)}%) × ${diffPolicy.label}`
          : `Mastered • Domain index (${domainScore}%) × ${diffPolicy.label}`
    } else if (status === 'Active') {
      const perfPct =
        telemetryAvg !== null ? telemetryAvg * 0.65 + domainScore * 0.35 : domainScore * 0.72
      const partialOutOf10 = Math.pow(perfPct / 100, 1.15) * 10 * 0.85 * diffPolicy.multiplier
      rawMark = Math.min(7.4, Math.max(2.2, partialOutOf10))
      performanceSource =
        telemetryAvg !== null
          ? `In-progress telemetry (${Math.round(telemetryAvg)}%)`
          : `Active quest • Partial completion (${domainScore}% domain)`
    } else if (status === 'Assigned') {
      // Assigned in path but locked behind earlier step -> queued readiness credit
      rawMark = Number(((domainScore / 100) * 2.5).toFixed(1))
      performanceSource = 'Queued in path (locked pending earlier step)'
    } else {
      rawMark = 0
      performanceSource = 'Unassigned / Not yet attempted'
    }

    const markOutOf10 = Number(Math.max(0, Math.min(10, rawMark)).toFixed(1))

    return {
      index: idx + 1,
      gameId: game.id,
      gameName: game.name,
      icon: game.icon,
      level: game.level,
      levelName: LEVEL_INFO[game.level]?.name || `Level ${game.level}`,
      domainLabel: dom?.shortLabel || 'Core',
      difficulty: String(bestDifficulty),
      difficultyTierLabel: diffPolicy.label,
      status,
      performanceSource,
      markOutOf10,
    }
  })

  const attempted = rows.filter((r) => r.status === 'Mastered' || r.status === 'Active')
  const mastered = rows.filter((r) => r.status === 'Mastered')
  const totalScore = Number(rows.reduce((acc, r) => acc + r.markOutOf10, 0).toFixed(1))
  const maxPossibleScore = rows.length * 10
  const attemptedAverageOutOf10 =
    attempted.length > 0
      ? Number((attempted.reduce((acc, r) => acc + r.markOutOf10, 0) / attempted.length).toFixed(1))
      : 0
  const platformAverageOutOf10 =
    rows.length > 0 ? Number((totalScore / rows.length).toFixed(1)) : 0

  return {
    gameMarks: rows,
    platformMarksSummary: {
      totalGames: rows.length,
      attemptedCount: attempted.length,
      masteredCount: mastered.length,
      totalScore,
      maxPossibleScore,
      attemptedAverageOutOf10,
      platformAverageOutOf10,
    },
  }
}

export function computeStrictAIBandEvaluation(params: {
  domains: DomainInsight[]
  activities: ActivityLogRow[]
  gameMarks: GamePerformanceMarkRow[]
  platformMarksSummary: PlatformMarksSummary
  sessionsCount: number
  totalMinutes: number
  attentionStatus?: string
  teacherObservations?: any[]
  parentObservations?: any[]
  parentFeedback?: any[]
  observations?: any[]
  latestTeacherNote?: any
  behavioralInsights?: { strengths?: string[]; growth_areas?: string[]; confidence_score?: number } | null
  weights?: BandSectionWeights | null
  weightSourceLabel?: string
}): {
  aiSuggestedBand: number
  aiTierLabel: string
  rubricSummary: string
  weightSourceLabel: string
  appliedWeights: BandSectionWeights
  weightedBaseBand: number
  rigorAdjustment: number
  weightBreakdown: BandWeightBreakdownItem[]
  hardGatesTriggered: string[]
  factors: StrictValuationFactor[]
} {
  const {
    domains,
    gameMarks,
    platformMarksSummary,
    sessionsCount,
    totalMinutes,
    attentionStatus,
    teacherObservations = [],
    parentObservations = [],
    parentFeedback = [],
    observations = [],
    latestTeacherNote,
    behavioralInsights,
    weights,
    weightSourceLabel = 'Classroom Default Matrix',
  } = params

  const rawW: BandSectionWeights = {
    gamesScoreWeight: Math.max(0, Number(weights?.gamesScoreWeight ?? DEFAULT_BAND_WEIGHTS.gamesScoreWeight)),
    domainProfileWeight: Math.max(0, Number(weights?.domainProfileWeight ?? DEFAULT_BAND_WEIGHTS.domainProfileWeight)),
    teacherObsWeight: Math.max(0, Number(weights?.teacherObsWeight ?? DEFAULT_BAND_WEIGHTS.teacherObsWeight)),
    parentObsWeight: Math.max(0, Number(weights?.parentObsWeight ?? DEFAULT_BAND_WEIGHTS.parentObsWeight)),
    practiceVolumeWeight: Math.max(0, Number(weights?.practiceVolumeWeight ?? DEFAULT_BAND_WEIGHTS.practiceVolumeWeight)),
  }
  const weightSumRaw =
    rawW.gamesScoreWeight +
    rawW.domainProfileWeight +
    rawW.teacherObsWeight +
    rawW.parentObsWeight +
    rawW.practiceVolumeWeight
  const activeW = weightSumRaw > 0 ? rawW : { ...DEFAULT_BAND_WEIGHTS }
  const denom =
    activeW.gamesScoreWeight +
    activeW.domainProfileWeight +
    activeW.teacherObsWeight +
    activeW.parentObsWeight +
    activeW.practiceVolumeWeight

  // ── Section 1: 15-Game Curriculum Marks (/10) ──────────────────────────
  const fullCoverageOutOf10 = platformMarksSummary.platformAverageOutOf10
  const attemptedAvg = platformMarksSummary.attemptedAverageOutOf10
  const mastered = gameMarks.filter((g) => g.status === 'Mastered')
  const hardCount = mastered.filter((m) =>
    ['hard', 'sentence', 'control'].includes(m.difficulty.toLowerCase())
  ).length
  const medCount = mastered.filter((m) =>
    ['medium', 'phrase', 'follow'].includes(m.difficulty.toLowerCase())
  ).length
  const difficultyLift = Math.min(0.45, hardCount * 0.14 + medCount * 0.06)
  const gamesScoreOutOf10 = Number(
    Math.max(
      1.0,
      Math.min(
        10.0,
        platformMarksSummary.attemptedCount > 0
          ? attemptedAvg * 0.55 + fullCoverageOutOf10 * 0.45 + difficultyLift
          : 2.0
      )
    ).toFixed(2)
  )

  // ── Section 2: 6-Domain Developmental Profile (/10) ────────────────────
  const coreKeys = new Set(['attention_focus', 'speech_communication', 'social_interaction'])
  let domWeightedSum = 0
  let domWeightTotal = 0
  for (const d of domains) {
    const w = coreKeys.has(d.key) ? 1.25 : 1.0
    domWeightedSum += d.score * w
    domWeightTotal += w
  }
  const weightedPct = domWeightTotal > 0 ? domWeightedSum / domWeightTotal : 65
  const domainScoresList = domains.map((d) => d.score)
  const minPct = domainScoresList.length > 0 ? Math.min(...domainScoresList) : 50
  const maxPct = domainScoresList.length > 0 ? Math.max(...domainScoresList) : 75
  const spread = maxPct - minPct
  const spreadPenalty = spread > 18 ? Math.min(0.65, (spread - 18) * 0.022) : 0
  const confidenceLift =
    behavioralInsights?.confidence_score && behavioralInsights.confidence_score >= 0.85 ? 0.25 : 0
  const domainProfileScoreOutOf10 = Number(
    Math.max(1.0, Math.min(10.0, Math.pow(weightedPct / 100, 1.06) * 10 - spreadPenalty + confidenceLift)).toFixed(2)
  )

  // ── Section 3: Classroom Educator Observations & Ratings (/10) ─────────
  const combinedTeacherLogs: any[] = [...teacherObservations]
  observations.forEach((o: any) => {
    const isParent = o?.source === 'Parent' || o?.source === 'Parent Feedback' || Boolean(o?.home_notes)
    if (!isParent && (o?.notes || o?.attention_rating || o?.emotional_regulation)) {
      combinedTeacherLogs.push(o)
    }
  })
  if (latestTeacherNote && (latestTeacherNote.notes || typeof latestTeacherNote === 'string')) {
    const noteText = latestTeacherNote.notes || String(latestTeacherNote)
    if (!combinedTeacherLogs.some((t) => t.notes === noteText)) {
      combinedTeacherLogs.push({ notes: noteText, date: latestTeacherNote.date || 'Recent' })
    }
  }

  const teacherRatingValues: number[] = []
  combinedTeacherLogs.forEach((t) => {
    ;[t.attention_rating, t.emotional_regulation, t.peer_interaction, t.motor_skills].forEach((val) => {
      const num = Number(val)
      if (!Number.isNaN(num) && num >= 1 && num <= 5) teacherRatingValues.push(num)
    })
  })
  const avgTeacherRating =
    teacherRatingValues.length > 0
      ? teacherRatingValues.reduce((a, b) => a + b, 0) / teacherRatingValues.length
      : null
  const teacherScoreOutOf10 = Number(
    Math.max(
      1.0,
      Math.min(
        10.0,
        avgTeacherRating !== null
          ? (avgTeacherRating / 5) * 9.4 + Math.min(0.6, combinedTeacherLogs.length * 0.15)
          : combinedTeacherLogs.length > 0
          ? 7.0 + Math.min(0.9, combinedTeacherLogs.length * 0.25)
          : 6.0
      )
    ).toFixed(2)
  )

  // ── Section 4: Parent Home Observations & Game Feedback (/10) ──────────
  const combinedParentLogs: any[] = [...parentObservations]
  const combinedFeedbackLogs: any[] = [...parentFeedback]
  observations.forEach((o: any) => {
    if (o?.source === 'Parent' || o?.home_notes || o?.routine_transitions || o?.communication_attempts) {
      if (!combinedParentLogs.some((p) => p.id && p.id === o.id)) combinedParentLogs.push(o)
    }
    if (o?.source === 'Parent Feedback' || o?.enjoyment_rating !== undefined) {
      if (!combinedFeedbackLogs.some((f) => f.id && f.id === o.id)) combinedFeedbackLogs.push(o)
    }
  })

  const parentScoresOut5: number[] = []
  combinedParentLogs.forEach((p) => {
    if (p.routine_transitions) parentScoresOut5.push(Math.max(1, Math.min(5, Number(p.routine_transitions))))
    if (p.communication_attempts) parentScoresOut5.push(Math.max(1, Math.min(5, Number(p.communication_attempts))))
    if (p.sensory_sensitivity) {
      // Lower sensory distress = stronger regulation comfort (1->5, 5->1)
      parentScoresOut5.push(Math.max(1, Math.min(5, 6 - Number(p.sensory_sensitivity))))
    }
  })
  combinedFeedbackLogs.forEach((f) => {
    if (f.enjoyment_rating) parentScoresOut5.push(Math.max(1, Math.min(5, Number(f.enjoyment_rating))))
    if (f.assistance_needed) {
      parentScoresOut5.push(Math.max(1, Math.min(5, 6 - Number(f.assistance_needed))))
    }
    if (f.frustration_level) {
      parentScoresOut5.push(Math.max(1, Math.min(5, 6 - Number(f.frustration_level))))
    }
  })

  const avgParentRating =
    parentScoresOut5.length > 0
      ? parentScoresOut5.reduce((a, b) => a + b, 0) / parentScoresOut5.length
      : null
  const parentEntriesTotal = combinedParentLogs.length + combinedFeedbackLogs.length
  const parentScoreOutOf10 = Number(
    Math.max(
      1.0,
      Math.min(
        10.0,
        avgParentRating !== null
          ? (avgParentRating / 5) * 9.4 + Math.min(0.6, parentEntriesTotal * 0.2)
          : parentEntriesTotal > 0
          ? 7.2 + Math.min(0.8, parentEntriesTotal * 0.25)
          : 6.2
      )
    ).toFixed(2)
  )

  // ── Section 5: Session Practice Consistency, Minutes & Attention (/10) ─
  const sessionRatio = Math.min(1, Math.sqrt(Math.max(0, sessionsCount) / 20))
  const minuteRatio = Math.min(1, Math.sqrt(Math.max(0, totalMinutes) / 110))
  const staminaIndex = (sessionRatio + minuteRatio) / 2
  const attentionAdj =
    attentionStatus === 're_engage_needed' ? -1.5 : attentionStatus === 'mild_drift' ? -0.7 : 0
  const practiceScoreOutOf10 = Number(
    Math.max(1.0, Math.min(10.0, staminaIndex * 9.5 + 0.4 + attentionAdj)).toFixed(2)
  )

  // ── Weighted Combination Table ──────────────────────────────────────────
  const sectionSpecs: Array<{
    key: BandWeightKey
    label: string
    rawWeight: number
    scoreOutOf10: number
    sourceSummary: string
    evidenceDetail: string
  }> = [
    {
      key: 'gamesScore',
      label: '15-Game Curriculum Marks',
      rawWeight: activeW.gamesScoreWeight,
      scoreOutOf10: gamesScoreOutOf10,
      sourceSummary: 'Adaptive Quest Telemetry & 15-Game Marks',
      evidenceDetail: `${platformMarksSummary.totalScore.toFixed(1)}/${platformMarksSummary.maxPossibleScore} marks (${mastered.length}/15 mastered, Attempted Avg ${attemptedAvg.toFixed(1)}/10)`,
    },
    {
      key: 'domainProfile',
      label: '6-Domain Skill Profile',
      rawWeight: activeW.domainProfileWeight,
      scoreOutOf10: domainProfileScoreOutOf10,
      sourceSummary: 'Motor, Focus, Emotion, Speech, Social & Living',
      evidenceDetail: `${weightedPct.toFixed(1)}% core-weighted avg (Lowest ${minPct}%, Spread ${spread}%)`,
    },
    {
      key: 'teacherObs',
      label: 'Teacher Observations & Ratings',
      rawWeight: activeW.teacherObsWeight,
      scoreOutOf10: teacherScoreOutOf10,
      sourceSummary: 'Classroom Educator Notes & Domain Scores',
      evidenceDetail:
        avgTeacherRating !== null
          ? `${combinedTeacherLogs.length} classroom log(s) • Avg rating ${avgTeacherRating.toFixed(1)}/5`
          : combinedTeacherLogs.length > 0
          ? `${combinedTeacherLogs.length} educator narrative log(s) verified`
          : 'No classroom ratings logged yet (baseline 6.0/10)',
    },
    {
      key: 'parentObs',
      label: 'Parent Observations & Home Feedback',
      rawWeight: activeW.parentObsWeight,
      scoreOutOf10: parentScoreOutOf10,
      sourceSummary: 'Home Routines, Communication & Game Feedback',
      evidenceDetail:
        avgParentRating !== null
          ? `${combinedParentLogs.length} home log(s) + ${combinedFeedbackLogs.length} feedback • Avg ${avgParentRating.toFixed(1)}/5`
          : parentEntriesTotal > 0
          ? `${parentEntriesTotal} parent narrative update(s) logged`
          : 'No parent uploads logged yet (baseline 6.2/10)',
    },
    {
      key: 'practiceVolume',
      label: 'Practice Consistency & Focus',
      rawWeight: activeW.practiceVolumeWeight,
      scoreOutOf10: practiceScoreOutOf10,
      sourceSummary: 'Rounds Played, Minutes & Attention State',
      evidenceDetail: `${sessionsCount} rounds • ${Math.round(totalMinutes)} mins • ${
        attentionStatus === 're_engage_needed'
          ? 'Re-engage Needed'
          : attentionStatus === 'mild_drift'
          ? 'Mild Drift'
          : 'Steady Engaged'
      }`,
    },
  ]

  const weightBreakdown: BandWeightBreakdownItem[] = sectionSpecs.map((spec) => {
    const share = denom > 0 ? spec.rawWeight / denom : 0.2
    const normPct = Number((share * 100).toFixed(1))
    const weightedPoints = Number((spec.scoreOutOf10 * share).toFixed(2))
    return {
      key: spec.key,
      label: spec.label,
      dataSourceSummary: spec.sourceSummary,
      rawEvidenceDetail: spec.evidenceDetail,
      rawWeightInput: spec.rawWeight,
      normalizedWeightPct: normPct,
      sectionScoreOutOf10: spec.scoreOutOf10,
      weightedPoints,
      calculationFormula: `${spec.scoreOutOf10.toFixed(1)} × ${normPct.toFixed(0)}% = +${weightedPoints.toFixed(2)}`,
    }
  })

  const weightedBaseBand = Number(
    weightBreakdown.reduce((acc, item) => acc + item.weightedPoints, 0).toFixed(2)
  )

  // Transparent Clinical Rigor Advisories & Gentle Guardrails
  const hardGatesTriggered: string[] = []
  let rigorAdjustment = 0
  if (minPct < 45) {
    hardGatesTriggered.push(`Weakest skill domain ${minPct}% < 45% threshold (-0.30 balance guardrail)`)
    rigorAdjustment -= 0.3
  } else if (minPct < 60) {
    hardGatesTriggered.push(`Priority skill growth needed on lowest domain (${minPct}% < 60%)`)
  }
  if (mastered.length < 3) {
    hardGatesTriggered.push(`Early curriculum coverage (${mastered.length}/15 mastered — -0.25 rigor guardrail)`)
    rigorAdjustment -= 0.25
  }
  if (hardCount === 0 && medCount === 0) {
    hardGatesTriggered.push('Advisory: No Medium/Hard quests mastered yet')
  }
  if (!mastered.some((m) => m.level >= 4)) {
    hardGatesTriggered.push('Advisory: Level 4–5 real-world quests boost independence tier')
  }

  rigorAdjustment = Number(rigorAdjustment.toFixed(2))
  const computed = weightedBaseBand + rigorAdjustment
  const aiSuggestedBand = Number(Math.max(1.0, Math.min(9.8, computed)).toFixed(1))
  const aiTierLabel = getBandTierLabel(aiSuggestedBand)

  const factors: StrictValuationFactor[] = weightBreakdown.map((wb) => ({
    criterion: `${wb.label} (${wb.normalizedWeightPct.toFixed(0)}%)`,
    observed: `${wb.sectionScoreOutOf10.toFixed(1)} / 10`,
    impact: `+${wb.weightedPoints.toFixed(2)} pts`,
    assessment: wb.rawEvidenceDetail,
  }))

  const rubricSummary =
    `Weighted Sum (${weightSourceLabel}): ` +
    weightBreakdown.map((w) => `${w.label.split(' ')[0]} ${w.sectionScoreOutOf10.toFixed(1)}×${w.normalizedWeightPct.toFixed(0)}%`).join(' + ') +
    ` = ${weightedBaseBand.toFixed(2)}` +
    (rigorAdjustment !== 0 ? ` ${rigorAdjustment.toFixed(2)}` : '') +
    ` -> Calculated Band ${aiSuggestedBand.toFixed(1)}/10.0.`

  return {
    aiSuggestedBand,
    aiTierLabel,
    rubricSummary,
    weightSourceLabel,
    appliedWeights: activeW,
    weightedBaseBand,
    rigorAdjustment,
    weightBreakdown,
    hardGatesTriggered,
    factors,
  }
}

export function formatCurrentTimestamp(date = new Date()): string {
  const datePart = date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
  const timePart = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
  return `${datePart} • ${timePart}`
}

export function buildStudentAISynthesis(params: {
  student: any
  assignments?: any[]
  sessionHistory?: any[]
  clientGamesCompleted?: Record<string, number>
  observations?: any[]
  teacherObservations?: any[]
  parentObservations?: any[]
  parentFeedback?: any[]
  weights?: BandSectionWeights | null
  weightSourceLabel?: string
  behavioralInsights?: { strengths?: string[]; growth_areas?: string[]; confidence_score?: number } | null
  attentionStatus?: string
  portalSource: DownloadPortalSource
  downloadedBy: string
  schoolName?: string
  educatorName?: string
  guardianName?: string
  studentAvatarOverride?: string
  bandOverride?: {
    teacherFinalBand?: number | null
    educatorRemarks?: string
    verifiedByTeacher?: string
    schoolName?: string
    certifiedAt?: string
  } | null
  now?: Date
}): StudentAISynthesisReport {
  const now = params.now || new Date()
  const stu = params.student || {}
  const studentName = stu.full_name || stu.name || 'Alex Miller'
  const studentId = stu.student_id || stu.id || 'STU-1001'
  const studentAvatar = params.studentAvatarOverride || stu.avatar || 'preset:boy'
  const age = Number(stu.age || 7)
  const className = stu.class_name || stu.class || 'Sunflower Room'
  const schoolName = (
    params.schoolName ||
    params.bandOverride?.schoolName ||
    stu.school_name ||
    'SkillSpark Inclusive Learning Academy'
  ).trim()
  const educatorName = (
    params.educatorName ||
    stu.teacher_name ||
    'Ms. Sarah Wilson (Lead Special Educator)'
  ).trim()
  const guardianName =
    params.guardianName || stu.parent_name || stu.guardian_name || 'Elena Miller'

  const rawAssignments =
    Array.isArray(params.assignments) && params.assignments.length > 0
      ? params.assignments
      : Array.isArray(stu.assignments)
      ? stu.assignments
      : []

  const rawSessions =
    Array.isArray(params.sessionHistory) && params.sessionHistory.length > 0
      ? params.sessionHistory
      : Array.isArray(stu.session_history)
      ? stu.session_history
      : []

  const activities: ActivityLogRow[] = rawAssignments.map((asg: any, idx: number) => {
    const g = getGameById(asg.game_id)
    const lvlInfo = LEVEL_INFO[g?.level || 1]
    const status: 'Mastered' | 'Active' | 'Upcoming' =
      asg.status === 'completed'
        ? 'Mastered'
        : asg.is_unlocked === 1 || asg.is_unlocked === true
        ? 'Active'
        : 'Upcoming'
    return {
      order: Number(asg.sequence_order || idx + 1),
      level: g?.level || 1,
      levelName: lvlInfo?.name || 'Foundational',
      gameId: asg.game_id,
      gameName: g?.name || asg.game_id,
      domain: lvlInfo?.name || 'Core Skill',
      difficulty: String(asg.difficulty || 'easy'),
      status,
    }
  })

  const masteredCount = activities.filter((a) => a.status === 'Mastered').length
  const totalAssigned = activities.length || Number(stu.total_assigned || 6)
  const activeQuest = activities.find((a) => a.status === 'Active') || activities[0]

  const bp = stu.behavioral_profile || {}
  const rp = stu.radar_profile || {}
  const toPct = (raw: unknown, fallbackPct: number): number => {
    if (raw === undefined || raw === null || raw === '') return fallbackPct
    const n = Number(raw)
    if (Number.isNaN(n)) return fallbackPct
    return Math.round(n <= 1 ? n * 100 : n)
  }

  const metricSpecs = [
    {
      key: 'motor_skills',
      label: 'Motor Coordination & Control',
      shortLabel: 'Motor',
      score: toPct(stu.motor_skills ?? bp.motor_skills ?? rp['Motor Skills'], 74),
    },
    {
      key: 'attention_focus',
      label: 'Visual Attention & Focus',
      shortLabel: 'Attention',
      score: toPct(stu.attention_focus ?? bp.attention_focus ?? rp['Attention & Focus'], 68),
    },
    {
      key: 'emotion_recognition',
      label: 'Emotion & Expression Recognition',
      shortLabel: 'Emotion',
      score: toPct(stu.emotion_recognition ?? bp.emotion_recognition ?? rp['Emotion Recognition'], 79),
    },
    {
      key: 'speech_communication',
      label: 'Speech & Expressive Language',
      shortLabel: 'Speech',
      score: toPct(
        stu.speech_communication ??
          stu.communication_language ??
          bp.communication_language ??
          rp['Communication & Language'] ??
          rp['Speech & Communication'],
        64
      ),
    },
    {
      key: 'social_interaction',
      label: 'Social Reciprocity & Turn-Taking',
      shortLabel: 'Social',
      score: toPct(
        stu.social_reciprocity ??
          stu.social_interaction ??
          bp.social_interaction ??
          rp['Social Interaction'] ??
          rp['Social Reciprocity'],
        70
      ),
    },
    {
      key: 'daily_living',
      label: 'Daily Living & Community Readiness',
      shortLabel: 'Daily Living',
      score: toPct(stu.daily_living ?? bp.daily_living ?? rp['Daily Living'], 76),
    },
  ]

  const domains: DomainInsight[] = metricSpecs.map((m) => {
    const status: 'Strength' | 'Developing' | 'Priority Focus' =
      m.score >= 75 ? 'Strength' : m.score >= 60 ? 'Developing' : 'Priority Focus'
    const interpretation =
      status === 'Strength'
        ? `Strong independent consistency (${m.score}%) — ready for higher difficulty progression.`
        : status === 'Developing'
        ? `Solid steady foundation (${m.score}%) — responds well to visual cues & reinforcement.`
        : `Priority growth opportunity (${m.score}%) — scaffolded pacing and daily carryover recommended.`
    return { ...m, status, interpretation }
  })

  const { gameMarks, platformMarksSummary } = computeAllGameMarks({
    domains,
    assignments: rawAssignments,
    sessionHistory: rawSessions,
    clientGamesCompleted: params.clientGamesCompleted,
  })

  const sortedAsc = [...domains].sort((a, b) => a.score - b.score)
  const sortedDesc = [...domains].sort((a, b) => b.score - a.score)
  const topTwo = sortedDesc.slice(0, 2)

  const improvements: ImprovementActionItem[] = sortedAsc.slice(0, 3).map((d, idx) => {
    const strat = DOMAIN_STRATEGIES[d.key] || DOMAIN_STRATEGIES.speech_communication
    const targetGame = getGameById(strat.gameId) || GAME_CATALOGUE[0]
    return {
      domain: d.label,
      currentScore: d.score,
      targetScore: Math.min(95, Math.max(d.score + 12, 75)),
      priority: idx === 0 ? 'High Priority' : idx === 1 ? 'Moderate Priority' : 'Maintenance',
      whyItMatters: strat.whyItMatters,
      classroomAction: strat.classroomAction,
      homeCarryover: strat.homeCarryover,
      recommendedGameName: targetGame.name,
      recommendedGameId: targetGame.id,
    }
  })

  const focusStatusLabel =
    params.attentionStatus === 're_engage_needed'
      ? 'Gentle Reset Suggested'
      : params.attentionStatus === 'mild_drift'
      ? 'Light Focus Support'
      : 'Steady Engaged Focus'

  const avgScore = Math.round(domains.reduce((acc, x) => acc + x.score, 0) / domains.length)
  const customStrength = params.behavioralInsights?.strengths?.[0]
  const customGrowth = params.behavioralInsights?.growth_areas?.[0]

  const executiveParagraph =
    `${studentName} demonstrates a multi-domain developmental readiness index of ${avgScore}% with a cumulative platform game mark score of ${platformMarksSummary.totalScore.toFixed(
      1
    )}/${platformMarksSummary.maxPossibleScore} (avg ${platformMarksSummary.attemptedAverageOutOf10.toFixed(
      1
    )}/10 on attempted quests), led by ${topTwo[0].label} (${topTwo[0].score}%) and ${topTwo[1].label} (${topTwo[1].score}%).` +
    (customStrength ? ` Observed strength: ${customStrength}.` : '') +
    ` Priority development targets ${improvements[0].domain} (${improvements[0].currentScore}% -> target ${improvements[0].targetScore}%) through scaffolded difficulty advancement.` +
    (customGrowth ? ` Focus note: ${customGrowth}.` : '')

  const masteredTitles = gameMarks
    .filter((g) => g.status === 'Mastered')
    .slice(0, 4)
    .map((g) => `${g.gameName} (${g.markOutOf10.toFixed(1)}/10)`)

  const activityDescription =
    `Across ${platformMarksSummary.totalGames} platform quests (${totalAssigned} sequenced in active path), ${studentName} has mastered ${platformMarksSummary.masteredCount} games` +
    (masteredTitles.length > 0 ? ` — including ${masteredTitles.join(', ')}` : '') +
    (activeQuest
      ? ` — and is currently practicing "${activeQuest.gameName}" at ${activeQuest.difficulty} difficulty.`
      : '.') +
    ` Engagement records reflect ${Number(stu.sessions_count || stu.stars_earned || 15)} completed rounds totaling ${Number(stu.total_minutes || 95)} minutes under ${focusStatusLabel.toLowerCase()}.`

  const obsList: ObservationSummaryItem[] = []
  if (stu.latest_teacher_note) {
    obsList.push({
      source: 'Educator',
      date: stu.latest_teacher_note.date || 'Recent',
      note: stu.latest_teacher_note.notes || String(stu.latest_teacher_note),
    })
  }
  if (Array.isArray(params.observations)) {
    params.observations.slice(0, 4).forEach((o: any) => {
      const txt = o.notes || o.home_notes
      if (txt) {
        obsList.push({
          source: o.home_notes ? 'Parent' : 'Educator',
          date: o.date || o.created_at || 'Logged',
          note: txt,
        })
      }
    })
  }
  if (obsList.length === 0) {
    obsList.push(
      {
        source: 'Educator',
        date: 'Classroom Log',
        note: `Responds enthusiastically to visual guidance and completes Level 1–2 prompts smoothly when transitions include a calm 3-second countdown.`,
      },
      {
        source: 'Parent',
        date: 'Home Sync',
        note: `Short 5-minute evening practice aligns well with daily communication and calm turn-taking habits.`,
      }
    )
  }

  const stampDate = now.toISOString().slice(0, 10).replace(/-/g, '')
  const cleanId = studentId.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  const formattedTime = formatCurrentTimestamp(now)

  const sessionsCount = Number(stu.sessions_count || stu.stars_earned || 15)
  const totalMinutes = Number(stu.total_minutes || 95)

  const strictEval = computeStrictAIBandEvaluation({
    domains,
    activities,
    gameMarks,
    platformMarksSummary,
    sessionsCount,
    totalMinutes,
    attentionStatus: params.attentionStatus,
    teacherObservations: params.teacherObservations || stu.teacher_observations || [],
    parentObservations: params.parentObservations || stu.parent_observations || [],
    parentFeedback: params.parentFeedback || stu.parent_feedback || [],
    observations: params.observations || [],
    latestTeacherNote: stu.latest_teacher_note,
    behavioralInsights: params.behavioralInsights,
    weights: params.weights,
    weightSourceLabel: params.weightSourceLabel,
  })

  const backendCert = stu.band_certificate
  const rawFinalBand =
    params.bandOverride?.teacherFinalBand ??
    (backendCert && typeof backendCert.teacher_final_band === 'number'
      ? Number(backendCert.teacher_final_band)
      : null)

  const teacherCertified = rawFinalBand !== null && !Number.isNaN(rawFinalBand)
  const effectiveBand = Number((teacherCertified ? (rawFinalBand as number) : strictEval.aiSuggestedBand).toFixed(1))
  const effectiveTierLabel = getBandTierLabel(effectiveBand)
  const certifiedBy =
    params.bandOverride?.verifiedByTeacher ||
    backendCert?.verified_by_teacher ||
    educatorName
  const effectiveSchoolName =
    params.schoolName ||
    params.bandOverride?.schoolName ||
    backendCert?.school_name ||
    schoolName
  const certifiedAt =
    params.bandOverride?.certifiedAt ||
    backendCert?.certified_at ||
    formattedTime
  const defaultRemarks =
    `${studentName} completed ${platformMarksSummary.masteredCount} of ${platformMarksSummary.totalGames} platform quests (${platformMarksSummary.totalScore.toFixed(
      1
    )}/${platformMarksSummary.maxPossibleScore} marks) with strength in ${topTwo[0].label} (${topTwo[0].score}%). Targeted elevation on ${improvements[0].domain} will strengthen overall band standing.`
  const educatorRemarks =
    params.bandOverride?.educatorRemarks ||
    backendCert?.educator_remarks ||
    defaultRemarks

  return {
    appName: 'SkillSpark',
    appSubtitle: 'Adaptive ASD Learning & Developmental Support Platform',
    schoolName: effectiveSchoolName,
    reportId: `SS-RPT-${cleanId}-${stampDate}`,
    portalSource: params.portalSource,
    downloadedBy: params.downloadedBy,
    downloadedAt: formattedTime,
    student: {
      name: studentName,
      studentId,
      avatar: studentAvatar,
      age,
      className,
      guardianName,
      educatorName: certifiedBy,
      learningObjectives:
        stu.learning_objectives ||
        'Strengthen expressive speech phrases, visual attention stability, and confident social turn-taking.',
      supportRequirements:
        stu.support_requirements ||
        'Predictable visual transitions, calm sensory colors, and positive multimodal reinforcement.',
      sessionsCount,
      starsEarned: Number(stu.stars_earned || 15),
      totalMinutes,
      masteredCount,
      totalAssigned,
    },
    aiSuggestionNote: {
      headline: `${studentName}'s Adaptive Growth Synthesis & 15-Game Evaluation`,
      focusStatusLabel,
      executiveParagraph,
      activityDescription,
    },
    bandEvaluation: {
      aiSuggestedBand: strictEval.aiSuggestedBand,
      teacherFinalBand: teacherCertified ? effectiveBand : null,
      effectiveBand,
      teacherCertified,
      aiTierLabel: strictEval.aiTierLabel,
      effectiveTierLabel,
      educatorRemarks,
      certifiedBy,
      schoolName: effectiveSchoolName,
      certifiedAt,
      rubricSummary: strictEval.rubricSummary,
      weightSourceLabel: strictEval.weightSourceLabel,
      appliedWeights: strictEval.appliedWeights,
      weightedBaseBand: strictEval.weightedBaseBand,
      rigorAdjustment: strictEval.rigorAdjustment,
      weightBreakdown: strictEval.weightBreakdown,
      hardGatesTriggered: strictEval.hardGatesTriggered,
      factors: strictEval.factors,
    },
    domains,
    improvements,
    activities,
    gameMarks,
    platformMarksSummary,
    observations: obsList,
    verification: {
      verifiedByEngine: 'SkillSpark Adaptive Curriculum & Telemetry Engine',
      verifiedByEducator: certifiedBy,
      verificationCode: `VER-${cleanId}-${stampDate}-OK`,
      verifiedTimestamp: formattedTime,
    },
  }
}
