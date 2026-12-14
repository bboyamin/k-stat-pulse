import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, FileSpreadsheet, Plus, SlidersHorizontal, X } from 'lucide-react'
import {
  RadarCompareChart,
  type ChartExportHandle,
  type RadarAxisSpec,
  type RadarSeriesEntry,
} from '@/components/charts/RadarCompareChart'
import { ApiStatusBanner } from '@/components/common/ApiStatusBanner'
import { MetricInfoButton } from '@/components/common/MetricInfoSheet'
import { SourceFootnote } from '@/components/common/SourceFootnote'
import { GlassButton } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'
import { copyTextToClipboard, downloadDataUrlPng, downloadExcelXlsx } from '@/lib/briefing'
import { CONCEPT_GUIDES, getIndicatorGuide } from '@/lib/indicator-guides'
import {
  formatPercentileBadge,
  formatPeriodLabel,
  formatStatValue,
  INDICATOR_MAP,
  MIN_COMPARE_INDICATORS,
  SPECIAL_CITY_PRESETS,
} from '@/lib/indicators'

const BAR_COLORS = ['bg-sky-600', 'bg-violet-600', 'bg-teal-600', 'bg-amber-600', 'bg-rose-600']

export function CompareView() {
  const {
    theme,
    regionsMeta,
    compareCodes,
    setCompareCodes,
    toggleCompareCode,
    compareIndicators,
    toggleCompareIndicator,
    indicatorsById,
    loadingIndicators,
    loadIndicator,
    getIndicatorLabel,
    setActiveTab,
    openIndicatorDrawer,
  } = useAppState()

  const radarRef = useRef<ChartExportHandle>(null)
  const [addQuery, setAddQuery] = useState('')

  const compareIndicatorIds = useMemo(
    () => compareIndicators.map((c) => c.id),
    [compareIndicators],
  )

  useEffect(() => {
    const missing = compareIndicators.filter((c) => !indicatorsById[c.id])
    if (missing.length > 0) {
      void Promise.all(
        missing.map((c) => loadIndicator(c.id, false, { label: c.label, orgId: c.orgId })),
      )
    }
  }, [compareIndicators, indicatorsById, loadIndicator])

  const selectedRegions = useMemo(() => {
    if (!regionsMeta) return []
    return compareCodes
      .map((code) => regionsMeta.sigungus.find((s) => s.code === code))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
  }, [regionsMeta, compareCodes])

  const addMatches = useMemo(() => {
    const q = addQuery.trim().replace(/\s+/g, '')
    if (!q || !regionsMeta) return []
    return regionsMeta.sigungus
      .filter(
        (s) =>
          !compareCodes.includes(s.code) &&
          (s.fullName.replace(/\s+/g, '').includes(q) ||
            s.name.includes(q) ||
            s.subDistricts.some((sub) => sub.name.includes(q))),
      )
      .slice(0, 6)
  }, [addQuery, regionsMeta, compareCodes])

  const { radarAxes, radarEntries, hasLiveData } = useMemo(() => {
    const liveIds = compareIndicatorIds
      .filter((id) => {
        const env = indicatorsById[id]
        return env?.status === 'live' && env.data && env.data.sigungus.length > 0
      })
      .slice(0, 6)

    if (liveIds.length < 3 || selectedRegions.length === 0) {
      return {
        radarAxes: [] as RadarAxisSpec[],
        radarEntries: [] as RadarSeriesEntry[],
        hasLiveData: liveIds.length > 0,
      }
    }

    const axes: RadarAxisSpec[] = liveIds.map((id) => {
      const curated = INDICATOR_MAP.get(id)
      const label = curated?.shortLabel ?? indicatorsById[id]?.data?.shortLabel ?? getIndicatorLabel(id)
      return { key: id, label: label.slice(0, 7), max: 100 }
    })

    const ranges = new Map<string, { min: number; max: number }>()
    for (const id of liveIds) {
      const rows = indicatorsById[id].data!.sigungus
      const vals = rows.map((r) => r.value)
      ranges.set(id, { min: Math.min(...vals), max: Math.max(...vals) })
    }

    const entries: RadarSeriesEntry[] = selectedRegions.map((reg) => {
      const values = liveIds.map((id) => {
        const rows = indicatorsById[id].data!.sigungus
        const row = rows.find((r) => r.regionCode === reg.code)
        const range = ranges.get(id)!
        if (!row) return 0
        const span = range.max - range.min
        if (span === 0) return 50
        return Number((((row.value - range.min) / span) * 100).toFixed(1))
      })
      return { name: reg.name, values }
    })

    return { radarAxes: axes, radarEntries: entries, hasLiveData: true }
  }, [compareIndicatorIds, indicatorsById, selectedRegions, getIndicatorLabel])

  const handleExportPng = async () => {
    const url = radarRef.current?.exportPng()
    if (!url) {
      toast('저장할 레이더 차트 데이터가 없습니다')
      return
    }
    const outcome = await downloadDataUrlPng(`지자체비교_${selectedRegions.map((r) => r.name).join('_')}.png`, url)
    if (outcome === 'downloaded') {
      toast.success('비교 레이더 PNG 저장 완료', { description: '파일 앱(다운로드 폴더)에서 확인하세요.' })
    } else if (outcome === 'shared') {
      toast.success('레이더 이미지 공유 완료')
    }
  }

  const handleExportExcel = async () => {
    if (!hasLiveData) {
      toast('내보낼 비교 데이터가 없습니다')
      return
    }
    const headers = ['지표', '단위', '전국평균', '기준시점', ...selectedRegions.map((r) => r.fullName)]
    const rows = compareIndicatorIds.map((id) => {
      const curated = INDICATOR_MAP.get(id)
      const env = indicatorsById[id]
      const list = env?.status === 'live' ? env.data?.sigungus ?? [] : []
      return [
        env?.data?.label ?? curated?.label ?? getIndicatorLabel(id),
        env?.data?.unit ?? curated?.unit ?? '',
        env?.data?.distribution?.mean !== undefined
          ? Number(env.data.distribution.mean.toFixed(env.data.decimals ?? curated?.decimals ?? 1))
          : '',
        env?.data?.latestPeriod ? formatPeriodLabel(env.data.latestPeriod) : '',
        ...selectedRegions.map((reg) => list.find((r) => r.regionCode === reg.code)?.value ?? ''),
      ]
    })
    const outcome = await downloadExcelXlsx({
      filename: `지자체비교_${selectedRegions.map((r) => r.name).join('_')}.xlsx`,
      sheetName: '지자체_비교',
      title: `지자체 비교 (${selectedRegions.map((r) => r.name).join(' · ')})`,
      headers,
      rows,
    })
    if (outcome === 'downloaded') {
      toast.success('비교 엑셀(.xlsx) 저장 완료', {
        description: '파일 앱(다운로드 폴더)에서 확인하세요.',
      })
    } else if (outcome === 'shared') {
      toast.success('비교 엑셀 공유 완료')
    }
  }

  const handleCopySummary = async () => {
    if (!hasLiveData) {
      toast('복사할 비교 수치가 아직 없습니다')
      return
    }
    const lines: string[] = [
      `[지자체 벤치마킹 비교: ${selectedRegions.map((r) => r.name).join(' · ')}]`,
      '',
    ]
    for (const id of compareIndicatorIds) {
      const curated = INDICATOR_MAP.get(id)
      const env = indicatorsById[id]
      if (env?.status !== 'live' || !env.data) continue
      const unit = env.data.unit ?? curated?.unit ?? ''
      const decimals = env.data.decimals ?? curated?.decimals ?? 1
      const shortLabel = curated?.shortLabel ?? env.data.shortLabel ?? getIndicatorLabel(id)
      const list = env.data.sigungus
      const cells = selectedRegions.map((reg) => {
        const found = list.find((r) => r.regionCode === reg.code)
        return `${reg.name} ${formatStatValue(found?.value, unit, decimals)}${found ? `(${found.rank}위)` : ''}`
      })
      lines.push(`• ${shortLabel}(${formatPeriodLabel(env.data.latestPeriod)}): ${cells.join(' / ')}`)
    }
    lines.push('', '※ 출처: 통계청 KOSIS · 행정안전부 공식 Open API')
    const copied = await copyTextToClipboard(lines.join('\n'))
    if (copied) toast.success('지자체 비교 요약문을 복사했습니다')
    else toast.error('클립보드 복사에 실패했습니다')
  }

  const primaryEnv = indicatorsById[compareIndicatorIds[0] ?? 'population']

  return (
    <div className="space-y-3.5">
      {/* Compact Preset & Selected Municipalities Card */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-bold text-slate-900 dark:text-white">
            지자체 1:N 벤치마킹 ({selectedRegions.length}/5)
          </h2>
        </div>

        {/* Horizontal Swipeable Presets */}
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
          {SPECIAL_CITY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setCompareCodes([...preset.codes])
                toast.success(preset.label)
              }}
              className="shrink-0 cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {preset.label.split(' (')[0]}
            </button>
          ))}
        </div>

        {/* Selected Municipality Chips */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {selectedRegions.map((reg, idx) => (
            <span
              key={reg.code}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-2 pl-2.5 text-[11.5px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100"
            >
              <span className={`size-2 rounded-full ${BAR_COLORS[idx % BAR_COLORS.length]}`} />
              {reg.name}
              <button
                type="button"
                aria-label={`${reg.name} 제외`}
                onClick={() => toggleCompareCode(reg.code)}
                className="cursor-pointer rounded-full p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>

        {/* Add Municipality Search */}
        {compareCodes.length < 5 && (
          <div className="relative mt-2.5">
            <GlassInput
              size="sm"
              className="w-full"
              start={<Plus className="size-3.5 opacity-60" />}
              placeholder="비교 지자체 추가 검색…"
              clearLabel="지우기"
              value={addQuery}
              onValueChange={setAddQuery}
            />
            {addMatches.length > 0 && (
              <div className="absolute right-0 left-0 z-30 mt-1.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {addMatches.map((m) => (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => {
                      toggleCompareCode(m.code)
                      setAddQuery('')
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-sky-50 dark:hover:bg-slate-800"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">{m.fullName}</span>
                    <span className="font-mono text-[10px] text-slate-400">{m.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Single Hero Liquid Glass CTA + Clean Flat Export Buttons */}
        <div className="mt-3 flex items-center gap-2">
          <GlassButton
            size="sm"
            material="tinted"
            className="flex-1 bg-sky-600 text-white"
            icon={<Copy className="size-3.5" />}
            iconPosition="start"
            onClick={handleCopySummary}
          >
            비교 요약 복사
          </GlassButton>
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="size-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="size-3.5 text-emerald-600" />
            엑셀
          </button>
        </div>
      </section>

      {primaryEnv && primaryEnv.status !== 'live' && (
        <ApiStatusBanner
          compact
          status={primaryEnv.status}
          requiredKey={primaryEnv.requiredKey}
          title="벤치마킹 실데이터 대기"
          errorDetail={primaryEnv.errorDetail}
          onOpenSettings={() => setActiveTab('pocketbook')}
          onRetry={() =>
            void Promise.all(
              compareIndicators.map((c) => loadIndicator(c.id, true, { label: c.label, orgId: c.orgId })),
            )
          }
        />
      )}

      {/* Radar Chart Card */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center gap-1">
          <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
            다차원 상대 위치 레이더
          </h3>
          <MetricInfoButton guide={CONCEPT_GUIDES.radar_compare} />
        </div>
        <p className="mt-0.5 text-[11px] text-slate-400">
          전국 시군구 대비 0~100 정규화 (상위 6개 비교지표 기준)
        </p>
        <div className="mt-2">
          {radarAxes.length >= 3 ? (
            <RadarCompareChart ref={radarRef} axes={radarAxes} entries={radarEntries} theme={theme} />
          ) : (
            <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800">
              공식 API 3개 이상 수신 시 표시됩니다
            </div>
          )}
        </div>
      </section>

      {/* Mobile-Native Per-Indicator Horizontal Comparison Bar Cards + National Rank */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-[13px] font-bold text-slate-900 dark:text-white">
            지표별 상세 비교 ({compareIndicators.length}종)
          </h3>
          <button
            type="button"
            onClick={() => openIndicatorDrawer('compare')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-sky-200 bg-sky-50/90 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition hover:bg-sky-100 active:scale-95 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
          >
            <SlidersHorizontal className="size-3" />
            비교 지표 추가·편집
          </button>
        </div>

        {compareIndicators.map((ind) => {
          const id = ind.id
          const curated = INDICATOR_MAP.get(id)
          const env = indicatorsById[id]
          const list = env?.status === 'live' ? env.data?.sigungus ?? [] : []
          const label = env?.data?.label ?? curated?.label ?? getIndicatorLabel(id)
          const unit = env?.data?.unit ?? curated?.unit ?? ''
          const decimals = env?.data?.decimals ?? curated?.decimals ?? 1
          const mean = env?.data?.distribution?.mean ?? null

          const entries = selectedRegions.map((reg, idx) => {
            const row = list.find((r) => r.regionCode === reg.code) ?? null
            return {
              region: reg,
              color: BAR_COLORS[idx % BAR_COLORS.length],
              row,
            }
          })
          const nums = entries.map((e) => e.row?.value).filter((v): v is number => v !== undefined)
          const maxVal = nums.length > 0 ? Math.max(...nums.map((n) => Math.abs(n)), 0.001) : 1

          return (
            <div
              key={id}
              className="rounded-2xl border border-slate-200/85 bg-white/95 p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/95"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1">
                  <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                    {label}
                  </span>
                  <MetricInfoButton
                    guide={getIndicatorGuide({
                      indicatorId: id,
                      label,
                      unit,
                      agency: env?.source.agency,
                      tableId: env?.source.tableId,
                    })}
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[10.5px] text-slate-400 tabular-nums">
                    {loadingIndicators[id]
                      ? '불러오는 중…'
                      : env?.status === 'live'
                        ? `${mean !== null ? `전국평균 ${formatStatValue(mean, unit, decimals)} · ` : ''}${formatPeriodLabel(env.data?.latestPeriod)}`
                        : '수신 대기'}
                  </span>
                  {compareIndicators.length > MIN_COMPARE_INDICATORS && (
                    <button
                      type="button"
                      aria-label={`${label} 비교에서 제거`}
                      onClick={() => toggleCompareIndicator(ind)}
                      className="flex size-5 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-slate-800"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 space-y-2">
                {entries.map(({ region, color, row }) => {
                  const value = row?.value ?? null
                  const pct = value !== null ? Math.min(100, Math.max(4, (Math.abs(value) / maxVal) * 100)) : 0
                  const isMax = value !== null && value === Math.max(...nums) && nums.length > 1
                  const pctBadge = row ? formatPercentileBadge(row.rank, row.totalCount) : null
                  return (
                    <div key={region.code} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {region.name}
                          </span>
                          {row && pctBadge && (
                            <span className="text-[10px] text-slate-400">
                              {row.rank}위 · {pctBadge.text}
                            </span>
                          )}
                        </div>
                        <span
                          className={
                            isMax
                              ? 'font-bold text-sky-700 dark:text-sky-300'
                              : 'font-medium text-slate-600 dark:text-slate-300'
                          }
                        >
                          {value !== null ? formatStatValue(value, unit, decimals) : '—'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        <SourceFootnote source={primaryEnv?.source} className="px-1" />
      </section>
    </div>
  )
}
