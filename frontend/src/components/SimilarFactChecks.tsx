import { ExternalLink } from 'lucide-react'
import { formatDay } from '../lib/format'
import type { FactCheck } from '../lib/types'
import { FACT_CHECK_TONE } from '../lib/verdict'
import { MiniStamp } from './ui'

const AFNC_URL = 'https://www.antifakenewscenter.com/'

interface Props {
  matches: FactCheck[]
  /** true เมื่อข่าวแรกคล้ายมากพอที่ใช้เป็นคำตอบ (ดู getVerdict) */
  strong: boolean
}

export function SimilarFactChecks({ matches, strong }: Props) {
  return (
    <section aria-labelledby="evidence-heading" className="px-5 py-6 sm:px-8">
      <h3 id="evidence-heading" className="text-lg font-semibold">
        {matches.length === 0
          ? 'ศูนย์ต่อต้านข่าวปลอมยังไม่เคยตรวจข่าวนี้'
          : strong
            ? 'ข่าวคล้ายกันที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจ'
            : 'ข่าวเรื่องใกล้เคียงที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจ'}
      </h3>
      {matches.length > 0 && !strong && (
        <p className="text-[0.95rem] text-ink-soft">อาจไม่ใช่เรื่องเดียวกัน ใช้เป็นข้อมูลประกอบ</p>
      )}

      {matches.length === 0 ? (
        <p className="mt-2">
          ถ้าข่าวนี้สำคัญ ค้นหาเพิ่มเติมได้ที่{' '}
          <a href={AFNC_URL} target="_blank" rel="noreferrer" className="link-ink inline-flex items-center gap-1">
            เว็บไซต์ศูนย์ต่อต้านข่าวปลอม
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </p>
      ) : (
        <ol className="mt-2">
          {matches.map((match) => (
            <li key={match.link} className="border-t border-dashed border-rule py-4 first:border-t-0 first:pt-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
                <MiniStamp tone={FACT_CHECK_TONE[match.verdict]}>{match.verdict}</MiniStamp>
                {match.date && <time dateTime={match.date}>ตรวจเมื่อ {formatDay(match.date)}</time>}
              </div>
              <p className="mt-2 break-words">{match.title}</p>
              <a
                href={match.link}
                target="_blank"
                rel="noreferrer"
                className="link-ink mt-1 inline-flex items-center gap-1 text-[0.95rem]"
              >
                อ่านข้อเท็จจริง
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
