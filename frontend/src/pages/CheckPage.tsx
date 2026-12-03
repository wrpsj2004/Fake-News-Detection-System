import {
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
} from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { SimilarFactChecks } from '../components/SimilarFactChecks'
import { VerdictCard } from '../components/VerdictCard'
import { WordHighlights } from '../components/WordHighlights'
import { ErrorAlert, PageHeading, Sheet } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { EMPTY_CHECK, type CheckState } from '../lib/checkState'
import type { ModelInfo, PredictResult } from '../lib/types'
import { getVerdict } from '../lib/verdict'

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
  const verdict = state.result ? getVerdict(state.result, info?.strong_similarity ?? 0.5) : null

  async function analyze(event?: FormEvent) {
    event?.preventDefault()
    if (loading) return
    if (!title) {
      setError('วางหรือพิมพ์หัวข้อข่าวก่อน แล้วกดตรวจ')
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
        title="ได้ข่าวนี้มา จริงหรือเปล่า?"
        subtitle="วางหัวข้อข่าวที่ได้รับต่อกันมา แล้วกดตรวจ ระบบจะบอกว่ามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม"
      />

      <form onSubmit={analyze}>
        <Sheet>
          <div className="flex items-baseline justify-between px-5 pt-4 sm:px-6">
            <label htmlFor="news-title" className="font-semibold">
              หัวข้อข่าวที่ได้รับมา
            </label>
            {state.input.length >= MAX_INPUT_CHARS - 50 && (
              <span
                className={`text-sm tabular-nums ${state.input.length >= MAX_INPUT_CHARS ? 'text-fake' : 'text-ink-soft'}`}
              >
                เหลืออีก {MAX_INPUT_CHARS - state.input.length} ตัวอักษร
              </span>
            )}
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
            aria-describedby={error ? 'input-error' : undefined}
            className="block w-full resize-y bg-transparent px-5 pt-1 pb-4 text-[1.2rem] leading-relaxed placeholder:text-ink-soft/60 focus:outline-none sm:px-6"
          />

          <div className="perforation" />

          <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 sm:px-6">
            <button type="submit" disabled={loading} className="btn-ink">
              {loading ? (
                <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
              ) : (
                <Search className="size-5" aria-hidden />
              )}
              {loading ? 'กำลังตรวจ...' : 'ตรวจข่าวนี้'}
            </button>
            <button
              type="button"
              onClick={() => {
                setInput('', true)
                textareaRef.current?.focus()
              }}
              disabled={loading || (!state.input && !state.result)}
              className="btn-line"
            >
              <X className="size-4" aria-hidden />
              ล้าง
            </button>
          </div>
        </Sheet>

        {error && (
          <div id="input-error" className="mt-3">
            <ErrorAlert message={error} />
          </div>
        )}
      </form>

      {!state.result && (
        <section aria-labelledby="examples-heading" className="mt-8">
          <h2 id="examples-heading" className="font-sans text-[0.95rem] font-semibold text-ink-soft">
            ลองกับข่าวที่ส่งต่อกันบ่อย
          </h2>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {EXAMPLE_HEADLINES.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  onClick={() => {
                    setInput(example, true)
                    textareaRef.current?.focus()
                  }}
                  className="w-full border-b border-dashed border-rule py-2.5 text-left transition-colors hover:border-ink"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.result && verdict && (
        <Sheet className="mt-10">
          <VerdictCard result={state.result} verdict={verdict} />
          <div className="perforation" />
          <SimilarFactChecks matches={state.result.similar} strong={!!verdict.factCheck} />
          {!verdict.factCheck && (
            <>
              <div className="perforation" />
              <WordHighlights
                words={state.explanation}
                loading={!state.explanation && !state.explainError}
                error={state.explainError}
                result={state.result.result}
              />
            </>
          )}
        </Sheet>
      )}

      <p className="mt-8 text-[0.95rem] text-ink-soft">
        ระบบนี้ช่วยประเมินเบื้องต้นเท่านั้น ข่าวที่เกี่ยวกับเงิน สุขภาพ หรือข้อมูลส่วนตัว
        ควรตรวจกับหน่วยงานที่เกี่ยวข้องก่อนเชื่อหรือแชร์
      </p>
    </>
  )
}
