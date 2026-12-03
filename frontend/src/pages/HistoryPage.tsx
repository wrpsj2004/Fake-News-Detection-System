import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, Download, Search } from 'lucide-react'
import { ErrorAlert, ToneChip } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { downloadHistoryCsv, formatDate, number, pct, reportId } from '../lib/format'
import type { HistoryItem, Label, Stats } from '../lib/types'

type Filter = 'all' | Label
const FILTERS: [Filter, string][] = [
  ['all', 'ทั้งหมด'],
  ['ข่าวจริง', 'ข่าวจริง'],
  ['ข่าวปลอม', 'ข่าวปลอม'],
]

type Sort = 'recent' | 'confidence'

const LIMIT = 100

const GRID =
  'grid grid-cols-[120px_minmax(280px,1fr)_140px_170px_190px_28px] items-center gap-5 px-3'

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    Promise.all([api.history(LIMIT), api.stats()])
      .then(([history, statistics]) => {
        if (cancelled) return
        setItems(history)
        setStats(statistics)
      })
      .catch((err: unknown) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = items.filter(
      (item) =>
        (filter === 'all' || item.result === filter) &&
        (!q || item.title.toLowerCase().includes(q) || reportId(item.id).toLowerCase().includes(q)),
    )
    // API ส่งรายการล่าสุดมาก่อนอยู่แล้ว
    return sort === 'confidence'
      ? [...filtered].sort((a, b) => b.confidence - a.confidence)
      : filtered
  }, [items, query, filter, sort])

  const open = (item: HistoryItem) => navigate(`/history/${item.id}`)
  const onRowKey = (event: KeyboardEvent, item: HistoryItem) => {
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
            ข่าวที่ผ่านการวิเคราะห์ เลือกรายการเพื่อดูรายงานฉบับเต็ม
          </p>
        </div>
        <dl className="flex">
          <StatFigure label="ทั้งหมด" value={stats?.total} className="pr-6" />
          <StatFigure
            label="ข่าวจริง"
            value={stats?.real}
            labelClass="text-real"
            className="border-l border-rule-strong px-6"
          />
          <StatFigure
            label="ข่าวปลอม"
            value={stats?.fake}
            labelClass="text-fake"
            className="border-l border-rule-strong pl-6"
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
        <div role="group" aria-label="กรองผลการตรวจ" className="flex h-12 border border-rule-strong">
          {FILTERS.map(([key, label]) => {
            const on = filter === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(key)}
                className={`flex cursor-pointer items-center px-[18px] text-[0.9375rem] font-medium focus-visible:-outline-offset-2 ${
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
          onClick={() => downloadHistoryCsv(items)}
          disabled={items.length === 0}
          className="btn-quiet h-12 py-0"
          title="ส่งออกรายการเป็นไฟล์ CSV สำหรับเปิดใน Excel หรือ Google Sheets"
        >
          <Download className="size-4" aria-hidden />
          CSV
        </button>
      </div>

      {error ? (
        <div className="border-t border-ink pt-6">
          <ErrorAlert message={error} />
        </div>
      ) : loading ? (
        <div className="border-t border-ink py-16" role="status">
          <div className="h-1 max-w-sm overflow-hidden bg-rule" aria-hidden>
            <div className="animate-indeterminate h-full w-1/3 bg-wine" />
          </div>
          <p className="mt-3 text-muted">กำลังโหลดประวัติการตรวจสอบ…</p>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="ยังไม่มีประวัติการตรวจสอบ"
          body="เริ่มตรวจหัวข้อข่าวแรก แล้วผลจะถูกบันทึกไว้ที่หน้านี้"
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
              {rows.map((item) => {
                const tone = item.result === 'ข่าวปลอม' ? 'fake' : 'real'
                return (
                  <div
                    key={item.id}
                    role="row"
                    tabIndex={0}
                    onClick={() => open(item)}
                    onKeyDown={(event) => onRowKey(event, item)}
                    aria-label={`${reportId(item.id)} ${item.result} ${item.title}`}
                    className={`${GRID} cursor-pointer border-b border-rule py-[18px] transition-colors hover:bg-row-hover focus-visible:bg-row-hover focus-visible:-outline-offset-2`}
                  >
                    <span role="cell" className="font-mono text-sm text-ink-2">
                      {reportId(item.id)}
                    </span>
                    <span role="cell" className="line-clamp-2 text-base leading-[1.65] break-words">
                      {item.title}
                    </span>
                    <span role="cell">
                      <ToneChip tone={tone}>{item.result}</ToneChip>
                    </span>
                    <span role="cell" className="flex items-center gap-3">
                      <span className="w-[52px] font-mono text-[0.9375rem]">
                        {pct(item.confidence)}
                      </span>
                      <span className="h-1 max-w-20 flex-1 bg-[#E2DCD2]">
                        <span
                          className={`block h-full ${tone === 'fake' ? 'bg-fake' : 'bg-real'}`}
                          style={{ width: `${Math.max(0, Math.min(100, item.confidence))}%` }}
                        />
                      </span>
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
            {rows.map((item) => {
              const tone = item.result === 'ข่าวปลอม' ? 'fake' : 'real'
              return (
                <li key={item.id} className="border-b border-rule">
                  <Link
                    to={`/history/${item.id}`}
                    className="-mx-2 flex flex-col gap-2.5 px-2 py-4 transition-colors hover:bg-row-hover focus-visible:-outline-offset-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <ToneChip tone={tone}>{item.result}</ToneChip>
                      <span className="font-mono text-sm text-ink-2">{pct(item.confidence)}</span>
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
            แสดง {number(rows.length)} จาก {number(items.length)} รายการล่าสุด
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
