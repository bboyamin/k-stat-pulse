import { getCached, setCached } from './cache.js'
import { getApiKey } from './env.js'
import type { ApiEnvelope } from './kosis.js'

export interface LofinBudgetRow {
  fiscalYear: string
  sidoName: string
  lafCode: string
  lafName: string
  totalBudgetMillion: number | null
  generalAccountMillion: number | null
  publicEnterpriseMillion: number | null
  otherSpecialMillion: number | null
  fundMillion: number | null
  perCapitaBudgetThousand: number | null
  fiscalBalanceRate: number | null
  debtRatio: number | null
  debtAmountMillion: number | null
}

export interface LofinSectorExecutionRow {
  fiscalYear: string
  execDate: string
  lafCode: string
  lafName: string
  fieldCode: string
  fieldName: string
  accountType: string
  budgetCurrentWon: number
  spentWon: number
  executionRatePct: number | null
  nationalFundWon: number
  sidoFundWon: number
  sigunguFundWon: number
}

export interface LofinFiscalBundle {
  fiscalYear: string
  debtYear: string
  regionNameQuery: string
  matchedRegion: LofinBudgetRow | null
  topBudgets: LofinBudgetRow[]
  allBudgets: LofinBudgetRow[]
  dailySectorExecutions: LofinSectorExecutionRow[]
  dailyExecDate: string | null
}

const LOFIN_HUB_BASE = 'https://www.lofin365.go.kr/lf/hub'
const LOFIN_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours

function toNum(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null
  const s = String(v).replace(/,/g, '').trim()
  if (!s || s === '-') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const LOFIN_SIDO_PREFIXES: Record<string, string[]> = {
  서울특별시: ['서울'],
  서울: ['서울'],
  부산광역시: ['부산'],
  부산: ['부산'],
  대구광역시: ['대구'],
  대구: ['대구'],
  인천광역시: ['인천'],
  인천: ['인천'],
  광주광역시: ['광주'],
  광주: ['광주'],
  대전광역시: ['대전'],
  대전: ['대전'],
  울산광역시: ['울산'],
  울산: ['울산'],
  세종특별자치시: ['세종'],
  세종: ['세종'],
  경기도: ['경기'],
  경기: ['경기'],
  강원특별자치도: ['강원'],
  강원도: ['강원'],
  강원: ['강원'],
  충청북도: ['충북'],
  충북: ['충북'],
  충청남도: ['충남'],
  충남: ['충남'],
  전북특별자치도: ['전북'],
  전라북도: ['전북'],
  전북: ['전북'],
  전라남도: ['전남'],
  전남: ['전남'],
  전남광주통합특별시: ['전남광주', '광주', '전남'],
  전남광주: ['전남광주', '광주', '전남'],
  경상북도: ['경북'],
  경북: ['경북'],
  경상남도: ['경남'],
  경남: ['경남'],
  제주특별자치도: ['제주'],
  제주도: ['제주'],
  제주: ['제주'],
}

function normalizeLofinName(name: string): string {
  return name
    .replace(/\s+/g, '')
    .replace(/본청$/, '')
    .replace(/특별자치시|특별자치도|특별시|광역시/g, '')
}

function buildLofinCandidateNames(regionNameQuery: string): string[] {
  const parts = regionNameQuery.trim().split(/\s+/).filter(Boolean)
  const candidates: string[] = []
  if (parts.length >= 2) {
    const sidoRaw = parts[0]
    const sggRaw = parts.slice(1).join('')
    const prefixes = LOFIN_SIDO_PREFIXES[sidoRaw] ?? [normalizeLofinName(sidoRaw)]
    for (const p of prefixes) {
      candidates.push(`${p}${sggRaw}`)
    }
  }
  candidates.push(normalizeLofinName(regionNameQuery))
  return [...new Set(candidates)]
}

async function queryLofinHub(
  serviceCode: string,
  apiKey: string,
  extraParams: Record<string, string>,
  pSize = 300,
): Promise<{ rows: Array<Record<string, unknown>>; resultCode: string; message: string }> {
  const url = new URL(`${LOFIN_HUB_BASE}/${serviceCode}`)
  url.searchParams.set('Key', apiKey)
  url.searchParams.set('Type', 'json')
  url.searchParams.set('pIndex', '1')
  url.searchParams.set('pSize', String(pSize))
  for (const [k, v] of Object.entries(extraParams)) {
    if (v) url.searchParams.set(k, v)
  }

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`LOFIN365 ${serviceCode} HTTP ${res.status}: ${text.slice(0, 140)}`)
  }

  let json: Record<string, unknown>
  try {
    json = JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new Error(`LOFIN365 ${serviceCode} JSON 파싱 실패: ${text.slice(0, 140)}`)
  }

  // Root RESULT only (often INFO-200 no data or ERROR-xxx)
  if (!(serviceCode in json) && 'RESULT' in json) {
    const r = json.RESULT as Array<{ CODE?: string; MESSAGE?: string }> | { CODE?: string; MESSAGE?: string }
    const item = Array.isArray(r) ? r[0] : r
    const code = String(item?.CODE ?? 'UNKNOWN')
    const msg = String(item?.MESSAGE ?? '')
    if (code === 'INFO-200') return { rows: [], resultCode: code, message: msg }
    throw new Error(`LOFIN365 ${serviceCode} 오류(${code}): ${msg}`)
  }

  const block = json[serviceCode]
  let rows: Array<Record<string, unknown>> = []
  let resultCode = 'INFO-000'
  let message = ''

  if (Array.isArray(block)) {
    for (const part of block as Array<Record<string, unknown>>) {
      if (Array.isArray(part.head)) {
        for (const h of part.head as Array<Record<string, unknown>>) {
          const resObj = h.RESULT as { CODE?: string; MESSAGE?: string } | undefined
          if (resObj?.CODE) {
            resultCode = String(resObj.CODE)
            message = String(resObj.MESSAGE ?? '')
          }
        }
      }
      if (Array.isArray(part.row)) {
        rows = part.row as Array<Record<string, unknown>>
      }
    }
  }

  if (resultCode !== 'INFO-000' && resultCode !== 'INFO-200') {
    throw new Error(`LOFIN365 ${serviceCode} 오류(${resultCode}): ${message}`)
  }
  return { rows, resultCode, message }
}

async function queryLatestAvailableYear(
  serviceCode: string,
  apiKey: string,
  candidateYears: string[],
): Promise<{ year: string; rows: Array<Record<string, unknown>> }> {
  let lastError: unknown = null
  for (const yr of candidateYears) {
    try {
      const res = await queryLofinHub(serviceCode, apiKey, { fyr: yr }, 300)
      if (res.rows.length > 0) {
        return { year: yr, rows: res.rows }
      }
    } catch (err) {
      lastError = err
      // If auth error, fail immediately instead of retrying years
      if (err instanceof Error && /ERROR-290|ERROR-337|인증키/i.test(err.message)) {
        throw err
      }
    }
  }
  if (lastError) throw lastError
  return { year: candidateYears[0], rows: [] }
}

function getRecentKstDateStrings(daysBack = 7): string[] {
  const out: string[] = []
  const nowKstMs = Date.now() + 9 * 60 * 60 * 1000
  for (let d = 1; d <= daysBack; d++) {
    const dt = new Date(nowKstMs - d * 24 * 60 * 60 * 1000)
    const y = dt.getUTCFullYear()
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
    const day = String(dt.getUTCDate()).padStart(2, '0')
    out.push(`${y}${m}${day}`)
  }
  return out
}

/**
 * Fetches rich local finance data from LOFIN365 (행정안전부 지방재정365 Open API):
 *  - ACEXBG: 세출예산 규모 (일반회계·특별회계·기금)
 *  - HCDIB: 주민 1인당 세출예산액
 *  - EEHIA: 통합재정수지비율 [당초]
 *  - HEDFC: 예산대비 채무비율
 *  - HCFDA: 당해연도 일일 분야별 세출 집행현황 (for selected municipality)
 */
export async function fetchLofinFiscalBundle(
  regionNameQuery = '용인시',
  requestedYear?: string,
  forceRefresh = false,
): Promise<ApiEnvelope<LofinFiscalBundle>> {
  const now = new Date().toISOString()
  const apiKey = getApiKey('LOFIN365_API_KEY')
  const sourceBase = {
    agency: '행정안전부 지방재정365',
    dataset: '세출예산·1인당예산·통합재정수지·채무비율·분야별집행 (ACEXBG/HCDIB/EEHIA/HEDFC/HCFDA)',
    fetchedAt: now,
  }

  if (!apiKey) {
    return {
      status: 'not_configured',
      data: null,
      requiredKey: 'LOFIN365_API_KEY',
      source: sourceBase,
      message: '지방재정365 심화 예산·재정지표 조회를 위해 LOFIN365_API_KEY가 필요합니다.',
    }
  }

  const currentYear = new Date().getFullYear()
  const budgetCandidateYears = requestedYear
    ? [requestedYear]
    : [String(currentYear), String(currentYear - 1), String(currentYear - 2)]
  const debtCandidateYears = [String(currentYear - 1), String(currentYear - 2), String(currentYear - 3)]

  const cacheKey = `lofin:bundle:${requestedYear || 'auto'}:${regionNameQuery}`
  if (!forceRefresh) {
    const cached = getCached<LofinFiscalBundle>(cacheKey)
    if (cached) {
      return {
        status: 'live',
        data: cached.value,
        source: {
          ...sourceBase,
          referencePeriod: `${cached.value.fiscalYear} 회계연도`,
          fetchedAt: cached.storedAt,
          cached: true,
        },
      }
    }
  }

  try {
    // Parallel fetch of 4 national local-finance tables
    const [budgetRes, perCapitaRes, balanceRes, debtRes] = await Promise.all([
      queryLatestAvailableYear('ACEXBG', apiKey, budgetCandidateYears),
      queryLatestAvailableYear('HCDIB', apiKey, budgetCandidateYears).catch(() => ({
        year: budgetCandidateYears[0],
        rows: [] as Array<Record<string, unknown>>,
      })),
      queryLatestAvailableYear('EEHIA', apiKey, budgetCandidateYears).catch(() => ({
        year: budgetCandidateYears[0],
        rows: [] as Array<Record<string, unknown>>,
      })),
      queryLatestAvailableYear('HEDFC', apiKey, debtCandidateYears).catch(() => ({
        year: debtCandidateYears[0],
        rows: [] as Array<Record<string, unknown>>,
      })),
    ])

    const perCapitaByLaf = new Map<string, number | null>()
    for (const r of perCapitaRes.rows) {
      const code = String(r.laf_cd ?? '').trim()
      if (code) perCapitaByLaf.set(code, toNum(r.rate))
    }

    const balanceByLaf = new Map<string, number | null>()
    for (const r of balanceRes.rows) {
      const code = String(r.laf_cd ?? '').trim()
      if (code) balanceByLaf.set(code, toNum(r.rate))
    }

    const debtByLaf = new Map<string, { ratio: number | null; amount: number | null }>()
    for (const r of debtRes.rows) {
      const code = String(r.laf_cd ?? '').trim()
      if (code) {
        debtByLaf.set(code, {
          ratio: toNum(r.rate),
          amount: toNum(r.pfa_amt1),
        })
      }
    }

    const allBudgets: LofinBudgetRow[] = budgetRes.rows
      .map((r) => {
        const lafCode = String(r.laf_cd ?? '').trim()
        const debt = debtByLaf.get(lafCode)
        return {
          fiscalYear: String(r.fyr ?? budgetRes.year),
          sidoName: String(r.wa_laf_hg_nm ?? '').trim(),
          lafCode,
          lafName: String(r.laf_hg_nm ?? '').trim(),
          totalBudgetMillion: toNum(r.ane_tott_amt),
          generalAccountMillion: toNum(r.gen_acnt_amt),
          publicEnterpriseMillion: toNum(r.pbco_spc_acnt_amt),
          otherSpecialMillion: toNum(r.etc_spc_acnt_amt),
          fundMillion: toNum(r.fnd_amt),
          perCapitaBudgetThousand: perCapitaByLaf.get(lafCode) ?? null,
          fiscalBalanceRate: balanceByLaf.get(lafCode) ?? null,
          debtRatio: debt?.ratio ?? null,
          debtAmountMillion: debt?.amount ?? null,
        }
      })
      .filter((b) => b.lafCode && b.lafName)
      .sort((a, b) => (b.totalBudgetMillion ?? 0) - (a.totalBudgetMillion ?? 0))

    // Match the target municipality strictly by Sido+Sigungu first (prevents '동구' -> '인천남동구' or '고성군' collisions!)
    const candidates = buildLofinCandidateNames(regionNameQuery)
    const shortCity = regionNameQuery.trim().split(/\s+/).pop() || regionNameQuery
    const matchedRegion =
      allBudgets.find((b) => candidates.includes(normalizeLofinName(b.lafName))) ??
      allBudgets.find((b) =>
        candidates.some((c) => normalizeLofinName(b.lafName) === `${c}시` || normalizeLofinName(b.lafName) === `${c}군`),
      ) ??
      allBudgets.find((b) => normalizeLofinName(b.lafName) === shortCity) ??
      null

    // Fetch live daily sector execution (HCFDA) for the matched municipality using its live laf_cd
    let dailySectorExecutions: LofinSectorExecutionRow[] = []
    let dailyExecDate: string | null = null
    if (matchedRegion) {
      for (const dateStr of getRecentKstDateStrings(7)) {
        try {
          const hcfda = await queryLofinHub(
            'HCFDA',
            apiKey,
            { fyr: dateStr.slice(0, 4), laf_cd: matchedRegion.lafCode, exe_ymd: dateStr },
            100,
          )
          if (hcfda.rows.length > 0) {
            dailyExecDate = dateStr
            // Aggregate by field name (fld_nm) across accounts or keep 일반회계
            const byField = new Map<string, LofinSectorExecutionRow>()
            for (const row of hcfda.rows) {
              const fieldName = String(row.fld_nm ?? '').trim()
              const fieldCode = String(row.fld_cd ?? '').trim()
              if (!fieldName) continue
              const budgetCurr = toNum(row.bdg_camt_amt) ?? 0
              const spent = toNum(row.ep_amt) ?? 0
              const nat = toNum(row.bdg_ntep) ?? 0
              const sido = toNum(row.city_amt) ?? 0
              const sgg = toNum(row.sggep) ?? 0
              const prev = byField.get(fieldName)
              if (prev) {
                prev.budgetCurrentWon += budgetCurr
                prev.spentWon += spent
                prev.nationalFundWon += nat
                prev.sidoFundWon += sido
                prev.sigunguFundWon += sgg
                prev.executionRatePct =
                  prev.budgetCurrentWon > 0
                    ? Number(((prev.spentWon / prev.budgetCurrentWon) * 100).toFixed(1))
                    : null
              } else {
                byField.set(fieldName, {
                  fiscalYear: String(row.fyr ?? dateStr.slice(0, 4)),
                  execDate: dateStr,
                  lafCode: matchedRegion.lafCode,
                  lafName: matchedRegion.lafName,
                  fieldCode,
                  fieldName,
                  accountType: String(row.acnt_dv_nm ?? '전체'),
                  budgetCurrentWon: budgetCurr,
                  spentWon: spent,
                  executionRatePct:
                    budgetCurr > 0 ? Number(((spent / budgetCurr) * 100).toFixed(1)) : null,
                  nationalFundWon: nat,
                  sidoFundWon: sido,
                  sigunguFundWon: sgg,
                })
              }
            }
            dailySectorExecutions = [...byField.values()].sort(
              (a, b) => b.budgetCurrentWon - a.budgetCurrentWon,
            )
            break
          }
        } catch {
          // Try previous business day if weekend/holiday has no execution snapshot
        }
      }
    }

    const bundle: LofinFiscalBundle = {
      fiscalYear: budgetRes.year,
      debtYear: debtRes.year,
      regionNameQuery,
      matchedRegion,
      topBudgets: allBudgets.slice(0, 40),
      allBudgets,
      dailySectorExecutions,
      dailyExecDate,
    }

    const storedAt = setCached(cacheKey, bundle, LOFIN_TTL_MS)
    return {
      status: 'live',
      data: bundle,
      source: {
        ...sourceBase,
        referencePeriod: `${bundle.fiscalYear} 회계연도${dailyExecDate ? ` · 집행일 ${dailyExecDate}` : ''}`,
        fetchedAt: storedAt,
        cached: false,
      },
    }
  } catch (err) {
    return {
      status: 'error',
      data: null,
      requiredKey: 'LOFIN365_API_KEY',
      source: sourceBase,
      message: '지방재정365 Open API 응답을 불러오지 못했습니다.',
      errorDetail: err instanceof Error ? err.message : String(err),
    }
  }
}
