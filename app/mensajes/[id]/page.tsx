'use client'

import { useState, useEffect, useRef } from 'react'
import { CHAT_RULE } from '@/lib/contact-guard'
import { useSession } from 'next-auth/react'
import { useRouter, useParams } from 'next/navigation'
import NavUser from '@/components/NavUser'
import DashboardNav from '@/components/DashboardNav'
import RichText from '@/components/RichText'
import Avatar from '@/components/Avatar'
import { useLang } from '@/components/LangProvider'
import { LOCALE } from '@/lib/i18n'

type Message = {
  id: number
  senderId: number
  senderName: string
  senderRole: string
  body: string
  readAt: string | null
  createdAt: string
}

type Person = { id: number; name: string; email: string; role: string; createdAt: string; bookings: number; activeBookings: string[]; posadas: string[] }

type Conversation = {
  id: number
  type: 'booking' | 'support'
  subject: string
  userId: number
  hostId: number | null
  posadaNombre?: string | null
  fotos?: Record<string, string>
  viewerIsAdmin?: boolean
  context?: { user: Person | null; host: Person | null } | null
  messages: Message[]
  lastMessageAt: string
  frozenAt?: string | null
  frozenReason?: string | null
}

export default function ConversationPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const { id } = useParams<{ id: string }>()
  const { t, lang } = useLang()
  const [conv, setConv] = useState<Conversation | null>(null)
  const [loading, setLoading] = useState(true)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login?callbackUrl=/mensajes')
  }, [status, router])

  const loadConversation = () => {
    if (status !== 'authenticated') return
    fetch(`/api/conversations/${id}`)
      .then(r => r.json())
      .then(data => {
        if (data.id) setConv(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => {
    loadConversation()
    // Poll for new messages every 8 seconds
    pollRef.current = setInterval(loadConversation, 8000)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [status, id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conv?.messages?.length])

  async function sendMessage() {
    if (!body.trim() || sending) return
    setSending(true)
    const res = await fetch(`/api/conversations/${id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setNotice(d.error ?? t('No se pudo enviar el mensaje'))
      if (d.frozen) { setBody(''); loadConversation() }
    }
    if (res.ok) {
      const msg = await res.json()
      setConv(prev => prev ? { ...prev, messages: [...prev.messages, msg] } : prev)
      setBody('')
      setNotice(msg.emailed === true ? t('✓ Le avisamos por correo.') : msg.emailed === false ? t('El mensaje quedó guardado, pero no pudimos avisarle por correo. Lo verá al entrar a RESER-VE.') : '')
    }
    setSending(false)
  }

  const myId = parseInt((session?.user as any)?.id ?? '0')
  const myRole = (session?.user as any)?.role

  if (status === 'loading' || loading) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'var(--font-jakarta), sans-serif', color: '#5E6A7D' }}>{t("Cargando…")}</div>
  }

  if (!conv) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'var(--font-jakarta), sans-serif', color: '#5E6A7D' }}>{t("Conversación no encontrada.")}</div>
  }

  function getRoleLabel(role: string) {
    if (role === 'admin') return t('Equipo RESER-VE')
    if (role === 'host') return t('Posadero')
    return null
  }

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *,*::before,*::after{box-sizing:border-box;}
        html,body{height:100%;margin:0;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);display:flex;flex-direction:column;}
        .nav{background:white;border-bottom:1.5px solid var(--line);padding:0 1.5rem;height:64px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:var(--pp-h,0px);z-index:100;flex-shrink:0;}
        .nav-logo{font-size:1.2rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .nav-logo span{color:var(--cacao);}
        .chat-wrap{max-width:760px;margin:0 auto;width:100%;display:flex;flex-direction:column;flex:1;padding:0 1rem;}
        .chat-header{padding:1.5rem 0 1rem;border-bottom:1.5px solid var(--line);flex-shrink:0;}
        .back-link{display:inline-flex;align-items:center;gap:0.4rem;font-size:0.82rem;font-weight:600;color:var(--muted);text-decoration:none;margin-bottom:0.8rem;transition:color 0.15s;}
        .back-link:hover{color:var(--indigo);}
        .chat-title{font-family:'Playfair Display',Georgia,serif;font-size:1.35rem;font-weight:700;}
        .chat-meta{font-size:0.78rem;color:var(--muted);margin-top:0.25rem;}
        .badge{display:inline-flex;align-items:center;font-size:0.7rem;font-weight:700;padding:0.18rem 0.55rem;border-radius:99px;margin-right:0.5rem;}
        .badge-booking{background:rgba(99,102,241,0.1);color:#6366f1;}
        .badge-support{background:rgba(16,185,129,0.1);color:#10b981;}
        .messages{flex:1;overflow-y:auto;padding:1.5rem 0;display:flex;flex-direction:column;gap:1rem;}
        .msg{display:flex;flex-direction:column;max-width:72%;}
        .msg.mine{align-self:flex-end;align-items:flex-end;}
        .msg.theirs{align-self:flex-start;align-items:flex-start;}
        .msg-bubble{padding:0.75rem 1rem;border-radius:10px;font-size:0.88rem;line-height:1.55;word-break:break-word;}
        .msg.mine .msg-bubble{background:var(--cacao);color:white;border-bottom-right-radius:4px;}
        .msg.theirs .msg-bubble{background:white;border:1.5px solid var(--line);color:var(--indigo);border-bottom-left-radius:4px;}
        .msg.admin .msg-bubble{background:rgba(26,43,76,0.06);border:1.5px solid rgba(26,43,76,0.12);}
        .msg-sender{display:flex;align-items:center;gap:.4rem;font-size:0.72rem;font-weight:700;color:var(--muted);margin-bottom:0.25rem;}
        .msg-time{font-size:0.68rem;color:var(--muted);margin-top:0.25rem;}
        .msg-role-chip{display:inline-block;font-size:0.74rem;font-weight:700;letter-spacing:0;background:rgba(230,126,34,0.12);color:var(--cacao);padding:0.1rem 0.4rem;border-radius:4px;margin-left:0.3rem;}
        .input-area{border-top:1.5px solid var(--line);padding:1rem 0 1.5rem;flex-shrink:0;display:flex;gap:0.7rem;align-items:flex-end;}
        .msg-input{flex:1;padding:0.75rem 1rem;border:1.5px solid var(--line);border-radius:10px;font-family:inherit;font-size:0.88rem;color:var(--indigo);background:white;outline:none;transition:border 0.15s;resize:none;min-height:44px;max-height:140px;}
        .msg-input:focus{border-color:var(--cacao);}
        .send-btn{padding:0.75rem 1.3rem;background:var(--cacao);color:white;border:none;border-radius:10px;font-size:0.86rem;font-weight:700;font-family:inherit;cursor:pointer;transition:background 0.15s;flex-shrink:0;}
        .send-btn:hover:not(:disabled){background:#c96510;}
        .send-btn:disabled{opacity:0.5;cursor:not-allowed;}
        .msg-system{align-self:center;max-width:92%;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.25);color:#065F46;font-size:.84rem;line-height:1.55;padding:.7rem .95rem;border-radius:10px;text-align:center}
        .msg-internal{align-self:stretch;background:#FFF8EF;border:1.5px dashed rgba(230,126,34,.45);border-radius:10px;padding:.75rem .95rem;font-size:.84rem;line-height:1.55;white-space:pre-wrap;word-break:break-word}
        .msg-internal-h{font-size:.72rem;font-weight:800;color:#B85A0D;margin-bottom:.35rem}
        .input-area{position:sticky;bottom:0;background:var(--sand);}
        .chat-rule{font-size:.76rem;line-height:1.45;color:#5B6478;background:rgba(26,43,76,.05);border-radius:8px;padding:.5rem .75rem;margin:0 0 .5rem}
        .frozen-box{display:flex;flex-direction:column;gap:.45rem;background:#FEF3F2;border:1.5px solid rgba(180,35,24,.35);color:#912018;border-radius:12px;padding:1rem 1.1rem;margin:.5rem 0 1.5rem;font-size:.86rem;line-height:1.5}
        .frozen-box .small{font-size:.78rem;opacity:.85}
        .frozen-box .send-btn{align-self:flex-start}
        .msg-input{min-width:0;}
        @media(max-width:600px){
          .msg{max-width:88%;}
          .chat-wrap{padding:0 .75rem;}
          .input-area{padding:.75rem 0 calc(.75rem + env(safe-area-inset-bottom,0px));gap:.5rem;}
          .send-btn{padding:.75rem 1rem;}
        }
      `}</style>

      {/* Posaderos y admins siguen viendo el menú de su panel. */}
      {['host', 'admin'].includes((session?.user as any)?.role) ? <DashboardNav /> : (
        <nav className="nav">
          <a href="/" className="nav-logo">RESER<span>-VE</span></a>
          <NavUser />
        </nav>
      )}

      <div className="chat-wrap">
        <div className="chat-header">
          <a href="/mensajes" className="back-link">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
            {t("Bandeja de mensajes")}
          </a>
          <div className="chat-title">
            <span className={`badge ${conv.type === 'booking' ? 'badge-booking' : 'badge-support'}`}>
              {conv.type === 'booking' ? t('Reserva') : t('Soporte')}
            </span>
            {conv.subject}
          </div>
          {conv.posadaNombre && (
            <div className="chat-meta">{t('Relacionado con: {name}', { name: conv.posadaNombre })}</div>
          )}
          {conv.viewerIsAdmin && conv.context && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: '.6rem', marginTop: '.8rem' }}>
              {([['Cliente', conv.context.user], [t('Posadero'), conv.context.host]] as [string, Person | null][]).filter(([, p]) => p).map(([label, p]) => (
                <div key={label} style={{ background: 'white', border: '1px solid var(--line)', borderRadius: 12, padding: '.7rem .9rem', fontSize: '.8rem', lineHeight: 1.55 }}>
                  <div style={{ fontSize: '.68rem', fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--muted)' }}>{label}</div>
                  <div style={{ fontWeight: 700, fontSize: '.9rem' }}>{p!.name}</div>
                  <div><a href={`mailto:${p!.email}`} style={{ color: 'var(--cacao)' }}>{p!.email}</a> · {p!.role === 'host' ? t('Posadero') : p!.role === 'admin' ? 'Admin' : 'Viajero'} · desde {new Date(p!.createdAt).toLocaleDateString('es-VE', { month: 'short', year: 'numeric' })}</div>
                  <div style={{ color: 'var(--muted)' }}>
                    {p!.bookings} reserva{p!.bookings === 1 ? '' : 's'}{p!.activeBookings.length ? ` · activas: ${p!.activeBookings.join(', ')}` : ''}
                    {p!.posadas.length ? ` · posadas: ${p!.posadas.join(', ')}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="messages">
          {conv.messages.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '0.88rem', padding: '2rem' }}>
              {t("No hay mensajes aún. Sé el primero en escribir.")}
            </div>
          )}
          {conv.messages.map(msg => {
            // El admin ve a la derecha lo que escribe el equipo; el resto ve a la derecha lo suyo.
            const isMine = conv.viewerIsAdmin && msg.senderId !== conv.userId ? msg.senderRole === 'admin' : msg.senderId === myId
            const isAdmin = msg.senderRole === 'admin'
            if (msg.senderRole === 'system') return (
              <div key={msg.id} className="msg-system" role="note"><RichText text={t(msg.body)} /></div>
            )
            if (msg.senderRole === 'internal') return (
              <div key={msg.id} className="msg-internal"><div className="msg-internal-h">🔒 {t('Nota interna · solo la ve el equipo')}</div><RichText text={msg.body} /></div>
            )
            return (
              <div key={msg.id} className={`msg ${isMine ? 'mine' : isAdmin ? 'admin theirs' : 'theirs'}`}>
                {!isMine && (
                  <div className="msg-sender">
                    {!isAdmin && <Avatar src={conv.fotos?.[msg.senderId]} name={msg.senderName} size={26} />}
                    {msg.senderName}
                    {getRoleLabel(msg.senderRole) && (
                      <span className="msg-role-chip">{getRoleLabel(msg.senderRole)}</span>
                    )}
                  </div>
                )}
                <div className="msg-bubble"><RichText text={msg.body} /></div>
                <div className="msg-time">
                  {new Date(msg.createdAt).toLocaleTimeString(LOCALE[lang], { hour: '2-digit', minute: '2-digit' })},&nbsp;
                  {new Date(msg.createdAt).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short' })}
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {notice && <div role="status" style={{ fontSize: '.78rem', color: notice.startsWith('✓') ? '#067647' : '#B54708', textAlign: 'right', margin: '0 0 .4rem' }}>{notice}</div>}
        {conv.type === 'booking' && !conv.frozenAt && (
          <div className="chat-rule" role="note">🔒 {t(CHAT_RULE)}</div>
        )}
        {conv.frozenAt ? (
          <div className="frozen-box" role="alert">
            <b>⛔ {t('Conversación bloqueada')}</b>
            <span>{t('Se intentó compartir un contacto o sacar el pago de RESER-VE. Nuestro equipo la está revisando; mientras tanto no se pueden enviar mensajes.')}</span>
            {conv.viewerIsAdmin && <><span className="small">Motivo: {conv.frozenReason}</span>
              <button className="send-btn" onClick={async () => { const r = await fetch(`/api/conversations/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'unfreeze' }) }); if (r.ok) loadConversation() }}>Reactivar conversación</button></>}
          </div>
        ) : (
        <div className="input-area">
          <textarea
            className="msg-input"
            placeholder={t('Escribe tu mensaje…')}
            value={body}
            onChange={e => setBody(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }}
            rows={1}
          />
          <button className="send-btn" disabled={sending || !body.trim()} onClick={sendMessage}>
            {sending ? '…' : t('Enviar')}
          </button>
        </div>
        )}
      </div>
    </>
  )
}
