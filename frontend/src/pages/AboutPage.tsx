import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { PageHeading } from '../components/ui'

// สิ่งที่เกิดขึ้นตามลำดับเมื่อกดตรวจข่าว
const STEPS = [
  {
    title: 'ค้นข่าวที่เคยตรวจแล้ว',
    text: 'เทียบกับข่าวกว่า 13,000 เรื่องที่ศูนย์ต่อต้านข่าวปลอมตรวจข้อเท็จจริงไว้แล้ว ถ้าพบข่าวที่คล้ายกันมาก จะใช้ผลของศูนย์ฯ เป็นคำตอบ',
  },
  {
    title: 'อ่านลักษณะของหัวข้อข่าว',
    text: 'ถ้ายังไม่เคยมีใครตรวจ ระบบจะดูถ้อยคำในหัวข้อ ว่าคล้ายข่าวจริงหรือข่าวปลอมที่เคยเห็นมามากกว่ากัน',
  },
  {
    title: 'บอกผลและสิ่งที่ควรทำ',
    text: 'แสดงว่ามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม พร้อมคำแนะนำ และลิงก์ไปอ่านข้อเท็จจริง',
  },
]

const AFNC_URL = 'https://www.antifakenewscenter.com/'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-3 text-[1.4rem] font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export function AboutPage() {
  return (
    <>
      <PageHeading
        title="ระบบนี้ตรวจข่าวอย่างไร"
        subtitle="ช่วยดูเบื้องต้นว่าหัวข้อข่าวที่ได้รับต่อกันมามีแนวโน้มเป็นข่าวจริงหรือข่าวปลอม"
      />

      <ol className="border-t border-rule">
        {STEPS.map((step, index) => (
          <li key={step.title} className="grid grid-cols-[2.5rem_1fr] border-b border-rule py-4">
            <span className="font-display text-[1.4rem] leading-tight font-bold text-ink-soft">
              {index + 1}
            </span>
            <div>
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="text-ink-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <Section title="แม่นยำแค่ไหน">
        <p>
          จากการทดสอบกับข่าวที่ระบบไม่เคยเห็นมาก่อน ระบบตอบถูกประมาณ <b>9 ใน 10 ข่าว</b>{' '}
          และเมื่อพบข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจและคล้ายกันมาก ผลตรงกับความจริงเกือบทุกครั้ง
        </p>
      </Section>

      <Section title="ข้อควรรู้">
        <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-soft">
          <li>ระบบดูจากถ้อยคำในหัวข้อข่าว ไม่ได้ตรวจว่าเรื่องนั้นเกิดขึ้นจริงหรือไม่</li>
          <li>ข่าวจริงที่ใช้ถ้อยคำคล้ายข่าวปลอม เช่น ข่าวสินเชื่อหรือแจกเงิน อาจถูกบอกว่าเป็นข่าวปลอม</li>
          <li>ข่าวเรื่องใหม่ที่ยังไม่เคยมีใครตรวจ อาจได้ผลคลาดเคลื่อนมากกว่าปกติ</li>
        </ul>
      </Section>

      <Section title="ถ้ายังไม่แน่ใจ">
        <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-soft">
          <li>ตรวจกับหน่วยงานที่ข่าวอ้างถึงโดยตรง เช่น เว็บไซต์หรือเพจทางการของธนาคารหรือกระทรวง</li>
          <li>
            ค้นหาที่{' '}
            <a href={AFNC_URL} target="_blank" rel="noreferrer" className="link-ink inline-flex items-center gap-1">
              ศูนย์ต่อต้านข่าวปลอม
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </li>
          <li>อย่ากดลิงก์ อย่าโอนเงิน และอย่าให้ข้อมูลส่วนตัวจากข่าวที่ยังไม่แน่ใจ</li>
        </ul>
      </Section>
    </>
  )
}
