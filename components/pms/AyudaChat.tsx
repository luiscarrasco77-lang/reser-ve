'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import RichText from '@/components/RichText'
import { HOST_SUGGESTIONS } from '@/lib/host-guide'

// Asistente de Ayuda del posadero: va dentro de la página (no flotante), con letra grande
// y preguntas de ejemplo para quien no sabe por dónde empezar.
export default function AyudaChat() {
  const [input, setInput] = useState('')
  const bodyRef = useRef<HTMLDivElement>(null)
  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/support/chat', body: { mode: 'host' } }), [])
  const { messages, sendMessage, status, error } = useChat({ transport })
  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    const el = bodyRef.current
    if (el && messages.length) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])

  function send(text: string) {
    const t = text.trim()
    if (!t || busy) return
    setInput('')
    sendMessage({ text: t })
  }

  const ticket = messages.flatMap(m => m.parts).find(p => (p as any).type === 'tool-escalarAAgente' && (p as any).output?.creado) as any

  return (
    <section className="ach" aria-label="Pregúntale al asistente">
      <style>{`
        .ach{background:#fff;border:1.5px solid rgba(26,43,76,.1);border-radius:12px;margin-bottom:1.4rem;overflow:hidden;box-shadow:0 10px 30px rgba(26,43,76,.06)}
        .ach-head{display:flex;align-items:center;gap:.8rem;padding:1rem 1.2rem;border-bottom:1px solid rgba(26,43,76,.07)}
        .ach-head img{width:46px;height:46px;border-radius:50%;flex:none;background:#FBDDB4}
        .ach-head h2{margin:0;font-family:'Playfair Display',Georgia,serif;font-size:1.3rem;color:#1A2B4C}
        .ach-head p{margin:.1rem 0 0;color:#5B6678;font-size:.92rem}
        .ach-body{max-height:440px;overflow-y:auto;padding:1rem 1.2rem;display:flex;flex-direction:column;gap:.75rem}
        .ach-row{max-width:92%;padding:.75rem .95rem;border-radius:12px;font-size:1rem;line-height:1.6;white-space:pre-wrap;word-break:break-word}
        .ach-row.ai{background:#F6F2EC;color:#1A2B4C;align-self:flex-start;border-bottom-left-radius:4px}
        .ach-row.me{background:#1A2B4C;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
        .ach-sugs{display:flex;flex-wrap:wrap;gap:.5rem}
        .ach .ach-sug{background:#fff;border:1.5px solid rgba(26,43,76,.14);color:#1A2B4C;font:inherit;font-size:.95rem;font-weight:600;padding:.6rem .9rem;cursor:pointer;text-align:left;transition:border-color .15s ease,background-color .15s ease,transform .12s ease}
        .ach .ach-sug:active{transform:scale(.98)}
        @media(hover:hover) and (pointer:fine){.ach .ach-sug:hover{border-color:#E67E22;background:rgba(230,126,34,.06)}}
        .ach-dots{display:inline-flex;gap:5px}.ach-dots span{width:8px;height:8px;border-radius:50%;background:#B7BFCC;animation:achB 1.2s infinite}
        .ach-dots span:nth-child(2){animation-delay:.2s}.ach-dots span:nth-child(3){animation-delay:.4s}
        @keyframes achB{0%,60%,100%{opacity:.3}30%{opacity:1}}
        @media(prefers-reduced-motion:reduce){.ach-dots span{animation:none;opacity:.6}}
        .ach-ok{align-self:center;background:rgba(16,185,129,.1);color:#067647;font-weight:700;font-size:.9rem;padding:.5rem .9rem;border-radius:99px}
        .ach-foot{display:flex;gap:.6rem;padding:.9rem 1.2rem;border-top:1px solid rgba(26,43,76,.07);background:#FDFBF7;align-items:flex-end}
        .ach-in{flex:1;border:1.5px solid rgba(26,43,76,.16);border-radius:10px;padding:.75rem .9rem;font:inherit;font-size:1rem;color:#1A2B4C;resize:none;min-height:48px;max-height:140px;outline:none;background:#fff}
        .ach-in:focus{border-color:#E67E22}
        .ach .ach-send{flex:none;min-height:48px;padding:0 1.2rem;border:none;background:#E67E22;color:#fff;font:inherit;font-weight:800;font-size:1rem;cursor:pointer}
        .ach .ach-send:disabled{opacity:.45;cursor:not-allowed}
        .ach-disc{font-size:.78rem;color:#5E6A7D;padding:0 1.2rem .8rem;background:#FDFBF7}
      `}</style>
      <div className="ach-head">
        <img src="/images/chigui/chigui.svg" alt="" />
        <div>
          <h2>Pregúntame lo que necesites</h2>
          <p>Escribe tu duda con tus palabras. También te ayudo a escribir la descripción de tu posada, un mensaje para un huésped o tus normas.</p>
        </div>
      </div>
      <div className="ach-body" ref={bodyRef} aria-live="polite">
        {messages.length === 0 && (
          <>
            <div className="ach-row ai">¡Hola! Soy Chigüi. Toca una de estas preguntas o escribe la tuya abajo.</div>
            <div className="ach-sugs">
              {HOST_SUGGESTIONS.map(q => <button key={q} type="button" className="ach-sug" onClick={() => send(q)}>{q}</button>)}
            </div>
          </>
        )}
        {messages.map(m => {
          const text = m.parts.filter(p => p.type === 'text').map(p => (p as any).text).join('')
          if (!text) return null
          return <div key={m.id} className={`ach-row ${m.role === 'user' ? 'me' : 'ai'}`}><RichText text={text} /></div>
        })}
        {ticket && <a className="ach-ok" href={`/mensajes/${ticket.output.conversationId}`}>✓ Le pasé tu caso al equipo. Te responden en Mensajes →</a>}
        {busy && messages[messages.length - 1]?.role === 'user' && <div className="ach-row ai"><span className="ach-dots" aria-label="Escribiendo"><span /><span /><span /></span></div>}
        {error && <div className="ach-row ai">Ups, no pude responder. Inténtalo otra vez o escríbenos a hola@reser-ve.com.</div>}
      </div>
      <form className="ach-foot" onSubmit={e => { e.preventDefault(); send(input) }}>
        <textarea
          className="ach-in" rows={1} value={input} aria-label="Escribe tu pregunta"
          placeholder="Por ejemplo: ¿cómo cierro la posada en diciembre?"
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
        />
        <button className="ach-send" type="submit" disabled={busy || !input.trim()}>Preguntar</button>
      </form>
      <div className="ach-disc">Asistente con IA: puede equivocarse. Si algo no te cuadra, pídele que te pase con el equipo.</div>
    </section>
  )
}
