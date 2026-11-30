import {
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
} from 'react'
import { LoaderCircle, Search, Sparkles, X } from 'lucide-react'
import { SimilarFactChecks } from '../components/SimilarFactChecks'
import { VerdictCard } from '../components/VerdictCard'
import { WordHighlights } from '../components/WordHighlights'
import { Card, ErrorAlert, PageHeading } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { EMPTY_CHECK, type CheckState } from '../lib/checkState'
import type { ModelInfo, PredictResult } from '../lib/types'

const MAX_INPUT_CHARS = 300

const EXAMPLE_HEADLINES = [
  'ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์',
  'รัฐบาลร่วมมือ 17 เอกชน ส่งเสริมการจ้างงานผู้สูงอายุ',
  'ดื่มน้ำมะนาวผสมโซดา ช่วยรักษาโรคมะเร็งได้',
  'ธ.ก.ส. เปิดเพจให้บริการสินเชื่อส่วนบุคคล ไม่ต้องใช้หลักทรัพย์ค้ำประกัน',
]

interface Props {
  state: CheckState
  onChange: Dispatch<SetStateAction<CheckState>>
  info: ModelInfo | null
}

export function CheckPage({ state, onChange, info }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const title = state.input.trim()

  async function analyze(event?: FormEvent) {
    event?.preventDefault()
    if (loading) return
    if (!title) {
      setError('กรุณากรอกหัวข้อข่าวก่อนวิเคราะห์')
      textareaRef.current?.focus()
      return
    }

    setLoading(true)
    setError(null)
    let result: PredictResult
    try {
      result = await api.predict(title)
    } catch (err) {
      setError(errorMessage(err))
      return
    } finally {
      setLoading(false)
    }

    // แสดงผลตัดสินทันที แล้วค่อยโหลดคำอธิบายซึ่งใช้เวลานานกว่า
    onChange((s) => ({ ...s, result, explanation: null, explainError: null }))

    // ถ้าผู้ใช้วิเคราะห์หัวข้ออื่นไปแล้ว ไม่ต้องเอาคำอธิบายเก่ามาแสดง
    const stillCurrent = (s: CheckState) => s.result === result
    try {
      const explanation = await api.explain(title)
      onChange((s) => (stillCurrent(s) ? { ...s, explanation } : s))
    } catch (err) {
      const explainError = errorMessage(err)
      onChange((s) => (stillCurrent(s) ? { ...s, explainError } : s))
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void analyze()
  }

  // ผลเดิมยังแสดงอยู่ระหว่างแก้ข้อความ (การ์ดแสดงหัวข้อที่วิเคราะห์ไว้)
  // แต่ล้างออกเมื่อเลือกตัวอย่างใหม่หรือกดล้าง
  function setInput(input: string, clearResult = false) {
    setError(null)
    onChange((s) => (clearResult ? { ...EMPTY_CHECK, input } : { ...s, input }))
  }

  return (
    <>
      <PageHeading
        title="ตรวจข่าวปลอม"
        subtitle="วางหัวข้อข่าวภาษาไทย แล้วให้ AI ช่วยประเมินว่ามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม"
      />

      <Card>
        <form onSubmit={analyze} className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label htmlFor="news-title" className="font-medium">
                หัวข้อข่าว
              </label>
              <span className="text-xs tabular-nums text-slate-500" aria-live="polite">
                {state.input.length}/{MAX_INPUT_CHARS}
              </span>
            </div>
            <textarea
              id="news-title"
              ref={textareaRef}
              value={state.input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              maxLength={MAX_INPUT_CHARS}
              rows={3}
              placeholder="เช่น ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์"
              className="w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-base placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
              <Sparkles className="size-4" aria-hidden />
              หรือลองตัวอย่าง
            </p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_HEADLINES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setInput(example, true)}
                  className="rounded-full border border-slate-300 px-3 py-1.5 text-left text-sm transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? (
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
              ) : (
                <Search className="size-5" aria-hidden />
              )}
              {loading ? 'กำลังวิเคราะห์...' : 'วิเคราะห์ข่าว'}
            </button>
            <button
              type="button"
              onClick={() => {
                setInput('', true)
                textareaRef.current?.focus()
              }}
              disabled={loading || (!state.input && !state.result)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-3 font-medium transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <X className="size-5" aria-hidden />
              ล้าง
            </button>
          </div>
          <p className="hidden text-xs text-slate-500 sm:block">กด Ctrl + Enter เพื่อวิเคราะห์</p>
        </form>
      </Card>

      {state.result && (
        <div className="mt-6 space-y-6">
          <VerdictCard result={state.result} />
          <SimilarFactChecks
            matches={state.result.similar}
            total={info?.fact_checks ?? null}
            verySimilar={info?.very_similar ?? 0.6}
          />
          <WordHighlights
            words={state.explanation}
            loading={!state.explanation && !state.explainError}
            error={state.explainError}
            result={state.result.result}
          />
        </div>
      )}

      <p className="mt-6 text-center text-sm text-slate-500">
        ผลลัพธ์เป็นการประเมินจากรูปแบบของหัวข้อข่าว ไม่ใช่การยืนยันข้อเท็จจริง
      </p>
    </>
  )
}
