/**
 * Official KMA (Korea Meteorological Administration) DFS Lambert Conformal Conic projection
 * Converts WGS84 latitude/longitude into KMA short-term forecast grid coordinates (nx, ny).
 */
export function latLngToKmaGrid(lat: number, lng: number): { nx: number; ny: number } {
  const RE = 6371.00877 // Earth radius (km)
  const GRID = 5.0 // Grid spacing (km)
  const SLAT1 = 30.0 // Standard parallel 1 (deg)
  const SLAT2 = 60.0 // Standard parallel 2 (deg)
  const OLON = 126.0 // Reference longitude (deg)
  const OLAT = 38.0 // Reference latitude (deg)
  const XO = 43 // Origin X (grid)
  const YO = 136 // Origin Y (grid)

  const DEGRAD = Math.PI / 180.0
  const re = RE / GRID
  const slat1 = SLAT1 * DEGRAD
  const slat2 = SLAT2 * DEGRAD
  const olon = OLON * DEGRAD
  const olat = OLAT * DEGRAD

  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5)
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn)
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5)
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5)
  ro = (re * sf) / Math.pow(ro, sn)

  let ra = Math.tan(Math.PI * 0.25 + lat * DEGRAD * 0.5)
  ra = (re * sf) / Math.pow(ra, sn)
  let theta = lng * DEGRAD - olon
  if (theta > Math.PI) theta -= 2.0 * Math.PI
  if (theta < -Math.PI) theta += 2.0 * Math.PI
  theta *= sn

  const nx = Math.floor(ra * Math.sin(theta) + XO + 0.5)
  const ny = Math.floor(ro - ra * Math.cos(theta) + YO + 0.5)
  return { nx, ny }
}

/**
 * Returns the latest available KMA Ultra-Short-Term Live Observation (초단기실황) base_date & base_time in KST.
 * KMA publishes hourly observations around HH:10~HH:40; using a 45-minute safety lag avoids empty responses.
 */
export function getKmaUltraSrtBaseDateTime(now = new Date()): { baseDate: string; baseTime: string } {
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000 - 45 * 60 * 1000
  const kst = new Date(kstMs)
  const y = kst.getUTCFullYear()
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const d = String(kst.getUTCDate()).padStart(2, '0')
  const h = String(kst.getUTCHours()).padStart(2, '0')
  return {
    baseDate: `${y}${m}${d}`,
    baseTime: `${h}00`,
  }
}

export function getKstTodayYmd(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000)
  const y = kst.getUTCFullYear()
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const d = String(kst.getUTCDate()).padStart(2, '0')
  return `${y}${m}${d}`
}
