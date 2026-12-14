'use client'

import { useState } from 'react'

// Borrador de respuesta con IA para un correo recibido. Se revisa, se edita y se abre en el correo.
export default function SugerirRespuesta({ to, subject, from, text }: { to: string; subject: string; from: string; text: string }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  async function suggest() {
    setBusy(true); setErr('')
    const res = await fetch('/api/admin/correo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, from, text }) }).catch(() => null)
    const out = await res?.json().catch(() => ({}))
    setBusy(false)
    if (!res?.ok) { setErr(out?.error ?? 'No se pudo generar'); return }
    setDraft(out.draft)
  }
  const mailto = `mailto:${to}?subject=${encodeURIComponent('Re: ' + subject)}&body=${encodeURIComponent(draft.slice(0, 1800))}`
  const btn = { display: 'inline-block', padding: '.5rem 1rem', borderRadius: 999, fontWeight: 700, fontSize: '.82rem', textDecoration: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' } as const
  return (
    <div style={{ margin: '0 0 1rem' }}>
      <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
        <a href={`mailto:${to}?subject=${encodeURIComponent('Re: ' + subject)}`} style={{ ...btn, background: '#E67E22', color: 'white' }}>Responder</a>
        <button onClick={suggest} disabled={busy} style={{ ...btn, background: 'white', color: '#1A2B4C', boxShadow: 'inset 0 0 0 1.5px rgba(26,43,76,.15)' }}>{busy ? 'Redactando…' : draft ? '↻ Otra sugerencia' : '✨ Sugerir respuesta con IA'}</button>
      </div>
      {err && <div style={{ color: '#B42318', fontSize: '.82rem', marginTop: '.5rem' }}>{err}</div>}
      {draft && (
        <div style={{ marginTop: '.8rem', background: '#FDFBF7', border: '1.5px solid rgba(26,43,76,.1)', borderRadius: 12, padding: '.9rem' }}>
          <div style={{ fontSize: '.72rem', fontWeight: 800, color: '#5E6A7D', marginBottom: '.4rem' }}>BORRADOR (revísalo antes de enviar)</div>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={9} style={{ width: '100%', boxSizing: 'border-box', border: '1px solid rgba(26,43,76,.12)', borderRadius: 8, padding: '.7rem', font: 'inherit', fontSize: '.88rem', lineHeight: 1.55 }} />
          <div style={{ display: 'flex', gap: '.5rem', marginTop: '.5rem', flexWrap: 'wrap' }}>
            <a href={mailto} style={{ ...btn, background: '#1A2B4C', color: 'white' }}>Abrir en mi correo</a>
            <button onClick={() => navigator.clipboard.writeText(draft).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })} style={{ ...btn, background: 'white', color: '#1A2B4C', boxShadow: 'inset 0 0 0 1.5px rgba(26,43,76,.15)' }}>{copied ? '✓ Copiado' : 'Copiar'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
