import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getCached, setCached } from './cache.js'
import { getApiKey, type ApiEnvKey } from './env.js'
import {
  KOSIS_AGE_PYRAMID_SPEC,
  KOSIS_INDICATOR_MAP,
  type KosisIndicatorSpec,
} from './kosis-catalog.js'

export type ApiEnvelopeStatus = 'live' | 'not_configured' | 'error'

export interface ApiSourceMeta {
  agency: string
  dataset: string
  tableId?: string
  referencePeriod?: string | null
  fetchedAt: string
  cached?: boolean
}

export interface ApiEnvelope<T> {
  status: ApiEnvelopeStatus
  data: T | null
  source: ApiSourceMeta
  requiredKey?: ApiEnvKey
  message?: string
  errorDetail?: string
}

export interface NationalDistribution {
  count: number
  min: number
  max: number
  mean: number
  median: number
}

export interface RegionStatRow {
  regionCode: string
  regionName: string
  sidoCode: string
  sidoName: string
  level: 'sido' | 'sigungu'
  value: number
  previousValue: number | null
  delta: number | null
  deltaPct: number | null
  rank: number
  totalCount: number
  /** 1 = top 1% (highest value), 100 = lowest value */
  percentileTop: number
  period: string
  note?: string
  series: Array<{ period: string; value: number }>
}

export interface IndicatorSubOption {
  code: string
  label: string
}

export interface IndicatorDataset {
  indicatorId: string
  tblId: string
  orgId: string
  label: string
  shortLabel: string
  unit: string
  decimals: number
  higherIsBetter: boolean | null
  latestPeriod: string | null
  periods: string[]
  nationalValue: number | null
  distribution: NationalDistribution | null
  activeSubCode: string | null
  subOptions: IndicatorSubOption[]
  sidos: RegionStatRow[]
  sigungus: RegionStatRow[]
}

export interface ELocalCatalogItem {
  id: string
  tblId: string
  orgId: string
  categoryId: string
  categoryName: string
  title: string
  shortTitle: string
  updatedAt: string
}

export interface ELocalCatalogCategory {
  id: string
  name: string
  shortName: string
  count: number
}

export interface ELocalCatalogDataset {
  totalCount: number
  categories: ELocalCatalogCategory[]
  items: ELocalCatalogItem[]
}

export interface AgePyramidBand {
  ageGroup: string
  male: number
  female: number
  total: number
}

export interface AgePyramidDataset {
  regionCode: string
  regionName: string
  period: string
  totalPopulation: number
  youthFemale20to39: number
  elderly65Plus: number
  extinctionRiskIndex: number | null
  extinctionStage: string
  bands: AgePyramidBand[]
}

interface KosisRawRow {
  ORG_ID?: string
  TBL_ID?: string
  TBL_NM?: string
  C1?: string
  C1_NM?: string
  C1_OBJ_NM?: string
  C2?: string
  C2_NM?: string
  C2_OBJ_NM?: string
  C3?: string
  C3_NM?: string
  C3_OBJ_NM?: string
  ITM_ID?: string
  ITM_NM?: string
  UNIT_NM?: string
  PRD_SE?: string
  PRD_DE?: string
  DT?: string
}

interface RegionsMetaFile {
  sidos: Array<{ code: string; name: string; shortName: string }>
  sigungus: Array<{
    code: string
    sidoCode: string
    sidoName: string
    name: string
    fullName: string
    subDistricts?: Array<{ code: string; name: string }>
  }>
}

const KOSIS_PARAM_ENDPOINT = 'https://kosis.kr/openapi/Param/statisticsParameterData.do'
const KOSIS_LIST_ENDPOINT = 'https://kosis.kr/openapi/statisticsList.do'
const KOSIS_META_ENDPOINT = 'https://kosis.kr/openapi/statisticsData.do'
const KOSIS_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
const MERGED_SIDO_CODE = '12'

const CATEGORY_SHORT_NAMES: Record<string, string> = {
  인구: '인구',
  가족: '가족',
  건강: '건강',
  교육: '교육',
  '소득과 소비': '소득',
  '고용과 노동': '고용',
  '주거와 교통': '주거·교통',
  '문화와 여가': '문화',
  '성장과 안정': '경제·재정',
  안전: '안전',
  환경: '환경',
  사회통합: '복지',
}

let cachedRegionsMeta: RegionsMetaFile | null = null

function loadRegionsMeta(): RegionsMetaFile {
  if (cachedRegionsMeta) return cachedRegionsMeta
  const candidates = [
    fileURLToPath(new URL('../../public/geo/regions-meta.json', import.meta.url)),
    fileURLToPath(new URL('../public/geo/regions-meta.json', import.meta.url)),
    path.resolve(process.cwd(), 'public/geo/regions-meta.json'),
  ]
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      cachedRegionsMeta = JSON.parse(fs.readFileSync(candidate, 'utf8')) as RegionsMetaFile
      return cachedRegionsMeta
    }
  }
  throw new Error('행정구역 메타데이터(regions-meta.json)를 찾을 수 없습니다.')
}

const SHORT_SIDO_PREFIX_MAP: Record<string, string> = {
  서울: '서울특별시',
  서울특별시: '서울특별시',
  부산: '부산광역시',
  부산광역시: '부산광역시',
  대구: '대구광역시',
  대구광역시: '대구광역시',
  인천: '인천광역시',
  인천광역시: '인천광역시',
  광주: '전남광주통합특별시',
  광주광역시: '전남광주통합특별시',
  전남: '전남광주통합특별시',
  전라남도: '전남광주통합특별시',
  전남광주: '전남광주통합특별시',
  전남광주통합특별시: '전남광주통합특별시',
  대전: '대전광역시',
  대전광역시: '대전광역시',
  울산: '울산광역시',
  울산광역시: '울산광역시',
  세종: '세종특별자치시',
  세종특별자치시: '세종특별자치시',
  경기: '경기도',
  경기도: '경기도',
  강원: '강원특별자치도',
  강원도: '강원특별자치도',
  강원특별자치도: '강원특별자치도',
  충북: '충청북도',
  충청북도: '충청북도',
  충남: '충청남도',
  충청남도: '충청남도',
  전북: '전북특별자치도',
  전라북도: '전북특별자치도',
  전북특별자치도: '전북특별자치도',
  경북: '경상북도',
  경상북도: '경상북도',
  경남: '경상남도',
  경상남도: '경상남도',
  제주: '제주특별자치도',
  제주도: '제주특별자치도',
  제주특별자치도: '제주특별자치도',
}

function expandShortPrefixedName(rawName: string): string | null {
  const parts = rawName.trim().split(/\s+/)
  if (parts.length >= 2) {
    const fullSido = SHORT_SIDO_PREFIX_MAP[parts[0]]
    if (fullSido) {
      return normalizeName(`${fullSido}${parts.slice(1).join('')}`)
    }
  }
  return null
}

function normalizeName(input: string): string {
  return input
    .replace(/\s+/g, '')
    .replace(/^강원도$/, '강원특별자치도')
    .replace(/^전라북도$/, '전북특별자치도')
    .replace(/^제주도$/, '제주특별자치도')
}

function cleanKosisHtml(input: string): string {
  return input
    .replace(/＜br＞|<br\s*\/?>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null
  const cleaned = raw.replace(/,/g, '').replace(/등급$/g, '').trim()
  if (!cleaned || cleaned === '-' || cleaned === 'X' || cleaned === 'x' || cleaned === '...') {
    return null
  }
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function inferDecimals(values: number[], unit: string): number {
  if (unit === '명' || unit === '개' || unit === '건' || unit === '가구' || unit === '호' || unit === '등급' || unit === '백만원') {
    const hasFraction = values.some((v) => Math.abs(v - Math.round(v)) > 0.001)
    return hasFraction ? 1 : 0
  }
  if (unit.includes('100') || unit === '%') return 1
  const has3 = values.some((v) => Math.abs(v * 100 - Math.round(v * 100)) > 0.01)
  if (has3) return 2
  const has1 = values.some((v) => Math.abs(v - Math.round(v)) > 0.001)
  return has1 ? 1 : 0
}

function computeDistribution(rows: RegionStatRow[]): NationalDistribution | null {
  if (rows.length === 0) return null
  const sorted = rows.map((r) => r.value).sort((a, b) => a - b)
  const count = sorted.length
  const min = sorted[0]
  const max = sorted[count - 1]
  const sum = sorted.reduce((acc, v) => acc + v, 0)
  const mean = sum / count
  const mid = Math.floor(count / 2)
  const median = count % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return { count, min, max, mean, median }
}

async function fetchKosisRawWithErrorCode(
  params: Record<string, string>,
): Promise<{ rows: KosisRawRow[]; errCode?: string; errMsg?: string }> {
  const url = new URL(KOSIS_PARAM_ENDPOINT)
  url.searchParams.set('method', 'getList')
  url.searchParams.set('format', 'json')
  url.searchParams.set('jsonVD', 'Y')
  url.searchParams.set('loadGubun', '2')
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v)
  }

  let res: Response
  try {
    res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
  } catch (err) {
    // Retry once on transient KOSIS ECONNRESET / socket termination
    await new Promise((r) => setTimeout(r, 350))
    res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    }).catch(() => {
      throw err
    })
  }
  if (!res.ok) {
    throw new Error(`KOSIS HTTP ${res.status} ${res.statusText}`)
  }
  const text = await res.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`KOSIS 응답이 JSON 형식이 아닙니다: ${text.slice(0, 140)}`)
  }

  if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
    const errObj = parsed as { err?: string; errMsg?: string }
    if (errObj.err || errObj.errMsg) {
      return { rows: [], errCode: String(errObj.err ?? 'unknown'), errMsg: errObj.errMsg ?? '' }
    }
  }

  if (!Array.isArray(parsed)) {
    throw new Error('KOSIS 응답 형식이 예상과 다릅니다.')
  }
  return { rows: parsed as KosisRawRow[] }
}

function scoreEndPeriod(endPrd: string | undefined, prdSe: string | undefined): number {
  if (!endPrd) return 0
  const yearMatch = endPrd.match(/(\d{4})/)
  if (!yearMatch) return 0
  const year = Number(yearMatch[1])
  let monthApprox = 12
  if (prdSe === '월') {
    const m = endPrd.match(/\d{4}[.\-/ ]*(\d{1,2})/)
    if (m) monthApprox = Number(m[1])
  } else if (prdSe === '분기') {
    const q = endPrd.match(/([1-4])\s*\/\s*4/) || endPrd.match(/\d{4}[.\-/ Q]*0?([1-4])/)
    if (q) monthApprox = Number(q[1]) * 3
  } else if (prdSe === '반기') {
    const h = endPrd.match(/([1-2])\s*\/\s*2/) || endPrd.match(/\d{4}[.\-/ H]*0?([1-2])/)
    if (h) monthApprox = Number(h[1]) * 6
  }
  return year * 100 + monthApprox
}

async function detectKosisPrdSe(apiKey: string, orgId: string, tblId: string): Promise<'Y' | 'M' | 'H' | 'Q'> {
  try {
    const u = `${KOSIS_META_ENDPOINT}?method=getMeta&type=PRD&orgId=${encodeURIComponent(orgId)}&tblId=${encodeURIComponent(tblId)}&apiKey=${encodeURIComponent(apiKey)}&format=json&jsonVD=Y`
    const res = await fetch(u, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return 'Y'
    const json = (await res.json()) as Array<{ PRD_SE?: string; END_PRD_DE?: string }> | unknown
    if (Array.isArray(json) && json.length > 0) {
      const ranked = [...json]
        .filter((e) => e.PRD_SE && ['년', '월', '반기', '분기'].includes(e.PRD_SE))
        .sort((a, b) => scoreEndPeriod(b.END_PRD_DE, b.PRD_SE) - scoreEndPeriod(a.END_PRD_DE, a.PRD_SE))
      const se = ranked[0]?.PRD_SE
      if (se === '월') return 'M'
      if (se === '반기') return 'H'
      if (se === '분기') return 'Q'
      if (se === '년') return 'Y'
    }
  } catch {
    // default Y
  }
  return 'Y'
}

function formatKosisRowPeriod(row: KosisRawRow, fallbackPrdSe?: 'Y' | 'M' | 'H' | 'Q'): string | null {
  const raw = row.PRD_DE?.trim()
  if (!raw) return null
  const se = (row.PRD_SE || fallbackPrdSe || '').trim().toUpperCase()
  if ((se === 'H' || se === 'S') && /^\d{6}$/.test(raw)) {
    const half = Number(raw.slice(4, 6))
    if (half === 1 || half === 2) return `${raw.slice(0, 4)}H${half}`
  }
  if (se === 'Q' && /^\d{6}$/.test(raw)) {
    const q = Number(raw.slice(4, 6))
    if (q >= 1 && q <= 4) return `${raw.slice(0, 4)}Q${q}`
  }
  return raw
}

const ADDITIVE_COUNT_UNITS = new Set([
  '명',
  '천명',
  '개',
  '개소',
  '호',
  '건',
  '대',
  '곳',
  '일',
  '세대',
  '가구',
  '백만원',
  '천원',
  '억원',
  '개사',
  '개교',
  '개실',
  '병상',
])

/**
 * Dynamically fetches the complete official KOSIS e-지방지표 (vwCd=MT_GTITLE01) catalog
 * for all Sigungu-level indicators (~162 tables across 11 categories).
 */
export async function fetchKosisELocalCatalog(
  forceRefresh = false,
): Promise<ApiEnvelope<ELocalCatalogDataset>> {
  const now = new Date().toISOString()
  const apiKey = getApiKey('KOSIS_API_KEY')
  const sourceBase = {
    agency: '통계청 KOSIS e-지방지표',
    dataset: '전국 시군구 공식 지표 전체 카탈로그 (MT_GTITLE01)',
    fetchedAt: now,
  }

  if (!apiKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: sourceBase,
      message: 'e-지방지표 전체 카탈로그 조회를 위해 KOSIS_API_KEY가 필요합니다.',
    }
  }

  const cacheKey = 'kosis:v2:e-local-catalog'
  if (!forceRefresh) {
    const cached = getCached<ELocalCatalogDataset>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: { ...sourceBase, fetchedAt: cached.storedAt, cached: true },
      }
    }
  }

  try {
    const topUrl = `${KOSIS_LIST_ENDPOINT}?method=getList&apiKey=${encodeURIComponent(apiKey)}&vwCd=MT_GTITLE01&parentListId=&format=json&jsonVD=Y`
    const topRes = await fetch(topUrl, { signal: AbortSignal.timeout(12000) })
    const topJson = (await topRes.json()) as Array<{ LIST_ID: string; LIST_NM: string }>
    if (!Array.isArray(topJson)) {
      throw new Error('KOSIS e-지방지표 카테고리 목록 응답 오류')
    }

    const catResults = await Promise.all(
      topJson.map(async (cat) => {
        const u = `${KOSIS_LIST_ENDPOINT}?method=getList&apiKey=${encodeURIComponent(apiKey)}&vwCd=MT_GTITLE01&parentListId=${encodeURIComponent(cat.LIST_ID)}&format=json&jsonVD=Y`
        const r = await fetch(u, { signal: AbortSignal.timeout(12000) })
        const items = (await r.json()) as Array<{
          ORG_ID?: string
          TBL_ID?: string
          TBL_NM?: string
          SEND_DE?: string
        }>
        return { cat, items: Array.isArray(items) ? items : [] }
      }),
    )

    const items: ELocalCatalogItem[] = []
    const categories: ELocalCatalogCategory[] = []
    const seenTblIds = new Set<string>()
    const curatedByTblId = new Map(KOSIS_INDICATORS_LIST().map((s) => [s.tblId, s]))

    for (const { cat, items: rawItems } of catResults) {
      const sggItems = rawItems.filter(
        (i) => i.TBL_ID && i.TBL_NM && i.TBL_NM.includes('시/군/구'),
      )
      if (sggItems.length === 0) continue

      let addedForCat = 0
      for (const raw of sggItems) {
        const tblId = raw.TBL_ID!
        if (seenTblIds.has(tblId)) continue
        seenTblIds.add(tblId)

        const curated = curatedByTblId.get(tblId)
        const rawTitle = cleanKosisHtml(raw.TBL_NM!)
        const shortTitle =
          curated?.shortLabel ||
          rawTitle
            .replace(/\(시도\/시\/군\/구\)/g, '')
            .replace(/\(시\/군\/구\)/g, '')
            .trim()

        items.push({
          id: curated ? curated.id : `tbl:${tblId}`,
          tblId,
          orgId: raw.ORG_ID || curated?.orgId || '101',
          categoryId: cat.LIST_ID,
          categoryName: cat.LIST_NM,
          title: rawTitle,
          shortTitle,
          updatedAt: raw.SEND_DE || '',
        })
        addedForCat++
      }

      if (addedForCat > 0) {
        categories.push({
          id: cat.LIST_ID,
          name: cat.LIST_NM,
          shortName: CATEGORY_SHORT_NAMES[cat.LIST_NM] || cat.LIST_NM,
          count: addedForCat,
        })
      }
    }

    const dataset: ELocalCatalogDataset = {
      totalCount: items.length,
      categories,
      items,
    }
    const storedAt = setCached(cacheKey, dataset, CATALOG_TTL_MS)

    return {
      status: 'live',
      data: dataset,
      source: { ...sourceBase, fetchedAt: storedAt, cached: false },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: sourceBase,
      message: 'KOSIS e-지방지표 카탈로그를 불러오지 못했습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

function pickBestItemForTable(
  rows: KosisRawRow[],
  tableTitle: string,
  preferredItmId?: string,
  preferredKeywords?: string[],
): { itemId: string | null; itemName: string; unit: string } {
  const itemMap = new Map<string, { name: string; unit: string; count: number }>()
  for (const r of rows) {
    if (!r.ITM_ID) continue
    const prev = itemMap.get(r.ITM_ID)
    itemMap.set(r.ITM_ID, {
      name: cleanKosisHtml(r.ITM_NM || prev?.name || ''),
      unit: cleanKosisHtml(r.UNIT_NM || prev?.unit || ''),
      count: (prev?.count || 0) + 1,
    })
  }
  if (itemMap.size === 0) return { itemId: null, itemName: '', unit: '' }

  if (preferredItmId && itemMap.has(preferredItmId)) {
    const hit = itemMap.get(preferredItmId)!
    return { itemId: preferredItmId, itemName: hit.name, unit: hit.unit }
  }

  if (preferredKeywords) {
    for (const kw of preferredKeywords) {
      for (const [id, info] of itemMap.entries()) {
        if (info.name.replace(/\s+/g, '').includes(kw)) {
          return { itemId: id, itemName: info.name, unit: info.unit }
        }
      }
    }
  }

  // Universal KOSIS e-지방지표 heuristic:
  // 1) If T10 exists alongside T001/T002 (A/B numerator/denominator pattern), T10 is ALWAYS the headline rate/ratio!
  if (itemMap.has('T10') && (itemMap.has('T001') || itemMap.has('T002'))) {
    const hit = itemMap.get('T10')!
    return { itemId: 'T10', itemName: hit.name, unit: hit.unit }
  }

  // 2) Match ratio/rate/index keyword when table title implies a derived indicator
  const titleNorm = tableTitle.replace(/\s+/g, '')
  if (/비율|률|지수|당|등급|평균/.test(titleNorm)) {
    for (const [id, info] of itemMap.entries()) {
      if (info.unit === '%' || /비율|률|지수|당|등급|평균/.test(info.name)) {
        return { itemId: id, itemName: info.name, unit: info.unit }
      }
    }
  }

  // 3) Prefer '전체' or '계' or '당해년'
  for (const [id, info] of itemMap.entries()) {
    if (/^(전체|계|총계|합계|당해년)/.test(info.name)) {
      return { itemId: id, itemName: info.name, unit: info.unit }
    }
  }

  const first = [...itemMap.entries()][0]
  return { itemId: first[0], itemName: first[1].name, unit: first[1].unit }
}

function normalizeRowsToIndicatorDataset(params: {
  indicatorId: string
  tblId: string
  orgId: string
  label: string
  shortLabel: string
  unit: string
  decimals?: number
  higherIsBetter: boolean | null
  isAdditivePopulation?: boolean
  rows: KosisRawRow[]
  requestedSubCode?: string | null
  requestedPrdSe?: 'Y' | 'M' | 'H' | 'Q'
}): IndicatorDataset {
  const {
    indicatorId,
    tblId,
    orgId,
    label,
    shortLabel,
    higherIsBetter,
    isAdditivePopulation = false,
    rows,
    requestedSubCode,
    requestedPrdSe,
  } = params

  // Detect KOSIS axis geometry:
  // 1) 'split': C1 = 15~17 Sidos (e.g. 서울/경기/전남광주), C2 = Sigungus + '계' (e.g. DT_1YL202004E 미분양주택현황)
  // 2) 'c2_region': C2 = Region ('시군구별'), C1 = Sub-category (e.g. INH_1B80A18 사망률, DT_1YL21121E 자살률)
  // 3) 'c1_region': C1 = Region, C2 = Optional Sub-category (standard KOSIS tables)
  const c1Map = new Map<string, string>()
  const c2Map = new Map<string, string>()
  const c3Map = new Map<string, string>()
  for (const r of rows) {
    if (r.C1 && r.C1_NM) c1Map.set(r.C1.trim(), cleanKosisHtml(r.C1_NM))
    if (r.C2 && r.C2_NM) c2Map.set(r.C2.trim(), cleanKosisHtml(r.C2_NM))
    if (r.C3 && r.C3_NM) c3Map.set(r.C3.trim(), cleanKosisHtml(r.C3_NM))
  }

  const c1ObjNm = cleanKosisHtml(rows[0]?.C1_OBJ_NM || '')
  const c2ObjNm = cleanKosisHtml(rows[0]?.C2_OBJ_NM || '')
  const c1SidoHits = [...c1Map.values()].filter((nm) => Boolean(SHORT_SIDO_PREFIX_MAP[nm])).length
  const isSplitSidoSgg =
    c1Map.size >= 10 &&
    c1Map.size <= 20 &&
    c1SidoHits >= Math.ceil(c1Map.size * 0.65) &&
    c2Map.size >= 40

  const isRegionObj = (objNm: string) => /시군구|행정구역|지역|시도|자치구/.test(objNm)
  const isC2Region =
    !isSplitSidoSgg &&
    c2Map.size >= 25 &&
    ((isRegionObj(c2ObjNm) && !isRegionObj(c1ObjNm)) || (c1Map.size <= 25 && c2Map.size >= 60))

  // Guard C3 axis if present so distinct C3 sub-categories never silently overwrite each other
  let workingRows = rows
  if (c3Map.size > 1) {
    const c3Entries = [...c3Map.entries()]
    const bestC3 =
      c3Entries.find(([, nm]) => /^(계|전체|합계|총계)$/.test(nm)) ?? c3Entries[0]
    workingRows = workingRows.filter((r) => (r.C3 || '').trim() === bestC3[0])
  }

  const subSourceMap = isSplitSidoSgg ? new Map<string, string>() : isC2Region ? c1Map : c2Map
  let activeSubCode: string | null = null
  const subOptions: IndicatorSubOption[] = [...subSourceMap.entries()].map(([code, subLabel]) => ({
    code,
    label: subLabel,
  }))

  let scopedRows = workingRows
  if (subOptions.length > 1) {
    if (requestedSubCode && subSourceMap.has(requestedSubCode)) {
      activeSubCode = requestedSubCode
    } else {
      // Pick the smartest default sub-category:
      // 1) '계'/'전체'/'합계'/'총계'
      // 2) Matches table label (e.g. '녹지지역' for 녹지율, '청년순이동률' for 청년순이동률)
      // 3) '감소' (for 인구감소지역 생활인구 so all 89 depopulation areas display)
      // 4) First option
      const titleCore = shortLabel.replace(/(비율|률|현황|수)$/g, '').trim()
      const best =
        subOptions.find((o) => /^(계|전체|합계|총계)$/.test(o.label)) ??
        subOptions.find((o) => titleCore.length >= 2 && o.label.includes(titleCore)) ??
        subOptions.find((o) => o.label === '감소') ??
        subOptions[0]
      activeSubCode = best.code
    }
    scopedRows = workingRows.filter((r) =>
      isC2Region ? (r.C1 || '').trim() === activeSubCode : (r.C2 || '').trim() === activeSubCode,
    )
  } else if (subOptions.length === 1) {
    activeSubCode = subOptions[0].code
  }

  // Refine unit from actual filtered rows if not hardcoded
  let unit = params.unit
  if (!unit) {
    const firstUnit = scopedRows.find((r) => r.UNIT_NM)?.UNIT_NM
    unit = firstUnit ? cleanKosisHtml(firstUnit) : ''
    if (!unit && /비율|률/.test(shortLabel)) unit = '%'
  }
  // Compact verbose base-year index units like "2026.6＝100" or "2020=100" for mobile readability
  if (/^\d{4}(\.\d+)?\s*[=＝]\s*100$/.test(unit)) {
    unit = '지수'
  }

  const meta = loadRegionsMeta()
  const sidoByCode = new Map(meta.sidos.map((s) => [s.code, s]))
  const sidoByName = new Map(meta.sidos.map((s) => [normalizeName(s.name), s]))
  // Also map short Sido names (서울, 경기, 전남광주 등) directly to SidoMeta
  for (const [alias, fullName] of Object.entries(SHORT_SIDO_PREFIX_MAP)) {
    const hit = sidoByName.get(normalizeName(fullName))
    if (hit && alias !== '광주' && alias !== '광주광역시' && alias !== '전남' && alias !== '전라남도') {
      sidoByName.set(normalizeName(alias), hit)
    }
  }
  const sigunguByCode = new Map(meta.sigungus.map((s) => [s.code, s]))
  const sigunguByFullName = new Map(meta.sigungus.map((s) => [normalizeName(s.fullName), s]))
  const sigunguByUniqueName = new Map<string, (typeof meta.sigungus)[number]>()
  const sigunguBySidoAndStem = new Map<string, (typeof meta.sigungus)[number]>()
  const sigunguByUniqueStem = new Map<string, (typeof meta.sigungus)[number]>()
  const subDistrictLookup = new Map<string, { parentCode: string; subName: string }>()

  const nameCounts = new Map<string, number>()
  const stemCounts = new Map<string, number>()
  for (const s of meta.sigungus) {
    const n = normalizeName(s.name)
    nameCounts.set(n, (nameCounts.get(n) || 0) + 1)
    const stem = n.replace(/(시|군|구)$/, '')
    if (stem) {
      stemCounts.set(stem, (stemCounts.get(stem) || 0) + 1)
      sigunguBySidoAndStem.set(`${s.sidoCode}:${stem}`, s)
    }
    if (s.subDistricts && s.subDistricts.length > 0) {
      for (const sd of s.subDistricts) {
        const key1 = normalizeName(`${s.name}${sd.name}`) // e.g. 용인시처인구
        const key2 = normalizeName(`${s.sidoName}${s.name}${sd.name}`) // e.g. 경기도용인시처인구
        subDistrictLookup.set(key1, { parentCode: s.code, subName: sd.name })
        subDistrictLookup.set(key2, { parentCode: s.code, subName: sd.name })
      }
    }
  }
  for (const s of meta.sigungus) {
    const n = normalizeName(s.name)
    if (nameCounts.get(n) === 1) sigunguByUniqueName.set(n, s)
    const stem = n.replace(/(시|군|구)$/, '')
    if (stem && stemCounts.get(stem) === 1) sigunguByUniqueStem.set(stem, s)
  }

  const getRegionCodeAndName = (row: KosisRawRow): { rawCode: string; rawName: string; splitSidoName: string | null } => {
    if (isSplitSidoSgg) {
      return {
        rawCode: (row.C2 || '').trim(),
        rawName: (row.C2_NM || '').trim(),
        splitSidoName: cleanKosisHtml(row.C1_NM || ''),
      }
    }
    if (isC2Region) {
      return {
        rawCode: (row.C2 || '').trim(),
        rawName: (row.C2_NM || '').trim(),
        splitSidoName: null,
      }
    }
    return {
      rawCode: (row.C1 || '').trim(),
      rawName: (row.C1_NM || '').trim(),
      splitSidoName: null,
    }
  }

  const tablePrefixToSidoCode = new Map<string, string>()
  if (!isSplitSidoSgg) {
    for (const row of scopedRows) {
      const { rawCode, rawName } = getRegionCodeAndName(row)
      const normName = normalizeName(rawName)
      if (!rawCode || !normName) continue

      if (
        normName === '광주광역시' ||
        normName === '광주' ||
        normName === '전라남도' ||
        normName === '전남' ||
        normName.includes('전남광주')
      ) {
        tablePrefixToSidoCode.set(rawCode.slice(0, 2), MERGED_SIDO_CODE)
        if (rawCode.length >= 4) tablePrefixToSidoCode.set(rawCode.slice(0, 4), MERGED_SIDO_CODE)
        continue
      }
      const matchedSido = sidoByName.get(normName)
      if (matchedSido) {
        tablePrefixToSidoCode.set(rawCode.slice(0, 2), matchedSido.code)
      }
    }
  }

  const periodSet = new Set<string>()
  const nationalSeries = new Map<string, number>()
  const sidoSeriesMap = new Map<string, Map<string, number>>()
  const sigunguSeriesMap = new Map<string, Map<string, number>>()
  const subDistrictSeriesMap = new Map<string, Map<string, Map<string, number>>>()
  const preMergerSplit = new Map<string, { gwangju?: number; jeonnam?: number }>()

  let currentSidoCodeContext: string | null = null

  for (const row of scopedRows) {
    const val = parseNumber(row.DT)
    const period = formatKosisRowPeriod(row, requestedPrdSe)
    if (val === null || !period) continue

    const { rawCode, rawName, splitSidoName } = getRegionCodeAndName(row)
    const normName = normalizeName(rawName)
    periodSet.add(period)

    // Split Sido+Sigungu geometry (e.g. 미분양주택현황: C1='경기', C2='계' | '용인시')
    if (isSplitSidoSgg && splitSidoName) {
      const fullSido = SHORT_SIDO_PREFIX_MAP[splitSidoName] || splitSidoName
      const normSido = normalizeName(fullSido)
      const isGwangjuPre = splitSidoName === '광주' || splitSidoName === '광주광역시'
      const isJeonnamPre = splitSidoName === '전남' || splitSidoName === '전라남도'
      const sidoMeta = sidoByName.get(normSido)

      if (normName === '계' || normName === '합계' || normName === '전체' || normName === '소계') {
        if (isGwangjuPre || isJeonnamPre) {
          const entry = preMergerSplit.get(period) ?? {}
          if (isGwangjuPre) entry.gwangju = val
          else entry.jeonnam = val
          preMergerSplit.set(period, entry)
        } else if (sidoMeta) {
          if (!sidoSeriesMap.has(sidoMeta.code)) sidoSeriesMap.set(sidoMeta.code, new Map())
          sidoSeriesMap.get(sidoMeta.code)!.set(period, val)
          if (sidoMeta.code === '36') {
            if (!sigunguSeriesMap.has('36110')) sigunguSeriesMap.set('36110', new Map())
            sigunguSeriesMap.get('36110')!.set(period, val)
          }
        }
        continue
      }

      const matchedSgg =
        sigunguByFullName.get(normalizeName(`${fullSido}${normName}`)) ||
        (sidoMeta ? sigunguBySidoAndStem.get(`${sidoMeta.code}:${normName.replace(/(시|군|구)$/, '')}`) : undefined) ||
        sigunguByUniqueName.get(normName)

      if (matchedSgg) {
        if (!sigunguSeriesMap.has(matchedSgg.code)) sigunguSeriesMap.set(matchedSgg.code, new Map())
        sigunguSeriesMap.get(matchedSgg.code)!.set(period, val)
      }
      continue
    }

    if (rawCode === '00' || normName === '전국' || normName === '계') {
      nationalSeries.set(period, val)
      continue
    }

    if (normName.includes('전남광주')) {
      currentSidoCodeContext = MERGED_SIDO_CODE
      if (!sidoSeriesMap.has(MERGED_SIDO_CODE)) sidoSeriesMap.set(MERGED_SIDO_CODE, new Map())
      sidoSeriesMap.get(MERGED_SIDO_CODE)!.set(period, val)
      continue
    }

    if (normName === '광주광역시' || normName === '광주' || normName === '전라남도' || normName === '전남') {
      currentSidoCodeContext = MERGED_SIDO_CODE
      const entry = preMergerSplit.get(period) ?? {}
      if (normName === '광주광역시' || normName === '광주') entry.gwangju = val
      else entry.jeonnam = val
      preMergerSplit.set(period, entry)
      continue
    }

    const sidoByExactName = sidoByName.get(normName)
    if (sidoByExactName) {
      currentSidoCodeContext = sidoByExactName.code
      if (!sidoSeriesMap.has(sidoByExactName.code)) sidoSeriesMap.set(sidoByExactName.code, new Map())
      sidoSeriesMap.get(sidoByExactName.code)!.set(period, val)
      if (sidoByExactName.code === '36') {
        if (!sigunguSeriesMap.has('36110')) sigunguSeriesMap.set('36110', new Map())
        sigunguSeriesMap.get('36110')!.set(period, val)
      }
      continue
    }

    const prefix4 = rawCode.length >= 4 ? rawCode.slice(0, 4) : ''
    const prefix2 = rawCode.slice(0, 2)
    const resolvedSidoCode =
      (prefix4 ? tablePrefixToSidoCode.get(prefix4) : undefined) ??
      tablePrefixToSidoCode.get(prefix2) ??
      currentSidoCodeContext

    const resolvedSido = resolvedSidoCode ? sidoByCode.get(resolvedSidoCode) : undefined
    const expandedName = expandShortPrefixedName(rawName)
    let matchedSgg =
      (expandedName ? sigunguByFullName.get(expandedName) : undefined) ||
      (resolvedSido ? sigunguByFullName.get(normalizeName(`${resolvedSido.name}${normName}`)) : undefined) ||
      sigunguByFullName.get(normName) ||
      sigunguByUniqueName.get(normName) ||
      (resolvedSidoCode ? sigunguBySidoAndStem.get(`${resolvedSidoCode}:${normName.replace(/(시|군|구)$/, '')}`) : undefined) ||
      sigunguByUniqueStem.get(normName.replace(/(시|군|구)$/, ''))

    if (!matchedSgg && rawCode.length >= 5) {
      const byCode = sigunguByCode.get(rawCode.slice(0, 5))
      if (byCode && normalizeName(byCode.name) === normName) {
        matchedSgg = byCode
      }
    }

    if (matchedSgg) {
      if (!sigunguSeriesMap.has(matchedSgg.code)) sigunguSeriesMap.set(matchedSgg.code, new Map())
      sigunguSeriesMap.get(matchedSgg.code)!.set(period, val)
      continue
    }

    // Track non-autonomous city sub-districts (e.g., 용인시처인구/기흥구/수지구) for exact count aggregation
    const subHit =
      subDistrictLookup.get(normName) ||
      (expandedName ? subDistrictLookup.get(expandedName) : undefined)
    if (subHit) {
      if (!subDistrictSeriesMap.has(subHit.parentCode)) {
        subDistrictSeriesMap.set(subHit.parentCode, new Map())
      }
      const byPeriod = subDistrictSeriesMap.get(subHit.parentCode)!
      if (!byPeriod.has(period)) byPeriod.set(period, new Map())
      byPeriod.get(period)!.set(subHit.subName, val)
    }
  }

  // Exact official aggregation for multi-gu cities (용인·수원·성남 등) ONLY when:
  // 1) Pure additive count unit (명, 개, 개소, 호, 건 등 — NEVER rates/ratios/indices/grades)
  // 2) Parent city row was NOT published directly
  // 3) ALL official sub-districts of that city exist in the KOSIS data for that period
  const sigunguNotes = new Map<string, string>()
  const isPureCountUnit = ADDITIVE_COUNT_UNITS.has(unit) && !/비율|률|지수|등급|평균|당/.test(shortLabel)
  if (isPureCountUnit && subDistrictSeriesMap.size > 0) {
    for (const [parentCode, byPeriod] of subDistrictSeriesMap.entries()) {
      if (sigunguSeriesMap.has(parentCode)) continue
      const parentMeta = sigunguByCode.get(parentCode)
      const expectedSubs = parentMeta?.subDistricts ?? []
      if (expectedSubs.length === 0) continue

      const parentSeries = new Map<string, number>()
      for (const [period, subMap] of byPeriod.entries()) {
        if (expectedSubs.every((sd) => subMap.has(sd.name))) {
          const sum = expectedSubs.reduce((acc, sd) => acc + (subMap.get(sd.name) || 0), 0)
          parentSeries.set(period, Number(sum.toFixed(4)))
        }
      }
      if (parentSeries.size > 0) {
        sigunguSeriesMap.set(parentCode, parentSeries)
        sigunguNotes.set(
          parentCode,
          `KOSIS 구별 공표치 합산 (${expectedSubs.map((d) => d.name).join('+')})`,
        )
      }
    }
  }

  // Reconcile pre-merger 광주/전남 into merged Sido '12'
  const sidoNotes = new Map<string, string>()
  if (!sidoSeriesMap.has(MERGED_SIDO_CODE)) sidoSeriesMap.set(MERGED_SIDO_CODE, new Map())
  const mergedMap = sidoSeriesMap.get(MERGED_SIDO_CODE)!
  const inferredDec = params.decimals ?? 1
  for (const p of [...preMergerSplit.keys()].sort()) {
    if (mergedMap.has(p)) continue
    const { gwangju, jeonnam } = preMergerSplit.get(p)!
    if (gwangju !== undefined && jeonnam !== undefined) {
      const combined = isAdditivePopulation || isPureCountUnit
        ? gwangju + jeonnam
        : Number(((gwangju + jeonnam) / 2).toFixed(inferredDec))
      mergedMap.set(p, combined)
      sidoNotes.set(
        MERGED_SIDO_CODE,
        `통합 전 분리공표 기준: 광주 ${gwangju}${unit} · 전남 ${jeonnam}${unit}`,
      )
    } else if (gwangju !== undefined || jeonnam !== undefined) {
      mergedMap.set(p, (gwangju ?? jeonnam)!)
    }
  }

  const periods = [...periodSet].sort()
  const latestPeriod = periods.length > 0 ? periods[periods.length - 1] : null
  if (latestPeriod && !preMergerSplit.has(latestPeriod)) {
    sidoNotes.delete(MERGED_SIDO_CODE)
  }

  const buildRankedRows = (
    seriesMap: Map<string, Map<string, number>>,
    level: 'sido' | 'sigungu',
  ): RegionStatRow[] => {
    const temp: Array<Omit<RegionStatRow, 'rank' | 'totalCount' | 'percentileTop'>> = []
    for (const [code, pMap] of seriesMap.entries()) {
      const series = [...pMap.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([period, value]) => ({ period, value }))
      if (series.length === 0) continue

      const latest = series[series.length - 1]
      const prev = series.length >= 2 ? series[series.length - 2] : null
      const delta = prev ? Number((latest.value - prev.value).toFixed(4)) : null
      const deltaPct =
        prev && prev.value !== 0
          ? Number((((latest.value - prev.value) / Math.abs(prev.value)) * 100).toFixed(2))
          : null

      if (level === 'sido') {
        const s = sidoByCode.get(code)
        if (!s) continue
        temp.push({
          regionCode: s.code,
          regionName: s.name,
          sidoCode: s.code,
          sidoName: s.name,
          level: 'sido',
          value: latest.value,
          previousValue: prev?.value ?? null,
          delta,
          deltaPct,
          period: latest.period,
          note: sidoNotes.get(s.code),
          series,
        })
      } else {
        const s = sigunguByCode.get(code)
        if (!s) continue
        temp.push({
          regionCode: s.code,
          regionName: s.fullName,
          sidoCode: s.sidoCode,
          sidoName: s.sidoName,
          level: 'sigungu',
          value: latest.value,
          previousValue: prev?.value ?? null,
          delta,
          deltaPct,
          period: latest.period,
          note: sigunguNotes.get(s.code),
          series,
        })
      }
    }

    // Grade-based tables (e.g., 지역안전등급 1~5등급) treat 1등급 as top rank
    const ascendingRank = unit === '등급'
    temp.sort((a, b) => (ascendingRank ? a.value - b.value : b.value - a.value))
    const totalCount = temp.length
    let prevValue: number | null = null
    let prevRank = 1
    return temp.map((item, idx) => {
      const rank = prevValue !== null && item.value === prevValue ? prevRank : idx + 1
      prevValue = item.value
      prevRank = rank
      const percentileTop = totalCount > 0 ? Number(((rank / totalCount) * 100).toFixed(1)) : 50
      return { ...item, rank, totalCount, percentileTop }
    })
  }

  const sidos = buildRankedRows(sidoSeriesMap, 'sido')
  const sigungus = buildRankedRows(sigunguSeriesMap, 'sigungu')
  const decimals = params.decimals ?? inferDecimals(sigungus.map((s) => s.value), unit)
  const nationalValue = latestPeriod ? (nationalSeries.get(latestPeriod) ?? null) : null
  const distribution = computeDistribution(sigungus)

  return {
    indicatorId,
    tblId,
    orgId,
    label,
    shortLabel,
    unit,
    decimals,
    higherIsBetter,
    latestPeriod,
    periods,
    nationalValue,
    distribution,
    activeSubCode,
    subOptions,
    sidos,
    sigungus,
  }
}

export async function fetchKosisIndicator(
  indicatorId: string,
  forceRefresh = false,
  subCode?: string | null,
): Promise<ApiEnvelope<IndicatorDataset>> {
  // Support dynamic catalog indicator IDs like "tbl:DT_1YL20981" seamlessly!
  if (indicatorId.startsWith('tbl:')) {
    const tblId = indicatorId.slice(4)
    return fetchKosisDynamicTable({ tblId, orgId: '101', forceRefresh, subCode })
  }

  const spec = KOSIS_INDICATOR_MAP.get(indicatorId)
  const now = new Date().toISOString()

  if (!spec) {
    return {
      status: 'error',
      data: null,
      source: { agency: 'KOSIS', dataset: indicatorId, fetchedAt: now },
      message: `지원하지 않는 지표 ID입니다: ${indicatorId}`,
    }
  }

  const apiKey = getApiKey('KOSIS_API_KEY')
  if (!apiKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: spec.agency,
        dataset: spec.label,
        tableId: `${spec.orgId}/${spec.tblId}`,
        fetchedAt: now,
      },
      message: '통계청 KOSIS Open API 인증키(KOSIS_API_KEY)가 설정되지 않았습니다.',
    }
  }

  const cacheKey = `kosis:v4:indicator:${indicatorId}:${subCode || 'default'}`
  if (!forceRefresh) {
    const cached = getCached<IndicatorDataset>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          agency: spec.agency,
          dataset: spec.label,
          tableId: `${spec.orgId}/${spec.tblId}`,
          referencePeriod: cached.value.latestPeriod,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const baseParams: Record<string, string> = {
      apiKey,
      orgId: spec.orgId,
      tblId: spec.tblId,
      objL1: 'ALL',
      prdSe: spec.prdSe,
      newEstPrdCnt: String(spec.newEstPrdCnt),
      ...(spec.extraParams || {}),
    }

    let res = await fetchKosisRawWithErrorCode({ ...baseParams, itmId: spec.defaultItmId })
    if (res.rows.length === 0) {
      res = await fetchKosisRawWithErrorCode({ ...baseParams, itmId: 'ALL' })
    }
    if (res.rows.length === 0 && res.errMsg) {
      throw new Error(`KOSIS API 오류(${res.errCode}): ${res.errMsg}`)
    }

    const picked = pickBestItemForTable(
      res.rows,
      spec.label,
      spec.defaultItmId,
      spec.preferredItemKeywords,
    )
    const filteredRows = picked.itemId
      ? res.rows.filter((r) => r.ITM_ID === picked.itemId)
      : res.rows

    const dataset = normalizeRowsToIndicatorDataset({
      indicatorId: spec.id,
      tblId: spec.tblId,
      orgId: spec.orgId,
      label: spec.label,
      shortLabel: spec.shortLabel,
      unit: spec.unit,
      decimals: spec.decimals,
      higherIsBetter: spec.higherIsBetter,
      isAdditivePopulation: spec.id === 'population',
      rows: filteredRows,
      requestedSubCode: subCode,
    })

    const storedAt = setCached(cacheKey, dataset, KOSIS_TTL_MS)
    return {
      status: 'live',
      data: dataset,
      source: {
        agency: spec.agency,
        dataset: spec.label,
        tableId: `${spec.orgId}/${spec.tblId}`,
        referencePeriod: dataset.latestPeriod,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: spec.agency,
        dataset: spec.label,
        tableId: `${spec.orgId}/${spec.tblId}`,
        fetchedAt: now,
      },
      message: `KOSIS '${spec.label}' 데이터를 불러오지 못했습니다.`,
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Universal dynamic KOSIS table fetcher — supports ANY of the ~162 official e-지방지표 Sigungu tables!
 * Auto-detects period type (Y/M/H/Q), multi-axis objL2/objL3 requirements, headline rate item, and units.
 */
export async function fetchKosisDynamicTable(opts: {
  tblId: string
  orgId?: string
  label?: string
  subCode?: string | null
  forceRefresh?: boolean
}): Promise<ApiEnvelope<IndicatorDataset>> {
  const { tblId, orgId = '101', subCode = null, forceRefresh = false } = opts
  const now = new Date().toISOString()
  const apiKey = getApiKey('KOSIS_API_KEY')
  const indicatorId = `tbl:${tblId}`

  // If this tblId matches one of our 7 curated core specs, use its tailored spec directly
  for (const spec of KOSIS_INDICATORS_LIST()) {
    if (spec.tblId === tblId && !subCode) {
      const res = await fetchKosisIndicator(spec.id, forceRefresh, subCode)
      if (res.data) {
        return { ...res, data: { ...res.data, indicatorId } }
      }
      return res
    }
  }

  const fallbackLabel = opts.label || tblId
  if (!apiKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: '통계청 KOSIS e-지방지표',
        dataset: fallbackLabel,
        tableId: `${orgId}/${tblId}`,
        fetchedAt: now,
      },
      message: 'KOSIS_API_KEY가 설정되지 않았습니다.',
    }
  }

  const cacheKey = `kosis:v4:tbl:${orgId}:${tblId}:${subCode || 'default'}`
  if (!forceRefresh) {
    const cached = getCached<IndicatorDataset>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          agency: '통계청 KOSIS e-지방지표',
          dataset: cached.value.label,
          tableId: `${orgId}/${tblId}`,
          referencePeriod: cached.value.latestPeriod,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const prdSe = await detectKosisPrdSe(apiKey, orgId, tblId)
    const newEstPrdCnt = prdSe === 'M' ? '6' : prdSe === 'H' ? '4' : '4'

    const base: Record<string, string> = {
      apiKey,
      orgId,
      tblId,
      itmId: 'ALL',
      objL1: 'ALL',
      prdSe,
      newEstPrdCnt,
    }

    let res = await fetchKosisRawWithErrorCode(base)
    if (res.rows.length === 0 && (res.errCode === '20' || res.errCode === '21')) {
      res = await fetchKosisRawWithErrorCode({ ...base, objL2: 'ALL' })
    }
    if (res.rows.length === 0 && (res.errCode === '20' || res.errCode === '21')) {
      res = await fetchKosisRawWithErrorCode({ ...base, objL2: 'ALL', objL3: 'ALL' })
    }
    // If cells > 40,000 (err 31), retry with fewer periods (newEstPrdCnt=2 -> 1)
    if (res.rows.length === 0 && res.errCode === '31') {
      res = await fetchKosisRawWithErrorCode({ ...base, objL2: 'ALL', newEstPrdCnt: '1' })
      if (res.rows.length === 0 && (res.errCode === '20' || res.errCode === '21')) {
        res = await fetchKosisRawWithErrorCode({ ...base, newEstPrdCnt: '1' })
      }
    }

    if (res.rows.length === 0) {
      throw new Error(res.errMsg ? `KOSIS API 오류(${res.errCode}): ${res.errMsg}` : '조회된 통계 데이터가 없습니다.')
    }

    const rawTblNm = cleanKosisHtml(res.rows[0]?.TBL_NM || fallbackLabel)
    const shortTitle =
      (opts.label || rawTblNm)
        .replace(/\(시도\/시\/군\/구\)/g, '')
        .replace(/\(시\/군\/구\)/g, '')
        .trim()

    const picked = pickBestItemForTable(res.rows, shortTitle)
    const filteredRows = picked.itemId
      ? res.rows.filter((r) => r.ITM_ID === picked.itemId)
      : res.rows

    const dataset = normalizeRowsToIndicatorDataset({
      indicatorId,
      tblId,
      orgId,
      label: shortTitle,
      shortLabel: shortTitle,
      unit: '',
      higherIsBetter: null,
      isAdditivePopulation: false,
      rows: filteredRows,
      requestedSubCode: subCode,
      requestedPrdSe: prdSe,
    })

    const storedAt = setCached(cacheKey, dataset, KOSIS_TTL_MS)
    return {
      status: 'live',
      data: dataset,
      source: {
        agency: '통계청 KOSIS e-지방지표',
        dataset: dataset.label,
        tableId: `${orgId}/${tblId}`,
        referencePeriod: dataset.latestPeriod,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: '통계청 KOSIS e-지방지표',
        dataset: fallbackLabel,
        tableId: `${orgId}/${tblId}`,
        fetchedAt: now,
      },
      message: `KOSIS '${fallbackLabel}' 지표를 불러오지 못했습니다.`,
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}

function KOSIS_INDICATORS_LIST(): KosisIndicatorSpec[] {
  return [...KOSIS_INDICATOR_MAP.values()]
}

export async function fetchKosisAgePyramid(
  regionCode: string,
  forceRefresh = false,
): Promise<ApiEnvelope<AgePyramidDataset>> {
  const now = new Date().toISOString()
  const apiKey = getApiKey('KOSIS_API_KEY')
  const meta = loadRegionsMeta()
  const targetSgg = meta.sigungus.find((s) => s.code === regionCode)
  const targetSido = meta.sidos.find((s) => s.code === regionCode)
  const regionName = targetSgg?.fullName ?? targetSido?.name ?? regionCode

  if (!apiKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: KOSIS_AGE_PYRAMID_SPEC.agency,
        dataset: KOSIS_AGE_PYRAMID_SPEC.dataset,
        tableId: `${KOSIS_AGE_PYRAMID_SPEC.orgId}/${KOSIS_AGE_PYRAMID_SPEC.tblId}`,
        fetchedAt: now,
      },
      message: '인구피라미드 및 지방소멸위험지수 산출을 위해 KOSIS_API_KEY가 필요합니다.',
    }
  }

  const cacheKey = `kosis:v3:pyramid:${regionCode}`
  if (!forceRefresh) {
    const cached = getCached<AgePyramidDataset>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          agency: KOSIS_AGE_PYRAMID_SPEC.agency,
          dataset: KOSIS_AGE_PYRAMID_SPEC.dataset,
          tableId: `${KOSIS_AGE_PYRAMID_SPEC.orgId}/${KOSIS_AGE_PYRAMID_SPEC.tblId}`,
          referencePeriod: cached.value.period,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    const res = await fetchKosisRawWithErrorCode({
      apiKey,
      orgId: KOSIS_AGE_PYRAMID_SPEC.orgId,
      tblId: KOSIS_AGE_PYRAMID_SPEC.tblId,
      itmId: 'ALL',
      objL1: regionCode,
      objL2: 'ALL',
      prdSe: KOSIS_AGE_PYRAMID_SPEC.prdSe,
      newEstPrdCnt: '1',
    })

    if (res.rows.length === 0) {
      throw new Error(
        res.errMsg
          ? `KOSIS API 오류(${res.errCode}): ${res.errMsg}`
          : `KOSIS 5세별 인구 테이블에서 ${regionName}(${regionCode}) 데이터를 찾지 못했습니다.`,
      )
    }

    const bandMap = new Map<string, AgePyramidBand>()
    let latestPeriod = ''

    for (const r of res.rows) {
      const val = parseNumber(r.DT)
      if (val === null) continue
      if (r.PRD_DE) latestPeriod = r.PRD_DE

      const ageLabel = (r.C2_NM || '').trim()
      if (!ageLabel || ageLabel === '계' || ageLabel.includes('합계') || ageLabel.includes('미상')) {
        continue
      }

      if (!bandMap.has(ageLabel)) {
        bandMap.set(ageLabel, { ageGroup: ageLabel, male: 0, female: 0, total: 0 })
      }
      const band = bandMap.get(ageLabel)!
      const itemName = (r.ITM_NM || '').trim()
      if (r.ITM_ID === 'T3' || itemName.includes('남자')) band.male = val
      else if (r.ITM_ID === 'T4' || itemName.includes('여자')) band.female = val
      else if (r.ITM_ID === 'T2' || itemName.includes('총인구')) band.total = val
    }

    const parseAgeStart = (label: string) => {
      const m = label.match(/(\d+)/)
      return m ? Number(m[1]) : 999
    }
    const bands = [...bandMap.values()]
      .map((b) => ({
        ...b,
        total: b.total > 0 ? b.total : b.male + b.female,
      }))
      .sort((a, b) => parseAgeStart(a.ageGroup) - parseAgeStart(b.ageGroup))

    const totalPopulation = bands.reduce((acc, b) => acc + b.total, 0)
    const youthFemale20to39 = bands
      .filter((b) => /^(20|25|30|35)/.test(b.ageGroup))
      .reduce((acc, b) => acc + b.female, 0)
    const elderly65Plus = bands
      .filter((b) => /^(65|70|75|80|85|90|95|100)/.test(b.ageGroup))
      .reduce((acc, b) => acc + b.total, 0)

    const extinctionRiskIndex =
      elderly65Plus > 0 ? Number((youthFemale20to39 / elderly65Plus).toFixed(3)) : null

    const extinctionStage =
      extinctionRiskIndex === null
        ? '산출 불가'
        : extinctionRiskIndex < 0.2
          ? '소멸 고위험 (< 0.2)'
          : extinctionRiskIndex < 0.5
            ? '소멸 위험 진입 (0.2~0.5)'
            : extinctionRiskIndex < 1.0
              ? '주의 단계 (0.5~1.0)'
              : extinctionRiskIndex < 1.5
                ? '보통 (1.0~1.5)'
                : '소멸 저위험 (≥ 1.5)'

    const dataset: AgePyramidDataset = {
      regionCode,
      regionName,
      period: latestPeriod,
      totalPopulation,
      youthFemale20to39,
      elderly65Plus,
      extinctionRiskIndex,
      extinctionStage,
      bands,
    }

    const storedAt = setCached(cacheKey, dataset, KOSIS_TTL_MS)

    return {
      status: 'live',
      data: dataset,
      source: {
        agency: KOSIS_AGE_PYRAMID_SPEC.agency,
        dataset: KOSIS_AGE_PYRAMID_SPEC.dataset,
        tableId: `${KOSIS_AGE_PYRAMID_SPEC.orgId}/${KOSIS_AGE_PYRAMID_SPEC.tblId}`,
        referencePeriod: latestPeriod,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'KOSIS_API_KEY',
      source: {
        agency: KOSIS_AGE_PYRAMID_SPEC.agency,
        dataset: KOSIS_AGE_PYRAMID_SPEC.dataset,
        tableId: `${KOSIS_AGE_PYRAMID_SPEC.orgId}/${KOSIS_AGE_PYRAMID_SPEC.tblId}`,
        fetchedAt: now,
      },
      message: `${regionName} 연령별 인구피라미드를 불러오지 못했습니다.`,
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}
