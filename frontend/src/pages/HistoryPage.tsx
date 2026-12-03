import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Download, LoaderCircle, RefreshCw, Search } from 'lucide-react'
import { ErrorAlert, MiniStamp, PageHeading, Sheet } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { downloadHistoryCsv, formatDate, number } from '../lib/format'
import type { HistoryItem, Label, Stats } from '../lib/types'

type Filter = 'ทั้งหมด' | Label
const FILTERS: Filter[] = ['ทั้งหมด', 'ข่าวจริง', 'ข่าวปลอม']

const LIMIT = 100

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('ทั้งหมด')

  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.history(LIMIT), api.stats()])
      .then(([history, statistics]) => {
        if (cancelled) return
        setItems(history)
        setStats(statistics)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function refresh() {
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const view = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter(
      (item) =>
        (filter === 'ทั้งหมด' || item.result === filter) &&
        (!query || item.title.toLowerCase().includes(query)),
    )
  }, [items, search, filter])

  return (
    <>
      <PageHeading title="ข่าวที่เคยตรวจ" subtitle={`ผลการตรวจล่าสุด ${LIMIT} รายการ`} />

      <dl className="grid grid-cols-3 divide-x divide-rule border-y border-rule">
        <Stat label="ตรวจทั้งหมด" value={stats?.total} />
        <Stat label="ข่าวจริง" value={stats?.real} className="text-real" />
        <Stat label="ข่าวปลอม" value={stats?.fake} className="text-fake" />
      </dl>

      <Sheet className="mt-8">
        <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:px-6">
          <label className="relative flex-1">
            <span className="sr-only">ค้นหาหัวข้อข่าว</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหาหัวข้อข่าว"
              className="field py-2 pl-9"
            />
          </label>

          <div role="radiogroup" aria-label="กรองผล" className="flex rounded-md border border-rule p-0.5">
            {FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={filter === option}
                onClick={() => setFilter(option)}
                className={`flex-1 rounded-[4px] px-3 py-1.5 font-medium whitespace-nowrap transition-colors ${
                  filter === option ? 'bg-ink text-sheet' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2 px-5 sm:px-6">
          {error ? (
            <div className="py-4">
              <ErrorAlert message={error} />
            </div>
          ) : loading && items.length === 0 ? (
            <p className="flex items-center gap-2 py-12 text-ink-soft" role="status">
              <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
              กำลังโหลดประวัติ
            </p>
          ) : items.length === 0 ? (
            <p className="py-12">
              ยังไม่มีข่าวที่ตรวจ{' '}
              <Link to="/" className="link-ink">
                ตรวจข่าวแรก
              </Link>
            </p>
          ) : view.length === 0 ? (
            <p className="py-12 text-ink-soft">ไม่พบข่าวที่ตรงกับคำค้นหรือตัวกรองนี้</p>
          ) : (
            <ul>
              {view.map((item) => (
                <HistoryRow key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>

        <div className="perforation" />
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
          <p className="text-sm text-ink-soft">
            แสดง {number(view.length)} จาก {number(items.length)} รายการ
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={refresh} disabled={loading} className="btn-line py-2">
              <RefreshCw className={`size-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden />
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={() => downloadHistoryCsv(items)}
              disabled={items.length === 0}
              className="btn-ink py-2"
              title="ไฟล์ CSV เปิดด้วย Excel หรือ Google Sheets ได้"
            >
              <Download className="size-4" aria-hidden />
              ดาวน์โหลดรายการ
            </button>
          </div>
        </div>
      </Sheet>
    </>
  )
}

function Stat({ label, value, className = '' }: { label: string; value?: number; className?: string }) {
  return (
    <div className="px-3 py-4 first:pl-0 sm:px-5 sm:first:pl-0">
      <dt className="text-[0.95rem] text-ink-soft">{label}</dt>
      <dd className={`font-display text-[1.75rem] leading-tight font-bold tabular-nums sm:text-[2.1rem] ${className}`}>
        {value === undefined ? '–' : number(value)}
      </dd>
    </div>
  )
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const fake = item.result === 'ข่าวปลอม'

  return (
    <li className="flex flex-col gap-2 border-b border-dashed border-rule py-3.5 last:border-b-0 sm:flex-row sm:items-center sm:gap-5">
      <div className="min-w-0 flex-1">
        <p className="break-words">{item.title}</p>
        <p className="text-sm text-ink-soft">{formatDate(item.created_at)}</p>
      </div>
      <div className="sm:shrink-0">
        <MiniStamp tone={fake ? 'fake' : 'real'}>{item.result}</MiniStamp>
      </div>
    </li>
  )
}
