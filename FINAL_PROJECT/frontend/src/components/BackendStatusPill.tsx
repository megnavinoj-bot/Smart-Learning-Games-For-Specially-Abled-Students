import { useQuery } from '@tanstack/react-query'
import { apiSystemTelemetry } from '../api/client'

export default function BackendStatusPill() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['system-telemetry'],
    queryFn: apiSystemTelemetry,
    refetchInterval: 20_000,
    retry: 1,
  })

  if (isLoading) {
    return (
      <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-pill text-[11px] font-bold text-slate-500">
        <span className="w-2 h-2 rounded-full bg-slate-400 animate-pulse" />
        <span>Connecting...</span>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div
        className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-pill text-[11px] font-bold text-amber-700"
        title="Frontend preview active; start Python FastAPI backend for live webcam CV streaming."
      >
        <span className="w-2 h-2 rounded-full bg-amber-400" />
        <span>Catalog Mode</span>
      </div>
    )
  }

  return (
    <div
      className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-pill text-[11px] font-bold text-emerald-800"
      title={`FastAPI v${data.version} • Live AI Engine Active`}
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#58CC02] opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#58CC02]" />
      </span>
      <span className="tabular-nums">
        Live • {data.available_games}/{data.total_games} Quests
      </span>
    </div>
  )
}
