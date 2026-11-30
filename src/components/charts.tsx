import { formatPKR } from '../lib/format'

export interface DonutSegment {
  label: string
  value: number
  color: string
}

/** Hand-rolled SVG donut chart with legend. */
export function DonutChart({ segments, centerLabel, centerSub }: { segments: DonutSegment[]; centerLabel: string; centerSub: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0)
  const size = 180
  const stroke = 26
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  let acc = 0
  return (
    <div>
      <div className="relative mx-auto" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f4" strokeWidth={stroke} />
          {total > 0
            ? segments.map((seg) => {
                const frac = seg.value / total
                const dash = frac * c
                const offset = -acc * c
                acc += frac
                return (
                  <circle
                    key={seg.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={stroke}
                    strokeDasharray={`${dash} ${c - dash}`}
                    strokeDashoffset={offset}
                  />
                )
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
          <div className="text-xl font-extrabold text-[#130B59]">{centerLabel}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">{centerSub}</div>
        </div>
      </div>
      <div className="mt-4 space-y-1.5">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center gap-2 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
            <span className="flex-1 truncate text-gray-700">{seg.label}</span>
            <span className="font-bold text-[#222222]">{formatPKR(seg.value)}</span>
            <span className="w-12 text-right text-xs text-gray-500">{total > 0 ? `${Math.round((seg.value / total) * 100)}%` : '0%'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Hand-rolled SVG daily-spending trend (line + soft area fill). */
export function TrendChart({ daily, color = '#007D51' }: { daily: number[]; color?: string }) {
  const w = 340
  const h = 130
  const padX = 8
  const padTop = 12
  const padBottom = 20
  const max = Math.max(1, ...daily)
  const stepX = daily.length > 1 ? (w - padX * 2) / (daily.length - 1) : 0
  const y = (v: number) => padTop + (1 - v / max) * (h - padTop - padBottom)
  const points = daily.map((v, i) => `${padX + i * stepX},${y(v)}`).join(' ')
  const area = `${padX},${h - padBottom} ${points} ${padX + (daily.length - 1) * stepX},${h - padBottom}`
  const peakDay = daily.indexOf(max) + 1
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Daily spending trend">
        <polygon points={area} fill={color} opacity="0.12" />
        <polyline points={points} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {daily.map((v, i) =>
          v === max && max > 0 ? <circle key={i} cx={padX + i * stepX} cy={y(v)} r="4" fill={color} stroke="#fff" strokeWidth="1.5" /> : null,
        )}
        <text x={padX} y={h - 5} fontSize="10" fill="#9ca3af">Day 1</text>
        <text x={w - padX} y={h - 5} fontSize="10" fill="#9ca3af" textAnchor="end">Day {daily.length}</text>
      </svg>
      {max > 0 ? (
        <p className="mt-1 text-center text-xs text-gray-500">
          Highest day: <span className="font-bold text-[#222222]">Day {peakDay} — {formatPKR(max)}</span>
        </p>
      ) : (
        <p className="mt-1 text-center text-xs text-gray-500">No spending recorded in this month.</p>
      )}
    </div>
  )
}

export interface HeatmapRow {
  label: string
  color: string
  cells: number[] // 4 week buckets
}

/** Category x week intensity grid. Cell shade = share of the largest cell. */
export function Heatmap({ rows }: { rows: HeatmapRow[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => r.cells))
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[300px]">
        <div className="grid grid-cols-[1fr_repeat(4,52px)] items-center gap-1.5 text-[11px] font-bold text-gray-500">
          <span>Category</span>
          <span className="text-center">Wk 1</span>
          <span className="text-center">Wk 2</span>
          <span className="text-center">Wk 3</span>
          <span className="text-center">Wk 4</span>
        </div>
        <div className="mt-1.5 space-y-1.5">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[1fr_repeat(4,52px)] items-center gap-1.5">
              <span className="truncate text-sm font-medium text-gray-700">{row.label}</span>
              {row.cells.map((v, i) => (
                <div
                  key={i}
                  title={`${row.label} week ${i + 1}: ${formatPKR(v)}`}
                  className="flex h-9 items-center justify-center rounded-lg text-[10px] font-bold"
                  style={{
                    backgroundColor: v === 0 ? '#f3f4f6' : row.color,
                    opacity: v === 0 ? 1 : 0.25 + 0.75 * (v / max),
                    color: v === 0 ? '#9ca3af' : '#ffffff',
                  }}
                >
                  {v > 0 ? formatPKR(v).replace('Rs ', '') : '—'}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Small progress ring (used for savings goals). */
export function MiniRing({ pct, color, size = 84 }: { pct: number; color: string; size?: number }) {
  const stroke = 9
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.min(100, Math.max(0, pct))
  const offset = c - (clamped / 100) * c
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f4" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={offset} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-[#130B59]">{Math.round(clamped)}%</div>
    </div>
  )
}
