import { useMemo } from 'react'
import { IDEA_BANK, ideasForDate } from '../lib/ideas'
import { formatDateLabel, todayISO } from '../lib/format'
import { Card, HeroCard, IconTile, Pill } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Business Ideas — 12 fresh ideas every day (small businesses in
 * Pakistan + online earning skills). The list changes by itself daily;
 * no internet needed. Free for everyone.
 */
export function IdeasScreen() {
  const today = todayISO()
  const ideas = useMemo(() => ideasForDate(today), [today])

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
          <Icon name="spark" size={14} />
          Business Ideas
        </div>
        <div className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight">12 new ideas today</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {formatDateLabel(today)} · New list comes tomorrow by itself
        </div>
      </HeroCard>

      <div className="space-y-3">
        {ideas.map((idea, i) => (
          <Card key={idea.title} className="!p-4">
            <div className="flex items-start gap-3.5">
              <IconTile
                icon={idea.type === 'Business' ? 'store' : 'globe'}
                color={idea.type === 'Business' ? '#007D51' : '#130B59'}
                size={44}
                iconSize={20}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-extrabold leading-snug text-[#222222]">
                  {i + 1}. {idea.title}
                </div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">{idea.line}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Pill tone={idea.type === 'Business' ? 'green' : 'navy'}>{idea.type}</Pill>
                  <Pill tone={idea.cost === 'Low' ? 'amber' : 'neutral'}>{idea.cost} cost</Pill>
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <p className="px-1 text-center text-[11px] font-medium text-gray-400">
        {IDEA_BANK.length} ideas in the full list · 12 shown every day
      </p>
    </div>
  )
}
