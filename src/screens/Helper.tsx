import { useEffect, useRef, useState } from 'react'
import type { FeatureView } from '../lib/types'
import { useStore } from '../lib/store'
import { HELPER_EXAMPLES, parseHelperCommand, type HelperResult } from '../lib/helper'
import { listenOnce, speechRecognitionAvailable } from '../lib/voice'
import { Card, GhostButton, PrimaryButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

interface Msg {
  id: number
  from: 'user' | 'helper'
  text: string
  confirm?: Extract<HelperResult, { kind: 'confirm' }>
  done?: boolean
}

let msgId = 0

/**
 * Ask Helper — tell it what to do (type or speak). Every action that
 * changes money first shows a confirm card; nothing happens without
 * the user tapping Confirm.
 */
export function HelperScreen({ onNavigate }: { onNavigate: (view: FeatureView) => void }) {
  const { data, update } = useStore()
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: ++msgId, from: 'helper', text: 'Hello! Tell me what to do — for example "chai 100", "balance kitna hai?" or "how to add a bill?" I will always show a card first before changing anything.' },
  ])
  const [input, setInput] = useState('')
  const [listening, setListening] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const micOk = speechRecognitionAvailable()

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs])

  function send(raw: string) {
    const text = raw.trim()
    if (!text) return
    setInput('')
    const result = parseHelperCommand(text, data)
    const userMsg: Msg = { id: ++msgId, from: 'user', text }
    if (result.kind === 'open') {
      setMsgs((m) => [...m, userMsg, { id: ++msgId, from: 'helper', text: `Opening ${result.label}…` }])
      window.setTimeout(() => onNavigate(result.view), 350)
      return
    }
    if (result.kind === 'confirm') {
      setMsgs((m) => [...m, userMsg, { id: ++msgId, from: 'helper', text: result.summary, confirm: result }])
      return
    }
    setMsgs((m) => [...m, userMsg, { id: ++msgId, from: 'helper', text: result.text }])
  }

  async function confirmMsg(msg: Msg) {
    if (!msg.confirm || msg.done) return
    await update(msg.confirm.apply(data))
    setMsgs((m) => [
      ...m.map((x) => (x.id === msg.id ? { ...x, done: true } : x)),
      { id: ++msgId, from: 'helper', text: 'Done.' },
    ])
  }

  function cancelMsg(msg: Msg) {
    setMsgs((m) => [
      ...m.map((x) => (x.id === msg.id ? { ...x, done: true } : x)),
      { id: ++msgId, from: 'helper', text: 'Okay, nothing changed.' },
    ])
  }

  async function mic() {
    if (listening) return
    setListening(true)
    try {
      let transcript: string
      try {
        transcript = await listenOnce('ur-PK')
      } catch {
        transcript = await listenOnce('en-US')
      }
      send(transcript)
    } catch {
      setMsgs((m) => [...m, { id: ++msgId, from: 'helper', text: 'I could not hear that. Please type it instead.' }])
    } finally {
      setListening(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="!p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#130B59] text-white">
            <Icon name="spark" size={21} />
          </span>
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold text-[#222222]">Ask Helper</div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">Type or speak in English, Roman Urdu or Urdu. The helper works on your phone — no internet needed.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {HELPER_EXAMPLES.slice(0, 6).map((ex) => (
            <button key={ex} type="button" onClick={() => send(ex)} className="flex min-h-[44px] items-center rounded-full bg-[#eef3f0] px-3.5 py-2.5 text-xs font-bold text-[#130B59] transition active:scale-95">
              {ex}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-4">
        {msgs.map((msg) => (
          <div key={msg.id} className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] whitespace-pre-line rounded-[20px] px-4 py-3 text-[13px] leading-relaxed font-semibold ${
                msg.from === 'user' ? 'rounded-br-md bg-[#007D51] text-white' : 'rounded-bl-md bg-white text-[#222222] card-shadow'
              }`}
            >
              {msg.text}
              {msg.confirm ? (
                <div className="mt-3 rounded-2xl bg-[#f5f8f6] px-3.5 py-3 text-[#222222]">
                  <div className="text-sm font-bold">{msg.confirm.detail}</div>
                  {!msg.done ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <PrimaryButton onClick={() => void confirmMsg(msg)}>Confirm</PrimaryButton>
                      <GhostButton onClick={() => cancelMsg(msg)}>Cancel</GhostButton>
                    </div>
                  ) : (
                    <div className="mt-2 text-xs font-bold text-gray-400">Finished</div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="sticky bottom-24 flex items-center gap-2">
        <input
          className={`${inputCls} flex-1`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') send(input)
          }}
          placeholder='Try: "chai 100" or "balance kitna hai?"'
        />
        {micOk ? (
          <button type="button" onClick={() => void mic()} aria-label="Speak" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 ${listening ? 'bg-[#e11d48]' : 'bg-[#130B59]'}`}>
            <Icon name="mic" size={20} />
          </button>
        ) : null}
        <button type="button" onClick={() => send(input)} aria-label="Send" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white transition active:scale-95">
          <Icon name="send" size={20} />
        </button>
      </div>
    </div>
  )
}
