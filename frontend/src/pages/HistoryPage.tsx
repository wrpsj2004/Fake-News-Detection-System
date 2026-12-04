import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, Download, Search, Trash2 } from 'lucide-react'
import { ToneChip } from '../components/ui'
import { downloadHistoryCsv, formatDate, number, pct, reportId } from '../lib/format'
import { clearHistory, loadHistory, storedVerdict, type StoredCheck } from '../lib/history'
import type { ModelInfo } from '../lib/types'
import { TONE_STYLES, type Tone, type Verdict } from '../lib/verdict'

type Filter = 'all' | Tone
const FILTERS: [Filter, string][] = [
  ['all', 'ทั้งหมด'],
  ['real', 'ข่าวจริง'],
  ['fake', 'ข่าวปลอม'],
  ['unsure', 'ยังไม่แน่ชัด'],
]

/** แถวในตาราง: ผลที่แสดงใช้กฎเดียวกับหน้ารายงาน */
interface Row {
  item: StoredCheck
  verdict: Verdict
  /** ความมั่นใจของโมเดล หรือความคล้ายกับข่าวที่ AFNC ตรวจแล้ว เมื่อผลมาจาก AFNC */
  score: number
}

type Sort = 'recent' | 'confidence'

const GRID =
  'grid grid-cols-[120px_minmax(280px,1fr)_140px_170px_190px_28px] items-center gap-5 px-3'

export function HistoryPage({ info }: { info: ModelInfo | null }) {
  const [items, setItems] = useState<StoredCheck[]>(loadHistory)
  const entries = useMemo<Row[]>(
    () =>
      items.map((item) => {
        const verdict = storedVerdict(item, info)
        const score = verdict.factCheck ? verdict.factCheck.similarity * 100 : item.confidence
        return { item, verdict, score }
      }),
    [items, info],
  )
  const count = (tone: Tone) => entries.filter((entry) => entry.verdict.tone === tone).length
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const navigate = useNavigate()

  function onClear() {
    if (!window.confirm('ลบประวัติการตรวจสอบทั้งหมดในเบราว์เซอร์นี้?')) return
    clearHistory()
    setItems([])
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = entries.filter(
      ({ item, verdict }) =>
        (filter === 'all' || verdict.tone === filter) &&
        (!q || item.title.toLowerCase().includes(q) || reportId(item.id).toLowerCase().includes(q)),
    )
    // ประวัติเก็บรายการล่าสุดไว้ก่อนอยู่แล้ว
    return sort === 'confidence' ? [...filtered].sort((a, b) => b.score - a.score) : filtered
  }, [entries, query, filter, sort])

  const shownLabel = new Map(entries.map(({ item, verdict }) => [item.id, verdict.stamp]))

  const open = (item: StoredCheck) => navigate(`/history/${item.id}`)
  const onRowKey = (event: KeyboardEvent, item: StoredCheck) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      open(item)
    }
  }

  return (
    <main className="shell pt-[clamp(32px,4vw,56px)] pb-[clamp(64px,8vw,120px)]">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 border-b-2 border-ink pb-7">
        <div>
          <h1 className="font-serif text-[clamp(2.375rem,4.6vw,4rem)] leading-[1.25] font-bold">
            ประวัติการตรวจสอบ
          </h1>
          <p className="mt-2.5 text-[1.0625rem] text-ink-2">
            ข่าวที่คุณตรวจ เก็บไว้ในเบราว์เซอร์นี้เท่านั้น เลือกรายการเพื่อดูรายงานฉบับเต็ม
          </p>
        </div>
        <dl className="flex flex-wrap gap-y-3">
          <StatFigure label="ทั้งหมด" value={entries.length} className="pr-4 sm:pr-6" />
          <StatFigure
            label="ข่าวจริง"
            value={count('real')}
            labelClass="text-real"
            className="border-l border-rule-strong px-4 sm:px-6"
          />
          <StatFigure
            label="ข่าวปลอม"
            value={count('fake')}
            labelClass="text-fake"
            className="border-l border-rule-strong px-4 sm:px-6"
          />
          <StatFigure
            label="ยังไม่แน่ชัด"
            value={count('unsure')}
            labelClass="text-unsure"
            className="border-l border-rule-strong pl-4 sm:pl-6"
          />
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-5">
        <div className="relative flex-[1_1_300px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            aria-label="ค้นหาประวัติ"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ค้นหาจากข้อความข่าวหรือรหัส เช่น TFN-0042"
            className="field h-12 pr-4 pl-11 text-base"
          />
        </div>
        <div
          role="group"
          aria-label="กรองผลการตรวจ"
          className="flex h-12 w-full border border-rule-strong sm:w-auto"
        >
          {FILTERS.map(([key, label]) => {
            const on = filter === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(key)}
                className={`flex flex-1 cursor-pointer items-center justify-center px-2.5 text-[0.9375rem] font-medium whitespace-nowrap focus-visible:-outline-offset-2 sm:flex-none sm:px-[18px] ${
                  on ? 'bg-ink text-card' : 'bg-field text-ink-2 hover:bg-hover'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
        <label className="flex items-center gap-2.5 text-[0.9375rem] text-muted">
          เรียงตาม
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            className="h-12 rounded-none border border-rule-strong bg-field px-3.5 text-[0.9375rem] text-ink"
          >
            <option value="recent">ล่าสุด</option>
            <option value="confidence">ความมั่นใจสูงสุด</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => downloadHistoryCsv(items, (item) => shownLabel.get(item.id) ?? item.result)}
          disabled={items.length === 0}
          className="btn-quiet h-12 py-0"
          title="ส่งออกรายการเป็นไฟล์ CSV สำหรับเปิดใน Excel หรือ Google Sheets"
        >
          <Download className="size-4" aria-hidden />
          CSV
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={items.length === 0}
          className="btn-quiet h-12 py-0"
          title="ลบประวัติทั้งหมดในเบราว์เซอร์นี้"
        >
          <Trash2 className="size-4" aria-hidden />
          ล้างประวัติ
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="ยังไม่มีประวัติการตรวจสอบ"
          body="เริ่มตรวจหัวข้อข่าวแรก แล้วผลจะถูกบันทึกไว้ในเบราว์เซอร์นี้"
          action={
            <Link to="/" className="btn-primary">
              ไปหน้าตรวจข่าว
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="ไม่พบรายการที่ตรงกับการค้นหา"
          body="ลองใช้คำค้นที่สั้นลง หรือล้างตัวกรองเพื่อดูประวัติทั้งหมด"
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
              className="btn-outline"
            >
              ล้างการค้นหาและตัวกรอง
            </button>
          }
        />
      ) : (
        <>
          {/* ตาราง (จอกว้าง) */}
          <div className="hidden overflow-x-auto border-t border-ink md:block">
            <div role="table" aria-label="ประวัติการตรวจสอบ" className="min-w-[920px]">
              <div
                role="row"
                className={`${GRID} border-b border-rule-strong py-3.5 text-sm font-semibold text-muted`}
              >
                <span role="columnheader">รหัส</span>
                <span role="columnheader">ข้อความข่าว</span>
                <span role="columnheader">ผลการตรวจ</span>
                <span role="columnheader">ความมั่นใจ</span>
                <span role="columnheader">วันที่และเวลา</span>
                <span role="columnheader" aria-hidden />
              </div>
              {rows.map(({ item, verdict, score }) => {
                const tone = verdict.tone
                return (
                  <div
                    key={item.id}
                    role="row"
                    tabIndex={0}
                    onClick={() => open(item)}
                    onKeyDown={(event) => onRowKey(event, item)}
                    aria-label={`${reportId(item.id)} ${verdict.stamp} ${item.title}`}
                    className={`${GRID} cursor-pointer border-b border-rule py-[18px] transition-colors hover:bg-row-hover focus-visible:bg-row-hover focus-visible:-outline-offset-2`}
                  >
                    <span role="cell" className="font-mono text-sm text-ink-2">
                      {reportId(item.id)}
                    </span>
                    <span role="cell" className="line-clamp-2 text-base leading-[1.65] break-words">
                      {item.title}
                    </span>
                    <span role="cell">
                      <ToneChip tone={tone}>{verdict.stamp}</ToneChip>
                    </span>
                    <span
                      role="cell"
                      className="flex items-center gap-3"
                      title={verdict.factCheck ? 'ความคล้ายกับข่าวที่ศูนย์ต่อต้านข่าวปลอมตรวจแล้ว' : undefined}
                    >
                      <span className="w-[52px] font-mono text-[0.9375rem]">{pct(score)}</span>
                      {verdict.factCheck ? (
                        <span className="text-sm text-muted">AFNC</span>
                      ) : (
                        <span className="h-1 max-w-20 flex-1 bg-[#E2DCD2]">
                          <span
                            className={`block h-full ${TONE_STYLES[tone].bg}`}
                            style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
                          />
                        </span>
                      )}
                    </span>
                    <span role="cell" className="text-[0.9375rem] text-ink-2">
                      {formatDate(item.created_at)}
                    </span>
                    <ChevronRight className="size-[18px] text-muted" aria-hidden />
                  </div>
                )
              })}
            </div>
          </div>

          {/* รายการ (มือถือ) */}
          <ul className="border-t border-ink md:hidden">
            {rows.map(({ item, verdict, score }) => {
              return (
                <li key={item.id} className="border-b border-rule">
                  <Link
                    to={`/history/${item.id}`}
                    className="-mx-2 flex flex-col gap-2.5 px-2 py-4 transition-colors hover:bg-row-hover focus-visible:-outline-offset-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <ToneChip tone={verdict.tone}>{verdict.stamp}</ToneChip>
                      <span className="font-mono text-sm text-ink-2">
                        {verdict.factCheck && 'AFNC '}
                        {pct(score)}
                      </span>
                    </div>
                    <p className="text-base leading-[1.65] break-words">{item.title}</p>
                    <div className="flex justify-between gap-3 text-sm text-muted">
                      <span className="font-mono">{reportId(item.id)}</span>
                      <span>{formatDate(item.created_at)}</span>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>

          <p className="mt-4 text-sm text-muted">
            แสดง {number(rows.length)} จาก {number(items.length)} รายการ
          </p>
        </>
      )}
    </main>
  )
}

function StatFigure({
  label,
  value,
  labelClass = 'text-muted',
  className = '',
}: {
  label: string
  value: number | undefined
  labelClass?: string
  className?: string
}) {
  return (
    <div className={className}>
      <dt className={`text-sm ${labelClass}`}>{label}</dt>
      <dd className="font-mono text-[1.75rem]">{value === undefined ? '–' : number(value)}</dd>
    </div>
  )
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action: ReactNode
}) {
  return (
    <div className="flex max-w-[560px] flex-col items-start gap-3.5 border-t border-ink py-[72px]">
      <span className="grid size-12 place-items-center border border-rule-strong text-muted">
        <Search className="size-[22px]" aria-hidden />
      </span>
      <h2 className="font-serif text-[1.75rem] leading-[1.4] font-semibold">{title}</h2>
      <p className="text-base leading-[1.75] text-ink-2">{body}</p>
      {action}
    </div>
  )
}
