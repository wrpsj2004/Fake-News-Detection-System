import type { CSSProperties } from 'react'
import { LoaderCircle, ScanSearch } from 'lucide-react'
import type { Label, WordWeight } from '../lib/types'
import { Card, ErrorAlert } from './ui'

// คำที่มีผลน้อยกว่านี้ (เทียบกับคำที่มีผลมากที่สุด) ไม่ไฮไลต์
const MIN_WEIGHT = 0.15

function highlight(weight: number | null): CSSProperties | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  const alpha = 0.15 + 0.5 * Math.abs(weight)
  return {
    backgroundColor:
      weight > 0 ? `rgba(239, 68, 68, ${alpha})` : `rgba(34, 197, 94, ${alpha})`,
  }
}

function describe(weight: number | null): string | undefined {
  if (weight === null || Math.abs(weight) < MIN_WEIGHT) return undefined
  const strength = Math.abs(weight) >= 0.6 ? 'มาก' : 'บ้าง'
  return `ทำให้ดูเป็น${weight > 0 ? 'ข่าวปลอม' : 'ข่าวจริง'}${strength}`
}

interface Props {
  words: WordWeight[] | null
  loading: boolean
  error: string | null
  result: Label
}

export function WordHighlights({ words, loading, error, result }: Props) {
  // คำที่ทำให้โน้มไปทางผลที่โมเดลเลือกมากที่สุด
  const sign = result === 'ข่าวปลอม' ? 1 : -1
  const top = (words ?? [])
    .filter((w) => w.weight !== null && w.weight * sign >= MIN_WEIGHT)
    .sort((a, b) => (b.weight ?? 0) * sign - (a.weight ?? 0) * sign)
    .slice(0, 3)

  return (
    <Card>
      <div className="flex items-start gap-3">
        <ScanSearch className="mt-0.5 size-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
        <div>
          <h2 className="font-semibold">คำไหนมีผลต่อการตัดสิน</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            สีเข้มคือคำที่โมเดลให้น้ำหนักมาก
          </p>
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorAlert message={error} />
        </div>
      ) : loading || !words ? (
        <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          กำลังวิเคราะห์ว่าคำไหนมีผล...
        </div>
      ) : (
        <>
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-lg leading-loose break-words dark:bg-slate-950/60">
            {words.map((word, index) => (
              <span
                key={index}
                title={describe(word.weight)}
                style={highlight(word.weight)}
                className="rounded px-px py-0.5"
              >
                {word.text}
              </span>
            ))}
          </p>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-red-500/60" aria-hidden />
              ทำให้ดูเป็นข่าวปลอม
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-green-500/60" aria-hidden />
              ทำให้ดูเป็นข่าวจริง
            </span>
          </div>

          {top.length > 0 && (
            <p className="mt-3 text-sm">
              คำที่ทำให้โมเดลโน้มไปทาง<b>{result}</b>มากที่สุด:{' '}
              {top.map((w) => `“${w.text}”`).join(', ')}
            </p>
          )}
        </>
      )}

      <p className="mt-4 text-xs text-slate-500">
        วิเคราะห์โดยลองตัดคำออกหลายแบบแล้วดูว่าผลของโมเดลเปลี่ยนไปเท่าไร (SHAP)
        บอกได้ว่าโมเดลให้น้ำหนักกับคำไหน ไม่ได้บอกว่าข้อความนั้นจริงหรือเท็จ
      </p>
    </Card>
  )
}
