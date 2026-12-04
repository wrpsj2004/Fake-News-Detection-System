import type { FactCheck, HistoryItem, ModelInfo, PredictResult } from './types'
import { confidenceLevel, getVerdict, type Verdict } from './verdict'

// ประวัติของผู้ใช้แต่ละคนเก็บในเบราว์เซอร์ของเขาเอง
// (ประวัติรวมบนเซิร์ฟเวอร์เปิดให้เฉพาะเจ้าของระบบ ดู require_admin ใน api.py)
const KEY = 'tfn_history_v1'
const MAX_ITEMS = 200

/** รายการในประวัติ เก็บผลเทียบ AFNC ไว้ด้วย เพื่อให้รายงานย้อนหลังแสดงหลักฐานได้ */
export interface StoredCheck extends HistoryItem {
  similar: FactCheck[]
  evidence_conflict: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')

/** รูปแบบเดียวกับ created_at ของ SQLite: "YYYY-MM-DD HH:MM:SS" เวลาท้องถิ่น */
function timestamp(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

function isStoredCheck(value: unknown): value is StoredCheck {
  const item = value as StoredCheck
  return (
    typeof item === 'object' &&
    item !== null &&
    typeof item.id === 'number' &&
    typeof item.title === 'string' &&
    (item.result === 'ข่าวจริง' || item.result === 'ข่าวปลอม') &&
    typeof item.confidence === 'number' &&
    typeof item.fake_probability === 'number' &&
    typeof item.real_probability === 'number' &&
    typeof item.created_at === 'string'
  )
}

/** รายการล่าสุดก่อน */
export function loadHistory(): StoredCheck[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isStoredCheck).map((item) => ({
      ...item,
      similar: Array.isArray(item.similar) ? item.similar : [],
      evidence_conflict: Boolean(item.evidence_conflict),
    }))
  } catch {
    return []
  }
}

function save(items: StoredCheck[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX_ITEMS)))
  } catch {
    // พื้นที่เต็มหรือปิด storage ไว้: ใช้งานต่อได้ แค่ไม่มีประวัติ
  }
}

export function addCheck(result: PredictResult, at: Date): StoredCheck {
  const items = loadHistory()
  const entry: StoredCheck = {
    id: items.reduce((max, item) => Math.max(max, item.id), 0) + 1,
    title: result.title,
    result: result.result,
    confidence: result.confidence,
    fake_probability: result.fake_probability,
    real_probability: result.real_probability,
    created_at: timestamp(at),
    similar: result.similar,
    evidence_conflict: result.evidence_conflict,
  }
  save([entry, ...items])
  return entry
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ไม่มีอะไรต้องทำ
  }
}

/**
 * ผลที่แสดงของรายการในประวัติ ใช้กฎเดียวกับหน้ารายงาน
 * (ความมั่นใจต่ำ = ยังไม่แน่ชัด, ข่าวที่ AFNC ตรวจแล้วและคล้ายมาก = ผลของ AFNC)
 */
export function storedVerdict(item: StoredCheck, info: ModelInfo | null): Verdict {
  return getVerdict(
    {
      result: item.result,
      confidence: item.confidence,
      confidence_level: confidenceLevel(item.confidence, info),
      similar: item.similar,
    },
    info?.strong_similarity ?? 0.5,
  )
}
