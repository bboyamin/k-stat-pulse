import fs from 'node:fs'
import path from 'node:path'

export type ApiEnvKey =
  | 'KOSIS_API_KEY'
  | 'KMA_APIHUB_KEY'
  | 'DATA_GO_KR_API_KEY'
  | 'SAFETYDATA_API_KEY'
  | 'LOFIN365_API_KEY'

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

function parseDotEnvFile(filePath: string): Record<string, string> {
  const result: Record<string, string> = {}
  if (!fs.existsSync(filePath)) return result
  const content = fs.readFileSync(filePath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (key) result[key] = value
  }
  return result
}

/**
 * Reads an API key from process.env (Vercel/production) or live-reads .env.local in development.
 * Reloading .env.local dynamically means newly saved keys take effect immediately without restarting Vite.
 */
export function getApiKey(key: ApiEnvKey): string | null {
  const fromLocal = readLocalEnv()[key]?.trim()
  if (fromLocal) return fromLocal
  const fromProcess = process.env[key]?.trim()
  if (fromProcess) return fromProcess
  return null
}

function readLocalEnv(): Record<string, string> {
  try {
    const cwd = process.cwd()
    const envLocal = parseDotEnvFile(path.join(cwd, '.env.local'))
    const envBase = parseDotEnvFile(path.join(cwd, '.env'))
    return { ...envBase, ...envLocal }
  } catch {
    return {}
  }
}

export function maskSecret(secret: string | null): string | null {
  if (!secret) return null
  if (secret.length <= 8) return '••••••••'
  return `${secret.slice(0, 4)}••••${secret.slice(-4)}`
}

export function getAllApiKeyStatuses(): ApiKeyStatus[] {
  const specs: Omit<ApiKeyStatus, 'configured' | 'maskedPreview'>[] = [
    {
      key: 'KOSIS_API_KEY',
      label: '통계청 KOSIS 공유서비스',
      portal: '국가통계포털 Open API',
      portalUrl: 'https://kosis.kr/openapi/',
      required: true,
      scope: '전국 시도·시군구 주민등록인구, 연령별 인구(소멸위험지수), 고령화율, 출산율, 1인가구, 재정자립도·자주도',
    },
    {
      key: 'KMA_APIHUB_KEY',
      label: '기상청 API허브 (실황·특보)',
      portal: '기상청 API허브 apihub.kma.go.kr',
      portalUrl: 'https://apihub.kma.go.kr',
      required: true,
      scope: '기상청 초단기실황(기온·습도·강수·풍속) 및 전국 실시간 기상특보',
    },
    {
      key: 'DATA_GO_KR_API_KEY',
      label: '공공데이터포털 (에어코리아)',
      portal: '공공데이터포털 data.go.kr',
      portalUrl: 'https://www.data.go.kr',
      required: true,
      scope: '한국환경공단 에어코리아 실시간 미세먼지(PM10/PM2.5·오존)',
    },
    {
      key: 'SAFETYDATA_API_KEY',
      label: '재난안전데이터공유플랫폼',
      portal: '행안부 긴급재난문자 (DSSP-IF-00247)',
      portalUrl: 'https://www.safetydata.go.kr',
      required: false,
      scope: '실시간 전국·관할 지자체 긴급재난문자 및 안전안내문자 피드',
    },
    {
      key: 'LOFIN365_API_KEY',
      label: '행정안전부 지방재정365',
      portal: '지방재정365 Open API (lofin365.go.kr)',
      portalUrl: 'https://www.lofin365.go.kr',
      required: false,
      scope: '지자체 세출예산 규모(ACEXBG), 주민 1인당 예산(HCDIB), 통합재정수지(EEHIA), 채무비율(HEDFC), 일일 분야별 집행(HCFDA)',
    },
  ]

  return specs.map((spec) => {
    const val = getApiKey(spec.key)
    return {
      ...spec,
      configured: Boolean(val),
      maskedPreview: maskSecret(val),
    }
  })
}

/**
 * Safely encodes a Korean public portal ServiceKey whether the user pasted
 * an already URL-encoded (Encoding) key or a raw (Decoding) key.
 */
export function normalizeServiceKeyForQuery(rawKey: string): string {
  const trimmed = rawKey.trim()
  if (/%[0-9A-Fa-f]{2}/.test(trimmed)) {
    return trimmed
  }
  return encodeURIComponent(trimmed)
}
