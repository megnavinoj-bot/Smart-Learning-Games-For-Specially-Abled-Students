import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface SensoryState {
  calmMode: boolean
  soundEnabled: boolean
  largeText: boolean
  hasSeenIntro: boolean
  heroXp: number
  toggleCalmMode: () => void
  toggleSound: () => void
  toggleLargeText: () => void
  markIntroSeen: () => void
  addHeroXp: (points: number) => void
}

export const useSensoryStore = create<SensoryState>()(
  persist(
    (set) => ({
      calmMode: false,
      soundEnabled: true,
      largeText: false,
      hasSeenIntro: false,
      heroXp: 0,

      toggleCalmMode: () => set((s) => ({ calmMode: !s.calmMode })),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      toggleLargeText: () => set((s) => ({ largeText: !s.largeText })),
      markIntroSeen: () => set({ hasSeenIntro: true }),
      addHeroXp: (points) => set((s) => ({ heroXp: s.heroXp + points })),
    }),
    {
      name: 'skillspark-sensory',
    }
  )
)
