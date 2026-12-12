import NutmegMascot from '../components/NutmegMascot'
import QuestGlyph, { SkillSparkMark } from '../components/QuestGlyph'
import { AmbientAuroraBg, GlassLink3D } from '../components/PremiumMotion'
import { Home, Gamepad2 } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-screen hero-mesh-bg flex items-center justify-center p-6 relative overflow-hidden">
      <AmbientAuroraBg />
      <div className="glass-surface-elevated p-9 sm:p-11 text-center max-w-md w-full animate-bounceIn relative z-10 space-y-5">
        <div className="flex items-center justify-center gap-2 pb-1">
          <SkillSparkMark size={32} animated />
          <span className="font-[var(--font-display)] font-bold text-lg text-slate-900">
            Skill<span className="text-[#58CC02]">Spark</span>
          </span>
        </div>

        <div className="relative inline-flex items-center justify-center mx-auto">
          <NutmegMascot mood="thinking" size="xl" />
          <div className="absolute -top-2 -right-5 drop-shadow-md">
            <QuestGlyph gameId="follow-the-star" size="md" />
          </div>
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-sky-500/12 text-sky-700 border border-sky-300/60">
            404 • Off the Path
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold font-[var(--font-display)] text-slate-900">
            Oops! Lost on the Trail
          </h1>
          <p className="text-slate-500 text-sm font-medium leading-relaxed">
            This page doesn&apos;t exist—let&apos;s hop right back onto your quest map.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <GlassLink3D to="/" variant="green" className="w-full sm:flex-1 py-3 px-5 text-xs uppercase tracking-wider">
            <Home className="w-4 h-4" />
            <span>Go Home</span>
          </GlassLink3D>
          <GlassLink3D to="/login" variant="frosted" className="w-full sm:flex-1 py-3 px-5 text-xs uppercase tracking-wider">
            <Gamepad2 className="w-4 h-4 text-[#1CB0F6]" />
            <span>Portals</span>
          </GlassLink3D>
        </div>
      </div>
    </div>
  )
}
