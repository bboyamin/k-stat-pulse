import { formatPercentileBadge, formatStatValue } from '@/lib/indicators'
import type { NationalDistribution } from '@/lib/types'

interface NationalPositionBarProps {
  value: number
  rank: number
  totalCount: number
  distribution: NationalDistribution | null
  unit: string
  decimals?: number
  variant?: 'compact' | 'full'
  levelLabel?: string
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function NationalPositionBar({
  value,
  rank,
  totalCount,
  distribution,
  unit,
  decimals = 1,
  variant = 'full',
  levelLabel = '전국 시군구',
}: NationalPositionBarProps) {
  const pctBadge = formatPercentileBadge(rank, totalCount)

  const hasDist =
    distribution !== null &&
    Number.isFinite(distribution.min) &&
    Number.isFinite(distribution.max) &&
    Number.isFinite(distribution.mean)

  const span = hasDist ? distribution.max - distribution.min : 0
  const valPct =
    hasDist && span > 0 ? clamp(((value - distribution.min) / span) * 100, 3, 97) : 50
  const meanPct =
    hasDist && span > 0 ? clamp(((distribution.mean - distribution.min) / span) * 100, 5, 95) : 50
  const diffFromMean = hasDist ? value - distribution.mean : null

  if (variant === 'compact') {
    return (
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-1 text-[10px] tabular-nums">
          <span className="font-semibold text-sky-700 dark:text-sky-300">
            {pctBadge.text}
          </span>
          {diffFromMean !== null && (
            <span className="truncate text-slate-400 dark:text-slate-500">
              평균대비 {diffFromMean >= 0 ? '+' : ''}
              {diffFromMean.toLocaleString('ko-KR', { maximumFractionDigits: decimals })}
            </span>
          )}
        </div>
        {hasDist && (
          <div
            className="relative h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800"
            aria-label={`전국 위치 ${rank}위/${totalCount}곳 (${pctBadge.text})`}
          >
            {/* Subtle highlight between national mean and this region */}
            <div
              className="absolute top-0 h-full rounded-full bg-sky-200/80 dark:bg-sky-900/70"
              style={{
                left: `${Math.min(meanPct, valPct)}%`,
                width: `${Math.max(2, Math.abs(valPct - meanPct))}%`,
              }}
            />
            {/* National average vertical tick */}
            <span
              className="absolute top-[-1px] h-2 w-0.5 -translate-x-1/2 rounded-full bg-slate-400/90 dark:bg-slate-500"
              style={{ left: `${meanPct}%` }}
              title={`전국 평균 ${formatStatValue(distribution.mean, unit, decimals)}`}
            />
            {/* Current municipality dot */}
            <span
              className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white bg-sky-600 shadow-xs dark:border-slate-900 dark:bg-sky-400"
              style={{ left: `${valPct}%` }}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11.5px]">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-900 tabular-nums dark:text-white">
            {levelLabel} {rank}위
          </span>
          <span className="text-[11px] text-slate-400 tabular-nums">/ {totalCount}곳</span>
          <span className="rounded-full bg-sky-600/12 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 tabular-nums dark:bg-sky-400/15 dark:text-sky-300">
            {pctBadge.text}
          </span>
        </div>

        {diffFromMean !== null && (
          <span className="text-[11px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
            평균 대비{' '}
            <strong
              className={
                diffFromMean >= 0
                  ? 'text-sky-700 dark:text-sky-300'
                  : 'text-slate-700 dark:text-slate-200'
              }
            >
              {diffFromMean >= 0 ? '+' : ''}
              {diffFromMean.toLocaleString('ko-KR', { maximumFractionDigits: decimals })}
              {unit}
            </strong>
          </span>
        )}
      </div>

      {hasDist && (
        <div className="mt-3">
          <div className="relative h-2 w-full rounded-full bg-slate-200/85 dark:bg-slate-800">
            {/* Highlighted range between mean and current value */}
            <div
              className="absolute top-0 h-full rounded-full bg-sky-500/35 dark:bg-sky-400/35"
              style={{
                left: `${Math.min(meanPct, valPct)}%`,
                width: `${Math.max(2, Math.abs(valPct - meanPct))}%`,
              }}
            />
            {/* National average tick */}
            <span
              className="absolute top-[-3px] h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-slate-500 dark:bg-slate-400"
              style={{ left: `${meanPct}%` }}
            />
            {/* Region position pin */}
            <span
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-600 shadow-sm dark:border-slate-900 dark:bg-sky-400"
              style={{ left: `${valPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
            <span className="truncate">최소 {formatStatValue(distribution.min, unit, decimals)}</span>
            <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-300">
              전국평균 {formatStatValue(distribution.mean, unit, decimals)}
            </span>
            <span className="truncate text-right">
              최대 {formatStatValue(distribution.max, unit, decimals)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
