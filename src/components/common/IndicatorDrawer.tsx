import { useEffect, useMemo, useState } from 'react'
import { Check, Plus, RotateCcw, Search, Star, X } from 'lucide-react'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { useAppState } from '@/hooks/useAppState'
import { MAX_COMPARE_INDICATORS, MAX_PINNED_INDICATORS } from '@/lib/indicators'
import type { ELocalCatalogItem } from '@/lib/types'

/**
 * Extra curated nationwide indicators (monthly MOIS population + Sigungu fertility rate)
 * that sit alongside the ~145 e-지방지표 tables so users can always re-pin or compare them.
 */
const EXTRA_CURATED_ITEMS: ELocalCatalogItem[] = [
  {
    id: 'population',
    tblId: 'DT_1B040A3',
    orgId: '101',
    categoryId: '101',
    categoryName: '인구',
    title: '행정구역(시군구)별 주민등록 총인구 (월간)',
    shortTitle: '주민등록 총인구 (월간)',
    updatedAt: '매월 갱신',
  },
  {
    id: 'fertility_rate',
    tblId: 'DT_1B81A23',
    orgId: '101',
    categoryId: '101',
    categoryName: '인구',
    title: '시군구별 합계출산율 (가임여성 1명당)',
    shortTitle: '합계출산율',
    updatedAt: '연간',
  },
]

const SEARCH_SYNONYMS: Record<string, string[]> = {
  grdp: ['지역내총생산', '총생산'],
  병원: ['의사', '병상', '의료', '요양기관'],
  어린이집: ['보육', '유치원'],
  일자리: ['고용', '실업', '취업', '사업체'],
  집: ['주택', '빈집', '아파트', '주거', '미분양'],
  예산: ['재정', '지방세', '채무'],
  범죄: ['안전', '5대범죄', '화재'],
  차: ['자동차', '교통', '주차'],
  환경: ['녹지', '공원', '폐기물', '미세먼지', '상수도'],
}

export function IndicatorDrawer() {
  const {
    indicatorDrawerOpen,
    indicatorDrawerContext,
    closeIndicatorDrawer,
    eLocalCatalog,
    loadingCatalog,
    loadELocalCatalog,
    pinnedIndicators,
    isIndicatorPinned,
    togglePinIndicator,
    resetPinnedIndicators,
    compareIndicators,
    isCompareIndicator,
    toggleCompareIndicator,
    resetCompareIndicators,
    selectIndicatorFromDrawer,
    activeMapIndicatorId,
    activeThemeIndicatorId,
  } = useAppState()

  const [query, setQuery] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL')

  const isCompareMode = indicatorDrawerContext === 'compare'
  const isBriefingEditMode = indicatorDrawerContext === 'briefing'
  const isMultiSelectMode = isCompareMode || isBriefingEditMode

  // Reset search query when opening fresh + lock body scroll & close on Escape
  useEffect(() => {
    if (!indicatorDrawerOpen) return
    setQuery('')
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeIndicatorDrawer()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [indicatorDrawerOpen, closeIndicatorDrawer])

  const allItems = useMemo<ELocalCatalogItem[]>(() => {
    const dynamic = eLocalCatalog?.status === 'live' && eLocalCatalog.data ? eLocalCatalog.data.items : []
    const existingIds = new Set(dynamic.map((i) => i.id))
    const extras = EXTRA_CURATED_ITEMS.filter((e) => !existingIds.has(e.id))
    return [...extras, ...dynamic]
  }, [eLocalCatalog])

  const categories = useMemo(() => {
    if (eLocalCatalog?.status !== 'live' || !eLocalCatalog.data) return []
    return eLocalCatalog.data.categories.map((c) => {
      const extraCount = EXTRA_CURATED_ITEMS.filter((e) => e.categoryId === c.id).length
      return { ...c, count: c.count + extraCount }
    })
  }, [eLocalCatalog])

  const filteredItems = useMemo(() => {
    const rawQ = query.trim().toLowerCase()
    const terms = rawQ
      ? [rawQ, ...(SEARCH_SYNONYMS[rawQ] ?? [])].map((t) => t.replace(/\s+/g, ''))
      : []

    return allItems.filter((item) => {
      if (!rawQ && selectedCategoryId !== 'ALL' && item.categoryId !== selectedCategoryId) {
        return false
      }
      if (terms.length === 0) return true
      const hay = `${item.shortTitle} ${item.title} ${item.categoryName}`.toLowerCase().replace(/\s+/g, '')
      return terms.some((t) => hay.includes(t))
    })
  }, [allItems, query, selectedCategoryId])

  if (!indicatorDrawerOpen) return null

  const activeId =
    indicatorDrawerContext === 'themes' ? activeThemeIndicatorId : activeMapIndicatorId

  const selectedChips = isCompareMode ? compareIndicators : pinnedIndicators
  const maxChips = isCompareMode ? MAX_COMPARE_INDICATORS : MAX_PINNED_INDICATORS

  return (
    <>
      {/* Backdrop */}
      <div
        role="presentation"
        onClick={closeIndicatorDrawer}
        className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
      />

      {/* Mobile Bottom-Sheet Drawer constrained to 430px phone shell */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isCompareMode ? '비교 지표 선택 서랍' : '전국 시군구 전체 통계지표 서랍'}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-[430px] flex-col rounded-t-3xl border-t border-slate-200/90 bg-white/98 shadow-2xl dark:border-slate-800 dark:bg-slate-900/98"
      >
        {/* Drag Handle */}
        <div className="flex shrink-0 justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-2 px-4 pt-1 pb-2.5">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                {isCompareMode
                  ? '비교 지표 선택'
                  : isBriefingEditMode
                    ? '홈 핵심지표 편집'
                    : '전국 시군구 통계지표'}
              </h2>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 tabular-nums dark:bg-sky-950/70 dark:text-sky-300">
                {isCompareMode
                  ? `${compareIndicators.length}/${MAX_COMPARE_INDICATORS}종`
                  : isBriefingEditMode
                    ? `${pinnedIndicators.length}/${MAX_PINNED_INDICATORS}종`
                    : `${allItems.length}종`}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isCompareMode
                ? '항목을 터치하면 비교 탭과 레이더 차트에 바로 추가·해제됩니다'
                : isBriefingEditMode
                  ? '항목을 터치하면 브리핑 홈 핵심지표에 바로 고정·해제됩니다'
                  : '항목 터치 시 전국 분포 확인 · ★ 누르면 홈 핵심지표 고정'}
            </p>
          </div>

          <button
            type="button"
            aria-label="지표 서랍 닫기"
            onClick={closeIndicatorDrawer}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Search Input (Verbatim Liquid Glass) */}
        <div className="shrink-0 px-4 pb-2.5">
          <GlassInput
            size="sm"
            className="w-full"
            start={<Search className="size-3.5 opacity-60" />}
            placeholder="GRDP, 고용률, 의사수, 빈집, 안전등급, 녹지…"
            clearLabel="검색어 지우기"
            value={query}
            onValueChange={setQuery}
          />
        </div>

        {/* 11-Category Horizontal Swipeable Chips */}
        {!query.trim() && categories.length > 0 && (
          <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto px-4 pt-0.5 pb-2.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                selectedCategoryId === 'ALL'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              전체 {allItems.length}
            </button>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cat.shortName} <span className="opacity-70">{cat.count}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Active Selection Strip (Compare Indicators in compare mode, Pinned Core Indicators otherwise) */}
        {!query.trim() && (
          <div className="mx-4 mb-2 shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/85 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {isCompareMode
                  ? `선택된 비교 지표 (${selectedChips.length}/${maxChips})`
                  : `홈 핵심지표 (${selectedChips.length}/${maxChips})`}
              </span>
              <button
                type="button"
                onClick={isCompareMode ? resetCompareIndicators : resetPinnedIndicators}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-400 hover:text-sky-600 dark:hover:text-sky-400"
              >
                <RotateCcw className="size-2.5" />
                {isCompareMode ? '기본 6종' : '기본 4종'}
              </button>
            </div>
            <div className="no-scrollbar mt-1.5 flex items-center gap-1.5 overflow-x-auto py-0.5">
              {selectedChips.map((chip) => (
                <span
                  key={chip.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white py-0.5 pr-1.5 pl-2.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                >
                  {isMultiSelectMode ? (
                    <span>{chip.label}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => selectIndicatorFromDrawer(chip)}
                      className="cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`${chip.label} 해제`}
                    onClick={() =>
                      isCompareMode ? toggleCompareIndicator(chip) : togglePinIndicator(chip)
                    }
                    className="cursor-pointer rounded-full p-0.5 text-slate-400 hover:text-rose-500"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Indicator List */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-4">
          {loadingCatalog && allItems.length <= EXTRA_CURATED_ITEMS.length ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-13 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : eLocalCatalog && eLocalCatalog.status !== 'live' && allItems.length <= EXTRA_CURATED_ITEMS.length ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-center text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">e-지방지표 전체 카탈로그를 불러오지 못했습니다.</p>
              <button
                type="button"
                onClick={() => void loadELocalCatalog(true)}
                className="mt-2 cursor-pointer rounded-full bg-amber-600 px-3 py-1 text-[11px] font-semibold text-white"
              >
                다시 불러오기
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              ‘{query}’에 해당하는 시군구 공식 통계지표가 없습니다.
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredItems.map((item) => {
                const pref = {
                  id: item.id,
                  label: item.shortTitle,
                  tblId: item.tblId,
                  orgId: item.orgId,
                }
                const inCompare = isCompareIndicator(item.id)
                const pinned = isIndicatorPinned(item.id)
                const isActive = isCompareMode ? inCompare : isBriefingEditMode ? pinned : item.id === activeId

                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                      isActive
                        ? 'border-sky-300 bg-sky-50/85 dark:border-sky-800 dark:bg-sky-950/45'
                        : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/80 dark:border-slate-800/80 dark:bg-slate-950/50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        isCompareMode
                          ? toggleCompareIndicator(pref)
                          : isBriefingEditMode
                            ? togglePinIndicator(pref)
                            : selectIndicatorFromDrawer(pref)
                      }
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                        {item.shortTitle}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.2 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.categoryName}
                        </span>
                        {item.updatedAt && <span>갱신 {item.updatedAt}</span>}
                      </div>
                    </button>

                    {isMultiSelectMode ? (
                      <button
                        type="button"
                        aria-label={
                          isCompareMode
                            ? inCompare
                              ? `${item.shortTitle} 비교 해제`
                              : `${item.shortTitle} 비교 추가`
                            : pinned
                              ? `${item.shortTitle} 홈 고정 해제`
                              : `${item.shortTitle} 홈 고정`
                        }
                        onClick={() =>
                          isCompareMode ? toggleCompareIndicator(pref) : togglePinIndicator(pref)
                        }
                        className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition active:scale-95 ${
                          (isCompareMode ? inCompare : pinned)
                            ? 'bg-sky-600 text-white'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-sky-50 hover:text-sky-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                        }`}
                      >
                        {(isCompareMode ? inCompare : pinned) ? (
                          <>
                            <Check className="size-3.5" />
                            {isCompareMode ? '담김' : '고정됨'}
                          </>
                        ) : (
                          <>
                            <Plus className="size-3.5" />
                            {isCompareMode ? '추가' : '고정'}
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={pinned ? `${item.shortTitle} 홈 고정 해제` : `${item.shortTitle} 홈 핵심지표 고정`}
                        onClick={() => togglePinIndicator(pref)}
                        className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-90 ${
                          pinned
                            ? 'bg-amber-100/90 text-amber-500 dark:bg-amber-950/60 dark:text-amber-400'
                            : 'bg-white text-slate-400 ring-1 ring-slate-200/80 hover:text-amber-500 dark:bg-slate-900 dark:text-slate-500 dark:ring-slate-700'
                        }`}
                      >
                        <Star className={`size-4 ${pinned ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Sticky Confirm Bar in Multi-Select Modes (Compare / Briefing Edit) */}
        {isMultiSelectMode && (
          <div className="shrink-0 border-t border-slate-200/80 bg-white/95 px-4 pt-2.5 pb-5 dark:border-slate-800 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={closeIndicatorDrawer}
              className="flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-sky-600 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700 active:scale-[0.99]"
            >
              {isCompareMode
                ? `완료 (${compareIndicators.length}종 비교 보기)`
                : `완료 (${pinnedIndicators.length}종 브리핑 보기)`}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
