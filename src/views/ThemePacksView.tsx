import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownUp,
  ChevronDown,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  ShieldAlert,
  Star,
} from 'lucide-react'
import { AgePyramidChart } from '@/components/charts/AgePyramidChart'
import { ApiStatusBanner } from '@/components/common/ApiStatusBanner'
import { MetricInfoButton } from '@/components/common/MetricInfoSheet'
import { NationalPositionBar } from '@/components/common/NationalPositionBar'
import { SourceFootnote } from '@/components/common/SourceFootnote'
import { GlassTabs } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'
import { fetchAgePyramidData, fetchLofinData } from '@/lib/api-client'
import { downloadExcelXlsx } from '@/lib/briefing'
import { CONCEPT_GUIDES, getIndicatorGuide } from '@/lib/indicator-guides'
import {
  formatPeriodLabel,
  formatStatValue,
  INDICATOR_MAP,
  THEME_PACKS,
} from '@/lib/indicators'
import type { AgePyramidDataset, ApiEnvelope, LofinFiscalBundle } from '@/lib/types'

function formatKrwCompact(won: number | null | undefined): string {
  if (won === null || won === undefined || !Number.isFinite(won)) return '—'
  const eok = won / 1e8
  if (Math.abs(eok) >= 10000) {
    const jo = Math.floor(eok / 10000)
    const remEok = Math.round(eok - jo * 10000)
    return `${jo.toLocaleString('ko-KR')}조 ${remEok.toLocaleString('ko-KR')}억`
  }
  return `${eok.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억`
}

export function ThemePacksView() {
  const {
    theme,
    pinnedRegion,
    setPinnedRegionCode,
    eLocalCatalog,
    isIndicatorPinned,
    togglePinIndicator,
    indicatorsById,
    loadingIndicators,
    loadIndicator,
    getIndicatorLabel,
    realtime,
    loadingRealtime,
    refreshRealtime,
    setActiveTab,
    activeThemePack,
    setActiveThemePack,
    activeThemeIndicatorId,
    setActiveThemeIndicatorId,
    openIndicatorDrawer,
  } = useAppState()

  const packId = activeThemePack
  const setPackId = setActiveThemePack
  const activeIndicatorId = activeThemeIndicatorId
  const setActiveIndicatorId = setActiveThemeIndicatorId

  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [pyramidEnv, setPyramidEnv] = useState<ApiEnvelope<AgePyramidDataset> | null>(null)
  const [loadingPyramid, setLoadingPyramid] = useState(false)
  const [lofinEnv, setLofinEnv] = useState<ApiEnvelope<LofinFiscalBundle> | null>(null)
  const [loadingLofin, setLoadingLofin] = useState(false)

  const currentPack = THEME_PACKS.find((p) => p.id === packId) ?? THEME_PACKS[0]
  const prevPackRef = useRef(packId)

  // Only reset activeIndicatorId when the user switches pack tab (preserve custom tbl:* selection!)
  useEffect(() => {
    if (prevPackRef.current !== packId) {
      prevPackRef.current = packId
      if (currentPack.indicatorIds.length > 0 && !activeIndicatorId.startsWith('tbl:')) {
        if (!currentPack.indicatorIds.includes(activeIndicatorId)) {
          setActiveIndicatorId(currentPack.indicatorIds[0])
        }
      }
    }
  }, [packId, currentPack, activeIndicatorId, setActiveIndicatorId])

  useEffect(() => {
    if (packId === 'safety') return
    if (activeIndicatorId && !indicatorsById[activeIndicatorId]) {
      void loadIndicator(activeIndicatorId, false)
    }
  }, [packId, activeIndicatorId, indicatorsById, loadIndicator])

  useEffect(() => {
    if (packId !== 'demographics' || !pinnedRegion) return
    let cancelled = false
    setLoadingPyramid(true)
    void fetchAgePyramidData(pinnedRegion.code, false)
      .then((res) => {
        if (!cancelled) setPyramidEnv(res)
      })
      .finally(() => {
        if (!cancelled) setLoadingPyramid(false)
      })
    return () => {
      cancelled = true
    }
  }, [packId, pinnedRegion])

  useEffect(() => {
    if (packId !== 'fiscal' || !pinnedRegion) return
    let cancelled = false
    setLoadingLofin(true)
    void fetchLofinData(pinnedRegion.fullName, undefined, false)
      .then((res) => {
        if (!cancelled) setLofinEnv(res)
      })
      .finally(() => {
        if (!cancelled) setLoadingLofin(false)
      })
    return () => {
      cancelled = true
    }
  }, [packId, pinnedRegion])

  const curatedMeta = INDICATOR_MAP.get(activeIndicatorId)
  const envelope = indicatorsById[activeIndicatorId]
  const isRankingLoading = Boolean(loadingIndicators[activeIndicatorId])

  const indicatorLabel =
    envelope?.data?.label ?? curatedMeta?.label ?? getIndicatorLabel(activeIndicatorId)
  const indicatorShortLabel =
    envelope?.data?.shortLabel ?? curatedMeta?.shortLabel ?? getIndicatorLabel(activeIndicatorId)
  const indicatorUnit = envelope?.data?.unit ?? curatedMeta?.unit ?? ''
  const indicatorDecimals = envelope?.data?.decimals ?? curatedMeta?.decimals ?? 1
  const subOptions = envelope?.data?.subOptions ?? []
  const activeSubCode = envelope?.data?.activeSubCode ?? null
  const totalCatalogCount =
    eLocalCatalog?.status === 'live' && eLocalCatalog.data ? eLocalCatalog.data.totalCount + 2 : 147
  const pinnedOnHome = isIndicatorPinned(activeIndicatorId)

  const rankedRows = useMemo(() => {
    if (envelope?.status !== 'live' || !envelope.data) return []
    const base = [...envelope.data.sigungus]
    return sortOrder === 'desc' ? base : base.reverse()
  }, [envelope, sortOrder])

  // Always compute canonical descending rank (1 = highest) for NationalPositionBar
  const pinnedCanonical = useMemo(() => {
    if (!pinnedRegion || envelope?.status !== 'live' || !envelope.data) return null
    const list = envelope.data.sigungus
    const idx = list.findIndex((r) => r.regionCode === pinnedRegion.code)
    if (idx < 0) return null
    return {
      rank: list[idx].rank || idx + 1,
      totalCount: list[idx].totalCount || list.length,
      row: list[idx],
    }
  }, [envelope, pinnedRegion])

  const maxRankedVal = useMemo(
    () => (rankedRows.length > 0 ? Math.max(...rankedRows.map((r) => Math.abs(r.value)), 1) : 1),
    [rankedRows],
  )

  const handleExportRankExcel = async () => {
    if (rankedRows.length === 0) {
      toast('내보낼 실데이터 순위가 없습니다')
      return
    }
    const outcome = await downloadExcelXlsx({
      filename: `전국순위_${indicatorShortLabel}.xlsx`,
      sheetName: `${indicatorShortLabel}_전국순위`,
      title: `전국 시군구 ${indicatorLabel} 순위`,
      headers: [
        '순위',
        '상위(%)',
        '행정코드',
        '지자체명',
        indicatorUnit ? `${indicatorLabel}(${indicatorUnit})` : indicatorLabel,
        '전기대비',
        '기준시점',
      ],
      rows: rankedRows.map((r, idx) => [
        r.rank || idx + 1,
        r.percentileTop,
        r.regionCode,
        r.regionName,
        r.value,
        r.delta ?? '',
        formatPeriodLabel(r.period),
      ]),
    })
    if (outcome === 'downloaded') {
      toast.success('전국 순위 엑셀(.xlsx) 저장 완료', {
        description: '파일 앱(다운로드 폴더)에서 확인하세요.',
      })
    } else if (outcome === 'shared') {
      toast.success('엑셀 파일 공유 완료')
    }
  }

  const isCustomSelected = !currentPack.indicatorIds.includes(activeIndicatorId)

  return (
    <div className="space-y-3.5">
      {/* Compact 4-Pack Segmented Liquid Glass Tabs */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex justify-center">
          <GlassTabs
            aria-label="공무 정책 테마팩"
            size="sm"
            className="w-full justify-between"
            value={packId}
            onValueChange={setPackId}
            options={[
              { value: 'demographics', label: '소멸' },
              { value: 'fiscal', label: '재정' },
              { value: 'welfare', label: '복지' },
              { value: 'safety', label: '안전' },
            ]}
          />
        </div>
        <div className="mt-3">
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">{currentPack.title}</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {currentPack.policyUseCase}
          </p>
        </div>
      </section>

      {/* Pack 4: Real-time Safety / Weather / Disasters */}
      {packId === 'safety' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
              {pinnedRegion?.name ?? '기준 지자체'} 실시간 안전 현황
            </h3>
            <button
              type="button"
              disabled={loadingRealtime}
              onClick={async () => {
                await refreshRealtime(true)
                toast.success('실시간 기상·대기·재난 피드를 갱신했습니다')
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`size-3.5 ${loadingRealtime ? 'animate-spin' : ''}`} />
              갱신
            </button>
          </div>

          {realtime?.warnings.status !== 'live' && (
            <ApiStatusBanner
              compact
              status={realtime?.warnings.status ?? 'not_configured'}
              requiredKey={realtime?.warnings.requiredKey ?? 'KMA_APIHUB_KEY'}
              title="기상청 실시간 특보 연동 대기"
              message={realtime?.warnings.message}
              errorDetail={realtime?.warnings.errorDetail}
              onOpenSettings={() => setActiveTab('pocketbook')}
            />
          )}

          {/* Weather Warnings Card */}
          <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
            <h4 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900 dark:text-white">
              <ShieldAlert className="size-4 text-amber-500" />
              전국 발효 기상특보 ({realtime?.warnings.data?.length ?? 0}건)
            </h4>
            <div className="mt-2.5 space-y-2">
              {realtime?.warnings.status === 'live' && realtime.warnings.data ? (
                realtime.warnings.data.length > 0 ? (
                  realtime.warnings.data.map((w, idx) => (
                    <div
                      key={`${w.announcedAt}-${idx}`}
                      className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30"
                    >
                      <div className="font-semibold text-amber-950 dark:text-amber-100">{w.title}</div>
                      <div className="mt-1 text-[10.5px] text-amber-700 dark:text-amber-300">
                        발표: {w.announcedAt}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">금일 발표된 기상특보가 없습니다.</p>
                )
              ) : (
                <p className="text-xs text-slate-400">API 연동 후 표시됩니다.</p>
              )}
            </div>
            <SourceFootnote source={realtime?.warnings.source} className="mt-3" />
          </section>

          {/* Disaster Messages Card */}
          <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
            <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
              관할 지자체 긴급재난문자
            </h4>
            <div className="mt-2.5 space-y-2">
              {realtime?.disasters.status === 'live' && realtime.disasters.data ? (
                realtime.disasters.data.length > 0 ? (
                  realtime.disasters.data.map((d) => (
                    <div
                      key={d.serialNo}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          {d.emergencyStep || d.disasterType || '재난문자'}
                        </span>
                        <span className="text-[10.5px] text-slate-400">{d.createdAt}</span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-800 dark:text-slate-200">
                        {d.message}
                      </p>
                      <p className="mt-1 text-[10.5px] text-slate-400">수신: {d.regionName}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    금일 {pinnedRegion?.name ?? '관할 지역'} 발송 긴급재난문자가 없습니다.
                  </p>
                )
              ) : (
                <p className="text-xs text-slate-400">SAFETYDATA_API_KEY 연동 후 표시됩니다.</p>
              )}
            </div>
            <SourceFootnote source={realtime?.disasters.source} className="mt-3" />
          </section>
        </div>
      ) : (
        <>
          {/* Demographics Special Card: 5-Year Age Pyramid & Local Extinction Risk Index */}
          {packId === 'demographics' && (
            <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                      {pinnedRegion?.name ?? '기준 지자체'} 인구피라미드 & 소멸위험
                    </h3>
                    <MetricInfoButton guide={CONCEPT_GUIDES.extinction_risk} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    20~39세 여성 ÷ 65세 이상 공식 산식
                  </p>
                </div>
                {pyramidEnv?.status === 'live' && pyramidEnv.data && (
                  <div className="shrink-0 rounded-xl bg-sky-50 px-2.5 py-1.5 text-right dark:bg-sky-950/60">
                    <div className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                      소멸위험지수
                    </div>
                    <div className="text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {pyramidEnv.data.extinctionRiskIndex ?? '—'}
                    </div>
                  </div>
                )}
              </div>

              {pyramidEnv?.status === 'live' && pyramidEnv.data && (
                <div className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {pyramidEnv.data.extinctionStage} · 기준 {formatPeriodLabel(pyramidEnv.data.period)}
                </div>
              )}

              <div className="mt-3">
                {loadingPyramid ? (
                  <div className="h-[300px] animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
                ) : pyramidEnv?.status === 'live' && pyramidEnv.data && pyramidEnv.data.bands.length > 0 ? (
                  <>
                    <AgePyramidChart bands={pyramidEnv.data.bands} theme={theme} />
                    <SourceFootnote source={pyramidEnv.source} className="mt-2" />
                  </>
                ) : (
                  <ApiStatusBanner
                    compact
                    status={pyramidEnv?.status ?? 'not_configured'}
                    requiredKey="KOSIS_API_KEY"
                    title="인구피라미드 연동 대기"
                    message={pyramidEnv?.message}
                    errorDetail={pyramidEnv?.errorDetail}
                    onOpenSettings={() => setActiveTab('pocketbook')}
                  />
                )}
              </div>
            </section>
          )}

          {/* Fiscal Pack: LOFIN365 Mobile Budget & Daily Sector Execution */}
          {packId === 'fiscal' && (
            <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
                      {pinnedRegion?.name ?? '기준 지자체'} 지방재정365 심화 예산
                    </h3>
                    <MetricInfoButton guide={CONCEPT_GUIDES.lofin_fiscal} />
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-400">
                    세출규모 · 1인당예산 · 재정수지 · 채무 · 일일집행
                  </p>
                </div>
                {lofinEnv?.status === 'live' && pinnedRegion && (
                  <button
                    type="button"
                    aria-label="재정 갱신"
                    onClick={async () => {
                      setLoadingLofin(true)
                      try {
                        const res = await fetchLofinData(pinnedRegion.fullName, undefined, true)
                        setLofinEnv(res)
                        toast.success('지방재정365 최신 데이터 갱신 완료')
                      } finally {
                        setLoadingLofin(false)
                      }
                    }}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <RefreshCw className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-3">
                {loadingLofin ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                    ))}
                  </div>
                ) : lofinEnv?.status === 'live' && lofinEnv.data ? (
                  <div className="space-y-3.5">
                    {lofinEnv.data.matchedRegion && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
                          <div className="text-[10.5px] font-semibold text-slate-500">
                            세출예산 총계 ({lofinEnv.data.fiscalYear})
                          </div>
                          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                            {formatKrwCompact(lofinEnv.data.matchedRegion.totalBudgetMillion)}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            일반회계 {formatKrwCompact(lofinEnv.data.matchedRegion.generalAccountMillion)}
                          </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
                          <div className="text-[10.5px] font-semibold text-slate-500">주민 1인당 예산</div>
                          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                            {lofinEnv.data.matchedRegion.perCapitaBudgetThousand !== null
                              ? `${(lofinEnv.data.matchedRegion.perCapitaBudgetThousand / 10).toLocaleString('ko-KR', {
                                  maximumFractionDigits: 1,
                                })}만원`
                              : '—'}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {lofinEnv.data.matchedRegion.perCapitaBudgetThousand?.toLocaleString('ko-KR')}천원
                          </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
                          <div className="text-[10.5px] font-semibold text-slate-500">통합재정수지비율</div>
                          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                            {lofinEnv.data.matchedRegion.fiscalBalanceRate !== null
                              ? `${lofinEnv.data.matchedRegion.fiscalBalanceRate.toFixed(2)}%`
                              : '—'}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">당초예산 기준</div>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
                          <div className="text-[10.5px] font-semibold text-slate-500">
                            예산대비 채무 ({lofinEnv.data.debtYear})
                          </div>
                          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                            {lofinEnv.data.matchedRegion.debtRatio !== null
                              ? `${lofinEnv.data.matchedRegion.debtRatio.toFixed(2)}%`
                              : '—'}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            잔액 {formatKrwCompact(lofinEnv.data.matchedRegion.debtAmountMillion)}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Mobile 1-Column Daily Sector Execution Progress Bars */}
                    {lofinEnv.data.dailySectorExecutions.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            분야별 일일 집행률 ({lofinEnv.data.dailyExecDate})
                          </span>
                          <span className="text-[10.5px] text-slate-400">지출 / 예산현액</span>
                        </div>
                        <div className="space-y-2">
                          {lofinEnv.data.dailySectorExecutions.slice(0, 8).map((sec) => (
                            <div
                              key={sec.fieldName}
                              className="rounded-xl border border-slate-100 bg-slate-50/75 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {sec.fieldName}
                                </span>
                                <span className="font-bold text-sky-700 tabular-nums dark:text-sky-300">
                                  {sec.executionRatePct !== null ? `${sec.executionRatePct}%` : '—'}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-sky-600"
                                  style={{ width: `${Math.min(Math.max(sec.executionRatePct ?? 0, 0), 100)}%` }}
                                />
                              </div>
                              <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
                                <span>지출 {formatKrwCompact(sec.spentWon)}</span>
                                <span>현액 {formatKrwCompact(sec.budgetCurrentWon)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <SourceFootnote source={lofinEnv.source} />
                  </div>
                ) : (
                  <ApiStatusBanner
                    compact
                    status={lofinEnv?.status ?? 'not_configured'}
                    requiredKey="LOFIN365_API_KEY"
                    title="지방재정365 Open API 연동 대기"
                    message={lofinEnv?.message}
                    errorDetail={lofinEnv?.errorDetail}
                    onOpenSettings={() => setActiveTab('pocketbook')}
                  />
                )}
              </div>
            </section>
          )}

          {/* Mobile Native Ranking List — supports ALL 164 Sigungu KOSIS Indicators */}
          <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => openIndicatorDrawer('themes')}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11.5px] font-bold text-sky-700 transition hover:bg-sky-100 active:scale-95 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
              >
                <Layers className="size-3" />
                전체 {totalCatalogCount}종
                <ChevronDown className="size-3" />
              </button>

              {isCustomSelected && (
                <button
                  type="button"
                  onClick={() => setActiveIndicatorId(activeIndicatorId)}
                  className="shrink-0 cursor-pointer rounded-full bg-sky-600 px-3 py-1.5 text-[11.5px] font-semibold text-white"
                >
                  {indicatorShortLabel}
                </button>
              )}

              {currentPack.indicatorIds.map((id) => {
                const meta = INDICATOR_MAP.get(id)!
                const active = id === activeIndicatorId
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveIndicatorId(id)}
                    className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                )
              })}
            </div>

            {/* KOSIS Sub-category chips if available */}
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
                        void loadIndicator(activeIndicatorId, false, {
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

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                <ArrowDownUp className="size-3" />
                {sortOrder === 'desc' ? '상위 순' : '하위 순'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    togglePinIndicator({
                      id: activeIndicatorId,
                      label: indicatorShortLabel,
                      tblId: envelope?.data?.tblId,
                      orgId: envelope?.data?.orgId,
                    })
                  }
                  className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition active:scale-95 ${
                    pinnedOnHome
                      ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Star className={`size-3 ${pinnedOnHome ? 'fill-current' : ''}`} />
                  {pinnedOnHome ? '고정됨' : '홈 고정'}
                </button>
                <button
                  type="button"
                  onClick={handleExportRankExcel}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600" />
                  엑셀
                </button>
              </div>
            </div>

            {/* Active Indicator Header + Pinned Municipality Full National Position Gauge */}
            {envelope?.status === 'live' && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="truncate font-bold text-slate-900 dark:text-white">
                      {indicatorLabel}
                      {pinnedCanonical ? ` · ${pinnedCanonical.row.regionName}` : ''}
                    </span>
                    <MetricInfoButton
                      guide={getIndicatorGuide({
                        indicatorId: activeIndicatorId,
                        label: indicatorLabel,
                        unit: indicatorUnit,
                        agency: envelope?.source.agency,
                        tableId: envelope?.source.tableId,
                      })}
                    />
                  </div>
                  {pinnedCanonical ? (
                    <span className="shrink-0 font-bold text-sky-700 tabular-nums dark:text-sky-300">
                      {formatStatValue(pinnedCanonical.row.value, indicatorUnit, indicatorDecimals)}
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10.5px] font-semibold text-slate-400">
                      {pinnedRegion?.name ?? '기준 지역'} 미공표
                    </span>
                  )}
                </div>
                {pinnedCanonical && (
                  <NationalPositionBar
                    variant="full"
                    value={pinnedCanonical.row.value}
                    rank={pinnedCanonical.rank}
                    totalCount={pinnedCanonical.totalCount}
                    distribution={envelope?.data?.distribution ?? null}
                    unit={indicatorUnit}
                    decimals={indicatorDecimals}
                  />
                )}
              </div>
            )}

            {isRankingLoading && rankedRows.length === 0 ? (
              <div className="mt-3 space-y-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                ))}
              </div>
            ) : envelope && envelope.status !== 'live' ? (
              <div className="mt-3">
                <ApiStatusBanner
                  compact
                  status={envelope.status}
                  requiredKey={envelope.requiredKey}
                  title={`${indicatorLabel} 순위 연동 대기`}
                  errorDetail={envelope.errorDetail}
                  onOpenSettings={() => setActiveTab('pocketbook')}
                  onRetry={() => void loadIndicator(activeIndicatorId, true)}
                />
              </div>
            ) : (
              <div className="mt-3 space-y-1.5">
                {rankedRows.slice(0, 25).map((row, idx) => {
                  const isPinned = row.regionCode === pinnedRegion?.code
                  const pct = Math.min(100, Math.max(4, (Math.abs(row.value) / maxRankedVal) * 100))
                  return (
                    <button
                      key={row.regionCode}
                      type="button"
                      onClick={() => {
                        setPinnedRegionCode(row.regionCode)
                        toast.success('기준 지자체 변경', { description: row.regionName })
                      }}
                      className={`w-full cursor-pointer rounded-xl px-3 py-2.5 text-left transition active:scale-[0.99] ${
                        isPinned
                          ? 'bg-sky-50/90 ring-1 ring-sky-300 dark:bg-sky-950/50 dark:ring-sky-700'
                          : 'bg-slate-50/75 hover:bg-slate-100/80 dark:bg-slate-950/45 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="w-10 shrink-0 whitespace-nowrap text-[11px] font-bold text-slate-400 tabular-nums">
                            {row.rank || idx + 1}위
                          </span>
                          <span className="truncate font-semibold text-slate-900 dark:text-white">
                            {row.regionName}
                          </span>
                        </div>
                        <span className="shrink-0 font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatStatValue(row.value, indicatorUnit, indicatorDecimals)}
                        </span>
                      </div>
                      <div className="mt-1.5 ml-12 h-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${isPinned ? 'bg-sky-600' : 'bg-sky-500/60'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  )
                })}
                <SourceFootnote source={envelope?.source} className="pt-2" />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
