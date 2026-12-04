import type { ReactNode } from 'react'
import { AlertTriangle, Check, CircleAlert, X } from 'lucide-react'
import { TONE_STYLES, unsureBand, type Tone } from '../lib/verdict'

/** โลโก้: แว่นขยายบนสี่เหลี่ยมสีไวน์ */
export function LogoMark({ size = 32, tone = 'var(--wine)' }: { size?: number; tone?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0">
      <rect width="32" height="32" fill={tone} />
      <circle cx="16" cy="16" r="6" fill="none" stroke="#FBFAF7" strokeWidth="2" />
      <circle cx="22" cy="22" r="3" fill="#FBFAF7" />
    </svg>
  )
}

/** หัวข้อส่วน: เลขลำดับ + หัวข้อ serif + คำอธิบายชิดขวา บนเส้นหนา */
export function SectionHeading({
  index,
  title,
  aside,
  id,
  className = 'mb-7',
}: {
  index: string
  title: string
  aside?: ReactNode
  id?: string
  className?: string
}) {
  return (
    <div
      className={`flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t-2 border-ink pt-4 ${className}`}
    >
      <span className="font-mono text-sm text-muted">{index}</span>
      <h2
        id={id}
        className="font-serif text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.3] font-semibold"
      >
        {title}
      </h2>
      {aside && <span className="ml-auto text-[0.9375rem] text-muted">{aside}</span>}
    </div>
  )
}

export function ErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 bg-fake-tint px-4 py-3 text-[0.9375rem] text-fake"
    >
      <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  )
}

/** แถบหมายเหตุสีอำพัน */
export function Notice({ children, large = false }: { children: ReactNode; large?: boolean }) {
  return (
    <div
      role="note"
      className={`flex gap-3 bg-unsure-tint text-unsure-ink ${
        large ? 'px-[18px] py-4 text-base' : 'px-4 py-3.5 text-[0.9375rem]'
      } leading-[1.7]`}
    >
      <AlertTriangle className="mt-1 size-[18px] shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}

const TONE_ICON: Record<Tone, typeof Check> = {
  real: Check,
  fake: X,
  unsure: AlertTriangle,
}

/** สี่เหลี่ยมสีผลลัพธ์พร้อมไอคอน */
export function VerdictMark({ tone, size = 44 }: { tone: Tone; size?: number }) {
  const Icon = TONE_ICON[tone]
  return (
    <span
      className={`grid shrink-0 place-items-center text-card ${TONE_STYLES[tone].bg}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Icon className="size-[22px]" strokeWidth={2.4} />
    </span>
  )
}

/** ป้ายผลลัพธ์ขนาดเล็ก (ใช้ในตารางและรายการ) */
export function ToneChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  const style = TONE_STYLES[tone]
  return (
    <span
      className={`inline-flex items-center gap-2 px-2.5 py-1 text-[0.9375rem] font-medium whitespace-nowrap ${style.tint} ${style.text}`}
    >
      <span className={`size-2 shrink-0 ${style.bg}`} aria-hidden />
      {children}
    </span>
  )
}

const TICKS =
  'repeating-linear-gradient(to right, var(--tick) 0 1px, transparent 1px 10%)'

/** แถบสามช่วง: แนวโน้มข่าวจริง · ไม่ชัดเจน · แนวโน้มข่าวปลอม พร้อมขีดทุก 10% */
export function ScaleBands({
  lowConfidence,
  height = 10,
  tickHeight = 6,
  faded = false,
}: {
  lowConfidence?: number
  height?: number
  tickHeight?: number
  faded?: boolean
}) {
  const [from, to] = unsureBand(lowConfidence)
  return (
    <div aria-hidden>
      <div className="flex" style={{ height, opacity: faded ? 0.55 : 1 }}>
        <span className="bg-real-band" style={{ flex: from }} />
        <span className="bg-unsure-band" style={{ flex: to - from }} />
        <span className="bg-fake-band" style={{ flex: 100 - to }} />
      </div>
      <div
        className="border-r border-tick"
        style={{ height: tickHeight, background: TICKS, opacity: faded ? 0.8 : 1 }}
      />
    </div>
  )
}

/** สเกลความน่าจะเป็นข่าวปลอม พร้อมเข็มชี้ตำแหน่ง */
export function ProbabilityScale({
  fake,
  lowConfidence,
  size = 'sm',
  needleLabel,
}: {
  /** ความน่าจะเป็นข่าวปลอม 0–100 */
  fake: number
  lowConfidence?: number
  size?: 'sm' | 'lg'
  needleLabel: string
}) {
  const pos = Math.max(0, Math.min(100, fake))
  const shift = pos < 12 ? '0%' : pos > 88 ? '-100%' : '-50%'
  const large = size === 'lg'

  return (
    <div
      className={`relative ${large ? 'pt-10' : 'pt-8'}`}
      role="img"
      aria-label={`${needleLabel} บนสเกล 0 ถึง 100 เปอร์เซ็นต์`}
    >
      <span
        className={`absolute top-0 bg-ink font-mono font-medium whitespace-nowrap text-card transition-[left] duration-500 ease-out ${
          large ? 'px-2 py-[3px] text-sm' : 'px-[7px] py-0.5 text-[0.8125rem]'
        }`}
        style={{ left: `${pos}%`, transform: `translateX(${shift})` }}
      >
        {needleLabel}
      </span>
      <span
        className={`absolute -ml-px w-0.5 bg-ink transition-[left] duration-500 ease-out ${
          large ? 'top-[30px] h-[34px]' : 'top-6 h-6'
        }`}
        style={{ left: `${pos}%` }}
      />
      <ScaleBands
        lowConfidence={lowConfidence}
        height={large ? 18 : 10}
        tickHeight={large ? 8 : 6}
      />
      {!large && (
        <div className="mt-1.5 flex justify-between font-mono text-xs text-muted">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>
      )}
    </div>
  )
}
