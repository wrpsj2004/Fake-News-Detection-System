import { percent } from '../lib/format'

interface Props {
  fake: number
  real: number
}

export function ProbabilityBar({ fake, real }: Props) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="text-red-600 dark:text-red-400">
          ข่าวปลอม <b className="tabular-nums">{percent(fake)}</b>
        </span>
        <span className="text-green-600 dark:text-green-400">
          ข่าวจริง <b className="tabular-nums">{percent(real)}</b>
        </span>
      </div>
      <div
        className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        role="img"
        aria-label={`ความน่าจะเป็น ข่าวปลอม ${percent(fake)} ข่าวจริง ${percent(real)}`}
      >
        <div className="bg-red-500 transition-[width] duration-700" style={{ width: `${fake}%` }} />
        <div className="bg-green-500 transition-[width] duration-700" style={{ width: `${real}%` }} />
      </div>
    </div>
  )
}
