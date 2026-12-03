import type { CSSProperties } from 'react'
import type { PredictResult } from '../lib/types'
import { TONE_STYLES, type Tone, type Verdict } from '../lib/verdict'

const STAMP_TILT: Record<Tone, string> = { fake: '-9deg', real: '-5deg', unsure: '-7deg' }

/** ตรายางผลการตัดสิน: จุดเด่นเดียวของหน้า */
function Stamp({ tone, text }: { tone: Tone; text: string }) {
  const style = TONE_STYLES[tone]
  return (
    <div
      aria-hidden
      className={`pointer-events-none inline-block rounded-md border-[3px] p-[3px] mix-blend-multiply motion-safe:animate-stamp dark:mix-blend-screen ${style.border} ${style.text}`}
      style={
        {
          '--stamp-tilt': STAMP_TILT[tone],
          transform: `rotate(${STAMP_TILT[tone]})`,
          filter: 'url(#ink-rough)',
        } as CSSProperties
      }
    >
      <span
        className={`block rounded-[3px] border-[1.5px] px-4 py-0.5 font-display text-[1.9rem] leading-tight font-bold tracking-wide whitespace-nowrap sm:text-[2.2rem] ${style.border}`}
      >
        {text}
      </span>
    </div>
  )
}

export function VerdictCard({ result, verdict }: { result: PredictResult; verdict: Verdict }) {
  const style = TONE_STYLES[verdict.tone]

  return (
    <section aria-live="polite" aria-label="ผลการตรวจ" className="relative px-5 pt-6 pb-7 sm:px-8 sm:pt-8">
      <div className="mb-4 sm:absolute sm:-top-6 sm:right-6 sm:mb-0">
        <Stamp tone={verdict.tone} text={verdict.stamp} />
      </div>

      <blockquote className="m-0 font-display text-[1.35rem] leading-snug font-semibold sm:max-w-[calc(100%-11rem)] sm:text-[1.6rem]">
        “{result.title}”
      </blockquote>

      <h2 className={`mt-5 text-xl font-bold sm:text-2xl ${style.text}`}>{verdict.headline}</h2>
      <p className="text-ink-soft">{verdict.source}</p>

      <p className={`mt-5 border-l-[3px] px-4 py-3 font-medium ${style.border} ${style.wash}`}>
        {verdict.advice}
      </p>
    </section>
  )
}
