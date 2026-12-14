import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react'
import * as echarts from 'echarts'
import { fetchGeoJson } from '@/lib/api-client'
import { formatStatValue } from '@/lib/indicators'
import type { RegionStatRow, ThemeMode } from '@/lib/types'

export interface KoreaMapHandle {
  exportPng: () => string | null
  resetView: () => void
  zoomIn: () => void
  zoomOut: () => void
}

interface KoreaChoroplethMapProps {
  level: 'sido' | 'sigungu'
  rows: RegionStatRow[]
  indicatorLabel: string
  unit: string
  decimals: number
  theme: ThemeMode
  selectedRegionName?: string | null
  pinnedRegionName?: string | null
  onSelectRegion: (name: string) => void
}

const registeredMaps = new Set<string>()

export const KoreaChoroplethMap = forwardRef<KoreaMapHandle, KoreaChoroplethMapProps>(
  function KoreaChoroplethMap(
    {
      level,
      rows,
      indicatorLabel,
      unit,
      decimals,
      theme,
      selectedRegionName,
      pinnedRegionName,
      onSelectRegion,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null)
    const chartRef = useRef<echarts.ECharts | null>(null)
    const [loadedMapKey, setLoadedMapKey] = useState<string | null>(null)
    const [mapError, setMapError] = useState<string | null>(null)
    const [zoomLevel, setZoomLevel] = useState(1)
    const [resetNonce, setResetNonce] = useState(0)
    const onSelectRef = useRef(onSelectRegion)
    onSelectRef.current = onSelectRegion

    const mapKey = level === 'sido' ? 'korea-sido-2026' : 'korea-sigungu-2026'
    const isCurrentMapReady = loadedMapKey === mapKey && registeredMaps.has(mapKey)

    useImperativeHandle(ref, () => ({
      exportPng: () => {
        if (!chartRef.current) return null
        return chartRef.current.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
        })
      },
      resetView: () => {
        setZoomLevel(1)
        setResetNonce((n) => n + 1)
      },
      zoomIn: () => {
        setZoomLevel((z) => Math.min(8, Number((z * 1.45).toFixed(2))))
      },
      zoomOut: () => {
        setZoomLevel((z) => Math.max(0.9, Number((z / 1.45).toFixed(2))))
      },
    }))

    // Register official GeoJSON once per level (keyed strictly by mapKey to avoid race crashes)
    useEffect(() => {
      let cancelled = false
      setMapError(null)
      setZoomLevel(1)

      if (registeredMaps.has(mapKey)) {
        setLoadedMapKey(mapKey)
        return
      }

      void fetchGeoJson(level)
        .then((geo) => {
          if (cancelled) return
          if (!registeredMaps.has(mapKey)) {
            echarts.registerMap(mapKey, geo as Parameters<typeof echarts.registerMap>[1])
            registeredMaps.add(mapKey)
          }
          setLoadedMapKey(mapKey)
        })
        .catch((err) => {
          if (!cancelled) {
            setMapError(err instanceof Error ? err.message : '지도 경계 로드 실패')
          }
        })

      return () => {
        cancelled = true
      }
    }, [level, mapKey])

    // Init & resize ECharts instance
    useEffect(() => {
      const el = containerRef.current
      if (!el) return

      const chart = echarts.init(el, undefined, { renderer: 'canvas' })
      chartRef.current = chart

      chart.on('click', (params) => {
        if (typeof params.name === 'string' && params.name) {
          onSelectRef.current(params.name)
        }
      })

      const ro = new ResizeObserver(() => {
        chart.resize()
      })
      ro.observe(el)

      return () => {
        ro.disconnect()
        chart.dispose()
        chartRef.current = null
      }
    }, [])

    // Update map option strictly after the exact target mapKey is registered
    useEffect(() => {
      const chart = chartRef.current
      if (!chart || !isCurrentMapReady) return

      const isDark = theme === 'dark'
      const hasData = rows.length > 0
      const values = rows.map((r) => r.value)
      const minVal = hasData ? Math.min(...values) : 0
      const maxVal = hasData ? Math.max(...values) : 100

      const targetHighlight = selectedRegionName || pinnedRegionName
      const seriesData = rows.map((r) => ({
        name: r.regionName,
        value: r.value,
        selected: r.regionName === targetHighlight,
      }))

      // Even before API keys are connected, highlight selected/pinned boundary on the real map
      if (!hasData && (selectedRegionName || pinnedRegionName)) {
        const highlightName = selectedRegionName || pinnedRegionName
        if (highlightName) {
          seriesData.push({ name: highlightName, value: Number.NaN, selected: true })
        }
      }

      const option: echarts.EChartsOption = {
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'item',
          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: isDark ? '#334155' : '#cbd5e1',
          borderWidth: 1,
          textStyle: {
            color: isDark ? '#f8fafc' : '#0f172a',
            fontSize: 12,
          },
          formatter: (params: unknown) => {
            const p = params as { name?: string; value?: number }
            const name = p.name || ''
            if (typeof p.value === 'number' && Number.isFinite(p.value)) {
              return `<div style="font-weight:700;margin-bottom:2px">${name}</div><div>${indicatorLabel}: <b>${formatStatValue(p.value, unit, decimals)}</b></div>`
            }
            return `<div style="font-weight:700;margin-bottom:2px">${name}</div><div style="opacity:0.75">${hasData ? '해당 지자체 미공표(통계 없음)' : '공식 API 연동 후 수치가 표시됩니다'}</div>`
          },
        },
        visualMap: hasData
          ? {
              min: minVal,
              max: maxVal === minVal ? minVal + 1 : maxVal,
              right: 10,
              top: 10,
              orient: 'horizontal',
              itemWidth: 8,
              itemHeight: 68,
              textGap: 6,
              padding: [5, 10],
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.88)',
              borderColor: isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.08)',
              borderWidth: 1,
              calculable: false,
              text: ['높음', '낮음'],
              textStyle: {
                color: isDark ? '#cbd5e1' : '#475569',
                fontSize: 10.5,
                fontWeight: 600,
              },
              inRange: {
                color: isDark
                  ? ['#1e293b', '#0369a1', '#0ea5e9', '#38bdf8', '#bae6fd']
                  : ['#e0f2fe', '#7dd3fc', '#38bdf8', '#0284c7', '#1e3a8a'],
              },
            }
          : undefined,
        series: [
          {
            name: indicatorLabel,
            type: 'map',
            map: mapKey,
            roam: true,
            zoom: zoomLevel,
            center: resetNonce >= 0 ? undefined : undefined,
            scaleLimit: { min: 0.9, max: 10 },
            selectedMode: 'single',
            layoutCenter: ['46%', '53%'],
            layoutSize: '90%',
            label: {
              show: level === 'sido',
              fontSize: 10,
              color: isDark ? '#e2e8f0' : '#0f172a',
              formatter: (p) => {
                const n = String(p.name || '')
                if (n.includes('전남광주')) return '전남광주'
                return n
                  .replace('특별자치시', '')
                  .replace('특별자치도', '')
                  .replace('특별시', '')
                  .replace('광역시', '')
                  .replace('충청북도', '충북')
                  .replace('충청남도', '충남')
                  .replace('경상북도', '경북')
                  .replace('경상남도', '경남')
                  .replace('전라남도', '전남')
                  .replace('경기도', '경기')
              },
            },
            itemStyle: {
              areaColor: isDark ? '#1e293b' : '#e2e8f0',
              borderColor: isDark ? '#475569' : '#94a3b8',
              borderWidth: level === 'sido' ? 1 : 0.65,
            },
            emphasis: {
              label: {
                show: true,
                color: isDark ? '#ffffff' : '#0f172a',
                fontWeight: 'bold',
              },
              itemStyle: {
                areaColor: isDark ? '#0284c7' : '#38bdf8',
                borderColor: '#0284c7',
                borderWidth: 1.5,
              },
            },
            select: {
              label: {
                show: true,
                color: isDark ? '#ffffff' : '#0c4a6e',
                fontWeight: 'bold',
              },
              itemStyle: {
                areaColor: '#0ea5e9',
                borderColor: isDark ? '#e0f2fe' : '#0369a1',
                borderWidth: 2,
              },
            },
            data: seriesData,
          },
        ],
      }

      try {
        chart.setOption(option, true)
      } catch (err) {
        setMapError(err instanceof Error ? err.message : '지도 렌더링 오류')
      }
    }, [isCurrentMapReady, mapKey, level, rows, indicatorLabel, unit, decimals, theme, selectedRegionName, pinnedRegionName, zoomLevel, resetNonce])

    if (mapError) {
      return (
        <div className="flex h-[350px] items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          {mapError}
        </div>
      )
    }

    return (
      <div className="relative h-[360px] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60">
        {!isCurrentMapReady && (
          <div className="absolute inset-0 z-10 flex items-center justify-center text-xs font-medium text-slate-500">
            행정경계 불러오는 중…
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
    )
  },
)
