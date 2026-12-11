import type { IncomingMessage, ServerResponse } from 'node:http'
import { clearCache } from '../lib/cache.js'
import { fetchAirQuality, fetchKmaLiveWeather, fetchKmaWarnings } from '../lib/datagokr.js'
import { getAllApiKeyStatuses } from '../lib/env.js'
import {
  fetchKosisAgePyramid,
  fetchKosisDynamicTable,
  fetchKosisELocalCatalog,
  fetchKosisIndicator,
} from '../lib/kosis.js'
import { KOSIS_INDICATORS } from '../lib/kosis-catalog.js'
import { fetchLofinFiscalBundle } from '../lib/lofin365.js'
import { fetchDisasterMessages } from '../lib/safetydata.js'

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

export function getSearchParams(req: IncomingMessage): URLSearchParams {
  const url = new URL(req.url || '/', 'http://localhost')
  return url.searchParams
}

export async function handleHealth(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const params = getSearchParams(req)
  let cleared = 0
  if (params.get('clearCache') === '1') {
    cleared = clearCache()
  }
  sendJson(res, 200, {
    ok: true,
    zeroHardcodedData: true,
    serverTime: new Date().toISOString(),
    clearedCacheEntries: cleared,
    keys: getAllApiKeyStatuses(),
  })
}

export async function handleKosis(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const params = getSearchParams(req)
  const mode = params.get('mode') || 'indicator'
  const refresh = params.get('refresh') === '1'

  if (mode === 'catalog') {
    sendJson(res, 200, { indicators: KOSIS_INDICATORS })
    return
  }

  if (mode === 'e-local-catalog') {
    const result = await fetchKosisELocalCatalog(refresh)
    sendJson(res, 200, result)
    return
  }

  if (mode === 'table') {
    const tblId = params.get('tblId') || ''
    const orgId = params.get('orgId') || '101'
    const label = params.get('label') || undefined
    const subCode = params.get('subCode') || null
    const result = await fetchKosisDynamicTable({ tblId, orgId, label, subCode, forceRefresh: refresh })
    sendJson(res, 200, result)
    return
  }

  if (mode === 'pyramid') {
    const regionCode = params.get('regionCode') || '41460'
    const result = await fetchKosisAgePyramid(regionCode, refresh)
    sendJson(res, 200, result)
    return
  }

  const indicatorId = params.get('indicator') || 'population'
  const subCode = params.get('subCode') || null
  const result = await fetchKosisIndicator(indicatorId, refresh, subCode)
  sendJson(res, 200, result)
}

export async function handleRealtime(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const params = getSearchParams(req)
  const airKoreaSido = params.get('sido') || '경기'
  const keyword = params.get('keyword') || ''
  const nx = Number(params.get('nx') || 64)
  const ny = Number(params.get('ny') || 119)
  const refresh = params.get('refresh') === '1'

  const disasterKw = keyword.split(',')[0]?.trim() || ''

  // Parallel fetch across all 4 live Korean feeds (eliminates request waterfalls)
  const [airQuality, weather, warnings, disasters] = await Promise.all([
    fetchAirQuality(airKoreaSido, keyword, refresh),
    fetchKmaLiveWeather(Number.isFinite(nx) ? nx : 64, Number.isFinite(ny) ? ny : 119, refresh),
    fetchKmaWarnings(refresh),
    fetchDisasterMessages(disasterKw, refresh),
  ])

  sendJson(res, 200, {
    fetchedAt: new Date().toISOString(),
    airQuality,
    weather,
    warnings,
    disasters,
  })
}

export async function handleLofin(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const params = getSearchParams(req)
  const region = params.get('region') || '경기도 용인시'
  const year = params.get('year') || undefined
  const refresh = params.get('refresh') === '1'

  const result = await fetchLofinFiscalBundle(region, year, refresh)
  sendJson(res, 200, result)
}

export async function dispatchApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname
  if (pathname === '/api/health') {
    await handleHealth(req, res)
    return true
  }
  if (pathname === '/api/kosis') {
    await handleKosis(req, res)
    return true
  }
  if (pathname === '/api/realtime') {
    await handleRealtime(req, res)
    return true
  }
  if (pathname === '/api/lofin') {
    await handleLofin(req, res)
    return true
  }
  return false
}
