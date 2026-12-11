import { CloudOff, Database, ShieldCheck } from 'lucide-react'
import { formatPeriodLabel, formatTimestampKst } from '@/lib/indicators'
import type { ApiSourceMeta } from '@/lib/types'

interface SourceFootnoteProps {
  source?: ApiSourceMeta | null
  className?: string
}

export function SourceFootnote({ source, className = '' }: SourceFootnoteProps) {
  if (!source) return null
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 ${className}`}
    >
      <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
        <ShieldCheck className="size-3.5 text-sky-600 dark:text-sky-400" />
        출처: {source.agency}
      </span>
      {source.tableId && (
        <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
          <Database className="size-3 opacity-70" />
          {source.tableId}
        </span>
      )}
      {source.referencePeriod && <span>기준시점: {formatPeriodLabel(source.referencePeriod)}</span>}
      <span>수신: {formatTimestampKst(source.fetchedAt)}</span>
      {source.offlineCached && (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
          <CloudOff className="size-3" />
          오프라인 캐시
        </span>
      )}
    </div>
  )
}
