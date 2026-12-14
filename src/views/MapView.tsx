import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Layers,
  Minus,
  Pin,
  Plus,
  RotateCcw,
  Star,
} from 'lucide-react'
import { KoreaChoroplethMap, type KoreaMapHandle } from '@/components/charts/KoreaChoroplethMap'
import { TrendChart } from '@/components/charts/TrendChart'
import { ApiStatusBanner } from '@/components/common/ApiStatusBanner'
import { MetricInfoButton } from '@/components/common/MetricInfoSheet'
import { NationalPositionBar } from '@/components/common/NationalPositionBar'
import { SourceFootnote } from '@/components/common/SourceFootnote'
import { GlassTabs } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'
import { downloadDataUrlPng, downloadExcelXlsx } from '@/lib/briefing'
import { getIndicatorGuide } from '@/lib/indicator-guides'
import { formatPeriodLabel, formatStatValue, INDICATORS, INDICATOR_MAP } from '@/lib/indicators'

export function MapView() {
  const {
    theme,
    regionsMeta,
    pinnedRegion,
    setPinnedRegionCode,
    compareCodes,
    toggleCompareCode,
    eLocalCatalog,
    pinnedIndicators,
    isIndicatorPinned,
    togglePinIndicator,
    indicatorsById,
    loadingIndicators,
    loadIndicator,
    getIndicatorLabel,
    setActiveTab,
    isBookmarked,
    toggleBookmark,
    focusedMapRegionCode,
    setFocusedMapRegionCode,
    activeMapIndicatorId,
    setActiveMapIndicatorId,
    openIndicatorDrawer,
  } = useAppState()

  const mapRef = useRef<KoreaMapHandle>(null)
  const [mapLevel, setMapLevel] = useState<'sido' | 'sigungu'>('sigungu')
  const indicatorId = activeMapIndicatorId
  const setIndicatorId = setActiveMapIndicatorId
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)

  useEffect(() => {
    if (!indicatorsById[indicatorId]) {
      void loadIndicator(indicatorId, false)
    }
  }, [indicatorId, indicatorsById, loadIndicator])

  useEffect(() => {
    if (focusedMapRegionCode && regionsMeta) {
      const found = regionsMeta.sigungus.find((s) => s.code === focusedMapRegionCode)
      if (found) {
        setMapLevel('sigungu')
        setSelectedName(found.fullName)
      }
      setFocusedMapRegionCode(null)
    }
  }, [focusedMapRegionCode, regionsMeta, setFocusedMapRegionCode])

  // Clear local override when pinnedRegion changes from another tab/header so map follows the new pinned region
  const prevPinnedCodeRef = useRef(pinnedRegion?.code)
  useEffect(() => {
    if (pinnedRegion?.code && prevPinnedCodeRef.current !== pinnedRegion.code) {
      prevPinnedCodeRef.current = pinnedRegion.code
      setSelectedName(null)
    }
  }, [pinnedRegion?.code])

  const curatedMeta = INDICATOR_MAP.get(indicatorId)
  const envelope = indicatorsById[indicatorId]
  const isLoading = Boolean(loadingIndicators[indicatorId])

  const indicatorLabel = envelope?.data?.label ?? curatedMeta?.label ?? getIndicatorLabel(indicatorId)
  const indicatorShortLabel =
    envelope?.data?.shortLabel ?? curatedMeta?.shortLabel ?? getIndicatorLabel(indicatorId)
  const indicatorUnit = envelope?.data?.unit ?? curatedMeta?.unit ?? ''
  const indicatorDecimals = envelope?.data?.decimals ?? curatedMeta?.decimals ?? 1
  const subOptions = envelope?.data?.subOptions ?? []
  const activeSubCode = envelope?.data?.activeSubCode ?? null
  const totalCatalogCount =
    eLocalCatalog?.status === 'live' && eLocalCatalog.data ? eLocalCatalog.data.totalCount + 2 : 147

  // Build quick-chip list: active dynamic indicator (if custom) + user pinned + curated core (deduped)
  const quickChips = useMemo(() => {
    const map = new Map<string, string>()
    if (!INDICATOR_MAP.has(indicatorId)) {
      map.set(indicatorId, indicatorShortLabel)
    }
    for (const pin of pinnedIndicators) {
      map.set(pin.id, INDICATOR_MAP.get(pin.id)?.shortLabel ?? pin.label)
    }
    for (const ind of INDICATORS) {
      if (!map.has(ind.id)) map.set(ind.id, ind.shortLabel)
    }
    return [...map.entries()].map(([id, label]) => ({ id, label }))
  }, [indicatorId, indicatorShortLabel, pinnedIndicators])

  const rows = useMemo(() => {
    if (envelope?.status !== 'live' || !envelope.data) return []
    return mapLevel === 'sido' ? envelope.data.sidos : envelope.data.sigungus
  }, [envelope, mapLevel])

  const activeName =
    selectedName ?? (mapLevel === 'sigungu' ? pinnedRegion?.fullName : pinnedRegion?.sidoName) ?? null

  const selectedStatRow = useMemo(() => {
    if (!activeName) return null
    return rows.find((r) => r.regionName === activeName) ?? null
  }, [rows, activeName])

  const selectedRank = useMemo(() => {
    if (!selectedStatRow) return null
    if (selectedStatRow.rank > 0) return selectedStatRow.rank
    const idx = rows.findIndex((r) => r.regionCode === selectedStatRow.regionCode)
    return idx >= 0 ? idx + 1 : null
  }, [rows, selectedStatRow])

  const levelDistribution = useMemo(() => {
    if (mapLevel === 'sigungu') return envelope?.data?.distribution ?? null
    if (rows.length === 0) return null
    const vals = rows.map((r) => r.value)
    const min = Math.min(...vals)
    const max = Math.max(...vals)
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    const sorted = [...vals].sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)]
    return { count: vals.length, min, max, mean, median }
  }, [envelope, mapLevel, rows])

  const selectedRegionMeta = useMemo(() => {
    if (!regionsMeta || !activeName) return null
    if (mapLevel === 'sigungu') {
      return regionsMeta.sigungus.find((s) => s.fullName === activeName) ?? null
    }
    return regionsMeta.sidos.find((s) => s.name === activeName) ?? null
  }, [regionsMeta, activeName, mapLevel])

  const handleExportPng = async () => {
    setExportOpen(false)
    const dataUrl = mapRef.current?.exportPng()
    if (!dataUrl) {
      toast.error('지도가 아직 준비되지 않았습니다')
      return
    }
    const outcome = await downloadDataUrlPng(`전국지도_${indicatorShortLabel}_${mapLevel}.png`, dataUrl)
    if (outcome === 'downloaded') {
      toast.success('지도 PNG 저장 완료', { description: '파일 앱(다운로드 폴더)에서 확인하세요.' })
    } else if (outcome === 'shared') {
      toast.success('지도 이미지 공유 완료')
    }
  }

  const handleExportExcel = async () => {
    setExportOpen(false)
    if (rows.length === 0) {
      toast('내보낼 실데이터가 없습니다')
      return
    }
    const levelKo = mapLevel === 'sigungu' ? '시군구' : '시도'
    const outcome = await downloadExcelXlsx({
      filename: `전국통계_${indicatorShortLabel}_${levelKo}.xlsx`,
      sheetName: `${indicatorShortLabel}_${levelKo}`,
      title: `전국 ${levelKo} ${indicatorLabel}`,
      headers: [
        '순위',
        '상위(%)',
        '행정코드',
        '지자체명',
        '시도',
        indicatorUnit ? `${indicatorLabel}(${indicatorUnit})` : indicatorLabel,
        '전기대비증감',
        '기준시점',
      ],
      rows: rows.map((r, idx) => [
        r.rank || idx + 1,
        r.percentileTop,
        r.regionCode,
        r.regionName,
        r.sidoName,
        r.value,
        r.delta ?? '',
        formatPeriodLabel(r.period),
      ]),
    })
    if (outcome === 'downloaded') {
      toast.success('순위 엑셀(.xlsx) 저장 완료', {
        description: '파일 앱(다운로드 폴더)에서 확인하세요.',
      })
    } else if (outcome === 'shared') {
      toast.success('엑셀 파일 공유 완료')
    }
  }

  const isSelectedSigungu = selectedRegionMeta !== null && 'fullName' in selectedRegionMeta
  const selectedCode = selectedRegionMeta?.code ?? null
  const bookmarkId = selectedCode ? `region:${selectedCode}` : ''
  const pinnedOnHome = isIndicatorPinned(indicatorId)

  return (
    <div className="space-y-3">
      {/* Clean Minimal Top Controls: GlassTabs + Single Subtle Export Menu */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center justify-between gap-2">
          <GlassTabs
            aria-label="행정구역 지도 단위"
            size="sm"
            value={mapLevel}
            onValueChange={(next) => {
              setMapLevel(next)
              setSelectedName(null)
            }}
            options={[
              { value: 'sido', label: '광역시도' },
              { value: 'sigungu', label: '시군구' },
            ]}
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="size-3.5" />
              저장
            </button>

            {exportOpen && (
              <>
                <div
                  role="presentation"
                  onClick={() => setExportOpen(false)}
                  className="fixed inset-0 z-20"
                />
                <div className="absolute right-0 z-30 mt-1.5 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="size-3.5 text-sky-600" />
                    지도 PNG 저장
                  </button>
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileSpreadsheet className="size-3.5 text-emerald-600" />
                    순위 엑셀(.xlsx)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Horizontal Swipeable Indicator Chips + 162-Indicator Drawer Button */}
        <div className="no-scrollbar mt-2.5 flex snap-x items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => openIndicatorDrawer('map')}
            className="inline-flex shrink-0 snap-start cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11.5px] font-bold text-sky-700 transition hover:bg-sky-100 active:scale-95 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
          >
            <Layers className="size-3" />
            전체 {totalCatalogCount}종
            <ChevronDown className="size-3" />
          </button>

          {quickChips.map((chip) => {
            const active = chip.id === indicatorId
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setIndicatorId(chip.id)}
                className={`shrink-0 snap-start cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition ${
                  active
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>

        {/* KOSIS Sub-category selector (e.g., 지역안전등급 6개 분야, 고용률 계/남/여, 녹지율) */}
        {subOptions.length > 1 && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2 dark:border-slate-800">
            <span className="shrink-0 text-[10.5px] font-semibold text-slate-400">세부분류</span>
            {subOptions.map((opt) => {
              const active = opt.code === activeSubCode
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() =>
                    void loadIndicator(indicatorId, false, {
                      label: indicatorShortLabel,
                      orgId: envelope?.data?.orgId,
                      subCode: opt.code,
                    })
                  }
                  className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        )}
      </section>

      {envelope && envelope.status !== 'live' && (
        <ApiStatusBanner
          compact
          status={envelope.status}
          requiredKey={envelope.requiredKey}
          title={`${indicatorLabel} 실데이터 대기`}
          errorDetail={envelope.errorDetail}
          onOpenSettings={() => setActiveTab('pocketbook')}
          onRetry={() => void loadIndicator(indicatorId, true)}
        />
      )}

      {/* Map Canvas with Subtle Native-Map Vertical Zoom Pill in Bottom-Right Corner */}
      <div className="relative">
        <KoreaChoroplethMap
          ref={mapRef}
          level={mapLevel}
          rows={rows}
          indicatorLabel={indicatorLabel}
          unit={indicatorUnit}
          decimals={indicatorDecimals}
          theme={theme}
          selectedRegionName={activeName}
          pinnedRegionName={mapLevel === 'sigungu' ? pinnedRegion?.fullName : pinnedRegion?.sidoName}
          onSelectRegion={(name) => setSelectedName(name)}
        />

        {/* Sleek Apple/Naver Maps Style Vertical Control Pill */}
        <div className="absolute right-2.5 bottom-3 z-20 flex flex-col overflow-hidden rounded-xl border border-slate-900/10 bg-white/90 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-900/90">
          <button
            type="button"
            aria-label="지도 확대"
            onClick={() => mapRef.current?.zoomIn()}
            className="flex size-8 cursor-pointer items-center justify-center text-slate-700 transition hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="size-3.5" />
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-slate-700/80" />
          <button
            type="button"
            aria-label="지도 축소"
            onClick={() => mapRef.current?.zoomOut()}
            className="flex size-8 cursor-pointer items-center justify-center text-slate-700 transition hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Minus className="size-3.5" />
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-slate-700/80" />
          <button
            type="button"
            aria-label="지도 초기화"
            onClick={() => {
              mapRef.current?.resetView()
              toast('지도를 초기 위치로 맞췄습니다')
            }}
            className="flex size-8 cursor-pointer items-center justify-center text-slate-700 transition hover:bg-slate-100 active:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Stacked Mobile Region Detail Sheet Card with Full National Position Gauge */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              {mapLevel === 'sigungu' ? '선택 시군구 상세' : '선택 시도 상세'}
            </div>
            <h3 className="mt-0.5 truncate text-base font-bold text-slate-900 dark:text-white">
              {activeName ?? '지도를 터치해 선택하세요'}
            </h3>
          </div>

          <button
            type="button"
            onClick={() =>
              togglePinIndicator({
                id: indicatorId,
                label: indicatorShortLabel,
                tblId: envelope?.data?.tblId,
                orgId: envelope?.data?.orgId,
              })
            }
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
              pinnedOnHome
                ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Star className={`size-3 ${pinnedOnHome ? 'fill-current' : ''}`} />
            {pinnedOnHome ? '홈 고정됨' : '홈에 고정'}
          </button>
        </div>

        <div className="mt-3 flex items-baseline justify-between rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-950/70">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[11px] text-slate-500">
              <span className="truncate">
                {indicatorLabel}
                {subOptions.length > 1 && activeSubCode
                  ? ` · ${subOptions.find((o) => o.code === activeSubCode)?.label ?? ''}`
                  : ''}
              </span>
              <MetricInfoButton
                guide={getIndicatorGuide({
                  indicatorId,
                  label: indicatorLabel,
                  unit: indicatorUnit,
                  agency: envelope?.source.agency,
                  tableId: envelope?.source.tableId,
                })}
              />
            </div>
            {isLoading ? (
              <div className="mt-1 h-6 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ) : selectedStatRow ? (
              <div className="mt-0.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatStatValue(selectedStatRow.value, indicatorUnit, indicatorDecimals)}
              </div>
            ) : envelope?.status === 'live' && mapLevel === 'sido' && rows.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setMapLevel('sigungu')
                  setSelectedName(null)
                }}
                className="mt-1 cursor-pointer text-xs font-semibold text-sky-600 underline underline-offset-2 dark:text-sky-400"
              >
                시군구 전용 지표입니다 · 시군구 지도로 보기 ›
              </button>
            ) : envelope?.status === 'live' ? (
              <div className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                해당 지자체 미공표 (통계 없음)
              </div>
            ) : (
              <div className="mt-1 text-xs text-amber-600">API 수신 대기</div>
            )}
          </div>
          {selectedStatRow && (
            <div className="shrink-0 text-right text-[11px] tabular-nums">
              <div className="text-slate-400">{formatPeriodLabel(selectedStatRow.period)}</div>
              {selectedStatRow.delta !== null && (
                <div className="mt-0.5 font-semibold text-sky-700 dark:text-sky-300">
                  {selectedStatRow.delta >= 0 ? '+' : ''}
                  {selectedStatRow.delta.toLocaleString('ko-KR', {
                    maximumFractionDigits: indicatorDecimals,
                  })}
                  {indicatorUnit}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Full Nationwide Position Bar (Rank + Top/Bottom % + Mean Comparison + Min-Avg-Max Track) */}
        {selectedStatRow && selectedRank && (
          <div className="mt-2.5">
            <NationalPositionBar
              variant="full"
              value={selectedStatRow.value}
              rank={selectedRank}
              totalCount={rows.length}
              distribution={levelDistribution}
              unit={indicatorUnit}
              decimals={indicatorDecimals}
              levelLabel={mapLevel === 'sigungu' ? '전국 시군구' : '전국 시도'}
            />
          </div>
        )}

        {selectedStatRow?.note && (
          <p className="mt-2 rounded-lg bg-sky-50/80 px-2.5 py-1.5 text-[11px] font-medium text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
            ※ {selectedStatRow.note}
          </p>
        )}

        {selectedStatRow && selectedStatRow.series.length > 1 && (
          <div className="mt-3">
            <TrendChart
              series={[{ name: selectedStatRow.regionName, points: selectedStatRow.series }]}
              unit={indicatorUnit}
              decimals={indicatorDecimals}
              theme={theme}
              height={155}
            />
          </div>
        )}

        {isSelectedSigungu ? (
          <div className="mt-3.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (selectedRegionMeta.code === pinnedRegion?.code) {
                  toast('이미 현재 기준 지자체입니다', { description: selectedRegionMeta.fullName })
                  return
                }
                setPinnedRegionCode(selectedRegionMeta.code)
                toast.success('기준 지자체 변경', { description: selectedRegionMeta.fullName })
              }}
              className={`flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition active:scale-[0.98] ${
                selectedRegionMeta.code === pinnedRegion?.code
                  ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Pin className="size-3.5" />
              {selectedRegionMeta.code === pinnedRegion?.code ? '내 지역 ✓' : '기준고정'}
            </button>
            <button
              type="button"
              onClick={() => toggleCompareCode(selectedRegionMeta.code)}
              className={`flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition active:scale-[0.98] ${
                compareCodes.includes(selectedRegionMeta.code)
                  ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <GitCompareArrows className="size-3.5" />
              {compareCodes.includes(selectedRegionMeta.code) ? '비교중' : '비교추가'}
            </button>
            <button
              type="button"
              onClick={() =>
                void toggleBookmark({
                  id: bookmarkId,
                  type: 'region',
                  targetCode: selectedRegionMeta.code,
                  title: selectedRegionMeta.fullName,
                  subtitle: `행정코드 ${selectedRegionMeta.code}`,
                })
              }
              className={`flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition active:scale-[0.98] ${
                isBookmarked(bookmarkId)
                  ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {isBookmarked(bookmarkId) ? (
                <BookmarkCheck className="size-3.5" />
              ) : (
                <Bookmark className="size-3.5" />
              )}
              {isBookmarked(bookmarkId) ? '저장됨' : '포켓북'}
            </button>
          </div>
        ) : (
          selectedRegionMeta && (
            <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMapLevel('sigungu')
                  const firstChild = regionsMeta?.sigungus.find((s) => s.sidoCode === selectedRegionMeta.code)
                  setSelectedName(firstChild?.fullName ?? null)
                }}
                className="flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-sky-600 text-xs font-semibold text-white transition hover:bg-sky-700 active:scale-[0.99]"
              >
                {selectedRegionMeta.name} 시군구 단위로 보기
              </button>
            </div>
          )
        )}

        <SourceFootnote source={envelope?.source} className="mt-3" />
      </section>
    </div>
  )
}
