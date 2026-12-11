import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'
import type { AgePyramidBand, ThemeMode } from '@/lib/types'

interface AgePyramidChartProps {
  bands: AgePyramidBand[]
  theme: ThemeMode
}

function parseAgeStart(ageGroup: string): number {
  const m = ageGroup.match(/(\d+)/)
  return m ? Number(m[1]) : 999
}

export function AgePyramidChart({ bands, theme }: AgePyramidChartProps) {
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
    if (!chart || bands.length === 0) return

    // Always sort youngest (0-4세) at bottom → oldest (100+) at top
    const sortedBands = [...bands].sort(
      (a, b) => parseAgeStart(a.ageGroup) - parseAgeStart(b.ageGroup),
    )

    const isDark = theme === 'dark'
    const maxVal = Math.max(...sortedBands.flatMap((b) => [b.male, b.female]), 1)

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? 'rgba(15,23,42,0.95)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#cbd5e1',
        textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          if (list.length === 0) return ''
          const age = (list[0] as { name?: string }).name ?? ''
          let total = 0
          const rows = list
            .map((p) => {
              const item = p as { seriesName?: string; value?: number; color?: string }
              const abs = Math.abs(Number(item.value ?? 0))
              total += abs
              return `<div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${item.color};margin-right:6px"></span>${item.seriesName}: <b>${abs.toLocaleString('ko-KR')}명</b></div>`
            })
            .join('')
          return `<div style="font-weight:700;margin-bottom:3px">${age}</div>${rows}<div style="margin-top:3px;padding-top:3px;border-top:1px solid ${isDark ? '#334155' : '#e2e8f0'};font-weight:700">합계: ${total.toLocaleString('ko-KR')}명</div>`
        },
      },
      legend: {
        top: 0,
        textStyle: { color: isDark ? '#cbd5e1' : '#334155', fontSize: 11 },
      },
      grid: { top: 28, left: 64, right: 20, bottom: 28 },
      xAxis: {
        type: 'value',
        min: -maxVal,
        max: maxVal,
        splitLine: { lineStyle: { color: isDark ? '#1e293b' : '#e2e8f0', type: 'dashed' } },
        axisLabel: {
          color: isDark ? '#94a3b8' : '#64748b',
          fontSize: 10,
          formatter: (v: number) => `${Math.abs(v).toLocaleString('ko-KR')}`,
        },
      },
      yAxis: {
        type: 'category',
        data: sortedBands.map((b) => b.ageGroup),
        axisLine: { lineStyle: { color: isDark ? '#334155' : '#cbd5e1' } },
        axisLabel: { color: isDark ? '#cbd5e1' : '#334155', fontSize: 10 },
      },
      series: [
        {
          name: '남성',
          type: 'bar',
          stack: 'total',
          data: sortedBands.map((b) => -b.male),
          itemStyle: { color: '#0284c7', borderRadius: [4, 0, 0, 4] },
        },
        {
          name: '여성',
          type: 'bar',
          stack: 'total',
          data: sortedBands.map((b) => b.female),
          itemStyle: { color: '#ec4899', borderRadius: [0, 4, 4, 0] },
        },
      ],
    }

    chart.setOption(option, true)
  }, [bands, theme])

  return <div ref={ref} className="h-[310px] w-full" />
}
