import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router'
import { api } from './lib/api'
import type { ModelInfo } from './lib/types'
import { InkFilter } from './components/ui'
import { AboutPage } from './pages/AboutPage'
import { EMPTY_CHECK, type CheckState } from './lib/checkState'
import { CheckPage } from './pages/CheckPage'
import { HistoryPage } from './pages/HistoryPage'

const NAV = [
  { to: '/', label: 'ตรวจข่าว' },
  { to: '/history', label: 'ประวัติ' },
  { to: '/about', label: 'เกี่ยวกับ' },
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
      <InkFilter />

      <header className="mx-auto flex w-full max-w-[46rem] items-center gap-4 px-4 pt-5 pb-2 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 font-display text-lg font-bold">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="sr-only whitespace-nowrap sm:not-sr-only">ตรวจข่าวปลอม</span>
        </Link>

        <nav className="ml-auto flex gap-4 sm:gap-6" aria-label="เมนูหลัก">
          {NAV.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `border-b-2 py-1 font-medium whitespace-nowrap transition-colors ${
                  isActive ? 'border-ink text-ink' : 'border-transparent text-ink-soft hover:text-ink'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[46rem] flex-1 px-4 pt-10 pb-16 sm:px-6 sm:pt-14">
        <Routes>
          <Route path="/" element={<CheckPage state={check} onChange={setCheck} info={info} />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route
            path="*"
            element={
              <div className="py-16">
                <h1 className="text-2xl font-bold">ไม่พบหน้านี้</h1>
                <Link to="/" className="link-ink mt-2 inline-block">
                  กลับไปตรวจข่าว
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="border-t border-rule">
        <p className="mx-auto max-w-[46rem] px-4 py-6 text-sm text-ink-soft sm:px-6">
          ช่วยตรวจข่าวเบื้องต้น อ้างอิงข่าวที่ศูนย์ต่อต้านข่าวปลอมตรวจสอบแล้ว
        </p>
      </footer>
    </div>
  )
}
