import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type UserRole = 'kid' | 'parent' | 'teacher' | 'student'

export interface AccountProfileData {
  avatar?: string // 'preset:fox' | 'boy-1' | 'girl-1' | 'data:image/...'
  displayName?: string
  email?: string
  phone?: string
  bio?: string
  className?: string
  schoolName?: string
  teacherName?: string
  age?: number
  relationship?: string
  learningGoals?: string
}

export const DEFAULT_SCHOOL_NAME = 'SkillSpark Inclusive Learning Academy'
export const DEFAULT_TEACHER_NAME = 'Ms. Sarah Wilson (Lead Special Educator)'

export interface BandSectionWeights {
  gamesScoreWeight: number
  domainProfileWeight: number
  teacherObsWeight: number
  parentObsWeight: number
  practiceVolumeWeight: number
}

export const DEFAULT_BAND_WEIGHTS: BandSectionWeights = {
  gamesScoreWeight: 40,
  domainProfileWeight: 20,
  teacherObsWeight: 15,
  parentObsWeight: 15,
  practiceVolumeWeight: 10,
}

export interface UploadedObservationRecord {
  id: string
  studentId: string
  source: 'Educator' | 'Parent' | 'Parent Feedback'
  date: string
  notes?: string
  home_notes?: string
  comments?: string
  attention_rating?: number
  emotional_regulation?: number
  peer_interaction?: number
  motor_skills?: number
  routine_transitions?: number
  communication_attempts?: number
  sensory_sensitivity?: number
  enjoyment_rating?: number
  frustration_level?: number
  assistance_needed?: number
  strategies_used?: string
  regulation_strategies?: string
}

export function getAccountProfileKey(
  role: UserRole | null,
  userId?: string,
  childId?: string,
  username?: string
): string {
  const r = role === 'student' ? 'kid' : role || 'guest'
  if (r === 'kid') return `kid:${childId || username || 'STU-1001'}`
  if (r === 'parent') return `parent:${userId || username || 'parent-user'}`
  return `teacher:${userId || username || 'usr-teacher-01'}`
}

export interface UserState {
  role: UserRole | null
  name: string
  childId: string
  userId?: string
  username?: string
  token?: string
  isLoggedIn: boolean
  pendingGreeting: boolean

  // Editable school / institution and lead teacher defaults synced across portals & PDFs
  schoolName: string
  teacherName: string

  // Persistent per-account editable profile & display picture settings
  profiles: Record<string, AccountProfileData>

  // Persistent editable band valuation weights (Classroom Default + Per-Student Override)
  defaultBandWeights: BandSectionWeights
  studentBandWeights: Record<string, BandSectionWeights>
  uploadedStudentRecords: Record<string, UploadedObservationRecord[]>

  // Teacher-certified 10-point student performance band certificates
  bandCertificates: Record<
    string,
    {
      studentId: string
      aiSuggestedBand: number
      teacherFinalBand: number
      bandTierLabel: string
      educatorRemarks: string
      verifiedByTeacher: string
      schoolName?: string
      certifiedAt: string
    }
  >

  // Level progression: which levels the kid has unlocked
  // Level 1 is always unlocked. Must complete a level to unlock next.
  unlockedLevels: number[]
  completedLevels: number[]

  // Session history (simple tracking)
  sessionsPlayed: number
  totalMinutes: number
  gamesCompleted: Record<string, number> // gameId -> completionCount

  // Actions
  login: (role: UserRole, name: string) => void
  setAuthSession: (
    user: { id: string; username: string; display_name: string; role: string; student_id?: string; avatar?: string },
    token: string
  ) => void
  dismissGreeting: () => void
  triggerGreeting: () => void
  updateAccountProfile: (accountKey: string, patch: Partial<AccountProfileData>) => void
  updateInstitutionInfo: (patch: { schoolName?: string; teacherName?: string }) => void
  saveBandCertificate: (
    studentId: string,
    cert: {
      aiSuggestedBand: number
      teacherFinalBand: number
      bandTierLabel: string
      educatorRemarks: string
      verifiedByTeacher: string
      schoolName?: string
      certifiedAt: string
    }
  ) => void
  saveDefaultBandWeights: (weights: BandSectionWeights) => void
  saveStudentBandWeights: (studentId: string, weights: BandSectionWeights) => void
  clearStudentBandWeights: (studentId: string) => void
  addUploadedStudentRecord: (studentId: string, record: UploadedObservationRecord) => void
  logout: () => void
  completeLevel: (level: number) => void
  recordSession: (gameId: string, durationMinutes: number) => void
}

export const useAuthStore = create<UserState>()(
  persist(
    (set, get) => ({
      role: null,
      name: '',
      childId: 'STU-1001',
      userId: undefined,
      username: undefined,
      token: undefined,
      isLoggedIn: false,
      pendingGreeting: false,
      schoolName: DEFAULT_SCHOOL_NAME,
      teacherName: DEFAULT_TEACHER_NAME,
      profiles: {},
      defaultBandWeights: { ...DEFAULT_BAND_WEIGHTS },
      studentBandWeights: {},
      uploadedStudentRecords: {},
      bandCertificates: {},
      unlockedLevels: [1],
      completedLevels: [],
      sessionsPlayed: 0,
      totalMinutes: 0,
      gamesCompleted: {},

      login: (role, name) => set({
        role,
        name,
        isLoggedIn: true,
        pendingGreeting: true,
      }),

      setAuthSession: (user, token) => {
        const mappedRole: UserRole = user.role === 'student' ? 'kid' : (user.role as UserRole)
        const key = getAccountProfileKey(mappedRole, user.id, user.student_id, user.username)
        const existingProfile = get().profiles[key]
        const resolvedName = existingProfile?.displayName || user.display_name
        const nextProfiles =
          user.avatar && !existingProfile?.avatar
            ? {
                ...get().profiles,
                [key]: { ...existingProfile, avatar: user.avatar },
              }
            : get().profiles

        set({
          role: mappedRole,
          name: resolvedName,
          userId: user.id,
          username: user.username,
          childId: user.student_id || 'STU-1001',
          token,
          isLoggedIn: true,
          pendingGreeting: true,
          profiles: nextProfiles,
        })
      },

      dismissGreeting: () => set({ pendingGreeting: false }),

      triggerGreeting: () => set({ pendingGreeting: true }),

      updateAccountProfile: (accountKey, patch) => {
        const state = get()
        const prev = state.profiles[accountKey] || {}
        const updated = { ...prev, ...patch }
        const currentKey = getAccountProfileKey(state.role, state.userId, state.childId, state.username)
        const nextSchool =
          patch.schoolName && patch.schoolName.trim()
            ? patch.schoolName.trim()
            : state.schoolName
        const nextTeacher =
          accountKey.startsWith('teacher:') && patch.displayName && patch.displayName.trim()
            ? patch.displayName.trim()
            : patch.teacherName && patch.teacherName.trim()
            ? patch.teacherName.trim()
            : state.teacherName
        set({
          profiles: {
            ...state.profiles,
            [accountKey]: updated,
          },
          schoolName: nextSchool,
          teacherName: nextTeacher,
          ...(accountKey === currentKey && patch.displayName ? { name: patch.displayName } : {}),
        })
      },

      updateInstitutionInfo: (patch) => {
        const state = get()
        const cleanSchool = patch.schoolName?.trim()
        const cleanTeacher = patch.teacherName?.trim()
        set({
          ...(cleanSchool ? { schoolName: cleanSchool } : {}),
          ...(cleanTeacher ? { teacherName: cleanTeacher } : {}),
        })
      },

      saveBandCertificate: (studentId, cert) => {
        const state = get()
        set({
          bandCertificates: {
            ...state.bandCertificates,
            [studentId]: {
              studentId,
              ...cert,
            },
          },
        })
      },

      saveDefaultBandWeights: (weights) => set({ defaultBandWeights: { ...weights } }),

      saveStudentBandWeights: (studentId, weights) => {
        const state = get()
        set({
          studentBandWeights: {
            ...state.studentBandWeights,
            [studentId]: { ...weights },
          },
        })
      },

      clearStudentBandWeights: (studentId) => {
        const state = get()
        const next = { ...state.studentBandWeights }
        delete next[studentId]
        set({ studentBandWeights: next })
      },

      addUploadedStudentRecord: (studentId, record) => {
        const state = get()
        const prev = state.uploadedStudentRecords[studentId] || []
        set({
          uploadedStudentRecords: {
            ...state.uploadedStudentRecords,
            [studentId]: [record, ...prev].slice(0, 30),
          },
        })
      },

      logout: () => set({
        role: null,
        name: '',
        userId: undefined,
        username: undefined,
        token: undefined,
        isLoggedIn: false,
        pendingGreeting: false,
      }),

      completeLevel: (level) => {
        const state = get()
        const newCompleted = state.completedLevels.includes(level)
          ? state.completedLevels
          : [...state.completedLevels, level]
        const nextLevel = level + 1
        const newUnlocked = nextLevel <= 5 && !state.unlockedLevels.includes(nextLevel)
          ? [...state.unlockedLevels, nextLevel]
          : state.unlockedLevels
        set({ completedLevels: newCompleted, unlockedLevels: newUnlocked })
      },

      recordSession: (gameId, durationMinutes) => {
        const state = get()
        const newGamesCompleted = { ...state.gamesCompleted }
        newGamesCompleted[gameId] = (newGamesCompleted[gameId] || 0) + 1
        set({
          sessionsPlayed: state.sessionsPlayed + 1,
          totalMinutes: state.totalMinutes + durationMinutes,
          gamesCompleted: newGamesCompleted,
        })
      },
    }),
    {
      name: 'skillspark-auth',
      partialize: (state) => {
        const { pendingGreeting: _ignored, ...persisted } = state
        return persisted
      },
    }
  )
)
