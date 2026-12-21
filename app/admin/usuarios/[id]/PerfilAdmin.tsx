'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CRM_STAGES, stageOf } from '@/lib/crm'
import { edad, rolLabel, type Perfil } from '@/lib/profile'
import Avatar from '@/components/Avatar'
import { METHODS } from '@/lib/payments-client'
import { adminDeleteUser } from '@/lib/admin-delete-client'

type Msg = { id: number; senderName: string; senderRole: string; body: string; createdAt: string }
type Data = {
  user: {
    id: number; name: string; avatarUrl: string | null; email: string; role: string; phone: string | null; country: string | null; region: string | null; birthDate: string | null
    howHeard: string | null; marketingOptIn: boolean; perfil: Perfil | null; crmStage: string | null; crmTags: string[]; lastLoginAt: string | null; createdAt: string
  }
  posadas: { id: number; slug: string; nombre: string; destino: string; status: string; reviewNotes: string | null; alojamiento: string; precio: number; habitaciones: number; capacidad: number; isDemo: boolean; createdAt: string; updatedAt: string }[]
  bookings: { id: number; code: string; posada: string; posadaSlug: string; guest: string; asGuest: boolean; checkIn: string; checkOut: string; nights: number; total: number; status: string; paymentStatus: string; payoutStatus: string; guestCount: number; createdAt: string }[]
  payments: { id: number; code: string; kind: string; method: string; amountUsd: number; amountBs: number | null; reference: string | null; status: string; note: string | null; createdAt: string }[]
  conversations: { id: number; type: string; subject: string; lastMessageAt: string; messages: Msg[] }[]
  reviews: { id: number; rating: number; texto: string; createdAt: string }[]
  favorites: number
  notes: { id: number; body: string; authorName: string | null; createdAt: string }[]
}

const ROLE: Record<string, string> = { traveler: 'Viajero', host: 'Posadero', admin: 'Admin' }
const POSADA_STATUS: Record<string, { l: string; c: string }> = {
  active: { l: 'Publicada', c: '#067647' }, pending_review: { l: 'En revisión', c: '#B54708' }, rejected: { l: 'Necesita cambios', c: '#B42318' },
  suspended: { l: 'Suspendida', c: '#5E6A7D' }, draft: { l: 'Borrador', c: '#5B6B82' },
}
const BK_STATUS: Record<string, string> = { pending: 'Pendiente', confirmed: 'Confirmada', cancelled: 'Cancelada', completed: 'Completada', rejected: 'Rechazada' }
const KIND: Record<string, string> = { cobro: 'Cobro al huésped', liquidacion: 'Pago a la posada', reembolso: 'Reembolso', directo: 'Cobro directo' }
const fd = (s: string | null) => s ? new Date(s).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
const fdt = (s: string) => new Date(s).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
const money = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const wa = (p: string) => `https://wa.me/${p.replace(/\D/g, '').replace(/^0/, '58')}`

export default function PerfilAdmin({ id }: { id: number }) {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sendMsg, setSendMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/users/${id}`).catch(() => null)
    if (!r?.ok) { setErr('No se pudo cargar el perfil'); return }
    setD(await r.json())
  }, [id])
  useEffect(() => { load() }, [load])

  async function enviar() {
    setBusy(true); setSendMsg('')
    const r = await fetch(`/api/admin/users/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, body }) })
    const o = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setSendMsg(o.error ?? 'No se pudo enviar'); return }
    setSendMsg(o.emailed ? '✓ Enviado a su bandeja de Mensajes y por correo.' : '✓ Enviado a su bandeja de Mensajes (el correo no salió).')
    setSubject(''); setBody(''); load()
  }
  async function quitarFoto() {
    if (!confirm('¿Quitar la foto de perfil de este usuario? Podrá subir otra.')) return
    const r = await fetch(`/api/admin/users/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quitarFoto: true }) })
    if (!r.ok) { alert('No se pudo quitar la foto'); return }
    load()
  }
  async function crm(patch: { crmStage?: string; note?: string }) {
    await fetch('/api/admin/crm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: id, ...patch }) })
    if (patch.note) setNote('')
    load()
  }

  if (err) return <div style={{ padding: '2rem', color: '#B42318' }}>{err}</div>
  if (!d) return <div style={{ padding: '2rem', color: '#5E6A7D' }}>Cargando…</div>
  const u = d.user, p = u.perfil ?? {}
  const asGuest = d.bookings.filter(b => b.asGuest), asHost = d.bookings.filter(b => !b.asGuest)
  const st = stageOf(u.crmStage)

  return (
    <div className="pa">
      <style>{`
        body{margin:0;background:#FDFBF7;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C}
        .pa{max-width:1100px;margin:0 auto;padding:1.5rem 1.25rem 4rem}
        .pa h1{font-family:'Playfair Display',Georgia,serif;font-size:2rem;margin:.2rem 0}
        .pa-m{color:#5E6A7D;font-size:.85rem}
        .pa-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:1rem;align-items:start;margin-top:1rem}
        @media(max-width:900px){.pa-grid{grid-template-columns:1fr}}
        .pa-c{background:#fff;border:1px solid rgba(26,43,76,.08);border-radius:10px;padding:1rem 1.1rem;margin-bottom:1rem}
        .pa-h{font-size:.75rem;font-weight:800;color:#C96510;margin-bottom:.6rem;letter-spacing:.02em}
        .pa-row{display:flex;justify-content:space-between;gap:1rem;padding:.35rem 0;border-bottom:1px solid rgba(26,43,76,.06);font-size:.85rem}
        .pa-row span:first-child{color:#5E6A7D}
        .pa-row span:last-child{text-align:right}
        .pa-t{width:100%;border-collapse:collapse;font-size:.82rem}
        .pa-t th{text-align:left;font-size:.7rem;color:#5E6A7D;padding:.45rem .5rem;border-bottom:1px solid rgba(26,43,76,.08);white-space:nowrap}
        .pa-t td{padding:.5rem;border-bottom:1px solid rgba(26,43,76,.05);vertical-align:top}
        .pa-wrap{overflow-x:auto}
        .pa-btn{border:none;border-radius:8px;padding:.55rem .9rem;font:inherit;font-weight:700;font-size:.85rem;cursor:pointer;background:#E67E22;color:#fff;text-decoration:none;display:inline-block}
        .pa-btn.g{background:#fff;color:#1A2B4C;border:1.5px solid rgba(26,43,76,.12)}
        .pa input,.pa textarea{width:100%;box-sizing:border-box;border:1.5px solid rgba(26,43,76,.12);border-radius:8px;padding:.55rem .7rem;font:inherit;font-size:.86rem;margin-bottom:.5rem}
        .pa-pill{display:inline-block;font-size:.7rem;font-weight:700;padding:.15rem .5rem;border-radius:99px}
        .pa-conv{border:1px solid rgba(26,43,76,.08);border-radius:8px;margin-bottom:.5rem;overflow:hidden}
        .pa-conv>button{width:100%;text-align:left;background:#FAF7F2;border:none;padding:.6rem .8rem;font:inherit;font-size:.85rem;cursor:pointer;display:flex;justify-content:space-between;gap:1rem;color:#1A2B4C}
        .pa-msg{padding:.55rem .8rem;border-top:1px solid rgba(26,43,76,.05);font-size:.84rem;white-space:pre-wrap}
        .pa-msg small{display:block;color:#5E6A7D;font-size:.7rem;margin-bottom:.15rem}
        .pa-msg.adm{background:#FFF8EF}
        .pa-rej{background:rgba(180,35,24,.06);border-radius:8px;padding:.55rem .7rem;font-size:.82rem;margin-top:.4rem;white-space:pre-wrap}
        .pa-chips{display:flex;flex-wrap:wrap;gap:.35rem}
        .pa .pa-chip{border:1.5px solid rgba(26,43,76,.12);background:#fff;font:inherit;font-size:.75rem;font-weight:600;padding:.3rem .6rem;border-radius:99px !important;cursor:pointer}
        .pa .pa-chip.on{border-color:currentColor;background:rgba(230,126,34,.08)}
      `}</style>
      <div style={{ display: 'flex', gap: '1rem', fontSize: '.85rem' }}>
        <Link href="/admin" style={{ color: '#5E6A7D', textDecoration: 'none' }}>← Panel</Link>
        <Link href="/admin/crm" style={{ color: '#5E6A7D', textDecoration: 'none' }}>CRM</Link>
      </div>
      <div className="pa-m" style={{ marginTop: '.8rem' }}>{ROLE[u.role] ?? u.role}{u.role === 'host' && p.rolPosada ? ` · ${rolLabel(p.rolPosada)}` : ''} · usuario #{u.id}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.9rem' }}>
        <Avatar src={u.avatarUrl} name={u.name} size={56} />
        <h1>{u.name}</h1>
        {u.avatarUrl && <button className="pa-btn g" onClick={quitarFoto}>Quitar foto</button>}
      </div>
      <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
        <a className="pa-btn g" href={`mailto:${u.email}`}>{u.email}</a>
        {u.phone && <a className="pa-btn g" href={wa(u.phone)} target="_blank" rel="noopener noreferrer">WhatsApp {u.phone}</a>}
        <span className="pa-pill" style={{ color: st.color, background: st.color + '18', alignSelf: 'center' }}>{st.label}</span>
        {u.crmTags.map(t => <span key={t} className="pa-pill" style={{ background: '#F0ECE6', alignSelf: 'center' }}>{t}</span>)}
      </div>

      <div className="pa-grid">
        <div>
          {d.posadas.length > 0 && (
            <div className="pa-c">
              <div className="pa-h">ALOJAMIENTOS ({d.posadas.length})</div>
              {d.posadas.map(ps => {
                const s = POSADA_STATUS[ps.status] ?? { l: ps.status, c: '#5B6B82' }
                return (
                  <div key={ps.id} style={{ padding: '.5rem 0', borderBottom: '1px solid rgba(26,43,76,.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                      <div><b>{ps.nombre}</b> <span className="pa-m">· {ps.alojamiento === 'casa' ? 'Casa completa' : `${ps.habitaciones} hab.`} · {ps.destino} · ${ps.precio}/noche</span></div>
                      <span className="pa-pill" style={{ color: s.c, background: s.c + '18' }}>{s.l}</span>
                    </div>
                    <div className="pa-m">Creada {fd(ps.createdAt)} · última edición {fd(ps.updatedAt)} · <a href={`/posadas/${ps.slug}`} target="_blank" rel="noopener noreferrer" style={{ color: '#C96510' }}>Ver ficha</a> · <a href={`/dashboard/posada/${ps.slug}/editar`} style={{ color: '#C96510' }}>Editar</a></div>
                    {ps.reviewNotes && <div className="pa-rej"><b>{ps.status === 'rejected' ? 'Cambios pedidos' : 'Nota de revisión'}:</b> {ps.reviewNotes}</div>}
                  </div>
                )
              })}
              <div className="pa-m" style={{ marginTop: '.5rem' }}>Los cambios pedidos antes y lo que respondió el posadero están en Conversaciones.</div>
            </div>
          )}

          <div className="pa-c">
            <div className="pa-h">RESERVAS COMO VIAJERO ({asGuest.length})</div>
            {asGuest.length === 0 ? <div className="pa-m">Ninguna.</div> : (
              <div className="pa-wrap"><table className="pa-t"><thead><tr><th>Código</th><th>Posada</th><th>Fechas</th><th>Total</th><th>Estado</th><th>Pago</th></tr></thead><tbody>
                {asGuest.map(b => <tr key={b.id}><td>{b.code}</td><td><a href={`/posadas/${b.posadaSlug}`} style={{ color: '#1A2B4C' }}>{b.posada}</a></td><td>{fd(b.checkIn)} → {fd(b.checkOut)}<div className="pa-m">{b.nights} noches · {b.guestCount} pers.</div></td><td>{money(b.total)}</td><td>{BK_STATUS[b.status] ?? b.status}</td><td>{b.paymentStatus}</td></tr>)}
              </tbody></table></div>
            )}
          </div>

          {asHost.length > 0 && (
            <div className="pa-c">
              <div className="pa-h">RESERVAS RECIBIDAS EN SUS ALOJAMIENTOS ({asHost.length})</div>
              <div className="pa-wrap"><table className="pa-t"><thead><tr><th>Código</th><th>Huésped</th><th>Posada</th><th>Fechas</th><th>Total</th><th>Estado</th><th>Pago a la posada</th></tr></thead><tbody>
                {asHost.map(b => <tr key={b.id}><td>{b.code}</td><td>{b.guest}</td><td>{b.posada}</td><td>{fd(b.checkIn)} → {fd(b.checkOut)}</td><td>{money(b.total)}</td><td>{BK_STATUS[b.status] ?? b.status}</td><td>{b.payoutStatus}</td></tr>)}
              </tbody></table></div>
            </div>
          )}

          <div className="pa-c">
            <div className="pa-h">PAGOS ({d.payments.length})</div>
            {d.payments.length === 0 ? <div className="pa-m">Ninguno.</div> : (
              <div className="pa-wrap"><table className="pa-t"><thead><tr><th>Fecha</th><th>Reserva</th><th>Tipo</th><th>Método</th><th>Monto</th><th>Estado</th></tr></thead><tbody>
                {d.payments.map(x => <tr key={x.id}><td>{fd(x.createdAt)}</td><td>{x.code}</td><td>{KIND[x.kind] ?? x.kind}</td><td>{METHODS.find(m => m.key === x.method)?.label ?? x.method}{x.reference ? <div className="pa-m">Ref. {x.reference}</div> : null}</td><td>{money(x.amountUsd)}{x.amountBs ? <div className="pa-m">Bs {x.amountBs.toLocaleString('es-VE')}</div> : null}</td><td>{x.status}</td></tr>)}
              </tbody></table></div>
            )}
          </div>

          <div className="pa-c">
            <div className="pa-h">CONVERSACIONES ({d.conversations.length})</div>
            {d.conversations.length === 0 ? <div className="pa-m">Ninguna.</div> : d.conversations.map(c => (
              <div className="pa-conv" key={c.id}>
                <button onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <span><b>{c.subject}</b> <span className="pa-m">· {c.type === 'support' ? 'Servicio al cliente' : 'Reserva'} · {c.messages.length} mensajes</span></span>
                  <span className="pa-m">{fd(c.lastMessageAt)} {open === c.id ? '▴' : '▾'}</span>
                </button>
                {open === c.id && <>
                  {c.messages.map(m => <div key={m.id} className={`pa-msg${m.senderRole === 'admin' ? ' adm' : ''}`}><small>{m.senderName} · {fdt(m.createdAt)}</small>{m.body}</div>)}
                  <div className="pa-msg"><Link href={`/mensajes/${c.id}`} style={{ color: '#C96510', fontWeight: 700 }}>Abrir y responder →</Link></div>
                </>}
              </div>
            ))}
          </div>

          {d.reviews.length > 0 && (
            <div className="pa-c">
              <div className="pa-h">RESEÑAS QUE ESCRIBIÓ ({d.reviews.length})</div>
              {d.reviews.map(r => <div key={r.id} className="pa-row"><span>{'★'.repeat(r.rating)} · {fd(r.createdAt)}</span><span>{r.texto}</span></div>)}
            </div>
          )}
        </div>

        <div>
          <div className="pa-c">
            <div className="pa-h">ESCRIBIRLE</div>
            <p className="pa-m" style={{ marginTop: 0 }}>Le llega a su bandeja de Mensajes y por correo. Puede responder ahí.</p>
            <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Asunto" maxLength={160} />
            <textarea value={body} onChange={e => setBody(e.target.value)} rows={5} placeholder="Mensaje" />
            <button className="pa-btn" disabled={busy || !subject.trim() || !body.trim()} onClick={enviar}>{busy ? 'Enviando…' : 'Enviar'}</button>
            {sendMsg && <div className="pa-m" role="status" style={{ marginTop: '.5rem' }}>{sendMsg}</div>}
          </div>

          <div className="pa-c">
            <div className="pa-h">DATOS</div>
            <div className="pa-row"><span>Edad</span><span>{edad(u.birthDate) != null ? `${edad(u.birthDate)} años` : '—'}</span></div>
            <div className="pa-row"><span>Nacimiento</span><span>{u.birthDate ? u.birthDate.split('-').reverse().join('/') : '—'}</span></div>
            <div className="pa-row"><span>Género</span><span>{p.genero || '—'}</span></div>
            <div className="pa-row"><span>Residencia</span><span>{[u.region, u.country].filter(Boolean).join(', ') || '—'}</span></div>
            <div className="pa-row"><span>Cómo nos conoció</span><span>{u.howHeard || '—'}</span></div>
            <div className="pa-row"><span>Acepta correos</span><span>{u.marketingOptIn ? 'Sí' : 'No'}</span></div>
            {u.role === 'host' ? <>
              <div className="pa-row"><span>Alojamientos que maneja</span><span>{p.numAlojamientos || '—'}</span></div>
              <div className="pa-row"><span>Dónde vende hoy</span><span>{(p.plataformas ?? []).join(', ') || '—'}</span></div>
            </> : <>
              <div className="pa-row"><span>Viaja con</span><span>{(p.viajaCon ?? []).join(', ') || '—'}</span></div>
              <div className="pa-row"><span>Le gusta</span><span>{(p.motivos ?? []).join(', ') || '—'}</span></div>
            </>}
            <div className="pa-row"><span>Favoritos guardados</span><span>{d.favorites}</span></div>
            <div className="pa-row"><span>Registro</span><span>{fd(u.createdAt)}</span></div>
            <div className="pa-row"><span>Último acceso</span><span>{fd(u.lastLoginAt)}</span></div>
          </div>

          <div className="pa-c">
            <div className="pa-h">ETAPA (CRM)</div>
            <div className="pa-chips">{CRM_STAGES.map(s => <button key={s.key} className={`pa-chip${(u.crmStage ?? 'nuevo') === s.key ? ' on' : ''}`} style={{ color: s.color }} onClick={() => crm({ crmStage: s.key })}>{s.label}</button>)}</div>
            <div className="pa-h" style={{ marginTop: '1rem' }}>NOTAS DEL EQUIPO</div>
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="Llamada, acuerdo, próximo paso…" />
            <button className="pa-btn g" disabled={!note.trim()} onClick={() => crm({ note })}>Guardar nota</button>
            {d.notes.map(n => <div key={n.id} className="pa-msg" style={{ border: '1px solid rgba(26,43,76,.06)', borderRadius: 8, marginTop: '.5rem' }}><small>{n.authorName ?? 'Equipo'} · {fdt(n.createdAt)}</small>{n.body}</div>)}
          </div>

          {u.role !== 'admin' && (
            <div className="pa-c" style={{ borderColor: 'rgba(180,35,24,.25)' }}>
              <div className="pa-h" style={{ color: '#B42318' }}>ELIMINAR CUENTA</div>
              <p className="pa-m" style={{ marginTop: 0 }}>Borra sus datos personales y no podrá volver a entrar. Sus reservas y mensajes se conservan sin su nombre. No se puede deshacer.</p>
              <button className="pa-btn" style={{ background: '#B42318' }} onClick={async () => { if (await adminDeleteUser(u.id, u.name)) window.location.href = '/admin?tab=users' }}>Eliminar a {u.name.split(' ')[0]}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
