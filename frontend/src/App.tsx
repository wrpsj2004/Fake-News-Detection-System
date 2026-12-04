import { useEffect, useState } from 'react'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ExternalLink } from 'lucide-react'
import { AFNC_URL } from './components/SimilarFactChecks'
import { LogoMark } from './components/ui'
import { api } from './lib/api'
import { EMPTY_CHECK, type CheckState } from './lib/checkState'
import { buddhistYear, number } from './lib/format'
import type { ModelInfo } from './lib/types'
import { AboutPage } from './pages/AboutPage'
import { CheckPage } from './pages/CheckPage'
import { HistoryPage } from './pages/HistoryPage'
import { ResultPage } from './pages/ResultPage'

const NAV = [
  { to: '/', label: 'ตรวจข่าว', match: (path: string) => path === '/' || path === '/result' },
  { to: '/history', label: 'ประวัติการตรวจสอบ', match: (path: string) => path.startsWith('/history') },
  { to: '/about', label: 'เกี่ยวกับระบบ', match: (path: string) => path === '/about' },
]

/** state ที่ส่งไปหน้าแรกเพื่อเลื่อนไปที่ช่องตรวจข่าว */
export interface HomeNavState {
  focusWorkspace?: boolean
}

export default function App() {
  // เก็บไว้ที่ App เพื่อให้ผลล่าสุดยังอยู่เมื่อสลับหน้า
  const [check, setCheck] = useState<CheckState>(EMPTY_CHECK)
  const [info, setInfo] = useState<ModelInfo | null>(null)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    api.info().then(setInfo).catch(() => setInfo(null))
  }, [])

  // เปิดหน้าใหม่ที่ด้านบนเสมอ ยกเว้นกรณีที่จะเลื่อนไปช่องตรวจข่าว (CheckPage เลื่อนเอง)
  // ขึ้นกับ pathname อย่างเดียว เพราะ CheckPage ล้าง state หลังเลื่อนแล้ว
  const focusOnArrival = (location.state as HomeNavState | null)?.focusWorkspace
  useEffect(() => {
    if (!focusOnArrival) window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  /** นำข้อความไปตรวจใหม่ที่หน้าแรก */
  function recheck(title: string) {
    setCheck({ ...EMPTY_CHECK, input: title })
    navigate('/', { state: { focusWorkspace: true } satisfies HomeNavState })
  }

  function newCheck() {
    setCheck(EMPTY_CHECK)
    navigate('/', { state: { focusWorkspace: true } satisfies HomeNavState })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-ink bg-paper">
        <div className="shell flex flex-wrap items-center justify-between gap-x-8">
          <Link to="/" aria-label="หน้าแรก" className="flex items-center gap-3 py-3.5">
            <LogoMark />
            <span className="flex flex-col leading-[1.25]">
              <span className="text-base font-semibold tracking-[-0.005em]">
                Thai Fake News Detection
              </span>
              <span className="text-[0.8125rem] text-muted">ระบบตรวจจับข่าวปลอมภาษาไทย</span>
            </span>
          </Link>

          <nav aria-label="เมนูหลัก" className="-mx-3.5 flex gap-1 overflow-x-auto">
            {NAV.map(({ to, label, match }) => {
              const active = match(location.pathname)
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`border-b-[3px] px-3.5 pt-3 pb-[9px] text-[0.9375rem] font-medium whitespace-nowrap transition-colors focus-visible:-outline-offset-4 sm:pt-6 sm:pb-[21px] sm:text-base ${
                    active ? 'border-wine text-ink' : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </Link>
              )
            })}
          </nav>
        </div>
      </header>

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<CheckPage state={check} onChange={setCheck} info={info} />} />
          <Route
            path="/result"
            element={
              <ResultPage check={check} info={info} onNewCheck={newCheck} onRecheck={recheck} />
            }
          />
          <Route
            path="/history/:id"
            element={
              <ResultPage check={check} info={info} onNewCheck={newCheck} onRecheck={recheck} />
            }
          />
          <Route path="/history" element={<HistoryPage info={info} />} />
          <Route path="/about" element={<AboutPage info={info} />} />
          <Route
            path="*"
            element={
              <main className="shell py-24">
                <div className="max-w-xl border-t-2 border-ink pt-6">
                  <span className="font-mono text-sm text-muted">404</span>
                  <h1 className="mt-2 font-serif text-4xl leading-[1.3] font-bold">
                    ไม่พบหน้าที่ต้องการ
                  </h1>
                  <p className="mt-3 text-[1.0625rem] text-ink-2">
                    หน้าที่คุณกำลังค้นหาอาจถูกย้ายหรือไม่มีอยู่ในระบบ
                  </p>
                  <Link to="/" className="btn-primary mt-7">
                    กลับไปหน้าตรวจข่าว
                  </Link>
                </div>
              </main>
            }
          />
        </Routes>
      </div>

      <footer className="bg-ink text-[#E9E4DC]">
        <div className="shell pt-[clamp(40px,5vw,64px)] pb-7">
          <div className="flex flex-wrap justify-between gap-x-16 gap-y-8 border-b border-[#3A3632] pb-9">
            <div className="flex max-w-[520px] flex-[1_1_360px] flex-col gap-3.5">
              <div className="flex items-center gap-3">
                <LogoMark size={28} tone="#8A2A3B" />
                <span className="text-base font-semibold">Thai Fake News Detection</span>
              </div>
              <p className="text-[0.9375rem] leading-[1.8] text-[#BDB5AA]">
                ระบบตรวจจับข่าวปลอมภาษาไทย วิเคราะห์หัวข้อข่าวด้วยโมเดลภาษาไทย
                และเทียบกับข่าวที่ศูนย์ต่อต้านข่าวปลอมเคยตรวจสอบแล้ว
              </p>
            </div>
            <nav aria-label="เมนูท้ายหน้า" className="flex flex-col gap-2.5 text-[0.9375rem]">
              {NAV.map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="text-[#E9E4DC] hover:text-white hover:underline focus-visible:outline-[#E9E4DC]"
                >
                  {label}
                </Link>
              ))}
              <a
                href={AFNC_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[#E9E4DC] hover:text-white hover:underline focus-visible:outline-[#E9E4DC]"
              >
                ศูนย์ต่อต้านข่าวปลอม
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </nav>
            <div className="flex flex-col gap-1.5 text-[0.9375rem] text-[#BDB5AA]">
              <span>โมเดล</span>
              <span className="text-[#E9E4DC]">{info?.model ?? 'WangchanBERTa v2'}</span>
              <span className="font-mono text-[#E9E4DC]">
                {(info?.accuracy ?? 90.1).toFixed(2)}% accuracy
                {info && ` · ${number(info.fact_checks)} fact-checks`}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 pt-5 text-sm text-[#A39B90]">
            <span>© {buddhistYear()} Thai Fake News Detection</span>
            <span>ผลลัพธ์เป็นการคาดการณ์จากโมเดล ไม่ใช่การยืนยันข้อเท็จจริง</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
