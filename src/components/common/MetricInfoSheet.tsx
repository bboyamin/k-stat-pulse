import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info, X } from 'lucide-react'
import type { MetricGuide } from '@/lib/indicator-guides'

interface MetricInfoButtonProps {
  guide: MetricGuide
  ariaLabel?: string
  className?: string
}

/**
 * Whisper-quiet ⓘ trigger button that opens a sleek, non-intrusive mobile explanation sheet.
 * Keeps dashboards uncluttered while giving instant plain-Korean definitions & formulas on tap.
 */
export function MetricInfoButton({ guide, ariaLabel, className = '' }: MetricInfoButtonProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel || `${guide.title} 설명 보기`}
        title={`${guide.title} 설명 보기`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        className={`inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-sky-600 active:scale-90 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-sky-400 ${className}`}
      >
        <Info className="size-3.5" />
      </button>

      {open &&
        createPortal(
          <>
            <div
              role="presentation"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px]"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${guide.title} 설명`}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[80dvh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl border-t border-slate-200/90 bg-white/98 px-5 pt-2.5 pb-7 shadow-2xl dark:border-slate-800 dark:bg-slate-900/98"
            >
              {/* Drag Handle */}
              <div className="mb-3 flex justify-center">
                <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {guide.badge && (
                    <span className="inline-block rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
                      {guide.badge}
                    </span>
                  )}
                  <h3 className="mt-1 text-[16px] font-bold text-slate-900 dark:text-white">
                    {guide.title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="설명 닫기"
                  onClick={() => setOpen(false)}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Body */}
              <div className="mt-3.5 space-y-3 text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                <div>
                  <div className="text-[11px] font-bold text-slate-400">무엇을 뜻하나요?</div>
                  <p className="mt-1">{guide.summary}</p>
                </div>

                {guide.formula && (
                  <div className="rounded-xl border border-sky-200/70 bg-sky-50/75 px-3 py-2 text-[11.5px] font-semibold text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
                    {guide.formula}
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-bold text-slate-400">어떻게 해석하나요?</div>
                  <p className="mt-1 whitespace-pre-line">{guide.interpretation}</p>
                </div>

                {guide.benchmarks && guide.benchmarks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {guide.benchmarks.map((b) => (
                      <span
                        key={b}
                        className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                )}

                {guide.policyTip && (
                  <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[11.5px] text-slate-600 dark:bg-slate-950/70 dark:text-slate-300">
                    <span className="font-bold text-slate-800 dark:text-slate-100">실무 활용 · </span>
                    {guide.policyTip}
                  </div>
                )}

                {guide.source && (
                  <div className="border-t border-slate-100 pt-2 text-[10.5px] text-slate-400 dark:border-slate-800">
                    출처: {guide.source}
                  </div>
                )}
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  )
}
