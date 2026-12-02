'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import DateInput from '@/components/DateInput'

type Admin = { id: number; name: string; email: string }
type Msg = { id: number; authorId: number | null; authorName: string; toUserId: number | null; body: string; readBy: number[]; createdAt: string }
type Todo = { id: number; title: string; notes: string | null; assigneeId: number | null; dueDate: string | null; done: boolean; doneBy: number | null; doneAt: string | null; createdByName: string | null; createdAt: string }
type Data = { me: number; admins: Admin[]; messages: Msg[]; todos: Todo[]; unread: number }

const fdt = (s: string) => new Date(s).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fd = (s: string) => s.split('-').reverse().join('/')
const today = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)

// Pestaña "Equipo" del panel de admin: mensajes internos (a todos o a un admin) y lista de tareas.
export default function Equipo({ onUnread }: { onUnread?: (n: number) => void }) {
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [to, setTo] = useState('all')
  const [body, setBody] = useState('')
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState('')
  const [due, setDue] = useState('')
  const [filter, setFilter] = useState<'pend' | 'mine' | 'done'>('pend')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/team').catch(() => null)
    if (!r?.ok) { setErr('No se pudo cargar el equipo'); return }
    const j: Data = await r.json()
    setD(j)
    if (j.unread > 0) { await fetch('/api/admin/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'read' }) }); onUnread?.(0) }
  }, [onUnread])
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t) }, [load])

  const post = async (payload: object) => {
    setBusy(true)
    const r = await fetch('/api/admin/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    setBusy(false)
    if (!r.ok) { alert((await r.json().catch(() => ({}))).error ?? 'No se pudo guardar'); return false }
    await load(); return true
  }
  const patch = async (id: number, p: object) => { await fetch('/api/admin/team', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...p }) }); load() }
  const del = async (q: string) => { if (!confirm('¿Borrar?')) return; await fetch(`/api/admin/team?${q}`, { method: 'DELETE' }); load() }

  const name = (id: number | null) => d?.admins.find(a => a.id === id)?.name ?? '—'
  const todos = useMemo(() => (d?.todos ?? []).filter(t => filter === 'done' ? t.done : !t.done && (filter === 'pend' || t.assigneeId === d?.me || t.assigneeId === null))
    .sort((a, b) => filter === 'done' ? (b.doneAt ?? '').localeCompare(a.doneAt ?? '') : (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')), [d, filter])

  if (err) return <div style={{ color: '#B42318' }}>{err}</div>
  if (!d) return <div style={{ color: '#5E6A7D' }}>Cargando…</div>
  const pendientes = d.todos.filter(t => !t.done)

  return (
    <div className="eq">
      <style>{`
        .eq{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:1.2rem;align-items:start}
        @media(max-width:1000px){.eq{grid-template-columns:1fr}}
        .eq-c{background:#fff;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;padding:1.1rem 1.2rem}
        .eq-h{display:flex;justify-content:space-between;align-items:center;gap:.6rem;margin-bottom:.8rem}
        .eq-h b{font-size:1rem}
        .eq select,.eq input:not([type=checkbox]),.eq textarea{border:1.5px solid rgba(26,43,76,.12);border-radius:8px;padding:.55rem .7rem;font:inherit;font-size:.86rem;color:#1A2B4C;background:#fff;box-sizing:border-box}
        .eq textarea{width:100%;min-height:70px;resize:vertical}
        .eq .di{border:1.5px solid rgba(26,43,76,.12);border-radius:8px;padding:.5rem .65rem;font-size:.85rem;background:#fff;min-width:130px}
        .eq-row{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin-top:.5rem}
        .eq-btn{border:none;border-radius:8px;padding:.55rem 1rem;font:inherit;font-weight:700;font-size:.85rem;cursor:pointer;background:#E67E22;color:#fff}
        .eq-btn:disabled{opacity:.5;cursor:not-allowed}
        .eq-feed{max-height:520px;overflow-y:auto;margin-top:1rem;display:flex;flex-direction:column;gap:.55rem}
        .eq-m{border:1px solid rgba(26,43,76,.07);border-radius:10px;padding:.65rem .8rem;font-size:.87rem;white-space:pre-wrap;word-break:break-word}
        .eq-m.mine{background:#FFF8EF}
        .eq-m.dm{border-left:3px solid #2563EB}
        .eq-meta{display:flex;justify-content:space-between;gap:.5rem;font-size:.72rem;color:#5E6A7D;margin-bottom:.25rem}
        .eq-meta button{background:none;border:none;color:#B42318;cursor:pointer;font-size:.72rem;padding:0}
        .eq-to{font-weight:700;color:#2563EB}
        .eq-tabs{display:flex;gap:.3rem}
        .eq .eq-tab{border:1.5px solid rgba(26,43,76,.12);background:#fff;font:inherit;font-size:.76rem;font-weight:700;padding:.3rem .65rem;border-radius:99px !important;cursor:pointer;color:#1A2B4C}
        .eq .eq-tab.on{background:#1A2B4C;color:#fff;border-color:#1A2B4C}
        .eq-t{display:flex;gap:.65rem;align-items:flex-start;padding:.6rem 0;border-bottom:1px solid rgba(26,43,76,.06)}
        .eq-t input[type=checkbox]{width:18px;height:18px;margin-top:.15rem;accent-color:#067647;flex:none;cursor:pointer}
        .eq-t .tt{font-size:.9rem;font-weight:600}
        .eq-t.done .tt{text-decoration:line-through;color:#5E6A7D}
        .eq-t small{display:block;color:#5E6A7D;font-size:.74rem;margin-top:.1rem}
        .eq-late{color:#B42318;font-weight:700}
        .eq-t select{font-size:.75rem;padding:.2rem .4rem}
        .eq-t .x{margin-left:auto;background:none;border:none;color:#B42318;cursor:pointer;font-size:.75rem}
        .eq-empty{color:#5E6A7D;font-size:.85rem;padding:.8rem 0}
      `}</style>

      <div className="eq-c">
        <div className="eq-h"><b>Mensajes internos</b><span style={{ fontSize: '.75rem', color: '#5E6A7D' }}>Solo los ven los admins · {d.admins.length} en el equipo</span></div>
        <textarea value={body} onChange={e => setBody(e.target.value)} placeholder="Escribe al equipo…" onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && body.trim()) { post({ kind: 'message', body, to }).then(ok => ok && setBody('')) } }} />
        <div className="eq-row">
          <span style={{ fontSize: '.8rem', color: '#5E6A7D' }}>Para</span>
          <select value={to} onChange={e => setTo(e.target.value)}>
            <option value="all">Todos los admins</option>
            {d.admins.filter(a => a.id !== d.me).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button className="eq-btn" disabled={busy || !body.trim()} onClick={async () => { if (await post({ kind: 'message', body, to })) setBody('') }}>Enviar</button>
          <span style={{ fontSize: '.72rem', color: '#5E6A7D' }}>Les avisamos por correo.</span>
        </div>
        <div className="eq-feed">
          {d.messages.length === 0 ? <div className="eq-empty">Aún no hay mensajes. Escribe el primero.</div> : d.messages.map(m => {
            const mine = m.authorId === d.me
            return (
              <div key={m.id} className={`eq-m${mine ? ' mine' : ''}${m.toUserId ? ' dm' : ''}`}>
                <div className="eq-meta">
                  <span><b style={{ color: '#1A2B4C' }}>{mine ? 'Tú' : m.authorName}</b> → <span className="eq-to">{m.toUserId === null ? 'Todos' : m.toUserId === d.me ? 'Ti' : name(m.toUserId)}</span> · {fdt(m.createdAt)}</span>
                  {mine && <button onClick={() => del(`message=${m.id}`)}>Borrar</button>}
                </div>
                {m.body}
              </div>
            )
          })}
        </div>
      </div>

      <div className="eq-c">
        <div className="eq-h">
          <b>Tareas <span style={{ color: '#5E6A7D', fontWeight: 600 }}>({pendientes.length} pendientes)</span></b>
          <div className="eq-tabs">
            {([['pend', 'Pendientes'], ['mine', 'Mías'], ['done', 'Hechas']] as const).map(([k, l]) => <button key={k} className={`eq-tab${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
          </div>
        </div>
        <input style={{ width: '100%' }} value={title} onChange={e => setTitle(e.target.value)} placeholder="Nueva tarea: llamar a la posada de Mochima…" onKeyDown={async e => { if (e.key === 'Enter' && title.trim() && await post({ kind: 'todo', title, assigneeId: assignee || null, dueDate: due || null })) { setTitle(''); setDue('') } }} />
        <div className="eq-row">
          <select value={assignee} onChange={e => setAssignee(e.target.value)}>
            <option value="">Sin asignar</option>
            {d.admins.map(a => <option key={a.id} value={a.id}>{a.id === d.me ? `Yo (${a.name})` : a.name}</option>)}
          </select>
          <DateInput value={due} min={today()} onChange={setDue} aria-label="Fecha límite" placeholder="Fecha límite" />
          <button className="eq-btn" disabled={busy || !title.trim()} onClick={async () => { if (await post({ kind: 'todo', title, assigneeId: assignee || null, dueDate: due || null })) { setTitle(''); setDue('') } }}>Añadir</button>
        </div>
        <div style={{ marginTop: '.8rem' }}>
          {todos.length === 0 ? <div className="eq-empty">{filter === 'done' ? 'Todavía no hay tareas hechas.' : 'Nada pendiente. 🎉'}</div> : todos.map(t => (
            <div key={t.id} className={`eq-t${t.done ? ' done' : ''}`}>
              <input type="checkbox" checked={t.done} onChange={e => patch(t.id, { done: e.target.checked })} aria-label={t.done ? 'Marcar como pendiente' : 'Marcar como hecha'} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tt">{t.title}</div>
                <small>
                  {t.dueDate && <span className={!t.done && t.dueDate < today() ? 'eq-late' : ''}>📅 {fd(t.dueDate)}{!t.done && t.dueDate < today() ? ' · atrasada' : ''} · </span>}
                  {t.done ? `Hecha por ${name(t.doneBy)}${t.doneAt ? ` · ${fdt(t.doneAt)}` : ''}` : `Creada por ${t.createdByName ?? '—'}`}
                </small>
              </div>
              {!t.done && (
                <select value={t.assigneeId ?? ''} onChange={e => patch(t.id, { assigneeId: e.target.value || null })} aria-label="Responsable">
                  <option value="">Sin asignar</option>
                  {d.admins.map(a => <option key={a.id} value={a.id}>{a.name.split(' ')[0]}</option>)}
                </select>
              )}
              <button className="x" onClick={() => del(`todo=${t.id}`)}>Borrar</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
