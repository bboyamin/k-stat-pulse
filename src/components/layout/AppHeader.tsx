import { useMemo, useState } from 'react'
import { ChevronDown, MapPin, Moon, Search, Sun, WifiOff, X } from 'lucide-react'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'

export function AppHeader() {
  const {
    theme,
    toggleTheme,
    isOnline,
    regionsMeta,
    pinnedRegion,
    setPinnedRegionCode,
    setFocusedMapRegionCode,
    activeTab,
    setActiveTab,
    health,
  } = useAppState()

  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')

  const configuredCount = useMemo(
    () => health?.keys.filter((k) => k.configured).length ?? 0,
    [health],
  )
  const totalKeyCount = health?.keys.length ?? 5

  const matches = useMemo(() => {
    if (!regionsMeta) return []
    const q = query.trim().replace(/\s+/g, '')
    if (!q) {
      // Quick-pick major cities when search is empty
      const quickCodes = ['41460', '41110', '41280', '48120', '41590', '11680', '26350', '36110']
      return quickCodes
        .map((c) => regionsMeta.sigungus.find((s) => s.code === c))
        .filter((s): s is NonNullable<typeof s> => Boolean(s))
    }
    return regionsMeta.sigungus
      .filter(
        (s) =>
          s.fullName.replace(/\s+/g, '').includes(q) ||
          s.name.includes(q) ||
          s.subDistricts.some((sub) => sub.name.includes(q)),
      )
      .slice(0, 12)
  }, [query, regionsMeta])

  const handleSelectRegion = (code: string, fullName: string) => {
    setPinnedRegionCode(code)
    setFocusedMapRegionCode(code)
    setQuery('')
    setPickerOpen(false)
    toast.success('기준 지자체 변경', { description: fullName })
    if (activeTab === 'pocketbook') setActiveTab('briefing')
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-[#f4f7fb]/88 backdrop-blur-lg dark:border-slate-800/80 dark:bg-[#0b1220]/88">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          {/* Native Mobile Location Selector Pill */}
          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            className="flex min-w-0 cursor-pointer items-center gap-2 rounded-full py-1 pr-2.5 pl-1 transition active:scale-[0.98]"
          >
            <img src="/icons/icon.svg" alt="" className="size-7 shrink-0 rounded-lg shadow-xs" />
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-1">
                <MapPin className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                <span className="truncate text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
                  {pinnedRegion?.name ?? '용인시'}
                </span>
                <ChevronDown
                  className={`size-3.5 shrink-0 text-slate-400 transition-transform ${
                    pickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] leading-none text-slate-500 dark:text-slate-400">
                <span>{pinnedRegion?.sidoName ?? '경기도'}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  LIVE {configuredCount}/{totalKeyCount}
                </span>
                {!isOnline && (
                  <span className="inline-flex items-center gap-0.5 text-amber-600">
                    <WifiOff className="size-2.5" /> 오프라인
                  </span>
                )}
              </div>
            </div>
          </button>

          {/* Clean Flat Native Mobile Header Icons */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="전국 지자체 검색"
              onClick={() => setPickerOpen((prev) => !prev)}
              className="flex size-9 cursor-pointer items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-200/70 active:scale-95 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {pickerOpen ? <X className="size-[18px]" /> : <Search className="size-[18px]" />}
            </button>
            <button
              type="button"
              aria-label={theme === 'dark' ? '라이트 모드' : '다크 모드'}
              onClick={toggleTheme}
              className="flex size-9 cursor-pointer items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-200/70 active:scale-95 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Region Search Drawer */}
        {pickerOpen && (
          <>
            <div
              role="presentation"
              onClick={() => setPickerOpen(false)}
              className="fixed inset-0 top-14 z-20 bg-slate-950/25 backdrop-blur-[1px]"
            />
            <div className="relative z-30 border-t border-slate-200/70 bg-white/95 px-4 pt-3 pb-4 shadow-lg dark:border-slate-800 dark:bg-slate-900/98">
            <GlassInput
              size="md"
              className="w-full"
              autoFocus
              start={<Search className="size-4 opacity-60" />}
              placeholder="전국 230개 시군구 검색 (용인, 수원, 강남…)"
              clearLabel="검색어 지우기"
              value={query}
              onValueChange={setQuery}
            />

            <div className="mt-3">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                {query.trim() ? `검색 결과 (${matches.length})` : '빠른 지자체 선택'}
              </div>
              <div className="max-h-60 space-y-1 overflow-y-auto">
                {matches.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">일치하는 지자체가 없습니다.</p>
                ) : (
                  matches.map((item) => {
                    const isPinned = item.code === pinnedRegion?.code
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => handleSelectRegion(item.code, item.fullName)}
                        className={`flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                          isPinned
                            ? 'bg-sky-50 font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {item.fullName}
                          </span>
                          {item.subDistricts.length > 0 && (
                            <span className="ml-1.5 text-[10.5px] text-slate-400">
                              {item.subDistricts.map((d) => d.name).join('·')}
                            </span>
                          )}
                        </div>
                        {isPinned && (
                          <span className="shrink-0 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] text-white">
                            현재 기준
                          </span>
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </div>
            </div>
          </>
        )}
      </header>
    </>
  )
}
