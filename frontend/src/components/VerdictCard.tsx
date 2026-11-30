import { ExternalLink, TriangleAlert } from 'lucide-react'
import { percent } from '../lib/format'
import type { PredictResult } from '../lib/types'
import { CONFIDENCE_TEXT, TONE_STYLES, getVerdict } from '../lib/verdict'
import { ProbabilityBar } from './ProbabilityBar'

export function VerdictCard({ result }: { result: PredictResult }) {
  const verdict = getVerdict(result)
  const style = TONE_STYLES[verdict.tone]
  const Icon = verdict.icon

  // ถ้าขัดกับข่าวที่ AFNC เคยตรวจสอบ คำแนะนำต้องอิงผลของ AFNC ไม่ใช่ของโมเดล
  const afnc = result.evidence_conflict ? result.similar[0] : undefined
  const advice = afnc
    ? afnc.verdict === 'ข่าวจริง'
      ? 'AFNC เคยยืนยันว่าข่าวที่คล้ายกันมากเป็นข่าวจริง อ่านผลการตรวจสอบด้านล่างก่อนตัดสินใจ'
      : `AFNC เคยระบุว่าข่าวที่คล้ายกันมากเป็น${afnc.verdict} อย่าเพิ่งแชร์ และอ่านผลการตรวจสอบด้านล่าง`
    : verdict.advice
  const adviceStyle = afnc ? TONE_STYLES.unsure.soft : style.soft

  return (
    <section
      aria-live="polite"
      className={`motion-safe:animate-fade-in rounded-2xl border p-5 sm:p-6 ${style.card}`}
    >
      <p className="text-sm text-slate-600 dark:text-slate-400">ผลการวิเคราะห์</p>

      <div className="mt-1 flex items-start gap-3">
        <Icon className={`mt-1 size-8 shrink-0 ${style.text}`} aria-hidden />
        <div>
          <h2 className={`text-2xl font-bold leading-snug sm:text-3xl ${style.text}`}>
            {verdict.headline}
          </h2>
          <p className="mt-0.5 text-slate-700 dark:text-slate-300">
            {CONFIDENCE_TEXT[result.confidence_level]} ·{' '}
            <span className="tabular-nums">{percent(result.confidence)}</span>
          </p>
        </div>
      </div>

      {result.evidence_conflict && result.similar[0] && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <b>ผลนี้ขัดกับข่าวที่ AFNC เคยตรวจสอบ</b> ข่าวที่คล้ายกันมากถูกระบุว่าเป็น
            {result.similar[0].verdict} ควรเชื่อผลการตรวจสอบของ AFNC มากกว่าผลของโมเดล
            (ดูรายละเอียดด้านล่าง)
          </span>
        </div>
      )}

      <blockquote className="mt-4 border-t border-dashed border-slate-300 pt-4 text-slate-700 dark:border-slate-700 dark:text-slate-300">
        “{result.title}”
      </blockquote>

      <div className="mt-5">
        <ProbabilityBar fake={result.fake_probability} real={result.real_probability} />
      </div>

      <p className={`mt-5 rounded-xl px-4 py-3 text-sm ${adviceStyle}`}>{advice}</p>

      <a
        href="https://www.antifakenewscenter.com/"
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
      >
        ตรวจสอบเพิ่มเติมที่ศูนย์ต่อต้านข่าวปลอม (AFNC)
        <ExternalLink className="size-3.5" aria-hidden />
      </a>

      <details className="group mt-4 text-sm">
        <summary className="cursor-pointer select-none text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100">
          รายละเอียดทางเทคนิค
        </summary>
        <div className="mt-3 space-y-2 rounded-xl bg-white/70 p-4 dark:bg-slate-900/70">
          <p className="font-medium">คำที่โมเดลอ่านได้หลังตัดคำ</p>
          <code className="block break-words rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">
            {result.processed_text}
          </code>
          <p className="tabular-nums text-slate-600 dark:text-slate-400">
            ข่าวปลอม {percent(result.fake_probability, 2)} · ข่าวจริง{' '}
            {percent(result.real_probability, 2)} · บันทึกผลลงประวัติแล้ว
          </p>
        </div>
      </details>
    </section>
  )
}
