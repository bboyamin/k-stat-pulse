import { getCached, setCached } from './cache.js'
import { getApiKey, normalizeServiceKeyForQuery } from './env.js'
import { getKmaUltraSrtBaseDateTime, getKstTodayYmd } from './kma-grid.js'
import type { ApiEnvelope } from './kosis.js'

export interface AirQualityReading {
  sidoName: string
  stationName: string
  dataTime: string
  pm10: number | null
  pm25: number | null
  o3: number | null
  khaiValue: number | null
  khaiGrade: string
  pm10Grade: string
  pm25Grade: string
}

export interface WeatherLiveReading {
  baseDate: string
  baseTime: string
  nx: number
  ny: number
  temperatureC: number | null
  humidityPct: number | null
  rainfall1hMm: number | null
  windSpeedMs: number | null
  precipitationType: string
}

export interface WeatherWarningItem {
  title: string
  announcedAt: string
  stationCode: string
}

const REALTIME_TTL_MS = 10 * 60 * 1000 // 10 minutes to respect AirKorea 500 req/day dev quota

function gradeLabel(code: string | undefined): string {
  switch (code) {
    case '1':
      return '좋음'
    case '2':
      return '보통'
    case '3':
      return '나쁨'
    case '4':
      return '매우나쁨'
    default:
      return '정보없음'
  }
}

function ptyLabel(code: string | undefined): string {
  switch (code) {
    case '0':
      return '없음'
    case '1':
      return '비'
    case '2':
      return '비/눈'
    case '3':
      return '눈'
    case '5':
      return '빗방울'
    case '6':
      return '빗방울눈날림'
    case '7':
      return '눈날림'
    default:
      return '확인중'
  }
}

function toNum(v: string | number | undefined): number | null {
  if (v === undefined || v === null) return null
  const s = String(v).trim()
  if (!s || s === '-' || s === '통신장애') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function detectDataGoKrXmlError(text: string): string | null {
  const errMsg = text.match(/<errMsg>([^<]+)<\/errMsg>/)?.[1]
  const returnAuthMsg = text.match(/<returnAuthMsg>([^<]+)<\/returnAuthMsg>/)?.[1]
  if (returnAuthMsg || errMsg) {
    return `${errMsg ?? 'API Error'}: ${returnAuthMsg ?? ''}`.trim()
  }
  return null
}

export async function fetchAirQuality(
  airKoreaSidoName: string,
  preferredKeyword?: string,
  forceRefresh = false,
): Promise<ApiEnvelope<AirQualityReading>> {
  const now = new Date().toISOString()
  const rawKey = getApiKey('DATA_GO_KR_API_KEY')
  const sourceBase = {
    agency: '한국환경공단 에어코리아',
    dataset: '시도별 실시간 측정정보 (ArpltnInforInqireSvc)',
    fetchedAt: now,
  }

  if (!rawKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'DATA_GO_KR_API_KEY',
      source: sourceBase,
      message: '에어코리아 실시간 대기질 조회를 위해 DATA_GO_KR_API_KEY가 필요합니다.',
    }
  }

  const cacheKey = `airkorea:${airKoreaSidoName}:${preferredKeyword || ''}`
  if (!forceRefresh) {
    const cached = getCached<AirQualityReading>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          ...sourceBase,
          referencePeriod: cached.value.dataTime,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const encodedKey = normalizeServiceKeyForQuery(rawKey)
    const url =
      `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty` +
      `?serviceKey=${encodedKey}` +
      `&returnType=json&numOfRows=100&pageNo=1&ver=1.3` +
      `&sidoName=${encodeURIComponent(airKoreaSidoName)}`

    const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
    const text = await res.text()
    const xmlErr = detectDataGoKrXmlError(text)
    if (xmlErr) throw new Error(xmlErr)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const json = JSON.parse(text) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string }
        body?: { items?: Array<Record<string, string>> }
      }
    }
    const code = json.response?.header?.resultCode
    if (code && code !== '00') {
      throw new Error(`에어코리아 오류(${code}): ${json.response?.header?.resultMsg}`)
    }

    const items = json.response?.body?.items ?? []
    if (items.length === 0) {
      throw new Error(`${airKoreaSidoName} 측정소 응답이 비어 있습니다.`)
    }

    const keywords = (preferredKeyword || '')
      .split(',')
      .map((k) => k.replace(/(시|군|구)$/, '').trim())
      .filter((k) => k.length >= 2)

    const matched =
      (keywords.length > 0
        ? items.find((i) => {
            const st = i.stationName || ''
            return keywords.some((kw) => st.includes(kw)) && toNum(i.pm10Value) !== null
          }) ??
          items.find((i) => {
            const st = i.stationName || ''
            return keywords.some((kw) => st.includes(kw))
          })
        : undefined) ??
      items.find((i) => toNum(i.pm10Value) !== null && toNum(i.pm25Value) !== null) ??
      items[0]

    const reading: AirQualityReading = {
      sidoName: matched.sidoName || airKoreaSidoName,
      stationName: matched.stationName || airKoreaSidoName,
      dataTime: matched.dataTime || '',
      pm10: toNum(matched.pm10Value),
      pm25: toNum(matched.pm25Value),
      o3: toNum(matched.o3Value),
      khaiValue: toNum(matched.khaiValue),
      khaiGrade: gradeLabel(matched.khaiGrade),
      pm10Grade: gradeLabel(matched.pm10Grade),
      pm25Grade: gradeLabel(matched.pm25Grade),
    }

    const storedAt = setCached(cacheKey, reading, REALTIME_TTL_MS)
    return {
      status: 'live',
      data: reading,
      source: {
        ...sourceBase,
        referencePeriod: reading.dataTime,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'DATA_GO_KR_API_KEY',
      source: sourceBase,
      message: `${airKoreaSidoName} 실시간 미세먼지 정보를 불러오지 못했습니다.`,
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function fetchKmaLiveWeather(
  nx: number,
  ny: number,
  forceRefresh = false,
): Promise<ApiEnvelope<WeatherLiveReading>> {
  const now = new Date().toISOString()
  const hubKey = getApiKey('KMA_APIHUB_KEY')
  const portalKey = getApiKey('DATA_GO_KR_API_KEY')
  const useApiHub = Boolean(hubKey)
  const sourceBase = {
    agency: useApiHub ? '기상청 API허브' : '기상청 (공공데이터포털)',
    dataset: '초단기실황 조회 (VilageFcstInfoService_2.0)',
    fetchedAt: now,
  }

  if (!hubKey && !portalKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KMA_APIHUB_KEY',
      source: sourceBase,
      message: '기상청 실시간 기상 관측을 위해 KMA_APIHUB_KEY 또는 DATA_GO_KR_API_KEY가 필요합니다.',
    }
  }

  const { baseDate, baseTime } = getKmaUltraSrtBaseDateTime()
  const cacheKey = `kma:ncst:${useApiHub ? 'hub' : 'portal'}:${nx}:${ny}:${baseDate}:${baseTime}`

  if (!forceRefresh) {
    const cached = getCached<WeatherLiveReading>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          ...sourceBase,
          referencePeriod: `${cached.value.baseDate} ${cached.value.baseTime}`,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const url = useApiHub
      ? `https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0/getUltraSrtNcst` +
        `?authKey=${encodeURIComponent(hubKey!)}` +
        `&pageNo=1&numOfRows=20&dataType=JSON` +
        `&base_date=${baseDate}&base_time=${baseTime}&nx=${nx}&ny=${ny}`
      : `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst` +
        `?serviceKey=${normalizeServiceKeyForQuery(portalKey!)}` +
        `&pageNo=1&numOfRows=20&dataType=JSON` +
        `&base_date=${baseDate}&base_time=${baseTime}&nx=${nx}&ny=${ny}`

    const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
    const text = await res.text()
    const xmlErr = detectDataGoKrXmlError(text)
    if (xmlErr) throw new Error(xmlErr)
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`)

    const json = JSON.parse(text) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string }
        body?: { items?: { item?: Array<{ category: string; obsrValue: string }> } }
      }
    }

    const code = json.response?.header?.resultCode
    if (code && code !== '00') {
      throw new Error(`기상청 오류(${code}): ${json.response?.header?.resultMsg}`)
    }

    const items = json.response?.body?.items?.item ?? []
    const byCat = new Map(items.map((i) => [i.category, i.obsrValue]))

    const reading: WeatherLiveReading = {
      baseDate,
      baseTime,
      nx,
      ny,
      temperatureC: toNum(byCat.get('T1H')),
      humidityPct: toNum(byCat.get('REH')),
      rainfall1hMm: toNum(byCat.get('RN1')),
      windSpeedMs: toNum(byCat.get('WSD')),
      precipitationType: ptyLabel(byCat.get('PTY')),
    }

    const storedAt = setCached(cacheKey, reading, REALTIME_TTL_MS)
    return {
      status: 'live',
      data: reading,
      source: {
        ...sourceBase,
        referencePeriod: `${baseDate} ${baseTime.slice(0, 2)}:${baseTime.slice(2)} KST`,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: useApiHub ? 'KMA_APIHUB_KEY' : 'DATA_GO_KR_API_KEY',
      source: sourceBase,
      message: '기상청 실시간 초단기실황을 불러오지 못했습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function fetchKmaWarnings(
  forceRefresh = false,
): Promise<ApiEnvelope<WeatherWarningItem[]>> {
  const now = new Date().toISOString()
  const hubKey = getApiKey('KMA_APIHUB_KEY')
  const portalKey = getApiKey('DATA_GO_KR_API_KEY')
  const useApiHub = Boolean(hubKey)
  const sourceBase = {
    agency: useApiHub ? '기상청 API허브' : '기상청 (공공데이터포털)',
    dataset: '전국 기상특보 목록 (WthrWrnInfoService)',
    fetchedAt: now,
  }

  if (!hubKey && !portalKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KMA_APIHUB_KEY',
      source: sourceBase,
      message: '기상특보 조회를 위해 KMA_APIHUB_KEY 또는 DATA_GO_KR_API_KEY가 필요합니다.',
    }
  }

  const today = getKstTodayYmd()
  const cacheKey = `kma:wrn:${useApiHub ? 'hub' : 'portal'}:${today}`
  if (!forceRefresh) {
    const cached = getCached<WeatherWarningItem[]>(cacheKey)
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
    if (useApiHub) {
      const url = `https://apihub.kma.go.kr/api/typ01/url/wrn_now_data.php?fe=f&tm=&disp=0&help=0&authKey=${encodeURIComponent(hubKey!)}`
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      const buf = await res.arrayBuffer()
      // Try UTF-8 first for JSON error messages; decode KMA text data as EUC-KR when needed
      const utf8Text = new TextDecoder('utf-8').decode(buf)
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${utf8Text.slice(0, 160)}`)
      const bodyText = utf8Text.includes('\uFFFD')
        ? new TextDecoder('euc-kr').decode(buf)
        : utf8Text

      const warnings: WeatherWarningItem[] = []
      for (const rawLine of bodyText.split(/\r?\n/)) {
        const line = rawLine.trim()
        if (!line || line.startsWith('#') || line.startsWith('=')) continue
        const cols = line.split(',').map((c) => c.trim())
        if (cols.length < 8) continue
        // Columns: REG_UP, REG_UP_KO, REG_ID, REG_KO, TM_FC, TM_EF, WRN, LVL, CMD, ED_TM
        const regionUp = cols[1] || ''
        const regionKo = cols[3] || ''
        const tmFc = cols[4] || ''
        const wrn = cols[6] || ''
        const lvl = cols[7] || ''
        const cmd = cols[8] || ''
        if (!wrn) continue
        warnings.push({
          title: `[${wrn} ${lvl}] ${regionUp ? `${regionUp} ` : ''}${regionKo}${cmd ? ` (${cmd})` : ''}`.trim(),
          announcedAt: tmFc,
          stationCode: cols[2] || '108',
        })
      }

      const storedAt = setCached(cacheKey, warnings, REALTIME_TTL_MS)
      return {
        status: 'live',
        data: warnings,
        source: {
          ...sourceBase,
          dataset: '실시간 기상특보 현황 (wrn_now_data)',
          referencePeriod: today,
          fetchedAt: storedAt,
          cached: false,
        },
      }
    }

    const url =
      `https://apis.data.go.kr/1360000/WthrWrnInfoService/getWthrWrnList` +
      `?serviceKey=${normalizeServiceKeyForQuery(portalKey!)}` +
      `&pageNo=1&numOfRows=15&dataType=JSON&stnId=108&fromTmFc=${today}&toTmFc=${today}`

    const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
    const text = await res.text()
    const xmlErr = detectDataGoKrXmlError(text)
    if (xmlErr) throw new Error(xmlErr)
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`)

    const json = JSON.parse(text) as {
      response?: {
        header?: { resultCode?: string; resultMsg?: string }
        body?: { items?: { item?: Array<{ title?: string; tmFc?: number | string; stnId?: string }> } }
      }
    }
    const code = json.response?.header?.resultCode
    // '03' = NO_DATA (normal when there are no weather warnings today!)
    if (code && code !== '00' && code !== '03') {
      throw new Error(`기상특보 오류(${code}): ${json.response?.header?.resultMsg}`)
    }

    const rawItems = json.response?.body?.items?.item ?? []
    const warnings: WeatherWarningItem[] = rawItems.map((i) => ({
      title: String(i.title || '').trim(),
      announcedAt: String(i.tmFc || ''),
      stationCode: String(i.stnId || '108'),
    }))

    const storedAt = setCached(cacheKey, warnings, REALTIME_TTL_MS)
    return {
      status: 'live',
      data: warnings,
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
      requiredKey: useApiHub ? 'KMA_APIHUB_KEY' : 'DATA_GO_KR_API_KEY',
      source: sourceBase,
      message: '기상청 특보 현황을 불러오지 못했습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}
