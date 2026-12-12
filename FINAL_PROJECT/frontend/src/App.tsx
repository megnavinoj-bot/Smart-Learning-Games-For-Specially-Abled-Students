import { useEffect, lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { MotionConfig, AnimatePresence, motion } from 'framer-motion'
import { useAuthStore } from './store/authStore'
import { useSensoryStore } from './store/sensoryStore'
import ErrorBoundary from './components/ErrorBoundary'
import NutmegMascot from './components/NutmegMascot'
import AppleHelloSplash from './components/AppleHelloSplash'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import NotFound from './pages/NotFound'

// Route-level code splitting keeps initial Landing & Login loads fast
const KidHome = lazy(() => import('./pages/KidHome'))
const GameLibrary = lazy(() => import('./pages/GameLibrary'))
const GameLaunch = lazy(() => import('./pages/GameLaunch'))
const ParentDashboard = lazy(() => import('./pages/ParentDashboard'))
const TeacherDashboard = lazy(() => import('./pages/TeacherDashboard'))

function PageLoader() {
  return (
    <div className="min-h-screen hero-mesh-bg flex flex-col items-center justify-center p-6 gap-4">
      <NutmegMascot mood="happy" size="lg" interactive={false} />
      <div className="text-center space-y-2">
        <div className="font-[var(--font-display)] font-bold text-lg text-slate-800">
          Loading Workspace...
        </div>
        <div className="w-44 h-2 rounded-full skeleton-shimmer mx-auto" />
      </div>
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode
  allowedRoles: string[]
}) {
  const { isLoggedIn, role } = useAuthStore()
  if (!isLoggedIn || !role) return <Navigate to="/login" replace />
  if (!allowedRoles.includes(role)) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  const calmMode = useSensoryStore((s) => s.calmMode)
  const location = useLocation()

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion={calmMode ? 'always' : 'user'}>
        <AppleHelloSplash />
        <ScrollToTop />
        <Suspense fallback={<PageLoader />}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <Routes location={location}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />

                {/* Kid Routes & Shared Game Launch */}
                <Route
                  path="/kid"
                  element={
                    <ProtectedRoute allowedRoles={['kid']}>
                      <KidHome />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/kid/games"
                  element={
                    <ProtectedRoute allowedRoles={['kid', 'teacher', 'parent']}>
                      <GameLibrary />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/kid/games/:gameId"
                  element={
                    <ProtectedRoute allowedRoles={['kid', 'teacher', 'parent']}>
                      <GameLaunch />
                    </ProtectedRoute>
                  }
                />

                {/* Parent Routes */}
                <Route
                  path="/parent"
                  element={
                    <ProtectedRoute allowedRoles={['parent']}>
                      <ParentDashboard />
                    </ProtectedRoute>
                  }
                />

                {/* Teacher Routes */}
                <Route
                  path="/teacher"
                  element={
                    <ProtectedRoute allowedRoles={['teacher']}>
                      <TeacherDashboard />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<NotFound />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </MotionConfig>
    </ErrorBoundary>
  )
}
