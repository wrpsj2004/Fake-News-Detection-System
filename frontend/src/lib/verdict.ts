import type { ConfidenceLevel, FactCheck, FactCheckVerdict, Label, ModelInfo } from './types'

export type Tone = 'fake' | 'real' | 'unsure'

/** สิ่งที่ต้องรู้เพื่อสรุปผล ใช้ได้ทั้งผลตรวจล่าสุดและรายการจากประวัติ */
export interface VerdictInput {
  result: Label
  confidence: number
  confidence_level: ConfidenceLevel
  similar: FactCheck[]
}

export interface Verdict {
  tone: Tone
  /** ป้ายผลลัพธ์ เช่น "ข่าวปลอม" */
  stamp: string
  /** สรุปหนึ่งประโยค */
  headline: string
  /** ที่มาของผล: ฐานข้อมูล AFNC หรือโมเดล */
  sourceLabel: string
  explanation: string
  steps: string[]
  /** ข่าวที่ AFNC เคยตรวจและคล้ายมากพอจะใช้ตัดสินแทนโมเดล */
  factCheck?: FactCheck
}

export const TONE_STYLES: Record<
  Tone,
  { text: string; bg: string; tint: string; border: string; hex: string }
> = {
  real: {
    text: 'text-real',
    bg: 'bg-real',
    tint: 'bg-real-tint',
    border: 'border-real',
    hex: 'var(--real)',
  },
  fake: {
    text: 'text-fake',
    bg: 'bg-fake',
    tint: 'bg-fake-tint',
    border: 'border-fake',
    hex: 'var(--fake)',
  },
  unsure: {
    text: 'text-unsure',
    bg: 'bg-unsure',
    tint: 'bg-unsure-tint',
    border: 'border-unsure',
    hex: 'var(--unsure)',
  },
}

export const FACT_CHECK_TONE: Record<FactCheckVerdict, Tone> = {
  ข่าวปลอม: 'fake',
  ข่าวบิดเบือน: 'unsure',
  ข่าวจริง: 'real',
}

export const LEVEL_LABEL: Record<ConfidenceLevel, string> = {
  high: 'ความมั่นใจสูง',
  medium: 'ความมั่นใจปานกลาง',
  low: 'ความมั่นใจต่ำ',
}

/** ช่วงไม่ชัดเจนบนสเกลข่าวปลอม 0–100 ตามเกณฑ์ความมั่นใจต่ำของโมเดล */
export function unsureBand(lowConfidence = 70): [number, number] {
  const low = Math.min(99, Math.max(50, lowConfidence))
  return [100 - low, low]
}

const DEFAULT_LOW = 70
const DEFAULT_HIGH = 90

/** รายการในประวัติไม่มีระดับความมั่นใจ จึงคำนวณจากเกณฑ์เดียวกับ predictor.py */
export function confidenceLevel(confidence: number, info: ModelInfo | null): ConfidenceLevel {
  if (confidence >= (info?.high_confidence ?? DEFAULT_HIGH)) return 'high'
  if (confidence >= (info?.low_confidence ?? DEFAULT_LOW)) return 'medium'
  return 'low'
}

const FAKE_STEPS = [
  'ยังไม่ควรแชร์ต่อจนกว่าจะตรวจสอบได้',
  'ค้นหาข่าวเดียวกันจากสำนักข่าวหลักหรือเว็บไซต์ของหน่วยงานที่ถูกอ้างถึง',
  'หากมีลิงก์หรือการขอข้อมูลส่วนตัว อย่ากดหรือกรอกข้อมูล',
]

const REAL_STEPS = [
  'ตรวจสอบวันที่เผยแพร่ ว่าไม่ใช่ข่าวเก่าที่ถูกนำมาแชร์ซ้ำ',
  'อ่านข่าวฉบับเต็มจากแหล่งต้นทาง',
  'เปรียบเทียบกับสำนักข่าวอื่นอย่างน้อยหนึ่งแห่ง',
]

const UNSURE_STEPS = [
  'ยังไม่ควรเชื่อหรือแชร์ต่อจนกว่าจะยืนยันได้',
  'ตรวจสอบกับเว็บไซต์หรือเพจทางการของหน่วยงานที่ถูกอ้างถึง',
  'ค้นหาเพิ่มเติมที่เว็บไซต์ศูนย์ต่อต้านข่าวปลอม',
]

/**
 * ผลที่แสดงให้ผู้ใช้เห็นเป็นคำตอบเดียว
 * ถ้า AFNC เคยตรวจข่าวที่คล้ายกันมาก (>= strongSimilarity) ใช้ผลของ AFNC
 * เพราะในการทดสอบ ผลของ AFNC ตรงกับความจริง 98.4% มากกว่าโมเดลที่ได้ประมาณ 90%
 */
export function getVerdict(input: VerdictInput, strongSimilarity: number): Verdict {
  const match = input.similar[0]
  if (match && match.similarity >= strongSimilarity) {
    const tone = FACT_CHECK_TONE[match.verdict]
    const similarity = Math.round(match.similarity * 100)
    return {
      tone,
      stamp: match.verdict,
      headline: `ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบข่าวนี้แล้วว่าเป็น${match.verdict}`,
      sourceLabel: `ตรงกับข่าวที่ AFNC ตรวจแล้ว ${similarity}%`,
      explanation: `หัวข้อนี้คล้ายกับข่าวที่ศูนย์ต่อต้านข่าวปลอม (AFNC) เคยตรวจสอบไว้ ${similarity}% ระบบจึงใช้ผลตรวจของศูนย์ฯ เป็นคำตอบแทนการวิเคราะห์ถ้อยคำ เพราะในการทดสอบ ผลตรวจที่คล้ายระดับนี้ตรงกับความจริงมากกว่าโมเดล`,
      steps:
        tone === 'real'
          ? [
              'อ่านรายงานของศูนย์ฯ และตรวจว่ารายละเอียดตรงกับข่าวที่ได้รับ',
              'ตรวจสอบวันที่เผยแพร่ ว่าไม่ใช่ข่าวเก่าที่ถูกนำมาแชร์ซ้ำ',
              'อ่านข่าวฉบับเต็มจากแหล่งต้นทาง',
            ]
          : [
              'ไม่ควรแชร์ต่อ',
              'อ่านข้อเท็จจริงจากรายงานของศูนย์ต่อต้านข่าวปลอม',
              'หากมีลิงก์หรือการขอข้อมูลส่วนตัว อย่ากดหรือกรอกข้อมูล',
            ],
      factCheck: match,
    }
  }

  const sourceLabel = `ความมั่นใจ ${input.confidence.toFixed(1)}% · ${LEVEL_LABEL[input.confidence_level]}`

  if (input.confidence_level === 'low') {
    const leaning = input.result === 'ข่าวปลอม' ? 'ข่าวปลอม' : 'ข่าวจริง'
    return {
      tone: 'unsure',
      stamp: 'ยังไม่แน่ชัด',
      headline: 'ยังสรุปไม่ได้ชัดเจนว่าเป็นข่าวจริงหรือข่าวปลอม',
      sourceLabel,
      explanation: `โมเดลเอนไปทาง${leaning}เล็กน้อย แต่ความน่าจะเป็นอยู่ใกล้เส้นแบ่ง ผลนี้จึงยังสรุปไม่ได้ และไม่ควรใช้ตัดสินแทนการตรวจสอบจากแหล่งข่าวโดยตรง`,
      steps: UNSURE_STEPS,
    }
  }

  const tail =
    input.confidence_level === 'high'
      ? ' โมเดลจึงประเมินด้วยความมั่นใจสูง'
      : ' อย่างไรก็ตาม ความน่าจะเป็นยังไม่สูงมาก ควรตรวจสอบเพิ่มเติม'

  if (input.result === 'ข่าวปลอม') {
    return {
      tone: 'fake',
      stamp: 'ข่าวปลอม',
      headline: 'ข้อความมีแนวโน้มเป็นข่าวปลอม ตามการประเมินของโมเดล',
      sourceLabel,
      explanation:
        'หัวข้อนี้มีรูปแบบการใช้คำใกล้เคียงกับข่าวปลอมในชุดข้อมูลที่ใช้ฝึกโมเดล ข่าวปลอมมักใช้ถ้อยคำเร่งเร้าให้รีบเชื่อหรือรีบแชร์ กล่าวอ้างผลลัพธ์แบบเด็ดขาด หรือเสนอผลประโยชน์เกินจริง' +
        tail,
      steps: FAKE_STEPS,
    }
  }
  return {
    tone: 'real',
    stamp: 'ข่าวจริง',
    headline: 'ข้อความมีแนวโน้มเป็นข่าวจริง ตามการประเมินของโมเดล',
    sourceLabel,
    explanation:
      'หัวข้อนี้มีรูปแบบการใช้คำใกล้เคียงกับข่าวจริงในชุดข้อมูลที่ใช้ฝึกโมเดล ข่าวจริงมักใช้ภาษาเชิงรายงาน อ้างอิงหน่วยงานหรือบุคคลที่ระบุตัวตนได้ และระบุตัวเลขหรือวันเวลาชัดเจน' +
      tail,
    steps: REAL_STEPS,
  }
}
