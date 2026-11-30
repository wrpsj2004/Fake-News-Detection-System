import { CircleCheck, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ConfidenceLevel, PredictResult } from './types'

export type Tone = 'fake' | 'real' | 'unsure'

export interface Verdict {
  tone: Tone
  icon: LucideIcon
  headline: string
  advice: string
}

export const CONFIDENCE_TEXT: Record<ConfidenceLevel, string> = {
  high: 'ความมั่นใจสูง',
  medium: 'ความมั่นใจปานกลาง',
  low: 'ความมั่นใจต่ำ',
}

export const TONE_STYLES: Record<Tone, { card: string; text: string; soft: string }> = {
  fake: {
    card: 'border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40',
    text: 'text-red-600 dark:text-red-400',
    soft: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
  },
  real: {
    card: 'border-green-200 bg-green-50 dark:border-green-900/60 dark:bg-green-950/40',
    text: 'text-green-600 dark:text-green-400',
    soft: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200',
  },
  unsure: {
    card: 'border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40',
    text: 'text-amber-600 dark:text-amber-400',
    soft: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  },
}

export function getVerdict(result: PredictResult): Verdict {
  if (result.confidence_level === 'low') {
    return {
      tone: 'unsure',
      icon: TriangleAlert,
      headline: `ไม่แน่ใจ (โน้มไปทาง${result.result})`,
      advice: 'โมเดลยังตัดสินไม่ได้ชัดเจน ควรตรวจสอบกับแหล่งข่าวทางการก่อนเชื่อหรือแชร์',
    }
  }
  if (result.result === 'ข่าวปลอม') {
    return {
      tone: 'fake',
      icon: OctagonAlert,
      headline: 'มีแนวโน้มเป็นข่าวปลอม',
      advice:
        'อย่าเพิ่งแชร์ และอย่ากดลิงก์หรือให้ข้อมูลส่วนตัว ตรวจสอบกับหน่วยงานที่ถูกอ้างถึงโดยตรง',
    }
  }
  return {
    tone: 'real',
    icon: CircleCheck,
    headline: 'มีแนวโน้มเป็นข่าวจริง',
    advice: 'หัวข้อมีลักษณะคล้ายข่าวจริง แต่ควรตรวจสอบจากแหล่งข่าวทางการอีกครั้งก่อนแชร์',
  }
}
