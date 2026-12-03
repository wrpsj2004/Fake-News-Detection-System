import type { ConfidenceLevel, FactCheck, FactCheckVerdict, PredictResult } from './types'

export type Tone = 'fake' | 'real' | 'unsure'

export interface Verdict {
  tone: Tone
  /** คำบนตรายาง */
  stamp: string
  headline: string
  /** บอกว่าผลมาจากไหน เป็นภาษาที่คนทั่วไปเข้าใจ */
  source: string
  advice: string
  /** ข่าวที่ AFNC เคยตรวจและคล้ายมากพอจะใช้ตัดสินแทนโมเดล */
  factCheck?: FactCheck
}

const CONFIDENCE_TEXT: Record<ConfidenceLevel, string> = {
  high: 'ระบบค่อนข้างมั่นใจ',
  medium: 'ระบบมั่นใจปานกลาง',
  low: 'ระบบยังไม่มั่นใจ',
}

export const TONE_STYLES: Record<Tone, { text: string; border: string; wash: string; bar: string }> = {
  fake: { text: 'text-fake', border: 'border-fake', wash: 'bg-fake-wash', bar: 'bg-fake' },
  real: { text: 'text-real', border: 'border-real', wash: 'bg-real-wash', bar: 'bg-real' },
  unsure: { text: 'text-unsure', border: 'border-unsure', wash: 'bg-unsure-wash', bar: 'bg-unsure' },
}

export const FACT_CHECK_TONE: Record<FactCheckVerdict, Tone> = {
  ข่าวปลอม: 'fake',
  ข่าวบิดเบือน: 'unsure',
  ข่าวจริง: 'real',
}

const DONT_SHARE = 'อย่าเพิ่งแชร์ และอย่ากดลิงก์หรือให้ข้อมูลส่วนตัว'

/**
 * ผลที่แสดงให้ผู้ใช้เห็นเป็นคำตอบเดียว
 * ถ้า AFNC เคยตรวจข่าวที่คล้ายกันมาก (>= strongSimilarity) ใช้ผลของ AFNC
 * เพราะในการทดสอบ ผลของ AFNC ตรงกับความจริง 98.4% มากกว่าโมเดลที่ได้ประมาณ 90%
 */
export function getVerdict(result: PredictResult, strongSimilarity: number): Verdict {
  const match = result.similar[0]
  if (match && match.similarity >= strongSimilarity) {
    const tone = FACT_CHECK_TONE[match.verdict]
    return {
      tone,
      stamp: match.verdict,
      headline: `ศูนย์ต่อต้านข่าวปลอมเคยตรวจแล้วว่าเป็น${match.verdict}`,
      source: 'พบข่าวที่คล้ายกันมากซึ่งศูนย์ต่อต้านข่าวปลอมตรวจสอบไว้แล้ว',
      advice:
        tone === 'real'
          ? 'อ่านผลตรวจด้านล่างเพื่อดูว่าเป็นเรื่องเดียวกันหรือไม่ ก่อนแชร์ต่อ'
          : `${DONT_SHARE} อ่านผลตรวจด้านล่างเพื่อดูข้อเท็จจริง`,
      factCheck: match,
    }
  }

  const source = `${CONFIDENCE_TEXT[result.confidence_level]} ประเมินจากลักษณะของหัวข้อข่าว`

  if (result.confidence_level === 'low') {
    return {
      tone: 'unsure',
      stamp: 'ยังไม่แน่ชัด',
      headline: 'ยังบอกไม่ได้ว่าจริงหรือปลอม',
      source,
      advice: 'ตรวจสอบกับแหล่งข่าวทางการหรือหน่วยงานที่ถูกอ้างถึงก่อนเชื่อหรือแชร์',
    }
  }
  if (result.result === 'ข่าวปลอม') {
    return {
      tone: 'fake',
      stamp: 'ข่าวปลอม',
      headline: 'มีแนวโน้มเป็นข่าวปลอม',
      source,
      advice: `${DONT_SHARE} ตรวจสอบกับหน่วยงานที่ถูกอ้างถึงโดยตรง`,
    }
  }
  return {
    tone: 'real',
    stamp: 'ข่าวจริง',
    headline: 'มีแนวโน้มเป็นข่าวจริง',
    source,
    advice: 'ถ้าจะแชร์ต่อ ดูให้แน่ใจว่าข่าวมาจากสำนักข่าวหรือหน่วยงานทางการ',
  }
}
