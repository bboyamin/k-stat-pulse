import fs from 'node:fs'
import path from 'node:path'
import mapshaper from 'mapshaper'

const INPUT_GEOJSON =
  process.argv[2] ||
  '/Users/bboyamin/.gemini/antigravity/brain/549b304c-2564-4aef-a49b-62408c22cc67/scratch/HangJeongDong_ver20261001.geojson'

const OUT_DIR = path.resolve(process.cwd(), 'public/geo')

// Five former Gwangju autonomous districts inside merged 12 (전남광주통합특별시) — used for AirKorea sidoName compatibility
const GWANGJU_SGG_CODES = new Set(['12210', '12240', '12270', '12300', '12330'])

const SIDO_SHORT_AND_AIRKOREA = {
  '11': { shortName: '서울', airKoreaName: '서울' },
  '12': { shortName: '전남광주', airKoreaName: '전남' },
  '26': { shortName: '부산', airKoreaName: '부산' },
  '27': { shortName: '대구', airKoreaName: '대구' },
  '28': { shortName: '인천', airKoreaName: '인천' },
  '30': { shortName: '대전', airKoreaName: '대전' },
  '31': { shortName: '울산', airKoreaName: '울산' },
  '36': { shortName: '세종', airKoreaName: '세종' },
  '41': { shortName: '경기', airKoreaName: '경기' },
  '43': { shortName: '충북', airKoreaName: '충북' },
  '44': { shortName: '충남', airKoreaName: '충남' },
  '47': { shortName: '경북', airKoreaName: '경북' },
  '48': { shortName: '경남', airKoreaName: '경남' },
  '50': { shortName: '제주', airKoreaName: '제주' },
  '51': { shortName: '강원', airKoreaName: '강원' },
  '52': { shortName: '전북', airKoreaName: '전북' },
}

function latLngToKmaGrid(lat, lng) {
  const RE = 6371.00877
  const GRID = 5.0
  const SLAT1 = 30.0
  const SLAT2 = 60.0
  const OLON = 126.0
  const OLAT = 38.0
  const XO = 43
  const YO = 136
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

  return {
    nx: Math.floor(ra * Math.sin(theta) + XO + 0.5),
    ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5),
  }
}

/**
 * Keeps exact 2026.07+ official 16-Sido structure (including 12 전남광주통합특별시)
 * while dissolving non-autonomous city districts (e.g. 용인시처인구 -> 41460 용인시).
 */
function normalizeBasicMunicipality(props) {
  const sidoCode = String(props.sido)
  const sidoName = String(props.sidonm)
  const rawSgg = String(props.sgg)
  const rawName = String(props.sggnm)

  const airKoreaName =
    sidoCode === '12'
      ? GWANGJU_SGG_CODES.has(rawSgg)
        ? '광주'
        : '전남'
      : SIDO_SHORT_AND_AIRKOREA[sidoCode]?.airKoreaName || sidoName.slice(0, 2)

  // Non-autonomous district pattern: "<cityName>시<guName>구"
  const match = rawName.match(/^(.+시)(.+구)$/)
  if (match) {
    const parentCityName = match[1]
    const parentCode = `${rawSgg.slice(0, 4)}0`
    return {
      sidoCode,
      sidoName,
      muniCode: parentCode,
      muniName: parentCityName,
      fullName: `${sidoName} ${parentCityName}`,
      subGuCode: rawSgg,
      subGuName: match[2],
      airKoreaName,
    }
  }

  if (sidoCode === '36') {
    return {
      sidoCode,
      sidoName,
      muniCode: '36110',
      muniName: '세종특별자치시',
      fullName: '세종특별자치시',
      subGuCode: null,
      subGuName: null,
      airKoreaName: '세종',
    }
  }

  return {
    sidoCode,
    sidoName,
    muniCode: rawSgg,
    muniName: rawName,
    fullName: `${sidoName} ${rawName}`,
    subGuCode: null,
    subGuName: null,
    airKoreaName,
  }
}

function computeGeometryCentroid(geometry) {
  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity

  let bestRing = null
  const visitPolygon = (poly) => {
    const ring = poly[0]
    if (!bestRing || ring.length > bestRing.length) bestRing = ring
  }

  if (geometry.type === 'Polygon') {
    visitPolygon(geometry.coordinates)
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) visitPolygon(poly)
  }

  const ring = bestRing || []
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }

  const lat = Number(((minLat + maxLat) / 2).toFixed(5))
  const lng = Number(((minLng + maxLng) / 2).toFixed(5))
  return { lat, lng }
}

async function run() {
  console.log('Reading source GeoJSON:', INPUT_GEOJSON)
  const raw = JSON.parse(fs.readFileSync(INPUT_GEOJSON, 'utf8'))
  const subDistrictMap = new Map()
  const airKoreaByMuni = new Map()

  const enrichedFeatures = raw.features.map((feature) => {
    const muni = normalizeBasicMunicipality(feature.properties)
    airKoreaByMuni.set(muni.muniCode, muni.airKoreaName)

    if (muni.subGuCode && muni.subGuName) {
      if (!subDistrictMap.has(muni.muniCode)) subDistrictMap.set(muni.muniCode, new Map())
      subDistrictMap.get(muni.muniCode).set(muni.subGuCode, muni.subGuName)
    }

    return {
      type: 'Feature',
      properties: {
        sidoCode: muni.sidoCode,
        sidoName: muni.sidoName,
        muniCode: muni.muniCode,
        muniName: muni.muniName,
        fullName: muni.fullName,
      },
      geometry: feature.geometry,
    }
  })

  const enriched = { type: 'FeatureCollection', features: enrichedFeatures }
  fs.mkdirSync(OUT_DIR, { recursive: true })

  // 1. Dissolve & simplify 16 Official Sidos (2026.07+ with 전남광주통합특별시)
  const sidoOut = await mapshaper.applyCommands(
    '-i input.geojson -dissolve sidoCode copy-fields=sidoName -simplify 2.5% keep-shapes -filter-islands min-area=4km2 -o format=geojson precision=0.0001 sido.geojson',
    { 'input.geojson': enriched },
  )
  const sidoGeo = JSON.parse(sidoOut['sido.geojson'].toString('utf8'))
  sidoGeo.features = sidoGeo.features.map((f) => ({
    ...f,
    properties: {
      ...f.properties,
      name: f.properties.sidoName,
      code: f.properties.sidoCode,
    },
  }))

  // 2. Dissolve & simplify 230 Sigungus (227 basic municipalities + Sejong + Jeju/Seogwipo)
  const sggOut = await mapshaper.applyCommands(
    '-i input.geojson -dissolve muniCode copy-fields=muniName,fullName,sidoCode,sidoName -simplify 3.5% keep-shapes -filter-islands min-area=2km2 -o format=geojson precision=0.0001 sigungu.geojson',
    { 'input.geojson': enriched },
  )
  const sggGeo = JSON.parse(sggOut['sigungu.geojson'].toString('utf8'))
  sggGeo.features = sggGeo.features.map((f) => ({
    ...f,
    properties: {
      ...f.properties,
      name: f.properties.fullName,
      code: f.properties.muniCode,
    },
  }))

  // 3. Build regions-meta.json with centroids, AirKorea sido compatibility & KMA nx/ny
  const sidos = sidoGeo.features
    .map((f) => {
      const code = f.properties.sidoCode
      const meta = SIDO_SHORT_AND_AIRKOREA[code] || {
        shortName: f.properties.sidoName.slice(0, 2),
        airKoreaName: f.properties.sidoName.slice(0, 2),
      }
      const { lat, lng } = computeGeometryCentroid(f.geometry)
      const { nx, ny } = latLngToKmaGrid(lat, lng)
      return {
        code,
        name: f.properties.sidoName,
        shortName: meta.shortName,
        airKoreaName: meta.airKoreaName,
        lat,
        lng,
        nx,
        ny,
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code))

  const sigungus = sggGeo.features
    .map((f) => {
      const code = f.properties.muniCode
      const { lat, lng } = computeGeometryCentroid(f.geometry)
      const { nx, ny } = latLngToKmaGrid(lat, lng)
      const subs = subDistrictMap.has(code)
        ? [...subDistrictMap.get(code).entries()]
            .map(([subCode, subName]) => ({ code: subCode, name: subName }))
            .sort((a, b) => a.code.localeCompare(b.code))
        : []
      return {
        code,
        sidoCode: f.properties.sidoCode,
        sidoName: f.properties.sidoName,
        name: f.properties.muniName,
        fullName: f.properties.fullName,
        airKoreaName: airKoreaByMuni.get(code) || '전남',
        subDistricts: subs,
        lat,
        lng,
        nx,
        ny,
      }
    })
    .sort((a, b) => a.code.localeCompare(b.code))

  const regionsMeta = {
    source: 'vuski/admdongkor (ver20261001 · 2026.07 행정체제 개편 반영)',
    generatedAt: new Date().toISOString(),
    sidoCount: sidos.length,
    sigunguCount: sigungus.length,
    sidos,
    sigungus,
  }

  fs.writeFileSync(path.join(OUT_DIR, 'korea-sido.geojson'), JSON.stringify(sidoGeo))
  fs.writeFileSync(path.join(OUT_DIR, 'korea-sigungu.geojson'), JSON.stringify(sggGeo))
  fs.writeFileSync(path.join(OUT_DIR, 'regions-meta.json'), JSON.stringify(regionsMeta, null, 2))

  const sidoKb = (fs.statSync(path.join(OUT_DIR, 'korea-sido.geojson')).size / 1024).toFixed(1)
  const sggKb = (fs.statSync(path.join(OUT_DIR, 'korea-sigungu.geojson')).size / 1024).toFixed(1)
  console.log(`Built korea-sido.geojson (${sidos.length} features, ${sidoKb} KB)`)
  console.log(`Built korea-sigungu.geojson (${sigungus.length} features, ${sggKb} KB)`)
  console.log(`Built regions-meta.json (${sidos.length} sidos, ${sigungus.length} sigungus)`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
