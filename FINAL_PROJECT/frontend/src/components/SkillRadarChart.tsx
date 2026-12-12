import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from 'recharts'
import { playTapSound } from '../utils/soundFx'

export interface DomainMetric {
  label: string
  shortLabel?: string
  value: number // 0 to 100
  barColor?: string
}

export function SkillRadarChart({
  data,
  accentHex = '#1CB0F6',
  height = 240,
}: {
  data: DomainMetric[]
  accentHex?: string
  height?: number
}) {
  const chartData = data.map((d) => ({
    domain: d.shortLabel || d.label.split(' ')[0],
    fullLabel: d.label,
    score: Math.max(0, Math.min(100, Math.round(d.value))),
  }))

  return (
    <div style={{ width: '100%', height }} className="select-none">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="74%" data={chartData}>
          <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
          <PolarAngleAxis
            dataKey="domain"
            tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 100]}
            tick={false}
            axisLine={false}
          />
          <Radar
            name="Progress"
            dataKey="score"
            stroke={accentHex}
            strokeWidth={2.5}
            fill={accentHex}
            fillOpacity={0.22}
          />
          <Tooltip
            formatter={(val: unknown) => [`${val}%`, 'Readiness']}
            contentStyle={{
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              background: 'rgba(255,255,255,0.95)',
              fontSize: '12px',
              fontWeight: 700,
              boxShadow: '0 10px 25px -8px rgba(15,23,42,0.12)',
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SegmentedRating({
  label,
  hint,
  value,
  onChange,
  activeColor = 'bg-[#1CB0F6] text-white border-[#168AC4]',
}: {
  label: string
  hint?: string
  value: number
  onChange: (n: number) => void
  activeColor?: string
}) {
  return (
    <div className="p-3.5 rounded-2xl glass-pill space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800">{label}</span>
        {hint && <span className="text-[10px] font-medium text-slate-400">{hint}</span>}
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value === n
          return (
            <button
              key={n}
              type="button"
              onClick={() => {
                playTapSound()
                onChange(n)
              }}
              className={`py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                active
                  ? `${activeColor} shadow-xs`
                  : 'bg-white/80 text-slate-600 border-slate-200 hover:bg-white'
              }`}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}
