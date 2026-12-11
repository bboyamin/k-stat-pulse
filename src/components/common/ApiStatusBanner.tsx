import { AlertTriangle, ExternalLink, KeyRound, RefreshCw } from 'lucide-react'
import type { ApiEnvelopeStatus, ApiEnvKey } from '@/lib/types'

interface ApiStatusBannerProps {
  status: ApiEnvelopeStatus
  title: string
  message?: string
  errorDetail?: string
  requiredKey?: ApiEnvKey
  onOpenSettings?: () => void
  onRetry?: () => void
  compact?: boolean
}

const PORTAL_LINKS: Record<ApiEnvKey, { label: string; url: string }> = {
  KOSIS_API_KEY: { label: 'KOSIS Open API 발급', url: 'https://kosis.kr/openapi/' },
  KMA_APIHUB_KEY: { label: '기상청 API허브 발급', url: 'https://apihub.kma.go.kr' },
  DATA_GO_KR_API_KEY: { label: '공공데이터포털 발급', url: 'https://www.data.go.kr' },
  SAFETYDATA_API_KEY: { label: '재난안전데이터포털 발급', url: 'https://www.safetydata.go.kr' },
  LOFIN365_API_KEY: { label: '지방재정365 발급', url: 'https://www.lofin365.go.kr' },
}

export function ApiStatusBanner({
  status,
  title,
  message,
  errorDetail,
  requiredKey,
  onOpenSettings,
  onRetry,
  compact = false,
}: ApiStatusBannerProps) {
  if (status === 'live') return null

  const isNotConfigured = status === 'not_configured'
  const portal = requiredKey ? PORTAL_LINKS[requiredKey] : null

  return (
    <div
      className={`rounded-2xl border ${
        isNotConfigured
          ? 'border-amber-500/25 bg-amber-50/90 text-amber-950 dark:border-amber-400/25 dark:bg-amber-950/35 dark:text-amber-100'
          : 'border-rose-500/25 bg-rose-50/90 text-rose-950 dark:border-rose-400/25 dark:bg-rose-950/35 dark:text-rose-100'
      } ${compact ? 'p-3.5' : 'p-5'}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
            isNotConfigured
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
          }`}
        >
          {isNotConfigured ? <KeyRound className="size-4.5" /> : <AlertTriangle className="size-4.5" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{title}</h3>
            {requiredKey && (
              <code className="rounded-md bg-black/5 px-1.5 py-0.5 text-[11px] font-medium dark:bg-white/10">
                {requiredKey}
              </code>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed opacity-85">
            {message ||
              (isNotConfigured
                ? '무하드코딩 원칙에 따라 임의 샘플 수치를 표시하지 않습니다. .env.local에 공식 API 키를 입력하면 즉시 실데이터가 표시됩니다.'
                : '공식 Open API 응답을 수신하지 못했습니다.')}
          </p>
          {errorDetail && (
            <p className="mt-1.5 rounded-lg bg-black/5 px-2.5 py-1.5 font-mono text-[11px] break-all opacity-80 dark:bg-white/5">
              {errorDetail}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-8 cursor-pointer rounded-full bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                API 연동 상태 보기
              </button>
            )}
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-current/20 px-3 text-xs font-semibold transition hover:bg-black/5 dark:hover:bg-white/10"
              >
                <RefreshCw className="size-3.5" />
                다시 확인
              </button>
            )}
            {portal && (
              <a
                href={portal.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium underline-offset-2 hover:underline"
              >
                {portal.label}
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
