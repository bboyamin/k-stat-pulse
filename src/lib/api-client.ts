import { readCachedApiResponse, saveLiveResponseToPocketbook } from './pocketbook-db'
import type {
  AgePyramidDataset,
  ApiEnvelope,
  ApiHealthResponse,
  ELocalCatalogDataset,
  IndicatorDataset,
  LofinFiscalBundle,
  RealtimeBundle,
  RegionsMeta,
} from './types'

const inflight = new Map<string, Promise<unknown>>()

function dedup<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key)
  if (existing) return existing as Promise<T>
  const promise = fn().finally(() => inflight.delete(key))
  inflight.set(key, promise)
  return promise
}

let regionsMetaCache: RegionsMeta | null = null

export async function fetchRegionsMeta(): Promise<RegionsMeta> {
  if (regionsMetaCache) return regionsMetaCache
  return dedup('geo:regions-meta', async () => {
    const res = await fetch('/geo/regions-meta.json')
    if (!res.ok) throw new Error(`행정구역 메타데이터 로드 실패 (${res.status})`)
    const data = (await res.json()) as RegionsMeta
    regionsMetaCache = data
    return data
  })
}

export async function fetchGeoJson(level: 'sido' | 'sigungu'): Promise<unknown> {
  const url = level === 'sido' ? '/geo/korea-sido.geojson' : '/geo/korea-sigungu.geojson'
  return dedup(`geo:${level}`, async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`행정경계 GeoJSON 로드 실패 (${res.status})`)
    return res.json()
  })
}

export async function fetchApiHealth(clearCache = false): Promise<ApiHealthResponse> {
  const url = clearCache ? '/api/health?clearCache=1' : '/api/health'
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`API 상태 확인 실패 (${res.status})`)
  return (await res.json()) as ApiHealthResponse
}

async function fetchEnvelopeWithOfflineFallback<T>(
  cacheKey: string,
  url: string,
): Promise<ApiEnvelope<T>> {
  try {
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const envelope = (await res.json()) as ApiEnvelope<T>
    if (envelope.status === 'live' && envelope.data !== null) {
      await saveLiveResponseToPocketbook({
        cacheKey,
        savedAt: new Date().toISOString(),
        agency: envelope.source.agency,
        dataset: envelope.source.dataset,
        referencePeriod: envelope.source.referencePeriod ?? null,
        payload: envelope,
      })
    }
    return envelope
  } catch (err) {
    const offline = await readCachedApiResponse<ApiEnvelope<T>>(cacheKey)
    if (offline?.payload?.status === 'live' && offline.payload.data !== null) {
      return {
        ...offline.payload,
        source: {
          ...offline.payload.source,
          offlineCached: true,
        },
      }
    }
    return {
      status: 'error',
      data: null,
      source: {
        agency: '네트워크 오류',
        dataset: cacheKey,
        fetchedAt: new Date().toISOString(),
      },
      message: navigator.onLine
        ? 'API 서버에 연결하지 못했습니다.'
        : '오프라인 상태이며 아직 저장된 공식 API 캐시가 없습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

export function fetchELocalCatalog(
  refresh = false,
): Promise<ApiEnvelope<ELocalCatalogDataset>> {
  const cacheKey = 'kosis:e-local-catalog'
  const url = `/api/kosis?mode=e-local-catalog${refresh ? '&refresh=1' : ''}`
  return dedup(refresh ? `${cacheKey}:r` : cacheKey, () =>
    fetchEnvelopeWithOfflineFallback<ELocalCatalogDataset>(cacheKey, url),
  )
}

export function fetchIndicatorData(
  indicatorId: string,
  refresh = false,
  opts?: { label?: string; orgId?: string; subCode?: string | null },
): Promise<ApiEnvelope<IndicatorDataset>> {
  const subPart = opts?.subCode ? `:${opts.subCode}` : ''
  const cacheKey = `kosis:indicator:${indicatorId}${subPart}`
  let url: string
  if (indicatorId.startsWith('tbl:')) {
    const tblId = indicatorId.slice(4)
    const q = new URLSearchParams({
      mode: 'table',
      tblId,
      orgId: opts?.orgId || '101',
      ...(opts?.label ? { label: opts.label } : {}),
      ...(opts?.subCode ? { subCode: opts.subCode } : {}),
      ...(refresh ? { refresh: '1' } : {}),
    })
    url = `/api/kosis?${q.toString()}`
  } else {
    const q = new URLSearchParams({
      indicator: indicatorId,
      ...(opts?.subCode ? { subCode: opts.subCode } : {}),
      ...(refresh ? { refresh: '1' } : {}),
    })
    url = `/api/kosis?${q.toString()}`
  }
  return dedup(refresh ? `${cacheKey}:r` : cacheKey, () =>
    fetchEnvelopeWithOfflineFallback<IndicatorDataset>(cacheKey, url),
  )
}

export function fetchAgePyramidData(
  regionCode: string,
  refresh = false,
): Promise<ApiEnvelope<AgePyramidDataset>> {
  const cacheKey = `kosis:pyramid:${regionCode}`
  const url = `/api/kosis?mode=pyramid&regionCode=${encodeURIComponent(regionCode)}${refresh ? '&refresh=1' : ''}`
  return dedup(refresh ? `${cacheKey}:r` : cacheKey, () =>
    fetchEnvelopeWithOfflineFallback<AgePyramidDataset>(cacheKey, url),
  )
}

export function fetchRealtimeData(params: {
  airKoreaSido: string
  keyword: string
  nx: number
  ny: number
  refresh?: boolean
}): Promise<RealtimeBundle> {
  const cacheKey = `realtime:${params.airKoreaSido}:${params.keyword}:${params.nx}:${params.ny}`
  const query = new URLSearchParams({
    sido: params.airKoreaSido,
    keyword: params.keyword,
    nx: String(params.nx),
    ny: String(params.ny),
    ...(params.refresh ? { refresh: '1' } : {}),
  })
  const url = `/api/realtime?${query.toString()}`

  return dedup(params.refresh ? `${cacheKey}:r` : cacheKey, async () => {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const bundle = (await res.json()) as RealtimeBundle
      const hasAnyLive =
        bundle.airQuality.status === 'live' ||
        bundle.weather.status === 'live' ||
        bundle.warnings.status === 'live' ||
        bundle.disasters.status === 'live'
      if (hasAnyLive) {
        await saveLiveResponseToPocketbook({
          cacheKey,
          savedAt: new Date().toISOString(),
          agency: '기상청·에어코리아·행안부',
          dataset: `${params.keyword || params.airKoreaSido} 실시간 현장 현황`,
          referencePeriod: bundle.airQuality.source.referencePeriod ?? bundle.weather.source.referencePeriod ?? null,
          payload: bundle,
        })
      }
      return bundle
    } catch (err) {
      const offline = await readCachedApiResponse<RealtimeBundle>(cacheKey)
      if (offline?.payload) {
        return {
          ...offline.payload,
          airQuality: {
            ...offline.payload.airQuality,
            source: { ...offline.payload.airQuality.source, offlineCached: true },
          },
          weather: {
            ...offline.payload.weather,
            source: { ...offline.payload.weather.source, offlineCached: true },
          },
          warnings: {
            ...offline.payload.warnings,
            source: { ...offline.payload.warnings.source, offlineCached: true },
          },
          disasters: {
            ...offline.payload.disasters,
            source: { ...offline.payload.disasters.source, offlineCached: true },
          },
        }
      }
      const now = new Date().toISOString()
      const errMsg = err instanceof Error ? err.message : String(err)
      const makeErr = (agency: string, dataset: string): ApiEnvelope<never> => ({
        status: 'error',
        data: null,
        source: { agency, dataset, fetchedAt: now },
        message: '실시간 API 서버 연결 실패',
        errorDetail: errMsg,
      })
      return {
        fetchedAt: now,
        airQuality: makeErr('에어코리아', '실시간 미세먼지'),
        weather: makeErr('기상청', '초단기실황'),
        warnings: makeErr('기상청', '기상특보'),
        disasters: makeErr('행안부', '긴급재난문자'),
      }
    }
  })
}

export function fetchLofinData(
  regionName = '경기도 용인시',
  year?: string,
  refresh = false,
): Promise<ApiEnvelope<LofinFiscalBundle>> {
  const cacheKey = `lofin:bundle:${year || 'auto'}:${regionName}`
  const query = new URLSearchParams({
    region: regionName,
    ...(year ? { year } : {}),
    ...(refresh ? { refresh: '1' } : {}),
  })
  const url = `/api/lofin?${query.toString()}`
  return dedup(refresh ? `${cacheKey}:r` : cacheKey, () =>
    fetchEnvelopeWithOfflineFallback<LofinFiscalBundle>(cacheKey, url),
  )
}
