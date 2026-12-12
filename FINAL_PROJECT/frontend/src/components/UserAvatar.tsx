import { useId } from 'react'

export interface AvatarPreset {
  id: string
  label: string
  emoji: string
  bg: string
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'preset:fox', label: 'Nutmeg Pal', emoji: '🐿️', bg: 'from-amber-400 to-orange-500' },
  { id: 'preset:boy', label: 'Explorer', emoji: '👦', bg: 'from-sky-400 to-blue-500' },
  { id: 'preset:girl', label: 'Stargazer', emoji: '👧', bg: 'from-violet-400 to-purple-500' },
  { id: 'preset:owl', label: 'Wise Owl', emoji: '🦉', bg: 'from-emerald-400 to-teal-500' },
  { id: 'preset:panda', label: 'Calm Panda', emoji: '🐼', bg: 'from-slate-600 to-slate-800' },
  { id: 'preset:bunny', label: 'Kind Bunny', emoji: '🐰', bg: 'from-pink-400 to-rose-500' },
  { id: 'preset:guardian', label: 'Family Heart', emoji: '💛', bg: 'from-amber-400 to-orange-500' },
  { id: 'preset:educator', label: 'Educator', emoji: '👩‍🏫', bg: 'from-teal-400 to-emerald-600' },
]

function resolvePreset(avatar?: string): AvatarPreset {
  if (!avatar || avatar === 'default' || avatar === 'boy-1') return AVATAR_PRESETS[1]
  if (avatar === 'girl-1') return AVATAR_PRESETS[2]
  return AVATAR_PRESETS.find((p) => p.id === avatar) || AVATAR_PRESETS[0]
}

const SIZE_CLASSES = {
  xs: 'w-8 h-8 rounded-xl',
  sm: 'w-10 h-10 rounded-xl',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-16 h-16 rounded-2xl',
  xl: 'w-20 h-20 rounded-3xl',
}

function AvatarVectorArt({ presetId }: { presetId: string }) {
  const uid = useId().replace(/:/g, '')

  switch (presetId) {
    case 'preset:fox':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <defs>
            <linearGradient id={`${uid}-f`} x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF7ED" />
              <stop offset="100%" stopColor="#FED7AA" />
            </linearGradient>
          </defs>
          <path d="M12 20L15 8L22 15H26L33 8L36 20C38 25 35 37 24 38C13 37 10 25 12 20Z" fill="#FFFFFF" fillOpacity="0.95" />
          <path d="M16 19C16 25 20 35 24 35C28 35 32 25 32 19C29 21 26 22 24 22C22 22 19 21 16 19Z" fill={`url(#${uid}-f)`} />
          <circle cx="19" cy="24" r="2" fill="#7C2D12" />
          <circle cx="29" cy="24" r="2" fill="#7C2D12" />
          <circle cx="24" cy="29.5" r="2.4" fill="#EA580C" />
          <path d="M21 32.5C22.4 34 25.6 34 27 32.5" stroke="#9A3412" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )

    case 'preset:boy':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <circle cx="24" cy="25" r="11.5" fill="#FDE68A" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M12.5 23C12.5 14.5 18 10 24.5 10C30.8 10 35.5 14.2 35.5 22C31 18.5 26 17.5 19.5 18.8C16.5 19.4 14.2 21 12.5 23Z" fill="#0F172A" />
          <circle cx="20" cy="25.5" r="1.7" fill="#0F172A" />
          <circle cx="28" cy="25.5" r="1.7" fill="#0F172A" />
          <path d="M20.2 30.2C21.8 32.4 26.2 32.4 27.8 30.2" stroke="#9A3412" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 42C15.5 36.8 19.5 35 24 35C28.5 35 32.5 36.8 34 42" fill="#FFFFFF" fillOpacity="0.9" />
        </svg>
      )

    case 'preset:girl':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <path d="M11 32C10 22 14 10 24 10C34 10 38 22 37 32C33 34 29 35 24 35C19 35 15 34 11 32Z" fill="#312E81" />
          <circle cx="24" cy="25" r="10.5" fill="#FDE68A" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M14 22C16.5 16.5 21 14 27 14C31 14 33.5 16.5 34.5 20.5C30 18.5 25 18.5 14 22Z" fill="#4338CA" />
          <circle cx="20" cy="25.5" r="1.6" fill="#1E1B4B" />
          <circle cx="28" cy="25.5" r="1.6" fill="#1E1B4B" />
          <path d="M20.5 30C22 32 26 32 27.5 30" stroke="#9A3412" strokeWidth="2" strokeLinecap="round" />
          <circle cx="33" cy="14" r="3" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1" />
        </svg>
      )

    case 'preset:owl':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <path d="M13 13L19 16H29L35 13V26C35 33.5 30 38 24 38C18 38 13 33.5 13 26V13Z" fill="#FFFFFF" fillOpacity="0.95" />
          <circle cx="19" cy="23" r="5" fill="#E0F2FE" stroke="#0F766E" strokeWidth="1.6" />
          <circle cx="29" cy="23" r="5" fill="#E0F2FE" stroke="#0F766E" strokeWidth="1.6" />
          <circle cx="19" cy="23" r="2.2" fill="#0F172A" />
          <circle cx="29" cy="23" r="2.2" fill="#0F172A" />
          <polygon points="24,25.5 21.5,29.5 26.5,29.5" fill="#F59E0B" />
        </svg>
      )

    case 'preset:panda':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <circle cx="14" cy="15" r="5" fill="#0F172A" />
          <circle cx="34" cy="15" r="5" fill="#0F172A" />
          <circle cx="24" cy="26" r="12.5" fill="#FFFFFF" />
          <ellipse cx="18.5" cy="25" rx="3.4" ry="4.2" transform="rotate(-15 18.5 25)" fill="#0F172A" />
          <ellipse cx="29.5" cy="25" rx="3.4" ry="4.2" transform="rotate(15 29.5 25)" fill="#0F172A" />
          <circle cx="19" cy="24.5" r="1.2" fill="#FFFFFF" />
          <circle cx="29" cy="24.5" r="1.2" fill="#FFFFFF" />
          <ellipse cx="24" cy="30" rx="2.4" ry="1.6" fill="#0F172A" />
        </svg>
      )

    case 'preset:bunny':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <rect x="15" y="7" width="6.5" height="17" rx="3.2" fill="#FFFFFF" />
          <rect x="26.5" y="7" width="6.5" height="17" rx="3.2" fill="#FFFFFF" />
          <rect x="17" y="10" width="2.5" height="10" rx="1.2" fill="#FDA4AF" />
          <rect x="28.5" y="10" width="2.5" height="10" rx="1.2" fill="#FDA4AF" />
          <ellipse cx="24" cy="29.5" rx="12" ry="10.5" fill="#FFFFFF" />
          <circle cx="19.5" cy="28" r="1.7" fill="#881337" />
          <circle cx="28.5" cy="28" r="1.7" fill="#881337" />
          <ellipse cx="24" cy="31" rx="2" ry="1.4" fill="#FB7185" />
        </svg>
      )

    case 'preset:guardian':
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[80%] h-[80%]">
          <path
            d="M24 37.5C24 37.5 10.5 29 10.5 19.5C10.5 14.8 14.2 11.5 18.4 11.5C21 11.5 22.9 12.8 24 14.5C25.1 12.8 27 11.5 29.6 11.5C33.8 11.5 37.5 14.8 37.5 19.5C37.5 29 24 37.5 24 37.5Z"
            fill="#FFFFFF"
            fillOpacity="0.96"
          />
          <circle cx="24" cy="22.5" r="4" fill="#F59E0B" />
        </svg>
      )

    case 'preset:educator':
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className="w-[82%] h-[82%]">
          <path d="M24 10L40 17L24 24L8 17L24 10Z" fill="#FFFFFF" fillOpacity="0.96" />
          <path d="M14 21.5V30.5C14 33.5 18.5 36.5 24 36.5C29.5 36.5 34 33.5 34 30.5V21.5L24 26L14 21.5Z" fill="#ECFDF5" />
          <path d="M37 19V30" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="37" cy="31.5" r="2" fill="#FDE047" />
        </svg>
      )
  }
}

export default function UserAvatar({
  avatar,
  name = 'User',
  size = 'sm',
  className = '',
}: {
  avatar?: string
  name?: string
  size?: keyof typeof SIZE_CLASSES
  className?: string
}) {
  const isImage = Boolean(avatar && (avatar.startsWith('data:image') || avatar.startsWith('http')))
  const preset = resolvePreset(avatar)
  const sizeCls = SIZE_CLASSES[size]

  if (isImage && avatar) {
    return (
      <div className={`${sizeCls} overflow-hidden border-2 border-white shadow-sm shrink-0 bg-slate-100 ${className}`}>
        <img src={avatar} alt={name} className="w-full h-full object-cover" />
      </div>
    )
  }

  return (
    <div
      className={`relative ${sizeCls} bg-gradient-to-br ${preset.bg} border-2 border-white/95 shadow-sm flex items-center justify-center shrink-0 select-none overflow-hidden ${className}`}
      title={name}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0.5 top-0.5 h-1/3 rounded-t-xl bg-gradient-to-b from-white/45 to-transparent"
      />
      <AvatarVectorArt presetId={preset.id} />
    </div>
  )
}

/**
 * Center-crops and compresses any uploaded photo to a crisp 220x220 JPEG DataURL
 * so display pictures stay sharp while lightweight in localStorage & SQLite.
 */
export function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read selected image file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Unsupported image format'))
      img.onload = () => {
        const size = 220
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Canvas unavailable'))
          return
        }
        const side = Math.min(img.width, img.height)
        const sx = (img.width - side) / 2
        const sy = (img.height - side) / 2
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}
