import { getCached, setCached } from './cache.ts'
import { getApiKey, normalizeServiceKeyForQuery } from './env.ts'
import { getKstTodayYmd } from './kma-grid.ts'
import type { ApiEnvelope } from './kosis.ts'

export interface DisasterMessageItem {
  serialNo: string
  createdAt: string
  regionName: string
  emergencyStep: string
  disasterType: string
  message: string
}

const DISASTER_TTL_MS = 5 * 60 * 1000 // 5 minutes

export async function fetchDisasterMessages(
  regionKeyword?: string,
  forceRefresh = false,
): Promise<ApiEnvelope<DisasterMessageItem[]>> {
  const now = new Date().toISOString()
  const rawKey = getApiKey('SAFETYDATA_API_KEY')
  const sourceBase = {
    agency: '행정안전부 재난안전데이터공유플랫폼',
    dataset: '긴급재난문자 (DSSP-IF-00247)',
    fetchedAt: now,
  }

  if (!rawKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'SAFETYDATA_API_KEY',
      source: sourceBase,
      message: '실시간 긴급재난문자 조회를 위해 SAFETYDATA_API_KEY(safetydata.go.kr)가 필요합니다.',
    }
  }

  const today = getKstTodayYmd()
  const cacheKey = `safetydata:dssp:${today}:${regionKeyword || 'all'}`
  if (!forceRefresh) {
    const cached = getCached<DisasterMessageItem[]>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          ...sourceBase,
          referencePeriod: today,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const encodedKey = normalizeServiceKeyForQuery(rawKey)
    const cleanKw = (regionKeyword || '').trim()
    let url =
      `https://www.safetydata.go.kr/V2/api/DSSP-IF-00247` +
      `?serviceKey=${encodedKey}&returnType=json&pageNo=1&numOfRows=30&crtDt=${today}`
    if (cleanKw) {
      url += `&rgnNm=${encodeURIComponent(cleanKw)}`
    }

    const res = await fetch(url, { signal: AbortSignal.timeout(12000) })
    const text = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`)

    const json = JSON.parse(text) as {
      header?: { resultCode?: string; resultMsg?: string; errorMsg?: string }
      body?: Array<Record<string, unknown>>
    }
    const resultCode = json.header?.resultCode
    if (resultCode && resultCode !== '00' && resultCode !== '03') {
      throw new Error(`재난문자 API 오류(${resultCode}): ${json.header?.errorMsg || json.header?.resultMsg}`)
    }

    const rows = Array.isArray(json.body) ? json.body : []
    const items: DisasterMessageItem[] = rows.map((r) => ({
      serialNo: String(r.SN ?? ''),
      createdAt: String(r.CRT_DT ?? ''),
      regionName: String(r.RCPTN_RGN_NM ?? ''),
      emergencyStep: String(r.EMRG_STEP_NM ?? ''),
      disasterType: String(r.DST_SE_NM ?? ''),
      message: String(r.MSG_CN ?? ''),
    }))

    const storedAt = setCached(cacheKey, items, DISASTER_TTL_MS)
    return {
      status: 'live',
      data: items,
      source: {
        ...sourceBase,
        referencePeriod: today,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'SAFETYDATA_API_KEY',
      source: sourceBase,
      message: '실시간 긴급재난문자를 불러오지 못했습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}
