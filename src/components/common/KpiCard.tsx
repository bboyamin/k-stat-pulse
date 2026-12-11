import { ArrowDownRight, ArrowUpRight, KeyRound, Minus } from 'lucide-react'
import { NationalPositionBar } from '@/components/common/NationalPositionBar'
import { formatPeriodLabel, formatStatValue } from '@/lib/indicators'
import type { ApiEnvelopeStatus, NationalDistribution } from '@/lib/types'

interface KpiCardProps {
  label: string
  value: number | null
  unit: string
  decimals?: number
  delta?: number | null
  higherIsBetter?: boolean | null
  rank?: number | null
  totalCount?: number | null
  distribution?: NationalDistribution | null
  period?: string | null
  status: ApiEnvelopeStatus | 'loading'
  onClick?: () => void
}

export function KpiCard({
  label,
  value,
  unit,
  decimals = 1,
  delta,
  higherIsBetter,
  rank,
  totalCount,
  distribution = null,
  period,
  status,
  onClick,
}: KpiCardProps) {
  const isPositiveDelta = delta !== null && delta !== undefined && delta > 0
  const isNegativeDelta = delta !== null && delta !== undefined && delta < 0

  const deltaTone =
    delta === null || delta === undefined || delta === 0
      ? 'text-slate-400 dark:text-slate-500'
      : higherIsBetter === null || higherIsBetter === undefined
        ? 'text-sky-600 dark:text-sky-400'
        : (isPositiveDelta && higherIsBetter) || (isNegativeDelta && !higherIsBetter)
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-rose-600 dark:text-rose-400'

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/85 bg-white/95 p-3.5 text-left shadow-xs transition active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {rank && totalCount ? (
          <span className="shrink-0 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 tabular-nums dark:bg-sky-950/70 dark:text-sky-300">
            {rank}위
          </span>
        ) : null}
      </div>

      <div className="mt-1.5">
        {status === 'loading' ? (
          <div className="h-6 w-24 animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800" />
        ) : status === 'live' && value !== null ? (
          <div className="truncate text-[18px] font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {formatStatValue(value, unit, decimals)}
          </div>
        ) : status === 'live' ? (
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            미공표 지역
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <KeyRound className="size-3.5" />
            {status === 'not_configured' ? '연동 대기' : '조회 오류'}
          </div>
        )}
      </div>

      {/* Compact nationwide percentile & min-avg-max visual position gauge */}
      {status === 'live' && value !== null && rank && totalCount ? (
        <NationalPositionBar
          variant="compact"
          value={value}
          rank={rank}
          totalCount={totalCount}
          distribution={distribution}
          unit={unit}
          decimals={decimals}
        />
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-1 text-[10px]">
        {status === 'live' && value !== null && delta !== null && delta !== undefined ? (
          <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${deltaTone}`}>
            {isPositiveDelta ? (
              <ArrowUpRight className="size-3" />
            ) : isNegativeDelta ? (
              <ArrowDownRight className="size-3" />
            ) : (
              <Minus className="size-2.5" />
            )}
            {delta >= 0 ? '+' : ''}
            {delta.toLocaleString('ko-KR', { maximumFractionDigits: decimals })}
            {unit}
          </span>
        ) : (
          <span className="truncate text-slate-400 dark:text-slate-500">
            {status === 'live' && value === null
              ? '해당 지자체 통계 없음'
              : status === 'live'
                ? '공식 KOSIS 수신'
                : '실연동 전용'}
          </span>
        )}
        {status === 'live' && period && (
          <span className="shrink-0 text-[9.5px] text-slate-400">{formatPeriodLabel(period)}</span>
        )}
      </div>
    </button>
  )
}
