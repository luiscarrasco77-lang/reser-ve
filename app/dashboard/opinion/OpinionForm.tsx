'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CARITAS, DIFICULTADES, FACILIDAD, RECOMIENDA } from '@/lib/feedback'

export default function OpinionForm({ posada, justSent, already, firstName }: {
  posada: { nombre: string; slug: string; status: string } | null; justSent: boolean; already: boolean; firstName: string
}) {
  const [rating, setRating] = useState(0)
  const [facilidad, setFacilidad] = useState('')
  const [dif, setDif] = useState<string[]>([])
  const [recomienda, setRecomienda] = useState('')
  const [falta, setFalta] = useState('')
  const [comentario, setComentario] = useState('')
  const [contactar, setContactar] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const toggle = (x: string) => setDif(cur => {
    if (x === 'Nada, todo fue fácil') return cur.includes(x) ? [] : [x]
    const next = cur.includes(x) ? cur.filter(y => y !== x) : [...cur.filter(y => y !== 'Nada, todo fue fácil'), x]
    return next
  })

  async function send() {
    if (!rating) { setError('Elige una carita para contarnos cómo te fue.'); return }
    setBusy(true); setError('')
    const res = await fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posada: posada?.slug, rating, facilidad, dificultades: dif, recomienda, falta, comentario, contactar }),
    }).catch(() => null)
    setBusy(false)
    if (!res?.ok) { setError((await res?.json().catch(() => null))?.error ?? 'No se pudo enviar. Revisa tu conexión e inténtalo otra vez.'); return }
    setDone(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="op">
      <style>{`
        .op{max-width:640px;margin:0 auto;padding:2rem 1.25rem 4rem;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;color:#1A2B4C}
        .op-ok{background:white;border:1.5px solid rgba(6,118,71,.18);border-radius:16px;padding:1.4rem 1.4rem 1.3rem;box-shadow:0 4px 20px rgba(26,43,76,.06);margin-bottom:1.4rem}
        .op-ok .ic{width:44px;height:44px;border-radius:50%;background:rgba(6,118,71,.1);color:#067647;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:800;margin-bottom:.7rem}
        .op-h1{font-family:'Playfair Display',Georgia,serif;font-size:1.65rem;font-weight:700;line-height:1.2;margin:0 0 .4rem}
        .op-p{font-size:.92rem;line-height:1.6;color:#4A5568;margin:0}
        .op-steps{margin:.8rem 0 0;padding-left:1.1rem;font-size:.88rem;line-height:1.65;color:#1A2B4C}
        .op-card{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:16px;padding:1.4rem;box-shadow:0 4px 20px rgba(26,43,76,.06)}
        .op-beta{display:inline-block;font-size:.7rem;font-weight:800;letter-spacing:.06em;color:#B85A0D;background:rgba(230,126,34,.1);padding:.25rem .6rem;border-radius:99px;margin-bottom:.7rem}
        .op-q{font-size:.86rem;font-weight:800;margin:1.4rem 0 .6rem}
        .op-opt{font-weight:500;color:#6B7689}
        .op-faces{display:grid;grid-template-columns:repeat(5,minmax(0,58px));gap:.45rem}
        .op-face{font-size:1.6rem;width:100%;aspect-ratio:1;padding:0;border-radius:14px;border:1.5px solid rgba(26,43,76,.1);background:white;cursor:pointer;transition:transform .15s ease,border-color .15s ease,background-color .15s ease}
        .op-face:active{transform:scale(.94)}
        .op-face.on{border-color:#E67E22;background:rgba(230,126,34,.08)}
        .op-chips{display:flex;flex-wrap:wrap;gap:.4rem}
        .op-chip{border:1.5px solid rgba(26,43,76,.12);background:white;color:#1A2B4C;font:inherit;font-size:.82rem;font-weight:600;padding:.5rem .85rem;border-radius:99px;cursor:pointer}
        .op-chip.on{border-color:#E67E22;background:rgba(230,126,34,.08);color:#B85A0D}
        .op-ta{width:100%;box-sizing:border-box;border:1.5px solid rgba(26,43,76,.1);border-radius:12px;padding:.8rem .9rem;font:inherit;font-size:.9rem;color:#1A2B4C;resize:vertical;outline:none}
        .op-ta:focus{border-color:#E67E22}
        .op-check{display:flex;gap:.55rem;align-items:flex-start;font-size:.84rem;color:#4A5568;margin-top:1.2rem;cursor:pointer}
        .op-check input{margin-top:.2rem;accent-color:#E67E22}
        .op-err{color:#B42318;font-size:.84rem;margin-top:1rem}
        .op-actions{display:flex;gap:.7rem;align-items:center;flex-wrap:wrap;margin-top:1.4rem}
        .op-btn{background:#E67E22;color:white;border:none;border-radius:10px;padding:.85rem 1.4rem;font:inherit;font-size:.92rem;font-weight:800;cursor:pointer}
        .op-btn:disabled{opacity:.6;cursor:default}
        .op-skip{font-size:.85rem;color:#5E6A7D;font-weight:600;text-decoration:none}
      `}</style>

      {justSent && posada && (
        <div className="op-ok">
          <div className="ic" aria-hidden>✓</div>
          <h1 className="op-h1">¡Listo{firstName ? `, ${firstName}` : ''}! «{posada.nombre}» está en revisión</h1>
          <p className="op-p">Nuestro equipo la revisa en 24 a 72 horas. Te avisamos por correo y en Mensajes.</p>
          <ol className="op-steps">
            <li>Si falta algo, te escribimos qué cambiar.</li>
            <li>Cuando esté lista, la publicamos y empieza a verse en RESER-VE.</li>
            <li>Mientras tanto, puedes ir cargando tus reservas en el calendario.</li>
          </ol>
        </div>
      )}

      {done ? (
        <div className="op-card" role="status">
          <h2 className="op-h1" style={{ fontSize: '1.4rem' }}>¡Gracias de verdad! 💛</h2>
          <p className="op-p">Leemos cada opinión, una por una. Con lo que nos cuentas vamos a mejorar RESER-VE para que te sirva cada vez más.</p>
          <div className="op-actions"><Link className="op-btn" href="/dashboard" style={{ textDecoration: 'none' }}>Ir a mi panel</Link></div>
        </div>
      ) : already && !justSent ? (
        <div className="op-card">
          <h2 className="op-h1" style={{ fontSize: '1.4rem' }}>Ya nos diste tu opinión 💛</h2>
          <p className="op-p">¡Gracias! Si quieres contarnos algo más, escríbenos desde Mensajes o a hola@reser-ve.com.</p>
          <div className="op-actions"><Link className="op-btn" href="/dashboard" style={{ textDecoration: 'none' }}>Ir a mi panel</Link></div>
        </div>
      ) : (
        <div className="op-card">
          <span className="op-beta">ESTAMOS EN BETA</span>
          <h2 className="op-h1" style={{ fontSize: '1.4rem' }}>¿Cómo te fue registrando tu posada?</h2>
          <p className="op-p">RESER-VE está empezando y queremos mejorarlo todo para que estés lo más feliz posible con nuestro servicio. Nadie nos lo puede decir mejor que tú. Son 5 preguntas, casi todas de tocar.</p>

          <div className="op-q">1. En general, ¿cómo te fue?</div>
          <div className="op-faces" role="radiogroup" aria-label="Valoración">
            {CARITAS.map((c, i) => <button key={i} type="button" role="radio" aria-checked={rating === i + 1} aria-label={`${i + 1} de 5`} className={`op-face${rating === i + 1 ? ' on' : ''}`} onClick={() => setRating(i + 1)}>{c}</button>)}
          </div>

          <div className="op-q">2. Registrar la posada fue…</div>
          <div className="op-chips">{FACILIDAD.map(f => <button key={f.id} type="button" aria-pressed={facilidad === f.id} className={`op-chip${facilidad === f.id ? ' on' : ''}`} onClick={() => setFacilidad(facilidad === f.id ? '' : f.id)}>{f.label}</button>)}</div>

          <div className="op-q">3. ¿Qué te costó más? <span className="op-opt">(puedes elegir varias)</span></div>
          <div className="op-chips">{DIFICULTADES.map(d => <button key={d} type="button" aria-pressed={dif.includes(d)} className={`op-chip${dif.includes(d) ? ' on' : ''}`} onClick={() => toggle(d)}>{d}</button>)}</div>

          <div className="op-q">4. ¿Qué le falta a RESER-VE para que te sirva más? <span className="op-opt">(opcional)</span></div>
          <textarea className="op-ta" rows={3} maxLength={2000} value={falta} onChange={e => setFalta(e.target.value)} placeholder="Ej: poder subir videos, que me avise por WhatsApp, cobrar en efectivo…" />

          <div className="op-q">5. ¿Le recomendarías RESER-VE a otro posadero?</div>
          <div className="op-chips">{RECOMIENDA.map(r => <button key={r.id} type="button" aria-pressed={recomienda === r.id} className={`op-chip${recomienda === r.id ? ' on' : ''}`} onClick={() => setRecomienda(recomienda === r.id ? '' : r.id)}>{r.label}</button>)}</div>

          <div className="op-q">¿Algo más que quieras contarnos? <span className="op-opt">(opcional)</span></div>
          <textarea className="op-ta" rows={3} maxLength={2000} value={comentario} onChange={e => setComentario(e.target.value)} placeholder="Lo que sea: una idea, una queja, algo que te gustó…" />

          <label className="op-check"><input type="checkbox" checked={contactar} onChange={e => setContactar(e.target.checked)} /> Pueden escribirme para hablar de mi experiencia.</label>

          {error && <div className="op-err" role="alert">{error}</div>}
          <div className="op-actions">
            <button className="op-btn" disabled={busy} onClick={send}>{busy ? 'Enviando…' : 'Enviar mi opinión'}</button>
            <Link className="op-skip" href="/dashboard">Ahora no</Link>
          </div>
        </div>
      )}
    </main>
  )
}
