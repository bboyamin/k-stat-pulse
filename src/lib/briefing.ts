import {
  formatPercentileBadge,
  formatPeriodLabel,
  formatStatValue,
  formatTimestampKst,
} from './indicators'
import { buildXlsxBlob, type XlsxCellValue } from './xlsx-export'
import type {
  ApiEnvelope,
  IndicatorDataset,
  NationalDistribution,
  RealtimeBundle,
  RegionStatRow,
  SigunguMeta,
} from './types'

export interface BriefingKpiSnapshot {
  label: string
  row: RegionStatRow
  rank: number
  totalCount: number
  unit: string
  decimals: number
  agency: string
  period: string | null
  distribution?: NationalDistribution | null
}

/**
 * Generates an official-style 1-minute civil-service briefing memo from LIVE fetched data ONLY.
 * Returns null if no live KPI or real-time readings are available (never fabricates figures).
 */
export function buildCivilServiceBriefingText(params: {
  region: SigunguMeta
  kpis: BriefingKpiSnapshot[]
  realtime: RealtimeBundle | null
}): string | null {
  const { region, kpis, realtime } = params
  const hasAir = realtime?.airQuality.status === 'live' && realtime.airQuality.data !== null
  const hasWeather = realtime?.weather.status === 'live' && realtime.weather.data !== null

  if (kpis.length === 0 && !hasAir && !hasWeather) {
    return null
  }

  const lines: string[] = []
  lines.push(`[${region.fullName} 핵심 통계 1분 브리핑]`)
  lines.push(`작성시각: ${formatTimestampKst(new Date().toISOString())} (공식 Open API 실수신 기준)`)
  lines.push('')

  if (kpis.length > 0) {
    lines.push('1. 주요 공식 지표 현황')
    for (const k of kpis) {
      const valStr = formatStatValue(k.row.value, k.unit, k.decimals)
      const deltaStr =
        k.row.delta !== null
          ? ` (전기 대비 ${k.row.delta >= 0 ? '+' : ''}${k.row.delta.toLocaleString('ko-KR', {
              maximumFractionDigits: k.decimals,
            })}${k.unit})`
          : ''
      const pctBadge = formatPercentileBadge(k.rank, k.totalCount)
      const meanStr =
        k.distribution && Number.isFinite(k.distribution.mean)
          ? `, 전국평균 ${formatStatValue(k.distribution.mean, k.unit, k.decimals)}`
          : ''
      lines.push(
        `  • ${k.label}: ${valStr}${deltaStr} — 전국 ${k.totalCount}곳 중 ${k.rank}위 (${pctBadge.text}${meanStr}) [${formatPeriodLabel(k.period)}, ${k.agency}]`,
      )
    }
    lines.push('')
  }

  if (hasWeather || hasAir) {
    lines.push('2. 실시간 현장 기상·대기 현황')
    if (hasWeather && realtime?.weather.data) {
      const w = realtime.weather.data
      lines.push(
        `  • 기상청 실황 (${w.baseDate} ${w.baseTime.slice(0, 2)}:${w.baseTime.slice(2)}): 기온 ${w.temperatureC ?? '—'}°C, 습도 ${w.humidityPct ?? '—'}%, 풍속 ${w.windSpeedMs ?? '—'}m/s, 강수(${w.precipitationType})`,
      )
    }
    if (hasAir && realtime?.airQuality.data) {
      const a = realtime.airQuality.data
      lines.push(
        `  • 에어코리아 (${a.stationName} · ${a.dataTime}): 미세먼지 PM10 ${a.pm10 ?? '—'}㎍/㎥(${a.pm10Grade}), 초미세먼지 PM2.5 ${a.pm25 ?? '—'}㎍/㎥(${a.pm25Grade})`,
      )
    }
  }

  lines.push('')
  lines.push('※ 본 요약은 국가승인통계(KOSIS) 및 정부 공공 Open API 실시간 수신 수치를 기반으로 자동 생성되었습니다.')
  return lines.join('\n')
}

export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled'

function isMobileShareDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
}

async function saveOrShareFile(file: File): Promise<ExportOutcome> {
  // On iPhone/Android (especially iOS Home Screen PWA), native Share Sheet lets users
  // save directly to Photos, Files app, or send via KakaoTalk/AirDrop reliably.
  if (
    isMobileShareDevice() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    navigator.canShare?.({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled'
      }
      // Fall through to standard download if share fails
    }
  }

  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Delay revoking Blob URL so Safari/mobile browsers finish reading the file
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}

function sanitizeFilename(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
}

/**
 * Exports rows as a real OOXML Excel workbook (.xlsx) so Korean text and table
 * formatting render cleanly without encoding garbling in iPhone KakaoTalk preview,
 * Apple Files/Numbers, Microsoft Excel, Hancom Cell, and Google Sheets.
 */
export async function downloadExcelXlsx(params: {
  filename: string
  sheetName: string
  headers: string[]
  rows: XlsxCellValue[][]
  title?: string
}): Promise<ExportOutcome> {
  const cleaned = sanitizeFilename(params.filename) || '전국통계'
  const safeName = cleaned.endsWith('.xlsx') ? cleaned : `${cleaned}.xlsx`
  const blob = buildXlsxBlob({
    sheetName: params.sheetName,
    headers: params.headers,
    rows: params.rows,
    title: params.title ?? params.sheetName,
  })
  const file = new File([blob], safeName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  return saveOrShareFile(file)
}

/**
 * Exports rows as UTF-8 BOM CSV so Korean characters render accurately in Excel and Hangul.
 */
export async function downloadCsvWithBom(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): Promise<ExportOutcome> {
  const escapeCell = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return ''
    const str = String(val)
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const csvBody = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n')

  const cleaned = sanitizeFilename(filename) || '전국통계'
  const safeName = cleaned.endsWith('.csv') ? cleaned : `${cleaned}.csv`
  const file = new File(['\uFEFF' + csvBody], safeName, { type: 'text/csv;charset=utf-8' })
  return saveOrShareFile(file)
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

export async function downloadDataUrlPng(
  filename: string,
  dataUrl: string,
): Promise<ExportOutcome> {
  const cleaned = sanitizeFilename(filename) || '전국통계_지도'
  const safeName = cleaned.endsWith('.png') ? cleaned : `${cleaned}.png`
  const commaIdx = dataUrl.indexOf(',')
  let blob: Blob
  if (commaIdx > 0 && dataUrl.slice(0, commaIdx).includes(';base64')) {
    // Decode synchronously so iOS Safari navigator.share retains the tap gesture activation
    const binary = atob(dataUrl.slice(commaIdx + 1))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    blob = new Blob([bytes.buffer], { type: 'image/png' })
  } else {
    const res = await fetch(dataUrl)
    blob = await res.blob()
  }
  const file = new File([blob], safeName, { type: 'image/png' })
  return saveOrShareFile(file)
}

export function findRegionRank(
  envelope: ApiEnvelope<IndicatorDataset> | undefined,
  regionCode: string,
): { row: RegionStatRow; rank: number; totalCount: number } | null {
  if (!envelope || envelope.status !== 'live' || !envelope.data) return null
  const list = envelope.data.sigungus
  const idx = list.findIndex((r) => r.regionCode === regionCode)
  if (idx < 0) return null
  return {
    row: list[idx],
    rank: list[idx].rank || idx + 1,
    totalCount: list[idx].totalCount || list.length,
  }
}
