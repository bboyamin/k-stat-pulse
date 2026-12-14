import { useMemo, useState } from 'react'
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  CloudSun,
  Copy,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Wind,
} from 'lucide-react'
import { TrendChart } from '@/components/charts/TrendChart'
import { ApiStatusBanner } from '@/components/common/ApiStatusBanner'
import { KpiCard } from '@/components/common/KpiCard'
import { MetricInfoButton } from '@/components/common/MetricInfoSheet'
import { SourceFootnote } from '@/components/common/SourceFootnote'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'
import {
  buildCivilServiceBriefingText,
  copyTextToClipboard,
  findRegionRank,
  type BriefingKpiSnapshot,
} from '@/lib/briefing'
import { CONCEPT_GUIDES } from '@/lib/indicator-guides'
import { INDICATOR_MAP } from '@/lib/indicators'

export function BriefingView() {
  const {
    theme,
    pinnedRegion,
    compareCodes,
    pinnedIndicators,
    eLocalCatalog,
    indicatorsById,
    loadingIndicators,
    loadIndicator,
    realtime,
    loadingRealtime,
    refreshRealtime,
    refreshHealth,
    setActiveTab,
    openMapWithIndicator,
    openThemePack,
    openIndicatorDrawer,
    isBookmarked,
    toggleBookmark,
  } = useAppState()

  const [memoExpanded, setMemoExpanded] = useState(false)
  const [refreshingAll, setRefreshingAll] = useState(false)

  const regionCode = pinnedRegion?.code ?? '41460'
  const bookmarkId = `region:${regionCode}`
  const bookmarked = isBookmarked(bookmarkId)
  const totalCatalogCount =
    eLocalCatalog?.status === 'live' && eLocalCatalog.data ? eLocalCatalog.data.totalCount + 2 : 147

  const kpiSnapshots = useMemo<BriefingKpiSnapshot[]>(() => {
    const out: BriefingKpiSnapshot[] = []
    for (const pin of pinnedIndicators) {
      const env = indicatorsById[pin.id]
      const curated = INDICATOR_MAP.get(pin.id)
      const found = findRegionRank(env, regionCode)
      if (env?.status === 'live' && env.data && found) {
        out.push({
          label: curated?.label ?? env.data.label ?? pin.label,
          row: found.row,
          rank: found.rank,
          totalCount: found.totalCount,
          unit: env.data.unit ?? curated?.unit ?? '',
          decimals: env.data.decimals ?? curated?.decimals ?? 1,
          agency: env.source.agency,
          period: env.data.latestPeriod,
          distribution: env.data.distribution,
        })
      }
    }
    return out
  }, [indicatorsById, pinnedIndicators, regionCode])

  const briefingText = useMemo(() => {
    if (!pinnedRegion) return null
    return buildCivilServiceBriefingText({
      region: pinnedRegion,
      kpis: kpiSnapshots,
      realtime,
    })
  }, [pinnedRegion, kpiSnapshots, realtime])

  const popEnv = indicatorsById.population
  const popRank = findRegionRank(popEnv, regionCode)

  const handleRefreshAll = async () => {
    if (refreshingAll) return
    setRefreshingAll(true)
    try {
      await refreshHealth(true)
      const ids = [...new Set(['population', ...pinnedIndicators.map((p) => p.id)])]
      await Promise.all([
        ...ids.map((id) => {
          const pin = pinnedIndicators.find((p) => p.id === id)
          return loadIndicator(id, true, pin ? { label: pin.label, orgId: pin.orgId } : undefined)
        }),
        refreshRealtime(true),
      ])
      toast.success('최신 공식 API 데이터를 갱신했습니다')
    } finally {
      setRefreshingAll(false)
    }
  }

  const handleCopyBriefing = async () => {
    if (!briefingText) {
      toast('복사할 실수신 통계가 아직 없습니다', {
        description: '포켓북 탭에서 API 연동 상태를 확인해 주세요.',
      })
      return
    }
    const copied = await copyTextToClipboard(briefingText)
    if (copied) {
      toast.success('1분 브리핑 요약문 복사 완료', {
        description: '보고서·메신저에 바로 붙여넣기 하세요.',
      })
    } else {
      toast.error('클립보드 복사에 실패했습니다')
    }
  }

  const anyKosisNotConfigured = pinnedIndicators.some(
    (pin) => indicatorsById[pin.id]?.status === 'not_configured',
  )

  const weatherData = realtime?.weather.status === 'live' ? realtime.weather.data : null
  const airData = realtime?.airQuality.status === 'live' ? realtime.airQuality.data : null
  const warningCount = realtime?.warnings.status === 'live' ? realtime.warnings.data?.length ?? 0 : null
  const disasterCount = realtime?.disasters.status === 'live' ? realtime.disasters.data?.length ?? 0 : null

  return (
    <div className="space-y-3.5">
      {/* Compact Live Weather + Air Quality + Alert Mobile Strip */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                실시간 현장
              </span>
              {pinnedRegion && pinnedRegion.subDistricts.length > 0 && (
                <span className="truncate text-[10.5px] text-slate-400">
                  {pinnedRegion.subDistricts.map((d) => d.name).join('·')}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => openThemePack('safety')}
            className="shrink-0 cursor-pointer text-[11px] font-semibold text-sky-600 dark:text-sky-400"
          >
            특보·재난 상세 ›
          </button>
        </div>

        {/* 3 Compact Live Tiles */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-950/70">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <CloudSun className="size-3.5 text-sky-500" />
              기온
            </div>
            {loadingRealtime ? (
              <div className="mt-1 h-5 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ) : weatherData ? (
              <>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                  {weatherData.temperatureC ?? '—'}°C
                </div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  습도 {weatherData.humidityPct ?? '—'}% · {weatherData.windSpeedMs ?? '—'}m/s
                </div>
              </>
            ) : (
              <div className="mt-1 text-[11px] font-medium text-amber-600">
                {realtime?.weather.status === 'error' ? '일시 오류' : '연동 대기'}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-950/70">
            <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <Wind className="size-3.5 text-teal-500" />
              대기질
            </div>
            {loadingRealtime ? (
              <div className="mt-1 h-5 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ) : airData ? (
              <>
                <div className="mt-0.5 flex items-baseline gap-1">
                  <span className="text-base font-bold text-teal-700 dark:text-teal-300">
                    {airData.khaiGrade}
                  </span>
                </div>
                <div className="truncate text-[10px] text-slate-400 tabular-nums">
                  {airData.stationName} · PM2.5 {airData.pm25 ?? '—'}
                </div>
              </>
            ) : (
              <div className="mt-1 text-[11px] font-medium text-amber-600">
                {realtime?.airQuality.status === 'error' ? '일시 오류' : '연동 대기'}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openThemePack('safety')}
            className="cursor-pointer rounded-xl bg-slate-50 px-2.5 py-2 text-left transition active:scale-[0.98] dark:bg-slate-950/70"
          >
            <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
              <ShieldAlert className="size-3.5 text-amber-500" />
              특보·재난
            </div>
            {loadingRealtime ? (
              <div className="mt-1 h-5 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ) : warningCount !== null || disasterCount !== null ? (
              <>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                  특보 {warningCount ?? 0}
                </div>
                <div className="text-[10px] text-slate-400 tabular-nums">
                  재난문자 {disasterCount ?? 0}건
                </div>
              </>
            ) : (
              <div className="mt-1 text-[11px] font-medium text-amber-600">
                {realtime?.warnings.status === 'error' ? '일시 오류' : '연동 대기'}
              </div>
            )}
          </button>
        </div>

        {/* Single Hero Liquid Glass CTA + Clean Flat Secondary Icons */}
        <div className="mt-3 flex items-center gap-2">
          <GlassButton
            size="sm"
            material="tinted"
            className="flex-1 bg-sky-600 text-white"
            icon={<Copy className="size-3.5" />}
            iconPosition="start"
            onClick={handleCopyBriefing}
          >
            1분 브리핑 복사
          </GlassButton>
          {pinnedRegion && (
            <button
              type="button"
              aria-label="포켓북 저장"
              onClick={() =>
                void toggleBookmark({
                  id: bookmarkId,
                  type: 'region',
                  targetCode: pinnedRegion.code,
                  title: pinnedRegion.fullName,
                  subtitle: `행정코드 ${pinnedRegion.code} · 격자 (${pinnedRegion.nx}, ${pinnedRegion.ny})`,
                })
              }
              className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition active:scale-95 ${
                bookmarked
                  ? 'border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-400'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
              }`}
            >
              {bookmarked ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
            </button>
          )}
          <button
            type="button"
            aria-label="실시간 새로고침"
            disabled={refreshingAll}
            onClick={() => void handleRefreshAll()}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
          >
            <RefreshCw className={`size-4 ${refreshingAll ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {anyKosisNotConfigured && (
        <ApiStatusBanner
          compact
          status="not_configured"
          requiredKey="KOSIS_API_KEY"
          title="공식 통계 Open API 연동 대기 중"
          onOpenSettings={() => setActiveTab('pocketbook')}
          onRetry={handleRefreshAll}
        />
      )}

      {/* Customizable Core Official KPI Cards + 162-Indicator Drawer Trigger */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-1">
            <h2 className="truncate text-[13px] font-bold text-slate-900 dark:text-white">
              {pinnedRegion?.name ?? '용인시'} 핵심 국가승인통계
            </h2>
            <MetricInfoButton guide={CONCEPT_GUIDES.national_position} />
          </div>
          <button
            type="button"
            onClick={() => openIndicatorDrawer('briefing')}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50/90 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-100 active:scale-95 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
          >
            <SlidersHorizontal className="size-3" />
            지표 편집 ({totalCatalogCount}종)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {pinnedIndicators.map((pin) => {
            const curated = INDICATOR_MAP.get(pin.id)
            const env = indicatorsById[pin.id]
            const isLoading = Boolean(loadingIndicators[pin.id])
            const found = findRegionRank(env, regionCode)
            const unit = env?.data?.unit ?? curated?.unit ?? ''
            const decimals = env?.data?.decimals ?? curated?.decimals ?? 1
            const higherIsBetter = env?.data?.higherIsBetter ?? curated?.higherIsBetter ?? null
            return (
              <KpiCard
                key={pin.id}
                label={curated?.shortLabel ?? env?.data?.shortLabel ?? pin.label}
                value={found?.row.value ?? null}
                unit={unit}
                decimals={decimals}
                delta={found?.row.delta}
                higherIsBetter={higherIsBetter}
                rank={found?.rank}
                totalCount={found?.totalCount}
                distribution={env?.data?.distribution ?? null}
                period={env?.data?.latestPeriod}
                status={isLoading ? 'loading' : env?.status ?? 'not_configured'}
                onClick={() =>
                  openMapWithIndicator(pin.id, { label: pin.label, orgId: pin.orgId })
                }
              />
            )
          })}
        </div>
      </section>

      {/* Compact Mobile Trend Chart */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
            주민등록 인구 월별 추이
          </h3>
          <button
            type="button"
            onClick={() => setActiveTab('compare')}
            className="cursor-pointer text-[11px] font-semibold text-sky-600 dark:text-sky-400"
          >
            지자체 {compareCodes.length}곳 비교 ›
          </button>
        </div>
        <div className="mt-2">
          {popRank && popRank.row.series.length > 0 ? (
            <>
              <TrendChart
                series={[{ name: pinnedRegion?.name ?? '기준 지자체', points: popRank.row.series }]}
                unit="명"
                decimals={0}
                theme={theme}
                height={185}
              />
              <SourceFootnote source={popEnv?.source} className="mt-2" />
            </>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800">
              KOSIS 실데이터 수신 대기 중
            </div>
          )}
        </div>
      </section>

      {/* Collapsible 1-Minute Briefing Report Card */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <button
          type="button"
          onClick={() => setMemoExpanded((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between text-left"
        >
          <div>
            <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
              1분 보고서 요약문 미리보기
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              고정 지표 {pinnedIndicators.length}종 · 전국 순위 · 상위% 자동 포함
            </p>
          </div>
          <ChevronDown
            className={`size-4 text-slate-400 transition-transform ${memoExpanded ? 'rotate-180' : ''}`}
          />
        </button>

        {memoExpanded && (
          <div className="mt-3">
            {briefingText ? (
              <pre className="max-h-60 overflow-y-auto rounded-xl bg-slate-50 p-3 font-sans text-[11.5px] leading-relaxed whitespace-pre-wrap text-slate-800 dark:bg-slate-950/80 dark:text-slate-200">
                {briefingText}
              </pre>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400 dark:bg-slate-950/80">
                실수신 공식 API 데이터가 준비되면 자동 생성됩니다.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
