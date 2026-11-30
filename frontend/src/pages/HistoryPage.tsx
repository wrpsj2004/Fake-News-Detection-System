import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Download, Inbox, LoaderCircle, RefreshCw, Search } from 'lucide-react'
import { Card, ErrorAlert, PageHeading, StatCard } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { downloadHistoryCsv, formatDate, number, percent } from '../lib/format'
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
      <PageHeading title="ประวัติการตรวจสอบ" subtitle={`ผลการตรวจสอบล่าสุด ${LIMIT} รายการ`} />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="ตรวจสอบทั้งหมด" value={stats ? number(stats.total) : '–'} accent="" />
        <StatCard
          label="ข่าวจริง"
          value={stats ? number(stats.real) : '–'}
          accent="text-green-600 dark:text-green-400"
        />
        <StatCard
          label="ข่าวปลอม"
          value={stats ? number(stats.fake) : '–'}
          accent="text-red-600 dark:text-red-400"
        />
      </div>

      <Card className="mt-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">ค้นหาหัวข้อข่าว</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหาหัวข้อข่าว"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>

          <div
            role="radiogroup"
            aria-label="กรองผล"
            className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          >
            {FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={filter === option}
                onClick={() => setFilter(option)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
                  filter === option
                    ? 'bg-white shadow-sm dark:bg-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          {error ? (
            <ErrorAlert message={error} />
          ) : loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
              <LoaderCircle className="size-5 animate-spin" aria-hidden />
              กำลังโหลด...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <Inbox className="mx-auto mb-2 size-10" aria-hidden />
              ยังไม่มีประวัติ{' '}
              <Link to="/" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
                ลองตรวจสอบข่าวแรก
              </Link>
            </div>
          ) : view.length === 0 ? (
            <p className="py-12 text-center text-slate-500">ไม่พบรายการที่ตรงกับการค้นหา</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {view.map((item) => (
                <HistoryRow key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-sm text-slate-500">
            แสดง {number(view.length)} จาก {number(items.length)} รายการ
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={() => downloadHistoryCsv(items)}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="size-4" aria-hidden />
              ดาวน์โหลด CSV
            </button>
          </div>
        </div>
      </Card>
    </>
  )
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const fake = item.result === 'ข่าวปลอม'

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="break-words">{item.title}</p>
        <p className="mt-0.5 text-xs text-slate-500">{formatDate(item.created_at)}</p>
      </div>
      <div className="flex items-center gap-3 sm:w-56 sm:justify-end">
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
            fake
              ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200'
              : 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-200'
          }`}
        >
          {item.result}
        </span>
        <div className="flex flex-1 items-center gap-2 sm:w-28 sm:flex-none">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${fake ? 'bg-red-500' : 'bg-green-500'}`}
              style={{ width: `${item.confidence}%` }}
            />
          </div>
          <span className="w-12 text-right text-xs tabular-nums text-slate-600 dark:text-slate-400">
            {percent(item.confidence)}
          </span>
        </div>
      </div>
    </li>
  )
}
