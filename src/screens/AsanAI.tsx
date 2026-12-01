import { useState } from 'react'
import { useStore } from '../lib/store'
import { approvedNews } from '../lib/news'
import { formatDateLabel } from '../lib/format'
import { APP_LINK } from '../lib/plan'
import { Card, HeroCard, IconTile, Pill, SectionHeader } from '../components/ui'
import { Icon } from '../components/icons'
import { PosOfferCard, shopWhatsAppLink } from './Shop'

const SERVICES = [
  { icon: 'globe' as const, color: '#2563eb', title: 'Websites', text: 'A website for your shop or business.' },
  { icon: 'store' as const, color: '#007D51', title: 'Shop Software (POS)', text: 'Billing, stock and reports for your shop.' },
  { icon: 'image' as const, color: '#db2777', title: 'Videos', text: 'Short videos to show your work to people.' },
  { icon: 'phone' as const, color: '#7c3aed', title: 'Mobile Apps', text: 'Apps like this one, made for your work.' },
]

/** "About AsanAI" — what AsanAI makes, in simple words. Always visible (not a paid feature). */
export function AsanAIScreen() {
  const { data, update } = useStore()
  const [shared, setShared] = useState('')
  const news = approvedNews(data.newsCache ?? [])
  const seen = new Set(data.newsSeenIds ?? [])
  const contactLink = shopWhatsAppLink('Hello AsanAI, I want to ask about your services.')

  async function shareApp() {
    const text = `Try Asaan Hisab — a free app to track your daily money on your phone. ${APP_LINK}`
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Asaan Hisab', text, url: APP_LINK })
        setShared('Shared.')
        return
      }
    } catch {
      // share sheet closed — fall through to WhatsApp link
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
    setShared('WhatsApp opened — pick a friend and tap Send.')
  }

  async function markNewsSeen() {
    const ids = news.map((n) => n.id)
    if (ids.every((id) => seen.has(id))) return
    await update({ ...data, newsSeenIds: [...new Set([...(data.newsSeenIds ?? []), ...ids])] })
  }

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="flex items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-white/20 text-[24px] font-extrabold backdrop-blur-sm">A</span>
          <div className="min-w-0">
            <div className="text-[18px] font-extrabold leading-tight tracking-tight">AsanAI</div>
            <div className="text-[13px] leading-relaxed text-white/80">We make software for shops and small business.</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {contactLink ? (
            <a href={contactLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-[0.98]">
              <Icon name="chat" size={15} strokeWidth={2.1} /> Chat on WhatsApp
            </a>
          ) : null}
          <a href="https://asanaipos.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98]">
            asanaipos.com
          </a>
        </div>
      </HeroCard>

      <SectionHeader title="What We Make" />
      <div className="space-y-3">
        {SERVICES.map((s) => (
          <Card key={s.title} className="flex items-center gap-3.5 !p-4">
            <IconTile icon={s.icon} color={s.color} size={48} iconSize={22} />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-extrabold text-[#222222]">{s.title}</div>
              <div className="text-[13px] leading-relaxed text-gray-500">{s.text}</div>
            </div>
          </Card>
        ))}
      </div>

      <PosOfferCard />

      {news.length > 0 ? (
        <>
          <SectionHeader title="AsanAI News" />
          <Card className="!p-4">
            <div className="space-y-3">
              {news.map((n) => (
                <div key={n.id} className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#007D51]/10 text-[#007D51]">
                    <Icon name="megaphone" size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#222222]">{n.text}</span>
                      {!seen.has(n.id) ? <Pill tone="green">New</Pill> : null}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-400">{formatDateLabel(n.date)}</div>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => void markNewsSeen()} className="mt-2 flex min-h-[44px] items-center text-sm font-bold text-[#007D51]">
              Mark as read
            </button>
          </Card>
        </>
      ) : null}

      <Card className="!p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#db2777]/10 text-[#db2777]">
            <Icon name="share" size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-extrabold text-[#222222]">Share App</div>
            <div className="text-[13px] text-gray-500">Send Asaan Hisab to a friend.</div>
          </div>
        </div>
        <button type="button" onClick={() => void shareApp()} className="mt-3 w-full rounded-full bg-[#007D51] px-4 py-3 text-sm font-extrabold text-white transition active:scale-[0.98]">
          Share App
        </button>
        {shared ? <p className="mt-2 text-center text-xs font-semibold text-gray-500">{shared}</p> : null}
      </Card>
    </div>
  )
}
