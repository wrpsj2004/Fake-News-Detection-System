import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { SimilarFactChecks } from '../components/SimilarFactChecks'
import { WordHighlights } from '../components/WordHighlights'
import { ErrorAlert, Notice, ProbabilityScale } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { CheckState } from '../lib/checkState'
import { formatDate, number, parseCreatedAt, pct, reportId } from '../lib/format'
import type { ConfidenceLevel, FactCheck, HistoryItem, Label, ModelInfo } from '../lib/types'
import { LEVEL_LABEL, TONE_STYLES, confidenceLevel, getVerdict, unsureBand } from '../lib/verdict'

/** ข้อมูลที่หน้ารายงานใช้ ไม่ว่าจะมาจากผลตรวจล่าสุดหรือจากประวัติ */
interface Report {
  id: number | null
  title: string
  result: Label
  confidence: number
  confidence_level: ConfidenceLevel
  fake_probability: number
  real_probability: number
  /** null = รายการจากประวัติ ซึ่งไม่ได้เก็บผลเทียบ AFNC ไว้ */
  similar: FactCheck[] | null
  evidence_conflict: boolean
  date: Date | null
}

function fromHistory(item: HistoryItem, info: ModelInfo | null): Report {
  return {
    id: item.id,
    title: item.title,
    result: item.result,
    confidence: item.confidence,
    confidence_level: confidenceLevel(item.confidence, info),
    fake_probability: item.fake_probability,
    real_probability: item.real_probability,
    similar: null,
    evidence_conflict: false,
    date: parseCreatedAt(item.created_at),
  }
}

interface Props {
  /** ผลตรวจล่าสุด (เส้นทาง /result) ถ้าไม่ส่ง จะอ่าน id จาก /history/:id */
  check?: CheckState
  info: ModelInfo | null
  onNewCheck: () => void
  onRecheck: (title: string) => void
}

export function ResultPage({ check, info, onNewCheck, onRecheck }: Props) {
  const { id } = useParams()
  const historyId = id !== undefined ? Number(id) : null
  // ผลการโหลดรายการจากประวัติ ผูกกับ id ที่โหลด เพื่อรู้ว่ายังโหลด id ปัจจุบันไม่เสร็จ
  const [loaded, setLoaded] = useState<{
    id: number
    item: HistoryItem | null
    error: string | null
  } | null>(null)
  const current = loaded && loaded.id === historyId ? loaded : null
  const item = current?.item ?? null
  const loadError = current?.error ?? null
  const loading = historyId !== null && !current

  useEffect(() => {
    if (historyId === null) return
    let cancelled = false
    api
      .history(1000)
      .then((items) => {
        if (cancelled) return
        const found = items.find((entry) => entry.id === historyId) ?? null
        setLoaded({
          id: historyId,
          item: found,
          error: found ? null : 'ไม่พบรายการนี้ในประวัติการตรวจสอบ',
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoaded({ id: historyId, item: null, error: errorMessage(err) })
      })
    return () => {
      cancelled = true
    }
  }, [historyId])

  const crumb =
    historyId === null
      ? { to: '/', label: 'ตรวจข่าว' }
      : { to: '/history', label: 'ประวัติการตรวจสอบ' }

  let report: Report | null = null
  if (historyId === null && check?.result) {
    report = { ...check.result, id: null, date: check.checkedAt }
  } else if (item) {
    report = fromHistory(item, info)
  }

  if (!report) {
    return (
      <main className="shell py-[clamp(48px,6vw,96px)]">
        <Breadcrumb crumb={crumb} />
        <div className="max-w-xl pt-12">
          {loading ? (
            <div role="status">
              <div className="h-1 overflow-hidden bg-rule" aria-hidden>
                <div className="animate-indeterminate h-full w-1/3 bg-wine" />
              </div>
              <p className="mt-3 text-muted">กำลังโหลดรายงาน…</p>
            </div>
          ) : (
            <>
              <h1 className="font-serif text-[2rem] leading-[1.35] font-semibold">
                {historyId === null ? 'ยังไม่มีผลการตรวจ' : 'ไม่พบรายงาน'}
              </h1>
              <div className="mt-4">
                {loadError ? (
                  <ErrorAlert message={loadError} />
                ) : (
                  <p className="text-[1.0625rem] text-ink-2">
                    ตรวจข่าวก่อน แล้วรายงานฉบับเต็มจะแสดงที่หน้านี้
                  </p>
                )}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" onClick={onNewCheck} className="btn-primary">
                  ไปหน้าตรวจข่าว
                </button>
                {historyId !== null && (
                  <Link to="/history" className="btn-outline">
                    กลับไปประวัติ
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    )
  }

  return (
    <ReportView
      report={report}
      info={info}
      crumb={crumb}
      words={historyId === null ? check : undefined}
      onNewCheck={onNewCheck}
      onRecheck={onRecheck}
    />
  )
}

function Breadcrumb({
  crumb,
  right,
}: {
  crumb: { to: string; label: string }
  right?: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-rule pb-3.5 text-[0.9375rem] text-muted">
      <div className="flex items-center gap-2.5">
        <Link to={crumb.to} className="link-wine">
          {crumb.label}
        </Link>
        <span aria-hidden>/</span>
        <span className="text-ink">รายงานผลการตรวจสอบ</span>
      </div>
      {right && <span className="font-mono text-sm">{right}</span>}
    </div>
  )
}

function ReportView({
  report,
  info,
  crumb,
  words,
  onNewCheck,
  onRecheck,
}: {
  report: Report
  info: ModelInfo | null
  crumb: { to: string; label: string }
  /** คำอธิบายรายคำ มีเฉพาะผลตรวจล่าสุด */
  words?: CheckState
  onNewCheck: () => void
  onRecheck: (title: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const verdict = getVerdict(
    { ...report, similar: report.similar ?? [] },
    info?.strong_similarity ?? 0.5,
  )
  const style = TONE_STYLES[verdict.tone]
  const fake = report.fake_probability
  const [bandFrom, bandTo] = unsureBand(info?.low_confidence)
  const lowFromModel = !verdict.factCheck && verdict.tone === 'unsure'
  const dateText = report.date ? formatDate(report.date) : null
  const idText = report.id !== null ? reportId(report.id) : null

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copyResult() {
    const summary = verdict.factCheck ? verdict.sourceLabel : `ความมั่นใจ ${pct(report.confidence)}`
    const text = [
      `${idText ? `${idText} · ` : ''}${verdict.stamp} (${summary})`,
      `“${report.title}”`,
      '— Thai Fake News Detection',
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const facts: [string, string, boolean?][] = [
    ...(idText ? [['รหัสรายงาน', idText, true] as [string, string, boolean]] : []),
    ...(dateText ? [['วันและเวลา', dateText] as [string, string]] : []),
    ['ที่มาของผล', verdict.factCheck ? 'ศูนย์ต่อต้านข่าวปลอม (AFNC)' : 'โมเดลภาษาไทย'],
    ['โมเดล', info?.model ?? 'WangchanBERTa v2'],
    ['ความแม่นยำของโมเดล', `${(info?.accuracy ?? 90.1).toFixed(2)}%`, true],
    ['จำนวนตัวอักษร', number(report.title.length), true],
  ]

  return (
    <main className="shell pt-[clamp(24px,3vw,40px)] pb-[clamp(64px,8vw,120px)]">
      <Breadcrumb
        crumb={crumb}
        right={[idText, dateText].filter(Boolean).join(' · ') || undefined}
      />

      <section className="flex flex-wrap items-end gap-x-16 gap-y-8 pt-[clamp(32px,5vw,64px)] pb-[clamp(24px,3vw,40px)]">
        <div className="flex-[1_1_420px]">
          <span className="text-[0.9375rem] font-medium text-muted">ผลการจำแนก</span>
          <h1
            className={`mt-1.5 font-serif text-[clamp(3.5rem,8.5vw,7.5rem)] leading-[1.15] font-bold ${style.text}`}
          >
            {verdict.stamp}
          </h1>
          <p className="mt-3 text-lg text-ink-2">{verdict.headline}</p>
        </div>
        <div className="flex-[0_1_320px] border-l border-rule-strong pl-7">
          {verdict.factCheck ? (
            <>
              <span className="text-[0.9375rem] font-medium text-muted">
                ความคล้ายกับข่าวที่ตรวจแล้ว
              </span>
              <div className="font-serif text-[clamp(3rem,6vw,5.25rem)] leading-[1.15] font-semibold">
                {Math.round(verdict.factCheck.similarity * 100)}%
              </div>
              <span className="mt-1.5 inline-flex bg-hover px-2.5 py-1 text-[0.9375rem] font-medium">
                ผลจากศูนย์ต่อต้านข่าวปลอม
              </span>
            </>
          ) : (
            <>
              <span className="text-[0.9375rem] font-medium text-muted">ความมั่นใจ</span>
              <div className="font-serif text-[clamp(3rem,6vw,5.25rem)] leading-[1.15] font-semibold">
                {pct(report.confidence)}
              </div>
              <span
                className={`mt-1.5 inline-flex px-2.5 py-1 text-[0.9375rem] font-medium ${
                  report.confidence_level === 'low'
                    ? 'bg-unsure-tint text-unsure-ink'
                    : 'bg-hover text-ink'
                }`}
              >
                {LEVEL_LABEL[report.confidence_level]}
              </span>
            </>
          )}
        </div>
      </section>

      <div className="border-t-[6px] pt-2.5 pb-2" style={{ borderColor: style.hex }}>
        <ProbabilityScale
          fake={fake}
          size="lg"
          lowConfidence={info?.low_confidence}
          needleLabel={`ความน่าจะเป็นข่าวปลอม ${pct(fake)}`}
        />
        <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[0.9375rem] font-medium">
          <span className="text-real">
            ข่าวจริง <span className="font-mono">{pct(report.real_probability)}</span>
          </span>
          <span className="text-unsure">
            ช่วงไม่ชัดเจน {bandFrom}–{bandTo}%
          </span>
          <span className="text-fake">
            ข่าวปลอม <span className="font-mono">{pct(fake)}</span>
          </span>
        </div>
      </div>

      <div className="mt-[clamp(40px,5vw,72px)] flex flex-wrap gap-x-16 gap-y-12">
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-10">
          <div>
            <h2 className="mb-3.5 text-[1.0625rem] font-semibold">ข้อความที่ตรวจสอบ</h2>
            <blockquote className="border-t border-ink border-b border-b-rule py-6 font-serif text-[clamp(1.1875rem,1.7vw,1.4375rem)] leading-[1.9] font-medium text-pretty break-words">
              “{report.title}”
            </blockquote>
          </div>

          {lowFromModel && (
            <Notice large>
              ผลอยู่ใกล้เส้นแบ่ง ควรตรวจสอบจากแหล่งข่าวอื่นเพิ่มเติมก่อนตัดสินใจ
            </Notice>
          )}
          {report.evidence_conflict && (
            <Notice large>
              ผลวิเคราะห์ถ้อยคำจากโมเดลต่างจากข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ
              ระบบจึงยึดผลของศูนย์ฯ เป็นหลัก
            </Notice>
          )}

          <div>
            <h2 className="mb-2.5 text-[1.0625rem] font-semibold">คำอธิบายผล</h2>
            <p className="text-[1.0625rem] leading-[1.85] text-pretty text-ink-2">
              {verdict.explanation}
            </p>
          </div>

          <div>
            <h2 className="mb-1.5 text-[1.0625rem] font-semibold">ขั้นตอนที่แนะนำ</h2>
            <ol className="border-t border-rule">
              {verdict.steps.map((step, index) => (
                <li
                  key={step}
                  className="flex gap-[18px] border-b border-rule py-4 text-[1.0625rem] leading-[1.7]"
                >
                  <span className="pt-[3px] font-mono text-sm text-wine">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>

          {report.similar !== null ? (
            <SimilarFactChecks matches={report.similar} strong={!!verdict.factCheck} />
          ) : (
            <div className="border-t border-ink pt-5">
              <h2 className="text-[1.0625rem] font-semibold">
                ข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจ และคำที่มีผลต่อการประเมิน
              </h2>
              <p className="mt-2 text-base leading-[1.75] text-ink-2">
                ประวัติเก็บเฉพาะผลจากโมเดล ตรวจข่าวนี้อีกครั้งเพื่อเทียบกับฐานข้อมูลศูนย์ต่อต้านข่าวปลอม
                และดูว่าคำใดมีผลต่อการประเมิน
              </p>
              <button
                type="button"
                onClick={() => onRecheck(report.title)}
                className="btn-outline mt-4"
              >
                ตรวจข่าวนี้อีกครั้ง
              </button>
            </div>
          )}

          {words && !verdict.factCheck && (
            <WordHighlights
              words={words.explanation}
              loading={!words.explanation && !words.explainError}
              error={words.explainError}
              result={report.result}
            />
          )}
        </div>

        <aside className="flex flex-[1_1_280px] flex-col gap-7">
          <dl className="border-t border-ink">
            {facts.map(([term, value, mono]) => (
              <div
                key={term}
                className="flex justify-between gap-4 border-b border-rule py-[13px] text-[0.9375rem]"
              >
                <dt className="text-muted">{term}</dt>
                <dd className={`text-right ${mono ? 'font-mono' : ''}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={onNewCheck} className="btn-primary">
              ตรวจข่าวใหม่
            </button>
            <button type="button" onClick={() => void copyResult()} className="btn-outline">
              <span aria-live="polite">{copied ? 'คัดลอกแล้ว' : 'คัดลอกผลลัพธ์'}</span>
            </button>
          </div>
          <p className="text-sm leading-[1.7] text-muted">
            ผลลัพธ์เป็นการคาดการณ์จากรูปแบบภาษาของหัวข้อข่าว ไม่ใช่การยืนยันข้อเท็จจริง
            โมเดลมีความแม่นยำ {(info?.accuracy ?? 90.1).toFixed(2)}% บนชุดทดสอบ
            จึงยังมีโอกาสคลาดเคลื่อน
          </p>
        </aside>
      </div>
    </main>
  )
}
