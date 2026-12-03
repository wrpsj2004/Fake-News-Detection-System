import { ExternalLink } from 'lucide-react'
import { AFNC_URL } from '../components/SimilarFactChecks'
import { SectionHeading } from '../components/ui'
import { number } from '../lib/format'
import type { ModelInfo } from '../lib/types'

// ข้อมูลชุดฝึกและทดสอบ (ดูหัวข้อ Data และ Results ใน README.md)
const DATA = {
  original: 5738,
  afnc: 7188,
  real: 2994 + 1561,
  fake: 2744 + 5627,
  testSet: 2586,
}
const DATA_TOTAL = DATA.original + DATA.afnc

export function AboutPage({ info }: { info: ModelInfo | null }) {
  const accuracy = info?.accuracy ?? 90.1
  const modelName = info?.model ?? 'WangchanBERTa v2'
  const maxChars = info?.max_input_chars ?? 300
  const lowConf = info?.low_confidence ?? 70
  const highConf = info?.high_confidence ?? 90
  const strong = Math.round((info?.strong_similarity ?? 0.5) * 100)
  const factChecks = info ? number(info.fact_checks) : '13,000'
  const realShare = (DATA.real / DATA_TOTAL) * 100

  const steps = [
    {
      title: 'รับหัวข้อข่าว',
      body: `ผู้ใช้วางหัวข้อข่าวหรือข้อความภาษาไทย ความยาวไม่เกิน ${maxChars} ตัวอักษร`,
    },
    {
      title: 'เทียบกับข่าวที่ตรวจแล้ว',
      body: `ค้นหาหัวข้อที่คล้ายกันจากข่าวราว ${factChecks} รายการที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ`,
    },
    {
      title: 'วิเคราะห์ด้วยโมเดลภาษาไทย',
      body: `${modelName} คำนวณความน่าจะเป็นที่หัวข้อจะเป็นข่าวจริงหรือข่าวปลอมจากรูปแบบถ้อยคำ`,
    },
    {
      title: 'เลือกคำตอบ',
      body: `หากพบข่าวที่คล้ายกัน ${strong}% ขึ้นไป ใช้ผลของศูนย์ฯ เป็นคำตอบ มิฉะนั้นใช้ผลของโมเดลพร้อมระดับความมั่นใจ`,
    },
    {
      title: 'อธิบายผลและแนะนำ',
      body: 'แสดงคำที่มีผลต่อการประเมิน ข่าวที่เกี่ยวข้อง และขั้นตอนตรวจสอบต่อที่เหมาะสม',
    },
  ]

  const figures = [
    { label: 'ความแม่นยำบนชุดทดสอบ', value: `${accuracy.toFixed(2)}%`, className: 'text-wine' },
    { label: 'หัวข้อข่าวที่ใช้ฝึกและทดสอบ', value: number(DATA_TOTAL) },
    { label: 'ตัวอย่างข่าวจริง', value: number(DATA.real), labelClass: 'text-real' },
    { label: 'ตัวอย่างข่าวปลอม', value: number(DATA.fake), labelClass: 'text-fake' },
  ]

  const limits = [
    'โมเดลอ่านจากถ้อยคำของหัวข้อข่าว ไม่ได้ค้นหาหรือตรวจสอบข้อเท็จจริงจากแหล่งข้อมูลภายนอก',
    `ความแม่นยำ ${accuracy.toFixed(2)}% หมายความว่ายังมีโอกาสทำนายผิดประมาณ ${Math.round(100 - accuracy)} จาก 100 ข่าว`,
    'ข่าวจริงที่ฟังดูคล้ายการหลอกลวง เช่น ข่าวสินเชื่อหรือการแจกเงินของรัฐ เป็นข้อผิดพลาดที่พบบ่อยที่สุด',
    'ข่าวในหัวข้อหรือช่วงเวลาที่ไม่มีในข้อมูลฝึก (หัวข้อข่าวถึงพฤศจิกายน 2569) อาจคลาดเคลื่อนมากกว่าผลทดสอบ',
    `รองรับเฉพาะหัวข้อข่าวภาษาไทยไม่เกิน ${maxChars} ตัวอักษร ไม่รองรับรูปภาพ วิดีโอ หรือเนื้อหาจากลิงก์`,
  ]

  return (
    <main className="shell pt-[clamp(32px,4vw,56px)] pb-[clamp(64px,8vw,120px)]">
      <section className="flex flex-wrap items-end gap-x-16 gap-y-6 pb-[clamp(40px,5vw,72px)]">
        <div className="flex-[1_1_560px]">
          <span className="text-[0.9375rem] font-medium text-wine">เกี่ยวกับระบบ</span>
          <h1 className="mt-2.5 font-serif text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[1.25] font-bold text-balance">
            ระบบตรวจจับข่าวปลอมภาษาไทย
          </h1>
        </div>
        <p className="flex-[1_1_380px] text-lg leading-[1.85] text-pretty text-ink-2">
          Thai Fake News Detection ช่วยคัดกรองหัวข้อข่าวภาษาไทยเบื้องต้น
          โดยวิเคราะห์ถ้อยคำด้วยโมเดลภาษาไทยที่ฝึกจากข่าวที่ผ่านการตรวจสอบ
          และเทียบกับข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ เพื่อให้ผลมีหลักฐานประกอบเมื่อมี
        </p>
      </section>

      <section aria-labelledby="how-heading" className="pb-[clamp(48px,6vw,96px)]">
        <SectionHeading index="01" id="how-heading" title="ระบบทำงานอย่างไร" className="mb-8" />
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))] gap-x-7 gap-y-8">
          {steps.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-2 border-t border-rule-strong pt-4">
              <span className="font-mono text-sm text-wine">STEP {index + 1}</span>
              <h3 className="text-[1.1875rem] font-semibold">{step.title}</h3>
              <p className="text-base leading-[1.75] text-ink-2">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ml-heading" className="pb-[clamp(48px,6vw,96px)]">
        <SectionHeading index="02" id="ml-heading" title="ภาพรวม Machine Learning" className="mb-8" />
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] border-y border-rule-strong">
          {figures.map((figure) => (
            <div key={figure.label} className="flex flex-col-reverse gap-1 py-6 pr-6">
              <dd
                className={`font-serif text-[clamp(2.5rem,4.4vw,3.75rem)] leading-[1.2] font-semibold ${figure.className ?? ''}`}
              >
                {figure.value}
              </dd>
              <dt className={`text-[0.9375rem] ${figure.labelClass ?? 'text-muted'}`}>
                {figure.label}
              </dt>
            </div>
          ))}
        </dl>

        <div className="mt-6">
          <div className="flex h-3.5" aria-hidden>
            <span className="bg-real" style={{ flex: DATA.real }} />
            <span className="w-0.5 bg-paper" />
            <span className="bg-fake" style={{ flex: DATA.fake }} />
          </div>
          <div className="mt-2 flex justify-between text-sm text-ink-2">
            <span>
              ข่าวจริง <span className="font-mono">{realShare.toFixed(1)}%</span>
            </span>
            <span>
              ข่าวปลอม <span className="font-mono">{(100 - realShare).toFixed(1)}%</span>
            </span>
          </div>
          <p className="mt-3 text-sm text-muted">
            ชุดข้อมูลเดิม {number(DATA.original)} หัวข้อ และหัวข้อใหม่จากศูนย์ต่อต้านข่าวปลอม{' '}
            {number(DATA.afnc)} หัวข้อ · วัดความแม่นยำบนชุดทดสอบ {number(DATA.testSet)}{' '}
            หัวข้อที่โมเดลไม่เคยเห็น
          </p>
        </div>

        <div className="mt-12 grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-x-16 gap-y-8">
          <div className="flex flex-col gap-2.5">
            <h3 className="text-xl font-semibold">{modelName}</h3>
            <p className="text-[1.0625rem] leading-[1.85] text-pretty text-ink-2">
              โมเดลภาษาไทยที่ผ่านการเรียนรู้จากข้อความภาษาไทยจำนวนมาก แล้วนำมาปรับจูนด้วยหัวข้อข่าวจริงและข่าวปลอม
              โมเดลอ่านหัวข้อทั้งประโยคและให้ผลเป็นความน่าจะเป็นของทั้งสองฝั่ง
              ระดับความมั่นใจคือความน่าจะเป็นของฝั่งที่สูงกว่า
            </p>
            <code className="mt-1.5 self-start bg-hover px-3.5 py-2.5 font-mono text-[0.9375rem]">
              มั่นใจสูง ≥ {highConf}% · ยังไม่แน่ชัด &lt; {lowConf}%
            </code>
          </div>
          <div className="flex flex-col gap-2.5">
            <h3 className="text-xl font-semibold">ฐานข้อมูลศูนย์ต่อต้านข่าวปลอม</h3>
            <p className="text-[1.0625rem] leading-[1.85] text-pretty text-ink-2">
              ระบบเทียบหัวข้อกับข่าวที่{' '}
              <a href={AFNC_URL} target="_blank" rel="noreferrer" className="link-wine">
                ศูนย์ต่อต้านข่าวปลอม
                <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" aria-hidden />
              </a>{' '}
              เคยตรวจสอบ ในการทดสอบ เมื่อพบข่าวที่คล้ายกันตั้งแต่ {strong}% ขึ้นไป
              ผลของศูนย์ฯ ตรงกับความจริง 98.4% ซึ่งแม่นยำกว่าโมเดล ระบบจึงใช้ผลนั้นเป็นคำตอบ
            </p>
            <code className="mt-1.5 self-start bg-hover px-3.5 py-2.5 font-mono text-[0.9375rem]">
              ความคล้าย ≥ {strong}% → ใช้ผลของศูนย์ฯ
            </code>
          </div>
        </div>
      </section>

      <section aria-labelledby="limits-heading">
        <SectionHeading index="03" id="limits-heading" title="ข้อจำกัดของระบบ" className="mb-3" />
        <ul className="max-w-[900px]">
          {limits.map((limit, index) => (
            <li
              key={limit}
              className="flex gap-5 border-b border-rule py-[18px] text-[1.0625rem] leading-[1.75]"
            >
              <span className="pt-[3px] font-mono text-sm text-unsure">L{index + 1}</span>
              {limit}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
