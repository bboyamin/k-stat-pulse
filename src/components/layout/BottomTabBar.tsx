import { BookmarkCheck, GitCompareArrows, Layers, Map as MapIcon, Radio } from 'lucide-react'
import { GlassLens } from '@/components/liquid-glass'
import { useAppState } from '@/hooks/useAppState'
import type { TabId } from '@/lib/types'

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof Radio }> = [
  { id: 'briefing', label: '브리핑', icon: Radio },
  { id: 'map', label: '지도', icon: MapIcon },
  { id: 'themes', label: '테마팩', icon: Layers },
  { id: 'compare', label: '비교', icon: GitCompareArrows },
  { id: 'pocketbook', label: '포켓북', icon: BookmarkCheck },
]

export function BottomTabBar() {
  const { activeTab, setActiveTab } = useAppState()

  return (
    <nav
      aria-label="주요 메뉴"
      className="bottom-safe pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
    >
      <div
        role="tablist"
        aria-label="하단 탭 내비게이션"
        data-glass-host=""
        className="pointer-events-auto relative isolate grid w-full max-w-[408px] grid-cols-5 gap-0.5 rounded-[28px] border border-slate-900/10 bg-white/80 p-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.24)] backdrop-blur-xl dark:border-white/12 dark:bg-slate-900/82 dark:shadow-[0_14px_36px_-8px_rgba(0,0,0,0.72)]"
      >
        <GlassLens value={activeTab} orientation="horizontal" />
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const selected = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex h-[50px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10.5px] font-semibold transition-colors duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-sky-500 [[data-glass-moving]_&]:transition-none ${
                selected
                  ? 'text-sky-700 dark:text-sky-200 [[data-glass-traveling]_&]:text-slate-500 dark:[[data-glass-traveling]_&]:text-slate-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {selected && (
                <span
                  aria-hidden
                  data-glass-highlight=""
                  className="absolute inset-0 rounded-[22px] bg-white shadow-xs dark:bg-slate-800 [[data-glass-moving]_&]:opacity-0"
                />
              )}
              <Icon className="relative z-20 size-[18px]" strokeWidth={selected ? 2.3 : 1.9} />
              <span className="relative z-20 leading-none">{item.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
