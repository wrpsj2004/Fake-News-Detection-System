import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { pct } from '../lib/format'
import type { PredictResult } from '../lib/types'
import { TONE_STYLES, type Verdict } from '../lib/verdict'
import { Notice, ProbabilityScale, VerdictMark } from './ui'

const clockFormat = new Intl.DateTimeFormat('th-TH', { timeStyle: 'short' })

interface Props {
  result: PredictResult
  verdict: Verdict
  checkedAt: Date | null
  lowConfidence?: number
}

/** ผลการวิเคราะห์ในช่องขวาของหน้าตรวจข่าว */
export function VerdictCard({ result, verdict, checkedAt, lowConfidence }: Props) {
  const style = TONE_STYLES[verdict.tone]
  const fake = result.fake_probability
  const lowFromModel = !verdict.factCheck && verdict.tone === 'unsure'

  return (
    <div className="animate-reveal flex flex-1 flex-col gap-[22px]">
      <div className="flex justify-between text-sm font-medium text-muted">
        <span>ผลการวิเคราะห์</span>
        {checkedAt && <span className="font-mono">{clockFormat.format(checkedAt)} น.</span>}
      </div>

      <div className="border-t-[6px] pt-[18px]" style={{ borderColor: style.hex }}>
        <div className="flex items-center gap-3.5">
          <VerdictMark tone={verdict.tone} />
          <h3
            className={`font-serif text-[clamp(2.25rem,4.2vw,3.5rem)] leading-[1.2] font-bold ${style.text}`}
          >
            {verdict.stamp}
          </h3>
        </div>
        <p className="mt-3 text-base text-ink-2">{verdict.sourceLabel}</p>
      </div>

      <div>
        <ProbabilityScale
          fake={fake}
          lowConfidence={lowConfidence}
          needleLabel={`ปลอม ${pct(fake)}`}
        />
        <div className="mt-4 grid grid-cols-2 border-y border-rule">
          <div className="flex flex-col gap-0.5 py-3">
            <span className="text-sm font-medium text-real">ข่าวจริง</span>
            <span className="font-mono text-xl">{pct(result.real_probability)}</span>
          </div>
          <div className="flex flex-col gap-0.5 border-l border-rule py-3 pl-4">
            <span className="text-sm font-medium text-fake">ข่าวปลอม</span>
            <span className="font-mono text-xl">{pct(fake)}</span>
          </div>
        </div>
        {verdict.factCheck && (
          <p className="mt-2 text-[0.8125rem] text-muted">
            สเกลแสดงความน่าจะเป็นจากโมเดล ส่วนผลด้านบนมาจากฐานข้อมูลศูนย์ต่อต้านข่าวปลอม
          </p>
        )}
      </div>

      {lowFromModel && (
        <Notice>ผลอยู่ใกล้เส้นแบ่ง ควรตรวจสอบจากแหล่งข่าวอื่นเพิ่มเติมก่อนตัดสินใจ</Notice>
      )}
      {result.evidence_conflict && (
        <Notice>
          ผลจากโมเดลต่างจากข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ
          ควรอ่านรายงานของศูนย์ฯ ในรายงานฉบับเต็ม
        </Notice>
      )}

      <div>
        <h4 className="mb-1.5 text-base font-semibold">คำอธิบาย</h4>
        <p className="text-base leading-[1.8] text-pretty text-ink-2">{verdict.explanation}</p>
      </div>

      <div>
        <h4 className="mb-1.5 text-base font-semibold">ขั้นตอนที่แนะนำ</h4>
        <ol>
          {verdict.steps.map((step, index) => (
            <li key={step} className="flex gap-3 py-1.5 text-base leading-[1.7] text-ink-2">
              <span className="pt-[3px] font-mono text-[0.8125rem] text-wine">
                {String(index + 1).padStart(2, '0')}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>

      <p className="text-[0.9375rem] text-muted">
        {result.similar.length > 0
          ? `พบข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ ${result.similar.length} รายการ`
          : 'ไม่พบข่าวที่คล้ายกันในฐานข้อมูลศูนย์ต่อต้านข่าวปลอม'}
        {!verdict.factCheck && ' · ดูคำที่มีผลต่อการประเมินได้ในรายงาน'}
      </p>

      <Link
        to="/result"
        className="mt-auto flex items-center justify-between border-t border-ink pt-4 pb-1 text-base font-semibold text-wine transition-colors hover:text-fake"
      >
        ดูรายงานฉบับเต็ม
        <ArrowRight className="size-[18px]" aria-hidden />
      </Link>
    </div>
  )
}
