import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import {
  biggestPurchase,
  busiestDay,
  currentMonth,
  householdSummary,
  labelTotals,
  memberMonthTotals,
  monthCategoryTotals,
  monthDailyTotals,
  monthHeatmap,
  monthLabel,
  monthlySavings,
  monthSummary,
  salaryCard,
  shiftMonth,
  spendingTime,
  topExpenses,
  weekdayPlural,
  weekdayTotals,
} from '../lib/features'
import { generateMonthlyReport } from '../lib/report'
import { monthSmsLink, monthSmsText } from '../lib/sms'
import { buildMonthlyShareText, whatsappShareLink } from '../lib/share'
import { monthlyScore, scoreLine } from '../lib/score'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Avatar, Card, EmptyState, IconTile, MiniStat, Pill, ProgressBar, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { DonutChart, Heatmap, TrendChart } from '../components/charts'
import { TxRow } from '../components/TxRow'

export function ReportsScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const prevYm = shiftMonth(ym, -1)

  const report = useMemo(() => generateMonthlyReport(data, ym), [data, ym])
  const summary = useMemo(() => monthSummary(data, ym), [data, ym])
  const prevSummary = useMemo(() => monthSummary(data, prevYm), [data, prevYm])
  const catTotals = useMemo(() => monthCategoryTotals(data, ym), [data, ym])
  const prevCatTotals = useMemo(() => monthCategoryTotals(data, prevYm), [data, prevYm])
  const daily = useMemo(() => monthDailyTotals(data, ym), [data, ym])
  const heat = useMemo(() => monthHeatmap(data, ym), [data, ym])
  const top = useMemo(() => topExpenses(data, ym), [data, ym])
  const score = useMemo(() => monthlyScore(data, ym), [data, ym])
  const pastScores = useMemo(
    () => [1, 2].map((i) => ({ ym: shiftMonth(ym, -i), score: monthlyScore(data, shiftMonth(ym, -i)) })).filter((s) => s.score != null),
    [data, ym],
  )
  const [savingsMonths, setSavingsMonths] = useState<6 | 12>(6)
  const savings = useMemo(() => monthlySavings(data, savingsMonths), [data, savingsMonths])
  const familyTotals = useMemo(() => (data.familyMembers.length > 1 ? memberMonthTotals(data, ym) : []), [data, ym])
  const household = useMemo(() => (data.familyMembers.length > 1 ? householdSummary(data, ym) : null), [data, ym])
  const weekDays = useMemo(() => weekdayTotals(data, 3), [data])
  const busiest = useMemo(() => busiestDay(data, 3), [data])
  const maxWeekday = Math.max(1, ...weekDays.map((d) => d.total))
  const compareDiff = summary.expense - prevSummary.expense
  const comparePct = prevSummary.expense > 0 ? Math.round((Math.abs(compareDiff) / prevSummary.expense) * 100) : null

  const segments = data.categories
    .map((c) => ({ label: c.name, value: catTotals[c.id] ?? 0, color: c.color }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)

  const heatRows = data.categories
    .map((c) => ({ label: c.name, color: c.color, cells: heat[c.id] ?? [0, 0, 0, 0], total: catTotals[c.id] ?? 0 }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 6)

  const deltas = data.categories
    .map((c) => ({ name: c.name, color: c.color, now: catTotals[c.id] ?? 0, before: prevCatTotals[c.id] ?? 0 }))
    .filter((d) => d.now > 0 || d.before > 0)
    .sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Previous month">
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <input className={`${inputCls} flex-1 text-center font-extrabold`} type="month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} aria-label="Select month" />
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Next month">
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={formatPKR(summary.income)} sub={deltaText(summary.income, prevSummary.income)} bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expense" value={formatPKR(summary.expense)} sub={deltaText(summary.expense, prevSummary.expense)} bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Saved" value={formatPKR(summary.savings)} sub={deltaText(summary.savings, prevSummary.savings)} bg="#e3ebfd" fg="#2563eb" />
      </div>
      <p className="-mt-2 text-center text-xs text-gray-400">Compared with {monthLabel(prevYm)}</p>

      {data.ownPhone ? (
        <a
          href={monthSmsLink(data.ownPhone, monthSmsText(data, ym))}
          className="flex items-center justify-center gap-2 rounded-full bg-[#007D51] px-4 py-3 text-sm font-extrabold text-white transition active:scale-[0.98]"
        >
          <Icon name="chat" size={16} strokeWidth={2.1} />
          Get Month SMS
        </a>
      ) : null}

      {/* Auto-written monthly report */}
      <Card>
        <div className="flex items-center gap-3">
          <IconTile icon="spark" color="#007D51" pastel size={42} iconSize={20} />
          <div>
            <div className="font-extrabold text-[#222222]">This Month's Money</div>
            <div className="text-xs text-gray-400">{report.monthLabel} · written from your own data</div>
          </div>
        </div>
        {report.hasData ? (
          <div className="mt-3.5 space-y-2">
            {report.lines.map((line, i) => (
              <p key={i} className="flex items-start gap-2 text-sm leading-relaxed text-gray-700">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#007D51]" />
                <span>{line}</span>
              </p>
            ))}
            <p className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{report.tip}</p>
            <a
              href={whatsappShareLink(buildMonthlyShareText(data, ym))}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-3 font-extrabold text-white transition active:scale-[0.99]"
            >
              <Icon name="chat" size={18} strokeWidth={2.1} />
              Share on WhatsApp
            </a>
            <p className="text-center text-xs text-gray-400">WhatsApp opens with the summary ready — you tap Send yourself.</p>
          </div>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-gray-600">No income or expenses in {report.monthLabel} yet. Add entries and this report will write itself.</p>
        )}
      </Card>

      {/* Monthly score */}
      <Card>
        <div className="flex items-center gap-3">
          <IconTile icon="target" color="#7c3aed" pastel size={42} iconSize={20} />
          <div>
            <div className="font-extrabold text-[#222222]">Monthly Result</div>
            <div className="text-xs text-gray-400">{monthLabel(ym)}</div>
          </div>
          {score ? <span className="ml-auto"><Pill tone="navy">Grade {score.grade}</Pill></span> : null}
        </div>
        {score ? (
          <div className="mt-3.5">
            <div className="flex items-baseline gap-2">
              <span className="text-[34px] font-extrabold leading-none text-[#130B59]">{score.score}</span>
              <span className="text-sm font-bold text-gray-400">/ 100 — {scoreLine(score.score)}</span>
            </div>
            <div className="mt-3"><ProgressBar pct={score.score} color="#7c3aed" /></div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-semibold text-gray-600">
              <span>Staying in budget: {score.budgetPts}/40</span>
              <span>Saving: {score.savingPts}/30</span>
              <span>Daily control: {score.dailyPts}/20</span>
              <span>Writing regularly: {score.entryPts}/10</span>
            </div>
            {pastScores.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {pastScores.map((s) => (
                  <Pill key={s.ym} tone="neutral">{monthLabel(s.ym)}: {s.score!.score}/100 ({s.score!.grade})</Pill>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-gray-600">Add your monthly income in Settings to see your score.</p>
        )}
      </Card>

      {/* Savings graph: 6 months or a full year */}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <SectionHeader title="Savings Growth" />
          <div className="flex shrink-0 rounded-full bg-[#eef3f0] p-1">
            {([6, 12] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSavingsMonths(n)}
                className={`rounded-full px-3 py-2.5 text-xs font-extrabold transition ${savingsMonths === n ? 'bg-[#007D51] text-white shadow' : 'text-gray-500'}`}
              >
                {n === 6 ? '6 months' : '1 year'}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-xs text-gray-400">Saved each month (income − expenses), last {savingsMonths} months</p>
        {savings.every((s) => s.income === 0 && s.expense === 0) ? (
          <EmptyState icon="piggy" title="No savings data yet" body="Add income and expenses and your savings graph will appear here." />
        ) : (
          <div className="mt-3"><SavingsChart rows={savings} /></div>
        )}
      </Card>

      {/* Which day costs most */}
      <Card>
        <SectionHeader title="Which Day Costs Most" />
        <p className="mt-1 text-xs text-gray-400">Spending by day of the week, last 3 months</p>
        {busiest ? (
          <>
            <p className="mt-3 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-bold text-[#222222]">
              You spend most on {weekdayPlural(busiest.day)} — {formatPKR(busiest.total)} in the last 3 months.
            </p>
            <div className="mt-4 space-y-2">
              {weekDays.map((d) => (
                <div key={d.day} className="flex items-center gap-2.5 text-[13px]">
                  <span className="w-9 shrink-0 font-bold text-gray-500">{d.day}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#edf2ef]">
                    <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(d.total / maxWeekday) * 100}%`, backgroundColor: d.day === busiest.day ? '#e11d48' : '#007D51' }} />
                  </div>
                  <span className="w-[86px] shrink-0 text-right font-semibold text-gray-600">{formatPKR(d.total)}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <EmptyState icon="calendar" title="No spending yet" body="Add some expenses and this will show your costliest day." />
        )}
      </Card>

      {/* When you spend most (time of day) */}
      <Card>
        <SectionHeader title="When You Spend Most" />
        <p className="mt-1 text-xs text-gray-400">Spending by time of day in {monthLabel(ym)}</p>
        {(() => {
          const st = spendingTime(data, ym)
          const maxPart = Math.max(1, ...st.parts.map((p) => p.total))
          if (!st.top) return <EmptyState icon="clock" title="No spending yet" body="Add some expenses and this will show your costliest time of day." />
          return (
            <>
              <p className="mt-3 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-bold text-[#222222]">
                You spend most in the {st.top.toLowerCase()}.
              </p>
              <div className="mt-4 space-y-2">
                {st.parts.map((p) => (
                  <div key={p.part} className="flex items-center gap-2.5 text-[13px]">
                    <span className="w-[86px] shrink-0 font-bold text-gray-500">{p.part}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#edf2ef]">
                      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(p.total / maxPart) * 100}%`, backgroundColor: p.part === st.top ? '#e11d48' : '#007D51' }} />
                    </div>
                    <span className="w-[86px] shrink-0 text-right font-semibold text-gray-600">{formatPKR(p.total)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-gray-400">
                Morning 5–12 · Afternoon 12–5 · Evening 5–9 · Night 9–5
                {st.noTimeCount > 0 ? ` · ${st.noTimeCount} ${st.noTimeCount === 1 ? 'entry has' : 'entries have'} no time and ${st.noTimeCount === 1 ? 'is' : 'are'} not counted` : ''}
              </p>
            </>
          )
        })()}
      </Card>

      {/* Salary Card + biggest purchase (this cycle / last 7 days) */}
      {(() => {
        const salary = data.salary > 0 ? salaryCard(data) : null
        const biggest = biggestPurchase(data)
        const biggestCat = biggest ? data.categories.find((c) => c.id === biggest.categoryId)?.name : null
        if (!salary && !biggest) return null
        return (
          <Card>
            <SectionHeader title="Salary Card" />
            {salary ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div className="flex min-w-0 justify-between gap-2"><span className="truncate text-gray-500">Salary came</span><span className="shrink-0 font-bold text-[#222222]">{formatPKR(salary.income)}</span></div>
                  <div className="flex min-w-0 justify-between gap-2"><span className="truncate text-gray-500">Spent</span><span className="shrink-0 font-bold text-[#222222]">{formatPKR(salary.spent)}</span></div>
                  <div className="flex min-w-0 justify-between gap-2"><span className="truncate text-gray-500">Saved</span><span className="shrink-0 font-bold text-[#222222]">{formatPKR(Math.max(0, salary.saved))}</span></div>
                  <div className="flex min-w-0 justify-between gap-2"><span className="truncate text-gray-500">Given to people</span><span className="shrink-0 font-bold text-[#222222]">{formatPKR(salary.udhaarGiven)}</span></div>
                  <div className="col-span-2 flex justify-between gap-2 border-t border-gray-100 pt-2"><span className="font-bold text-[#222222]">Left</span><span className="shrink-0 font-extrabold text-[#130B59]">{formatPKR(salary.left)}</span></div>
                </div>
                {salary.topCategories.length > 0 ? (
                  <p className="mt-3 text-sm text-gray-600">Most money went on {salary.topCategories.map((c) => `${c.name} (${formatPKR(c.amount)})`).join(', ')}.</p>
                ) : null}
              </>
            ) : null}
            {biggest ? (
              <p className="mt-3 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-bold text-[#222222]">
                Biggest purchase this week: {biggest.note || biggestCat || 'Expense'} — {formatPKR(biggest.amount)} ({formatDateLabel(biggest.date)}).
              </p>
            ) : null}
          </Card>
        )
      })()}

      {familyTotals.length > 0 && household ? (
        <Card>
          <SectionHeader title="Family Spending" />
          <p className="mt-1 text-xs text-gray-400">
            Home spending in {monthLabel(ym)}: {formatPKR(household.total)} total (same phone)
          </p>
          <div className="mt-3 space-y-3.5">
            {household.shares.map((share) => {
              const totals = familyTotals.find((t) => t.member.id === share.memberId)
              return (
                <div key={share.memberId}>
                  <div className="flex items-center gap-3">
                    <Avatar name={share.name} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold text-[#222222]">{share.name}</div>
                      <div className="text-xs text-gray-400">
                        {share.topCategoryName ? `Most on ${share.topCategoryName}` : 'No spending yet'}
                        {totals && totals.income > 0 ? ` · Income ${formatPKR(totals.income)}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-extrabold text-[#130B59]">{formatPKR(share.spent)}</div>
                      <div className="text-[11px] font-bold text-gray-400">{share.pct}% of home</div>
                    </div>
                  </div>
                  <div className="ml-[54px] mt-1.5 h-2 overflow-hidden rounded-full bg-[#edf2ef]">
                    <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${share.pct}%`, backgroundColor: share.color }} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      ) : null}

      <Card>
        <SectionHeader title="Spending by Category" />
        {segments.length === 0 ? (
          <EmptyState icon="pie" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
        ) : (
          <div className="mt-3">
            <DonutChart segments={segments} centerLabel={formatPKR(summary.expense)} centerSub={`spent in ${monthLabel(ym)}`} />
          </div>
        )}
      </Card>

      {/* Spending by label */}
      {(() => {
        const labels = labelTotals(data, ym)
        if (labels.length === 0) return null
        const maxLabel = Math.max(1, ...labels.map((l) => l.total))
        return (
          <Card>
            <SectionHeader title="Spending by Label" />
            <p className="mt-1 text-xs text-gray-400">Labels on your expenses in {monthLabel(ym)}</p>
            <div className="mt-4 space-y-2">
              {labels.map((l) => (
                <div key={l.label} className="flex items-center gap-2.5 text-[13px]">
                  <span className="w-[86px] shrink-0 truncate font-bold text-gray-500">{l.label}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#edf2ef]">
                    <div className="h-full rounded-full bg-[#007D51] transition-[width] duration-500" style={{ width: `${(l.total / maxLabel) * 100}%` }} />
                  </div>
                  <span className="w-[86px] shrink-0 text-right font-semibold text-gray-600">{formatPKR(l.total)}</span>
                </div>
              ))}
            </div>
          </Card>
        )
      })()}

      <Card>
        <SectionHeader title="Daily Spending" />
        <div className="mt-3">
          <TrendChart daily={daily} />
        </div>
      </Card>

      <Card>
        <SectionHeader title="Spending by Week" />
        {heatRows.length === 0 ? (
          <EmptyState icon="grid" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
        ) : (
          <div className="mt-3">
            <Heatmap rows={heatRows} />
          </div>
        )}
      </Card>

      <Card>
        <SectionHeader title="This Month vs Last Month" />
        {(summary.expense > 0 || prevSummary.expense > 0) ? (
          <p className="mt-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-bold text-[#222222]">
            {compareDiff === 0
              ? 'Same spending as last month.'
              : `${formatPKR(Math.abs(compareDiff))} ${compareDiff > 0 ? 'more' : 'less'} spent than last month${comparePct != null ? ` (${comparePct}%)` : ''}.`}
          </p>
        ) : null}
        {deltas.length === 0 ? (
          <EmptyState icon="swap" title="Nothing to compare yet" body="Add expenses in two months and the comparison will appear here." />
        ) : (
          <div className="mt-2 divide-y divide-[#f0f4f1]">
            {deltas.map((d) => {
              const diff = d.now - d.before
              return (
                <div key={d.name} className="flex items-center gap-2.5 py-3 text-sm">
                  <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ backgroundColor: d.color }} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-gray-700">{d.name}</span>
                  <span className="text-gray-400">{formatPKR(d.before)} → <span className="font-bold text-[#222222]">{formatPKR(d.now)}</span></span>
                  <span className={`w-[92px] shrink-0 text-right font-extrabold ${diff > 0 ? 'text-red-600' : diff < 0 ? 'text-[#007D51]' : 'text-gray-400'}`}>
                    {diff === 0 ? 'No change' : `${diff > 0 ? '+' : '−'}${formatPKR(Math.abs(diff))}`}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <div>
        <SectionHeader title="Big Expenses" />
        <Card className="mt-3 !p-2">
          {top.length === 0 ? (
            <EmptyState icon="receipt" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
          ) : (
            <div className="divide-y divide-[#f0f4f1] px-3">
              {top.map((tx) => (
                <TxRow key={tx.id} tx={tx} />
              ))}
            </div>
          )}
        </Card>
        {top.length > 0 ? <p className="mt-2 px-1 text-xs text-gray-400">Largest single expense: {formatDateLabel(top[0].date)}</p> : null}
      </div>
    </div>
  )
}

/** Hand-rolled SVG: monthly saved bars + cumulative line. */
function SavingsChart({ rows }: { rows: ReturnType<typeof monthlySavings> }) {
  const W = 320
  const H = 150
  const PAD = 8
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.saved)), ...rows.map((r) => Math.abs(r.cumulative)))
  const zeroY = H / 2
  const scale = (v: number) => (v / maxAbs) * (H / 2 - PAD)
  const stepX = W / rows.length
  const barW = Math.min(30, stepX * 0.55)
  const points = rows.map((r, i) => `${stepX * i + stepX / 2},${zeroY - scale(r.cumulative)}`).join(' ')
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Savings graph">
        <line x1={0} y1={zeroY} x2={W} y2={zeroY} stroke="#e2e8e4" strokeWidth={1} />
        {rows.map((r, i) => {
          const x = stepX * i + stepX / 2 - barW / 2
          const h = Math.abs(scale(r.saved))
          const y = r.saved >= 0 ? zeroY - h : zeroY
          return <rect key={r.ym} x={x} y={y} width={barW} height={Math.max(h, 2)} rx={4} fill={r.saved >= 0 ? '#007D51' : '#e11d48'} opacity={0.85} />
        })}
        <polyline points={points} fill="none" stroke="#130B59" strokeWidth={2.2} strokeLinejoin="round" />
        {rows.map((r, i) => (
          <circle key={`c-${r.ym}`} cx={stepX * i + stepX / 2} cy={zeroY - scale(r.cumulative)} r={3.2} fill="#130B59" />
        ))}
      </svg>
      <div className="mt-1 flex">
        {rows.map((r) => (
          <div key={r.ym} className="min-w-0 flex-1 px-0.5 text-center">
            <div className="truncate text-[10px] font-bold text-gray-400">{r.label.split(' ')[0]}</div>
            <div className={`truncate text-[10px] font-extrabold ${r.saved >= 0 ? 'text-[#007D51]' : 'text-red-600'}`}>{formatPKR(r.saved)}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-gray-400">Green bars = saved that month · dark line = total saved so far ({formatPKR(rows[rows.length - 1]?.cumulative ?? 0)})</p>
    </div>
  )
}

function deltaText(now: number, before: number): string {
  const diff = now - before
  if (diff === 0) return 'same as last month'
  return `${diff > 0 ? '▲' : '▼'} ${formatPKR(Math.abs(diff))} vs last`
}
