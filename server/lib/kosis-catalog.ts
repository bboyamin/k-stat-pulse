export type ThemePackId =
  | 'demographics'
  | 'fiscal'
  | 'economy'
  | 'welfare'
  | 'safety'

export interface KosisIndicatorSpec {
  id: string
  theme: ThemePackId
  label: string
  shortLabel: string
  unit: string
  decimals: number
  higherIsBetter: boolean | null
  description: string
  agency: string
  orgId: string
  tblId: string
  prdSe: 'M' | 'Q' | 'Y'
  defaultItmId: string
  preferredItemKeywords: string[]
  newEstPrdCnt: number
  /** Extra objL parameters if required by the KOSIS table */
  extraParams?: Record<string, string>
}

/**
 * Official KOSIS (Statistics Korea) table catalog metadata ONLY.
 * Zero statistical numbers are stored here — all values are fetched live via /api/kosis.
 */
export const KOSIS_INDICATORS: KosisIndicatorSpec[] = [
  {
    id: 'population',
    theme: 'demographics',
    label: '주민등록 총인구',
    shortLabel: '총인구',
    unit: '명',
    decimals: 0,
    higherIsBetter: null,
    description: '행정안전부 주민등록 기준 시도·시군구별 월별 총인구수',
    agency: '행정안전부 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1B040A3',
    prdSe: 'M',
    defaultItmId: 'T20',
    preferredItemKeywords: ['총인구수', '인구수', '계'],
    newEstPrdCnt: 6,
  },
  {
    id: 'aging_rate',
    theme: 'demographics',
    label: '고령인구비율 (65세 이상)',
    shortLabel: '고령화율',
    unit: '%',
    decimals: 1,
    higherIsBetter: false,
    description: '총인구 대비 65세 이상 고령인구 비율 (20% 이상 초고령사회)',
    agency: '통계청 e-지방지표 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1YL20631',
    prdSe: 'Y',
    defaultItmId: 'T10',
    preferredItemKeywords: ['고령인구비율', '비율'],
    newEstPrdCnt: 5,
  },
  {
    id: 'fertility_rate',
    theme: 'demographics',
    label: '합계출산율',
    shortLabel: '합계출산율',
    unit: '명',
    decimals: 3,
    higherIsBetter: true,
    description: '가임여성(15~49세) 1명이 평생 낳을 것으로 예상되는 평균 출생아 수',
    agency: '통계청 인구동향조사 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1B81A23',
    prdSe: 'Y',
    defaultItmId: 'T2',
    preferredItemKeywords: ['합계출산율', '출산율'],
    newEstPrdCnt: 5,
  },
  {
    id: 'fiscal_independence',
    theme: 'fiscal',
    label: '재정자립도',
    shortLabel: '재정자립도',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    description: '일반회계 세입 중 자체수입(지방세+세외수입) 비중',
    agency: '행정안전부 · e-지방지표 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1YL20921',
    prdSe: 'Y',
    defaultItmId: 'T10',
    preferredItemKeywords: ['재정자립도', '자립도'],
    newEstPrdCnt: 5,
  },
  {
    id: 'fiscal_autonomy',
    theme: 'fiscal',
    label: '재정자주도',
    shortLabel: '재정자주도',
    unit: '%',
    decimals: 1,
    higherIsBetter: true,
    description: '자체수입에 자주재원(지방교부세·조정교부금)을 더한 재정 운용 자율성 지표',
    agency: '행정안전부 · e-지방지표 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1YL20891',
    prdSe: 'Y',
    defaultItmId: 'T10',
    preferredItemKeywords: ['재정자주도', '자주도'],
    newEstPrdCnt: 5,
  },
  {
    id: 'single_household',
    theme: 'welfare',
    label: '1인가구 비율',
    shortLabel: '1인가구',
    unit: '%',
    decimals: 1,
    higherIsBetter: null,
    description: '전체 일반가구 중 1인가구가 차지하는 비중 (복지·돌봄 정책 핵심 지표)',
    agency: '통계청 e-지방지표 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1YL21161',
    prdSe: 'Y',
    defaultItmId: 'T10',
    preferredItemKeywords: ['1인가구비율', '1인가구', '비율'],
    newEstPrdCnt: 5,
  },
  {
    id: 'cultural_facilities',
    theme: 'welfare',
    label: '인구 10만명당 문화기반시설',
    shortLabel: '문화시설',
    unit: '개',
    decimals: 2,
    higherIsBetter: true,
    description: '공공도서관·박물관·미술관·문예회관 등 주민 정주여건 인프라 밀도',
    agency: '문화체육관광부 · e-지방지표 (KOSIS)',
    orgId: '101',
    tblId: 'DT_1YL20931',
    prdSe: 'Y',
    defaultItmId: 'T10',
    preferredItemKeywords: ['문화기반시설', '시설수'],
    newEstPrdCnt: 5,
  },
]

export const KOSIS_INDICATOR_MAP = new Map<string, KosisIndicatorSpec>(
  KOSIS_INDICATORS.map((item) => [item.id, item]),
)

export const KOSIS_AGE_PYRAMID_SPEC = {
  agency: '행정안전부 · 통계청 (KOSIS)',
  dataset: '행정구역별/5세별 주민등록인구 (월간)',
  orgId: '101',
  tblId: 'DT_1B04005N',
  prdSe: 'M' as const,
}
