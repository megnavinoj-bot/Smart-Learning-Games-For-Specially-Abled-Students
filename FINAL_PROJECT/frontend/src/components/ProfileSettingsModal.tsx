import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Camera, CheckCircle2, RotateCcw, Save, User, X } from 'lucide-react'
import { getAccountProfileKey, useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import {
  apiUpdateParentProfile,
  apiUpdateStudentSelfProfile,
  apiUpdateTeacherProfile,
} from '../api/client'
import { playSuccessChime, playTapSound } from '../utils/soundFx'
import UserAvatar, { AVATAR_PRESETS, compressAvatarImage } from './UserAvatar'
import { GlassButton3D } from './PremiumMotion'

export interface ProfileModalSeed {
  displayName?: string
  avatar?: string
  email?: string
  phone?: string
  bio?: string
  className?: string
  schoolName?: string
  teacherName?: string
  age?: number
  relationship?: string
  learningGoals?: string
  studentId?: string
}

export default function ProfileSettingsModal({
  open,
  onClose,
  portalRole,
  accountKeyOverride,
  seed,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  portalRole: 'kid' | 'parent' | 'teacher'
  accountKeyOverride?: string
  seed?: ProfileModalSeed
  onSaved?: (saved: ProfileModalSeed) => void
}) {
  const {
    role,
    name,
    userId,
    childId,
    username,
    schoolName: globalSchoolName,
    teacherName: globalTeacherName,
    profiles,
    updateAccountProfile,
    updateInstitutionInfo,
  } = useAuthStore()
  const calmMode = useSensoryStore((s) => s.calmMode)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const resolvedKey =
    accountKeyOverride || getAccountProfileKey(portalRole || role, userId, seed?.studentId || childId, username)
  const stored = profiles[resolvedKey] || {}

  const [form, setForm] = useState<ProfileModalSeed>({
    displayName: stored.displayName || seed?.displayName || name || '',
    avatar: stored.avatar || seed?.avatar || 'preset:fox',
    email: stored.email || seed?.email || '',
    phone: stored.phone || seed?.phone || '',
    bio: stored.bio || seed?.bio || '',
    className: stored.className || seed?.className || 'Sunflower Room',
    schoolName: stored.schoolName || seed?.schoolName || globalSchoolName || 'SkillSpark Inclusive Learning Academy',
    teacherName: stored.teacherName || seed?.teacherName || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)',
    age: stored.age ?? seed?.age ?? 7,
    relationship: stored.relationship || seed?.relationship || 'Mother / Guardian',
    learningGoals: stored.learningGoals || seed?.learningGoals || '',
    studentId: seed?.studentId || childId,
  })
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const current = profiles[resolvedKey] || {}
    setForm({
      displayName: current.displayName || seed?.displayName || name || '',
      avatar: current.avatar || seed?.avatar || (portalRole === 'teacher' ? 'preset:educator' : portalRole === 'parent' ? 'preset:guardian' : 'preset:boy'),
      email: current.email || seed?.email || '',
      phone: current.phone || seed?.phone || '',
      bio: current.bio || seed?.bio || '',
      className: current.className || seed?.className || 'Sunflower Room',
      schoolName: current.schoolName || seed?.schoolName || globalSchoolName || 'SkillSpark Inclusive Learning Academy',
      teacherName: current.teacherName || seed?.teacherName || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)',
      age: current.age ?? seed?.age ?? 7,
      relationship: current.relationship || seed?.relationship || 'Mother / Guardian',
      learningGoals: current.learningGoals || seed?.learningGoals || '',
      studentId: seed?.studentId || childId,
    })
    setStatusMsg(null)
    setErrMsg(null)
  }, [open, resolvedKey, profiles, seed, name, childId, portalRole, globalSchoolName, globalTeacherName])

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setErrMsg(null)
      const dataUrl = await compressAvatarImage(file)
      setForm((prev) => ({ ...prev, avatar: dataUrl }))
      playTapSound()
    } catch (err: any) {
      setErrMsg(err?.message || 'Unable to process image')
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.displayName?.trim()) {
      setErrMsg('Display name cannot be empty')
      return
    }
    setSaving(true)
    setErrMsg(null)
    setStatusMsg(null)

    const cleanName = form.displayName.trim()
    const cleanSchool = form.schoolName?.trim() || globalSchoolName || 'SkillSpark Inclusive Learning Academy'
    const cleanTeacher =
      portalRole === 'teacher'
        ? cleanName
        : form.teacherName?.trim() || globalTeacherName || 'Ms. Sarah Wilson (Lead Special Educator)'

    updateAccountProfile(resolvedKey, {
      displayName: cleanName,
      avatar: form.avatar,
      email: form.email?.trim(),
      phone: form.phone?.trim(),
      bio: form.bio?.trim(),
      className: form.className?.trim(),
      schoolName: cleanSchool,
      teacherName: cleanTeacher,
      age: form.age,
      relationship: form.relationship?.trim(),
      learningGoals: form.learningGoals?.trim(),
    })
    updateInstitutionInfo({
      schoolName: cleanSchool,
      teacherName: cleanTeacher,
    })

    // Sync to backend when online; local store keeps custom settings cleanly even offline
    try {
      if (portalRole === 'kid') {
        await apiUpdateStudentSelfProfile(form.studentId || childId || 'STU-1001', {
          full_name: cleanName,
          avatar: form.avatar,
          age: form.age,
          school_name: cleanSchool,
          teacher_name: cleanTeacher,
          learning_objectives: form.learningGoals,
        })
      } else if (portalRole === 'parent') {
        await apiUpdateParentProfile({
          display_name: cleanName,
          email: form.email,
          phone: form.phone,
          relationship: form.relationship,
          avatar: form.avatar,
          school_name: cleanSchool,
          teacher_name: cleanTeacher,
        })
      } else if (portalRole === 'teacher') {
        await apiUpdateTeacherProfile({
          display_name: cleanName,
          email: form.email,
          phone: form.phone,
          avatar: form.avatar,
          school_name: cleanSchool,
          class_name: form.className?.trim(),
          bio: form.bio?.trim(),
        })
      }
    } catch {
      // Backend may be offline in demo mode; persisted locally cleanly
    }

    playSuccessChime()
    setStatusMsg('Profile, school & teacher info saved!')
    onSaved?.({ ...form, displayName: cleanName, schoolName: cleanSchool, teacherName: cleanTeacher })
    setSaving(false)
    window.setTimeout(() => {
      onClose()
    }, 650)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-sky-900/25 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={calmMode ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={calmMode ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface-elevated max-w-lg w-full p-6 sm:p-7 space-y-5 my-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/12 border border-sky-200 flex items-center justify-center text-[#1CB0F6]">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-[var(--font-display)] font-bold text-xl text-slate-900">
                    Profile &amp; Display Picture
                  </h2>
                  <p className="text-xs text-slate-500">
                    Update your avatar photo, display name &amp; account info
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile settings"
                className="p-2 rounded-xl glass-pill hover:bg-white text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {/* DP Studio */}
              <div className="p-4 rounded-2xl glass-surface space-y-3.5">
                <div className="flex items-center gap-4">
                  <UserAvatar avatar={form.avatar} name={form.displayName} size="xl" />
                  <div className="flex-1 space-y-2">
                    <div className="text-xs font-bold text-slate-800">Display Picture (DP)</div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <GlassButton3D
                        variant="blue"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3.5 py-2 text-xs"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Upload Photo</span>
                      </GlassButton3D>
                      {form.avatar?.startsWith('data:image') && (
                        <GlassButton3D
                          variant="frosted"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              avatar: portalRole === 'teacher' ? 'preset:educator' : portalRole === 'parent' ? 'preset:guardian' : 'preset:fox',
                            }))
                          }
                          className="px-3 py-2 text-xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset</span>
                        </GlassButton3D>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Avatar Presets */}
                <div className="grid grid-cols-8 gap-1.5 pt-1">
                  {AVATAR_PRESETS.map((preset) => {
                    const active = form.avatar === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.label}
                        onClick={() => {
                          playTapSound()
                          setForm((p) => ({ ...p, avatar: preset.id }))
                        }}
                        className={`rounded-xl p-0.5 flex items-center justify-center cursor-pointer transition-all bg-transparent ${
                          active ? 'ring-3 ring-[#1CB0F6] scale-105 shadow-md' : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        <UserAvatar avatar={preset.id} name={preset.label} size="sm" />
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Editable Profile Fields */}
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-600 mb-1">
                    {portalRole === 'teacher' ? 'Full Display Name (Teacher Name) *' : 'Full Display Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.displayName || ''}
                    onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-semibold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
                  />
                </div>

                <div className={portalRole === 'teacher' ? 'sm:col-span-2' : ''}>
                  <label className="block font-bold text-slate-600 mb-1">School / Institution Name *</label>
                  <input
                    type="text"
                    required
                    value={form.schoolName || ''}
                    onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
                    placeholder="e.g. Sunrise Inclusive Academy"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-semibold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
                  />
                </div>

                {portalRole !== 'teacher' && (
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Class Teacher / Educator Name</label>
                    <input
                      type="text"
                      value={form.teacherName || ''}
                      onChange={(e) => setForm((p) => ({ ...p, teacherName: e.target.value }))}
                      placeholder="e.g. Ms. Sarah Wilson"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-semibold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
                    />
                  </div>
                )}

                {portalRole === 'kid' ? (
                  <>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Classroom</label>
                      <input
                        type="text"
                        value={form.className || ''}
                        onChange={(e) => setForm((p) => ({ ...p, className: e.target.value }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Age</label>
                      <input
                        type="number"
                        min={3}
                        max={18}
                        value={form.age ?? 7}
                        onChange={(e) => setForm((p) => ({ ...p, age: Number(e.target.value) || 7 }))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-600 mb-1">My Explorer Motto / Favorite Thing</label>
                      <input
                        type="text"
                        value={form.bio || ''}
                        onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                        placeholder="e.g. Ready for my next animal & speech quest!"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-medium"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Email</label>
                      <input
                        type="email"
                        value={form.email || ''}
                        onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                        placeholder="name@example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Phone</label>
                      <input
                        type="tel"
                        value={form.phone || ''}
                        onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="+1 (555) 000-0000"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-mono"
                      />
                    </div>
                    {portalRole === 'parent' ? (
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-slate-600 mb-1">Relationship to Child</label>
                        <input
                          type="text"
                          value={form.relationship || ''}
                          onChange={(e) => setForm((p) => ({ ...p, relationship: e.target.value }))}
                          placeholder="Mother / Father / Caregiver"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-medium"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">Room / Wing</label>
                          <input
                            type="text"
                            value={form.className || ''}
                            onChange={(e) => setForm((p) => ({ ...p, className: e.target.value }))}
                            placeholder="Sunflower Room"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-medium"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-600 mb-1">Specialty / Role Title</label>
                          <input
                            type="text"
                            value={form.bio || ''}
                            onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                            placeholder="Special Educator & ASD Therapist"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white/90 font-medium"
                          />
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              {errMsg && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold text-center">
                  {errMsg}
                </div>
              )}

              {statusMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#58CC02]" />
                  <span>{statusMsg}</span>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <GlassButton3D variant="frosted" onClick={onClose} className="flex-1 py-2.5 text-xs">
                  Cancel
                </GlassButton3D>
                <GlassButton3D type="submit" variant="green" disabled={saving} className="flex-1 py-2.5 text-xs">
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </GlassButton3D>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
