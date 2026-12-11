import { Component, Suspense, lazy, type ErrorInfo, type ReactNode } from 'react'
import { IndicatorDrawer } from '@/components/common/IndicatorDrawer'
import { GlassToaster } from '@/components/liquid-glass/glass-toast'
import { AppHeader } from '@/components/layout/AppHeader'
import { BottomTabBar } from '@/components/layout/BottomTabBar'
import { AppStateProvider, useAppState } from '@/hooks/useAppState'
import { BriefingView } from '@/views/BriefingView'

const MapView = lazy(() => import('@/views/MapView').then((m) => ({ default: m.MapView })))
const ThemePacksView = lazy(() =>
  import('@/views/ThemePacksView').then((m) => ({ default: m.ThemePacksView })),
)
const CompareView = lazy(() => import('@/views/CompareView').then((m) => ({ default: m.CompareView })))
const PocketbookView = lazy(() =>
  import('@/views/PocketbookView').then((m) => ({ default: m.PocketbookView })),
)

class ViewErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null })
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('View render error:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-5 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm font-bold text-rose-800 dark:text-rose-200">
            화면을 표시하는 중 오류가 발생했습니다
          </p>
          <p className="mt-1 font-mono text-xs text-rose-600 dark:text-rose-300">
            {this.state.error.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="mt-3 h-9 cursor-pointer rounded-full bg-rose-600 px-4 text-xs font-semibold text-white"
          >
            다시 시도
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function ViewFallback() {
  return (
    <div className="space-y-3">
      <div className="h-24 animate-pulse rounded-2xl bg-white/80 dark:bg-slate-900/80" />
      <div className="h-64 animate-pulse rounded-2xl bg-white/80 dark:bg-slate-900/80" />
    </div>
  )
}

function AppShell() {
  const { activeTab } = useAppState()

  return (
    <div className="min-h-dvh w-full sm:flex sm:justify-center sm:px-4">
      <div className="mobile-shell relative min-h-dvh w-full sm:max-w-[430px] sm:border-x sm:border-slate-300/70 sm:shadow-[0_0_60px_-15px_rgba(15,23,42,0.22)] dark:sm:border-slate-800/90 dark:sm:shadow-[0_0_70px_-15px_rgba(0,0,0,0.85)]">
        <AppHeader />

        <main className="pb-safe-nav px-3.5 pt-3.5">
          <ViewErrorBoundary resetKey={activeTab}>
            <Suspense fallback={<ViewFallback />}>
              {activeTab === 'briefing' ? (
                <BriefingView />
              ) : activeTab === 'map' ? (
                <MapView />
              ) : activeTab === 'themes' ? (
                <ThemePacksView />
              ) : activeTab === 'compare' ? (
                <CompareView />
              ) : (
                <PocketbookView />
              )}
            </Suspense>
          </ViewErrorBoundary>
        </main>

        <BottomTabBar />

        <IndicatorDrawer />

        <GlassToaster
          side="top"
          align="center"
          title="전국통계 알림"
          labels={{ less: '접기', clear: '지우기' }}
          gather={false}
        />
      </div>
    </div>
  )
}

export function App() {
  return (
    <AppStateProvider>
      <AppShell />
    </AppStateProvider>
  )
}

export default App
