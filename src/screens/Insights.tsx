import { useMemo } from 'react'
import { useStore } from '../lib/store'
import { generateInsights, type InsightTone } from '../lib/insights'
import { Card } from '../components/ui'

const TONE_STYLES: Record<InsightTone, { chip: string; label: string; border: string }> = {
  good: { chip: 'bg-emerald-100 text-emerald-800', label: 'Good', border: 'border-l-emerald-500' },
  warn: { chip: 'bg-amber-100 text-amber-800', label: 'Attention', border: 'border-l-amber-500' },
  info: { chip: 'bg-indigo-100 text-indigo-800', label: 'Info', border: 'border-l-[#130B59]' },
}

export function InsightsScreen() {
  const { data } = useStore()
  const insights = useMemo(() => generateInsights(data), [data])

  return (
    <div className="space-y-4">
      <p className="px-1 text-sm text-gray-600">
        Smart Insights are calculated on this device from your own data — no internet, no data leaves your phone.
      </p>
      {insights.map((insight) => {
        const tone = TONE_STYLES[insight.tone]
        return (
          <Card key={insight.id} className={`border-l-4 ${tone.border} !p-4`}>
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-bold text-[#222222]">{insight.title}</h2>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone.chip}`}>{tone.label}</span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-700">{insight.body}</p>
          </Card>
        )
      })}
    </div>
  )
}
