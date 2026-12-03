import type { CSSProperties } from 'react'
import { ChevronDown, LoaderCircle } from 'lucide-react'
import type { Label, WordWeight } from '../lib/types'
import { ErrorAlert } from './ui'

// คำที่มีผลน้อยกว่านี้ (เทียบกับคำที่มีผลมากที่สุด) ไม่ไฮไลต์
const MIN_WEIGHT = 0.15

function highlight(weight: number | null): CSSProperties | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  const color = weight > 0 ? 'var(--fake)' : 'var(--real)'
  const amount = Math.round(14 + 38 * Math.abs(weight))
  return { backgroundColor: `color-mix(in oklab, ${color} ${amount}%, transparent)` }
}

function describe(weight: number | null): string | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  return weight > 0 ? 'ทำให้ดูเหมือนข่าวปลอม' : 'ทำให้ดูเหมือนข่าวจริง'
}

interface Props {
  words: WordWeight[] | null
  loading: boolean
  error: string | null
  result: Label
}

/** คำอธิบายว่าคำไหนทำให้ระบบตัดสินแบบนี้ ซ่อนไว้จนกว่าผู้ใช้จะเปิดดู */
export function WordHighlights({ words, loading, error, result }: Props) {
  const sign = result === 'ข่าวปลอม' ? 1 : -1
  const top = (words ?? [])
    .filter((w) => w.weight !== null && w.weight * sign >= MIN_WEIGHT)
    .sort((a, b) => (b.weight ?? 0) * sign - (a.weight ?? 0) * sign)
    .slice(0, 3)

  return (
    <details className="group px-5 py-5 sm:px-8">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-display text-lg font-semibold select-none [&::-webkit-details-marker]:hidden">
        ทำไมระบบถึงคิดแบบนี้
        <ChevronDown className="size-5 text-ink-soft transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <div className="mt-3">
        {error ? (
          <ErrorAlert message={error} />
        ) : loading || !words ? (
          <p className="flex items-center gap-2 text-ink-soft" role="status">
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            กำลังดูว่าคำไหนมีผล
          </p>
        ) : (
          <>
            <p>
              คำที่ไฮไลต์<span className="text-fake">สีแดง</span>ทำให้ดูเหมือนข่าวปลอม
              คำที่ไฮไลต์<span className="text-real">สีเขียว</span>ทำให้ดูเหมือนข่าวจริง
            </p>
            <p className="mt-3 text-[1.25rem] leading-[2.3] break-words">
              {words.map((word, index) => (
                <span
                  key={index}
                  title={describe(word.weight)}
                  style={highlight(word.weight)}
                  className="rounded-[3px] px-0.5 py-1 [box-decoration-break:clone]"
                >
                  {word.text}
                </span>
              ))}
            </p>
            {top.length > 0 && (
              <p className="mt-2">
                คำที่ทำให้ดูเหมือน{result}มากที่สุด: {top.map((w) => `“${w.text}”`).join(', ')}
              </p>
            )}
            <p className="mt-3 text-[0.95rem] text-ink-soft">
              ระบบดูจากถ้อยคำเท่านั้น ไม่ได้ตรวจว่าเนื้อหาจริงหรือไม่
              ข่าวจริงที่ใช้ถ้อยคำคล้ายข่าวปลอม เช่น ข่าวสินเชื่อ จึงอาจถูกมองว่าเป็นข่าวปลอมได้
            </p>
          </>
        )}
      </div>
    </details>
  )
}
