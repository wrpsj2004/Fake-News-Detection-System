import type { PredictResult, WordWeight } from './types'

// เก็บไว้ที่ App เพื่อให้ผลล่าสุดยังอยู่เมื่อสลับหน้า
export interface CheckState {
  input: string
  result: PredictResult | null
  /** เวลาที่ได้ผล (เครื่องผู้ใช้) */
  checkedAt: Date | null
  /** id ของรายการในประวัติของเบราว์เซอร์ (lib/history.ts) */
  historyId: number | null
  /** Word importance from /api/explain; arrives after the verdict. */
  explanation: WordWeight[] | null
  explainError: string | null
}

export const EMPTY_CHECK: CheckState = {
  input: '',
  result: null,
  checkedAt: null,
  historyId: null,
  explanation: null,
  explainError: null,
}
