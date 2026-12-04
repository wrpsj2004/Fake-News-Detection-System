import type { HistoryItem } from './types'

export const number = (value: number) => value.toLocaleString('th-TH')

export const pct = (value: number, digits = 1) => `${value.toFixed(digits)}%`

/** รหัสรายงานจาก id ในฐานข้อมูล เช่น TFN-0042 */
export const reportId = (id: number) => `TFN-${String(id).padStart(4, '0')}`

const fullDayFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'full' })

/** เช่น "วันพฤหัสบดีที่ 3 ธันวาคม พ.ศ. 2569" */
export const todayLine = (date = new Date()) => fullDayFormat.format(date)

/** ปี พ.ศ. */
export const buddhistYear = (date = new Date()) => date.getFullYear() + 543

const dateFormat = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

// created_at จาก SQLite เป็นเวลาท้องถิ่นรูปแบบ "YYYY-MM-DD HH:MM:SS"
export function parseCreatedAt(createdAt: string): Date | null {
  const date = new Date(createdAt.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value: string | Date): string {
  const date = typeof value === 'string' ? parseCreatedAt(value) : value
  return date ? dateFormat.format(date) : String(value)
}

const dayFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' })

// วันที่ "YYYY-MM-DD" ของโพสต์ AFNC
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00`)
  return Number.isNaN(date.getTime()) ? day : dayFormat.format(date)
}

function csvCell(value: string | number): string {
  let text = String(value)
  // กันไม่ให้ Excel ตีความหัวข้อข่าวเป็นสูตร
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

/** shownLabel: ผลที่หน้าเว็บแสดง (อาจเป็น "ยังไม่แน่ชัด" หรือผลของ AFNC) */
export function downloadHistoryCsv(
  items: HistoryItem[],
  shownLabel: (item: HistoryItem) => string = (item) => item.result,
): void {
  const header = [
    'ID',
    'หัวข้อข่าว',
    'ผลที่แสดง',
    'ผลจากโมเดล',
    'ความมั่นใจ (%)',
    'ข่าวปลอม (%)',
    'ข่าวจริง (%)',
    'วันที่ตรวจสอบ',
  ]
  const rows = items.map((item) => [
    item.id,
    item.title,
    shownLabel(item),
    item.result,
    item.confidence.toFixed(2),
    item.fake_probability.toFixed(2),
    item.real_probability.toFixed(2),
    item.created_at,
  ])
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')

  // BOM เพื่อให้ Excel อ่านภาษาไทยได้ถูกต้อง
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'fake_news_history.csv'
  link.click()
  URL.revokeObjectURL(url)
}
