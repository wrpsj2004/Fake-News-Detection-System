import { ExternalLink, FileSearch } from 'lucide-react'
import { formatDay, number } from '../lib/format'
import type { FactCheck, FactCheckVerdict } from '../lib/types'
import { Card } from './ui'

const VERDICT_STYLES: Record<FactCheckVerdict, string> = {
  ข่าวปลอม: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200',
  ข่าวบิดเบือน: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  ข่าวจริง: 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-200',
}

interface Props {
  matches: FactCheck[]
  /** Size of the fact-check index, from /api/info. */
  total: number | null
  /** Similarity at which a match counts as "very similar" (evidence.py). */
  verySimilar: number
}

export function SimilarFactChecks({ matches, total, verySimilar }: Props) {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <FileSearch className="mt-0.5 size-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
        <div>
          <h2 className="font-semibold">ข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบ</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ค้นจากข่าวที่ AFNC ตรวจสอบข้อเท็จจริงแล้ว
            {total ? ` ${number(total)} หัวข้อ` : ''}
          </p>
        </div>
      </div>

      {matches.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          ไม่พบข่าวที่คล้ายกันในฐานข้อมูล ผลด้านบนมาจากโมเดลเพียงอย่างเดียว
          ควรตรวจสอบกับแหล่งข่าวทางการเพิ่มเติม
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {matches.map((match) => (
            <li
              key={match.link}
              className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${VERDICT_STYLES[match.verdict]}`}>
                  AFNC: {match.verdict}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                  {match.similarity >= verySimilar ? 'คล้ายมาก' : 'คล้าย'}{' '}
                  {Math.round(match.similarity * 100)}%
                </span>
                {match.date && <span className="text-slate-500">{formatDay(match.date)}</span>}
              </div>
              <p className="mt-2 break-words">{match.title}</p>
              <a
                href={match.link}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                อ่านผลการตรวจสอบ
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-slate-500">
        ความคล้ายวัดจากตัวอักษรที่ตรงกัน ในการทดสอบ ข่าวที่คล้ายตั้งแต่ 50% ขึ้นไป
        มีผลการตรวจสอบของ AFNC ตรงกับความจริง 98.4%
      </p>
    </Card>
  )
}
