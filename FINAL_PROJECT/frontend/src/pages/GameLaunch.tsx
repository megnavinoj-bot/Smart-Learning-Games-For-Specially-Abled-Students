import { useParams, Link, useNavigate } from 'react-router-dom'
import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { useAuthStore } from '../store/authStore'
import { useSensoryStore } from '../store/sensoryStore'
import { getGameById, LEVEL_INFO } from '../data/games'
import EvaluationGameCard, { EvaluationGameStats } from '../components/EvaluationGameCard'
import GameIntroOutro from '../components/GameIntroOutro'
import NutmegMascot from '../components/NutmegMascot'
import { PremiumSceneArtwork, getPremiumCardTheme } from '../components/PremiumGameCard'
import SquirrelGuideCompanion from '../components/SquirrelGuideCompanion'
import QuestGlyph, { CalmLeafIcon, XpStarEmblem } from '../components/QuestGlyph'
import { AmbientAuroraBg, TiltCard3D } from '../components/PremiumMotion'

const Nutmeg3D = lazy(() => import('../components/Nutmeg3D'))
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Mic,
  Box,
  CheckCircle2,
  ClipboardList,
  Coffee,
  Compass,
  Flame,
  Gamepad2,
  Play,
  Monitor,
  GraduationCap,
  Target,
  Hand,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import {
  playTapSound,
  playBubblePop,
  playSuccessChime,
  playQuestStepSound,
  playStreakBonus,
  playGameLaunchSound,
  playFilterSelectSound,
} from '../utils/soundFx'
import {
  apiLaunchGame,
  apiStopGame,
  apiUpdateStudentModel,
  getGameStreamUrl,
  apiGameClick,
  apiGameSpeech,
  apiStreamStatus,
  apiReloadGame,
  apiGetStudentAssignments,
  apiCompleteAssignment
} from '../api/client'

export default function GameLaunch() {
  const { gameId } = useParams<{ gameId: string }>()
  const navigate = useNavigate()
  const { unlockedLevels, completeLevel, recordSession, childId, name: childName, role } = useAuthStore()
  const effectiveChildId = childId || 'STU-1001'

  const [gameState, setGameState] = useState<'launch' | 'playing' | 'done'>('launch')
  const [stage, setStage] = useState<'intro' | 'active' | 'outro'>('intro')
  const [playMode, setPlayMode] = useState<'stream' | 'external'>('stream')
  const [viewMode, setViewMode] = useState<'fit' | 'fill'>('fit')
  const [launchError, setLaunchError] = useState<string | null>(null)
  const [evaluationStats, setEvaluationStats] = useState<EvaluationGameStats>({})
  const [streamStats, setStreamStats] = useState<{
    score: number
    streak: number
    status?: string
    fps?: number
    resolution?: string
  }>({
    score: 0,
    streak: 0,
    status: '',
    fps: 30,
    resolution: '1280x720 HD',
  })
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [streamKey, setStreamKey] = useState(0)
  const [iframeKey, setIframeKey] = useState(0)
  const [isReloading, setIsReloading] = useState(false)
  const [isStreamLoaded, setIsStreamLoaded] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [liveSpeech, setLiveSpeech] = useState<string>('')
  const [isListeningMic, setIsListeningMic] = useState<boolean>(false)
  const [assignments, setAssignments] = useState<any[]>([])
  const [isAssignmentLoaded, setIsAssignmentLoaded] = useState(false)
  const [clickRipples, setClickRipples] = useState<{ id: number; xPct: number; yPct: number }[]>([])
  const [scorePopKey, setScorePopKey] = useState(0)
  const { soundEnabled, calmMode } = useSensoryStore()
  const playerContainerRef = useRef<HTMLDivElement>(null)
  const lastSpokenRef = useRef<string>('')
  const lastScoreRef = useRef<number>(0)
  const lastStreakRef = useRef<number>(0)
  const lastSentSpeechRef = useRef<string>('')
  const speechTimeoutRef = useRef<number | null>(null)
  const interimDebounceRef = useRef<number | null>(null)

  const game = gameId ? getGameById(gameId) : undefined

  useEffect(() => {
    const studentTarget = childId || 'STU-1001'
    apiGetStudentAssignments(studentTarget)
      .then((data) => {
        if (Array.isArray(data)) {
          setAssignments(data)
        }
      })
      .finally(() => {
        setIsAssignmentLoaded(true)
      })
  }, [childId])

  const handleReload = async () => {
    if (!game) return
    setIsReloading(true)
    setIsStreamLoaded(false)
    try {
      await Promise.race([
        apiReloadGame(game.id, effectiveChildId),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000))
      ])
    } catch {
      // Reconnect
    } finally {
      setStreamKey(k => k + 1)
      setTimeout(() => setIsReloading(false), 500)
    }
  }

  // Auditory Guidance & Celebratory Chimes across all streamed games
  useEffect(() => {
    if (gameState !== 'playing' || !game) return

    if (game.id === 'emotion-mirror' && !isMuted && soundEnabled) {
      const targetEmotion = (evaluationStats as any)?.target_emotion
      if (targetEmotion && targetEmotion !== lastSpokenRef.current) {
        lastSpokenRef.current = targetEmotion
        const prompts: Record<string, string> = {
          Happy: 'Show me your biggest, brightest smile!',
          Surprised: 'Whoa! Show me your most surprised face!',
          Sad: 'Can you make a gentle sad face?',
          Angry: 'Grrr! Show me an angry face!',
        }
        const prompt = prompts[targetEmotion] || `Can you make a ${targetEmotion} face?`
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel()
          const utterance = new SpeechSynthesisUtterance(prompt)
          utterance.rate = 1.05
          utterance.pitch = 1.15
          window.speechSynthesis.speak(utterance)
        }
      }
    }

    if (streamStats.score > lastScoreRef.current) {
      setScorePopKey((k) => k + 1)
      if (!isMuted && soundEnabled) {
        if (streamStats.streak >= 3 && streamStats.streak > lastStreakRef.current && streamStats.streak % 3 === 0) {
          playStreakBonus()
        } else if (game.id === 'bubble-hunt') {
          playBubblePop()
        } else if (game.level >= 3 || game.id === 'pattern-trail') {
          playQuestStepSound()
        } else {
          playSuccessChime()
        }
      }
    }
    lastScoreRef.current = streamStats.score
    lastStreakRef.current = streamStats.streak
  }, [evaluationStats, streamStats.score, streamStats.streak, gameState, game, isMuted, soundEnabled])

  // High-frequency poll of stream stats while playing in-browser (350ms for snappy HUD & chimes)
  useEffect(() => {
    if (gameState !== 'playing' || playMode !== 'stream' || !game || game.id === 'shopping-adventure' || game.id === 'community-travel-simulator' || game.id === 'school-day-simulator') {
      return
    }

    const interval = setInterval(async () => {
      try {
        const stats = await apiStreamStatus(game.id, effectiveChildId)
        if (stats && stats.is_running) {
          const nextScore = stats.score ?? 0
          const nextStreak = stats.streak ?? 0
          const nextStatus = stats.status
          const nextFps = stats.fps ?? 30
          const nextRes = stats.resolution ?? '1280x720 HD'
          setStreamStats((prev) => {
            if (
              prev.score === nextScore &&
              prev.streak === nextStreak &&
              prev.status === nextStatus &&
              Math.abs((prev.fps ?? 0) - nextFps) < 0.8 &&
              prev.resolution === nextRes
            ) {
              return prev
            }
            return {
              score: nextScore,
              streak: nextStreak,
              status: nextStatus,
              fps: nextFps,
              resolution: nextRes,
            }
          })
          setEvaluationStats((prev) => {
            const prevRec = prev as unknown as Record<string, unknown>
            const nextRec = stats as unknown as Record<string, unknown>
            if (
              prevRec.score === nextRec.score &&
              prevRec.rounds_completed === nextRec.rounds_completed &&
              prevRec.streak === nextRec.streak &&
              Math.abs(Number(prevRec.duration ?? 0) - Number(nextRec.duration ?? 0)) < 1.0
            ) {
              return prev
            }
            return { ...prev, ...(stats as unknown as EvaluationGameStats) }
          })
        }
      } catch {
        // Stream not polling or backend busy
      }
    }, 450)

    return () => clearInterval(interval)
  }, [gameState, playMode, game, effectiveChildId])

  // Listen for Shopping Adventure, Community Travel & School Day postMessage events from embedded 3D iframes
  useEffect(() => {
    if (gameState !== 'playing' || !game || (game.id !== 'shopping-adventure' && game.id !== 'community-travel-simulator' && game.id !== 'school-day-simulator')) return

    const handleMessage = (e: MessageEvent) => {
      if (!e.data) return

      if (e.data.type === 'game:finish_now' && e.data.gameId === game.id) {
        if (e.data.metrics) {
          setEvaluationStats((prev) => ({ ...prev, ...e.data.metrics }))
        }
        handleOutroComplete()
        return
      }

      if (e.data.gameId === 'shopping-adventure' && e.data.type === 'game:completed') {
        const metrics = e.data.metrics || {}
        const dur = metrics.duration_seconds ?? metrics.duration ?? 60
        setEvaluationStats((prev) => ({
          ...prev,
          score: metrics.score ?? 95,
          duration: dur,
          items_collected: metrics.items_collected ?? 4,
          items_needed: metrics.items_needed ?? 4,
          duration_seconds: dur,
          accuracy_pct: metrics.accuracy_pct ?? 96,
          cashier_dialogue_ok: metrics.cashier_dialogue_ok,
          cashier_dialogue_total: metrics.cashier_dialogue_total,
          wrong_talk: metrics.wrong_talk ?? 0,
          hints_used: metrics.hints_used ?? 0,
          total_spent: metrics.total_spent,
          social_score: metrics.social_score,
          wrong_picks: metrics.wrong_picks ?? 0,
        }))
        handleFinish()
      } else if (e.data.gameId === 'community-travel-simulator' && e.data.type === 'game:completed') {
        const metrics = e.data.metrics || {}
        const dur = metrics.duration_seconds ?? e.data.duration ?? 65
        setEvaluationStats((prev) => ({
          ...prev,
          score: metrics.score ?? 100,
          duration: dur,
          destination: metrics.destination ?? 'Library',
          route_number: metrics.route_number ?? 12,
          fare_paid: metrics.fare_paid ?? 20,
          payment_method: metrics.payment_method ?? 'Card',
          completed_stages: metrics.completed_stages ?? 6,
          total_stages: 6,
          accuracy_pct: metrics.accuracy_pct ?? 100,
          incorrect_selections: metrics.incorrect_selections ?? 0,
          hints_used: metrics.hints_used ?? 0,
          duration_seconds: dur,
        }))
        handleFinish()
      } else if (e.data.gameId === 'school-day-simulator' && e.data.type === 'game:completed') {
        const metrics = e.data.metrics || {}
        const dur = metrics.duration_seconds ?? e.data.duration ?? 80
        setEvaluationStats((prev) => ({
          ...prev,
          score: metrics.score ?? 100,
          duration: dur,
          tasks_completed: metrics.tasks_completed ?? 8,
          total_tasks: 8,
          accuracy_pct: metrics.accuracy_pct ?? 100,
          incorrect_selections: metrics.incorrect_selections ?? 0,
          hints_used: metrics.hints_used ?? 0,
          duration_seconds: dur,
          social_rating: metrics.social_rating ?? 'Friendly & Cooperative Student',
        }))
        handleFinish()
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [gameState, game?.id])

  // Reset speech buffers and live transcription display on score or round advancement
  useEffect(() => {
    lastSentSpeechRef.current = ''
    setLiveSpeech('')
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current)
      speechTimeoutRef.current = null
    }
  }, [streamStats.score, streamStats.status, gameState])

  // Dual-Engine Browser Speech Recognition for Talk & Build, Describe the Scene & Object Quest
  useEffect(() => {
    if (gameState !== 'playing' || !game || (game.id !== 'talk-and-build' && game.id !== 'describe-the-scene' && game.id !== 'object-quest-see-say' && game.id !== 'object-quest-3' && game.id !== 'object-quest')) return

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      return
    }

    let recognition: any = null
    let active = true
    let restartTimer: any = null

    const initAndStart = () => {
      if (!active) return
      try {
        recognition = new SpeechRecognition()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.lang = 'en-US'

        const dispatchSpeech = (spoken: string) => {
          const clean = spoken.trim().toLowerCase()
          if (!clean || clean === lastSentSpeechRef.current) return
          lastSentSpeechRef.current = clean
          console.log('[SkillSpark Speech] Dispatching:', clean, 'for game:', game.id, 'child:', effectiveChildId)

          // Clear after 1.5s so child can say same or new word in next round
          window.setTimeout(() => {
            if (lastSentSpeechRef.current === clean) {
              lastSentSpeechRef.current = ''
            }
          }, 1500)

          apiGameSpeech(game.id, effectiveChildId, clean)
            .then((res) => {
              console.log('[SkillSpark Speech] Result:', res)
              if (res.stats) {
                setEvaluationStats((prev) => ({ ...prev, ...res.stats }))
                if (typeof res.stats.score === 'number') {
                  setStreamStats((prev) => ({
                    ...prev,
                    score: res.stats.score,
                    streak: res.stats.streak ?? prev.streak,
                  }))
                }
              }
            })
            .catch((err) => {
              console.warn('[SkillSpark Speech Error]:', err)
            })
        }

        recognition.onstart = () => {
          setIsListeningMic(true)
        }

        recognition.onresult = (event: any) => {
          let interim = ''
          let final = ''
          for (let i = event.resultIndex || 0; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript
            } else {
              interim += event.results[i][0].transcript
            }
          }

          const heard = (final || interim).trim()
          if (heard) {
            setLiveSpeech(heard)
            if (speechTimeoutRef.current) clearTimeout(speechTimeoutRef.current)
            speechTimeoutRef.current = window.setTimeout(() => {
              setLiveSpeech('')
            }, 1800)
          }

          if (final.trim()) {
            if (interimDebounceRef.current) clearTimeout(interimDebounceRef.current)
            dispatchSpeech(final)
          } else if (interim.trim()) {
            if (interimDebounceRef.current) clearTimeout(interimDebounceRef.current)
            interimDebounceRef.current = window.setTimeout(() => {
              dispatchSpeech(interim)
            }, 250)
          }
        }

        recognition.onerror = (e: any) => {
          if (e?.error === 'not-allowed') {
            setIsListeningMic(false)
          }
        }

        recognition.onend = () => {
          if (active) {
            restartTimer = setTimeout(() => {
              if (active) initAndStart()
            }, 150)
          } else {
            setIsListeningMic(false)
          }
        }

        recognition.start()
      } catch {
        // Recognition not permitted or microphone unavailable
      }
    }

    initAndStart()

    return () => {
      active = false
      if (restartTimer) clearTimeout(restartTimer)
      if (speechTimeoutRef.current) clearTimeout(speechTimeoutRef.current)
      if (interimDebounceRef.current) clearTimeout(interimDebounceRef.current)
      if (recognition) {
        try {
          recognition.abort()
        } catch { }
      }
      setIsListeningMic(false)
      setLiveSpeech('')
      lastSentSpeechRef.current = ''
    }
  }, [gameState, game, childId])

  if (!game) {
    return (
      <div className="min-h-screen bg-playground flex items-center justify-center p-6">
        <div className="fun-card-flat p-10 text-center max-w-md animate-bounceIn">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto mb-4 text-sky-600">
            <Compass className="w-8 h-8" />
          </div>
          <h2 className="font-[var(--font-fun)] font-bold text-2xl mb-2">Game Not Found!</h2>
          <p className="text-[var(--color-text-light)] text-sm mb-6">We couldn't find that game. It might not be ready yet!</p>
          <Link to="/kid/games" className="btn-fun btn-fun-md bg-ocean text-white shadow-lg no-underline inline-flex items-center gap-2">
            <Gamepad2 className="w-4 h-4" />
            <span>Back to Games</span>
          </Link>
        </div>
      </div>
    )
  }

  const levelInfo = LEVEL_INFO[game.level]
  const isPythonGame = game.runtime === 'python-launched'

  // Teacher-Assigned Quest checks: ONLY apply restrictions to student/kid logins!
  // Teachers (and parents previewing) can play ANY game with zero order or sequence restrictions!
  const isStudent = role === 'kid' || role === 'student'
  const thisAssignment = assignments.find(a => a.game_id === game.id)
  const isAssigned = assignments.length === 0 || !!thisAssignment
  const isUnlockedBySequence = !thisAssignment || thisAssignment.status === 'completed' || thisAssignment.is_unlocked === 1

  const activeAssignment = assignments.find(
    a => a.status !== 'completed' && (a.is_unlocked === 1 || a.is_unlocked === true)
  ) || assignments[0]
  const activeGame = activeAssignment ? getGameById(activeAssignment.game_id) : undefined

  // 1. If student and not assigned by teacher -> Hidden activity
  if (isStudent && isAssignmentLoaded && assignments.length > 0 && !isAssigned) {
    return (
      <div className="min-h-screen bg-playground flex items-center justify-center p-6">
        <div className="fun-card-flat p-10 text-center max-w-lg animate-bounceIn bg-white rounded-3xl shadow-xl border-3 border-amber-300 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
            <ShieldCheck className="w-9 h-9" />
          </div>
          <div className="inline-block px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 border border-amber-300">
            Personalized Quest Mode
          </div>
          <h2 className="font-[var(--font-fun)] font-bold text-2xl text-slate-800">Activity Hidden for Now</h2>
          <p className="text-slate-600 text-sm leading-relaxed">
            Your educator has designed a customized learning quest for you.
            <span className="font-bold text-slate-800"> "{game.name}"</span> is currently hidden to keep your learning path calm and focused.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {activeGame && (
              <Link to={`/kid/games/${activeGame.id}`} className="btn-fun bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold px-6 py-3 shadow-md no-underline inline-flex items-center gap-2">
                <Play className="w-4 h-4 fill-current" />
                <span>Play Active Mission ({activeGame.name})</span>
              </Link>
            )}
            <Link to="/kid" className="btn-fun bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-5 py-3 no-underline border border-slate-300 inline-flex items-center gap-2">
              <Home className="w-4 h-4" />
              <span>My Quest Path</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // 2. If student and assigned but sequence locked -> Locked screen
  if (isStudent && isAssignmentLoaded && assignments.length > 0 && !isUnlockedBySequence) {
    return (
      <div className="min-h-screen bg-playground flex items-center justify-center p-6">
        <div className="fun-card-flat p-10 text-center max-w-lg animate-bounceIn bg-white rounded-3xl shadow-xl border-3 border-blue-300 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto text-sky-600">
            <Lock className="w-8 h-8" />
          </div>
          <div className="inline-block px-3 py-1 rounded-full text-xs font-black bg-blue-100 text-blue-900 border border-blue-300">
            Step #{thisAssignment?.sequence_order} Locked
          </div>
          <h2 className="font-[var(--font-fun)] font-bold text-2xl text-slate-800">Step Locked in Sequence!</h2>
          <p className="text-slate-600 text-sm leading-relaxed">
            Please complete your previous step first before unlocking <span className="font-bold text-slate-800">"{game.name}"</span>.
            Step-by-step progress ensures your skills grow steadily!
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {activeGame && (
              <Link to={`/kid/games/${activeGame.id}`} className="btn-fun bg-blue-600 hover:bg-blue-700 text-white font-extrabold px-6 py-3 shadow-md no-underline inline-flex items-center gap-2">
                <Play className="w-4 h-4 fill-current" />
                <span>Play Current Step ({activeGame.name})</span>
              </Link>
            )}
            <Link to="/kid" className="btn-fun bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-5 py-3 no-underline border border-slate-300 inline-flex items-center gap-2">
              <Home className="w-4 h-4" />
              <span>Back to Quest Path</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const handleStartInBrowser = () => {
    playGameLaunchSound(game.level)
    setLaunchError(null)
    setPlayMode('stream')
    setStage('intro')
    setGameState('playing')
  }

  const handleStartExternal = async () => {
    playTapSound()
    setLaunchError(null)
    setPlayMode('external')
    try {
      const result = await apiLaunchGame(game.id, effectiveChildId)
      if (result.success) {
        setGameState('playing')
      } else {
        setLaunchError(result.error || 'Could not launch game')
        setGameState('playing')
      }
    } catch {
      setGameState('playing')
    }
  }

  const handleFinish = () => {
    // If playing in stream, show the themed celebratory outro
    if (playMode === 'stream') {
      setStage('outro')
    } else {
      handleOutroComplete()
    }
  }

  const handleOutroComplete = async () => {
    let finalStats: EvaluationGameStats = {
      score: streamStats.score,
      streak: streamStats.streak,
      ...evaluationStats,
    }

    // Stop active stream or process and retrieve final evaluation stats with timeout safety
    try {
      const stopPromise = apiStopGame(game.id, effectiveChildId)
      const timeoutPromise = new Promise<{ success: boolean; stats?: any }>((resolve) =>
        setTimeout(() => resolve({ success: true, stats: {} }), 1200)
      )
      const stopRes = await Promise.race([stopPromise, timeoutPromise])
      if (stopRes && stopRes.stats) {
        finalStats = { ...finalStats, ...stopRes.stats }
      }
    } catch {
      /* ok */
    }

    setEvaluationStats(finalStats)
    recordSession(game.id, 5)
    completeLevel(game.level)
    setStage('active')
    setGameState('done')

    // Update backend student model (non-blocking)
    try {
      const finalScore = finalStats.score || finalStats.bubbles_popped || finalStats.stars_caught || finalStats.patterns_completed || 10
      await apiUpdateStudentModel(effectiveChildId, {
        game_id: game.id,
        metrics: { score: finalScore, completion_pct: 100, status: 'completed', ...finalStats },
        difficulty: 'easy',
      })
    } catch {
      // Backend busy
    }

    // Complete assignment in database so next sequential game unlocks
    const matchingAsg = assignments.find(a => a.game_id === game.id)
    if (matchingAsg && matchingAsg.status !== 'completed') {
      try {
        await apiCompleteAssignment(matchingAsg.id)
      } catch (err) {
        console.error('Error completing assignment:', err)
      }
    }
  }

  const handleStreamClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const xPct = (e.clientX - rect.left) / rect.width
    const yPct = (e.clientY - rect.top) / rect.height
    if (!isMuted && soundEnabled) {
      playTapSound()
    }
    const rippleId = Date.now() + Math.random()
    setClickRipples((prev) => [...prev.slice(-4), { id: rippleId, xPct: xPct * 100, yPct: yPct * 100 }])
    setTimeout(() => {
      setClickRipples((prev) => prev.filter((r) => r.id !== rippleId))
    }, 480)
    apiGameClick(game.id, effectiveChildId, xPct, yPct)
      .then((res) => {
        if (res.stats) {
          setStreamStats((prev) => ({
            score: res.stats.score ?? prev.score,
            streak: res.stats.streak ?? prev.streak,
            status: res.stats.status ?? prev.status,
            fps: res.stats.fps ?? prev.fps,
            resolution: res.stats.resolution ?? prev.resolution,
          }))
        }
      })
      .catch(() => { })
  }

  const toggleFullscreen = () => {
    if (!playerContainerRef.current) return
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen().catch(() => { })
      setIsFullscreen(true)
    } else {
      document.exitFullscreen().catch(() => { })
      setIsFullscreen(false)
    }
  }

  // ─── Playing: Embedded 3D Games (Shopping Adventure, Community Travel & School Day Simulator) ──
  if (gameState === 'playing' && (game.id === 'shopping-adventure' || game.id === 'community-travel-simulator' || game.id === 'school-day-simulator' || game.runtime === 'web-embedded')) {
    const isSchool = game.id === 'school-day-simulator'
    const isTravel = game.id === 'community-travel-simulator'
    const iframeSrc = isSchool
      ? '/games/school-day-simulator/index.html'
      : isTravel
        ? '/games/community-travel-simulator/index.html'
        : '/games/shopping-adventure/index.html'
    const badgeLabel = isSchool
      ? 'Level 5 3D School Campus'
      : isTravel
        ? 'Level 5 3D Community Bus'
        : 'Level 5 3D Supermarket'

    return (
      <div className="fixed inset-0 bg-[#F7FAFF] hero-mesh-bg z-50 flex flex-col select-none">
        <div className="relative h-14 bg-white/92 backdrop-blur-xl border-b border-slate-200/80 px-6 flex items-center justify-between z-50 shadow-sm">
          <div
            className="absolute top-0 left-0 right-0 h-[3px]"
            style={{ background: `linear-gradient(90deg, ${levelInfo.color}, #1CB0F6, #58CC02)` }}
          />
          <div className="flex items-center gap-3">
            <QuestGlyph gameId={game.id} size="sm" />
            <span className="text-slate-900 font-[var(--font-fun)] font-bold text-base">
              {game.name}
            </span>
            <span className="badge-fun bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs">
              {badgeLabel}
            </span>
            <span className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-bold">
              WASD / Arrows + Drag to Look • E / Click to Interact
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                playTapSound()
                setIframeKey((k) => k + 1)
              }}
              className="glass-btn-3d glass-btn-blue text-xs px-3 py-2 flex items-center gap-1.5 cursor-pointer"
              title="Restart 3D simulation"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart 3D</span>
            </button>
            <button
              onClick={() => {
                playTapSound()
                setIsPaused(true)
              }}
              className="glass-btn-3d glass-btn-amber text-xs px-3.5 py-2 flex items-center gap-1.5 cursor-pointer"
              title="Take a sensory pause"
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Take a Break</span>
            </button>
            <button
              onClick={() => {
                playTapSound()
                handleFinish()
              }}
              className="glass-btn-3d glass-btn-green text-xs px-4 py-2 flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>I&apos;m Done!</span>
            </button>
            <button
              onClick={async () => {
                playTapSound()
                try { await apiStopGame(game.id, effectiveChildId) } catch { }
                if (role === 'teacher') {
                  navigate('/teacher')
                } else {
                  setGameState('launch')
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-500/90 hover:bg-rose-500 border border-rose-300/40 text-xs text-white font-bold shadow-md transition-colors cursor-pointer inline-flex items-center gap-1"
              title="Exit Game"
            >
              <X className="w-3.5 h-3.5" />
              <span>{role === 'teacher' ? 'Exit Test' : 'Exit'}</span>
            </button>
          </div>
        </div>
        <iframe
          key={iframeKey}
          src={iframeSrc}
          className="flex-1 w-full border-none bg-[#F7FAFF]"
          title={game.name}
          allow="autoplay; camera; microphone"
          sandbox="allow-scripts allow-same-origin"
        />

        {/* Themed Game Outro Experience for 3D Embedded Games */}
        {stage === 'outro' && (
          <GameIntroOutro
            gameId={game.id}
            gameTitle={game.name}
            gameIcon={game.icon}
            type="outro"
            childName={childName || 'Champion'}
            onComplete={handleOutroComplete}
            onSkip={handleOutroComplete}
          />
        )}

        {/* Sensory Break Modal for 3D Embedded Games */}
        {isPaused && (
          <div className="fixed inset-0 z-[100] bg-white/75 backdrop-blur-md flex items-center justify-center p-6 animate-fadeIn">
            <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-2xl border-4 border-teal-300 animate-bounceIn space-y-5">
              <div className="w-24 h-24 mx-auto rounded-full bg-teal-50 border-4 border-teal-200 flex items-center justify-center text-teal-600 animate-pulse">
                <Wind className="w-11 h-11" />
              </div>
              <div>
                <h2 className="text-2xl font-black font-[var(--font-fun)] text-slate-800 flex items-center justify-center gap-2">
                  <span>Sensory Break Time</span>
                  <CalmLeafIcon size={22} />
                </h2>
                <p className="text-sm font-semibold text-teal-700 mt-1">
                  Take all the time you need. There is no rush!
                </p>
              </div>
              <div className="p-4 bg-teal-50 rounded-2xl border border-teal-100 flex flex-col items-center">
                <div className="w-12 h-12 rounded-full bg-teal-300/60 animate-ping mb-2" style={{ animationDuration: '3s' }} />
                <span className="text-xs font-bold text-teal-800">Breathe in slowly... and breathe out gently</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Drink some water, stretch your fingers, or just look away from the screen for a moment.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  onClick={() => {
                    playTapSound()
                    setIsPaused(false)
                  }}
                  className="btn-3d btn-3d-teal flex-1 py-3 text-sm text-white font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Ready to Play!</span>
                </button>
                <button
                  onClick={() => {
                    playTapSound()
                    setIsPaused(false)
                    handleFinish()
                  }}
                  className="btn-3d btn-3d-amber flex-1 py-3 text-amber-950 font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <XpStarEmblem size={15} />
                  <span>Save &amp; Finish</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ─── Playing: In-Browser Stream (SAME WINDOW, SAME SCREEN) ──
  if (gameState === 'playing' && playMode === 'stream') {
    const streamUrl = `${getGameStreamUrl(game.id, effectiveChildId)}${streamKey ? `&_k=${streamKey}` : ''}`

    return (
      <div ref={playerContainerRef} className="fixed inset-0 bg-[#F7FAFF] hero-mesh-bg z-50 flex flex-col select-none">
        {/* Top Control Bar */}
        <header className="relative z-20 h-16 px-6 bg-white/92 backdrop-blur-xl border-b border-slate-200/80 flex items-center justify-between text-slate-900 shadow-sm">
          <div
            className="absolute top-0 left-0 right-0 h-[3px]"
            style={{ background: `linear-gradient(90deg, ${levelInfo.color}, #1CB0F6, #58CC02)` }}
          />
          <div className="flex items-center gap-3">
            <QuestGlyph gameId={game.id} size="md" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-[var(--font-fun)] font-extrabold text-lg leading-tight tracking-wide text-slate-900">{game.name}</h2>
                <span className="badge-fun text-xs text-white" style={{ backgroundColor: levelInfo.color }}>
                  Level {game.level}
                </span>
              </div>
              <span className="text-xs text-sky-600 font-semibold">{levelInfo.name} • Live in this Window</span>
            </div>
          </div>

          {/* Real-time Game HUD */}
          <div className="flex items-center gap-2.5">
            <div
              key={scorePopKey}
              className="flex items-center gap-2 bg-emerald-50 border-2 border-emerald-300 px-3.5 py-1.5 rounded-2xl text-emerald-800 font-bold text-sm shadow-sm animate-bounceIn"
            >
              <XpStarEmblem size={18} />
              <span>Score:</span>
              <span className="text-emerald-950 text-base font-extrabold">{streamStats.score}</span>
            </div>
            {streamStats.streak > 1 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-amber-50 border border-amber-300 px-3 py-1.5 rounded-2xl text-amber-800 font-bold text-xs animate-pulse">
                <Flame className="w-3.5 h-3.5 text-[#FF9600] fill-[#FF9600]" />
                <span>x{streamStats.streak} Streak!</span>
              </div>
            )}
            <div className="hidden md:flex items-center gap-1.5 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-2xl text-sky-800 font-semibold text-xs shadow-xs">
              <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 fill-current" /> {streamStats.fps || 30} FPS
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-sky-700">{streamStats.resolution || '720p HD'}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                playFilterSelectSound()
                setIsMuted(m => !m)
              }}
              className={`btn-3d text-xs px-3.5 py-2 flex items-center gap-1.5 ${isMuted ? 'btn-3d-slate text-slate-500' : 'btn-3d-blue text-white'
                }`}
              title={isMuted ? 'Unmute game sounds & voice' : 'Mute game sounds & voice'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{isMuted ? 'Muted' : 'SFX ON'}</span>
            </button>
            <button
              onClick={() => {
                playFilterSelectSound()
                handleReload()
              }}
              disabled={isReloading}
              className="btn-3d btn-3d-amber text-xs px-3.5 py-2 text-amber-950 flex items-center gap-1.5"
              title="Reload game engine and camera"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReloading ? 'animate-spin' : ''}`} />
              <span>{isReloading ? 'Reloading...' : 'Reload'}</span>
            </button>
            <button
              onClick={() => {
                playFilterSelectSound()
                setViewMode(v => v === 'fill' ? 'fit' : 'fill')
              }}
              className="btn-3d btn-3d-slate text-xs px-3.5 py-2 text-slate-700 flex items-center gap-1.5"
              title="Toggle Fit or Fill screen size"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{viewMode === 'fill' ? 'Fit (16:9)' : 'Fill Screen'}</span>
            </button>
            <button
              onClick={() => {
                playTapSound()
                setIsPaused(true)
              }}
              className="btn-3d btn-3d-teal text-xs px-3.5 py-2 text-white flex items-center gap-1.5"
              title="Take a sensory pause"
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Take a Break</span>
            </button>
            <button
              onClick={() => {
                playFilterSelectSound()
                toggleFullscreen()
              }}
              className="btn-3d btn-3d-slate text-xs px-3 py-2 text-slate-700 flex items-center gap-1.5"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Normal' : 'Fullscreen'}</span>
            </button>
            <button
              onClick={() => {
                playTapSound()
                handleFinish()
              }}
              className="btn-3d btn-3d-green text-sm px-5 py-2 text-white flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>I&apos;m Done!</span>
            </button>
            <button
              onClick={async () => {
                playTapSound()
                try { await apiStopGame(game.id, effectiveChildId) } catch { }
                if (role === 'teacher') {
                  navigate('/teacher')
                } else {
                  setGameState('launch')
                }
              }}
              className="btn-3d btn-3d-rose text-xs px-3.5 py-2 text-white font-black inline-flex items-center gap-1"
              title={role === 'teacher' ? 'Exit test to Teacher Dashboard' : 'Exit to menu'}
            >
              <X className="w-3.5 h-3.5" />
              {role === 'teacher' && <span>Exit Test</span>}
            </button>
          </div>
        </header>

        {/* TEACCH Visual Schedule Strip */}
        <div className="bg-white/85 backdrop-blur border-b border-slate-200/80 px-6 py-2 flex items-center justify-between text-xs font-bold text-slate-600">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase font-black tracking-widest text-slate-400">Activity Schedule:</span>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> 1. Warm-Up &amp; Mic Ready
              </span>
              <span className="text-slate-300 font-black">→</span>
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-300 text-[11px] font-black animate-pulse shadow-xs">
                <Target className="w-3.5 h-3.5 text-[#1CB0F6]" /> 2. Active Quest Play
              </span>
              <span className="text-slate-300 font-black">→</span>
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[11px]">
                <XpStarEmblem size={13} /> 3. Star Celebration
              </span>
            </div>
          </div>
          <span className="text-[11px] text-slate-500 hidden lg:inline">
            Tap <strong className="text-emerald-700">&quot;I&apos;m Done!&quot;</strong> whenever you want to finish and collect your stars!
          </span>
        </div>

        {/* Live Game Stream Area — Bright Frosted Daylight Stage Around 16:9 Canvas */}
        <div className="flex-1 relative bg-[#F7FAFF] hero-mesh-bg flex items-center justify-center p-2 sm:p-4 overflow-hidden w-full h-full">
          <div className="p-2 sm:p-2.5 rounded-[2rem] bg-white/80 backdrop-blur-xl border-2 border-white shadow-[0_28px_70px_-18px_rgba(28,176,246,0.22)] flex items-center justify-center max-w-[calc((100vh-4.5rem)*16/9)] max-h-[calc(100vh-4.5rem)] w-full">
            <div className="relative aspect-[16/9] w-full bg-white rounded-2xl overflow-hidden flex items-center justify-center group">
            <img
              src={streamUrl}
              alt={`${game.name} live camera stream`}
              onClick={handleStreamClick}
              onLoad={() => setIsStreamLoaded(true)}
              onError={() => {
                setIsStreamLoaded(false)
                setTimeout(() => setStreamKey(k => k + 1), 2000)
              }}
              className={`w-full h-full select-none cursor-crosshair block transition-all duration-300 ${viewMode === 'fill' ? 'object-cover' : 'object-contain'
                }`}
            />

            {/* Tactile Click Ripple Feedback Overlays */}
            {clickRipples.map((r) => (
              <div
                key={r.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
                style={{ left: `${r.xPct}%`, top: `${r.yPct}%` }}
              >
                <span className="block w-14 h-14 rounded-full border-4 border-amber-300 bg-emerald-400/30 animate-ping" />
                <span className="absolute inset-3 rounded-full bg-white/80 shadow-lg" />
              </div>
            ))}

            {/* Connecting / Loading Feedback Overlay */}
            {!isStreamLoaded && stage === 'active' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/92 backdrop-blur-md z-10 pointer-events-none">
                <div className="w-14 h-14 border-4 border-[#1CB0F6] border-t-transparent rounded-full animate-spin mb-4"></div>
                <p className="text-slate-900 font-[var(--font-fun)] font-bold text-lg animate-pulse">
                  Starting {game.name}...
                </p>
                <p className="text-sky-600 text-xs mt-1 font-semibold">Connecting camera &amp; high-FPS video stream</p>
              </div>
            )}

            {/* Level 1 Themed Game Intro & Outro Experience */}
            {stage === 'intro' && (
              <GameIntroOutro
                gameId={game.id}
                gameTitle={game.name}
                gameIcon={game.icon}
                type="intro"
                childName={childName || 'Champion'}
                onComplete={() => setStage('active')}
                onSkip={() => setStage('active')}
              />
            )}

            {stage === 'outro' && (
              <GameIntroOutro
                gameId={game.id}
                gameTitle={game.name}
                gameIcon={game.icon}
                type="outro"
                childName={childName || 'Champion'}
                onComplete={handleOutroComplete}
                onSkip={handleOutroComplete}
              />
            )}

            {/* In-stream interaction banner */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-2xl px-6 py-2.5 rounded-full border border-white ring-1 ring-slate-200/80 text-slate-800 text-xs font-bold flex items-center gap-3 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.18)] pointer-events-auto">
              <span className="flex items-center gap-2 text-emerald-700 font-black">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
                <span>30+ FPS HD Hardware Stream</span>
              </span>
              <span className="text-slate-300">•</span>
              <div className="flex items-center gap-2 text-slate-700">
                {liveSpeech && (
                  <span className="flex items-center gap-1 text-amber-300 animate-pulse">
                    <span className="inline-block w-1.5 h-3 bg-amber-400 rounded-full animate-bounce" />
                    <span className="inline-block w-1.5 h-4 bg-amber-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                    <span className="inline-block w-1.5 h-2 bg-amber-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                  </span>
                )}
                <span>
                  {game.id === 'emotion-mirror'
                      ? 'Mirror the face (or tap top-right card) to unlock magical AR props!'
                      : game.id === 'body-says-it'
                          ? 'Watch body clues & hold 1–4 fingers (or tap an option card)!'
                          : game.id === 'object-quest'
                            ? liveSpeech
                              ? `Hearing: "${liveSpeech}"`
                              : isListeningMic
                                  ? 'Mic Active • Hold object or tap Scan to discover everyday items!'
                                  : 'Show object to camera, tap Scan, or speak/tap the matching card!'
                            : game.id === 'talk-and-build'
                              ? liveSpeech
                                ? `Hearing: "${liveSpeech}"`
                                : isListeningMic
                                  ? 'Mic Active • Speak aloud or tap a candy button!'
                                  : 'Talk to Nutmeg the Squirrel or tap your answers!'
                              : game.id === 'describe-the-scene'
                                ? liveSpeech
                                  ? `Hearing: "${liveSpeech}"`
                                  : isListeningMic
                                    ? 'Mic Active • Describe what you see in the video or tap a card!'
                                    : 'Watch the scene and describe it aloud or tap a starter card!'
                                : game.id === 'object-quest-see-say' || game.id === 'object-quest-3'
                                  ? liveSpeech
                                    ? `Hearing: "${liveSpeech}"`
                                    : isListeningMic
                                      ? "Mic Active • Say the object's name or tap a candy card!"
                                      : "Look at the video and say what you see, or tap a candy card!"
                                  : game.id === 'look-point-share' || game.id.includes('point')
                                    ? (evaluationStats as any)?.target_animal
                                      ? `Point to the ${String((evaluationStats as any).target_animal).toUpperCase()}!`
                                      : 'Point with your index finger at the animal, or tap it on screen!'
                                    : game.id === 'my-turn-your-turn' || game.id.includes('turn')
                                      ? (evaluationStats as any)?.turn_state === 'green'
                                        ? 'GREEN LIGHT! RAISE YOUR HAND OR TAP NOW!'
                                        : (evaluationStats as any)?.turn_state === 'red'
                                          ? 'RED LIGHT! Keep still and wait for GREEN!'
                                          : 'Watch the signal light and take turns!'
                                      : game.id === 'copy-my-move' || game.id.includes('copy') || game.id.includes('echo')
                                        ? (evaluationStats as any)?.current_gesture
                                          ? `Do this: ${String((evaluationStats as any).current_gesture)} (or tap Practice / Skip)!`
                                          : 'Mirror the pose in front of the camera or tap Practice!'
                                        : game.id === 'follow-the-star'
                                          ? 'Keep your nose reticle (or tap) on the glowing Starlight!'
                                          : game.id === 'pattern-trail'
                                            ? 'Follow the glowing firefly orb along the path or tap to advance!'
                                            : 'Pinch thumb + index (or tap) — every 5th balloon is a Golden Star!'}
                </span>
              </div>
              <span className="text-slate-300">•</span>
              <button
                onClick={() => setViewMode(v => v === 'fill' ? 'fit' : 'fill')}
                className="px-2.5 py-0.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md text-sky-700 transition-colors cursor-pointer text-xs font-semibold"
              >
                {viewMode === 'fill' ? 'Fit Aspect' : 'Fill Viewport'}
              </button>
            </div>
            </div>
          </div>
        </div>

        {/* Sensory Break Modal for Stream */}
        {isPaused && (
          <div className="fixed inset-0 z-[100] bg-white/75 backdrop-blur-md flex items-center justify-center p-6 animate-fadeIn">
            <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-2xl border-4 border-teal-300 animate-bounceIn space-y-5">
              <div className="w-24 h-24 mx-auto rounded-full bg-teal-50 border-4 border-teal-200 flex items-center justify-center text-teal-600 animate-pulse">
                <Wind className="w-11 h-11" />
              </div>
              <div>
                <h2 className="text-2xl font-black font-[var(--font-fun)] text-slate-800 flex items-center justify-center gap-2">
                  <span>Sensory Break Time</span>
                  <CalmLeafIcon size={22} />
                </h2>
                <p className="text-sm font-semibold text-teal-700 mt-1">
                  Take all the time you need. There is no rush!
                </p>
              </div>
              <div className="p-4 bg-teal-50 rounded-2xl border border-teal-100 flex flex-col items-center">
                <div className="w-12 h-12 rounded-full bg-teal-300/60 animate-ping mb-2" style={{ animationDuration: '3s' }} />
                <span className="text-xs font-bold text-teal-800">Breathe in slowly... and breathe out gently</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Drink some water, stretch your fingers, or just look away from the screen for a moment.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  onClick={() => {
                    playTapSound()
                    setIsPaused(false)
                  }}
                  className="btn-3d btn-3d-teal flex-1 py-3 text-sm text-white font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Ready to Play!</span>
                </button>
                <button
                  onClick={() => {
                    playTapSound()
                    setIsPaused(false)
                    handleFinish()
                  }}
                  className="btn-3d btn-3d-amber flex-1 py-3 text-amber-950 font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <XpStarEmblem size={15} />
                  <span>Save &amp; Finish</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ─── Playing: External Desktop Window (Fallback) ─────────
  if (gameState === 'playing' && playMode === 'external') {
    return (
      <div className="min-h-screen bg-playground flex items-center justify-center p-6">
        <div className="duo-card p-10 text-center max-w-lg animate-fadeInUp">
          <div className="mx-auto mb-6 flex justify-center">
            <QuestGlyph gameId={game.id} size="xl" />
          </div>
          <h2 className="font-[var(--font-fun)] font-bold text-2xl mb-3">{game.name}</h2>
          {launchError ? (
            <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-800 px-5 py-3 rounded-2xl text-sm font-bold mb-6">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Note: {launchError}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-700 px-5 py-3 rounded-2xl text-sm font-bold mb-6 animate-pulse-ring">
              <Monitor className="w-4 h-4 shrink-0" />
              <span>Your game is open in another desktop window!</span>
            </div>
          )}
          <p className="text-[var(--color-text-light)] text-sm mb-8">
            Play the game in the other window. When you&apos;re done, press <strong>Q</strong> in the game window or click the button below.
          </p>
          <div className="flex flex-col gap-3">
            <button onClick={() => { playTapSound(); handleFinish() }} className="btn-3d btn-3d-green py-3.5 text-base text-white cursor-pointer inline-flex items-center justify-center gap-2">
              <CheckCircle2 className="w-5 h-5" />
              <span>I&apos;m Done!</span>
            </button>
            <button
              onClick={() => { playTapSound(); setPlayMode('stream') }}
              className="btn-3d btn-3d-blue py-3 text-sm text-white cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Monitor className="w-4 h-4" />
              <span>Switch to In-Browser Screen</span>
            </button>
            <Link to="/kid/games" onClick={() => playTapSound()} className="text-[var(--color-text-light)] text-sm font-bold hover:text-[var(--color-text)] transition-colors no-underline">
              ← Back to Games
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // ─── Done: Bright Daylight Evaluation Card ─────────
  if (gameState === 'done') {
    return (
      <div className="min-h-screen bg-[#F7FAFF] hero-mesh-bg flex items-center justify-center p-4 sm:p-6 transition-colors duration-700">
        <EvaluationGameCard
          game={game}
          levelInfo={levelInfo}
          stats={evaluationStats}
          childName={childName || 'Champion'}
          onPlayAgain={() => {
            setStreamStats({
              score: 0,
              streak: 0,
              status: '',
              fps: 30,
              resolution: '1280x720 HD',
            })
            setEvaluationStats({})
            setIframeKey((k) => k + 1)
            setStage('intro')
            setPlayMode('stream')
            setGameState('playing')
          }}
        />
      </div>
    )
  }

  // ─── Launch Page ──────────────────────────────────────
  return (
    <div className="min-h-screen hero-mesh-bg relative overflow-x-hidden">
      <AmbientAuroraBg />

      <header className="sticky top-0 z-50 px-4 sm:px-6 pt-3">
        <div className="max-w-4xl mx-auto glass-surface px-4 sm:px-5 h-14 flex items-center justify-between gap-3">
          {role === 'teacher' ? (
            <Link
              to="/teacher"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl glass-pill hover:bg-white no-underline text-indigo-700 font-bold text-xs sm:text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Educator Console</span>
            </Link>
          ) : (
            <Link
              to="/kid/games"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl glass-pill hover:bg-white no-underline text-slate-700 font-bold text-xs sm:text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All Quests</span>
            </Link>
          )}

          {role === 'teacher' ? (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/12 text-indigo-800 border border-indigo-300/60 inline-flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
              <span>Teacher Preview Mode</span>
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full text-xs font-bold glass-pill text-slate-600">
              Level {game.level} • {levelInfo.name}
            </span>
          )}
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-10 relative z-10">
        {role === 'teacher' && (
          <div className="mb-6 p-4 rounded-2xl glass-surface border border-indigo-200/80 text-indigo-950 text-xs animate-fadeInUp flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-300/60 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-indigo-600" />
            </div>
            <div className="space-y-0.5">
              <div className="font-[var(--font-display)] font-bold text-sm text-indigo-950">Educator Test Sandbox</div>
              <p className="text-indigo-700 leading-relaxed">
                Previewing <strong>{game.name}</strong> (Level {game.level}). Camera tracking, voice recognition, and interactive controls run live.
              </p>
            </div>
          </div>
        )}

        {/* Game Header Card */}
        {game.level >= 1 && game.level <= 5 ? (() => {
          const cardTheme = getPremiumCardTheme(game.id, game.level, false, role === 'teacher')
          return (
            <TiltCard3D intensity={3} glowColor={cardTheme.glowColor} className="mb-6 animate-fadeInUp overflow-hidden">
              {/* Rich Illustrated Scene Header */}
              <div className="relative h-36 sm:h-40 overflow-hidden" style={{ background: cardTheme.bannerBg }}>
                <div className="absolute inset-0">
                  <PremiumSceneArtwork gameId={game.id} calmMode={calmMode} />
                </div>
                <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />
                <div className="relative z-10 flex items-center justify-between px-5 pt-4 gap-2">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border backdrop-blur-md ${cardTheme.pillText}`}>
                    Level {game.level} • {levelInfo.name}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-300/95 text-amber-950 border border-white/70 shadow-xs inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-800" />
                    <span>{cardTheme.skillBadge}</span>
                  </span>
                </div>
              </div>

              <div className="px-6 sm:px-8 pb-7 pt-0 text-center relative z-10">
                <div className="flex items-center justify-center gap-3 -mt-14 mb-3">
                  <div className="drop-shadow-md">
                    <Suspense fallback={<NutmegMascot mood="excited" size="md" />}>
                      <Nutmeg3D sizePx={104} action="cheer" />
                    </Suspense>
                  </div>
                  <div className="animate-float shadow-xl rounded-3xl border-4 border-white/95">
                    <QuestGlyph gameId={game.id} size="xl" />
                  </div>
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold mb-2 font-[var(--font-display)] text-slate-900 tracking-tight">
                  {game.name}
                </h1>
                <p className="text-slate-600 text-sm leading-relaxed max-w-md mx-auto font-medium mb-5">
                  {game.description}
                </p>
                <div className="inline-flex flex-wrap items-center justify-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${cardTheme.skillBadgeClass}`}>
                    <Target className="w-3.5 h-3.5 shrink-0" />
                    <span>{cardTheme.goalText}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/12 text-emerald-900 border border-emerald-300/60">
                    <Hand className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    <span>{cardTheme.playHint}</span>
                  </span>
                </div>
              </div>
            </TiltCard3D>
          )
        })() : (
          <div className="glass-surface-elevated p-8 sm:p-10 text-center mb-6 animate-fadeInUp relative overflow-hidden">
            <div className="flex items-center justify-center gap-4 mb-5">
              <NutmegMascot mood="excited" size="md" />
              <div className="animate-float">
                <QuestGlyph gameId={game.id} size="xl" />
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 mb-3">
              <span className="badge-fun text-white shadow-xs" style={{ backgroundColor: levelInfo.color }}>
                Level {game.level}
              </span>
              <span className="badge-fun bg-slate-100 text-slate-600">{levelInfo.name}</span>
            </div>
            <h1 className="text-3xl font-bold mb-2 font-[var(--font-display)] text-slate-900">{game.name}</h1>
            <p className="text-slate-600 text-sm leading-relaxed max-w-sm mx-auto font-medium">{game.description}</p>
          </div>
        )}

        {/* Essential Setup Checklist */}
        <div data-guide="what-needed" className="glass-surface-elevated p-5 sm:p-6 mb-6 animate-fadeInUp" style={{ animationDelay: '0.08s' }}>
          <h3 className="font-[var(--font-display)] font-bold text-xs mb-3.5 text-slate-500 uppercase tracking-wider">
            Quick Setup Check
          </h3>
          <div className="grid gap-2.5">
            {game.needs.camera && (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-sky-500/10 border border-sky-200/80">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-xs shrink-0">
                  <Camera className="w-4 h-4 text-sky-600" />
                </div>
                <div>
                  <div className="font-bold text-sm text-sky-950">Camera Ready</div>
                  <div className="text-xs text-sky-700 font-medium">Tracks gentle hand or face movement in this window</div>
                </div>
              </div>
            )}
            {game.needs.microphone && (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-violet-500/10 border border-violet-200/80">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-xs shrink-0">
                  <Mic className="w-4 h-4 text-violet-600" />
                </div>
                <div>
                  <div className="font-bold text-sm text-violet-950">Microphone Ready</div>
                  <div className="text-xs text-violet-700 font-medium">Listens for calm spoken words and phrases</div>
                </div>
              </div>
            )}
            {game.needs.webgl && (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-200/80">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-xs shrink-0">
                  <Box className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <div className="font-bold text-sm text-amber-950">3D Scene</div>
                  <div className="text-xs text-amber-700 font-medium">Runs smoothly right inside your browser</div>
                </div>
              </div>
            )}
            {!game.needs.camera && !game.needs.microphone && !game.needs.webgl && (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-200/80">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-xs shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <div className="font-bold text-sm text-emerald-950">No Extra Hardware Needed</div>
                  <div className="text-xs text-emerald-700 font-medium">Play with mouse, touchscreen, or keyboard</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Start Button (In-Browser, Same Screen) */}
        <button
          data-guide="play-now"
          onClick={handleStartInBrowser}
          className="glass-btn-3d glass-btn-green w-full py-4 text-lg font-bold rounded-2xl animate-fadeInUp flex items-center justify-center gap-2.5 mb-3 cursor-pointer"
          style={{ animationDelay: '0.16s' }}
        >
          <Play className="w-5 h-5 fill-current" />
          <span>Play Now</span>
        </button>

        {/* Optional External Window Launch */}
        {isPythonGame && (
          <div className="text-center">
            <button
              onClick={handleStartExternal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl glass-pill hover:bg-white text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Open in desktop window instead</span>
            </button>
          </div>
        )}
      </div>

                  {role !== 'teacher' && (
                    <SquirrelGuideCompanion
                      studentName={(childName || 'friend').split(' ')[0]}
                      guideTargets={[
                        {
                          id: 'play-now',
                          selector: '[data-guide="play-now"]',
                          label: `Start ${game.name}`,
                          message: `Ready to play? Click the green "Play Now" button right above!`,
                          icon: <QuestGlyph gameId={game.id} size="sm" framed={false} className="!w-4 !h-4" />,
                        },
                        {
                          id: 'what-needed',
                          selector: '[data-guide="what-needed"]',
                          label: 'Checklist',
                          message: `Check what tools help with this activity—or tap with your mouse or touchscreen anytime!`,
                          icon: <ClipboardList className="w-3.5 h-3.5 text-sky-600" />,
                        },
                      ]}
                    />
                  )}
                </div>
              )
            }
