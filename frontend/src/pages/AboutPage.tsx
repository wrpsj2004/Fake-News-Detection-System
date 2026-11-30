import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { Card, PageHeading } from '../components/ui'
import { number, percent } from '../lib/format'

const STEPS = [
  {
    title: 'วิเคราะห์ด้วย AI',
    text: 'WangchanBERTa อ่านหัวข้อทั้งประโยค แล้วประเมินความน่าจะเป็นว่าเป็นข่าวจริงหรือข่าวปลอม',
  },
  {
    title: 'ค้นหาหลักฐาน',
    text: 'เทียบกับข่าวกว่า 13,000 หัวข้อที่ศูนย์ต่อต้านข่าวปลอมตรวจสอบแล้ว พร้อมลิงก์ไปยังผลการตรวจสอบ',
  },
  {
    title: 'อธิบายเหตุผล',
    text: 'ไฮไลต์คำที่มีผลต่อการตัดสินของโมเดลมากที่สุด ด้วยวิธี SHAP',
  },
]

// reports/wangchanberta_v2_results.csv
const ACCURACY = [
  { name: 'ข่าวใหม่จาก AFNC (2563–2569)', samples: 1438, accuracy: 89.15 },
  { name: 'ชุดข้อมูลเดิม', samples: 1148, accuracy: 91.29 },
  { name: 'รวมทั้งหมด', samples: 2586, accuracy: 90.10 },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export function AboutPage() {
  return (
    <>
      <PageHeading
        title="เกี่ยวกับระบบ"
        subtitle="ระบบจำแนกหัวข้อข่าวภาษาไทยด้วยโมเดลภาษา WangchanBERTa"
      />

      <Section title="ระบบนี้ทำงานอย่างไร">
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full !p-4">
                <p className="text-sm font-bold text-blue-600 dark:text-blue-400">ขั้นที่ {index + 1}</p>
                <p className="mt-1 font-semibold">{step.title}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{step.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="ความแม่นยำของโมเดล">
        <Card className="!p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-3 font-medium">ชุดทดสอบ</th>
                <th className="px-4 py-3 text-right font-medium">จำนวนข่าว</th>
                <th className="w-2/5 px-4 py-3 font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {ACCURACY.map((row) => (
                <tr key={row.name} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="px-4 py-3">{row.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{number(row.samples)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-blue-600" style={{ width: `${row.accuracy}%` }} />
                      </div>
                      <span className="w-14 text-right font-semibold tabular-nums">{percent(row.accuracy, 2)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <p className="mt-2 text-sm text-slate-500">
          ทดสอบกับหัวข้อข่าวที่โมเดลไม่เคยเห็นระหว่างการเทรน โดยตัดคำตัดสินในหัวข้อ (เช่น “ข่าวปลอม
          อย่าแชร์!”) ออกแล้ว เพื่อไม่ให้โมเดลอ่านคำตอบจากหัวข้อ เทียบกับ TF-IDF + Logistic
          Regression ที่ได้ 88.07% บนชุดข้อมูลเดิม
        </p>
      </Section>

      <Section title="ข้อมูลที่ใช้">
        <ul className="list-disc space-y-1.5 pl-5 text-slate-700 dark:text-slate-300">
          <li>
            หัวข้อข่าวที่ผ่านการตรวจสอบข้อเท็จจริงแล้วจาก{' '}
            <a
              href="https://www.antifakenewscenter.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-blue-600 hover:underline dark:text-blue-400"
            >
              ศูนย์ต่อต้านข่าวปลอม
              <ExternalLink className="size-3.5" aria-hidden />
            </a>{' '}
            รวมประมาณ 13,000 หัวข้อ
          </li>
          <li>ตัดหัวข้อที่ซ้ำหรือเกือบซ้ำกันออก เพื่อไม่ให้ข้อมูลทดสอบรั่วไปอยู่ในข้อมูลเทรน</li>
        </ul>
      </Section>

      <Section title="ข้อจำกัด">
        <ul className="list-disc space-y-1.5 pl-5 text-slate-700 dark:text-slate-300">
          <li>
            โมเดลประเมินจาก <b>รูปแบบของหัวข้อข่าว</b> ไม่ได้ค้นหาหรือยืนยันข้อเท็จจริงจากแหล่งข่าว
          </li>
          <li>ข่าวจริงที่ใช้ถ้อยคำคล้ายข่าวปลอม เช่น ข่าวสินเชื่อหรือแจกเงิน อาจถูกทายผิด</li>
          <li>ข่าวในหัวข้อใหม่ที่ไม่เคยมีในข้อมูลเทรนอาจแม่นยำน้อยกว่าที่วัดได้</li>
        </ul>
      </Section>
    </>
  )
}
