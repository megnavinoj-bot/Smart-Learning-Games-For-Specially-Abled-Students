import { useState, useEffect, lazy, Suspense } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  Users,
  Gamepad2,
  ClipboardList,
  GraduationCap,
  HeartHandshake,
  MessageSquare,
  Bell,
  Building2,
  X,
  KeyRound,
  RefreshCw,
  LogOut,
  Menu,
  Plus,
  Sparkles,
  CheckCircle2,
  Printer,
  Pencil,
  Play,
  Trash2,
  ArrowUp,
  ArrowDown,
  Send,
  FileText,
  Trophy,
  UserCheck,
  Camera,
  Mic,
  Box,
  Search,
  Award,
  ShieldCheck,
  Copy,
  Check,
  Scale,
} from 'lucide-react'
import { getAccountProfileKey, useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import { SkeletonStatsGrid, SkeletonCurriculum } from '../components/SkeletonLoader'
import SlideDrawer from '../components/SlideDrawer'
import QuestGlyph from '../components/QuestGlyph'
import UserAvatar from '../components/UserAvatar'
import ProfileSettingsModal from '../components/ProfileSettingsModal'
import AIStudentBriefCard from '../components/AIStudentBriefCard'
import TeacherBandWeightsEditor from '../components/TeacherBandWeightsEditor'
import {
  AmbientAuroraBg,
  AnimatedCounter,
  FloatingPageDock,
  GlassButton3D,
  RadialProgressRing,
  SpotlightGlassCard,
  TiltCard3D,
} from '../components/PremiumMotion'

const Teacher3DStage = lazy(() => import('../components/Teacher3DStage'))
import { SkillRadarChart, SegmentedRating } from '../components/SkillRadarChart'
import { playTapSound, playFilterSelectSound, playSuccessChime } from '../utils/soundFx'
import {
  apiTeacherDashboard,
  apiTeacherStudents,
  apiStudentDetail,
  apiCreateStudent,
  apiTeacherClasses,
  apiCreateClass,
  apiGetParents,
  apiCreateParent,
  apiAddTeacherObservation,
  apiGetRecommendations,
  apiTriggerRecommendation,
  apiApproveRecommendation,
  apiRejectRecommendation,
  apiGetNotifications,
  apiMarkNotificationRead,
  apiMarkAllNotificationsRead,
  type NotificationItem,
  apiGetMessages,
  apiSendMessage,
  apiCreateAssignment,
  apiDeleteAssignment,
  apiUnassignGame,
  apiUpdateAssignmentDifficulty,
  apiReorderAssignments,
  apiBulkAssignStudent,
  apiBulkAssignClass,
  apiClearPendingAssignments,
  apiGetStudentAssignments,
  apiGetStudentReport,
  apiGetCredentials,
  apiUpdateTeacherPassword,
  apiUpdateStudentPassword,
  apiUpdateParentPasswordByTeacher,
  apiUpdateStudent,
  apiUpdateParentByTeacher,
  apiGetTeacherProfile,
} from '../api/client'
import { GAME_CATALOGUE, getGameById, LEVEL_INFO } from '../data/games'

const DEFAULT_STUDENTS = [
  {
    id: 'STU-1001',
    user_id: 'usr-student-01',
    full_name: 'Alex Miller',
    dob: '2019-04-12',
    age: 7,
    class_id: 'cls-sunflower',
    class_name: 'Sunflower Room (Early Primary)',
    learning_objectives: 'Develop joint attention, practice reciprocal waiting during turn-taking, expand expressive vocabulary in school settings.',
    interests: 'Trains, Space, Dinosaurs, Bubbles',
    preferred_activities: 'Bubble Hunt, Talk & Build, Shopping Adventure',
    support_requirements: 'Responds best to visual timers and gentle auditory chimes; avoid sudden loud buzzer sounds.',
    avatar: 'boy-1',
    status: 'active',
    attention_focus: 0.74,
    motor_skills: 0.81,
    communication_language: 0.7,
    emotion_recognition: 0.73,
    social_interaction: 0.68,
    daily_living: 0.93,
    confidence_score: 0.95,
    sessions_count: 15,
    parent_id: 'parent-user',
    parent_name: 'Elena Miller (Parent)',
    parent_username: 'parent',
    parent_email: 'elena.miller@example.com',
    parent_phone: '+1 (555) 234-5678',
    parent_relationship: 'Mother',
  },
  {
    id: 'STU-1002',
    user_id: 'usr-student-02',
    full_name: 'Maya Lin',
    dob: '2018-09-20',
    age: 8,
    class_id: 'cls-sunflower',
    class_name: 'Sunflower Room (Early Primary)',
    learning_objectives: 'Enhance fine-motor precision, practice facial expression recognition, and school routine transition steps.',
    interests: 'Animals, Drawing, Music, Supermarket',
    preferred_activities: 'Emotion Mirror, Pattern Trail, Community Travel',
    support_requirements: 'Prefers larger buttons and clear high-contrast visual cues.',
    avatar: 'girl-1',
    status: 'active',
    attention_focus: 0.68,
    motor_skills: 0.72,
    communication_language: 0.65,
    emotion_recognition: 0.78,
    social_interaction: 0.7,
    daily_living: 0.82,
    confidence_score: 0.88,
    sessions_count: 12,
    parent_id: 'usr-parent-1ae3d9',
    parent_name: 'David Lin',
    parent_username: 'david_parent',
    parent_email: 'david.lin@example.com',
    parent_phone: '+1 (555) 876-5432',
    parent_relationship: 'Father',
  },
]

const DEFAULT_PARENTS = [
  {
    id: 'parent-user',
    username: 'parent',
    full_name: 'Elena Miller (Parent)',
    role: 'parent',
    email: 'elena.miller@example.com',
    phone: '+1 (555) 234-5678',
    student_id: 'STU-1001',
    student_name: 'Alex Miller',
    relationship: 'Mother',
  },
  {
    id: 'usr-parent-1ae3d9',
    username: 'david_parent',
    full_name: 'David Lin',
    role: 'parent',
    email: 'david.lin@example.com',
    phone: '+1 (555) 876-5432',
    student_id: 'STU-1002',
    student_name: 'Maya Lin',
    relationship: 'Father',
  },
]

export const GAME_ENHANCED_META: Record<string, { domain: string; domainIcon: string; shortDesc: string; skillTarget: string }> = {
  'bubble-hunt': {
    domain: 'Motor Skills & Coordination',
    domainIcon: 'Motor',
    shortDesc: 'Pop bubbles using hand-pinch gestures to build fine motor control and focus.',
    skillTarget: 'Finger pinch precision & hand-eye tracking',
  },
  'follow-the-star': {
    domain: 'Attention & Focus',
    domainIcon: 'Focus',
    shortDesc: 'Track moving star targets smoothly to sustain visual focus.',
    skillTarget: 'Smooth visual pursuit & head tracking',
  },
  'pattern-trail': {
    domain: 'Motor Skills & Coordination',
    domainIcon: 'Trace',
    shortDesc: 'Trace letters, numbers, and shapes with your fingertip.',
    skillTarget: 'Path planning & motor dexterity',
  },
  'emotion-mirror': {
    domain: 'Emotion Recognition',
    domainIcon: 'Emotion',
    shortDesc: 'Recognize and mimic facial expressions with real-time guidance.',
    skillTarget: 'Affect recognition & facial imitation',
  },
  'body-says-it': {
    domain: 'Emotion & Social Awareness',
    domainIcon: 'Posture',
    shortDesc: 'Identify feelings and intent from character posture and gestures.',
    skillTarget: 'Non-verbal body language cues',
  },
  'object-quest': {
    domain: 'Attention & Visual Naming',
    domainIcon: 'Scan',
    shortDesc: 'Show everyday objects to the camera for smart matching and naming.',
    skillTarget: 'Object recognition & categorization',
  },
  'talk-and-build': {
    domain: 'Communication & Speech',
    domainIcon: 'Speech',
    shortDesc: 'Answer scene questions using voice or gentle touch cards.',
    skillTarget: 'Sentence building & auditory comprehension',
  },
  'describe-the-scene': {
    domain: 'Expressive Communication',
    domainIcon: 'Story',
    shortDesc: 'Watch short story clips and describe what is happening.',
    skillTarget: 'Narrative expression & vocabulary',
  },
  'object-quest-see-say': {
    domain: 'Speech & Rapid Naming',
    domainIcon: 'Naming',
    shortDesc: 'View clear objects on screen and speak their names aloud.',
    skillTarget: 'Rapid naming & vocal clarity',
  },
  'look-point-share': {
    domain: 'Social Interaction',
    domainIcon: 'Joint Focus',
    shortDesc: 'Follow cues and point to animals to practice joint attention.',
    skillTarget: 'Joint attention & referential pointing',
  },
  'my-turn-your-turn': {
    domain: 'Reciprocal Interaction',
    domainIcon: 'Turn-Taking',
    shortDesc: 'Wait calmly on red signals and raise your hand on green signals.',
    skillTarget: 'Turn-taking & impulse regulation',
  },
  'copy-my-move': {
    domain: 'Motor & Social Imitation',
    domainIcon: 'Imitation',
    shortDesc: 'Mirror full-body postures and gestures shown by the guide.',
    skillTarget: 'Motor mimicry & spatial awareness',
  },
  'school-day-simulator': {
    domain: 'Daily Living & School Routines',
    domainIcon: 'Campus',
    shortDesc: 'Navigate a 3D school campus, ask for help, and transition smoothly.',
    skillTarget: 'Classroom routines & peer greetings',
  },
  'community-travel-simulator': {
    domain: 'Daily Living & Community Navigation',
    domainIcon: 'Transit',
    shortDesc: 'Wait at the bus stop, choose routes, and pay fare politely in 3D.',
    skillTarget: 'Transit navigation & community safety',
  },
  'shopping-adventure': {
    domain: 'Daily Living & Functional Skills',
    domainIcon: 'Shopping',
    shortDesc: 'Collect grocery items from a list and complete checkout in 3D.',
    skillTarget: 'Task sequencing & checkout dialogue',
  },
}

type TabType = 'overview' | 'ranking' | 'curriculum' | 'students' | 'parents' | 'security' | 'observations' | 'messages' | 'weights' | 'report'

export default function TeacherDashboard() {
  const {
    name,
    logout,
    userId,
    username,
    profiles,
    bandCertificates,
    schoolName: globalSchoolName,
    teacherName: globalTeacherName,
    updateAccountProfile,
    addUploadedStudentRecord,
  } = useAuthStore()
  const calmMode = useSensoryStore((s) => s.calmMode)
  const navigate = useNavigate()

  const [teacherProfile, setTeacherProfile] = useState<any>(null)
  const [showTeacherProfileModal, setShowTeacherProfileModal] = useState(false)
  const [studentQuickQuery, setStudentQuickQuery] = useState('')
  const [cohortTierFilter, setCohortTierFilter] = useState<'all' | 'Thriving' | 'Steady Growth' | 'Special Care Focus'>('all')
  const [copiedCredId, setCopiedCredId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [studentSubView, setStudentSubView] = useState<'profiles' | 'cohort'>('profiles')
  const [curriculumSubView, setCurriculumSubView] = useState<'catalog' | 'sequence'>('catalog')
  const [securityRoleFilter, setSecurityRoleFilter] = useState<'all' | 'teacher' | 'student' | 'parent'>('all')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [students, setStudents] = useState<any[]>(DEFAULT_STUDENTS)
  const [classes, setClasses] = useState<any[]>([])
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [selectedStudentId, setSelectedStudentId] = useState('STU-1001')
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<any>(null)
  const [reportData, setReportData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const [curriculumStudentId, setCurriculumStudentId] = useState('STU-1001')
  const [curriculumAssignments, setCurriculumAssignments] = useState<any[]>([])
  const [applyToAllClass, setApplyToAllClass] = useState(false)
  const [curriculumSuccessMsg, setCurriculumSuccessMsg] = useState<string | null>(null)
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<number | 'all'>('all')
  const [assigningGameId, setAssigningGameId] = useState<string | null>(null)

  const [rlLoadingStudentId, setRlLoadingStudentId] = useState<string | null>(null)
  const [teacherNotifications, setTeacherNotifications] = useState<NotificationItem[]>([])
  const [unreadTeacherNotifs, setUnreadTeacherNotifs] = useState(0)
  const [teacherNotifDrawerOpen, setTeacherNotifDrawerOpen] = useState(false)
  const [latestRlRecommendation, setLatestRlRecommendation] = useState<any>(null)
  const [rlBannerDismissed, setRlBannerDismissed] = useState(false)
  const [rlActionToast, setRlActionToast] = useState<string | null>(null)

  const [editingStudentPinId, setEditingStudentPinId] = useState<string | null>(null)
  const [newStudentPinValue, setNewStudentPinValue] = useState('')
  const [editingParentPwId, setEditingParentPwId] = useState<string | null>(null)
  const [newParentPwValue, setNewParentPwValue] = useState('')
  const [teacherCurrentPw, setTeacherCurrentPw] = useState('')
  const [teacherNewPw, setTeacherNewPw] = useState('')
  const [teacherConfirmPw, setTeacherConfirmPw] = useState('')
  const [securityToast, setSecurityToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [showAddStudentModal, setShowAddStudentModal] = useState(false)
  const [showAddClassModal, setShowAddClassModal] = useState(false)
  const [showAddParentModal, setShowAddParentModal] = useState(false)
  const [parents, setParents] = useState<any[]>(DEFAULT_PARENTS)
  const [newClassName, setNewClassName] = useState('')
  const [newClassDesc, setNewClassDesc] = useState('')
  const [newParentForm, setNewParentForm] = useState({
    full_name: '',
    username: '',
    password: 'parent123',
    student_id: 'STU-1001',
    relationship: 'Mother / Primary Caregiver',
    email: '',
    phone: '',
  })
  const [newStudentForm, setNewStudentForm] = useState({
    full_name: '',
    username: '',
    password: '1234',
    age: 7,
    class_id: 'cls-sunflower',
    learning_objectives: '',
    interests: '',
    preferred_activities: '',
    support_requirements: '',
    avatar: 'boy-1',
  })

  const [showEditStudentModal, setShowEditStudentModal] = useState(false)
  const [editStudentForm, setEditStudentForm] = useState({
    id: '',
    full_name: '',
    username: '',
    dob: '',
    age: 7,
    class_id: 'cls-sunflower',
    school_name: '',
    teacher_name: '',
    avatar: 'boy-1',
    status: 'active',
    learning_objectives: '',
    interests: '',
    preferred_activities: '',
    support_requirements: '',
  })
  const [editStudentSaving, setEditStudentSaving] = useState(false)
  const [editStudentError, setEditStudentError] = useState<string | null>(null)
  const [editStudentSuccess, setEditStudentSuccess] = useState<string | null>(null)

  const [showEditParentModal, setShowEditParentModal] = useState(false)
  const [showIepModal, setShowIepModal] = useState(false)
  const [editParentForm, setEditParentForm] = useState({
    id: '',
    display_name: '',
    username: '',
    email: '',
    phone: '',
    relationship: '',
    student_id: '',
  })
  const [editParentSaving, setEditParentSaving] = useState(false)
  const [editParentError, setEditParentError] = useState<string | null>(null)
  const [editParentSuccess, setEditParentSuccess] = useState<string | null>(null)

  const [obsForm, setObsForm] = useState({
    student_id: 'STU-1001',
    attention_rating: 4,
    emotional_regulation: 4,
    peer_interaction: 3,
    motor_skills: 4,
    triggers_observed: '',
    strategies_used: '',
    notes: '',
  })
  const [obsSavedMessage, setObsSavedMessage] = useState<string | null>(null)

  const [messages, setMessages] = useState<any[]>([])
  const [newMessageText, setNewMessageText] = useState('')

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const loadTeacherNotifications = async () => {
    try {
      const res = await apiGetNotifications({ role: 'teacher', limit: 30 })
      setTeacherNotifications(res?.notifications || [])
      setUnreadTeacherNotifs(res?.unread_count ?? (res?.notifications || []).filter((n) => !n.is_read).length)
    } catch {
      // ignore
    }
  }

  const loadCurriculumAssignments = async (studentId: string = curriculumStudentId) => {
    try {
      const asgs = await apiGetStudentAssignments(studentId)
      if (Array.isArray(asgs)) setCurriculumAssignments(asgs)
    } catch {
      // ignore
    }
  }

  const loadCredentials = async () => {
    try {
      await apiGetCredentials()
    } catch {
      // ignore
    }
  }

  const loadMessages = async (studentId: string) => {
    try {
      const msgs = await apiGetMessages(studentId)
      setMessages(msgs)
    } catch {
      // ignore
    }
  }

  const loadStudentDetail = async (studentId: string) => {
    setSelectedStudentId(studentId)
    try {
      const detail = await apiStudentDetail(studentId)
      setSelectedStudentDetail(detail)
      setObsForm((prev) => ({ ...prev, student_id: studentId }))
      loadMessages(studentId)
    } catch {
      // ignore
    }
  }

  const loadDashboard = async () => {
    try {
      setLoading(true)
      const results = await Promise.allSettled([
        apiTeacherDashboard(),
        apiTeacherStudents(),
        apiTeacherClasses(),
        apiGetRecommendations(undefined, 'pending_approval'),
        apiGetParents(),
        apiGetTeacherProfile(),
      ])

      const dash = results[0].status === 'fulfilled' ? results[0].value : null
      const stuList = results[1].status === 'fulfilled' && Array.isArray(results[1].value) && results[1].value.length > 0 ? results[1].value : null
      const clsList = results[2].status === 'fulfilled' && Array.isArray(results[2].value) && results[2].value.length > 0 ? results[2].value : null
      const recList = results[3].status === 'fulfilled' && Array.isArray(results[3].value) ? results[3].value : []
      const parList = results[4].status === 'fulfilled' && Array.isArray(results[4].value) && results[4].value.length > 0 ? results[4].value : null
      const tProf = results[5].status === 'fulfilled' ? results[5].value : null
      if (tProf) setTeacherProfile(tProf)

      if (dash) setDashboardData(dash)
      if (stuList) {
        setStudents(stuList)
        loadStudentDetail(stuList[0].id)
      } else {
        loadStudentDetail('STU-1001')
      }
      if (clsList) setClasses(clsList)
      if (recList) setRecommendations(recList)
      if (parList) setParents(parList)

      await loadCurriculumAssignments(curriculumStudentId)
      await loadCredentials()
      await loadTeacherNotifications()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const handleMarkTeacherNotifRead = async (notifId: string) => {
    try {
      await apiMarkNotificationRead(notifId)
      setTeacherNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, is_read: 1 } : n)))
      setUnreadTeacherNotifs((prev) => Math.max(0, prev - 1))
    } catch {
      // ignore
    }
  }

  const handleMarkAllTeacherNotifsRead = async () => {
    try {
      await apiMarkAllNotificationsRead({ role: 'teacher' })
      setTeacherNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })))
      setUnreadTeacherNotifs(0)
      playTapSound()
    } catch {
      // ignore
    }
  }

  const handleUpdateTeacherPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teacherNewPw || teacherNewPw.length < 3) {
      setSecurityToast({ type: 'error', message: 'Password must be at least 3 characters.' })
      return
    }
    if (teacherNewPw !== teacherConfirmPw) {
      setSecurityToast({ type: 'error', message: 'Passwords do not match.' })
      return
    }
    try {
      await apiUpdateTeacherPassword(teacherNewPw, teacherCurrentPw || undefined)
      setSecurityToast({ type: 'success', message: 'Educator password updated.' })
      setTeacherCurrentPw('')
      setTeacherNewPw('')
      setTeacherConfirmPw('')
      window.setTimeout(() => setSecurityToast(null), 4000)
    } catch (err: any) {
      setSecurityToast({ type: 'error', message: err?.message || 'Update failed' })
    }
  }

  const handleSaveStudentPin = async (studentId: string) => {
    if (!newStudentPinValue || newStudentPinValue.length < 2) {
      setSecurityToast({ type: 'error', message: 'PIN must be at least 2 characters.' })
      return
    }
    try {
      const res = await apiUpdateStudentPassword(studentId, newStudentPinValue)
      setSecurityToast({ type: 'success', message: res.message })
      setEditingStudentPinId(null)
      setNewStudentPinValue('')
      await loadDashboard()
      window.setTimeout(() => setSecurityToast(null), 4000)
    } catch (err: any) {
      setSecurityToast({ type: 'error', message: err?.message || 'Failed to update PIN' })
    }
  }

  const handleSaveParentPassword = async (parentId: string) => {
    if (!newParentPwValue || newParentPwValue.length < 3) {
      setSecurityToast({ type: 'error', message: 'Password must be at least 3 characters.' })
      return
    }
    try {
      const res = await apiUpdateParentPasswordByTeacher(parentId, newParentPwValue)
      setSecurityToast({ type: 'success', message: res.message })
      setEditingParentPwId(null)
      setNewParentPwValue('')
      await loadDashboard()
      window.setTimeout(() => setSecurityToast(null), 4000)
    } catch (err: any) {
      setSecurityToast({ type: 'error', message: err?.message || 'Failed to update password' })
    }
  }

  const handleAssignGameToCurriculum = async (gameId: string, difficulty = 'easy') => {
    try {
      setAssigningGameId(gameId)
      const game = getGameById(gameId)
      if (applyToAllClass) {
        await apiCreateAssignment({ student_id: 'STU-1001', game_id: gameId, difficulty, sequence_order: 0 })
        await apiCreateAssignment({ student_id: 'STU-1002', game_id: gameId, difficulty, sequence_order: 0 })
        setCurriculumSuccessMsg(`Assigned "${game?.name || gameId}" to entire Sunflower Room.`)
      } else {
        await apiCreateAssignment({ student_id: curriculumStudentId, game_id: gameId, difficulty, sequence_order: 0 })
        const stu = students.find((s) => s.id === curriculumStudentId)
        setCurriculumSuccessMsg(`Assigned "${game?.name || gameId}" to ${stu?.full_name || curriculumStudentId}.`)
      }
      await loadCurriculumAssignments(curriculumStudentId)
      await loadDashboard()
      window.setTimeout(() => setCurriculumSuccessMsg(null), 4000)
    } finally {
      setAssigningGameId(null)
    }
  }

  const handleUnassignGameFromCurriculum = async (gameId: string, assignmentId?: string) => {
    const game = getGameById(gameId)
    if (applyToAllClass) {
      await apiUnassignGame('STU-1001', gameId)
      await apiUnassignGame('STU-1002', gameId)
      setCurriculumSuccessMsg(`Removed "${game?.name || gameId}" from whole class.`)
    } else {
      if (assignmentId) await apiDeleteAssignment(assignmentId)
      else await apiUnassignGame(curriculumStudentId, gameId)
      setCurriculumSuccessMsg(`Removed "${game?.name || gameId}".`)
    }
    await loadCurriculumAssignments(curriculumStudentId)
    await loadDashboard()
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3500)
  }

  const handleUpdateDifficulty = async (assignmentId: string, difficulty: string) => {
    await apiUpdateAssignmentDifficulty(assignmentId, difficulty)
    await loadCurriculumAssignments(curriculumStudentId)
    setCurriculumSuccessMsg(`Difficulty updated to ${difficulty.toUpperCase()}`)
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3000)
  }

  const handleMoveAssignment = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= curriculumAssignments.length) return
    const reordered = [...curriculumAssignments]
    const temp = reordered[index]
    reordered[index] = reordered[targetIndex]
    reordered[targetIndex] = temp
    setCurriculumAssignments(reordered)
    await apiReorderAssignments(curriculumStudentId, reordered.map((a) => a.id))
    await loadCurriculumAssignments(curriculumStudentId)
  }

  const handleLoadRecommendedSequence = async () => {
    const recommended = [
      { game_id: 'bubble-hunt', difficulty: 'easy' },
      { game_id: 'emotion-mirror', difficulty: 'easy' },
      { game_id: 'talk-and-build', difficulty: 'medium' },
      { game_id: 'look-point-share', difficulty: 'medium' },
      { game_id: 'school-day-simulator', difficulty: 'medium' },
    ]
    if (applyToAllClass) {
      await apiBulkAssignClass('cls-sunflower', recommended)
      setCurriculumSuccessMsg('Loaded 5-level adaptive path for entire class.')
    } else {
      await apiBulkAssignStudent(curriculumStudentId, recommended)
      setCurriculumSuccessMsg('Loaded 5-level adaptive path for student.')
    }
    await loadCurriculumAssignments(curriculumStudentId)
    await loadDashboard()
    window.setTimeout(() => setCurriculumSuccessMsg(null), 4000)
  }

  const handleClearPending = async () => {
    if (applyToAllClass) {
      await apiClearPendingAssignments('STU-1001')
      await apiClearPendingAssignments('STU-1002')
    } else {
      await apiClearPendingAssignments(curriculumStudentId)
    }
    setCurriculumSuccessMsg('Cleared pending unassigned items.')
    await loadCurriculumAssignments(curriculumStudentId)
    await loadDashboard()
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3500)
  }

  const handleSyncClassroom = async () => {
    const toSync = curriculumAssignments.map((a) => ({ game_id: a.game_id, difficulty: a.difficulty }))
    await apiBulkAssignClass('cls-sunflower', toSync)
    setCurriculumSuccessMsg('Synced quest order across Sunflower Room.')
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3500)
  }

  const handleSelectAllInLevel = async (lvl: number) => {
    const unassigned = GAME_CATALOGUE.filter((g) => g.level === lvl && !curriculumAssignments.some((a) => a.game_id === g.id))
    for (const g of unassigned) {
      if (applyToAllClass) {
        await apiCreateAssignment({ student_id: 'STU-1001', game_id: g.id, difficulty: 'easy', sequence_order: 0 })
        await apiCreateAssignment({ student_id: 'STU-1002', game_id: g.id, difficulty: 'easy', sequence_order: 0 })
      } else {
        await apiCreateAssignment({ student_id: curriculumStudentId, game_id: g.id, difficulty: 'easy', sequence_order: 0 })
      }
    }
    setCurriculumSuccessMsg(`Selected all Level ${lvl} quests.`)
    await loadCurriculumAssignments(curriculumStudentId)
    await loadDashboard()
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3000)
  }

  const handleUnselectAllInLevel = async (lvl: number) => {
    const levelGames = GAME_CATALOGUE.filter((g) => g.level === lvl)
    const assigned = curriculumAssignments.filter((a) => levelGames.some((g) => g.id === a.game_id))
    for (const a of assigned) {
      if (applyToAllClass) {
        await apiUnassignGame('STU-1001', a.game_id)
        await apiUnassignGame('STU-1002', a.game_id)
      } else {
        await apiDeleteAssignment(a.id)
      }
    }
    setCurriculumSuccessMsg(`Cleared Level ${lvl} selection.`)
    await loadCurriculumAssignments(curriculumStudentId)
    await loadDashboard()
    window.setTimeout(() => setCurriculumSuccessMsg(null), 3000)
  }

  const handleTriggerRecommendation = async (studentId: string) => {
    try {
      setRlLoadingStudentId(studentId)
      setRlBannerDismissed(false)
      const res = await apiTriggerRecommendation(studentId)
      if (res?.recommendation) setLatestRlRecommendation(res.recommendation)
      setRlActionToast('Adaptive recommendation generated from profile & caregiver notes.')
      window.setTimeout(() => setRlActionToast(null), 4500)
      await loadDashboard()
      await loadStudentDetail(studentId)
      await loadCurriculumAssignments(studentId)
    } finally {
      setRlLoadingStudentId(null)
    }
  }

  const handleApproveRecommendation = async (recId: string, modifiedGameId?: string) => {
    const payload: any = {
      teacher_notes: modifiedGameId
        ? `Educator approved alternative activity: ${modifiedGameId}`
        : 'Approved by educator for next quest step.',
    }
    if (modifiedGameId) payload.modified_game_id = modifiedGameId
    await apiApproveRecommendation(recId, payload)
    playSuccessChime()
    setLatestRlRecommendation(null)
    setRlActionToast('Approved, assigned to student path, and synced with parent.')
    window.setTimeout(() => setRlActionToast(null), 4500)
    await loadDashboard()
    await loadTeacherNotifications()
    if (selectedStudentId) {
      await loadStudentDetail(selectedStudentId)
      await loadCurriculumAssignments(selectedStudentId)
    }
  }

  const handleRejectRecommendation = async (recId: string) => {
    await apiRejectRecommendation(recId, 'Declined for current curriculum focus.')
    setLatestRlRecommendation(null)
    setRlBannerDismissed(true)
    setRlActionToast('Recommendation dismissed.')
    window.setTimeout(() => setRlActionToast(null), 3500)
    await loadDashboard()
    if (selectedStudentId) await loadStudentDetail(selectedStudentId)
  }

  const handleSubmitObservation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!obsForm.notes.trim()) return
    const targetStuId = obsForm.student_id || selectedStudentId
    await apiAddTeacherObservation(obsForm)
    addUploadedStudentRecord(targetStuId, {
      id: `obs-t-${Date.now()}`,
      studentId: targetStuId,
      source: 'Educator',
      date: new Date().toISOString().slice(0, 10),
      attention_rating: obsForm.attention_rating,
      emotional_regulation: obsForm.emotional_regulation,
      peer_interaction: obsForm.peer_interaction,
      motor_skills: obsForm.motor_skills,
      strategies_used: obsForm.strategies_used,
      notes: obsForm.notes.trim(),
    })
    playSuccessChime()
    setObsSavedMessage('Classroom observation saved & included in Band calculation.')
    setObsForm({
      student_id: targetStuId,
      attention_rating: 4,
      emotional_regulation: 4,
      peer_interaction: 3,
      motor_skills: 4,
      triggers_observed: '',
      strategies_used: '',
      notes: '',
    })
    await loadStudentDetail(targetStuId)
    await loadDashboard()
    window.setTimeout(() => setObsSavedMessage(null), 3500)
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessageText.trim()) return
    const linkedParent = parents.find((p) => p.student_id === selectedStudentId) || selectedStudentDetail?.parents?.[0]
    await apiSendMessage({
      sender_id: 'teacher-user',
      receiver_id: linkedParent?.id || 'parent-user',
      student_id: selectedStudentId,
      content: newMessageText.trim(),
    })
    setNewMessageText('')
    await loadMessages(selectedStudentId)
  }

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    await apiCreateStudent(newStudentForm)
    setShowAddStudentModal(false)
    setNewStudentForm({
      full_name: '',
      username: '',
      password: '1234',
      age: 7,
      class_id: 'cls-sunflower',
      learning_objectives: '',
      interests: '',
      preferred_activities: '',
      support_requirements: '',
      avatar: 'boy-1',
    })
    await loadDashboard()
  }

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newClassName.trim()) return
    await apiCreateClass({ name: newClassName, description: newClassDesc })
    setShowAddClassModal(false)
    setNewClassName('')
    setNewClassDesc('')
    await loadDashboard()
  }

  const handleCreateParent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newParentForm.username.trim() || !newParentForm.full_name.trim()) return
    await apiCreateParent(newParentForm)
    setShowAddParentModal(false)
    setNewParentForm({
      full_name: '',
      username: '',
      password: 'parent123',
      student_id: selectedStudentId || 'STU-1001',
      relationship: 'Mother / Primary Caregiver',
      email: '',
      phone: '',
    })
    await loadDashboard()
  }

  const handleOpenEditStudent = (stu: any) => {
    const stuCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)] || {}
    setEditStudentForm({
      id: stu.id,
      full_name: stuCustom.displayName || stu.full_name || '',
      username: stu.username || (stu.id === 'STU-1001' ? 'alex' : stu.id === 'STU-1002' ? 'maya' : ''),
      dob: stu.dob || '2019-04-12',
      age: stuCustom.age ?? stu.age ?? 7,
      class_id: stu.class_id || 'cls-sunflower',
      school_name:
        stuCustom.schoolName ||
        stu.school_name ||
        profiles[getAccountProfileKey('teacher', userId, undefined, username)]?.schoolName ||
        globalSchoolName ||
        'SkillSpark Inclusive Learning Academy',
      teacher_name:
        stuCustom.teacherName ||
        stu.teacher_name ||
        profiles[getAccountProfileKey('teacher', userId, undefined, username)]?.displayName ||
        name ||
        globalTeacherName ||
        'Ms. Sarah Wilson (Lead Special Educator)',
      avatar: stuCustom.avatar || stu.avatar || 'boy-1',
      status: stu.status || 'active',
      learning_objectives: stuCustom.learningGoals || stu.learning_objectives || '',
      interests: stu.interests || '',
      preferred_activities: stu.preferred_activities || '',
      support_requirements: stu.support_requirements || '',
    })
    setEditStudentError(null)
    setEditStudentSuccess(null)
    setShowEditStudentModal(true)
  }

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setEditStudentSaving(true)
    setEditStudentError(null)
    const cleanName = editStudentForm.full_name.trim()
    const cleanSchool = editStudentForm.school_name.trim()
    const cleanTeacher = editStudentForm.teacher_name.trim()
    try {
      updateAccountProfile(getAccountProfileKey('kid', undefined, editStudentForm.id), {
        displayName: cleanName,
        age: Number(editStudentForm.age),
        schoolName: cleanSchool || undefined,
        teacherName: cleanTeacher || undefined,
        learningGoals: editStudentForm.learning_objectives,
      })
      await apiUpdateStudent(editStudentForm.id, {
        ...editStudentForm,
        full_name: cleanName,
        username: editStudentForm.username.trim().toLowerCase(),
        age: Number(editStudentForm.age),
        school_name: cleanSchool,
        teacher_name: cleanTeacher,
      })
      setEditStudentSuccess('Student record saved.')
      await loadDashboard()
      await loadStudentDetail(editStudentForm.id)
      window.setTimeout(() => {
        setShowEditStudentModal(false)
        setEditStudentSuccess(null)
      }, 900)
    } catch (err: any) {
      setEditStudentError(err?.message || 'Saved locally (server offline).')
    } finally {
      setEditStudentSaving(false)
    }
  }

  const handleOpenEditParent = (p: any) => {
    setEditParentForm({
      id: p.id,
      display_name: p.full_name || p.display_name || '',
      username: p.username || '',
      email: p.email || '',
      phone: p.phone || '',
      relationship: p.relationship || 'Parent / Guardian',
      student_id: p.student_id || selectedStudentId || 'STU-1001',
    })
    setEditParentError(null)
    setEditParentSuccess(null)
    setShowEditParentModal(true)
  }

  const handleSaveParentEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setEditParentSaving(true)
    setEditParentError(null)
    try {
      await apiUpdateParentByTeacher(editParentForm.id, {
        display_name: editParentForm.display_name.trim(),
        username: editParentForm.username.trim().toLowerCase(),
        email: editParentForm.email.trim(),
        phone: editParentForm.phone.trim(),
        relationship: editParentForm.relationship.trim(),
        student_id: editParentForm.student_id,
      })
      setEditParentSuccess('Parent record updated.')
      await loadDashboard()
      if (selectedStudentId) await loadStudentDetail(selectedStudentId)
      window.setTimeout(() => {
        setShowEditParentModal(false)
        setEditParentSuccess(null)
      }, 900)
    } catch (err: any) {
      setEditParentError(err?.message || 'Failed to save parent')
    } finally {
      setEditParentSaving(false)
    }
  }

  const loadReport = async (studentId: string) => {
    try {
      const rep = await apiGetStudentReport(studentId)
      setReportData(rep)
      setActiveTab('report')
    } catch {
      // ignore
    }
  }

  const stats = dashboardData?.stats || {
    total_students: 2,
    total_parents: 2,
    total_classes: 1,
    completed_assignments: 5,
    pending_recommendations_count: 1,
    unread_messages_count: 1,
  }

  const teacherAccKey = getAccountProfileKey('teacher', userId, undefined, username)
  const teacherCustom = profiles[teacherAccKey] || {}
  const teacherDisplayName =
    teacherCustom.displayName || teacherProfile?.display_name || name || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)'
  const teacherSchoolName =
    teacherCustom.schoolName || teacherProfile?.school_name || globalSchoolName || 'SkillSpark Inclusive Learning Academy'
  const teacherAvatar = teacherCustom.avatar || teacherProfile?.avatar || 'preset:educator'
  const teacherRoomName = teacherCustom.className || teacherProfile?.class_name || 'Sunflower Room'

  const switchTeacherTab = (tab: TabType) => {
    playFilterSelectSound()
    if (tab === 'ranking') {
      setStudentSubView('cohort')
      setActiveTab('students')
    } else {
      setActiveTab(tab)
    }
    setMobileNavOpen(false)
    if (tab === 'curriculum') loadCurriculumAssignments(curriculumStudentId)
    if (tab === 'security') loadCredentials()
  }

  const dockNavItems = [
    { id: 'overview' as TabType, label: 'Overview', icon: <LayoutDashboard className="w-3.5 h-3.5" />, badge: recommendations.length },
    { id: 'students' as TabType, label: `Students (${students.length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'curriculum' as TabType, label: 'Quests', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
    { id: 'observations' as TabType, label: 'Notes', icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'parents' as TabType, label: 'Families', icon: <HeartHandshake className="w-3.5 h-3.5" /> },
    { id: 'messages' as TabType, label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5" />, dot: stats.unread_messages_count > 0 },
    { id: 'weights' as TabType, label: 'Weights', icon: <Scale className="w-3.5 h-3.5" /> },
  ]

  return (
    <div
      className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${
        calmMode ? 'calm-theme bg-[#F4F7F3] text-slate-800' : 'hero-mesh-bg text-slate-900'
      }`}
    >
      <AmbientAuroraBg />

      {/* Mobile Navigation Drawer */}
      <SlideDrawer
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        side="left"
        title="Educator Console"
        subtitle="Classroom workspace"
        icon={<GraduationCap className="w-5 h-5 text-emerald-600" />}
        widthClass="max-w-xs"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            {[
              ...dockNavItems,
              { id: 'security' as TabType, label: 'Passwords & PINs', icon: <KeyRound className="w-3.5 h-3.5" /> },
              ...(reportData ? [{ id: 'report' as TabType, label: 'Report', icon: <FileText className="w-3.5 h-3.5" /> }] : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTeacherTab(item.id)}
                className={`w-full p-3 rounded-2xl border-2 text-left text-xs font-bold flex items-center gap-2.5 cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#58CC02] bg-emerald-50 text-emerald-900'
                    : 'border-slate-100 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <GlassButton3D
              variant="blue"
              onClick={() => {
                setMobileNavOpen(false)
                setShowAddStudentModal(true)
              }}
              className="w-full py-2.5 text-xs"
            >
              + Add Student
            </GlassButton3D>
            <GlassButton3D
              variant="frosted"
              onClick={() => {
                setMobileNavOpen(false)
                setShowAddClassModal(true)
              }}
              className="w-full py-2.5 text-xs"
            >
              + New Class
            </GlassButton3D>
          </div>
        </div>
      </SlideDrawer>

      {/* Sticky Floating Frosted Glass Navbar */}
      <div className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pointer-events-none">
        <nav className="max-w-7xl mx-auto rounded-2xl glass-surface px-4 h-16 flex items-center justify-between gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setMobileNavOpen(true)
              }}
              aria-label="Open menu"
              className="lg:hidden w-9 h-9 rounded-xl glass-pill text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowTeacherProfileModal(true)
              }}
              title="Edit Educator Profile & Display Picture"
              className="flex items-center gap-2.5 text-left cursor-pointer group bg-transparent border-0 p-0"
            >
              <UserAvatar avatar={teacherAvatar} name={teacherDisplayName} size="sm" />
              <div>
                <span className="font-[var(--font-display)] font-bold text-lg text-slate-900 group-hover:text-[#1CB0F6] transition-colors">
                  Educator Console
                </span>
                <span className="hidden xl:block text-[10px] font-bold text-slate-400 truncate max-w-[210px]">
                  {teacherDisplayName} • {teacherSchoolName}
                </span>
              </div>
            </button>
          </div>

          <div className="hidden lg:block">
            <FloatingPageDock<TabType>
              layoutId="teacher-main-dock"
              activeId={activeTab === 'ranking' ? 'students' : activeTab}
              onChange={switchTeacherTab}
              items={dockNavItems}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowTeacherProfileModal(true)
              }}
              title="Edit Profile & DP"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl glass-pill hover:bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#1CB0F6]" />
              <span className="hidden xl:inline">DP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setTeacherNotifDrawerOpen(true)
              }}
              aria-label="Notifications"
              className="relative px-2.5 py-2 rounded-xl glass-pill hover:bg-white text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadTeacherNotifs > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white leading-none tabular-nums">
                  {unreadTeacherNotifs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTeacherTab('security')}
              title="PINs & Security"
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'security' ? 'glass-btn-purple' : 'glass-pill text-slate-700 hover:bg-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">PINs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                loadDashboard()
              }}
              aria-label="Refresh"
              className="p-2 rounded-xl glass-pill hover:bg-white text-slate-600 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                handleLogout()
              }}
              aria-label="Sign out"
              className="p-2 rounded-xl glass-pill hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </nav>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 relative z-10 space-y-5">
        {!loading && students.length > 0 && (() => {
          const focusId = selectedStudentId || students[0]?.id
          const activeFocusStu = students.find((s) => s.id === focusId) || students[0]
          const focusCustom = profiles[getAccountProfileKey('kid', undefined, activeFocusStu.id)]
          const focusAvatar = focusCustom?.avatar || activeFocusStu.avatar
          const focusName = focusCustom?.displayName || activeFocusStu.full_name
          return (
            <div className="glass-surface px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 border border-white/80 shadow-sm">
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                  Active Learner:
                </span>
                {students.map((stu) => {
                  const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)]
                  const sName = sCustom?.displayName || stu.full_name
                  const sAvatar = sCustom?.avatar || stu.avatar
                  const isAct = stu.id === activeFocusStu.id
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        playFilterSelectSound()
                        setSelectedStudentId(stu.id)
                        setCurriculumStudentId(stu.id)
                        loadStudentDetail(stu.id)
                        loadCurriculumAssignments(stu.id)
                        if (activeTab === 'report') loadReport(stu.id)
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 cursor-pointer transition-all ${
                        isAct
                          ? 'border-[#1CB0F6] bg-sky-50 text-sky-950 shadow-sm'
                          : 'border-slate-200/70 bg-white/75 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <UserAvatar avatar={sAvatar} name={sName} size="xs" />
                      <span>{sName.split(' ')[0]}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="hidden xl:inline-flex items-center gap-1.5 text-slate-500 mr-1">
                  <UserAvatar avatar={focusAvatar} name={focusName} size="xs" />
                  <span>{focusName}:</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    loadStudentDetail(activeFocusStu.id)
                    setStudentSubView('profiles')
                    switchTeacherTab('students')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/70 cursor-pointer transition-colors"
                >
                  360°
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurriculumStudentId(activeFocusStu.id)
                    switchTeacherTab('curriculum')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200/70 cursor-pointer transition-colors"
                >
                  Quests
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setObsForm((p) => ({ ...p, student_id: activeFocusStu.id }))
                    switchTeacherTab('observations')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/70 cursor-pointer transition-colors"
                >
                  + Note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(activeFocusStu.id)
                    loadMessages(activeFocusStu.id)
                    switchTeacherTab('messages')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200/70 cursor-pointer transition-colors"
                >
                  Message
                </button>
                <button
                  type="button"
                  onClick={() => loadReport(activeFocusStu.id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/70 cursor-pointer transition-colors"
                >
                  Certify PDF
                </button>
              </div>
            </div>
          )
        })()}

        {loading ? (
          <div className="space-y-6">
            <SkeletonStatsGrid count={4} />
            <SkeletonCurriculum count={5} />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.2 }}
            >
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Spatial 3D Educator Command Center Hero */}
                  <div className="p-6 sm:p-7 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-center gap-4 sm:gap-5">
                      <UserAvatar avatar={teacherAvatar} name={teacherDisplayName} size="lg" />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white border border-white/35">
                            Lead Special Educator
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-white/20 text-white border border-white/35">
                            {students.length} Learners Active
                          </span>
                        </div>
                        <h1 className="font-[var(--font-display)] font-bold text-2xl sm:text-3xl tracking-tight text-white">
                          Welcome back, {teacherDisplayName.split('(')[0].trim()}
                        </h1>
                        <p className="text-xs sm:text-sm text-sky-50/95 font-medium">
                          {teacherSchoolName} • {teacherRoomName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-2">
                          <GlassButton3D variant="blue" onClick={() => switchTeacherTab('curriculum')} className="px-3.5 py-2 text-xs">
                            <Gamepad2 className="w-3.5 h-3.5" /> Assign Quests
                          </GlassButton3D>
                          <GlassButton3D variant="green" onClick={() => setShowAddStudentModal(true)} className="px-3.5 py-2 text-xs">
                            <Plus className="w-3.5 h-3.5" /> Add Student
                          </GlassButton3D>
                          <GlassButton3D variant="amber" onClick={() => switchTeacherTab('observations')} className="px-3.5 py-2 text-xs">
                            <ClipboardList className="w-3.5 h-3.5" /> Log Note
                          </GlassButton3D>
                          <GlassButton3D
                            variant="frosted"
                            onClick={() => loadReport(selectedStudentId || students[0]?.id || 'STU-1001')}
                            className="px-3.5 py-2 text-xs"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-500" /> Certify &amp; PDF
                          </GlassButton3D>
                        </div>
                      </div>
                    </div>

                    <div className="hidden lg:flex items-center justify-center shrink-0">
                      <Suspense fallback={<div className="w-24 h-24 rounded-full bg-white/10" />}>
                        <Teacher3DStage variant="compass" sizePx={108} ariaLabel="Educator Clinical 3D Compass" />
                      </Suspense>
                    </div>
                  </div>

                  {/* 4 Crisp KPI Glass Stat Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: 'Students',
                        val: students.length || stats.total_students,
                        sub: `${parents.length} linked parents`,
                        icon: <Users className="w-5 h-5 text-[#58CC02]" />,
                        chip: 'bg-emerald-500/12',
                        glow: 'rgba(88, 204, 2, 0.16)',
                      },
                      {
                        label: 'Completed Quests',
                        val: stats.completed_assignments,
                        sub: 'Across all 5 levels',
                        icon: <CheckCircle2 className="w-5 h-5 text-[#1CB0F6]" />,
                        chip: 'bg-sky-500/12',
                        glow: 'rgba(28, 176, 246, 0.16)',
                      },
                      {
                        label: 'AI Review Queue',
                        val: recommendations.length,
                        sub: recommendations.length > 0 ? 'Ready to approve' : 'All caught up',
                        icon: <Sparkles className="w-5 h-5 text-[#FF9600]" />,
                        chip: 'bg-amber-500/12',
                        glow: 'rgba(255, 150, 0, 0.16)',
                        onClick: () => document.getElementById('overview-ai-queue')?.scrollIntoView({ behavior: 'smooth' }),
                      },
                      {
                        label: 'Caregiver Sync',
                        val: messages.length + unreadTeacherNotifs,
                        sub: 'Messages & alerts',
                        icon: <MessageSquare className="w-5 h-5 text-[#8B5CF6]" />,
                        chip: 'bg-violet-500/12',
                        glow: 'rgba(139, 92, 246, 0.16)',
                        onClick: () => switchTeacherTab('messages'),
                      },
                    ].map((kpi) => (
                      <SpotlightGlassCard
                        key={kpi.label}
                        glowColor={kpi.glow}
                        onClick={kpi.onClick}
                        className={`p-5 ${kpi.onClick ? 'cursor-pointer' : ''}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {kpi.label}
                          </span>
                          <div className={`w-9 h-9 rounded-xl ${kpi.chip} flex items-center justify-center`}>
                            {kpi.icon}
                          </div>
                        </div>
                        <div className="font-[var(--font-display)] font-bold text-3xl text-slate-900 mt-2">
                          <AnimatedCounter value={kpi.val} />
                        </div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5">{kpi.sub}</div>
                      </SpotlightGlassCard>
                    ))}
                  </div>

                  {/* Classroom Snapshot */}
                  <div className="glass-surface-elevated p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <h2 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                          Classroom Snapshot
                        </h2>
                        <p className="text-xs text-slate-500">Jump straight to any learner&apos;s 360° profile, questline, or certified PDF report.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={studentQuickQuery}
                            onChange={(e) => setStudentQuickQuery(e.target.value)}
                            placeholder="Filter learners..."
                            aria-label="Filter learners by name or ID"
                            className="pl-8 pr-3 py-2 rounded-xl border border-slate-200/90 bg-white/90 text-xs font-semibold text-slate-800 focus:border-[#1CB0F6] focus:outline-none w-44 sm:w-52"
                          />
                        </div>
                        <GlassButton3D variant="frosted" onClick={() => switchTeacherTab('ranking')} className="px-4 py-2 text-xs">
                          <Trophy className="w-3.5 h-3.5 text-[#FF9600]" />
                          <span>Cohort Tiers</span>
                        </GlassButton3D>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {students
                        .filter((stu) => {
                          const q = studentQuickQuery.trim().toLowerCase()
                          if (!q) return true
                          return (
                            (stu.full_name || '').toLowerCase().includes(q) ||
                            (stu.id || '').toLowerCase().includes(q)
                          )
                        })
                        .map((stu) => {
                          const pct = Math.round((stu.confidence_score || 0.8) * 100)
                          const stuAccKey = getAccountProfileKey('kid', undefined, stu.id)
                          const customStu = profiles[stuAccKey]
                          const stuName = customStu?.displayName || stu.full_name
                          const stuAvatar = customStu?.avatar || stu.avatar
                          const certBand = bandCertificates[stu.id]?.teacherFinalBand ?? stu.band_certificate?.teacher_final_band

                          return (
                            <TiltCard3D
                              key={stu.id}
                              intensity={4}
                              glowColor="rgba(28, 176, 246, 0.14)"
                              className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 space-y-3"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <UserAvatar avatar={stuAvatar} name={stuName} size="md" />
                                  <div className="min-w-0">
                                    <div className="font-[var(--font-display)] font-bold text-sm text-slate-900 truncate">
                                      {stuName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1.5 flex-wrap">
                                      <span>Age {stu.age || 7}</span>
                                      <span>•</span>
                                      <span>{stu.sessions_count || 0} sessions</span>
                                      {certBand != null && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px]">
                                          <Award className="w-2.5 h-2.5" />
                                          {Number(certBand).toFixed(1)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <RadialProgressRing percent={pct} size={46} strokeWidth={4} colorHex="#58CC02">
                                  <span className="text-[10px] font-black text-emerald-800 tabular-nums">{pct}%</span>
                                </RadialProgressRing>
                              </div>

                              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                                <GlassButton3D
                                  variant="blue"
                                  onClick={() => {
                                    loadStudentDetail(stu.id)
                                    setStudentSubView('profiles')
                                    switchTeacherTab('students')
                                  }}
                                  className="flex-1 py-2 text-xs"
                                >
                                  360° Profile
                                </GlassButton3D>
                                <GlassButton3D
                                  variant="frosted"
                                  onClick={() => {
                                    setCurriculumStudentId(stu.id)
                                    switchTeacherTab('curriculum')
                                  }}
                                  className="px-2.5 py-2 text-xs"
                                >
                                  Quests
                                </GlassButton3D>
                                <GlassButton3D
                                  variant="amber"
                                  onClick={() => loadReport(stu.id)}
                                  title="Open Student Report & Certified PDF"
                                  className="px-2.5 py-2 text-xs"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </GlassButton3D>
                              </div>
                            </TiltCard3D>
                          )
                        })}
                    </div>
                  </div>

                  {/* AI Recommendation Review Queue */}
                  <div id="overview-ai-queue" className="glass-surface-elevated p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                          Adaptive Recommendations
                        </h2>
                        <p className="text-xs text-slate-500">Approve suggested quests to assign them and sync home coaching.</p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-800 tabular-nums">
                        {recommendations.length} Pending
                      </span>
                    </div>

                    {recommendations.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-slate-50/80 text-center text-xs font-medium text-slate-500">
                        All pending recommendations have been reviewed.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {recommendations
                          .filter((rec, idx, self) => idx === self.findIndex((r) => r.student_id === rec.student_id))
                          .map((rec) => {
                            const gameObj = getGameById(rec.recommended_game_id)
                            let breakdown: any = rec.bandit_breakdown || null
                            if (!breakdown && typeof rec.bandit_breakdown_json === 'string') {
                              try {
                                breakdown = JSON.parse(rec.bandit_breakdown_json)
                              } catch {
                                breakdown = null
                              }
                            }
                            return (
                              <div
                                key={rec.id}
                                className="p-5 rounded-2xl bg-white/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                              >
                                <div className="space-y-2 max-w-2xl">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/12 text-indigo-700">
                                      {rec.student_name}
                                    </span>
                                    <span className="font-[var(--font-display)] font-bold text-base text-slate-900 flex items-center gap-2">
                                      <QuestGlyph gameId={rec.recommended_game_id} size="sm" />
                                      <span>{gameObj?.name || rec.recommended_game_id}</span>
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
                                      {rec.difficulty}
                                    </span>
                                  </div>

                                  {breakdown && (
                                    <div className="flex items-center gap-2 flex-wrap text-[11px]">
                                      {[
                                        { label: 'Skill Gap', val: breakdown.skill_gap },
                                        { label: 'Readiness', val: breakdown.readiness },
                                        { label: 'Sensory Fit', val: breakdown.sensory_fit },
                                      ]
                                        .filter((item) => typeof item.val === 'number')
                                        .map((item) => (
                                          <span key={item.label} className="px-2.5 py-0.5 rounded-full glass-pill font-bold text-slate-700 tabular-nums">
                                            {item.label}: {Math.round(item.val * 100)}%
                                          </span>
                                        ))}
                                    </div>
                                  )}

                                  <p className="text-xs text-slate-600 leading-relaxed">{rec.rationale}</p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <GlassButton3D variant="green" onClick={() => handleApproveRecommendation(rec.id)} className="px-4 py-2 text-xs">
                                    Approve &amp; Sync
                                  </GlassButton3D>
                                  <GlassButton3D variant="frosted" onClick={() => handleRejectRecommendation(rec.id)} className="px-3 py-2 text-xs">
                                    Dismiss
                                  </GlassButton3D>
                                </div>
                              </div>
                            )
                          })}
                      </div>
                    )}
                  </div>

                  {/* Two-Column Observations Summary */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="glass-surface-elevated p-6 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                          Classroom Notes
                        </h3>
                        <button
                          type="button"
                          onClick={() => switchTeacherTab('observations')}
                          className="text-xs font-bold text-[#1CB0F6] cursor-pointer"
                        >
                          + Add Note
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {(dashboardData?.recent_teacher_observations || []).slice(0, 3).map((obs: any) => (
                          <div key={obs.id} className="p-3.5 rounded-2xl bg-white/80 border border-slate-200/70 space-y-1 text-xs">
                            <div className="flex justify-between font-bold text-slate-900">
                              <span>{obs.student_name}</span>
                              <span className="text-[11px] font-medium text-slate-400">{obs.date}</span>
                            </div>
                            <p className="text-slate-600 line-clamp-2">&ldquo;{obs.notes}&rdquo;</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="glass-surface-elevated p-6 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                          Parent Home Updates
                        </h3>
                        <button
                          type="button"
                          onClick={() => switchTeacherTab('messages')}
                          className="text-xs font-bold text-[#FF9600] cursor-pointer"
                        >
                          Open Chat →
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {(dashboardData?.recent_parent_observations || []).slice(0, 3).map((obs: any) => (
                          <div key={obs.id} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/70 space-y-1 text-xs">
                            <div className="flex justify-between font-bold text-slate-900">
                              <span>{obs.student_name}</span>
                              <span className="text-[11px] font-medium text-slate-400">{obs.date}</span>
                            </div>
                            <p className="text-slate-600 line-clamp-2">&ldquo;{obs.home_notes}&rdquo;</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: CURRICULUM & QUEST MANAGER */}
              {activeTab === 'curriculum' && (
                <div className="space-y-5">
                  <div className="glass-surface-elevated p-6 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="hidden sm:flex items-center justify-center shrink-0 -my-2">
                          <Suspense fallback={<div className="w-16 h-16" />}>
                            <Teacher3DStage variant="cube" sizePx={78} ariaLabel="3D 5-Level Curriculum Helix" />
                          </Suspense>
                        </div>
                        <div>
                          <h2 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                            Curriculum Manager
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Assign quests across 5 developmental levels, then arrange sequential progression.
                          </p>
                        </div>
                      </div>

                      <FloatingPageDock<string>
                        layoutId="teacher-curriculum-student"
                        activeId={curriculumStudentId}
                        onChange={(sid) => {
                          setCurriculumStudentId(sid)
                          loadCurriculumAssignments(sid)
                        }}
                        items={students.map((s) => ({
                          id: s.id,
                          label: s.full_name,
                        }))}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70">
                      <div className="flex flex-wrap items-center gap-3">
                        <FloatingPageDock<'catalog' | 'sequence'>
                          layoutId="teacher-curriculum-mode"
                          activeId={curriculumSubView}
                          onChange={setCurriculumSubView}
                          items={[
                            { id: 'catalog', label: `Catalog (${GAME_CATALOGUE.length})` },
                            { id: 'sequence', label: `Ordered (${curriculumAssignments.length})` },
                          ]}
                        />

                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer px-3 py-2 rounded-xl glass-pill">
                          <input
                            type="checkbox"
                            checked={applyToAllClass}
                            onChange={(e) => setApplyToAllClass(e.target.checked)}
                            className="w-4 h-4 accent-[#58CC02] cursor-pointer"
                          />
                          <span>Whole Class</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <GlassButton3D variant="amber" onClick={handleLoadRecommendedSequence} className="px-3.5 py-2 text-xs">
                          5-Level Path
                        </GlassButton3D>
                        <GlassButton3D variant="blue" onClick={handleSyncClassroom} className="px-3.5 py-2 text-xs">
                          Sync Class
                        </GlassButton3D>
                        <GlassButton3D variant="frosted" onClick={handleClearPending} className="px-3.5 py-2 text-xs text-rose-600">
                          Clear Pending
                        </GlassButton3D>
                      </div>
                    </div>

                    {curriculumSuccessMsg && (
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
                        <span>{curriculumSuccessMsg}</span>
                        <button type="button" onClick={() => setCurriculumSuccessMsg(null)} className="cursor-pointer font-bold p-1"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </div>

                  {curriculumSubView === 'sequence' ? (
                    <div className="glass-surface-elevated p-6 space-y-4">
                      {curriculumAssignments.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          No quests assigned yet. Switch to Catalog or load the 5-Level Path.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {curriculumAssignments.map((asg: any, index: number) => {
                            const game = getGameById(asg.game_id)
                            const lvl = game?.level || 1
                            return (
                              <div
                                key={asg.id || `${asg.game_id}-${index}`}
                                className="p-4 rounded-2xl bg-white/85 border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3">
                                  <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0284C7] to-[#30BBFA] text-white font-mono font-bold text-xs flex items-center justify-center shadow-xs">
                                    #{asg.sequence_order || index + 1}
                                  </span>
                                  <QuestGlyph gameId={asg.game_id} size="sm" />
                                  <div>
                                    <div className="font-[var(--font-display)] font-bold text-sm text-slate-900">
                                      {game?.name || asg.game_id}
                                    </div>
                                    <span className="text-[11px] font-semibold text-slate-400">Level {lvl}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 self-end md:self-auto">
                                  <select
                                    value={asg.difficulty || 'easy'}
                                    onChange={(e) => handleUpdateDifficulty(asg.id, e.target.value)}
                                    className="text-xs font-bold bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 cursor-pointer"
                                  >
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                  </select>

                                  <button
                                    type="button"
                                    onClick={() => handleMoveAssignment(index, 'up')}
                                    disabled={index === 0}
                                    className="p-2 rounded-xl glass-pill disabled:opacity-35 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveAssignment(index, 'down')}
                                    disabled={index === curriculumAssignments.length - 1}
                                    className="p-2 rounded-xl glass-pill disabled:opacity-35 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <GlassButton3D variant="blue" onClick={() => navigate(`/kid/games/${asg.game_id}`)} className="px-3 py-1.5 text-xs">
                                    <Play className="w-3 h-3 fill-current" /> Test
                                  </GlassButton3D>
                                  <button
                                    type="button"
                                    onClick={() => handleUnassignGameFromCurriculum(asg.game_id, asg.id)}
                                    className="p-2 rounded-xl glass-pill text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <FloatingPageDock<string>
                        layoutId="teacher-level-filter"
                        activeId={String(selectedLevelFilter)}
                        onChange={(id) => setSelectedLevelFilter(id === 'all' ? 'all' : Number(id))}
                        items={[
                          { id: 'all', label: 'All Levels' },
                          { id: '1', label: 'L1 Focus' },
                          { id: '2', label: 'L2 Emotion' },
                          { id: '3', label: 'L3 Speech' },
                          { id: '4', label: 'L4 Social' },
                          { id: '5', label: 'L5 Real Life' },
                        ]}
                      />

                      {[1, 2, 3, 4, 5]
                        .filter((lvl) => selectedLevelFilter === 'all' || selectedLevelFilter === lvl)
                        .map((lvl) => {
                          const levelGames = GAME_CATALOGUE.filter((g) => g.level === lvl)
                          const lvlInfo = LEVEL_INFO[lvl]
                          const assignedCountInLevel = levelGames.filter((g) =>
                            curriculumAssignments.some((a) => a.game_id === g.id)
                          ).length
                          return (
                            <div key={lvl} className="glass-surface-elevated p-5 sm:p-6 space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span
                                    className="px-3 py-1 rounded-full text-xs font-bold text-white shadow-sm"
                                    style={{ backgroundColor: lvlInfo?.color || '#1CB0F6' }}
                                  >
                                    Level {lvl}: {lvlInfo?.name}
                                  </span>
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-700">
                                    {assignedCountInLevel}/{levelGames.length} assigned
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectAllInLevel(lvl)}
                                    className="px-3 py-1 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 cursor-pointer transition-colors"
                                  >
                                    + Select All
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUnselectAllInLevel(lvl)}
                                    className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer transition-colors"
                                  >
                                    Clear
                                  </button>
                                </div>
                              </div>

                              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {levelGames.map((game) => {
                                  const assignedMatch = curriculumAssignments.find((a) => a.game_id === game.id)
                                  const isAssigned = !!assignedMatch
                                  const meta = GAME_ENHANCED_META[game.id]

                                  return (
                                    <TiltCard3D
                                      key={game.id}
                                      intensity={3.5}
                                      glowColor={isAssigned ? 'rgba(88, 204, 2, 0.16)' : 'rgba(28, 176, 246, 0.14)'}
                                      className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-3 transition-all ${
                                        isAssigned ? 'border-[#58CC02] bg-emerald-50/45 shadow-sm' : 'border-slate-200/80 bg-white/90'
                                      }`}
                                    >
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                              isAssigned
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-slate-100 text-slate-600'
                                            }`}
                                          >
                                            {isAssigned ? `Assigned #${assignedMatch.sequence_order || '•'}` : meta?.domain}
                                          </span>
                                          <div className="flex items-center gap-1 text-slate-400">
                                            {game.needs.camera && <Camera className="w-3.5 h-3.5 text-sky-500" />}
                                            {game.needs.microphone && <Mic className="w-3.5 h-3.5 text-violet-500" />}
                                            {game.needs.webgl && <Box className="w-3.5 h-3.5 text-teal-500" />}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-3">
                                          <QuestGlyph gameId={game.id} size="sm" />
                                          <h4 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                                            {game.name}
                                          </h4>
                                        </div>

                                        <p className="text-xs text-slate-600 line-clamp-2">{meta?.shortDesc || game.description}</p>

                                        {isAssigned && (
                                          <div className="flex items-center justify-between gap-1.5 pt-1">
                                            <span className="text-[10px] font-bold text-slate-500 uppercase">Difficulty:</span>
                                            <div className="inline-flex rounded-xl bg-white/90 border border-slate-200 p-0.5 gap-0.5">
                                              {(['easy', 'medium', 'hard'] as const).map((diff) => {
                                                const activeDiff = (assignedMatch.difficulty || 'easy') === diff
                                                return (
                                                  <button
                                                    key={diff}
                                                    type="button"
                                                    onClick={() => handleUpdateDifficulty(assignedMatch.id, diff)}
                                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold capitalize cursor-pointer transition-all ${
                                                      activeDiff
                                                        ? diff === 'hard'
                                                          ? 'bg-amber-500 text-white shadow-sm'
                                                          : diff === 'medium'
                                                          ? 'bg-[#1CB0F6] text-white shadow-sm'
                                                          : 'bg-[#58CC02] text-white shadow-sm'
                                                        : 'text-slate-500 hover:bg-slate-100'
                                                    }`}
                                                  >
                                                    {diff === 'medium' ? 'Med' : diff}
                                                  </button>
                                                )
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                        {isAssigned ? (
                                          <button
                                            type="button"
                                            onClick={() => handleUnassignGameFromCurriculum(game.id, assignedMatch.id)}
                                            className="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer transition-colors"
                                          >
                                            Remove
                                          </button>
                                        ) : (
                                          <GlassButton3D
                                            variant="blue"
                                            disabled={assigningGameId === game.id}
                                            onClick={() => handleAssignGameToCurriculum(game.id, 'easy')}
                                            className="flex-1 py-2 text-xs"
                                          >
                                            + Assign
                                          </GlassButton3D>
                                        )}
                                        <GlassButton3D
                                          variant="frosted"
                                          onClick={() => navigate(`/kid/games/${game.id}`)}
                                          className="px-3 py-2 text-xs"
                                        >
                                          <Play className="w-3 h-3 fill-current" /> Test
                                        </GlassButton3D>
                                      </div>
                                    </TiltCard3D>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: STUDENTS 360 & COHORT */}
              {(activeTab === 'students' || activeTab === 'ranking') && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                        Students &amp; 360° Profiles
                      </h2>
                      <p className="text-xs text-slate-500">Individual skill radars, accommodations &amp; classroom standings.</p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      <FloatingPageDock<'profiles' | 'cohort'>
                        layoutId="teacher-student-sub"
                        activeId={activeTab === 'ranking' ? 'cohort' : studentSubView}
                        onChange={(v) => {
                          setStudentSubView(v)
                          if (activeTab === 'ranking') setActiveTab('students')
                        }}
                        items={[
                          { id: 'profiles', label: '360° Profiles' },
                          { id: 'cohort', label: 'Cohort Ranking' },
                        ]}
                      />
                      <GlassButton3D variant="frosted" onClick={() => setShowAddClassModal(true)} className="px-3 py-2 text-xs">
                        + Class
                      </GlassButton3D>
                      <GlassButton3D variant="blue" onClick={() => setShowAddStudentModal(true)} className="px-3.5 py-2 text-xs">
                        <Plus className="w-3.5 h-3.5" /> Student
                      </GlassButton3D>
                    </div>
                  </div>

                  {activeTab === 'ranking' || studentSubView === 'cohort' ? (() => {
                    const cohortAll = dashboardData?.class_cohort_ranking || []
                    const cohortFiltered =
                      cohortTierFilter === 'all'
                        ? cohortAll
                        : cohortAll.filter((s: any) => s.cohort_tier === cohortTierFilter)
                    const topThree = cohortAll.slice(0, 3)

                    return (
                      <div className="space-y-6">
                        {/* 3D Championship Cohort Header */}
                        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <div className="shrink-0 -my-1">
                              <Suspense fallback={<div className="w-[82px] h-[82px]" />}>
                                <Teacher3DStage variant="prism" sizePx={82} ariaLabel="Cohort Readiness 3D Prism" />
                              </Suspense>
                            </div>
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/35">
                                <Trophy className="w-3 h-3" /> Classroom Tier Standing
                              </span>
                              <h3 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-white">
                                Cohort Progress Leaderboard
                              </h3>
                              <p className="text-xs text-sky-50/95">
                                Click any tier pill below to filter students, or inspect 360° telemetry and PDF reports in one tap.
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { id: 'all' as const, label: `All (${cohortAll.length})` },
                              { id: 'Thriving' as const, label: 'High Independence' },
                              { id: 'Steady Growth' as const, label: 'Steady Growth' },
                              { id: 'Special Care Focus' as const, label: 'Priority Care' },
                            ].map((pill) => (
                              <button
                                key={pill.id}
                                type="button"
                                onClick={() => {
                                  playFilterSelectSound()
                                  setCohortTierFilter(pill.id)
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                                  cohortTierFilter === pill.id
                                    ? 'bg-white text-[#0284C7] shadow-sm'
                                    : 'bg-white/15 text-white hover:bg-white/25'
                                }`}
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Top 3 3D Podium */}
                        {topThree.length > 0 && (
                          <div className="grid sm:grid-cols-3 gap-4">
                            {topThree.map((stu: any, idx: number) => {
                              const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.student_id)]
                              const sAvatar = sCustom?.avatar || stu.avatar
                              const sName = sCustom?.displayName || stu.full_name
                              const medalColors = [
                                { border: 'border-amber-300', ring: '#F59E0B', badge: 'bg-amber-100 text-amber-800', label: 'Rank #1 • Leader' },
                                { border: 'border-sky-200', ring: '#1CB0F6', badge: 'bg-sky-100 text-sky-800', label: 'Rank #2' },
                                { border: 'border-emerald-200', ring: '#58CC02', badge: 'bg-emerald-100 text-emerald-800', label: 'Rank #3' },
                              ][idx] || { border: 'border-slate-200', ring: '#6366F1', badge: 'bg-slate-100 text-slate-700', label: `#${stu.class_rank}` }

                              return (
                                <TiltCard3D
                                  key={stu.student_id}
                                  intensity={5}
                                  glowColor={idx === 0 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(28, 176, 246, 0.14)'}
                                  className={`glass-surface-elevated p-5 border-2 ${medalColors.border} space-y-3`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${medalColors.badge}`}>
                                      {medalColors.label}
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-400">{stu.sessions_played} sessions</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <UserAvatar avatar={sAvatar} name={sName} size="md" />
                                      <div className="min-w-0">
                                        <div className="font-[var(--font-display)] font-bold text-base text-slate-900 truncate">
                                          {sName}
                                        </div>
                                        <div className="text-[11px] font-semibold text-slate-500">{stu.badge}</div>
                                      </div>
                                    </div>
                                    <RadialProgressRing percent={Number(stu.composite_score) || 0} size={52} strokeWidth={5} colorHex={medalColors.ring}>
                                      <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">
                                        {stu.composite_score}%
                                      </span>
                                    </RadialProgressRing>
                                  </div>
                                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                    <GlassButton3D
                                      variant="blue"
                                      onClick={() => {
                                        setSelectedStudentId(stu.student_id)
                                        loadStudentDetail(stu.student_id)
                                        setStudentSubView('profiles')
                                        setActiveTab('students')
                                      }}
                                      className="flex-1 py-1.5 text-xs"
                                    >
                                      Inspect 360°
                                    </GlassButton3D>
                                    <GlassButton3D
                                      variant="frosted"
                                      onClick={() => loadReport(stu.student_id)}
                                      className="px-3 py-1.5 text-xs"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-amber-600" />
                                    </GlassButton3D>
                                  </div>
                                </TiltCard3D>
                              )
                            })}
                          </div>
                        )}

                        <div className="glass-surface-elevated p-5 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider">
                                <th className="pb-3 px-3">Rank</th>
                                <th className="pb-3 px-3">Student</th>
                                <th className="pb-3 px-3">Readiness</th>
                                <th className="pb-3 px-3">Sessions</th>
                                <th className="pb-3 px-3">Tier</th>
                                <th className="pb-3 px-3 text-right">Quick Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {cohortFiltered.map((stu: any) => {
                                const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.student_id)]
                                const sAvatar = sCustom?.avatar || stu.avatar
                                const sName = sCustom?.displayName || stu.full_name
                                const score = Math.max(0, Math.min(100, Number(stu.composite_score) || 0))
                                return (
                                  <tr key={stu.student_id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="py-3.5 px-3 font-mono font-bold text-slate-700">#{stu.class_rank}</td>
                                    <td className="py-3.5 px-3">
                                      <div className="flex items-center gap-2.5 font-bold text-slate-900">
                                        <UserAvatar avatar={sAvatar} name={sName} size="xs" />
                                        <span>{sName}</span>
                                      </div>
                                    </td>
                                    <td className="py-3.5 px-3">
                                      <div className="flex items-center gap-2 min-w-[120px]">
                                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                          <div
                                            className="h-full rounded-full bg-gradient-to-r from-[#1CB0F6] to-[#58CC02]"
                                            style={{ width: `${score}%` }}
                                          />
                                        </div>
                                        <span className="font-mono font-bold text-slate-800 tabular-nums">{score}%</span>
                                      </div>
                                    </td>
                                    <td className="py-3.5 px-3 text-slate-500 tabular-nums">{stu.sessions_played} sessions</td>
                                    <td className="py-3.5 px-3">
                                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">{stu.badge}</span>
                                    </td>
                                    <td className="py-3.5 px-3 text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        <GlassButton3D
                                          variant="blue"
                                          onClick={() => {
                                            setSelectedStudentId(stu.student_id)
                                            loadStudentDetail(stu.student_id)
                                            setStudentSubView('profiles')
                                            setActiveTab('students')
                                          }}
                                          className="px-3 py-1.5 text-xs"
                                        >
                                          Inspect
                                        </GlassButton3D>
                                        <GlassButton3D
                                          variant="frosted"
                                          onClick={() => loadReport(stu.student_id)}
                                          className="px-2.5 py-1.5 text-xs"
                                        >
                                          Report
                                        </GlassButton3D>
                                      </div>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )
                  })() : (
                    <div className="space-y-6">
                      {/* Student Selector Row */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        {students.map((stu) => {
                          const isSel = selectedStudentId === stu.id
                          const stuCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)]
                          const stuName = stuCustom?.displayName || stu.full_name
                          const stuAvatar = stuCustom?.avatar || stu.avatar
                          return (
                            <button
                              key={stu.id}
                              type="button"
                              onClick={() => {
                                playFilterSelectSound()
                                loadStudentDetail(stu.id)
                              }}
                              className={`px-3.5 py-2 rounded-2xl border-2 flex items-center gap-2.5 text-xs font-bold cursor-pointer transition-all ${
                                isSel
                                  ? 'border-[#1CB0F6] bg-white shadow-sm text-slate-900 scale-[1.02]'
                                  : 'glass-pill text-slate-600 hover:bg-white'
                              }`}
                            >
                              <UserAvatar avatar={stuAvatar} name={stuName} size="xs" />
                              <span>{stuName}</span>
                              <span className="font-mono text-[10px] text-slate-400">{stu.id}</span>
                            </button>
                          )
                        })}
                      </div>

                      {selectedStudentDetail && (() => {
                        const bp = selectedStudentDetail.behavioral_profile || {}
                        const stuRadarData = [
                          { label: 'Motor Skills', shortLabel: 'Motor', value: (bp.motor_skills || 0.72) * 100, barColor: 'bg-[#58CC02]' },
                          { label: 'Attention & Focus', shortLabel: 'Focus', value: (bp.attention_focus || 0.7) * 100, barColor: 'bg-[#1CB0F6]' },
                          { label: 'Emotion Recognition', shortLabel: 'Emotion', value: (bp.emotion_recognition || 0.72) * 100, barColor: 'bg-[#8B5CF6]' },
                          { label: 'Communication', shortLabel: 'Speech', value: (bp.communication_language || 0.68) * 100, barColor: 'bg-[#FF9600]' },
                          { label: 'Social Turn-Taking', shortLabel: 'Social', value: (bp.social_interaction || 0.66) * 100, barColor: 'bg-teal-500' },
                          { label: 'Daily Living', shortLabel: 'Living', value: (bp.daily_living || 0.8) * 100, barColor: 'bg-indigo-500' },
                        ]
                        const currentStudentRec =
                          (latestRlRecommendation && latestRlRecommendation.student_id === selectedStudentId && latestRlRecommendation.status === 'pending_approval'
                            ? latestRlRecommendation
                            : null) || recommendations.find((r) => r.student_id === selectedStudentId && r.status === 'pending_approval')

                        return (
                          <div className="space-y-6">
                            {rlActionToast && (
                              <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold flex items-center justify-between">
                                <span>{rlActionToast}</span>
                                <button type="button" onClick={() => setRlActionToast(null)} className="cursor-pointer font-bold p-1"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            )}

                            {/* Student 360 Header Card */}
                            <div className="p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                              <div className="flex items-center gap-4">
                                <UserAvatar
                                  avatar={
                                    profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.avatar ||
                                    selectedStudentDetail.avatar
                                  }
                                  name={selectedStudentDetail.full_name}
                                  size="lg"
                                />
                                <div>
                                  <div className="flex items-center gap-2.5 flex-wrap">
                                    <h3 className="font-[var(--font-display)] font-bold text-2xl text-white">
                                      {selectedStudentDetail.full_name}
                                    </h3>
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-white/20 text-white border border-white/30">
                                      {selectedStudentDetail.id}
                                    </span>
                                  </div>
                                  <p className="text-xs text-sky-50/95 mt-1">
                                    {profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.schoolName ||
                                      selectedStudentDetail.school_name ||
                                      teacherSchoolName}{' '}
                                    • {selectedStudentDetail.class_name || teacherRoomName} • Teacher:{' '}
                                    <span className="text-white font-semibold">
                                      {profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.teacherName ||
                                        selectedStudentDetail.teacher_name ||
                                        teacherDisplayName}
                                    </span>{' '}
                                    • Readiness{' '}
                                    <strong className="text-white bg-white/20 px-2 py-0.5 rounded-md tabular-nums">
                                      {Math.round((selectedStudentDetail.confidence_score || bp.confidence_score || 0.85) * 100)}%
                                    </strong>
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2.5">
                                <div className="hidden xl:flex items-center justify-center mr-1 -my-2">
                                  <Suspense fallback={<div className="w-16 h-16" />}>
                                    <Teacher3DStage variant="crest" sizePx={78} ariaLabel="Certified Student Credential Seal" />
                                  </Suspense>
                                </div>
                                <GlassButton3D variant="blue" onClick={() => handleOpenEditStudent(selectedStudentDetail)} className="px-3.5 py-2 text-xs">
                                  <Pencil className="w-3.5 h-3.5" /> Edit IEP
                                </GlassButton3D>
                                <GlassButton3D
                                  variant="amber"
                                  disabled={rlLoadingStudentId === selectedStudentDetail.id}
                                  onClick={() => handleTriggerRecommendation(selectedStudentDetail.id)}
                                  className="px-3.5 py-2 text-xs"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{rlLoadingStudentId === selectedStudentDetail.id ? 'Evaluating...' : 'Suggest Next Quest'}</span>
                                </GlassButton3D>
                                <GlassButton3D variant="green" onClick={() => setShowIepModal(true)} className="px-3.5 py-2 text-xs">
                                  IEP Summary
                                </GlassButton3D>
                                <GlassButton3D variant="frosted" onClick={() => loadReport(selectedStudentDetail.id)} className="px-3.5 py-2 text-xs">
                                  Report
                                </GlassButton3D>
                              </div>
                            </div>

                            {!rlBannerDismissed && currentStudentRec && (
                              <div className="glass-surface-elevated p-5 border-amber-300 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                                    Suggested Next Activity
                                  </span>
                                  <div className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                                    {getGameById(currentStudentRec.recommended_game_id)?.icon}{' '}
                                    {getGameById(currentStudentRec.recommended_game_id)?.name || currentStudentRec.recommended_game_id}
                                  </div>
                                  <p className="text-xs text-slate-600 mt-0.5">{currentStudentRec.rationale}</p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <GlassButton3D variant="green" onClick={() => handleApproveRecommendation(currentStudentRec.id)} className="px-4 py-2 text-xs">
                                    Approve &amp; Sync
                                  </GlassButton3D>
                                  <GlassButton3D variant="frosted" onClick={() => handleRejectRecommendation(currentStudentRec.id)} className="px-3 py-2 text-xs">
                                    Dismiss
                                  </GlassButton3D>
                                </div>
                              </div>
                            )}

                            <div className="grid md:grid-cols-12 gap-6">
                              {/* Left: 6-Domain Radar & IEP */}
                              <div className="md:col-span-7 glass-surface-elevated p-6 space-y-5">
                                <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                                  6-Domain Clinical Radar
                                </h3>

                                <SkillRadarChart data={stuRadarData} accentHex="#1CB0F6" height={240} />

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                  {stuRadarData.map((d) => (
                                    <div key={d.label} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                      <div className="flex justify-between text-[11px] font-bold mb-1">
                                        <span className="text-slate-600">{d.shortLabel}</span>
                                        <span className="text-slate-900 tabular-nums">{Math.round(d.value)}%</span>
                                      </div>
                                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                        <div className={`h-full rounded-full ${d.barColor}`} style={{ width: `${Math.round(d.value)}%` }} />
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/70 space-y-1.5 text-xs">
                                  <div className="font-bold text-slate-800">IEP Objectives &amp; Support</div>
                                  <p className="text-slate-600">{selectedStudentDetail.learning_objectives || 'Joint attention and expressive communication.'}</p>
                                  <p className="text-slate-500">
                                    <strong>Sensory:</strong> {selectedStudentDetail.support_requirements || 'Visual countdown timers & gentle audio'}
                                  </p>
                                </div>
                              </div>

                              {/* Right: Guardian & Recent Sessions */}
                              <div className="md:col-span-5 space-y-5">
                                {(() => {
                                  const linkedParent =
                                    (selectedStudentDetail.parents && selectedStudentDetail.parents[0]) ||
                                    parents.find((p) => p.student_id === selectedStudentDetail.id)
                                  return linkedParent ? (
                                    <div className="glass-surface-elevated p-5 space-y-3">
                                      <div className="flex items-center justify-between">
                                        <h4 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                                          Linked Caregiver
                                        </h4>
                                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-500/12 px-2.5 py-0.5 rounded-full">
                                          Connected
                                        </span>
                                      </div>
                                      <div className="text-xs space-y-1">
                                        <div className="font-bold text-slate-900 text-sm">
                                          {linkedParent.display_name || linkedParent.full_name}
                                        </div>
                                        <div className="text-slate-500">{linkedParent.phone || linkedParent.email}</div>
                                      </div>
                                      <div className="grid grid-cols-2 gap-2 pt-1">
                                        <GlassButton3D
                                          variant="frosted"
                                          onClick={() => handleOpenEditParent({ ...linkedParent, student_id: selectedStudentDetail.id })}
                                          className="py-2 text-xs"
                                        >
                                          Edit Parent
                                        </GlassButton3D>
                                        <GlassButton3D
                                          variant="blue"
                                          onClick={() => {
                                            setSelectedStudentId(selectedStudentDetail.id)
                                            loadMessages(selectedStudentDetail.id)
                                            setActiveTab('messages')
                                          }}
                                          className="py-2 text-xs"
                                        >
                                          Message
                                        </GlassButton3D>
                                      </div>
                                    </div>
                                  ) : null
                                })()}

                                <div className="glass-surface-elevated p-5 space-y-3">
                                  <h4 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                                    Recent Sessions
                                  </h4>
                                  <div className="space-y-2">
                                    {(selectedStudentDetail.session_history || []).slice(0, 5).map((sess: any) => {
                                      const g = getGameById(sess.game_id)
                                      return (
                                        <div key={sess.id} className="p-3 rounded-xl bg-slate-50/90 border border-slate-100 text-xs flex items-center justify-between">
                                          <span className="font-bold text-slate-800">{g?.name || sess.game_id}</span>
                                          <span className="text-slate-500 tabular-nums">{Math.round(sess.duration_seconds || 120)}s</span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* AI Student Brief, Detailed Activity & Watermarked Official PDF Download */}
                            <AIStudentBriefCard
                              student={selectedStudentDetail}
                              assignments={selectedStudentDetail.assignments || curriculumAssignments}
                              observations={[
                                ...(dashboardData?.recent_teacher_observations || []),
                                ...(dashboardData?.recent_parent_observations || []),
                              ].filter((o: any) => !o.student_id || o.student_id === selectedStudentDetail.id)}
                              portalSource="Teacher Educator Console"
                              downloadedBy={teacherDisplayName}
                              schoolName={
                                profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.schoolName ||
                                selectedStudentDetail.school_name ||
                                teacherSchoolName
                              }
                              educatorName={
                                profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.teacherName ||
                                selectedStudentDetail.teacher_name ||
                                teacherDisplayName
                              }
                              studentAvatar={
                                profiles[getAccountProfileKey('kid', undefined, selectedStudentDetail.id)]?.avatar ||
                                selectedStudentDetail.avatar
                              }
                              canEditBand={true}
                              onPrintView={() => loadReport(selectedStudentDetail.id)}
                            />
                          </div>
                        )
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: CLASSROOM OBSERVATIONS */}
              {activeTab === 'observations' && (
                <div className="space-y-5">
                  {/* 3D Observation Studio Hero + 1-Click Learner Chips */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="shrink-0 -my-1">
                        <Suspense fallback={<div className="w-[74px] h-[74px]" />}>
                          <Teacher3DStage variant="beacon" sizePx={74} ariaLabel="3D Observation Signal Core" />
                        </Suspense>
                      </div>
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/35">
                          <ClipboardList className="w-3 h-3" /> Adaptive Clinical Sensing
                        </span>
                        <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-white">
                          Classroom Observation Log
                        </h2>
                        <p className="text-xs text-sky-50/95">
                          Tap a learner chip, rate 4 core domains, or apply a 1-click behavioral template.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {students.map((stu) => {
                        const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)]
                        const sName = sCustom?.displayName || stu.full_name
                        const sAvatar = sCustom?.avatar || stu.avatar
                        const active = obsForm.student_id === stu.id
                        return (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => {
                              playFilterSelectSound()
                              setObsForm((p) => ({ ...p, student_id: stu.id }))
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                              active
                                ? 'bg-white text-slate-950 border-white shadow-sm'
                                : 'bg-white/10 text-sky-100 border-white/15 hover:bg-white/20'
                            }`}
                          >
                            <UserAvatar avatar={sAvatar} name={sName} size="xs" />
                            <span>{sName}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 glass-surface-elevated p-6 sm:p-7 space-y-5">
                      {obsSavedMessage && (
                        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                          {obsSavedMessage}
                        </div>
                      )}

                      <form onSubmit={handleSubmitObservation} className="space-y-4">
                        <div className="grid sm:grid-cols-2 gap-3">
                          <SegmentedRating
                            label="Attention & Focus"
                            value={obsForm.attention_rating}
                            onChange={(v) => setObsForm((p) => ({ ...p, attention_rating: v }))}
                          />
                          <SegmentedRating
                            label="Emotional Regulation"
                            value={obsForm.emotional_regulation}
                            onChange={(v) => setObsForm((p) => ({ ...p, emotional_regulation: v }))}
                            activeColor="bg-[#FF9600] text-white border-[#CC7700]"
                          />
                          <SegmentedRating
                            label="Peer Interaction"
                            value={obsForm.peer_interaction}
                            onChange={(v) => setObsForm((p) => ({ ...p, peer_interaction: v }))}
                            activeColor="bg-[#8B5CF6] text-white border-[#6D28D9]"
                          />
                          <SegmentedRating
                            label="Motor Coordination"
                            value={obsForm.motor_skills}
                            onChange={(v) => setObsForm((p) => ({ ...p, motor_skills: v }))}
                            activeColor="bg-[#58CC02] text-white border-[#46A302]"
                          />
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3 text-xs">
                          <input
                            type="text"
                            value={obsForm.triggers_observed}
                            onChange={(e) => setObsForm((p) => ({ ...p, triggers_observed: e.target.value }))}
                            placeholder="Triggers observed (optional)"
                            className="px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/85"
                          />
                          <input
                            type="text"
                            value={obsForm.strategies_used}
                            onChange={(e) => setObsForm((p) => ({ ...p, strategies_used: e.target.value }))}
                            placeholder="Helpful support strategies"
                            className="px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/85"
                          />
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              'Sustained calm eye contact and smooth turn-taking across guided rounds.',
                              'Responded positively to visual pacing prompts with minimal adult cues.',
                              'Initiated verbal sharing independently during collaborative tasks.',
                              'Completed sensory breather smoothly and returned engaged to next quest.',
                            ].map((tpl) => (
                              <button
                                key={tpl}
                                type="button"
                                onClick={() => {
                                  playTapSound()
                                  setObsForm((p) => ({
                                    ...p,
                                    notes: p.notes ? `${p.notes.trim()} ${tpl}` : tpl,
                                  }))
                                }}
                                className="px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200/80 text-[11px] font-bold text-sky-900 cursor-pointer transition-colors"
                              >
                                + {tpl.slice(0, 42)}...
                              </button>
                            ))}
                          </div>

                          <textarea
                            rows={4}
                            required
                            value={obsForm.notes}
                            onChange={(e) => setObsForm((p) => ({ ...p, notes: e.target.value }))}
                            placeholder="Describe session engagement, cues, or milestones..."
                            className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200/80 bg-white/85 text-xs font-medium"
                          />
                        </div>

                        <GlassButton3D type="submit" variant="green" className="w-full py-3.5 text-sm">
                          Save Observation &amp; Sync Pacing
                        </GlassButton3D>
                      </form>
                    </div>

                    <div className="lg:col-span-5 glass-surface-elevated p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">Recent Timeline</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-600">
                          {(dashboardData?.recent_teacher_observations || []).length} logs
                        </span>
                      </div>
                      <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                        {(dashboardData?.recent_teacher_observations || []).map((obs: any) => {
                          const matchedStu = students.find((s) => s.id === obs.student_id || s.full_name === obs.student_name)
                          const sCustom = matchedStu ? profiles[getAccountProfileKey('kid', undefined, matchedStu.id)] : undefined
                          const sAvatar = sCustom?.avatar || matchedStu?.avatar || 'boy-1'
                          return (
                            <div
                              key={obs.id}
                              className="p-4 rounded-2xl bg-white/90 border border-slate-200/75 border-l-4 border-l-[#1CB0F6] space-y-1.5 text-xs shadow-sm"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 font-bold text-slate-900">
                                  <UserAvatar avatar={sAvatar} name={obs.student_name || 'Student'} size="xs" />
                                  <span>{obs.student_name}</span>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400">{obs.date}</span>
                              </div>
                              <p className="text-slate-600 leading-relaxed">&ldquo;{obs.notes}&rdquo;</p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: FAMILIES */}
              {activeTab === 'parents' && (
                <div className="space-y-6">
                  {/* 3D Linked Families Hero Banner */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="shrink-0 -my-1">
                        <Suspense fallback={<div className="w-[74px] h-[74px]" />}>
                          <Teacher3DStage variant="prism" sizePx={74} ariaLabel="Linked Families 3D Emblem" />
                        </Suspense>
                      </div>
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/35">
                          <HeartHandshake className="w-3 h-3" /> {parents.length} Connected Families
                        </span>
                        <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-white">
                          Linked Caregivers &amp; Home Bridge
                        </h2>
                        <p className="text-xs text-sky-50/95">
                          Edit guardian portals, inspect linked student 360° records, or message home directly.
                        </p>
                      </div>
                    </div>

                    <GlassButton3D variant="blue" onClick={() => setShowAddParentModal(true)} className="px-4 py-2.5 text-xs self-start sm:self-center shrink-0">
                      <Plus className="w-3.5 h-3.5" /> Add Family Account
                    </GlassButton3D>
                  </div>

                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {parents.map((p: any) => {
                      const linkedStu = students.find((s) => s.id === p.student_id)
                      const sCustom = linkedStu ? profiles[getAccountProfileKey('kid', undefined, linkedStu.id)] : undefined
                      const sAvatar = sCustom?.avatar || linkedStu?.avatar || 'boy-1'
                      return (
                        <TiltCard3D
                          key={p.id}
                          intensity={4.5}
                          glowColor="rgba(99, 102, 241, 0.14)"
                          className="glass-surface-elevated p-5 space-y-4 border border-slate-200/80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar avatar={sAvatar} name={p.student_name || p.full_name} size="md" />
                              <div className="min-w-0">
                                <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900 truncate">
                                  {p.full_name}
                                </h3>
                                <span className="text-xs font-mono text-slate-400">@{p.username}</span>
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-800 shrink-0">
                              Active
                            </span>
                          </div>
                          <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/70 text-xs space-y-1.5">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Child:</span>
                              <span className="font-bold text-indigo-700">{p.student_name}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Contact:</span>
                              <span className="font-mono text-slate-700 truncate max-w-[160px]">{p.phone || p.email}</span>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <GlassButton3D variant="frosted" onClick={() => handleOpenEditParent(p)} className="py-2 text-xs">
                              Edit
                            </GlassButton3D>
                            <GlassButton3D
                              variant="blue"
                              onClick={() => {
                                if (p.student_id) {
                                  setSelectedStudentId(p.student_id)
                                  loadMessages(p.student_id)
                                }
                                switchTeacherTab('messages')
                              }}
                              className="py-2 text-xs"
                            >
                              Message
                            </GlassButton3D>
                            <GlassButton3D
                              variant="green"
                              onClick={() => {
                                if (p.student_id) {
                                  setSelectedStudentId(p.student_id)
                                  loadStudentDetail(p.student_id)
                                  setStudentSubView('profiles')
                                  switchTeacherTab('students')
                                }
                              }}
                              className="py-2 text-xs"
                            >
                              360°
                            </GlassButton3D>
                          </div>
                        </TiltCard3D>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* TAB 6: MESSAGES */}
              {activeTab === 'messages' && (() => {
                const activeStu = students.find((s) => s.id === selectedStudentId) || students[0]
                const activePar = parents.find((p) => p.student_id === selectedStudentId)
                const activeCustom = activeStu ? profiles[getAccountProfileKey('kid', undefined, activeStu.id)] : undefined
                const activeStuAvatar = activeCustom?.avatar || activeStu?.avatar || 'boy-1'
                const activeStuName = activeCustom?.displayName || activeStu?.full_name || 'Student'
                return (
                  <div className="grid md:grid-cols-12 gap-5 max-w-5xl mx-auto">
                    <div className="md:col-span-4 glass-surface-elevated p-4 space-y-2 h-fit">
                      <div className="px-2 pb-2 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <span>Caregiver Threads</span>
                        <span className="font-mono text-slate-500">{students.length}</span>
                      </div>
                      {students.map((stu) => {
                        const par = parents.find((p) => p.student_id === stu.id)
                        const isCur = selectedStudentId === stu.id
                        const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)]
                        const sAvatar = sCustom?.avatar || stu.avatar
                        const sName = sCustom?.displayName || stu.full_name
                        return (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => {
                              playFilterSelectSound()
                              setSelectedStudentId(stu.id)
                              loadMessages(stu.id)
                            }}
                            className={`w-full p-3 rounded-2xl border-2 text-left flex items-center gap-3 cursor-pointer transition-all ${
                              isCur ? 'border-[#1CB0F6] bg-sky-50/80 shadow-sm' : 'border-transparent hover:bg-white/80'
                            }`}
                          >
                            <UserAvatar avatar={sAvatar} name={sName} size="sm" />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-slate-900 truncate">{sName}</div>
                              <div className="text-[11px] text-slate-500 truncate">{par?.full_name || 'Guardian'}</div>
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    <div className="md:col-span-8 glass-surface-elevated overflow-hidden flex flex-col">
                      <div className="p-4 sm:p-5 border-b border-sky-200/70 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar avatar={activeStuAvatar} name={activeStuName} size="sm" />
                          <div className="min-w-0">
                            <h3 className="font-[var(--font-display)] font-bold text-base truncate">
                              {activeStuName} — Caregiver Chat
                            </h3>
                            <p className="text-xs text-sky-200 truncate">{activePar?.full_name || 'Linked Guardian'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-400/35">
                            Connected
                          </span>
                          <div className="-my-2">
                            <Suspense fallback={<div className="w-[54px] h-[54px]" />}>
                              <Teacher3DStage variant="beacon" sizePx={54} ariaLabel="Live Family Messaging Beacon" />
                            </Suspense>
                          </div>
                        </div>
                      </div>

                      <div className="p-5 space-y-3 max-h-96 min-h-[260px] overflow-y-auto bg-white/45">
                        {messages.map((m: any) => {
                          const isMe = m.sender_role === 'teacher'
                          return (
                            <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                              <div
                                className={`max-w-md px-4 py-3 rounded-2xl text-xs space-y-1 shadow-sm ${
                                  isMe
                                    ? 'bg-gradient-to-br from-[#1CB0F6] to-sky-600 text-white rounded-br-sm'
                                    : 'glass-surface text-slate-800 rounded-bl-sm'
                                }`}
                              >
                                <div className={`font-bold text-[10px] ${isMe ? 'text-sky-100' : 'text-slate-400'}`}>
                                  {m.sender_name}
                                </div>
                                <p className="leading-relaxed">{m.content}</p>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      <div className="px-4 pt-3 pb-1 flex flex-wrap gap-1.5 border-t border-slate-200/60 bg-white/60">
                        {[
                          'Great focus and calm waiting today!',
                          'Synced a new home routine to your portal.',
                          'Warm emotion recognition & verbal sharing today!',
                          'Updated readiness band & report card for review.',
                        ].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              playTapSound()
                              setNewMessageText(chip)
                            }}
                            className="px-2.5 py-1 rounded-full text-[11px] font-bold glass-pill hover:bg-white text-slate-600 cursor-pointer"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>

                      <form onSubmit={handleSendMessage} className="p-4 bg-white/75 flex gap-2.5">
                        <input
                          type="text"
                          value={newMessageText}
                          onChange={(e) => setNewMessageText(e.target.value)}
                          placeholder="Write an update for the family..."
                          className="flex-1 px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white text-xs font-medium focus:border-[#1CB0F6] focus:outline-none"
                        />
                        <GlassButton3D type="submit" variant="blue" className="px-4 py-2.5 text-xs">
                          <Send className="w-3.5 h-3.5" /> Send
                        </GlassButton3D>
                      </form>
                    </div>
                  </div>
                )
              })()}

              {/* TAB 7: SECURITY & PINS */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  {/* 3D Security & Credential Vault Hero */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#30BBFA] text-white shadow-xl shadow-sky-200/60 border border-sky-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="shrink-0 -my-1">
                        <Suspense fallback={<div className="w-[84px] h-[84px]" />}>
                          <Teacher3DStage variant="vault" sizePx={84} ariaLabel="Educator 3D Credential Vault" />
                        </Suspense>
                      </div>
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white border border-white/35">
                          <ShieldCheck className="w-3 h-3" /> Access &amp; PIN Governance
                        </span>
                        <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-white">
                          Passwords &amp; Student PIN Vault
                        </h2>
                        <p className="text-xs text-sky-50/95">
                          Copy learner or parent sign-in usernames in 1 click, reset student PINs, or update educator master access.
                        </p>
                      </div>
                    </div>

                    <FloatingPageDock<'all' | 'student' | 'parent' | 'teacher'>
                      layoutId="teacher-security-filter"
                      activeId={securityRoleFilter}
                      onChange={setSecurityRoleFilter}
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'student', label: 'Students' },
                        { id: 'parent', label: 'Parents' },
                        { id: 'teacher', label: 'Educator' },
                      ]}
                    />
                  </div>

                  {securityToast && (
                    <div
                      className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between ${
                        securityToast.type === 'success' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-rose-50 text-rose-900 border border-rose-200'
                      }`}
                    >
                      <span>{securityToast.message}</span>
                      <button type="button" onClick={() => setSecurityToast(null)} className="cursor-pointer p-1"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  )}

                  {(securityRoleFilter === 'all' || securityRoleFilter === 'teacher') && (
                    <div className="glass-surface-elevated p-6 space-y-4">
                      <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                        Educator Master Password ({teacherDisplayName})
                      </h3>
                      <form onSubmit={handleUpdateTeacherPassword} className="grid md:grid-cols-3 gap-3 text-xs">
                        <input
                          type="password"
                          value={teacherCurrentPw}
                          onChange={(e) => setTeacherCurrentPw(e.target.value)}
                          placeholder="Current password (optional)"
                          className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono"
                        />
                        <input
                          type="password"
                          value={teacherNewPw}
                          onChange={(e) => setTeacherNewPw(e.target.value)}
                          placeholder="New password"
                          className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono"
                          required
                        />
                        <div className="flex gap-2">
                          <input
                            type="password"
                            value={teacherConfirmPw}
                            onChange={(e) => setTeacherConfirmPw(e.target.value)}
                            placeholder="Confirm"
                            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-mono"
                            required
                          />
                          <GlassButton3D type="submit" variant="blue" className="px-4 py-2 text-xs">
                            Update
                          </GlassButton3D>
                        </div>
                      </form>
                    </div>
                  )}

                  {(securityRoleFilter === 'all' || securityRoleFilter === 'student') && (
                    <div className="glass-surface-elevated p-6 space-y-4">
                      <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                        Student Login PINs
                      </h3>
                      <div className="grid md:grid-cols-2 gap-3.5">
                        {students.map((stu) => {
                          const isEditing = editingStudentPinId === stu.id
                          const sCustom = profiles[getAccountProfileKey('kid', undefined, stu.id)]
                          const sAvatar = sCustom?.avatar || stu.avatar
                          const sName = sCustom?.displayName || stu.full_name
                          const loginHandle = stu.username || 'student'
                          const isCopied = copiedCredId === `stu-${stu.id}`
                          return (
                            <TiltCard3D
                              key={stu.id}
                              intensity={3}
                              glowColor="rgba(28, 176, 246, 0.12)"
                              className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-3 min-w-0">
                                  <UserAvatar avatar={sAvatar} name={sName} size="sm" />
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-slate-900 truncate">{sName}</div>
                                    <span className="text-xs font-mono text-slate-400">@{loginHandle}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playTapSound()
                                      navigator.clipboard?.writeText(loginHandle).catch(() => {})
                                      setCopiedCredId(`stu-${stu.id}`)
                                      setTimeout(() => setCopiedCredId((c) => (c === `stu-${stu.id}` ? null : c)), 1800)
                                    }}
                                    title="Copy student username"
                                    className="px-2.5 py-1.5 rounded-xl glass-pill text-[11px] font-bold text-slate-600 hover:bg-white inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span className="text-emerald-700">Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Copy ID</span>
                                      </>
                                    )}
                                  </button>
                                  {!isEditing && (
                                    <GlassButton3D
                                      variant="frosted"
                                      onClick={() => {
                                        setEditingStudentPinId(stu.id)
                                        setNewStudentPinValue('1234')
                                      }}
                                      className="px-3 py-1.5 text-xs"
                                    >
                                      Reset PIN
                                    </GlassButton3D>
                                  )}
                                </div>
                              </div>
                              {isEditing && (
                                <div className="flex items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={newStudentPinValue}
                                    onChange={(e) => setNewStudentPinValue(e.target.value)}
                                    className="flex-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs font-mono font-bold"
                                  />
                                  <GlassButton3D variant="green" onClick={() => handleSaveStudentPin(stu.id)} className="px-3 py-1.5 text-xs">
                                    Save
                                  </GlassButton3D>
                                  <button type="button" onClick={() => setEditingStudentPinId(null)} className="text-xs font-bold text-slate-400 cursor-pointer">
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </TiltCard3D>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {(securityRoleFilter === 'all' || securityRoleFilter === 'parent') && (
                    <div className="glass-surface-elevated p-6 space-y-4">
                      <h3 className="font-[var(--font-display)] font-bold text-base text-slate-900">
                        Parent Passwords
                      </h3>
                      <div className="grid md:grid-cols-2 gap-3.5">
                        {parents.map((par) => {
                          const isEditing = editingParentPwId === par.id
                          const isCopied = copiedCredId === `par-${par.id}`
                          return (
                            <TiltCard3D
                              key={par.id}
                              intensity={3}
                              glowColor="rgba(16, 185, 129, 0.12)"
                              className="p-4 rounded-2xl bg-white/90 border border-slate-200/80 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-slate-900 truncate">{par.display_name || par.full_name}</div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-mono text-slate-400">@{par.username}</span>
                                    {par.student_name && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                        {par.student_name}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playTapSound()
                                      navigator.clipboard?.writeText(par.username || '').catch(() => {})
                                      setCopiedCredId(`par-${par.id}`)
                                      setTimeout(() => setCopiedCredId((c) => (c === `par-${par.id}` ? null : c)), 1800)
                                    }}
                                    title="Copy parent username"
                                    className="px-2.5 py-1.5 rounded-xl glass-pill text-[11px] font-bold text-slate-600 hover:bg-white inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {isCopied ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span className="text-emerald-700">Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Copy ID</span>
                                      </>
                                    )}
                                  </button>
                                  {!isEditing && (
                                    <GlassButton3D
                                      variant="frosted"
                                      onClick={() => {
                                        setEditingParentPwId(par.id)
                                        setNewParentPwValue('parent123')
                                      }}
                                      className="px-3 py-1.5 text-xs"
                                    >
                                      Reset
                                    </GlassButton3D>
                                  )}
                                </div>
                              </div>
                              {isEditing && (
                                <div className="flex items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={newParentPwValue}
                                    onChange={(e) => setNewParentPwValue(e.target.value)}
                                    className="flex-1 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-xs font-mono font-bold"
                                  />
                                  <GlassButton3D variant="green" onClick={() => handleSaveParentPassword(par.id)} className="px-3 py-1.5 text-xs">
                                    Save
                                  </GlassButton3D>
                                  <button type="button" onClick={() => setEditingParentPwId(null)} className="text-xs font-bold text-slate-400 cursor-pointer">
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </TiltCard3D>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7.5: TEACHER-ONLY BAND WEIGHTS CALIBRATION PAGE */}
              {activeTab === 'weights' && (
                <TeacherBandWeightsEditor
                  students={students}
                  selectedStudentId={selectedStudentId}
                  selectedStudentDetail={selectedStudentDetail}
                  dashboardData={dashboardData}
                  teacherDisplayName={teacherDisplayName}
                  teacherSchoolName={teacherSchoolName}
                  onOpenStudentReport={(sid) => {
                    setSelectedStudentId(sid)
                    loadStudentDetail(sid)
                    loadReport(sid)
                  }}
                />
              )}

              {/* TAB 8: REPORT */}
              {activeTab === 'report' && reportData && (() => {
                const repStudentId = reportData.student?.student_id || selectedStudentId
                const repKidCustom = profiles[getAccountProfileKey('kid', undefined, repStudentId)] || {}
                const repSchoolName =
                  repKidCustom.schoolName ||
                  reportData.school_name ||
                  reportData.student?.school_name ||
                  selectedStudentDetail?.school_name ||
                  teacherSchoolName
                const repTeacherName =
                  repKidCustom.teacherName ||
                  reportData.teacher_name ||
                  reportData.student?.teacher_name ||
                  selectedStudentDetail?.teacher_name ||
                  teacherDisplayName
                return (
                <div className="max-w-4xl mx-auto space-y-6">
                  <AIStudentBriefCard
                    student={{
                      ...(selectedStudentDetail || students.find((s) => s.id === selectedStudentId) || {}),
                      ...reportData.student,
                      radar_profile: reportData.radar_profile,
                      session_history: reportData.session_history || selectedStudentDetail?.session_history,
                    }}
                    assignments={selectedStudentDetail?.assignments || curriculumAssignments}
                    observations={[
                      ...(dashboardData?.recent_teacher_observations || []),
                      ...(dashboardData?.recent_parent_observations || []),
                    ].filter((o: any) => !o.student_id || o.student_id === (reportData.student?.student_id || selectedStudentId))}
                    teacherObservations={
                      reportData.teacher_observations_summary ||
                      selectedStudentDetail?.teacher_observations ||
                      []
                    }
                    parentObservations={
                      reportData.parent_observations_summary ||
                      selectedStudentDetail?.parent_observations ||
                      []
                    }
                    parentFeedback={selectedStudentDetail?.parent_feedback || []}
                    portalSource="Teacher Educator Console"
                    downloadedBy={teacherDisplayName}
                    schoolName={repSchoolName}
                    educatorName={repTeacherName}
                    studentAvatar={repKidCustom.avatar || selectedStudentDetail?.avatar}
                    canEditBand={true}
                    onEditWeights={() => switchTeacherTab('weights')}
                    onPrintView={() => window.print()}
                  />

                <div className="glass-surface-elevated p-6 sm:p-8 space-y-7 relative overflow-hidden">
                  <div className="h-1 bg-gradient-to-r from-indigo-500 via-[#1CB0F6] to-emerald-500 -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-6" />
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="shrink-0 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#30BBFA] p-1.5 border border-sky-200 shadow-md shadow-sky-200/60 no-print">
                        <Suspense fallback={<div className="w-[64px] h-[64px] rounded-xl bg-sky-100/80" />}>
                          <Teacher3DStage variant="crest" sizePx={64} />
                        </Suspense>
                      </div>
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                          <Award className="w-3 h-3 text-amber-500" />
                          <span>{repSchoolName} • Progress Summary Sheet</span>
                        </span>
                        <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-slate-900 mt-1 truncate">
                          {reportData.title}
                        </h2>
                        <p className="text-xs text-slate-500">
                          Generated {reportData.generated_at} • Class Teacher:{' '}
                          <strong className="text-slate-700">{repTeacherName}</strong>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 no-print shrink-0">
                      <GlassButton3D
                        variant="frosted"
                        onClick={() => switchTeacherTab('students')}
                        className="px-3.5 py-2 text-xs"
                      >
                        ← Back
                      </GlassButton3D>
                      <GlassButton3D variant="blue" onClick={() => window.print()} className="px-4 py-2 text-xs">
                        <Printer className="w-3.5 h-3.5" /> Print / PDF
                      </GlassButton3D>
                    </div>
                  </div>

                  {/* Interactive 6-Axis Skill Radar + Tiered Domain Mastery Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                    <div className="lg:col-span-5 p-4 rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/80 shadow-sm">
                      <div className="flex items-center justify-between px-2 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          6-Axis Skill Balance
                        </span>
                        <span className="text-[10px] font-mono font-bold text-[#1CB0F6] bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200/70">
                          Live Profile
                        </span>
                      </div>
                      <SkillRadarChart
                        data={Object.entries(reportData.radar_profile || {}).map(([dom, sc]: any) => ({
                          label: dom,
                          value: Number(sc) || 0,
                        }))}
                        accentHex="#1CB0F6"
                        height={240}
                      />
                    </div>

                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Object.entries(reportData.radar_profile || {}).map(([dom, rawScore]: any) => {
                        const score = Math.max(0, Math.min(100, Number(rawScore) || 0))
                        const isStrong = score >= 75
                        const isDeveloping = score >= 50 && score < 75
                        const tierText = isStrong ? 'Strength' : isDeveloping ? 'Developing' : 'Priority Focus'
                        const accentHex = isStrong ? '#58CC02' : isDeveloping ? '#1CB0F6' : '#FF9600'
                        return (
                          <div
                            key={dom}
                            className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between gap-3 hover:border-sky-200 transition-colors"
                          >
                            <div className="min-w-0 space-y-1.5 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-800 truncate">{dom}</span>
                              </div>
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isStrong
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                    : isDeveloping
                                    ? 'bg-sky-50 text-sky-700 border border-sky-200/70'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                }`}
                              >
                                {tierText}
                              </span>
                              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{ width: `${score}%`, backgroundColor: accentHex }}
                                />
                              </div>
                            </div>

                            <div className="shrink-0">
                              <RadialProgressRing
                                percent={score}
                                size={52}
                                strokeWidth={5}
                                colorHex={accentHex}
                              >
                                <span className="text-[11px] font-mono font-bold text-slate-800 tabular-nums">
                                  {score}%
                                </span>
                              </RadialProgressRing>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-500 text-xs italic text-center">
                    {reportData.disclaimer}
                  </div>
                </div>
              </div>
                )
              })()}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* DRAWERS & MODALS */}
      <SlideDrawer open={showAddStudentModal} onClose={() => setShowAddStudentModal(false)} title="New Student" subtitle="Profile & IEP setup" icon={<Users className="w-5 h-5 text-sky-600" />}>
        <form onSubmit={handleCreateStudent} className="space-y-3 text-xs">
          <input
            type="text"
            required
            value={newStudentForm.full_name}
            onChange={(e) => setNewStudentForm((p) => ({ ...p, full_name: e.target.value }))}
            placeholder="Full Name *"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={newStudentForm.username}
              onChange={(e) => setNewStudentForm((p) => ({ ...p, username: e.target.value }))}
              placeholder="Username *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
            />
            <input
              type="text"
              required
              value={newStudentForm.password}
              onChange={(e) => setNewStudentForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="PIN *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono"
            />
          </div>
          <textarea
            rows={2}
            value={newStudentForm.learning_objectives}
            onChange={(e) => setNewStudentForm((p) => ({ ...p, learning_objectives: e.target.value }))}
            placeholder="Learning objectives"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <GlassButton3D type="submit" variant="blue" className="w-full py-2.5 text-xs">
            Create Student
          </GlassButton3D>
        </form>
      </SlideDrawer>

      <SlideDrawer open={showAddClassModal} onClose={() => setShowAddClassModal(false)} title="New Class" icon={<Building2 className="w-5 h-5 text-indigo-600" />}>
        <form onSubmit={handleCreateClass} className="space-y-3 text-xs">
          <input
            type="text"
            required
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            placeholder="Class name *"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <textarea
            rows={3}
            value={newClassDesc}
            onChange={(e) => setNewClassDesc(e.target.value)}
            placeholder="Class focus"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <GlassButton3D type="submit" variant="blue" className="w-full py-2.5 text-xs">
            Create Class
          </GlassButton3D>
        </form>
      </SlideDrawer>

      <SlideDrawer open={showAddParentModal} onClose={() => setShowAddParentModal(false)} title="Add Family Account" icon={<HeartHandshake className="w-5 h-5 text-amber-600" />}>
        <form onSubmit={handleCreateParent} className="space-y-3 text-xs">
          <input
            type="text"
            required
            value={newParentForm.full_name}
            onChange={(e) => setNewParentForm((p) => ({ ...p, full_name: e.target.value }))}
            placeholder="Guardian Name *"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={newParentForm.username}
              onChange={(e) => setNewParentForm((p) => ({ ...p, username: e.target.value }))}
              placeholder="Username *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
            />
            <input
              type="text"
              required
              value={newParentForm.password}
              onChange={(e) => setNewParentForm((p) => ({ ...p, password: e.target.value }))}
              placeholder="Password *"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
          <select
            value={newParentForm.student_id}
            onChange={(e) => setNewParentForm((p) => ({ ...p, student_id: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.full_name} ({s.id})</option>
            ))}
          </select>
          <GlassButton3D type="submit" variant="blue" className="w-full py-2.5 text-xs">
            Create Account
          </GlassButton3D>
        </form>
      </SlideDrawer>

      <SlideDrawer open={showEditStudentModal} onClose={() => setShowEditStudentModal(false)} title="Edit Student & IEP" subtitle={editStudentForm.id} icon={<Pencil className="w-5 h-5 text-sky-600" />} widthClass="max-w-xl">
        <form onSubmit={handleSaveStudentEdit} className="space-y-3.5 text-xs">
          {editStudentSuccess && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 font-bold">{editStudentSuccess}</div>}
          {editStudentError && <div className="p-2.5 rounded-xl bg-rose-50 text-rose-800 font-bold">{editStudentError}</div>}
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={editStudentForm.full_name}
              onChange={(e) => setEditStudentForm((p) => ({ ...p, full_name: e.target.value }))}
              placeholder="Full Name"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold"
            />
            <input
              type="text"
              required
              value={editStudentForm.username}
              onChange={(e) => setEditStudentForm((p) => ({ ...p, username: e.target.value }))}
              placeholder="Username"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-500 mb-1">Age</label>
              <input
                type="number"
                min={3}
                max={18}
                value={editStudentForm.age}
                onChange={(e) => setEditStudentForm((p) => ({ ...p, age: parseInt(e.target.value) || 7 }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Classroom</label>
              <select
                value={editStudentForm.class_id}
                onChange={(e) => setEditStudentForm((p) => ({ ...p, class_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-500 mb-1">School / Institution Name</label>
              <input
                type="text"
                value={editStudentForm.school_name}
                onChange={(e) => setEditStudentForm((p) => ({ ...p, school_name: e.target.value }))}
                placeholder="School / Academy name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 mb-1">Assigned Teacher Name</label>
              <input
                type="text"
                value={editStudentForm.teacher_name}
                onChange={(e) => setEditStudentForm((p) => ({ ...p, teacher_name: e.target.value }))}
                placeholder="Lead Educator / Teacher name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              />
            </div>
          </div>
          <textarea
            rows={2}
            value={editStudentForm.learning_objectives}
            onChange={(e) => setEditStudentForm((p) => ({ ...p, learning_objectives: e.target.value }))}
            placeholder="IEP Goals"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <textarea
            rows={2}
            value={editStudentForm.support_requirements}
            onChange={(e) => setEditStudentForm((p) => ({ ...p, support_requirements: e.target.value }))}
            placeholder="Sensory accommodations"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
          />
          <GlassButton3D type="submit" disabled={editStudentSaving} variant="blue" className="w-full py-2.5 text-xs">
            {editStudentSaving ? 'Saving...' : 'Save Changes'}
          </GlassButton3D>
        </form>
      </SlideDrawer>

      <SlideDrawer open={showEditParentModal} onClose={() => setShowEditParentModal(false)} title="Edit Parent" subtitle={editParentForm.id} icon={<Users className="w-5 h-5 text-amber-600" />}>
        <form onSubmit={handleSaveParentEdit} className="space-y-3 text-xs">
          {editParentSuccess && <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 font-bold">{editParentSuccess}</div>}
          {editParentError && <div className="p-2.5 rounded-xl bg-rose-50 text-rose-800 font-bold">{editParentError}</div>}
          <input
            type="text"
            required
            value={editParentForm.display_name}
            onChange={(e) => setEditParentForm((p) => ({ ...p, display_name: e.target.value }))}
            placeholder="Guardian Name"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="email"
              value={editParentForm.email}
              onChange={(e) => setEditParentForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="Email"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
            />
            <input
              type="tel"
              value={editParentForm.phone}
              onChange={(e) => setEditParentForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="Phone"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
          <GlassButton3D type="submit" disabled={editParentSaving} variant="blue" className="w-full py-2.5 text-xs">
            {editParentSaving ? 'Saving...' : 'Save Parent'}
          </GlassButton3D>
        </form>
      </SlideDrawer>

      {/* IEP Summary Modal */}
      <AnimatePresence>
        {showIepModal && selectedStudentDetail && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sky-900/25 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="glass-surface-elevated rounded-3xl max-w-3xl w-full p-7 sm:p-8 max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    IEP Summary Record
                  </span>
                  <h2 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                    {selectedStudentDetail.full_name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 no-print">
                  <GlassButton3D variant="blue" onClick={() => window.print()} className="px-3.5 py-2 text-xs">
                    <Printer className="w-3.5 h-3.5" /> PDF
                  </GlassButton3D>
                  <button
                    type="button"
                    onClick={() => setShowIepModal(false)}
                    className="w-9 h-9 rounded-full glass-pill text-slate-500 font-bold cursor-pointer flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                  <span className="font-bold text-amber-900 block">IEP Goals</span>
                  <p className="text-slate-700">{selectedStudentDetail.learning_objectives}</p>
                </div>
                <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-1">
                  <span className="font-bold text-sky-900 block">Sensory Accommodations</span>
                  <p className="text-slate-700">{selectedStudentDetail.support_requirements}</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Educator Notifications Drawer */}
      <SlideDrawer
        open={teacherNotifDrawerOpen}
        onClose={() => setTeacherNotifDrawerOpen(false)}
        title="Educator Alerts"
        subtitle={unreadTeacherNotifs > 0 ? `${unreadTeacherNotifs} unread` : 'All reviewed'}
        widthClass="max-w-md"
      >
        <div className="space-y-3">
          {unreadTeacherNotifs > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleMarkAllTeacherNotifsRead}
                className="text-xs font-bold text-[#1CB0F6] cursor-pointer"
              >
                Mark all read
              </button>
            </div>
          )}
          {teacherNotifications.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 text-center text-xs text-slate-500">
              Caregiver notes and attention notifications appear here.
            </div>
          ) : (
            teacherNotifications.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.is_read) handleMarkTeacherNotifRead(n.id)
                  if (n.link && n.link.startsWith('student:')) {
                    const sid = n.link.split(':')[1]
                    if (sid) {
                      loadStudentDetail(sid)
                      setActiveTab('students')
                      setTeacherNotifDrawerOpen(false)
                    }
                  }
                }}
                className={`p-3.5 rounded-2xl border cursor-pointer ${
                  n.is_read ? 'bg-white border-slate-200/80' : 'bg-amber-50/80 border-amber-300'
                }`}
              >
                <div className="flex justify-between font-bold text-xs text-slate-900">
                  <span>{n.title}</span>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.body}</p>
              </div>
            ))
          )}
        </div>
      </SlideDrawer>

      <ProfileSettingsModal
        open={showTeacherProfileModal}
        onClose={() => setShowTeacherProfileModal(false)}
        portalRole="teacher"
        accountKeyOverride={teacherAccKey}
        seed={{
          displayName: teacherDisplayName,
          avatar: teacherAvatar,
          email: teacherCustom.email || teacherProfile?.email || 'sarah.wilson@skillspark.edu',
          phone: teacherCustom.phone || teacherProfile?.phone || '+1 (555) 390-1122',
          className: teacherRoomName,
          schoolName: teacherSchoolName,
          teacherName: teacherDisplayName,
          bio: teacherCustom.bio || teacherProfile?.bio || 'Special Educator & ASD Learning Specialist',
        }}
        onSaved={(saved) => {
          setTeacherProfile((prev: any) => ({
            ...(prev || {}),
            display_name: saved.displayName,
            school_name: saved.schoolName,
            class_name: saved.className,
            bio: saved.bio,
            avatar: saved.avatar,
            email: saved.email,
            phone: saved.phone,
          }))
          if (selectedStudentDetail) {
            updateAccountProfile(getAccountProfileKey('kid', undefined, selectedStudentDetail.id), {
              schoolName: saved.schoolName,
              teacherName: saved.displayName,
            })
          }
        }}
      />
    </div>
  )
}
