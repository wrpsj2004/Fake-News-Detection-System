import { ExternalLink } from 'lucide-react'
import { formatDay } from '../lib/format'
import type { FactCheck } from '../lib/types'
import { FACT_CHECK_TONE } from '../lib/verdict'
import { ToneChip } from './ui'

export const AFNC_URL = 'https://www.antifakenewscenter.com/'

interface Props {
  matches: FactCheck[]
  /** true เมื่อข่าวแรกคล้ายมากพอที่ใช้เป็นคำตอบ (ดู getVerdict) */
  strong: boolean
}

export function SimilarFactChecks({ matches, strong }: Props) {
  return (
    <section aria-labelledby="evidence-heading">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="evidence-heading" className="text-[1.0625rem] font-semibold">
          {strong
            ? 'ข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ'
            : 'ข่าวใกล้เคียงที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ'}
        </h2>
        {matches.length > 0 && (
          <span className="font-mono text-sm text-muted">{matches.length} รายการ</span>
        )}
      </div>

      {matches.length === 0 ? (
        <p className="border-y border-rule py-4 text-base leading-[1.75] text-ink-2">
          ไม่พบหัวข้อที่คล้ายกันในฐานข้อมูล หากเป็นข่าวสำคัญ ค้นหาเพิ่มเติมได้ที่{' '}
          <a href={AFNC_URL} target="_blank" rel="noreferrer" className="link-wine">
            เว็บไซต์ศูนย์ต่อต้านข่าวปลอม
            <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" aria-hidden />
          </a>
        </p>
      ) : (
        <>
          {!strong && (
            <p className="mb-3 text-[0.9375rem] text-muted">
              หัวข้อคล้ายกันระดับหนึ่ง ใช้ประกอบการพิจารณา ไม่ใช่คำตอบของข่าวนี้โดยตรง
            </p>
          )}
          <ol className="border-t border-ink">
            {matches.map((match) => (
              <li
                key={match.link}
                className="flex flex-col gap-3 border-b border-rule py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
                    <ToneChip tone={FACT_CHECK_TONE[match.verdict]}>{match.verdict}</ToneChip>
                    <span className="font-mono">คล้าย {Math.round(match.similarity * 100)}%</span>
                    {match.date && (
                      <time dateTime={match.date}>ตรวจเมื่อ {formatDay(match.date)}</time>
                    )}
                  </div>
                  <p className="mt-2 font-serif text-[1.0625rem] leading-[1.75] font-medium break-words">
                    {match.title}
                  </p>
                </div>
                <a
                  href={match.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 self-start text-[0.9375rem] font-semibold text-wine transition-colors hover:text-fake"
                >
                  อ่านข้อเท็จจริง
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}
