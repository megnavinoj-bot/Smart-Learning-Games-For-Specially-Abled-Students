import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart3,
  Home,
  Star,
  MessageSquare,
  UserCheck,
  FileText,
  Bell,
  BookOpen,
  LogOut,
  RefreshCw,
  CheckCircle2,
  Play,
  Lock,
  Send,
  Menu,
  KeyRound,
  HeartHandshake,
  Printer,
  Pencil,
  Sparkles,
} from 'lucide-react'
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_TEACHER_NAME,
  getAccountProfileKey,
  useAuthStore,
} from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import {
  apiParentChildren,
  apiAddParentObservation,
  apiAddParentFeedback,
  apiGetMessages,
  apiSendMessage,
  apiGetStudentReport,
  apiGetParentProfile,
  apiUpdateParentProfile,
  apiParentUpdateChildPassword,
  apiParentUpdateOwnPassword,
  apiGetParentRecommendations,
  apiRefreshParentRecommendations,
  apiCompleteParentRecommendation,
  apiGetNotifications,
  apiMarkNotificationRead,
  apiMarkAllNotificationsRead,
  type ParentRecommendationItem,
  type NotificationItem,
} from '../api/client'
import { getGameById } from '../data/games'
import { SkeletonProfile360, SkeletonCurriculum } from '../components/SkeletonLoader'
import SlideDrawer from '../components/SlideDrawer'
import NutmegMascot from '../components/NutmegMascot'
import QuestGlyph from '../components/QuestGlyph'
import UserAvatar from '../components/UserAvatar'
import ProfileSettingsModal from '../components/ProfileSettingsModal'
import AIStudentBriefCard from '../components/AIStudentBriefCard'
import {
  AmbientAuroraBg,
  AnimatedCounter,
  FloatingPageDock,
  GlassButton3D,
  GlassLink3D,
} from '../components/PremiumMotion'
import { SkillRadarChart, SegmentedRating } from '../components/SkillRadarChart'
import { playTapSound, playSuccessChime, playFilterSelectSound } from '../utils/soundFx'

const DEFAULT_CHILDREN = [
  {
    id: 'STU-1001',
    student_id: 'STU-1001',
    full_name: 'Alex Miller',
    age: 7,
    avatar: 'boy-1',
    class_name: 'Sunflower Room (Early Primary)',
    parent_name: 'Elena Miller',
    relationship: 'Mother',
    latest_teacher_note: 'Alex demonstrated wonderful joint attention and waiting during turn-taking today.',
    stars_earned: 15,
    assignments: [
      { id: 'asg-01', game_id: 'bubble-hunt', sequence_order: 1, difficulty: 'easy', status: 'completed', is_unlocked: 1 },
      { id: 'asg-02', game_id: 'pattern-trail', sequence_order: 2, difficulty: 'easy', status: 'completed', is_unlocked: 1 },
      { id: 'asg-03', game_id: 'talk-and-build', sequence_order: 3, difficulty: 'medium', status: 'in_progress', is_unlocked: 1 },
      { id: 'asg-04', game_id: 'my-turn-your-turn', sequence_order: 4, difficulty: 'medium', status: 'pending', is_unlocked: 0 },
      { id: 'asg-05', game_id: 'shopping-adventure', sequence_order: 5, difficulty: 'hard', status: 'pending', is_unlocked: 0 },
    ],
  },
]

type ParentTab = 'progress' | 'observation' | 'feedback' | 'messages' | 'profile' | 'report'

export default function ParentDashboard() {
  const {
    name,
    logout,
    userId,
    username,
    profiles,
    schoolName: globalSchoolName,
    teacherName: globalTeacherName,
    updateAccountProfile,
    updateInstitutionInfo,
    addUploadedStudentRecord,
  } = useAuthStore()
  const calmMode = useSensoryStore((s) => s.calmMode)
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<ParentTab>('progress')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [homeGuideOpen, setHomeGuideOpen] = useState(false)
  const [showParentProfileModal, setShowParentProfileModal] = useState(false)
  const [showChildEditModal, setShowChildEditModal] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [children, setChildren] = useState<any[]>(DEFAULT_CHILDREN)
  const [selectedChild, setSelectedChild] = useState<any>(DEFAULT_CHILDREN[0])
  const [messages, setMessages] = useState<any[]>([])
  const [newMessageText, setNewMessageText] = useState('')
  const [reportData, setReportData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [parentRecs, setParentRecs] = useState<ParentRecommendationItem[]>([])
  const [behavioralInsights, setBehavioralInsights] = useState<{
    strengths: string[]
    growth_areas: string[]
    confidence_score: number
  } | null>(null)
  const [attentionStatus, setAttentionStatus] = useState('engaged')
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false)
  const [refreshingRecs, setRefreshingRecs] = useState(false)
  const [completingRecId, setCompletingRecId] = useState<string | null>(null)

  const [parentProfile, setParentProfile] = useState<any>(null)
  const [profileForm, setProfileForm] = useState({
    display_name: '',
    email: '',
    phone: '',
    relationship: '',
    school_name: '',
    teacher_name: '',
  })
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null)

  const [parentNewPassword, setParentNewPassword] = useState('')
  const [parentConfirmPassword, setParentConfirmPassword] = useState('')
  const [parentPasswordSuccess, setParentPasswordSuccess] = useState<string | null>(null)
  const [parentPasswordError, setParentPasswordError] = useState<string | null>(null)

  const [childNewPin, setChildNewPin] = useState('')
  const [childConfirmPin, setChildConfirmPin] = useState('')
  const [childPinSuccess, setChildPinSuccess] = useState<string | null>(null)
  const [childPinError, setChildPinError] = useState<string | null>(null)

  const [obsForm, setObsForm] = useState({
    routine_transitions: 4,
    communication_attempts: 5,
    sensory_sensitivity: 2,
    regulation_strategies: '',
    home_notes: '',
  })
  const [obsSavedMessage, setObsSavedMessage] = useState<string | null>(null)

  const [feedbackForm, setFeedbackForm] = useState({
    game_id: 'talk-and-build',
    enjoyment_rating: 5,
    frustration_level: 1,
    assistance_needed: 2,
    comments: '',
  })
  const [feedbackSavedMessage, setFeedbackSavedMessage] = useState<string | null>(null)

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const loadParentCoach = async (studentId: string, pid?: string) => {
    try {
      const res = await apiGetParentRecommendations(studentId, pid)
      if (Array.isArray(res?.recommendations)) setParentRecs(res.recommendations)
      if (res?.behavioral_insights) setBehavioralInsights(res.behavioral_insights)
      if (res?.attention_status) setAttentionStatus(res.attention_status)
      if (Array.isArray(res?.notifications)) {
        setNotifications(res.notifications)
        setUnreadNotifCount(res.unread_count ?? res.notifications.filter((n) => !n.is_read).length)
      }
    } catch {
      try {
        const nRes = await apiGetNotifications({ role: 'parent' })
        setNotifications(nRes.notifications || [])
        setUnreadNotifCount(nRes.unread_count || 0)
      } catch {
        // Offline fallback
      }
    }
  }

  const handleRefreshParentRecs = async (studentId: string) => {
    try {
      setRefreshingRecs(true)
      playTapSound()
      const res = await apiRefreshParentRecommendations(studentId)
      if (Array.isArray(res?.recommendations)) setParentRecs(res.recommendations)
      if (res?.behavioral_insights) {
        setBehavioralInsights((prev) => ({
          strengths: res.behavioral_insights.strengths || prev?.strengths || [],
          growth_areas: res.behavioral_insights.growth_areas || prev?.growth_areas || [],
          confidence_score: res.behavioral_insights.confidence_score ?? prev?.confidence_score ?? 0.5,
        }))
        if (res.behavioral_insights.attention_status) setAttentionStatus(res.behavioral_insights.attention_status)
      }
      playSuccessChime()
      setToastMsg('Fresh home activities synced with classroom sessions.')
      window.setTimeout(() => setToastMsg(null), 4000)
    } catch {
      // ignore
    } finally {
      setRefreshingRecs(false)
    }
  }

  const handleCompleteParentRec = async (recId: string) => {
    try {
      setCompletingRecId(recId)
      const res = await apiCompleteParentRecommendation(recId)
      setParentRecs((prev) =>
        prev.map((r) => (r.id === recId ? { ...r, status: 'completed', completed_at: res.completed_at } : r))
      )
      playSuccessChime()
      setToastMsg('Activity logged and shared with the class educator.')
      window.setTimeout(() => setToastMsg(null), 4000)
    } catch {
      // ignore
    } finally {
      setCompletingRecId(null)
    }
  }

  const handleMarkParentNotifRead = async (notifId: string) => {
    try {
      await apiMarkNotificationRead(notifId)
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, is_read: 1 } : n)))
      setUnreadNotifCount((prev) => Math.max(0, prev - 1))
    } catch {
      // ignore
    }
  }

  const handleMarkAllParentNotifsRead = async () => {
    try {
      await apiMarkAllNotificationsRead({ role: 'parent', userId: parentProfile?.id })
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })))
      setUnreadNotifCount(0)
      playTapSound()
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

  const loadReport = async (studentId: string) => {
    try {
      const rep = await apiGetStudentReport(studentId)
      setReportData(rep)
      setActiveTab('report')
    } catch {
      // ignore
    }
  }

  const loadData = async () => {
    try {
      setLoading(true)
      const [kidsRes, profRes] = await Promise.allSettled([apiParentChildren(), apiGetParentProfile()])
      const kidsList = kidsRes.status === 'fulfilled' ? kidsRes.value : []
      const profData = profRes.status === 'fulfilled' ? profRes.value : null

      if (Array.isArray(kidsList) && kidsList.length > 0) {
        setChildren(kidsList)
        setSelectedChild(kidsList[0])
        if (Array.isArray(kidsList[0].parent_recommendations)) setParentRecs(kidsList[0].parent_recommendations)
        if (Array.isArray(kidsList[0].notifications)) {
          setNotifications(kidsList[0].notifications)
          setUnreadNotifCount(kidsList[0].notifications.filter((n: any) => !n.is_read).length)
        }
        loadMessages(kidsList[0].id)
        loadParentCoach(kidsList[0].id, profData?.parent?.id)
      } else {
        loadMessages('STU-1001')
        loadParentCoach('STU-1001', profData?.parent?.id)
      }

      if (profData?.parent) {
        setParentProfile(profData.parent)
        const linkedChild = profData.children?.[0] || kidsList?.[0]
        setProfileForm({
          display_name: profData.parent.display_name || '',
          email: profData.parent.email || 'elena.miller@example.com',
          phone: profData.parent.phone || '+1 (555) 234-5678',
          relationship: linkedChild?.relationship || 'Mother / Guardian',
          school_name:
            linkedChild?.school_name ||
            profData.parent.school_name ||
            globalSchoolName ||
            'SkillSpark Inclusive Learning Academy',
          teacher_name:
            linkedChild?.teacher_name ||
            globalTeacherName ||
            'Ms. Sarah Wilson (Lead Special Educator)',
        })
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleUpdateParentPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setParentPasswordError(null)
    setParentPasswordSuccess(null)
    if (!parentNewPassword || parentNewPassword.length < 3) {
      setParentPasswordError('Password must be at least 3 characters.')
      return
    }
    if (parentNewPassword !== parentConfirmPassword) {
      setParentPasswordError('Passwords do not match.')
      return
    }
    try {
      await apiParentUpdateOwnPassword(parentNewPassword)
      setParentPasswordSuccess('Portal password updated.')
      setParentNewPassword('')
      setParentConfirmPassword('')
      window.setTimeout(() => setParentPasswordSuccess(null), 4000)
    } catch (err: any) {
      setParentPasswordError(err?.message || 'Failed to update password')
    }
  }

  const handleUpdateChildPin = async (e: React.FormEvent) => {
    e.preventDefault()
    setChildPinError(null)
    setChildPinSuccess(null)
    if (!childNewPin || childNewPin.length < 2) {
      setChildPinError('PIN must be at least 2 characters.')
      return
    }
    if (childNewPin !== childConfirmPin) {
      setChildPinError('PIN confirmation does not match.')
      return
    }
    try {
      const studentId = selectedChild?.id || selectedChild?.student_id || 'STU-1001'
      await apiParentUpdateChildPassword(studentId, childNewPin)
      setChildPinSuccess(`Child PIN updated to "${childNewPin}".`)
      setChildNewPin('')
      setChildConfirmPin('')
      window.setTimeout(() => setChildPinSuccess(null), 5000)
    } catch (err: any) {
      setChildPinError(err?.message || 'Failed to update child PIN')
    }
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanSchool = profileForm.school_name.trim() || globalSchoolName || 'SkillSpark Inclusive Learning Academy'
    const cleanTeacher = profileForm.teacher_name.trim() || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)'
    const cleanName = profileForm.display_name.trim()
    const activeParentKey = getAccountProfileKey('parent', userId, undefined, username)
    const activeChildId = (selectedChild || children[0])?.student_id || (selectedChild || children[0])?.id || 'STU-1001'
    const activeChildKey = getAccountProfileKey('kid', undefined, activeChildId)

    updateAccountProfile(activeParentKey, {
      ...(cleanName ? { displayName: cleanName } : {}),
      email: profileForm.email.trim(),
      phone: profileForm.phone.trim(),
      relationship: profileForm.relationship.trim(),
      schoolName: cleanSchool,
      teacherName: cleanTeacher,
    })
    updateAccountProfile(activeChildKey, {
      schoolName: cleanSchool,
      teacherName: cleanTeacher,
    })
    updateInstitutionInfo({ schoolName: cleanSchool, teacherName: cleanTeacher })

    try {
      await apiUpdateParentProfile({
        ...profileForm,
        school_name: cleanSchool,
        teacher_name: cleanTeacher,
      })
      setParentProfile((prev: any) => ({ ...prev, ...profileForm, school_name: cleanSchool }))
      setSelectedChild((prev: any) =>
        prev ? { ...prev, school_name: cleanSchool, teacher_name: cleanTeacher } : prev
      )
    } catch {
      // Offline mode safely persists via authStore
    }

    playSuccessChime()
    setProfileSavedMsg('Contact, school & teacher details saved.')
    window.setTimeout(() => setProfileSavedMsg(null), 3500)
  }

  const handleSubmitObservation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!obsForm.home_notes.trim() || !selectedChild) return
    try {
      await apiAddParentObservation({ student_id: selectedChild.id, ...obsForm })
      addUploadedStudentRecord(selectedChild.id, {
        id: `obs-p-${Date.now()}`,
        studentId: selectedChild.id,
        source: 'Parent',
        date: new Date().toISOString().slice(0, 10),
        routine_transitions: obsForm.routine_transitions,
        communication_attempts: obsForm.communication_attempts,
        sensory_sensitivity: obsForm.sensory_sensitivity,
        regulation_strategies: obsForm.regulation_strategies,
        home_notes: obsForm.home_notes.trim(),
      })
      playSuccessChime()
      setObsSavedMessage('Home observation saved, shared with the teacher & included in Band calculation.')
      setObsForm({
        routine_transitions: 4,
        communication_attempts: 5,
        sensory_sensitivity: 2,
        regulation_strategies: '',
        home_notes: '',
      })
      window.setTimeout(() => setObsSavedMessage(null), 3500)
    } catch {
      // ignore
    }
  }

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedChild) return
    try {
      await apiAddParentFeedback({ student_id: selectedChild.id, ...feedbackForm })
      addUploadedStudentRecord(selectedChild.id, {
        id: `fb-p-${Date.now()}`,
        studentId: selectedChild.id,
        source: 'Parent Feedback',
        date: new Date().toISOString().slice(0, 10),
        enjoyment_rating: feedbackForm.enjoyment_rating,
        frustration_level: feedbackForm.frustration_level,
        assistance_needed: feedbackForm.assistance_needed,
        comments: feedbackForm.comments,
      })
      playSuccessChime()
      setFeedbackSavedMessage('Game feedback recorded & factored into weighted Band metrics.')
      setFeedbackForm({
        game_id: 'talk-and-build',
        enjoyment_rating: 5,
        frustration_level: 1,
        assistance_needed: 2,
        comments: '',
      })
      window.setTimeout(() => setFeedbackSavedMessage(null), 3500)
    } catch {
      // ignore
    }
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessageText.trim() || !selectedChild) return
    try {
      await apiSendMessage({
        sender_id: parentProfile?.id || userId || 'parent-user',
        receiver_id: 'teacher-user',
        student_id: selectedChild.id,
        content: newMessageText.trim(),
      })
      setNewMessageText('')
      await loadMessages(selectedChild.id)
    } catch {
      // ignore
    }
  }

  const child = selectedChild || children[0]

  const parentAccKey = getAccountProfileKey('parent', userId, undefined, username)
  const parentCustom = profiles[parentAccKey] || {}
  const parentDisplayName =
    parentCustom.displayName || parentProfile?.display_name || name || 'Elena Miller'
  const parentAvatar =
    parentCustom.avatar || parentProfile?.avatar || 'preset:guardian'

  const childAccKey = getAccountProfileKey(
    'kid',
    undefined,
    child?.student_id || child?.id || 'STU-1001'
  )
  const childCustom = profiles[childAccKey] || {}
  const childDisplayName = childCustom.displayName || child?.full_name || 'Alex Miller'
  const childAvatar = childCustom.avatar || child?.avatar || 'preset:boy'

  const teacherProfileOverride =
    profiles['teacher:teacher-user'] ||
    profiles['teacher:usr-teacher-01'] ||
    profiles['teacher:teacher'] ||
    {}
  const customGlobalSchool =
    globalSchoolName && globalSchoolName !== DEFAULT_SCHOOL_NAME ? globalSchoolName : ''
  const customGlobalTeacher =
    globalTeacherName && globalTeacherName !== DEFAULT_TEACHER_NAME ? globalTeacherName : ''
  const schoolNameDisplay =
    childCustom.schoolName ||
    parentCustom.schoolName ||
    teacherProfileOverride.schoolName ||
    customGlobalSchool ||
    child?.school_name ||
    DEFAULT_SCHOOL_NAME
  const teacherCustomName =
    childCustom.teacherName ||
    parentCustom.teacherName ||
    teacherProfileOverride.displayName ||
    customGlobalTeacher ||
    child?.teacher_name ||
    DEFAULT_TEACHER_NAME

  const switchParentTab = (tab: ParentTab) => {
    playFilterSelectSound()
    setActiveTab(tab)
    setMobileNavOpen(false)
  }

  const domainMetrics = child
    ? [
        { label: 'Motor Coordination', shortLabel: 'Motor', value: (child.motor_skills || 0.72) * 100, barColor: 'bg-[#58CC02]' },
        { label: 'Attention & Focus', shortLabel: 'Focus', value: (child.attention_focus || 0.68) * 100, barColor: 'bg-[#1CB0F6]' },
        { label: 'Emotion Recognition', shortLabel: 'Emotion', value: (child.emotion_recognition || 0.7) * 100, barColor: 'bg-[#8B5CF6]' },
        { label: 'Communication', shortLabel: 'Speech', value: (child.communication_language || 0.66) * 100, barColor: 'bg-[#FF9600]' },
        { label: 'Social Turn-Taking', shortLabel: 'Social', value: (child.social_interaction || 0.65) * 100, barColor: 'bg-teal-500' },
        { label: 'Daily Routines', shortLabel: 'Routines', value: (child.daily_living || 0.78) * 100, barColor: 'bg-indigo-500' },
      ]
    : []

  const navDockItems = [
    { id: 'progress' as ParentTab, label: 'Overview', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'observation' as ParentTab, label: 'Home Notes', icon: <Home className="w-3.5 h-3.5" /> },
    { id: 'feedback' as ParentTab, label: 'Feedback', icon: <Star className="w-3.5 h-3.5" /> },
    { id: 'messages' as ParentTab, label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'profile' as ParentTab, label: 'Profile', icon: <UserCheck className="w-3.5 h-3.5" /> },
    ...(reportData ? [{ id: 'report' as ParentTab, label: 'Report', icon: <FileText className="w-3.5 h-3.5" /> }] : []),
  ]

  return (
    <div
      className={`min-h-screen relative overflow-x-clip transition-colors duration-300 ${
        calmMode ? 'calm-theme bg-[#F4F7F3] text-slate-800' : 'hero-mesh-bg text-slate-900'
      }`}
    >
      <AmbientAuroraBg />

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="fixed top-20 right-6 z-[95] px-4 py-3 rounded-2xl bg-emerald-600 text-white shadow-xl text-xs font-bold flex items-center gap-2 max-w-sm"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      <SlideDrawer
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        side="left"
        title="Parent Portal"
        subtitle="Switch workspace view"
        icon={<HeartHandshake className="w-5 h-5 text-amber-600" />}
        widthClass="max-w-xs"
      >
        <div className="space-y-2">
          {navDockItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchParentTab(item.id)}
              className={`w-full p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 text-sm font-bold transition-all cursor-pointer ${
                activeTab === item.id
                  ? 'border-[#FF9600] bg-amber-50 text-amber-900'
                  : 'border-slate-100 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </SlideDrawer>

      {/* Home Co-Regulation Guide Drawer */}
      <SlideDrawer
        open={homeGuideOpen}
        onClose={() => setHomeGuideOpen(false)}
        side="right"
        title="Home Carryover Guide"
        subtitle="Short daily habits that reinforce school sessions"
        icon={<Sparkles className="w-5 h-5 text-amber-500" />}
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl glass-surface flex items-center gap-3.5">
            <NutmegMascot mood="cheering" size="sm" />
            <p className="text-xs font-medium text-slate-700 leading-relaxed">
              Brief 2-minute playful routines at dinner or bedtime build skills smoothly without pressure.
            </p>
          </div>
          {[
            { title: '1. Wait 3 Seconds', desc: 'Pause silently for 3 full seconds during turn-taking so your child can initiate.' },
            { title: '2. Name the Feeling', desc: 'Link facial cues in daily moments: "Your eyes got wide—that looked surprising."' },
            { title: '3. Praise Effort Specifically', desc: 'Highlight calm persistence: "I noticed how patiently you waited for the green light."' },
          ].map((tip) => (
            <div key={tip.title} className="p-4 rounded-2xl border border-slate-200/80 bg-white/80 space-y-1">
              <div className="font-[var(--font-display)] font-bold text-sm text-slate-900">{tip.title}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{tip.desc}</p>
            </div>
          ))}
        </div>
      </SlideDrawer>

      {/* Notifications Drawer */}
      <SlideDrawer
        open={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        title="Updates & Sync"
        subtitle={unreadNotifCount > 0 ? `${unreadNotifCount} unread` : 'All caught up'}
        widthClass="max-w-md"
      >
        <div className="space-y-3">
          {unreadNotifCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleMarkAllParentNotifsRead}
                className="text-xs font-bold text-[#1CB0F6] cursor-pointer"
              >
                Mark all read
              </button>
            </div>
          )}
          {notifications.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 text-center text-xs text-slate-500">
              Teacher approvals and home updates will appear here.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && handleMarkParentNotifRead(n.id)}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                  n.is_read ? 'bg-white border-slate-200/80' : 'bg-amber-50/70 border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-slate-900">{n.title}</span>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.body}</p>
              </div>
            ))
          )}
        </div>
      </SlideDrawer>

      {/* ── Sticky Frosted Glass Top Navbar ──────────────────────────────── */}
      <div className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pointer-events-none">
        <nav className="max-w-6xl mx-auto rounded-2xl glass-surface px-4 h-16 flex items-center justify-between gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setMobileNavOpen(true)
              }}
              aria-label="Open menu"
              className="md:hidden w-9 h-9 rounded-xl glass-pill text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowParentProfileModal(true)
              }}
              title="Edit Guardian Profile & Display Picture"
              className="flex items-center gap-2.5 text-left cursor-pointer group bg-transparent border-0 p-0"
            >
              <UserAvatar avatar={parentAvatar} name={parentDisplayName} size="sm" />
              <div>
                <span className="font-[var(--font-display)] font-bold text-lg text-slate-900 group-hover:text-[#1CB0F6] transition-colors">
                  Parent Portal
                </span>
                <span className="hidden xl:block text-[10px] font-bold text-slate-400">
                  {parentDisplayName} • Edit DP
                </span>
              </div>
            </button>
          </div>

          <div className="hidden md:block">
            <FloatingPageDock<ParentTab>
              layoutId="parent-main-dock"
              activeId={activeTab}
              onChange={switchParentTab}
              items={navDockItems}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setShowParentProfileModal(true)
              }}
              title="Profile & DP"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#1CB0F6]" />
              <span className="hidden lg:inline">DP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound()
                setHomeGuideOpen(true)
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-xs font-bold text-emerald-700 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Guide</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound()
                setNotifDrawerOpen(true)
              }}
              aria-label="Notifications"
              className="relative px-2.5 py-2 rounded-xl glass-pill hover:bg-white text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white leading-none tabular-nums">
                  {unreadNotifCount}
                </span>
              )}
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

      {/* ── Main Content ──────────────────────────────────────────────────── */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-7 relative z-10 space-y-6">
        {loading ? (
          <div className="space-y-6">
            <SkeletonProfile360 />
            <SkeletonCurriculum count={4} />
          </div>
        ) : (
          <>
            {/* Compact Child Context Bar */}
            {child && (
              <div className="glass-surface-elevated p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound()
                      setShowChildEditModal(true)
                    }}
                    title="Edit Child Display Picture & Name"
                    className="relative group cursor-pointer bg-transparent border-0 p-0 shrink-0"
                  >
                    <UserAvatar avatar={childAvatar} name={childDisplayName} size="md" />
                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-600 group-hover:text-[#1CB0F6]">
                      <Pencil className="w-2.5 h-2.5" />
                    </span>
                  </button>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                        {childDisplayName}
                      </h1>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/12 text-indigo-700">
                        {child.student_id || child.id}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          attentionStatus === 're_engage_needed'
                            ? 'bg-rose-100 text-rose-800'
                            : attentionStatus === 'mild_drift'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-500/15 text-emerald-800'
                        }`}
                      >
                        {attentionStatus === 're_engage_needed'
                          ? 'Gentle Reset Suggested'
                          : attentionStatus === 'mild_drift'
                          ? 'Light Focus Support'
                          : 'Steady Focus'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {schoolNameDisplay} • {childCustom.className || child.class_name || 'Sunflower Room'} • Teacher: <strong className="text-slate-700">{teacherCustomName}</strong>
                      {child.latest_teacher_note
                        ? ` • Note: "${child.latest_teacher_note.notes || child.latest_teacher_note}"`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {children.length > 1 && (
                    <select
                      value={child.id}
                      onChange={(e) => {
                        const c = children.find((item) => item.id === e.target.value)
                        if (c) {
                          setSelectedChild(c)
                          loadMessages(c.id)
                          loadParentCoach(c.id, parentProfile?.id)
                        }
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-bold glass-pill cursor-pointer focus:outline-none"
                    >
                      {children.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                        </option>
                      ))}
                    </select>
                  )}

                  <GlassButton3D variant="blue" onClick={() => loadReport(child.id)} className="px-4 py-2 text-xs">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Progress Report</span>
                  </GlassButton3D>
                </div>
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.2 }}
              >
                {/* TAB 1: OVERVIEW (Radar + Home Activities + Quest Path) */}
                {activeTab === 'progress' && child && (
                  <div className="space-y-6">
                    <div className="grid lg:grid-cols-12 gap-6">
                      {/* 6-Domain Radar Card */}
                      <div className="lg:col-span-5 glass-surface-elevated p-6 space-y-4">
                        <div>
                          <h2 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                            6-Domain Growth Radar
                          </h2>
                          <p className="text-xs text-slate-500">Visual balance across key skill areas</p>
                        </div>

                        <SkillRadarChart data={domainMetrics} accentHex="#FF9600" height={225} />

                        <div className="grid grid-cols-2 gap-2.5">
                          {domainMetrics.map((d) => (
                            <div key={d.label} className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60">
                              <div className="flex justify-between text-[11px] font-bold mb-1">
                                <span className="text-slate-600 truncate">{d.shortLabel}</span>
                                <AnimatedCounter value={Math.round(d.value)} suffix="%" className="text-slate-900" />
                              </div>
                              <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <motion.div
                                  className={`h-full rounded-full ${d.barColor}`}
                                  initial={{ width: 0 }}
                                  animate={{ width: `${Math.round(d.value)}%` }}
                                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Today's Synced Home Activities */}
                      <div className="lg:col-span-7 glass-surface-elevated p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h2 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                              Today&apos;s Home Activities
                            </h2>
                            <p className="text-xs text-slate-500">
                              Short playful follow-ups synced with school
                            </p>
                          </div>
                          <GlassButton3D
                            variant="frosted"
                            onClick={() => handleRefreshParentRecs(child.id)}
                            disabled={refreshingRecs}
                            className="px-3 py-1.5 text-xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshingRecs ? 'animate-spin' : ''}`} />
                            <span>{refreshingRecs ? 'Syncing' : 'Refresh'}</span>
                          </GlassButton3D>
                        </div>

                        {behavioralInsights?.growth_areas && behavioralInsights.growth_areas.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span className="font-bold text-slate-400 uppercase tracking-wider">Focus:</span>
                            {behavioralInsights.growth_areas.slice(0, 3).map((g, i) => (
                              <span key={i} className="px-2.5 py-0.5 rounded-full glass-pill font-bold text-emerald-800">
                                {g}
                              </span>
                            ))}
                          </div>
                        )}

                        {parentRecs.length === 0 ? (
                          <div className="p-8 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200 text-center space-y-3">
                            <p className="text-xs text-slate-500 font-medium">
                              Generate a fresh daily routine synced with {child.full_name}&apos;s latest sessions.
                            </p>
                            <GlassButton3D variant="green" onClick={() => handleRefreshParentRecs(child.id)} className="px-4 py-2 text-xs">
                              Generate Home Plan
                            </GlassButton3D>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {parentRecs.slice(0, 3).map((rec) => {
                              const linkedGame = rec.recommended_game_id ? getGameById(rec.recommended_game_id) : null
                              const isDone = rec.status === 'completed'
                              return (
                                <div
                                  key={rec.id}
                                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                    isDone
                                      ? 'bg-emerald-50/60 border-emerald-200/80 opacity-80'
                                      : 'bg-white/85 border-slate-200/80'
                                  }`}
                                >
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/12 text-indigo-700">
                                        {rec.focus_domain}
                                      </span>
                                      {rec.teacher_approved === 1 && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                                          <CheckCircle2 className="w-3 h-3" /> Teacher Synced
                                        </span>
                                      )}
                                    </div>
                                    <h3 className="font-[var(--font-display)] font-bold text-sm text-slate-900">
                                      {rec.title}
                                    </h3>
                                    <p className="text-xs text-slate-600 leading-relaxed">{rec.home_activity}</p>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {linkedGame && (
                                      <Link
                                        to={`/kid/games/${linkedGame.id}`}
                                        className="px-3 py-1.5 rounded-xl glass-pill hover:bg-white text-xs font-bold text-sky-700 no-underline flex items-center gap-1.5"
                                      >
                                        <QuestGlyph gameId={linkedGame.id} size="sm" framed={false} className="!w-4 !h-4" />
                                        <span>Play</span>
                                      </Link>
                                    )}
                                    {isDone ? (
                                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                                      </span>
                                    ) : (
                                      <GlassButton3D
                                        variant="green"
                                        onClick={() => handleCompleteParentRec(rec.id)}
                                        disabled={completingRecId === rec.id}
                                        className="px-3.5 py-1.5 text-xs"
                                      >
                                        {completingRecId === rec.id ? 'Saving...' : 'Mark Done'}
                                      </GlassButton3D>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Assigned Quest Sequence */}
                    <div className="glass-surface-elevated p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                          Assigned Learning Quests
                        </h2>
                        <span className="px-3 py-1 rounded-full text-xs font-bold glass-pill text-slate-700 tabular-nums">
                          {(child.assignments || []).filter((a: any) => a.status === 'completed').length} / {(child.assignments || []).length} Mastered
                        </span>
                      </div>

                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(child.assignments || []).map((asg: any) => {
                          const g = getGameById(asg.game_id)
                          const isCompleted = asg.status === 'completed'
                          const isUnlocked = asg.is_unlocked === 1 && !isCompleted
                          return (
                            <div
                              key={asg.id}
                              className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                                isCompleted
                                  ? 'bg-emerald-50/70 border-emerald-200'
                                  : isUnlocked
                                  ? 'bg-sky-50/80 border-sky-300'
                                  : 'bg-slate-50/80 border-slate-200 opacity-65'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <QuestGlyph gameId={asg.game_id} size="sm" />
                                <div className="min-w-0">
                                  <div className="font-[var(--font-display)] font-bold text-sm text-slate-900 truncate">
                                    {g?.name || asg.game_id}
                                  </div>
                                  <div className="text-[11px] font-medium text-slate-500 capitalize">
                                    Step #{asg.sequence_order} • {asg.difficulty || 'easy'}
                                  </div>
                                </div>
                              </div>

                              {isUnlocked ? (
                                <GlassLink3D to={`/kid/games/${g?.id || asg.game_id}`} variant="blue" className="px-3 py-1.5 text-xs shrink-0">
                                  <Play className="w-3 h-3 fill-current" /> Guide
                                </GlassLink3D>
                              ) : isCompleted ? (
                                <CheckCircle2 className="w-5 h-5 text-[#58CC02] shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* AI Student Brief, Improvement Roadmap & Official PDF Download */}
                    <AIStudentBriefCard
                      student={{
                        ...child,
                        full_name: childDisplayName,
                        class_name: childCustom.className || child.class_name,
                        learning_objectives: childCustom.learningGoals || child.learning_objectives,
                        school_name: schoolNameDisplay,
                        teacher_name: teacherCustomName,
                      }}
                      assignments={child.assignments}
                      behavioralInsights={behavioralInsights}
                      attentionStatus={attentionStatus}
                      portalSource="Parent Portal"
                      downloadedBy={parentDisplayName}
                      schoolName={schoolNameDisplay}
                      educatorName={teacherCustomName}
                      guardianName={parentDisplayName}
                      studentAvatar={childAvatar}
                      onPrintView={() => loadReport(child.id)}
                    />
                  </div>
                )}

                {/* TAB 2: HOME OBSERVATION */}
                {activeTab === 'observation' && child && (
                  <div className="max-w-2xl mx-auto glass-surface-elevated p-6 sm:p-8 space-y-5">
                    <div>
                      <h2 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                        Record Home Observation
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Share how daily routines and communication went at home today.
                      </p>
                    </div>

                    {obsSavedMessage && (
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                        {obsSavedMessage}
                      </div>
                    )}

                    <form onSubmit={handleSubmitObservation} className="space-y-4">
                      <div className="grid sm:grid-cols-3 gap-3">
                        <SegmentedRating
                          label="Transitions"
                          hint="1 hard • 5 smooth"
                          value={obsForm.routine_transitions}
                          onChange={(v) => setObsForm((p) => ({ ...p, routine_transitions: v }))}
                        />
                        <SegmentedRating
                          label="Communication"
                          hint="1 rare • 5 frequent"
                          value={obsForm.communication_attempts}
                          onChange={(v) => setObsForm((p) => ({ ...p, communication_attempts: v }))}
                        />
                        <SegmentedRating
                          label="Sensory Comfort"
                          hint="1 calm • 5 sensitive"
                          value={obsForm.sensory_sensitivity}
                          onChange={(v) => setObsForm((p) => ({ ...p, sensory_sensitivity: v }))}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          Helpful Calming Strategies
                        </label>
                        <input
                          type="text"
                          value={obsForm.regulation_strategies}
                          onChange={(e) => setObsForm((p) => ({ ...p, regulation_strategies: e.target.value }))}
                          placeholder="e.g. Visual countdown timer, quiet breathing break"
                          className="w-full px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/85 text-xs font-medium focus:border-[#1CB0F6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">
                          Notes for Teacher *
                        </label>
                        <textarea
                          rows={4}
                          required
                          value={obsForm.home_notes}
                          onChange={(e) => setObsForm((p) => ({ ...p, home_notes: e.target.value }))}
                          placeholder="Share dinner conversations, playtime turns, or new words..."
                          className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200/80 bg-white/85 text-xs font-medium focus:border-[#1CB0F6] focus:outline-none"
                        />
                      </div>

                      <GlassButton3D type="submit" variant="amber" className="w-full py-3.5 text-sm">
                        Save Home Observation
                      </GlassButton3D>
                    </form>
                  </div>
                )}

                {/* TAB 3: GAME FEEDBACK */}
                {activeTab === 'feedback' && child && (
                  <div className="max-w-2xl mx-auto glass-surface-elevated p-6 sm:p-8 space-y-5">
                    <div>
                      <h2 className="font-[var(--font-display)] font-bold text-2xl text-slate-900">
                        Quest Session Feedback
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Rate how your child responded to a game to tune future difficulty.
                      </p>
                    </div>

                    {feedbackSavedMessage && (
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                        {feedbackSavedMessage}
                      </div>
                    )}

                    <form onSubmit={handleSubmitFeedback} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">Game</label>
                        <select
                          value={feedbackForm.game_id}
                          onChange={(e) => setFeedbackForm((p) => ({ ...p, game_id: e.target.value }))}
                          className="w-full px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/90 text-xs font-bold focus:border-[#1CB0F6] focus:outline-none"
                        >
                          {(child.assignments || []).length > 0 ? (
                            (child.assignments || []).map((asg: any) => {
                              const g = getGameById(asg.game_id)
                              return (
                                <option key={asg.id} value={asg.game_id}>
                                  Step #{asg.sequence_order}: {g?.name || asg.game_id}
                                </option>
                              )
                            })
                          ) : (
                            <>
                              <option value="bubble-hunt">Bubble Hunt</option>
                              <option value="emotion-mirror">Emotion Mirror</option>
                              <option value="talk-and-build">Talk &amp; Build</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div className="grid sm:grid-cols-3 gap-3">
                        <SegmentedRating
                          label="Enjoyment"
                          value={feedbackForm.enjoyment_rating}
                          onChange={(v) => setFeedbackForm((p) => ({ ...p, enjoyment_rating: v }))}
                          activeColor="bg-[#58CC02] text-white border-[#46A302]"
                        />
                        <SegmentedRating
                          label="Frustration"
                          value={feedbackForm.frustration_level}
                          onChange={(v) => setFeedbackForm((p) => ({ ...p, frustration_level: v }))}
                          activeColor="bg-[#FF9600] text-white border-[#CC7700]"
                        />
                        <SegmentedRating
                          label="Help Needed"
                          value={feedbackForm.assistance_needed}
                          onChange={(v) => setFeedbackForm((p) => ({ ...p, assistance_needed: v }))}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1.5">Comments</label>
                        <textarea
                          rows={3}
                          value={feedbackForm.comments}
                          onChange={(e) => setFeedbackForm((p) => ({ ...p, comments: e.target.value }))}
                          placeholder="What worked well or felt challenging?"
                          className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200/80 bg-white/85 text-xs font-medium focus:border-[#1CB0F6] focus:outline-none"
                        />
                      </div>

                      <GlassButton3D type="submit" variant="blue" className="w-full py-3.5 text-sm">
                        Submit Feedback
                      </GlassButton3D>
                    </form>
                  </div>
                )}

                {/* TAB 4: MESSAGES */}
                {activeTab === 'messages' && child && (
                  <div className="max-w-3xl mx-auto glass-surface-elevated overflow-hidden">
                    <div className="p-5 border-b border-slate-200/70 flex items-center justify-between bg-white/60">
                      <div>
                        <h2 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                          Teacher Chat
                        </h2>
                        <p className="text-xs text-slate-500">{teacherCustomName} • {schoolNameDisplay}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-800">
                        Connected
                      </span>
                    </div>

                    <div className="p-5 space-y-3.5 max-h-96 overflow-y-auto bg-white/40">
                      {messages.map((m: any) => {
                        const isMe = m.sender_role === 'parent'
                        return (
                          <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                            <div
                              className={`max-w-md px-4 py-3 rounded-2xl text-xs space-y-1 ${
                                isMe
                                  ? 'bg-[#FF9600] text-white shadow-sm'
                                  : 'glass-surface text-slate-800'
                              }`}
                            >
                              <div className={`font-bold text-[10px] ${isMe ? 'text-amber-100' : 'text-slate-400'}`}>
                                {m.sender_name}
                              </div>
                              <p className="leading-relaxed">{m.content}</p>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-200/70 bg-white/70 flex gap-2.5">
                      <input
                        type="text"
                        value={newMessageText}
                        onChange={(e) => setNewMessageText(e.target.value)}
                        placeholder={`Send an update to ${teacherCustomName}...`}
                        className="flex-1 px-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white text-xs font-medium focus:outline-none focus:border-[#FF9600]"
                      />
                      <GlassButton3D type="submit" variant="amber" className="px-5 py-2.5 text-xs">
                        <Send className="w-3.5 h-3.5" />
                        <span>Send</span>
                      </GlassButton3D>
                    </form>
                  </div>
                )}

                {/* TAB 5: PROFILE & PIN */}
                {activeTab === 'profile' && (
                  <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-6">
                    {/* Child Student Card + PIN Reset */}
                    <div className="glass-surface-elevated p-6 space-y-5">
                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar avatar={childAvatar} name={childDisplayName} size="md" />
                          <div>
                            <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                              {childDisplayName}
                            </h3>
                            <span className="text-xs font-mono text-indigo-700 font-bold">
                              {child?.student_id || child?.id || 'STU-1001'}
                            </span>
                          </div>
                        </div>
                        <GlassButton3D
                          variant="frosted"
                          onClick={() => setShowChildEditModal(true)}
                          className="px-3 py-1.5 text-xs"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit DP &amp; School</span>
                        </GlassButton3D>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="p-3 rounded-2xl bg-slate-50/80 grid grid-cols-2 gap-2">
                          <div>
                            <span className="font-bold text-slate-500 block mb-0.5">School</span>
                            <p className="text-slate-800 font-semibold">{schoolNameDisplay}</p>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500 block mb-0.5">Teacher</span>
                            <p className="text-slate-800 font-semibold">{teacherCustomName}</p>
                          </div>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50/80">
                          <span className="font-bold text-slate-500 block mb-0.5">Learning Goals</span>
                          <p className="text-slate-700">{child?.learning_objectives || 'Joint attention, turn-taking, and expressive speech.'}</p>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-3">
                        <div className="flex items-center gap-2 font-[var(--font-display)] font-bold text-sm text-sky-950">
                          <KeyRound className="w-4 h-4 text-[#1CB0F6]" />
                          <span>Child Login PIN</span>
                        </div>
                        {childPinSuccess && <div className="text-xs font-bold text-emerald-700">{childPinSuccess}</div>}
                        {childPinError && <div className="text-xs font-bold text-rose-600">{childPinError}</div>}
                        <form onSubmit={handleUpdateChildPin} className="space-y-2.5 text-xs">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={childNewPin}
                              onChange={(e) => setChildNewPin(e.target.value)}
                              placeholder="New PIN (e.g. 1234)"
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold"
                              required
                            />
                            <input
                              type="text"
                              value={childConfirmPin}
                              onChange={(e) => setChildConfirmPin(e.target.value)}
                              placeholder="Confirm PIN"
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold"
                              required
                            />
                          </div>
                          <GlassButton3D type="submit" variant="blue" className="w-full py-2.5 text-xs">
                            Update Child PIN
                          </GlassButton3D>
                        </form>
                      </div>
                    </div>

                    {/* Guardian Contact + Portal Password */}
                    <div className="glass-surface-elevated p-6 space-y-5">
                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar avatar={parentAvatar} name={parentDisplayName} size="md" />
                          <div>
                            <h3 className="font-[var(--font-display)] font-bold text-lg text-slate-900">
                              {parentDisplayName}
                            </h3>
                            <span className="text-xs font-mono text-slate-400">@{parentProfile?.username || 'parent'}</span>
                          </div>
                        </div>
                        <GlassButton3D
                          variant="frosted"
                          onClick={() => setShowParentProfileModal(true)}
                          className="px-3 py-1.5 text-xs"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit DP</span>
                        </GlassButton3D>
                      </div>

                      {profileSavedMsg && <div className="text-xs font-bold text-emerald-700">{profileSavedMsg}</div>}

                      <form onSubmit={handleUpdateProfile} className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={profileForm.display_name}
                            onChange={(e) => setProfileForm((p) => ({ ...p, display_name: e.target.value }))}
                            placeholder="Guardian name"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-semibold"
                          />
                          <input
                            type="text"
                            value={profileForm.relationship}
                            onChange={(e) => setProfileForm((p) => ({ ...p, relationship: e.target.value }))}
                            placeholder="Relationship"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-semibold"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="email"
                            value={profileForm.email}
                            onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                            placeholder="Email"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-mono"
                          />
                          <input
                            type="tel"
                            value={profileForm.phone}
                            onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                            placeholder="Phone"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-mono"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={profileForm.school_name}
                            onChange={(e) => setProfileForm((p) => ({ ...p, school_name: e.target.value }))}
                            placeholder="Child's School Name"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-semibold"
                          />
                          <input
                            type="text"
                            value={profileForm.teacher_name}
                            onChange={(e) => setProfileForm((p) => ({ ...p, teacher_name: e.target.value }))}
                            placeholder="Class Teacher Name"
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white/90 font-semibold"
                          />
                        </div>
                        <GlassButton3D type="submit" variant="frosted" className="w-full py-2.5 text-xs">
                          Save Contact, School &amp; Teacher Details
                        </GlassButton3D>
                      </form>

                      <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                        <span className="font-[var(--font-display)] font-bold text-sm text-slate-800 block">
                          Change Portal Password
                        </span>
                        {parentPasswordSuccess && <div className="text-xs font-bold text-emerald-700">{parentPasswordSuccess}</div>}
                        {parentPasswordError && <div className="text-xs font-bold text-rose-600">{parentPasswordError}</div>}
                        <form onSubmit={handleUpdateParentPassword} className="space-y-2.5 text-xs">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="password"
                              value={parentNewPassword}
                              onChange={(e) => setParentNewPassword(e.target.value)}
                              placeholder="New password"
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                              required
                            />
                            <input
                              type="password"
                              value={parentConfirmPassword}
                              onChange={(e) => setParentConfirmPassword(e.target.value)}
                              placeholder="Confirm"
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono"
                              required
                            />
                          </div>
                          <GlassButton3D type="submit" variant="amber" className="w-full py-2.5 text-xs">
                            Update Password
                          </GlassButton3D>
                        </form>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: REPORT */}
                {activeTab === 'report' && reportData && child && (
                  <div className="max-w-4xl mx-auto space-y-6">
                    <AIStudentBriefCard
                      student={{
                        ...child,
                        ...reportData.student,
                        full_name: childDisplayName,
                        school_name: schoolNameDisplay,
                        teacher_name: teacherCustomName,
                        radar_profile: reportData.radar_profile,
                        session_history: reportData.session_history || child.session_history,
                      }}
                      assignments={child.assignments}
                      observations={[
                        ...(reportData.teacher_observations_summary || []),
                        ...(reportData.parent_observations_summary || []),
                      ]}
                      teacherObservations={
                        reportData.teacher_observations_summary ||
                        child.teacher_observations ||
                        []
                      }
                      parentObservations={
                        reportData.parent_observations_summary ||
                        child.parent_observations ||
                        []
                      }
                      parentFeedback={child.parent_feedback || []}
                      behavioralInsights={behavioralInsights}
                      attentionStatus={attentionStatus}
                      portalSource="Parent Portal"
                      downloadedBy={parentDisplayName}
                      schoolName={schoolNameDisplay}
                      educatorName={teacherCustomName}
                      guardianName={parentDisplayName}
                      studentAvatar={childAvatar}
                      onPrintView={() => window.print()}
                    />

                    <div className="glass-surface-elevated p-6 sm:p-8 space-y-7 relative overflow-hidden">
                      <div className="h-1 bg-gradient-to-r from-[#1CB0F6] via-indigo-500 to-emerald-500 -mx-6 -mt-6 sm:-mx-8 sm:-mt-8 mb-6" />
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="p-0.5 rounded-2xl bg-gradient-to-br from-[#1CB0F6] to-indigo-500 shrink-0 shadow-sm">
                            <UserAvatar avatar={childAvatar} name={childDisplayName} size="md" />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200/70">
                              <Star className="w-3 h-3 text-amber-500" />
                              <span>{schoolNameDisplay} • Family Summary Sheet</span>
                            </span>
                            <h2 className="font-[var(--font-display)] font-bold text-xl sm:text-2xl text-slate-900 mt-1 truncate">
                              {reportData.title}
                            </h2>
                            <p className="text-xs text-slate-500">
                              Generated {reportData.generated_at} • Class Teacher:{' '}
                              <strong className="text-slate-700">{teacherCustomName}</strong>
                            </p>
                          </div>
                        </div>
                        <GlassButton3D variant="blue" onClick={() => window.print()} className="px-4 py-2 text-xs no-print shrink-0">
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print / PDF</span>
                        </GlassButton3D>
                      </div>

                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-white border border-slate-200/80 grid grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Student Name</span>
                          <span className="font-bold text-slate-900">{childDisplayName}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">School / Institution</span>
                          <span className="font-bold text-slate-900">{schoolNameDisplay}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Class Teacher</span>
                          <span className="font-bold text-slate-900">{teacherCustomName}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Student ID</span>
                          <span className="font-mono font-bold text-slate-900">{reportData.student?.student_id}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Classroom</span>
                          <span className="font-bold text-slate-900">{reportData.student?.class}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Practice Time</span>
                          <span className="font-bold text-emerald-700 tabular-nums">{reportData.student?.total_minutes} mins</span>
                        </div>
                      </div>

                      {/* 6-Axis Radar Chart + Tiered Domain Mastery Breakdown */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                        <div className="lg:col-span-5 p-4 rounded-2xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/80 shadow-sm">
                          <div className="flex items-center justify-between px-2 mb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              6-Axis Skill Balance
                            </span>
                            <span className="text-[10px] font-mono font-bold text-[#1CB0F6] bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200/70">
                              Family View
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
                              <div key={dom} className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-sm space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-800 truncate">{dom}</span>
                                  <span className="font-mono font-bold text-sm tabular-nums" style={{ color: accentHex }}>
                                    {score}%
                                  </span>
                                </div>
                                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{ width: `${score}%`, backgroundColor: accentHex }}
                                  />
                                </div>
                                <div className="flex justify-end">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      isStrong
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : isDeveloping
                                        ? 'bg-sky-50 text-sky-700'
                                        : 'bg-amber-50 text-amber-700'
                                    }`}
                                  >
                                    {tierText}
                                  </span>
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
                )}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </main>

      <ProfileSettingsModal
        open={showParentProfileModal}
        onClose={() => setShowParentProfileModal(false)}
        portalRole="parent"
        accountKeyOverride={parentAccKey}
        seed={{
          displayName: parentDisplayName,
          avatar: parentAvatar,
          email: parentCustom.email || profileForm.email || parentProfile?.email || 'elena.miller@example.com',
          phone: parentCustom.phone || profileForm.phone || parentProfile?.phone || '+1 (555) 234-5678',
          relationship: parentCustom.relationship || profileForm.relationship || 'Mother / Guardian',
          schoolName: schoolNameDisplay,
          teacherName: teacherCustomName,
        }}
        onSaved={(saved) => {
          setProfileForm((p) => ({
            ...p,
            display_name: saved.displayName || p.display_name,
            email: saved.email || p.email,
            phone: saved.phone || p.phone,
            relationship: saved.relationship || p.relationship,
            school_name: saved.schoolName || p.school_name,
            teacher_name: saved.teacherName || p.teacher_name,
          }))
          setParentProfile((prev: any) =>
            prev ? { ...prev, display_name: saved.displayName, avatar: saved.avatar, school_name: saved.schoolName } : prev
          )
          if (saved.schoolName || saved.teacherName) {
            updateAccountProfile(childAccKey, {
              schoolName: saved.schoolName,
              teacherName: saved.teacherName,
            })
            setSelectedChild((prev: any) =>
              prev ? { ...prev, school_name: saved.schoolName || prev.school_name, teacher_name: saved.teacherName || prev.teacher_name } : prev
            )
          }
        }}
      />

      <ProfileSettingsModal
        open={showChildEditModal}
        onClose={() => setShowChildEditModal(false)}
        portalRole="kid"
        accountKeyOverride={childAccKey}
        seed={{
          displayName: childDisplayName,
          avatar: childAvatar,
          className: childCustom.className || child?.class_name || 'Sunflower Room',
          schoolName: schoolNameDisplay,
          teacherName: teacherCustomName,
          age: childCustom.age ?? child?.age ?? 7,
          learningGoals: childCustom.learningGoals || child?.learning_objectives,
          studentId: child?.student_id || child?.id || 'STU-1001',
        }}
        onSaved={(saved) => {
          setProfileForm((p) => ({
            ...p,
            school_name: saved.schoolName || p.school_name,
            teacher_name: saved.teacherName || p.teacher_name,
          }))
          setChildren((prev) =>
            prev.map((c) =>
              c.id === (child?.id || c.id)
                ? {
                    ...c,
                    full_name: saved.displayName,
                    avatar: saved.avatar,
                    age: saved.age,
                    school_name: saved.schoolName || c.school_name,
                    teacher_name: saved.teacherName || c.teacher_name,
                  }
                : c
            )
          )
          setSelectedChild((prev: any) =>
            prev
              ? {
                  ...prev,
                  full_name: saved.displayName,
                  avatar: saved.avatar,
                  age: saved.age,
                  school_name: saved.schoolName || prev.school_name,
                  teacher_name: saved.teacherName || prev.teacher_name,
                }
              : prev
          )
        }}
      />
    </div>
  )
}
