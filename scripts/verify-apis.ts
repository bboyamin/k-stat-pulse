import { fetchAirQuality, fetchKmaLiveWeather, fetchKmaWarnings } from '../server/lib/datagokr.ts'
import { getAllApiKeyStatuses } from '../server/lib/env.ts'
import { fetchKosisAgePyramid, fetchKosisIndicator } from '../server/lib/kosis.ts'
import { KOSIS_INDICATORS } from '../server/lib/kosis-catalog.ts'
import { fetchLofinFiscalBundle } from '../server/lib/lofin365.ts'
import { fetchDisasterMessages } from '../server/lib/safetydata.ts'

async function main() {
  console.log('\n=== 전국통계 펄스 · 공식 Open API 실연동 전체 검증 ===\n')

  const statuses = getAllApiKeyStatuses()
  for (const s of statuses) {
    console.log(
      `[${s.configured ? '설정됨' : '미설정'}] ${s.key} (${s.label})${s.maskedPreview ? ` -> ${s.maskedPreview}` : ''}`,
    )
  }

  console.log('\n--- 1. KOSIS 7대 핵심 지표 (시도·시군구) ---')
  for (const spec of KOSIS_INDICATORS) {
    const res = await fetchKosisIndicator(spec.id, true)
    if (res.status === 'live' && res.data) {
      const yongin = res.data.sigungus.find((r) => r.regionCode === '41460')
      const suwon = res.data.sigungus.find((r) => r.regionCode === '41110')
      console.log(
        `✅ ${spec.id} (${spec.tblId}) | 기준: ${res.data.latestPeriod} | 시도 ${res.data.sidos.length}건, 시군구 ${res.data.sigungus.length}건 | 용인시: ${yongin?.value ?? '미매칭'}${spec.unit} | 수원시: ${suwon?.value ?? '미매칭'}${spec.unit}`,
      )
    } else {
      console.log(`⚠️ ${spec.id} (${spec.tblId}) ${res.status.toUpperCase()} | ${res.message ?? ''} ${res.errorDetail ?? ''}`)
    }
  }

  console.log('\n--- 2. KOSIS 5세별 인구피라미드 & 소멸위험지수 (용인시 41460) ---')
  const pyr = await fetchKosisAgePyramid('41460', true)
  if (pyr.status === 'live' && pyr.data) {
    console.log(
      `✅ LIVE | 기준시점: ${pyr.data.period} | 연령구간 ${pyr.data.bands.length}개 | 총인구: ${pyr.data.totalPopulation.toLocaleString()}명 | 소멸위험지수: ${pyr.data.extinctionRiskIndex} (${pyr.data.extinctionStage})`,
    )
  } else {
    console.log(`⚠️ ${pyr.status.toUpperCase()} | ${pyr.message ?? ''} ${pyr.errorDetail ?? ''}`)
  }

  console.log('\n--- 3. 공공데이터포털 에어코리아 (경기 · 용인) + 기상청 초단기실황 (64, 119) + 특보 ---')
  const [air, weather, warnings] = await Promise.all([
    fetchAirQuality('경기', '용인', true),
    fetchKmaLiveWeather(64, 119, true),
    fetchKmaWarnings(true),
  ])
  if (air.status === 'live' && air.data) {
    console.log(
      `✅ 에어코리아 LIVE | ${air.data.stationName} (${air.data.dataTime}) | PM10: ${air.data.pm10} / PM2.5: ${air.data.pm25} (${air.data.khaiGrade})`,
    )
  } else {
    console.log(`⚠️ 에어코리아 ${air.status.toUpperCase()} | ${air.message ?? ''} ${air.errorDetail ?? ''}`)
  }
  if (weather.status === 'live' && weather.data) {
    console.log(
      `✅ 기상청 LIVE | (${weather.data.baseDate} ${weather.data.baseTime}) | 기온: ${weather.data.temperatureC}°C, 습도: ${weather.data.humidityPct}%, 풍속: ${weather.data.windSpeedMs}m/s`,
    )
  } else {
    console.log(`⚠️ 기상청 ${weather.status.toUpperCase()} | ${weather.message ?? ''} ${weather.errorDetail ?? ''}`)
  }
  if (warnings.status === 'live' && warnings.data) {
    console.log(`✅ 기상특보 LIVE | 금일 특보 ${warnings.data.length}건`)
  } else {
    console.log(`⚠️ 기상특보 ${warnings.status.toUpperCase()} | ${warnings.message ?? ''} ${warnings.errorDetail ?? ''}`)
  }

  console.log('\n--- 4. 재난안전데이터공유플랫폼 긴급재난문자 (DSSP-IF-00247) ---')
  const disaster = await fetchDisasterMessages('용인', true)
  if (disaster.status === 'live' && disaster.data) {
    console.log(`✅ 재난문자 LIVE | 조회 ${disaster.data.length}건`)
  } else {
    console.log(`⚠️ 재난문자 ${disaster.status.toUpperCase()} | ${disaster.message ?? ''} ${disaster.errorDetail ?? ''}`)
  }

  console.log('\n--- 5. 지방재정365 Open API (ACEXBG · HCDIB · EEHIA · HEDFC · HCFDA) ---')
  const lofin = await fetchLofinFiscalBundle('경기도 용인시', undefined, true)
  if (lofin.status === 'live' && lofin.data) {
    const m = lofin.data.matchedRegion
    console.log(
      `✅ 지방재정365 LIVE | 회계연도 ${lofin.data.fiscalYear} | 전체 ${lofin.data.allBudgets.length}개 단체 | ${m?.lafName ?? '미매칭'}: 세출총계 ${m?.totalBudgetMillion ? `${(m.totalBudgetMillion / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억` : '—'}, 1인당 ${m?.perCapitaBudgetThousand ?? '—'}천원, 통합재정수지 ${m?.fiscalBalanceRate ?? '—'}%, 채무비율 ${m?.debtRatio ?? '—'}% | 일일 분야별집행(${lofin.data.dailyExecDate ?? '없음'}) ${lofin.data.dailySectorExecutions.length}개 분야`,
    )
  } else {
    console.log(`⚠️ 지방재정365 ${lofin.status.toUpperCase()} | ${lofin.message ?? ''} ${lofin.errorDetail ?? ''}`)
  }

  console.log('\n검증 완료.\n')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
