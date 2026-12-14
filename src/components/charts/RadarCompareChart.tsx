import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as echarts from 'echarts'
import type { ThemeMode } from '@/lib/types'

export interface RadarAxisSpec {
  key: string
  label: string
  max: number
}

export interface RadarSeriesEntry {
  name: string
  values: number[]
}

export interface ChartExportHandle {
  exportPng: () => string | null
}

interface RadarCompareChartProps {
  axes: RadarAxisSpec[]
  entries: RadarSeriesEntry[]
  theme: ThemeMode
}

const COLORS = ['#0284c7', '#7c3aed', '#0d9488', '#ea580c', '#e11d48']

export const RadarCompareChart = forwardRef<ChartExportHandle, RadarCompareChartProps>(
  function RadarCompareChart({ axes, entries, theme }, ref) {
    const containerRef = useRef<HTMLDivElement>(null)
    const chartRef = useRef<echarts.ECharts | null>(null)

    useImperativeHandle(ref, () => ({
      exportPng: () => {
        if (!chartRef.current) return null
        return chartRef.current.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
        })
      },
    }))

    useEffect(() => {
      const el = containerRef.current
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
      if (!chart || axes.length === 0 || entries.length === 0) return

      const isDark = theme === 'dark'
      const option: echarts.EChartsOption = {
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'item',
          backgroundColor: isDark ? 'rgba(15,23,42,0.95)' : 'rgba(255,255,255,0.96)',
          borderColor: isDark ? '#334155' : '#cbd5e1',
          textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
        },
        legend: {
          bottom: 2,
          left: 'center',
          width: '94%',
          icon: 'circle',
          itemWidth: 9,
          itemHeight: 9,
          itemGap: 10,
          textStyle: { color: isDark ? '#cbd5e1' : '#334155', fontSize: 11 },
        },
        radar: {
          radius: '52%',
          center: ['50%', '41%'],
          axisNameGap: 8,
          indicator: axes.map((a) => ({ name: a.label, max: a.max || 100 })),
          axisName: {
            color: isDark ? '#cbd5e1' : '#334155',
            fontSize: 10.5,
            fontWeight: 600,
          },
          splitLine: { lineStyle: { color: isDark ? '#334155' : '#cbd5e1' } },
          splitArea: {
            areaStyle: {
              color: isDark
                ? ['rgba(30,41,59,0.45)', 'rgba(15,23,42,0.2)']
                : ['rgba(241,245,249,0.8)', 'rgba(255,255,255,0.6)'],
            },
          },
        },
        series: [
          {
            type: 'radar',
            data: entries.map((e, idx) => {
              const color = COLORS[idx % COLORS.length]
              return {
                name: e.name,
                value: e.values,
                lineStyle: { width: 2.2, color },
                itemStyle: { color },
                areaStyle: { color, opacity: 0.12 },
              }
            }),
          },
        ],
      }

      chart.setOption(option, true)
    }, [axes, entries, theme])

    return <div ref={containerRef} className="h-[325px] w-full" />
  },
)
