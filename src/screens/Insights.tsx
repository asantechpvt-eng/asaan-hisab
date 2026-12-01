import { useMemo } from 'react'
import { useStore } from '../lib/store'
import { generateInsights, type InsightTone } from '../lib/insights'
import { Card, EmptyState, IconTile, Pill } from '../components/ui'
import type { IconName } from '../components/icons'

const TONE_STYLES: Record<InsightTone, { chip: 'green' | 'amber' | 'navy'; label: string; icon: IconName; color: string }> = {
  good: { chip: 'green', label: 'Good', icon: 'check', color: '#007D51' },
  warn: { chip: 'amber', label: 'Careful', icon: 'alert', color: '#d97706' },
  info: { chip: 'navy', label: 'Info', icon: 'spark', color: '#130B59' },
}

export function InsightsScreen() {
  const { data } = useStore()
  const insights = useMemo(() => generateInsights(data), [data])

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-[18px] bg-[#eef0ff] px-4 py-3.5">
        <IconTile icon="shield" color="#130B59" pastel size={38} iconSize={19} />
        <p className="text-sm leading-relaxed text-gray-700">
          Tips are worked out on this phone from your own data — no internet, nothing leaves your phone.
        </p>
      </div>
      {insights.length === 0 ? (
        <Card>
          <EmptyState icon="spark" title="No tips yet" body="Add some income and expenses and tips about your money will appear here." />
        </Card>
      ) : null}
      {insights.map((insight) => {
        const tone = TONE_STYLES[insight.tone]
        return (
          <Card key={insight.id} className="!p-4">
            <div className="flex items-start gap-3.5">
              <IconTile icon={tone.icon} color={tone.color} pastel size={48} iconSize={22} className="rounded-[16px]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-[15px] font-extrabold leading-snug text-[#222222]">{insight.title}</h2>
                  <Pill tone={tone.chip} className="shrink-0">{tone.label}</Pill>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">{insight.body}</p>
              </div>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
