import type { CSSProperties } from 'react'
import type { Label, WordWeight } from '../lib/types'
import { ErrorAlert } from './ui'

// คำที่มีผลน้อยกว่านี้ (เทียบกับคำที่มีผลมากที่สุด) ไม่ไฮไลต์
const MIN_WEIGHT = 0.15

function highlight(weight: number | null): CSSProperties | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  const color = weight > 0 ? 'var(--fake)' : 'var(--real)'
  const amount = Math.round(12 + 30 * Math.abs(weight))
  return { backgroundColor: `color-mix(in oklab, ${color} ${amount}%, transparent)` }
}

function describe(weight: number | null): string | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  return weight > 0 ? 'คำที่ส่งผลไปทางข่าวปลอม' : 'คำที่ส่งผลไปทางข่าวจริง'
}

interface Props {
  words: WordWeight[] | null
  loading: boolean
  error: string | null
  result: Label
}

/** คำอธิบายว่าคำไหนทำให้ระบบตัดสินแบบนี้ */
export function WordHighlights({ words, loading, error, result }: Props) {
  const sign = result === 'ข่าวปลอม' ? 1 : -1
  const top = (words ?? [])
    .filter((w) => w.weight !== null && w.weight * sign >= MIN_WEIGHT)
    .sort((a, b) => (b.weight ?? 0) * sign - (a.weight ?? 0) * sign)
    .slice(0, 4)

  return (
    <section aria-labelledby="words-heading">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="words-heading" className="text-[1.0625rem] font-semibold">
          คำที่มีผลต่อการประเมิน
        </h2>
        <span className="text-sm text-muted">Kernel SHAP</span>
      </div>

      {error ? (
        <ErrorAlert message={error} />
      ) : loading || !words ? (
        <div className="border-t border-ink py-5" role="status">
          <div className="h-1 overflow-hidden bg-rule" aria-hidden>
            <div className="animate-indeterminate h-full w-1/3 bg-wine" />
          </div>
          <p className="mt-3 text-[0.9375rem] text-muted">
            กำลังคำนวณน้ำหนักของแต่ละคำ ใช้เวลาสักครู่
          </p>
        </div>
      ) : (
        <div className="border-t border-ink pt-5">
          <p className="text-[1.1875rem] leading-[2.2] break-words">
            {words.map((word, index) => (
              <span
                key={index}
                title={describe(word.weight)}
                style={highlight(word.weight)}
                className="px-0.5 py-0.5 [box-decoration-break:clone]"
              >
                {word.text}
              </span>
            ))}
          </p>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            <span className="inline-flex items-center gap-2">
              <span className="size-2.5 bg-fake/40" aria-hidden />
              คำที่ส่งผลไปทางข่าวปลอม
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-2.5 bg-real/40" aria-hidden />
              คำที่ส่งผลไปทางข่าวจริง
            </span>
          </div>

          {top.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule pt-4 text-[0.9375rem]">
              <span className="text-ink-2">มีน้ำหนักต่อผล “{result}” มากที่สุด:</span>
              {top.map((w, index) => (
                <span
                  key={`${w.text}-${index}`}
                  className={`px-2 py-0.5 font-medium ${
                    result === 'ข่าวปลอม' ? 'bg-fake-tint text-fake' : 'bg-real-tint text-real'
                  }`}
                >
                  {w.text}
                </span>
              ))}
            </div>
          )}

          <p className="mt-4 text-sm leading-[1.7] text-muted">
            การวิเคราะห์นี้บอกว่าโมเดลให้น้ำหนักกับคำใด ไม่ใช่การยืนยันข้อเท็จจริง
            ข่าวจริงที่ใช้สำนวนคล้ายข้อความชวนเชื่อ เช่น ข่าวสินเชื่อหรือโครงการภาครัฐ
            อาจมีคำที่โน้มไปทางข่าวปลอมได้
          </p>
        </div>
      )}
    </section>
  )
}
