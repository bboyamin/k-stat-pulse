import { useEffect, useState } from 'react'
import {
  Bookmark,
  CheckCircle2,
  Database,
  ExternalLink,
  KeyRound,
  Pin,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { useAppState } from '@/hooks/useAppState'
import { formatPeriodLabel, formatTimestampKst } from '@/lib/indicators'
import { clearOfflineApiCache, listAllCachedApiRecords } from '@/lib/pocketbook-db'
import type { CachedApiRecord } from '@/lib/types'

export function PocketbookView() {
  const {
    health,
    refreshHealth,
    bookmarks,
    toggleBookmark,
    setPinnedRegionCode,
    setActiveTab,
    pinnedIndicators,
    loadELocalCatalog,
    loadIndicator,
    refreshRealtime,
  } = useAppState()

  const [cachedRecords, setCachedRecords] = useState<CachedApiRecord[]>([])
  const [checking, setChecking] = useState(false)

  const reloadOfflineRecords = async () => {
    const list = await listAllCachedApiRecords()
    setCachedRecords(list)
  }

  useEffect(() => {
    void reloadOfflineRecords()
  }, [])

  const handleRecheckApis = async () => {
    setChecking(true)
    try {
      await refreshHealth(true)
      const ids = [...new Set(['population', ...pinnedIndicators.map((p) => p.id)])]
      await Promise.all([
        ...ids.map((id) => {
          const pin = pinnedIndicators.find((p) => p.id === id)
          return loadIndicator(id, true, pin ? { label: pin.label, orgId: pin.orgId } : undefined)
        }),
        loadELocalCatalog(true),
        refreshRealtime(true),
      ])
      await reloadOfflineRecords()
      toast.success('공식 API 5종 동기화 완료')
    } finally {
      setChecking(false)
    }
  }

  const handleClearOfflineCache = async () => {
    await clearOfflineApiCache()
    await reloadOfflineRecords()
    toast('오프라인 캐시를 비웠습니다')
  }

  return (
    <div className="space-y-3.5">
      {/* Section 1: Bookmarked Regions */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <h2 className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900 dark:text-white">
          <Bookmark className="size-4 text-sky-600" />
          현장 포켓북 즐겨찾기 ({bookmarks.length})
        </h2>
        {bookmarks.length === 0 ? (
          <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            브리핑이나 지도 탭에서 자주 보는 지자체를 저장해 두면 출장·현장에서 원터치로 열 수 있습니다.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {bookmarks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-900 dark:text-white">{b.title}</div>
                  <div className="mt-0.5 truncate text-[10.5px] text-slate-500">{b.subtitle}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {b.type === 'region' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPinnedRegionCode(b.targetCode)
                        setActiveTab('briefing')
                        toast.success(b.title)
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-sky-600/12 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300"
                    >
                      <Pin className="size-3" />
                      열기
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="삭제"
                    onClick={() =>
                      void toggleBookmark({
                        id: b.id,
                        type: b.type,
                        targetCode: b.targetCode,
                        title: b.title,
                        subtitle: b.subtitle,
                      })
                    }
                    className="cursor-pointer rounded-full p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: 5 Official Open API Statuses (Single-Column Mobile List) */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-slate-900 dark:text-white">
              공식 Open API 연동 상태
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">Zero-Hardcoded-Data 실연동 전용</p>
          </div>
          <GlassButton
            size="sm"
            material="tinted"
            className="bg-sky-600 text-white"
            icon={<RefreshCw className={`size-3.5 ${checking ? 'animate-spin' : ''}`} />}
            iconPosition="start"
            onClick={handleRecheckApis}
          >
            동기화
          </GlassButton>
        </div>

        <div className="mt-3 space-y-2">
          {(health?.keys ?? []).map((item) => (
            <div
              key={item.key}
              className={`rounded-xl border p-3 ${
                item.configured
                  ? 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {item.configured ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <KeyRound className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.configured
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {item.configured ? 'LIVE' : '미설정'}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
                <code className="rounded bg-black/5 px-1.5 py-0.5 font-mono dark:bg-white/10">
                  {item.key}
                </code>
                <a
                  href={item.portalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-sky-600 dark:text-sky-400"
                >
                  포털
                  <ExternalLink className="size-2.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 3: Offline IndexedDB Cache */}
      <section className="rounded-2xl border border-slate-200/85 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900 dark:text-white">
              <Database className="size-4 text-teal-600" />
              오프라인 수신 캐시 ({cachedRecords.length}건)
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">실제 API 수신 기록만 로컬 보관</p>
          </div>
          {cachedRecords.length > 0 && (
            <button
              type="button"
              onClick={handleClearOfflineCache}
              className="h-8 cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              비우기
            </button>
          )}
        </div>

        {cachedRecords.length === 0 ? (
          <p className="mt-2.5 text-xs text-slate-400">저장된 오프라인 캐시가 없습니다.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {cachedRecords.map((rec) => (
              <div key={rec.cacheKey} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                    {rec.dataset}
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    {rec.agency} · {formatPeriodLabel(rec.referencePeriod)}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10.5px] text-slate-400">
                  {formatTimestampKst(rec.savedAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
