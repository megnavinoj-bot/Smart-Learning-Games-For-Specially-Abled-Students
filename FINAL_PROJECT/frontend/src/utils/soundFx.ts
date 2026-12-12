import { useSensoryStore } from '../store/sensoryStore'

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const { soundEnabled } = useSensoryStore.getState()
  if (!soundEnabled) return null

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

export function unlockAudioContext() {
  try {
    getAudioContext()
  } catch {
    // Ignore audio context restriction prior to user gesture
  }
}

function scheduleTone(
  freq: number,
  duration: number,
  delay = 0,
  type: OscillatorType = 'sine',
  peakGain = 0.16
) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const effectiveGain = calmMode ? peakGain * 0.5 : peakGain
    const effectiveType = calmMode ? 'sine' : type

    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = effectiveType
    osc.frequency.setValueAtTime(freq, start)

    gain.gain.setValueAtTime(0.001, start)
    gain.gain.exponentialRampToValueAtTime(effectiveGain, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  } catch {
    // Web Audio may be restricted prior to user interaction
  }
}

export function playTapSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(calmMode ? 480 : 620, now)
    osc.frequency.exponentialRampToValueAtTime(calmMode ? 320 : 410, now + 0.05)

    gain.gain.setValueAtTime(calmMode ? 0.07 : 0.12, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.07)
  } catch {
    // Ignore audio context restriction
  }
}

export function playSuccessChime() {
  scheduleTone(587.33, 0.14, 0.0, 'triangle', 0.17) // D5
  scheduleTone(880.0, 0.28, 0.09, 'triangle', 0.2) // A5
}

export function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
  notes.forEach((freq, i) => {
    scheduleTone(freq, i === notes.length - 1 ? 0.42 : 0.15, i * 0.09, 'triangle', 0.18)
  })
}

export function playMascotChirp() {
  scheduleTone(659.25, 0.11, 0.0, 'sine', 0.14)
  scheduleTone(880.0, 0.11, 0.07, 'sine', 0.15)
  scheduleTone(1174.66, 0.18, 0.14, 'sine', 0.14)
}

export function playSquirrelChirp() {
  // Cute double upward squirrel chatter ("chip-chip-chirp!")
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const baseGain = calmMode ? 0.06 : 0.11
    const chirps = [
      { delay: 0.0, f1: 740, f2: 1180, dur: 0.065 },
      { delay: 0.08, f1: 820, f2: 1320, dur: 0.07 },
      { delay: 0.17, f1: 960, f2: 1460, dur: 0.095 },
    ]
    chirps.forEach((c) => {
      const start = ctx.currentTime + c.delay
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = calmMode ? 'sine' : 'triangle'
      osc.frequency.setValueAtTime(c.f1, start)
      osc.frequency.exponentialRampToValueAtTime(c.f2, start + c.dur * 0.8)

      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(baseGain, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.001, start + c.dur)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + c.dur + 0.015)
    })
  } catch {
    // Ignore audio context restriction
  }
}

export function playSquirrelHidePeek() {
  // Soft cozy squeak + gentle leafy dip when peeking behind a bush
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const baseGain = calmMode ? 0.045 : 0.08
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(640, now)
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09)
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.17)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(baseGain, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.21)
  } catch {
    // Ignore audio context restriction
  }
}

export function playSquirrelGuideDing() {
  // Friendly inviting guide bell + soft chirp
  scheduleTone(587.33, 0.1, 0.0, 'sine', 0.1)
  scheduleTone(880.0, 0.14, 0.06, 'triangle', 0.11)
  scheduleTone(1174.66, 0.16, 0.12, 'sine', 0.09)
}

export function playSquirrelStep() {
  // Feather-light little paw step tap
  scheduleTone(240, 0.04, 0.0, 'sine', 0.035)
}

export function playSquirrelNibble() {
  // Cute rapid acorn-nibbling squeaks ("crunch-munch-squeak!")
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const baseGain = calmMode ? 0.04 : 0.075
    ;[0.0, 0.09, 0.18, 0.28].forEach((delay, idx) => {
      const start = ctx.currentTime + delay
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = idx === 3 ? 'sine' : 'triangle'
      const fStart = idx === 3 ? 880 : 440 + idx * 55
      const fEnd = idx === 3 ? 1240 : 280
      osc.frequency.setValueAtTime(fStart, start)
      osc.frequency.exponentialRampToValueAtTime(fEnd, start + 0.055)
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(baseGain, start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.065)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.075)
    })
  } catch {
    // Ignore audio context restriction
  }
}

export function playSquirrelSpinYay() {
  // Joyful whoosh + sparkle trill for spin/backflip trick
  const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98]
  notes.forEach((f, i) => {
    scheduleTone(f, i === notes.length - 1 ? 0.24 : 0.08, i * 0.05, 'triangle', 0.12)
  })
}

export function playGentleNudge() {
  // Soft encouraging double-note instead of harsh buzzers
  scheduleTone(329.63, 0.14, 0.0, 'sine', 0.1) // E4
  scheduleTone(293.66, 0.22, 0.11, 'sine', 0.1) // D4
}

export function playFilterSelectSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(calmMode ? 420 : 510, now)
    osc.frequency.exponentialRampToValueAtTime(calmMode ? 540 : 660, now + 0.04)

    gain.gain.setValueAtTime(calmMode ? 0.06 : 0.1, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.06)
  } catch {
    // Ignore audio context restriction
  }
}

export function playBubblePop() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(calmMode ? 320 : 380, now)
    osc.frequency.exponentialRampToValueAtTime(calmMode ? 760 : 960, now + 0.075)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(calmMode ? 0.1 : 0.18, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.1)
  } catch {
    // Ignore audio context restriction
  }
}

export function playQuestStepSound() {
  scheduleTone(523.25, 0.11, 0.0, 'triangle', 0.14) // C5
  scheduleTone(783.99, 0.18, 0.06, 'triangle', 0.16) // G5
}

export function playStreakBonus() {
  const notes = [659.25, 783.99, 987.77, 1318.51] // E5 G5 B5 E6
  notes.forEach((freq, i) => {
    scheduleTone(freq, i === notes.length - 1 ? 0.34 : 0.11, i * 0.065, 'triangle', 0.15)
  })
}

export function playGameLaunchSound(level = 1) {
  // Gentle joyful pentatonic launch chime tuned by game level
  const bases = [392.0, 440.0, 493.88, 523.25, 587.33]
  const root = bases[Math.max(0, Math.min(4, level - 1))]
  scheduleTone(root, 0.12, 0.0, 'triangle', 0.13)
  scheduleTone(root * 1.25, 0.13, 0.065, 'triangle', 0.15)
  scheduleTone(root * 1.5, 0.24, 0.13, 'sine', 0.16)
}

export function playDogBark() {
  // Ultra-cute, soft cartoon puppy "yip-arf!" tuned gently for sensory-sensitive kids
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode, soundEnabled } = useSensoryStore.getState()
    if (!soundEnabled) return
    const now = ctx.currentTime

    const puppyYip = (offset: number, baseHz: number, peakHz: number, tailHz: number, duration: number) => {
      const osc = ctx.createOscillator()
      const warmth = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseHz, now + offset)
      osc.frequency.exponentialRampToValueAtTime(peakHz, now + offset + duration * 0.32)
      osc.frequency.exponentialRampToValueAtTime(tailHz, now + offset + duration)

      warmth.type = 'triangle'
      warmth.frequency.setValueAtTime(baseHz * 1.48, now + offset)
      warmth.frequency.exponentialRampToValueAtTime(peakHz * 1.35, now + offset + duration * 0.32)
      warmth.frequency.exponentialRampToValueAtTime(tailHz * 1.25, now + offset + duration)

      const warmGain = ctx.createGain()
      warmGain.gain.setValueAtTime(0.24, now + offset)

      gain.gain.setValueAtTime(0.001, now + offset)
      gain.gain.linearRampToValueAtTime(calmMode ? 0.065 : 0.115, now + offset + 0.016)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + duration)

      osc.connect(gain)
      warmth.connect(warmGain)
      warmGain.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now + offset)
      warmth.start(now + offset)
      osc.stop(now + offset + duration + 0.015)
      warmth.stop(now + offset + duration + 0.015)
    }

    puppyYip(0, 410, 560, 320, 0.095)
    puppyYip(0.115, 470, 650, 360, 0.115)
  } catch {
    // Ignore audio context restriction
  }
}

export function playBirdTweet() {
  // Musical cheerful bluebird trill
  scheduleTone(1396.91, 0.06, 0.0, 'sine', 0.09)
  scheduleTone(1760.0, 0.08, 0.065, 'sine', 0.1)
  scheduleTone(1567.98, 0.06, 0.15, 'sine', 0.08)
  scheduleTone(2093.0, 0.11, 0.22, 'sine', 0.09)
}

export function playTreeClimbStep() {
  // Warm hollow wood-bark climbing paw taps
  scheduleTone(261.63, 0.055, 0.0, 'triangle', 0.08)
  scheduleTone(329.63, 0.055, 0.09, 'triangle', 0.08)
  scheduleTone(392.0, 0.06, 0.18, 'triangle', 0.09)
}

export function playSoftBoing() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode } = useSensoryStore.getState()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(240, now)
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14)
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.24)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.linearRampToValueAtTime(calmMode ? 0.08 : 0.14, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.27)
  } catch {
    // Ignore audio context restriction
  }
}

export function playWindChime() {
  const freqs = [1046.5, 1318.51, 1567.98, 1975.53]
  freqs.forEach((f, idx) => {
    scheduleTone(f, 0.26, idx * 0.075, 'sine', 0.07)
  })
}

export function playSquirrelCuteSqueak() {
  // Playful, gentle cartoon squirrel "pip-chirp-squeak!" safe for sensory-sensitive ears
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const { calmMode, soundEnabled } = useSensoryStore.getState()
    if (!soundEnabled) return
    const now = ctx.currentTime

    const squeakPip = (offset: number, startHz: number, peakHz: number, endHz: number, dur: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(startHz, now + offset)
      osc.frequency.exponentialRampToValueAtTime(peakHz, now + offset + dur * 0.45)
      osc.frequency.exponentialRampToValueAtTime(endHz, now + offset + dur)

      gain.gain.setValueAtTime(0.001, now + offset)
      gain.gain.linearRampToValueAtTime(calmMode ? 0.055 : 0.095, now + offset + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + dur + 0.012)
    }

    squeakPip(0, 820, 1280, 960, 0.068)
    squeakPip(0.078, 940, 1460, 1120, 0.072)
    squeakPip(0.165, 1080, 1520, 1240, 0.08)
  } catch {
    // Ignore audio context restriction
  }
}

export function playBreathingCue(phase: 'inhale' | 'hold' | 'exhale') {
  // Whisper-soft warm harmonic tones to guide sensory-safe breathing rhythm
  if (phase === 'inhale') {
    scheduleTone(261.63, 0.45, 0.0, 'sine', 0.055) // C4
    scheduleTone(329.63, 0.5, 0.18, 'sine', 0.05) // E4
  } else if (phase === 'hold') {
    scheduleTone(392.0, 0.42, 0.0, 'sine', 0.045) // G4
  } else {
    scheduleTone(329.63, 0.42, 0.0, 'sine', 0.05) // E4
    scheduleTone(261.63, 0.55, 0.2, 'sine', 0.045) // C4
  }
}
