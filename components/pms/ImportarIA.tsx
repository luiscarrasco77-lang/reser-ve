'use client'

import { useRef, useState } from 'react'
import DateInput from '@/components/DateInput'
import { CHANNELS } from '@/lib/channels'

// Asistente para pasar al calendario reservas que el posadero tiene en cualquier formato:
// mensajes de WhatsApp, libreta (foto), Excel, CSV, PDF o texto. La IA propone; el posadero
// revisa, corrige y confirma. Cada reserva confirmada se crea con /api/host/reservations
// (mismas validaciones de fechas, habitaciones y overbooking que una reserva a mano).

type Proposal = {
  id: number; guestName: string; start: string; end: string; roomIds: number[]; rooms: number
  guests: number | null; totalUsd: number | null; source: string; guestPhone: string; guestEmail: string; note: string
  confidence: 'alta' | 'media' | 'baja'; doubt: string; problems: string[]; duplicate: boolean
}
type Row = Proposal & { on: boolean; state: 'idle' | 'saving' | 'saved' | 'error'; error?: string }

const SOURCES = CHANNELS.filter(c => !['reserve', 'google', 'cerrado'].includes(c.key))
const ACCEPT = '.xlsx,.xlsm,.csv,.txt,.pdf,image/*'
const fmt = (d: string) => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function ImportarIA({ posada, onSaved }: { posada: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [notices, setNotices] = useState<string[]>([])
  const [rooms, setRooms] = useState<{ id: number; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const next = [...files, ...Array.from(list)].slice(0, 5)
    const big = next.find(f => f.size > 8 * 1024 * 1024)
    setError(big ? `${big.name} pesa más de 8 MB` : '')
    setFiles(next.filter(f => f.size <= 8 * 1024 * 1024))
  }

  async function analyze() {
    setBusy(true); setError(''); setRows(null); setNotices([])
    const fd = new FormData()
    fd.set('posada', posada); fd.set('text', text)
    files.forEach(f => fd.append('files', f))
    try {
      const r = await fetch('/api/host/import-ai', { method: 'POST', body: fd })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No pude analizar lo que enviaste'); return }
      setRooms(d.rooms ?? [])
      setNotices(d.notices ?? [])
      setRows((d.proposals as Proposal[]).map(p => ({ ...p, on: !p.duplicate && !!p.start && !!p.end && !!p.guestName, state: 'idle' })))
    } catch { setError('Error de red. Intenta de nuevo.') } finally { setBusy(false) }
  }

  const upd = (id: number, patch: Partial<Row>) => setRows(rs => rs!.map(r => r.id === id ? { ...r, ...patch, state: r.state === 'saved' ? 'saved' : 'idle', error: undefined } : r))

  async function saveAll() {
    if (!rows) return
    setSaving(true)
    let saved = 0
    for (const r of rows) {
      if (!r.on || r.state === 'saved') continue
      setRows(rs => rs!.map(x => x.id === r.id ? { ...x, state: 'saving' } : x))
      const res = await fetch('/api/host/reservations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          posada, kind: 'reserva', start: r.start, end: r.end, roomIds: r.roomIds, rooms: r.rooms,
          guestName: r.guestName, guestPhone: r.guestPhone, guestEmail: r.guestEmail,
          guests: r.guests ?? '', totalUsd: r.totalUsd ?? '', source: r.source,
          note: [r.note, 'Importada con IA'].filter(Boolean).join(' · '),
        }),
      }).catch(() => null)
      const d = await res?.json().catch(() => ({}))
      const ok = !!res?.ok
      if (ok) saved++
      setRows(rs => rs!.map(x => x.id === r.id ? { ...x, state: ok ? 'saved' : 'error', error: ok ? undefined : (d?.error || 'No se pudo guardar') } : x))
    }
    setSaving(false)
    if (saved) onSaved()
  }

  const pending = rows?.filter(r => r.on && r.state !== 'saved') ?? []
  const savedCount = rows?.filter(r => r.state === 'saved').length ?? 0

  if (!open) return (
    <button type="button" className="ia-open" onClick={() => setOpen(true)}>
      <span className="ia-spark" aria-hidden="true">✦</span>
      <span><strong>Pasar reservas con IA</strong><small>Pega tus mensajes o sube tu Excel, PDF o una foto de tu libreta: lo pasamos al calendario.</small></span>
    </button>
  )

  return (
    <div className="ia card">
      <div className="ia-head">
        <div>
          <div className="ia-title"><span className="ia-spark" aria-hidden="true">✦</span> Pasar reservas con IA</div>
          <p className="muted">Mándalo como lo tengas: mensajes de WhatsApp, notas, un Excel o CSV, un PDF o fotos de tu libreta. Revisas todo antes de guardarlo.</p>
        </div>
        <button type="button" className="x" onClick={() => { setOpen(false); setRows(null) }}>Cerrar</button>
      </div>

      {!rows && (<>
        <label className="ia-label" htmlFor="ia-text">Pega aquí tus reservas</label>
        <textarea id="ia-text" className="ia-text" rows={6} value={text} onChange={e => setText(e.target.value)}
          placeholder={'Ej: "María Gómez del 12 al 15 de diciembre, 2 personas, habitación matrimonial"\no copia y pega la conversación de WhatsApp'} />
        <div className={`ia-drop${drag ? ' on' : ''}`}
          onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}>
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>Subir archivos</button>
          <span className="muted">o arrástralos aquí · Excel, CSV, PDF, fotos o texto · hasta 5, de 8 MB</span>
          <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
        </div>
        {files.length > 0 && (
          <ul className="ia-files">
            {files.map((f, i) => <li key={i}><span>{f.name}</span><button type="button" className="x" onClick={() => setFiles(fs => fs.filter((_, k) => k !== i))}>Quitar</button></li>)}
          </ul>
        )}
        {error && <div className="err ui-appear" role="alert">{error}</div>}
        <div className="row" style={{ marginTop: '.9rem' }}>
          <button type="button" className="btn" aria-busy={busy} disabled={busy || (!text.trim() && files.length === 0)} onClick={analyze}>
            {busy ? <><span className="btn-spinner" aria-hidden="true" /> Leyendo tus reservas…</> : 'Leer reservas'}
          </button>
          {busy && <span className="muted">Puede tardar hasta un minuto.</span>}
        </div>
      </>)}

      {rows && (<>
        {notices.length > 0 && <ul className="ia-notices">{notices.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        {rows.length === 0 ? (
          <p className="muted" style={{ margin: '1rem 0' }}>No encontré reservas en lo que enviaste. Prueba pegando el texto o con otra foto más nítida.</p>
        ) : (
          <p className="muted" style={{ margin: '.4rem 0 .8rem' }}>Encontré {rows.length} {rows.length === 1 ? 'reserva' : 'reservas'}. Revisa, corrige lo que haga falta y desmarca las que no quieras guardar.</p>
        )}
        <div className="ia-list">
          {rows.map(r => (
            <div key={r.id} className={`ia-row${r.on ? '' : ' off'}${r.state === 'saved' ? ' saved' : ''}${r.state === 'error' ? ' bad' : ''}`}>
              <div className="ia-row-top">
                <label className="ia-check">
                  <input type="checkbox" checked={r.on} disabled={r.state === 'saved'} onChange={e => upd(r.id, { on: e.target.checked })} />
                  <span>{r.state === 'saved' ? 'Guardada' : 'Guardar'}</span>
                </label>
                {r.confidence !== 'alta' && r.state !== 'saved' && <span className="ia-conf">Confianza {r.confidence}</span>}
              </div>
              <div className="ia-grid">
                <label>Huésped<input value={r.guestName} onChange={e => upd(r.id, { guestName: e.target.value })} /></label>
                <label>Llegada<DateInput className="di-box" value={r.start} onChange={v => upd(r.id, { start: v })} /></label>
                <label>Salida<DateInput className="di-box" value={r.end} min={r.start || undefined} onChange={v => upd(r.id, { end: v })} /></label>
                <label>Habitación
                  <select value={r.roomIds[0] ?? ''} onChange={e => upd(r.id, { roomIds: e.target.value ? [Number(e.target.value)] : [] })}>
                    <option value="">Asignar sola ({r.rooms})</option>
                    {rooms.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                </label>
                <label>Canal
                  <select value={r.source} onChange={e => upd(r.id, { source: e.target.value })}>
                    {SOURCES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </label>
                <label>Personas<input type="number" min={1} max={50} value={r.guests ?? ''} onChange={e => upd(r.id, { guests: e.target.value ? Number(e.target.value) : null })} /></label>
                <label>Total USDT<input type="number" min={0} step="0.01" value={r.totalUsd ?? ''} onChange={e => upd(r.id, { totalUsd: e.target.value ? Number(e.target.value) : null })} /></label>
                <label className="ia-wide">Nota<input value={r.note} onChange={e => upd(r.id, { note: e.target.value })} /></label>
              </div>
              {r.start && r.end && <div className="ia-sum">{fmt(r.start)} → {fmt(r.end)}</div>}
              {(r.doubt || r.problems.length > 0) && r.state !== 'saved' && (
                <ul className="ia-warn">{[r.doubt, ...r.problems].filter(Boolean).map((w, i) => <li key={i}>{w}</li>)}</ul>
              )}
              {r.state === 'error' && <div className="err" role="alert">{r.error}</div>}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: '1rem', justifyContent: 'space-between' }}>
          <button type="button" className="btn ghost" onClick={() => setRows(null)} disabled={saving}>Volver a enviar</button>
          <div className="row">
            {savedCount > 0 && <span className="ok" role="status">✓ {savedCount} {savedCount === 1 ? 'guardada' : 'guardadas'} en tu calendario</span>}
            <button type="button" className="btn" aria-busy={saving} disabled={saving || pending.length === 0} onClick={saveAll}>
              {saving ? <><span className="btn-spinner" aria-hidden="true" /> Guardando…</> : `Guardar ${pending.length} ${pending.length === 1 ? 'reserva' : 'reservas'}`}
            </button>
          </div>
        </div>
      </>)}
    </div>
  )
}
