import type { PinnedIndicatorPref } from './types'

export type ThemePackId = 'demographics' | 'fiscal' | 'welfare' | 'safety'

export const DEFAULT_PINNED_INDICATORS: PinnedIndicatorPref[] = [
  { id: 'population', label: '총인구', tblId: 'DT_1B040A3', orgId: '101' },
  { id: 'aging_rate', label: '고령화율', tblId: 'DT_1YL20631', orgId: '101' },
  { id: 'fertility_rate', label: '출산율', tblId: 'DT_1B81A23', orgId: '101' },
  { id: 'fiscal_independence', label: '재정자립도', tblId: 'DT_1YL20921', orgId: '101' },
]

export const MAX_PINNED_INDICATORS = 8
export const MIN_PINNED_INDICATORS = 2

export const DEFAULT_COMPARE_INDICATORS: PinnedIndicatorPref[] = [
  { id: 'population', label: '총인구', tblId: 'DT_1B040A3', orgId: '101' },
  { id: 'aging_rate', label: '고령화율', tblId: 'DT_1YL20631', orgId: '101' },
  { id: 'fertility_rate', label: '출산율', tblId: 'DT_1B81A23', orgId: '101' },
  { id: 'fiscal_independence', label: '재정자립도', tblId: 'DT_1YL20921', orgId: '101' },
  { id: 'fiscal_autonomy', label: '재정자주도', tblId: 'DT_1YL20891', orgId: '101' },
  { id: 'single_household', label: '1인가구', tblId: 'DT_1YL21161', orgId: '101' },
]

export const MAX_COMPARE_INDICATORS = 10
export const MIN_COMPARE_INDICATORS = 3

export function formatPercentileBadge(rank: number, totalCount: number): {
  text: string
  isTopHalf: boolean
} {
  if (totalCount <= 0 || rank <= 0) return { text: '—', isTopHalf: true }
  const topPct = (rank / totalCount) * 100
  if (topPct <= 50) {
    const num = topPct < 10 ? topPct.toFixed(1) : String(Math.round(topPct))
    return { text: `상위 ${num}%`, isTopHalf: true }
  }
  const rankFromBottom = Math.max(1, totalCount - rank + 1)
  const bottomPct = (rankFromBottom / totalCount) * 100
  const num = bottomPct < 10 ? bottomPct.toFixed(1) : String(Math.round(bottomPct))
  return { text: `하위 ${num}%`, isTopHalf: false }
}

export interface IndicatorMeta {
  id: string
  theme: ThemePackId
  label: string
  shortLabel: string
  unit: string
  decimals: number
  higherIsBetter: boolean | null
  description: string
  agency: string
  tableId: string
  cycle: string
}

export interface ThemePackMeta {
  id: ThemePackId
  title: string
  subtitle: string
  policyUseCase: string
  indicatorIds: string[]
}

/**
 * Default user preference presets (region codes only — zero statistical numbers).
 * Default pinned municipality: Yongin Special City (41460)
 * Default benchmark comparison group: 5 Special Cities (용인·수원·고양·창원·화성)
 */
export const DEFAULT_PINNED_REGION_CODE = '41460'
export const DEFAULT_COMPARE_CODES = ['41460', '41110', '41280', '48120', '41590'] as const

export const SPECIAL_CITY_PRESETS = [
  {
    id: 'special-5',
    label: '특례시 5곳 (용인·수원·고양·창원·화성)',
    codes: ['41460', '41110', '41280', '48120', '41590'],
  },
  {
    id: 'gyeonggi-south',
    label: '경기 남부 인접권 (용인·수원·성남·화성·평택)',
    codes: ['41460', '41110', '41130', '41590', '41220'],
  },
  {
    id: 'metro-core',
    label: '주요 대도시 비교 (용인·성남·청주·천안·전주)',
    codes: ['41460', '41130', '43110', '44130', '52110'],
  },
] as const

export const INDICATORS: IndicatorMeta[] = [
  {
    id: 'population',
    theme: 'demographics',
    label: '주민등록 총인구',
    shortLabel: '총인구',
    unit: '명',
    decimals: 0,
    higherIsBetter: null,
    description: '행정안전부 주민등록 기준 전국 시도·시군구 월별 총인구수',
    agency: '행정안전부 (KOSIS)',
    tableId: '101/DT_1B040A3',
    cycle: '월간',
  },
  {
    id: 'aging_rate',
    theme: 'demographics',
    label: '고령인구비율 (65세+)',
    shortLabel: '고령화율',
    unit: '%',
    decimals: 1,
    higherIsBetter: false,
    description: '전체 인구 중 65세 이상 비율 (14% 고령사회 · 20% 초고령사회)',
    agency: '통계청 e-지방지표',
    tableId: '101/DT_1YL20631',
    cycle: '연간',
  },
  {
    id: 'fertility_rate',
    theme: 'demographics',
    label: '합계출산율',
    shortLabel: '출산율',
    unit: '명',
    decimals: 3,
    higherIsBetter: true,
    description: '가임여성(15~49세) 1명당 평균 출생아 수 (저출생 대응 핵심지표)',
    agency: '통계청 인구동향조사',
    tableId: '101/DT_1B81A23',
    cycle: '연간',
  },
  {
    id: 'fiscal_independence',
    theme: 'fiscal',
    label: '재정자립도',
    shortLabel: '재정자립도',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    description: '일반회계 세입 중 지방세·세외수입 등 자체수입 비중',
    agency: '행정안전부 · e-지방지표',
    tableId: '101/DT_1YL20921',
    cycle: '연간',
  },
  {
    id: 'fiscal_autonomy',
    theme: 'fiscal',
    label: '재정자주도',
    shortLabel: '재정자주도',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    description: '자체수입 + 자주재원(교부세·조정교부금)의 자율 편성 비중',
    agency: '행정안전부 · e-지방지표',
    tableId: '101/DT_1YL20891',
    cycle: '연간',
  },
  {
    id: 'single_household',
    theme: 'welfare',
    label: '1인가구 비율',
    shortLabel: '1인가구',
    unit: '%',
    decimals: 1,
    higherIsBetter: null,
    description: '전체 일반가구 대비 1인가구 비중 (복지·돌봄·주거정책 기준)',
    agency: '통계청 e-지방지표',
    tableId: '101/DT_1YL21161',
    cycle: '연간',
  },
  {
    id: 'cultural_facilities',
    theme: 'welfare',
    label: '인구 10만명당 문화시설',
    shortLabel: '문화시설',
    unit: '개',
    decimals: 2,
    higherIsBetter: true,
    description: '도서관·박물관·미술관·문예회관 등 주민 생활 SOC 밀도',
    agency: '문체부 · e-지방지표',
    tableId: '101/DT_1YL20931',
    cycle: '연간',
  },
]

export const INDICATOR_MAP = new Map<string, IndicatorMeta>(INDICATORS.map((i) => [i.id, i]))

export const THEME_PACKS: ThemePackMeta[] = [
  {
    id: 'demographics',
    title: '저출생 · 고령화 · 소멸위험',
    subtitle: '인구변동, 고령화율, 합계출산율, 5세별 인구피라미드 & 지방소멸위험지수',
    policyUseCase: '인구정책 기본계획 · 보육/노인복지 수요 예측 · 의회 업무보고',
    indicatorIds: ['population', 'aging_rate', 'fertility_rate'],
  },
  {
    id: 'fiscal',
    title: '지방재정 건전성 · 예산',
    subtitle: '재정자립도, 재정자주도 + 지방재정365 심화 예산 현황',
    policyUseCase: '예산 편성 근거 · 국도비 매칭 분석 · 타 지자체 재정 벤치마킹',
    indicatorIds: ['fiscal_independence', 'fiscal_autonomy'],
  },
  {
    id: 'welfare',
    title: '복지 · 주거 · 생활 인프라',
    subtitle: '1인가구 비율 및 인구 10만명당 문화기반시설 밀도',
    policyUseCase: '고독사 예방·1인가구 지원 · 생활 SOC 확충 타당성 근거',
    indicatorIds: ['single_household', 'cultural_facilities'],
  },
  {
    id: 'safety',
    title: '실시간 안전 · 환경 · 기상',
    subtitle: '에어코리아 미세먼지 · 기상청 초단기실황/특보 · 행안부 긴급재난문자',
    policyUseCase: '현장점검 · 재난안전대책본부 상황브리핑 · 미세먼지 비상저감조치',
    indicatorIds: [],
  },
]

export function formatStatValue(value: number | null | undefined, unit: string, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const formatted = value.toLocaleString('ko-KR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  return `${formatted}${unit ? ` ${unit}` : ''}`
}

export function formatPeriodLabel(period: string | null | undefined): string {
  if (!period) return '기준시점 확인중'
  const trimmed = period.trim()
  if (/^\d{4}H[12]$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}년 ${trimmed.endsWith('1') ? '상반기' : '하반기'}`
  }
  if (/^\d{4}Q[1-4]$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}년 ${trimmed.slice(5)}분기`
  }
  if (/^\d{6}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}년 ${Number(trimmed.slice(4, 6))}월`
  }
  if (/^\d{4}$/.test(trimmed)) {
    return `${trimmed}년`
  }
  return trimmed
}

export function formatTimestampKst(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  } catch {
    return iso
  }
}
