'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { usePathname } from 'next/navigation'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import { WELCOME_MESSAGE, SUGGESTED_QUESTIONS } from '@/lib/support-kb'
import RichText from '@/components/RichText'
import { useT } from './LangProvider'

export default function SupportChat() {
  const tr = useT()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/support/chat' }),
  })

  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  async function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    setInput('')
    if (ticketId) {
      // Con ticket abierto, el mensaje va al equipo (queda en el ticket y les llega por correo).
      await fetch(`/api/conversations/${ticketId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: t }) }).catch(() => {})
      loadTicket()
      return
    }
    sendMessage({ text: t })
  }

  // ¿Algún ticket se abrió en esta conversación?
  const ticketPart = messages.flatMap(m => m.parts).find(p => (p as any).type === 'tool-escalarAAgente' && (p as any).output?.creado) as any
  const ticketAbierto = !!ticketPart
  const ticketId: number | null = ticketPart?.output?.conversationId ?? null

  // Respuestas del equipo dentro del chat (se consultan cada 15 s mientras está abierto).
  // Tras abrir el ticket, el chat muestra el hilo del ticket (usuario, equipo y Chigüi) y lo que se escribe va al equipo.
  const [ticketMsgs, setTicketMsgs] = useState<{ id: number; senderId: number; senderName: string; senderRole: string; body: string; mine: boolean }[]>([])
  const loadTicket = useCallback(() => {
    if (!ticketId) return
    fetch(`/api/conversations/${ticketId}`).then(r => r.ok ? r.json() : null).then(c => {
      if (c?.messages) setTicketMsgs(c.messages.slice(1).map((m: any) => ({ ...m, mine: m.senderId === c.userId && !String(m.senderName).startsWith('Chigüi') })))
    }).catch(() => {})
  }, [ticketId])
  useEffect(() => {
    if (!open || !ticketId) return
    loadTicket()
    const t = setInterval(loadTicket, 15_000)
    return () => clearInterval(t)
  }, [open, ticketId, loadTicket])

  // Al abrir: ¿hay tickets anteriores con respuestas sin leer?
  const [pending, setPending] = useState<{ id: number; subject: string }[]>([])
  useEffect(() => {
    if (!open) return
    fetch('/api/conversations').then(r => r.ok ? r.json() : []).then((list: any[]) => {
      if (Array.isArray(list)) setPending(list.filter(c => c.type === 'support' && c.unread > 0 && c.id !== ticketId).map(c => ({ id: c.id, subject: c.subject })))
    }).catch(() => {})
  }, [open, ticketId])

  // Dentro de un chat (y en Ayuda, que ya trae a Chigüi) el botón flotante tapaba la caja de escribir.
  const path = usePathname()
  if (!open && (/^\/mensajes\/.+/.test(path) || path === '/dashboard/ayuda')) return null

  return (
    <>
      <style>{`
        .sc-fab{position:fixed;bottom:1.5rem;right:1.5rem;z-index:900;width:60px;height:60px;border-radius:50%;border:none;cursor:pointer;background:linear-gradient(135deg,#E67E22,#C96510);color:#fff;box-shadow:0 12px 30px rgba(230,126,34,0.4),0 4px 12px rgba(26,43,76,0.2);display:flex;align-items:center;justify-content:center;transition:transform .2s,box-shadow .2s;}
        @media(hover:hover) and (pointer:fine){ .sc-fab:hover{transform:translateY(-3px) scale(1.04);box-shadow:0 18px 42px rgba(230,126,34,0.5);} }
        .sc-fab.sc-fab{border-radius:50% !important;padding:0;width:64px;height:64px;border:3px solid #fff;background:#FBDDB4;}
        .sc-fab-img{width:100%;height:100%;border-radius:50%;display:block;}
        .sc-fab-dot{z-index:1;position:absolute;top:2px;right:2px;width:14px;height:14px;background:#10b981;border:2.5px solid #fff;border-radius:50%;}
        .sc-panel{position:fixed;bottom:1.5rem;right:1.5rem;z-index:901;width:min(390px,calc(100vw - 2rem));height:min(600px,calc(100vh - 3rem));background:#FDFBF7;border-radius:12px;box-shadow:0 24px 70px rgba(26,43,76,0.28);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(26,43,76,0.08);font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;animation:scIn .22s cubic-bezier(.16,1,.3,1);}
        @keyframes scIn{from{opacity:0;transform:translateY(16px) scale(.97);}to{opacity:1;transform:none;}}
        .sc-head{background:linear-gradient(135deg,#1A2B4C,#24395f);color:#fff;padding:1rem 1.1rem;display:flex;align-items:center;gap:.7rem;}
        .sc-ava{width:42px;height:42px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.85);display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0;}
        .sc-ava img,.sc-mini-ava img{width:100%;height:100%;display:block;}
        .sc-title{font-weight:800;font-size:.95rem;letter-spacing:-.01em;}
        .sc-sub{font-size:.72rem;color:rgba(255,255,255,.7);display:flex;align-items:center;gap:.35rem;margin-top:1px;}
        .sc-online{width:7px;height:7px;border-radius:50%;background:#34d399;display:inline-block;}
        .sc-x{margin-left:auto;background:rgba(255,255,255,.12);border:none;color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:1rem;display:flex;align-items:center;justify-content:center;transition:background .15s;}
        .sc-x:hover{background:rgba(255,255,255,.22);}
        .sc-body{flex:1;overflow-y:auto;padding:1.1rem;display:flex;flex-direction:column;gap:.7rem;}
        .sc-row{display:flex;gap:.5rem;max-width:88%;}
        .sc-row.me{align-self:flex-end;flex-direction:row-reverse;}
        .sc-bub{padding:.65rem .85rem;border-radius:10px;font-size:.86rem;line-height:1.5;white-space:pre-wrap;word-break:break-word;}
        .sc-row.ai .sc-bub{background:#fff;border:1px solid rgba(26,43,76,0.08);color:#1A2B4C;border-bottom-left-radius:4px;}
        .sc-row.me .sc-bub{background:linear-gradient(135deg,#E67E22,#C96510);color:#fff;border-bottom-right-radius:4px;}
        .sc-mini-ava{width:28px;height:28px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:.78rem;flex-shrink:0;align-self:flex-end;}
        .sc-ticket{align-self:center;background:rgba(16,185,129,.1);border:1px solid rgba(16,185,129,.3);color:#0f9d6b;font-size:.74rem;font-weight:600;padding:.4rem .8rem;border-radius:99px;display:flex;align-items:center;gap:.4rem;}
        .sc-sugs{display:flex;flex-direction:column;gap:.45rem;margin-top:.3rem;}
        .sc-sug{text-align:left;background:#fff;border:1px solid rgba(26,43,76,0.1);color:#1A2B4C;font-size:.82rem;font-weight:500;padding:.6rem .8rem;border-radius:12px;cursor:pointer;transition:transform .15s var(--ease-out),background-color .15s ease,color .15s ease,border-color .15s ease,box-shadow .15s ease,opacity .15s ease;font-family:inherit;}
        .sc-sug:hover{border-color:#E67E22;background:rgba(230,126,34,.05);}
        .sc-dots{display:flex;gap:4px;padding:.3rem .2rem;}
        .sc-dots span{width:7px;height:7px;border-radius:50%;background:#c4ccd8;animation:scBlink 1.2s infinite;}
        .sc-dots span:nth-child(2){animation-delay:.2s;}
        .sc-dots span:nth-child(3){animation-delay:.4s;}
        @keyframes scBlink{0%,60%,100%{opacity:.3;}30%{opacity:1;}}
        .sc-foot{padding:.8rem;border-top:1px solid rgba(26,43,76,0.07);background:#fff;}
        .sc-form{display:flex;gap:.5rem;align-items:flex-end;}
        .sc-input{flex:1;border:1.5px solid rgba(26,43,76,0.12);border-radius:10px;padding:.6rem .8rem;font-family:inherit;font-size:.86rem;color:#1A2B4C;outline:none;resize:none;max-height:90px;transition:border .15s;}
        .sc-input:focus{border-color:#E67E22;}
        .sc-send{width:40px;height:40px;border-radius:11px;border:none;background:linear-gradient(135deg,#E67E22,#C96510);color:#fff;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:opacity .15s,transform .15s;}
        .sc-send:disabled{opacity:.4;cursor:not-allowed;}
        @media(hover:hover) and (pointer:fine){ .sc-send:not(:disabled):hover{transform:scale(1.06);} }
        .sc-disc{font-size:.66rem;color:#9aa4b2;text-align:center;margin-top:.5rem;}
      `}</style>

      {!open && (
        <button className="sc-fab" onClick={() => setOpen(true)} aria-label={tr('Abrir ayuda de Chigüi')}>
          <span className="sc-fab-dot" />
          <img src="/images/chigui/chigui.svg" alt="" className="sc-fab-img" />
        </button>
      )}

      {open && (
        <div className="sc-panel">
          <div className="sc-head">
            <div className="sc-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>
            <div>
              <div className="sc-title">{tr('Chigüi · Ayuda RESER-VE')}</div>
              <div className="sc-sub"><span className="sc-online" /> {tr('En línea · el chigüire de RESER-VE')}</div>
            </div>
            <button className="sc-x" onClick={() => setOpen(false)} aria-label={tr('Cerrar')}>✕</button>
          </div>

          <div className="sc-body" ref={scrollRef}>
            {/* Bienvenida + sugerencias cuando no hay mensajes */}
            <div className="sc-row ai">
              <div className="sc-mini-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>
              <div className="sc-bub">{tr(WELCOME_MESSAGE)}</div>
            </div>
            {pending.map(p => (
              <a key={p.id} href={`/mensajes/${p.id}`} className="sc-ticket" style={{ textDecoration: 'none', display: 'flex' }}>
                {tr('El equipo te respondió en «{s}» · Ver →', { s: p.subject })}
              </a>
            ))}
            {messages.length === 0 && (
              <div className="sc-sugs">
                {SUGGESTED_QUESTIONS.map(q => (
                  <button key={q} className="sc-sug" onClick={() => send(tr(q))}>{tr(q)}</button>
                ))}
              </div>
            )}

            {messages.map(m => {
              const text = m.parts.filter(p => p.type === 'text').map(p => (p as any).text).join('')
              if (!text) return null
              return (
                <div key={m.id} className={`sc-row ${m.role === 'user' ? 'me' : 'ai'}`}>
                  {m.role !== 'user' && <div className="sc-mini-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>}
                  <div className="sc-bub"><RichText text={text} /></div>
                </div>
              )
            })}

            {ticketAbierto && (
              <div className="sc-ticket">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                {tr('Ticket abierto. Te avisamos por correo y aquí mismo cuando el equipo responda.')}
                {ticketId && <a href={`/mensajes/${ticketId}`} style={{ marginLeft: 6, fontWeight: 700, color: 'inherit' }}>{tr('Ver ticket →')}</a>}
              </div>
            )}
            {ticketMsgs.map(m => m.mine ? (
              <div key={`t-${m.id}`} className="sc-row me"><div className="sc-bub"><RichText text={m.body} /></div></div>
            ) : String(m.senderName).startsWith('Chigüi') ? (
              <div key={`t-${m.id}`} className="sc-row ai">
                <div className="sc-mini-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>
                <div className="sc-bub"><RichText text={m.body} /></div>
              </div>
            ) : (
              <div key={`t-${m.id}`} className="sc-row ai">
                <div className="sc-mini-ava" style={{ background: '#1A2B4C', color: 'white', fontWeight: 800, fontSize: '.7rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>R</div>
                <div className="sc-bub"><div style={{ fontSize: '.7rem', fontWeight: 800, color: '#E67E22', marginBottom: 2 }}>{m.senderName} · {tr('Equipo RESER-VE')}</div><RichText text={m.body} /></div>
              </div>
            ))}

            {busy && (
              <div className="sc-row ai">
                <div className="sc-mini-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>
                <div className="sc-bub"><div className="sc-dots"><span /><span /><span /></div></div>
              </div>
            )}

            {error && (
              <div className="sc-row ai">
                <div className="sc-mini-ava"><img src="/images/chigui/chigui.svg" alt="" /></div>
                <div className="sc-bub">{tr('Ups, tuve un problema para responder. Intenta de nuevo o escríbenos a hola@reser-ve.com.')}</div>
              </div>
            )}
          </div>

          <div className="sc-foot">
            <form className="sc-form" onSubmit={e => { e.preventDefault(); send(input) }}>
              <textarea
                className="sc-input"
                placeholder={ticketId ? tr('Escribe al equipo de RESER-VE…') : tr('Escribe tu mensaje…')}
                value={input}
                rows={1}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
              />
              <button className="sc-send" type="submit" disabled={busy || !input.trim()} aria-label="Enviar">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              </button>
            </form>
            <div className="sc-disc">{tr('IA de RESER-VE · puede cometer errores')}</div>
          </div>
        </div>
      )}
    </>
  )
}
