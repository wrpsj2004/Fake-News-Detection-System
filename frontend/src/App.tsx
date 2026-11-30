import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router'
import { BadgeCheck, History, Info, Search, ShieldCheck } from 'lucide-react'
import { api } from './lib/api'
import type { ModelInfo } from './lib/types'
import { AboutPage } from './pages/AboutPage'
import { EMPTY_CHECK, type CheckState } from './lib/checkState'
import { CheckPage } from './pages/CheckPage'
import { HistoryPage } from './pages/HistoryPage'

const NAV = [
  { to: '/', label: 'ตรวจสอบข่าว', icon: Search },
  { to: '/history', label: 'ประวัติ', icon: History },
  { to: '/about', label: 'เกี่ยวกับ', icon: Info },
]

export default function App() {
  // เก็บไว้ที่ App เพื่อให้ผลล่าสุดยังอยู่เมื่อสลับหน้า
  const [check, setCheck] = useState<CheckState>(EMPTY_CHECK)
  const [info, setInfo] = useState<ModelInfo | null>(null)

  useEffect(() => {
    api.info().then(setInfo).catch(() => setInfo(null))
  }, [])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <ShieldCheck className="size-6 text-blue-600" aria-hidden />
            <span className="hidden sm:inline">Thai Fake News Detection</span>
          </Link>

          <nav className="ml-auto flex gap-1" aria-label="เมนูหลัก">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm sm:px-3 font-medium transition ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`
                }
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {info && (
          <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <BadgeCheck className="size-4" aria-hidden />
            {info.model} · ความแม่นยำ {info.accuracy.toFixed(2)}%
          </p>
        )}

        <Routes>
          <Route path="/" element={<CheckPage state={check} onChange={setCheck} info={info} />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route
            path="*"
            element={
              <div className="py-16 text-center">
                <p className="text-lg font-semibold">ไม่พบหน้านี้</p>
                <Link to="/" className="mt-2 inline-block text-blue-600 hover:underline dark:text-blue-400">
                  กลับไปหน้าตรวจสอบข่าว
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-800">
        Thai Fake News Detection · WangchanBERTa v2 · React + FastAPI
      </footer>
    </div>
  )
}
