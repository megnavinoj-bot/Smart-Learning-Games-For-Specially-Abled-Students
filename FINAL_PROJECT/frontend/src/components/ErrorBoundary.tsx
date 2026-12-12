import React from 'react'
import { Home, RotateCcw, ShieldAlert } from 'lucide-react'
import NutmegMascot from './NutmegMascot'
import { AmbientAuroraBg } from './PremiumMotion'

interface ErrorBoundaryProps {
  children: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string
}

export default class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI error occurred.',
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('SkillSpark ErrorBoundary caught:', error, info)
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen hero-mesh-bg relative flex items-center justify-center p-6">
          <AmbientAuroraBg />
          <div className="glass-surface-elevated max-w-md w-full p-8 text-center space-y-5 relative z-10">
            <NutmegMascot mood="thinking" size="lg" className="mx-auto" />
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/15 text-amber-800 border border-amber-300/70">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                <span>Quick Recovery</span>
              </span>
              <h1 className="font-[var(--font-display)] font-bold text-2xl sm:text-3xl text-slate-900">
                Oops, a tiny hiccup!
              </h1>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                Don&apos;t worry—your progress is safe. Let&apos;s jump right back in.
              </p>
              {this.state.errorMessage && (
                <pre className="text-[11px] text-rose-700 bg-rose-50/90 border border-rose-200 rounded-xl p-3 overflow-x-auto text-left font-mono">
                  {this.state.errorMessage}
                </pre>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={this.handleReset}
                className="glass-btn-3d glass-btn-green flex-1 py-3 px-5 text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
              <a
                href="/"
                className="glass-btn-3d glass-btn-frosted flex-1 py-3 px-5 text-sm no-underline"
              >
                <Home className="w-4 h-4" />
                <span>Home</span>
              </a>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
