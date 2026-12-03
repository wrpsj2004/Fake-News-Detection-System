import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { TONE_STYLES, type Tone } from '../lib/verdict'

/** แผ่นกระดาษ: พื้นผิวหลักของเนื้อหา */
export function Sheet({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-md border border-rule bg-sheet shadow-[0_18px_30px_-26px_rgb(30_39_86/0.55)] ${className}`}
    >
      {children}
    </div>
  )
}

export function ErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 border-l-[3px] border-fake bg-fake-wash px-4 py-3 text-[0.95rem]"
    >
      <CircleAlert className="mt-1 size-4 shrink-0 text-fake" aria-hidden />
      <span>{message}</span>
    </div>
  )
}

export function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-8 max-w-[34rem]">
      <h1 className="text-[2rem] font-bold tracking-tight sm:text-[2.5rem]">{title}</h1>
      {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
    </header>
  )
}

/** ตรายางขนาดเล็ก ใช้บอกผลการตรวจของ AFNC และผลในประวัติ */
export function MiniStamp({ tone, children }: { tone: Tone; children: ReactNode }) {
  const style = TONE_STYLES[tone]
  return (
    <span
      className={`inline-block -rotate-2 rounded-[3px] border-[1.5px] px-1.5 font-display text-[0.85rem] leading-5 font-semibold whitespace-nowrap ${style.border} ${style.text}`}
    >
      {children}
    </span>
  )
}

/** ฟิลเตอร์ขอบหมึกไม่เรียบของตรายาง ใส่ครั้งเดียวที่ App */
export function InkFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id="ink-rough" x="-5%" y="-10%" width="110%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" result="rough" />
        <feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="3" seed="11" result="grain" />
        <feColorMatrix
          in="grain"
          type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -4.2 0 0 0 3.25"
          result="holes"
        />
        <feComposite in="rough" in2="holes" operator="in" />
      </filter>
    </svg>
  )
}
