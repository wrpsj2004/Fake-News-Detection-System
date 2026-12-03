import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AlertTriangle, ArrowRight, CircleAlert } from 'lucide-react'
import type { HomeNavState } from '../App'
import { AFNC_URL } from '../components/SimilarFactChecks'
import { VerdictCard } from '../components/VerdictCard'
import { ScaleBands, SectionHeading } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { EMPTY_CHECK, type CheckState } from '../lib/checkState'
import { todayLine } from '../lib/format'
import type { HistoryItem, ModelInfo, PredictResult } from '../lib/types'
import { getVerdict, unsureBand } from '../lib/verdict'

const DEFAULT_MAX_INPUT_CHARS = 300

const EXAMPLES = [
  { category: 'การเงิน', title: 'ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์' },
  { category: 'ภาครัฐ', title: 'รัฐบาลร่วมมือ 17 เอกชน ส่งเสริมการจ้างงานผู้สูงอายุ' },
  { category: 'สุขภาพ', title: 'ดื่มน้ำมะนาวผสมโซดา ช่วยรักษาโรคมะเร็งได้' },
  {
    category: 'สินเชื่อ',
    title: 'ธ.ก.ส. เปิดเพจให้บริการสินเชื่อส่วนบุคคล ไม่ต้องใช้หลักทรัพย์ค้ำประกัน',
  },
]

const TIPS = [
  {
    title: 'ตรวจแหล่งที่มา',
    body: 'ข่าวที่น่าเชื่อถือระบุหน่วยงาน บุคคล หรือสำนักข่าวที่ตรวจสอบได้ ระวังข้อความที่อ้างเพียง “แหล่งข่าวเผย”',
  },
  {
    title: 'ระวังพาดหัวเร้าอารมณ์',
    body: 'คำอย่าง “ด่วนที่สุด” “แชร์ก่อนถูกลบ” หรือเครื่องหมายตกใจจำนวนมาก มักใช้เพื่อให้รีบแชร์โดยไม่ไตร่ตรอง',
  },
  {
    title: 'ดูวันที่เผยแพร่',
    body: 'ข่าวเก่าที่ถูกนำกลับมาแชร์ใหม่อาจทำให้เข้าใจผิดว่าเป็นเหตุการณ์ปัจจุบัน',
  },
  {
    title: 'สงสัยคำกล่าวอ้างเกินจริง',
    body: 'การรักษาหายขาด 100% หรือผลตอบแทนที่ไม่มีความเสี่ยง เป็นสัญญาณที่พบบ่อยในข่าวปลอม',
  },
  {
    title: 'ระวังลิงก์และการขอข้อมูล',
    body: 'ข่าวที่ให้กดลิงก์ลงทะเบียน กรอกเลขบัตรประชาชน หรือโอนเงิน อาจเป็นการหลอกลวง',
  },
]

const LOAD_STEPS = [
  'เทียบกับข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ',
  'วิเคราะห์ถ้อยคำด้วยโมเดลภาษาไทย',
  'คำนวณความน่าจะเป็นและระดับความมั่นใจ',
]

interface Props {
  state: CheckState
  onChange: Dispatch<SetStateAction<CheckState>>
  info: ModelInfo | null
}

export function CheckPage({ state, onChange, info }: Props) {
  const [loading, setLoading] = useState(false)
  const [inputError, setInputError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [recent, setRecent] = useState<HistoryItem[]>([])
  const [recentKey, setRecentKey] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const workspaceRef = useRef<HTMLElement>(null)
  const location = useLocation()
  const navigate = useNavigate()

  const maxChars = info?.max_input_chars ?? DEFAULT_MAX_INPUT_CHARS
  const title = state.input.trim()
  const verdict = state.result ? getVerdict(state.result, info?.strong_similarity ?? 0.5) : null

  useEffect(() => {
    let cancelled = false
    api
      .history(20)
      .then((items) => !cancelled && setRecent(items))
      .catch(() => !cancelled && setRecent([]))
    return () => {
      cancelled = true
    }
  }, [recentKey])

  function focusWorkspace() {
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 350)
  }

  // มาจากหน้าอื่นด้วยปุ่ม "ตรวจข่าวใหม่" หรือ "ตรวจซ้ำ"
  useEffect(() => {
    if ((location.state as HomeNavState | null)?.focusWorkspace) {
      focusWorkspace()
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate])

  async function analyze(event?: FormEvent) {
    event?.preventDefault()
    if (loading) return
    if (!title) {
      setInputError('กรุณาใส่หัวข้อข่าวหรือข้อความที่ต้องการตรวจสอบก่อน')
      textareaRef.current?.focus()
      return
    }

    setLoading(true)
    setInputError(null)
    setServerError(null)
    let result: PredictResult
    try {
      result = await api.predict(title)
    } catch (err) {
      setServerError(errorMessage(err))
      return
    } finally {
      setLoading(false)
    }

    // แสดงผลตัดสินทันที แล้วค่อยโหลดคำอธิบายซึ่งใช้เวลานานกว่า
    onChange((s) => ({ ...s, result, checkedAt: new Date(), explanation: null, explainError: null }))
    setRecentKey((key) => key + 1)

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
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void analyze()
    }
  }

  function setInput(input: string, clearResult = false) {
    setInputError(null)
    if (clearResult) setServerError(null)
    onChange((s) => (clearResult ? { ...EMPTY_CHECK, input } : { ...s, input }))
  }

  const length = state.input.length
  const canClear = !loading && (length > 0 || state.result !== null || serverError !== null)

  return (
    <main>
      {/* Hero */}
      <section className="shell pt-[clamp(28px,4vw,56px)]">
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1.5 border-b border-rule pb-3.5 text-sm text-muted">
          <span>{todayLine()}</span>
          <span>
            โมเดล {info?.model ?? 'WangchanBERTa v2'} · ความแม่นยำบนชุดทดสอบ{' '}
            <span className="font-mono text-ink">{(info?.accuracy ?? 90.1).toFixed(2)}%</span>
          </span>
        </div>

        <div className="flex flex-wrap items-end gap-x-16 gap-y-7 pt-[clamp(32px,5vw,72px)] pb-[clamp(28px,4vw,48px)]">
          <h1 className="flex-[1_1_520px] font-serif text-[clamp(2.75rem,5.3vw,4.75rem)] leading-[1.2] font-bold tracking-[-0.015em]">
            <span className="block">ก่อนเชื่อข่าว</span>
            <span className="block text-wine">ตรวจสอบให้แน่ใจก่อน</span>
          </h1>
          <div className="flex flex-[0_1_400px] flex-col gap-6 pb-3">
            <p className="text-[clamp(1.0625rem,1.45vw,1.25rem)] leading-[1.8] text-pretty text-ink-2">
              ระบบวิเคราะห์หัวข้อข่าวภาษาไทยด้วยโมเดล Machine Learning
              และเทียบกับข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ
              เพื่อช่วยประเมินแนวโน้มของข่าวจริงและข่าวปลอม
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={focusWorkspace} className="btn-primary">
                เริ่มตรวจข่าว
                <ArrowRight className="size-[18px]" aria-hidden />
              </button>
              <Link to="/about" className="btn-outline">
                ระบบทำงานอย่างไร
              </Link>
            </div>
          </div>
        </div>

        <RecentScale items={recent} lowConfidence={info?.low_confidence} />
      </section>

      {/* 01 Workspace */}
      <section
        ref={workspaceRef}
        aria-labelledby="workspace-heading"
        className="shell scroll-mt-20 pt-[clamp(48px,6vw,96px)] pb-[clamp(32px,4vw,64px)]"
      >
        <SectionHeading
          index="01"
          id="workspace-heading"
          title="ตรวจข่าว"
          aside="วางหัวข้อข่าว กดวิเคราะห์ แล้วอ่านผลพร้อมคำแนะนำ"
        />

        <div className="flex flex-wrap gap-px border border-rule-strong bg-rule-strong">
          <form
            onSubmit={analyze}
            noValidate
            className="flex min-w-0 flex-[7_1_460px] flex-col gap-3.5 bg-card p-[clamp(20px,2.4vw,32px)]"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <label htmlFor="news-input" className="text-[1.0625rem] font-semibold">
                หัวข้อข่าว
              </label>
              <span className="text-sm text-muted">หัวข้อข่าวหรือข้อความที่ได้รับส่งต่อ</span>
            </div>
            <textarea
              id="news-input"
              ref={textareaRef}
              value={state.input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              maxLength={maxChars}
              aria-invalid={Boolean(inputError)}
              aria-describedby="input-help"
              placeholder="วางหัวข้อข่าวที่ต้องการตรวจสอบ เช่น “ธนาคารแจกเงินให้ประชาชนทุกคนผ่านลิงก์ออนไลน์”"
              className={`field min-h-[220px] resize-y px-[22px] py-5 text-lg leading-[1.85] ${
                inputError ? 'border-fake hover:border-fake' : ''
              }`}
            />
            <div
              id="input-help"
              className="flex min-h-[22px] flex-wrap justify-between gap-x-4 gap-y-1.5 text-sm"
            >
              {inputError ? (
                <span role="alert" className="flex items-start gap-2 font-medium text-fake">
                  <CircleAlert className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                  {inputError}
                </span>
              ) : (
                <span className="text-muted">
                  ไม่เกิน {maxChars} ตัวอักษร · กด Ctrl + Enter เพื่อวิเคราะห์
                </span>
              )}
              <span
                className={`ml-auto font-mono ${length >= maxChars - 20 ? 'text-fake' : 'text-muted'}`}
              >
                {length} / {maxChars}
              </span>
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setInput('', true)
                  textareaRef.current?.focus()
                }}
                disabled={!canClear}
                className="btn-quiet"
              >
                ล้างข้อความ
              </button>
              <button type="submit" disabled={loading} className="btn-primary px-[26px]">
                {loading ? 'กำลังวิเคราะห์…' : 'วิเคราะห์ข่าว'}
                <ArrowRight className="size-[18px]" aria-hidden />
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-x-6 gap-y-3.5 border-t border-[#E6E0D6] pt-[18px] text-[0.9375rem] leading-[1.7] text-ink-2">
              {[
                'ใส่หัวข้อหรือข้อความข่าว ไม่ต้องใส่ลิงก์หรือแฮชแท็ก',
                'ใช้ข้อความตามที่ได้รับมา ไม่ต้องตัดหรือแก้คำ',
                'รองรับเฉพาะข้อความภาษาไทย',
              ].map((tip, index) => (
                <div key={tip} className="flex gap-2.5">
                  <span className="pt-0.5 font-mono text-[0.8125rem] text-wine">
                    {String.fromCharCode(65 + index)}
                  </span>
                  {tip}
                </div>
              ))}
            </div>
          </form>

          <div
            aria-live="polite"
            className="flex min-h-[520px] min-w-0 flex-[5_1_360px] flex-col bg-sunk p-[clamp(20px,2.4vw,32px)]"
          >
            {loading ? (
              <LoadingPane />
            ) : serverError ? (
              <ErrorPane message={serverError} onRetry={() => void analyze()} />
            ) : state.result && verdict ? (
              <VerdictCard
                key={state.checkedAt?.getTime()}
                result={state.result}
                verdict={verdict}
                checkedAt={state.checkedAt}
                lowConfidence={info?.low_confidence}
              />
            ) : (
              <EmptyPane lowConfidence={info?.low_confidence} />
            )}
          </div>
        </div>
        <p className="mt-3.5 text-sm text-muted">
          ผลลัพธ์เป็นการคาดการณ์จากโมเดล Machine Learning ไม่ใช่การยืนยันข้อเท็จจริง
        </p>
      </section>

      {/* 02 Examples */}
      <section
        aria-labelledby="examples-heading"
        className="shell py-[clamp(32px,4vw,64px)]"
      >
        <SectionHeading
          index="02"
          id="examples-heading"
          title="ตัวอย่างข่าวสำหรับทดลอง"
          aside="เลือกข่าวเพื่อใส่ลงในช่องตรวจข่าว"
          className="mb-2"
        />
        <div>
          {EXAMPLES.map((example, index) => (
            <button
              key={example.title}
              type="button"
              onClick={() => {
                setInput(example.title, true)
                focusWorkspace()
              }}
              className="-mx-3 box-border flex w-[calc(100%+24px)] cursor-pointer flex-wrap items-baseline gap-x-7 gap-y-1.5 border-b border-rule px-3 py-[22px] text-left transition-colors hover:bg-row-hover focus-visible:-outline-offset-2"
            >
              <span className="flex flex-[0_0_150px] items-baseline gap-3.5 text-sm text-muted">
                <span className="font-mono">{String(index + 1).padStart(2, '0')}</span>
                {example.category}
              </span>
              <span className="flex-[1_1_420px] font-serif text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-[1.75] font-medium text-pretty">
                {example.title}
              </span>
              <span className="flex flex-none items-center gap-2 text-[0.9375rem] font-semibold text-wine">
                ลองตรวจข่าวนี้
                <ArrowRight className="size-4" aria-hidden />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 03 Tips */}
      <section
        aria-labelledby="tips-heading"
        className="shell pt-[clamp(32px,4vw,64px)] pb-[clamp(64px,8vw,120px)]"
      >
        <SectionHeading
          index="03"
          id="tips-heading"
          title="วิธีสังเกตข่าวที่น่าสงสัย"
          aside="ใช้ร่วมกับผลจากระบบทุกครั้ง"
          className="mb-9"
        />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-12 gap-y-10">
          {TIPS.map((tip, index) => (
            <Tip key={tip.title} index={index + 1} title={tip.title}>
              {tip.body}
            </Tip>
          ))}
          <Tip index={TIPS.length + 1} title="เทียบจากหลายแหล่ง">
            หากข่าวสำคัญจริง สำนักข่าวหลักหลายแห่งจะรายงานตรงกัน ตรวจสอบเพิ่มได้ที่{' '}
            <a href={AFNC_URL} target="_blank" rel="noreferrer" className="link-wine">
              ศูนย์ต่อต้านข่าวปลอม
            </a>
          </Tip>
        </div>
      </section>
    </main>
  )
}

function Tip({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-rule-strong pt-[18px]">
      <span className="font-serif text-[2rem] leading-[1.2] font-semibold text-wine">
        {String(index).padStart(2, '0')}
      </span>
      <h3 className="text-[1.1875rem] font-semibold">{title}</h3>
      <p className="text-base leading-[1.75] text-ink-2">{children}</p>
    </div>
  )
}

// ความกว้างโดยประมาณของป้ายหนึ่งป้าย เป็น % ของความกว้างสเกล
const LABEL_SPAN = 24
const MAX_MARKERS = 4

/**
 * วางป้ายข่าวล่าสุดบนสองแถว (บน/ล่างของสเกล) โดยไม่ให้ทับกัน
 * ข่าวหัวข้อซ้ำแสดงครั้งเดียว และข้ามข่าวที่ไม่มีที่ว่างพอ
 */
function placeMarkers(items: HistoryItem[]) {
  const seen = new Set<string>()
  const rows: [number, number][][] = [[], []]
  const placed: { item: HistoryItem; top: boolean }[] = []
  for (const item of items) {
    if (placed.length >= MAX_MARKERS || seen.has(item.title)) continue
    seen.add(item.title)
    const p = Math.max(0, Math.min(100, item.fake_probability))
    const span: [number, number] = p < 50 ? [p, p + LABEL_SPAN] : [p - LABEL_SPAN, p]
    const row = rows.findIndex((taken) => taken.every(([a, b]) => span[1] <= a || span[0] >= b))
    if (row === -1) continue
    rows[row].push(span)
    placed.push({ item, top: row === 0 })
  }
  return placed
}

/** ข่าวที่ตรวจล่าสุดวางบนสเกลข่าวจริง → ข่าวปลอม */
function RecentScale({ items, lowConfidence }: { items: HistoryItem[]; lowConfidence?: number }) {
  const [from, to] = unsureBand(lowConfidence)
  const markers = placeMarkers(items)
  const hasMarkers = markers.length > 0

  return (
    <figure
      aria-label="ข่าวที่ตรวจล่าสุดบนสเกลความน่าจะเป็นที่จะเป็นข่าวปลอม"
      className="border-t border-rule pt-6 pb-2"
    >
      <figcaption className="mb-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted">
        <span>
          {hasMarkers
            ? 'ข่าวที่ตรวจล่าสุดบนสเกลความน่าจะเป็นที่จะเป็นข่าวปลอม'
            : 'สเกลความน่าจะเป็นที่จะเป็นข่าวปลอม'}
        </span>
        <span className="font-mono">0 — 100%</span>
      </figcaption>

      <div className={`relative ${hasMarkers ? 'h-[176px]' : 'h-[52px]'}`}>
        {markers.map(({ item, top }) => {
          const p = Math.max(0, Math.min(100, item.fake_probability))
          const tone = p >= to ? 'text-fake' : p <= from ? 'text-real' : 'text-unsure'
          const rightSide = p < 50
          const label = (
            <Link
              to={`/history/${item.id}`}
              className={`absolute flex items-baseline gap-2 text-sm whitespace-nowrap text-ink hover:underline ${
                rightSide ? 'left-2 flex-row' : 'right-2 flex-row-reverse'
              } ${top ? 'top-0' : 'bottom-0'}`}
              title={item.title}
            >
              <span className={`font-mono font-medium ${tone}`}>{Math.round(p)}</span>
              <span className="hidden max-w-[15rem] truncate sm:inline">{item.title}</span>
            </Link>
          )
          return (
            <div
              key={item.id}
              className={`absolute border-l border-ink ${top ? 'top-0 h-[76px]' : 'top-[90px] h-14'}`}
              style={{ left: `${p}%` }}
            >
              {label}
            </div>
          )
        })}

        <div className={`absolute inset-x-0 ${hasMarkers ? 'top-[76px]' : 'top-0'}`}>
          <ScaleBands lowConfidence={lowConfidence} height={14} tickHeight={8} />
        </div>

        <div className="absolute inset-x-0 bottom-0 flex justify-between text-sm font-medium">
          <span className="text-real">← แนวโน้มข่าวจริง</span>
          <span className="text-unsure">ไม่ชัดเจน</span>
          <span className="text-fake">แนวโน้มข่าวปลอม →</span>
        </div>
      </div>
    </figure>
  )
}

function EmptyPane({ lowConfidence }: { lowConfidence?: number }) {
  return (
    <div className="flex flex-1 flex-col gap-7">
      <span className="text-sm font-medium text-muted">ผลการวิเคราะห์</span>
      <div>
        <h3 className="mb-2.5 font-serif text-[1.75rem] leading-[1.4] font-semibold text-ink-2">
          ผลการวิเคราะห์จะแสดงที่นี่
        </h3>
        <p className="text-base leading-[1.75] text-pretty text-muted">
          ระบบจะบอกว่าข้อความมีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม
          พร้อมความมั่นใจ ข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจ และคำแนะนำในการตรวจสอบต่อ
        </p>
      </div>
      <div className="pt-7">
        <ScaleBands lowConfidence={lowConfidence} faded />
        <div className="mt-2 flex justify-between text-sm text-muted">
          <span>ข่าวจริง</span>
          <span>ข่าวปลอม</span>
        </div>
      </div>
      <ol className="mt-auto border-t border-rule">
        {[
          'วางหัวข้อข่าว หรือเลือกจากตัวอย่างด้านล่าง',
          'กดปุ่มวิเคราะห์ข่าว',
          'อ่านผล ความมั่นใจ และขั้นตอนที่แนะนำ',
        ].map((step, index) => (
          <li key={step} className="flex gap-4 border-b border-rule py-3.5 text-base">
            <span className="w-[22px] font-mono text-sm text-wine">
              {String(index + 1).padStart(2, '0')}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  )
}

function LoadingPane() {
  return (
    <div className="flex flex-1 flex-col gap-7" role="status">
      <span className="text-sm font-medium text-muted">กำลังวิเคราะห์</span>
      <h3 className="font-serif text-[1.75rem] leading-[1.4] font-semibold">
        กำลังประมวลผลข้อความ
      </h3>
      <div className="h-1 overflow-hidden bg-rule" aria-hidden>
        <div className="animate-indeterminate h-full w-1/3 bg-wine" />
      </div>
      <ol className="border-t border-rule">
        {LOAD_STEPS.map((step, index) => (
          <li key={step} className="flex items-center gap-3.5 border-b border-rule py-[15px] text-base">
            <span className="w-[22px] font-mono text-sm text-wine">
              {String(index + 1).padStart(2, '0')}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <p className="mt-auto text-[0.9375rem] leading-[1.7] text-muted">
        ข้อความที่ตรวจจะถูกบันทึกไว้ในประวัติการตรวจสอบ
      </p>
    </div>
  )
}

function ErrorPane({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-1 flex-col gap-5">
      <span className="text-sm font-medium text-muted">ผลการวิเคราะห์</span>
      <span className="grid size-11 place-items-center bg-fake-tint text-fake">
        <AlertTriangle className="size-[22px]" aria-hidden />
      </span>
      <h3 className="font-serif text-[1.75rem] leading-[1.4] font-semibold">ตรวจข่าวไม่สำเร็จ</h3>
      <p className="text-base leading-[1.75] text-ink-2">
        {message} ข้อความของคุณยังอยู่ครบ
      </p>
      <div>
        <button type="button" onClick={onRetry} className="btn-outline px-[22px]">
          ลองอีกครั้ง
        </button>
      </div>
    </div>
  )
}
