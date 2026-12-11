import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'
import { formatPeriodLabel, formatStatValue } from '@/lib/indicators'
import type { ThemeMode } from '@/lib/types'

export interface TrendSeriesItem {
  name: string
  points: Array<{ period: string; value: number }>
  color?: string
}

interface TrendChartProps {
  series: TrendSeriesItem[]
  unit: string
  decimals?: number
  theme: ThemeMode
  height?: number
}

const PALETTE = ['#0284c7', '#2563eb', '#0d9488', '#d97706', '#7c3aed']

export function TrendChart({
  series,
  unit,
  decimals = 1,
  theme,
  height = 220,
}: TrendChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el)
    chartRef.current = chart
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart || series.length === 0) return

    const isDark = theme === 'dark'
    const periods = [...new Set(series.flatMap((s) => s.points.map((p) => p.period)))].sort()

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      grid: { top: 28, right: 16, bottom: 28, left: 52 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? 'rgba(15,23,42,0.95)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#cbd5e1',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
        valueFormatter: (val) => formatStatValue(Number(val), unit, decimals),
      },
      legend:
        series.length > 1
          ? {
              top: 0,
              textStyle: { color: isDark ? '#cbd5e1' : '#334155', fontSize: 11 },
            }
          : undefined,
      xAxis: {
        type: 'category',
        data: periods.map((p) => formatPeriodLabel(p)),
        axisLine: { lineStyle: { color: isDark ? '#334155' : '#cbd5e1' } },
        axisLabel: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: isDark ? '#1e293b' : '#e2e8f0', type: 'dashed' } },
        axisLabel: {
          color: isDark ? '#94a3b8' : '#64748b',
          fontSize: 11,
          formatter: (v: number) =>
            Math.abs(v) >= 10000
              ? `${(v / 10000).toFixed(1).replace(/\.0$/, '')}만`
              : v.toLocaleString('ko-KR'),
        },
      },
      series: series.map((s, idx) => {
        const byPeriod = new Map(s.points.map((p) => [p.period, p.value]))
        const color = s.color || PALETTE[idx % PALETTE.length]
        return {
          name: s.name,
          type: 'line',
          smooth: 0.25,
          symbolSize: 6,
          data: periods.map((p) => byPeriod.get(p) ?? null),
          lineStyle: { width: 2.5, color },
          itemStyle: { color },
          areaStyle:
            series.length === 1
              ? {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: `${color}40` },
                    { offset: 1, color: `${color}04` },
                  ]),
                }
              : undefined,
        }
      }),
    }

    chart.setOption(option, true)
  }, [series, unit, decimals, theme])

  return <div ref={ref} style={{ height }} className="w-full" />
}
