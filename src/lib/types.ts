export type TabId = 'briefing' | 'map' | 'themes' | 'compare' | 'pocketbook'

export type ThemeMode = 'light' | 'dark'

export type ApiEnvKey =
  | 'KOSIS_API_KEY'
  | 'KMA_APIHUB_KEY'
  | 'DATA_GO_KR_API_KEY'
  | 'SAFETYDATA_API_KEY'
  | 'LOFIN365_API_KEY'

export type ApiEnvelopeStatus = 'live' | 'not_configured' | 'error'

export interface ApiSourceMeta {
  agency: string
  dataset: string
  tableId?: string
  referencePeriod?: string | null
  fetchedAt: string
  cached?: boolean
  offlineCached?: boolean
}

export interface ApiEnvelope<T> {
  status: ApiEnvelopeStatus
  data: T | null
  source: ApiSourceMeta
  requiredKey?: ApiEnvKey
  message?: string
  errorDetail?: string
}

export interface ApiKeyStatus {
  key: ApiEnvKey
  label: string
  portal: string
  portalUrl: string
  required: boolean
  configured: boolean
  maskedPreview: string | null
  scope: string
}

export interface ApiHealthResponse {
  ok: boolean
  zeroHardcodedData: boolean
  serverTime: string
  clearedCacheEntries: number
  keys: ApiKeyStatus[]
}

export interface SidoMeta {
  code: string
  name: string
  shortName: string
  airKoreaName: string
  lat: number
  lng: number
  nx: number
  ny: number
}

export interface SigunguMeta {
  code: string
  sidoCode: string
  sidoName: string
  name: string
  fullName: string
  airKoreaName?: string
  subDistricts: Array<{ code: string; name: string }>
  lat: number
  lng: number
  nx: number
  ny: number
}

export interface RegionsMeta {
  source: string
  generatedAt: string
  sidoCount: number
  sigunguCount: number
  sidos: SidoMeta[]
  sigungus: SigunguMeta[]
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

export interface PinnedIndicatorPref {
  id: string
  label: string
  tblId?: string
  orgId?: string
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

export interface DisasterMessageItem {
  serialNo: string
  createdAt: string
  regionName: string
  emergencyStep: string
  disasterType: string
  message: string
}

export interface RealtimeBundle {
  fetchedAt: string
  airQuality: ApiEnvelope<AirQualityReading>
  weather: ApiEnvelope<WeatherLiveReading>
  warnings: ApiEnvelope<WeatherWarningItem[]>
  disasters: ApiEnvelope<DisasterMessageItem[]>
}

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

export interface PocketbookBookmark {
  id: string
  type: 'region' | 'indicator'
  targetCode: string
  title: string
  subtitle: string
  savedAt: string
}

export interface CachedApiRecord {
  cacheKey: string
  savedAt: string
  agency: string
  dataset: string
  referencePeriod: string | null
  payload: unknown
}
