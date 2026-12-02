'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CRM_STAGES, CRM_TAG_SUGGESTIONS, stageOf } from '@/lib/crm'
import { RANGOS_EDAD, edad, rangoEdad, rolLabel, type Perfil } from '@/lib/profile'

type U = {
  id: number; name: string; email: string; role: 'traveler' | 'host' | 'admin'; phone: string | null; country: string | null; region: string | null
  birthDate: string | null; howHeard: string | null; marketingOptIn: boolean; perfil: Perfil | null
  crmStage: string | null; crmTags: string[]; lastLoginAt: string | null; createdAt: string
  reservas: number; reservasPagadas: number; gastoUsd: number; ultimaReserva: string | null
  posadas: { nombre: string; slug: string; status: string; destino: string; alojamiento: string }[]
  reservasRecibidas: number; ventasUsd: number
}
type Note = { id: number; body: string; authorName: string | null; createdAt: string }

const ROLE: Record<U['role'], string> = { traveler: 'Viajero', host: 'Posadero', admin: 'Admin' }
const fmtDate = (s: string | null) => s ? new Date(s).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' USDT'
const daysAgo = (s: string | null) => s ? Math.floor((Date.now() - Date.parse(s)) / 86400000) : null
const residencia = (u: U) => [u.region, u.country].filter(Boolean).join(', ') || '—'
const waLink = (p: string) => `https://wa.me/${p.replace(/\D/g, '').replace(/^0/, '58')}`

// Conteo de valores (para los gráficos de barras del resumen).
function count<T>(list: T[], key: (x: T) => string | string[] | null | undefined) {
  const m = new Map<string, number>()
  for (const x of list) { const k = key(x); for (const v of (Array.isArray(k) ? k : [k])) if (v) m.set(v, (m.get(v) ?? 0) + 1) }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

export default function CrmClient() {
  const [all, setAll] = useState<U[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [role, setRole] = useState<'' | U['role']>('')
  const [stage, setStage] = useState('')
  const [country, setCountry] = useState('')
  const [age, setAge] = useState('')
  const [tag, setTag] = useState('')
  const [onlyOptIn, setOnlyOptIn] = useState(false)
  const [sel, setSel] = useState<U | null>(null)

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/crm').catch(() => null)
    if (!r?.ok) { setErr('No se pudo cargar el CRM'); return }
    setAll((await r.json()).users)
  }, [])
  useEffect(() => { load() }, [load])

  const list = useMemo(() => (all ?? []).filter(u => {
    const qq = q.trim().toLowerCase()
    if (qq && ![u.name, u.email, u.phone, u.region, u.country, ...u.posadas.map(p => p.nombre)].some(v => v?.toLowerCase().includes(qq))) return false
    if (role && u.role !== role) return false
    if (stage && (u.crmStage ?? 'nuevo') !== stage) return false
    if (country && (country === 'VE' ? u.country !== 'Venezuela' || !u.region : u.country !== country)) return false
    if (age && rangoEdad(edad(u.birthDate)) !== age) return false
    if (tag && !u.crmTags.includes(tag)) return false
    if (onlyOptIn && !u.marketingOptIn) return false
    return true
  }), [all, q, role, stage, country, age, tag, onlyOptIn])

  const stats = useMemo(() => {
    const u = all ?? []
    const m30 = u.filter(x => (daysAgo(x.createdAt) ?? 999) <= 30).length
    return {
      total: u.length, viajeros: u.filter(x => x.role === 'traveler').length, posaderos: u.filter(x => x.role === 'host').length, nuevos30: m30,
      conPerfil: u.filter(x => x.birthDate).length, optIn: u.filter(x => x.marketingOptIn).length,
      compradores: u.filter(x => x.reservasPagadas > 0).length, gasto: u.reduce((s, x) => s + x.gastoUsd, 0),
      edades: RANGOS_EDAD.map(r => [r.key, u.filter(x => rangoEdad(edad(x.birthDate)) === r.key).length] as [string, number]),
      paises: count(u, x => x.country).slice(0, 6),
      estados: count(u.filter(x => x.country === 'Venezuela'), x => x.region).slice(0, 8),
      canal: count(u, x => x.howHeard).slice(0, 6),
      roles: count(u.filter(x => x.role === 'host'), x => rolLabel(x.perfil?.rolPosada) || null),
      viajaCon: count(u, x => x.perfil?.viajaCon).slice(0, 6),
      plataformas: count(u.filter(x => x.role === 'host'), x => x.perfil?.plataformas).slice(0, 6),
    }
  }, [all])
  const tags = useMemo(() => [...new Set([...(all ?? []).flatMap(u => u.crmTags), ...CRM_TAG_SUGGESTIONS])], [all])
  const countries = useMemo(() => count(all ?? [], x => x.country).map(([k]) => k), [all])

  async function save(u: U, patch: { crmStage?: string; crmTags?: string[] }) {
    const next = { ...u, ...patch }
    setAll(a => a?.map(x => x.id === u.id ? next : x) ?? null); setSel(next)
    await fetch('/api/admin/crm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: u.id, ...patch }) })
  }

  function exportCsv() {
    const head = ['Nombre', 'Correo', 'Teléfono', 'Tipo', 'Edad', 'País', 'Estado', 'Género', 'Rol en posada', 'Alojamientos', 'Plataformas', 'Viaja con', 'Le gusta', 'Cómo nos conoció', 'Acepta correos', 'Etapa', 'Etiquetas', 'Reservas', 'Gasto USDT', 'Posadas', 'Reservas recibidas', 'Ventas USDT', 'Registro', 'Último acceso']
    const rows = list.map(u => [u.name, u.email, u.phone ?? '', ROLE[u.role], String(edad(u.birthDate) ?? ''), u.country ?? '', u.region ?? '', u.perfil?.genero ?? '', rolLabel(u.perfil?.rolPosada), u.perfil?.numAlojamientos ?? '', (u.perfil?.plataformas ?? []).join(' / '), (u.perfil?.viajaCon ?? []).join(' / '), (u.perfil?.motivos ?? []).join(' / '), u.howHeard ?? '', u.marketingOptIn ? 'Sí' : 'No', stageOf(u.crmStage).label, u.crmTags.join(' / '), String(u.reservas), String(u.gastoUsd), u.posadas.map(p => p.nombre).join(' / '), String(u.reservasRecibidas), String(u.ventasUsd), fmtDate(u.createdAt), fmtDate(u.lastLoginAt)])
    const csv = '﻿' + [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `crm-reserve-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
  }

  const Bars = ({ title, data }: { title: string; data: [string, number][] }) => {
    const max = Math.max(1, ...data.map(d => d[1]))
    return (
      <div className="cr-card">
        <div className="cr-h">{title}</div>
        {data.length === 0 || data.every(d => !d[1]) ? <div className="cr-muted">Aún sin datos</div> : data.map(([k, v]) => (
          <div className="cr-bar" key={k}><span>{k}</span><i><b style={{ width: `${(v / max) * 100}%` }} /></i><em>{v}</em></div>
        ))}
      </div>
    )
  }

  return (
    <div className="cr">
      <style>{`
        body{margin:0;background:#FDFBF7;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C}
        .cr{max-width:1320px;margin:0 auto;padding:1.5rem 1.25rem 4rem}
        .cr-top{display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;margin-bottom:1.2rem}
        .cr h1{font-family:'Playfair Display',Georgia,serif;font-size:2rem;margin:.3rem 0 .2rem}
        .cr-muted{color:#5E6A7D;font-size:.85rem}
        .cr-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.7rem;margin-bottom:1rem}
        .cr-kpi{background:#fff;border:1px solid rgba(26,43,76,.08);border-radius:10px;padding:.85rem 1rem}
        .cr-kpi span{display:block;font-size:.72rem;font-weight:700;color:#5E6A7D}
        .cr-kpi b{font-size:1.5rem;font-weight:800}
        .cr-kpi small{display:block;color:#5E6A7D;font-size:.72rem}
        .cr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:.7rem;margin-bottom:1.3rem}
        .cr-card{background:#fff;border:1px solid rgba(26,43,76,.08);border-radius:10px;padding:.9rem 1rem}
        .cr-h{font-size:.75rem;font-weight:800;color:#C96510;margin-bottom:.55rem}
        .cr-bar{display:grid;grid-template-columns:minmax(0,1.2fr) 1fr 2rem;gap:.5rem;align-items:center;font-size:.8rem;margin:.3rem 0}
        .cr-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .cr-bar i{display:block;height:7px;background:#F0ECE6;border-radius:9px;overflow:hidden}
        .cr-bar b{display:block;height:100%;background:#E67E22;border-radius:9px}
        .cr-bar em{font-style:normal;font-weight:700;text-align:right}
        .cr-filters{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-bottom:.8rem}
        .cr-filters input,.cr-filters select{border:1.5px solid rgba(26,43,76,.12);border-radius:8px;padding:.5rem .7rem;font:inherit;font-size:.85rem;background:#fff;color:#1A2B4C}
        .cr-filters input[type=search]{flex:1;min-width:220px}
        .cr-btn{border:none;border-radius:8px;padding:.55rem .9rem;font:inherit;font-weight:700;font-size:.85rem;cursor:pointer;background:#E67E22;color:#fff;text-decoration:none;display:inline-block}
        .cr-btn.g{background:#fff;color:#1A2B4C;border:1.5px solid rgba(26,43,76,.12)}
        .cr-table{width:100%;border-collapse:collapse;background:#fff;border:1px solid rgba(26,43,76,.08);border-radius:10px;overflow:hidden;font-size:.84rem}
        .cr-table th{text-align:left;font-size:.7rem;color:#5E6A7D;font-weight:700;padding:.6rem .7rem;background:#FAF7F2;border-bottom:1px solid rgba(26,43,76,.08);white-space:nowrap}
        .cr-table td{padding:.6rem .7rem;border-bottom:1px solid rgba(26,43,76,.06);vertical-align:top}
        .cr-table tr{cursor:pointer}
        .cr-table tbody tr:hover{background:#FDFBF7}
        .cr-pill{display:inline-block;font-size:.7rem;font-weight:700;padding:.15rem .5rem;border-radius:99px;white-space:nowrap}
        .cr-tag{display:inline-block;font-size:.68rem;background:#F0ECE6;border-radius:99px;padding:.1rem .45rem;margin:.1rem .2rem 0 0}
        .cr-wrap{overflow-x:auto}
        .cr-ov{position:fixed;inset:0;background:rgba(15,27,48,.35);z-index:300;display:flex;justify-content:flex-end}
        .cr-dr{width:min(520px,100%);height:100%;overflow-y:auto;background:#FDFBF7;padding:1.4rem 1.4rem 3rem;box-sizing:border-box}
        .cr-dr h2{font-family:'Playfair Display',Georgia,serif;margin:.2rem 0 .1rem;font-size:1.5rem}
        .cr-row{display:flex;justify-content:space-between;gap:1rem;padding:.4rem 0;border-bottom:1px solid rgba(26,43,76,.07);font-size:.85rem}
        .cr-row span:first-child{color:#5E6A7D}
        .cr-row span:last-child{text-align:right}
        .cr-chips{display:flex;flex-wrap:wrap;gap:.35rem;margin:.4rem 0}
        .cr .cr-chip{border:1.5px solid rgba(26,43,76,.12);background:#fff;font:inherit;font-size:.75rem;font-weight:600;padding:.3rem .6rem;border-radius:99px !important;cursor:pointer;color:#1A2B4C}
        .cr .cr-chip.on{border-color:currentColor;background:rgba(230,126,34,.08)}
        .cr textarea{width:100%;box-sizing:border-box;border:1.5px solid rgba(26,43,76,.12);border-radius:8px;padding:.6rem .7rem;font:inherit;font-size:.85rem;min-height:70px}
        .cr-note{background:#fff;border:1px solid rgba(26,43,76,.08);border-radius:8px;padding:.6rem .7rem;margin-top:.5rem;font-size:.84rem;white-space:pre-wrap}
        .cr-note small{display:flex;justify-content:space-between;color:#5E6A7D;font-size:.7rem;margin-bottom:.25rem}
        .cr-note button{background:none;border:none;color:#B42318;cursor:pointer;font-size:.7rem;padding:0}
      `}</style>
      <Link href="/admin" style={{ color: '#5E6A7D', textDecoration: 'none', fontSize: '.85rem' }}>← Volver al panel</Link>
      <div className="cr-top">
        <div><h1>CRM</h1><div className="cr-muted">Viajeros y posaderos: quiénes son, qué hacen en RESER-VE y en qué punto está cada relación.</div></div>
        <button className="cr-btn g" onClick={exportCsv} disabled={!list.length}>Exportar a Excel ({list.length})</button>
      </div>
      {err && <div className="cr-card" style={{ color: '#B42318' }}>{err}</div>}
      {!all ? !err && <div className="cr-muted">Cargando…</div> : (
        <>
          <div className="cr-kpis">
            <div className="cr-kpi"><span>Usuarios</span><b>{stats.total}</b><small>+{stats.nuevos30} en 30 días</small></div>
            <div className="cr-kpi"><span>Viajeros</span><b>{stats.viajeros}</b><small>{stats.compradores} ya pagaron una reserva</small></div>
            <div className="cr-kpi"><span>Posaderos</span><b>{stats.posaderos}</b></div>
            <div className="cr-kpi"><span>Perfil completo</span><b>{stats.total ? Math.round(stats.conPerfil / stats.total * 100) : 0}%</b><small>{stats.conPerfil} con edad y residencia</small></div>
            <div className="cr-kpi"><span>Aceptan correos</span><b>{stats.optIn}</b></div>
            <div className="cr-kpi"><span>Gasto de viajeros</span><b>{money(stats.gasto)}</b></div>
          </div>
          <div className="cr-grid">
            <Bars title="EDAD" data={stats.edades} />
            <Bars title="PAÍS DE RESIDENCIA" data={stats.paises} />
            <Bars title="ESTADO (VENEZUELA)" data={stats.estados} />
            <Bars title="CÓMO NOS CONOCIERON" data={stats.canal} />
            <Bars title="ROL DE LOS POSADEROS" data={stats.roles} />
            <Bars title="POSADEROS: DÓNDE VENDEN HOY" data={stats.plataformas} />
            <Bars title="VIAJEROS: CON QUIÉN VIAJAN" data={stats.viajaCon} />
          </div>

          <div className="cr-filters">
            <input type="search" placeholder="Buscar nombre, correo, teléfono, posada…" value={q} onChange={e => setQ(e.target.value)} />
            <select value={role} onChange={e => setRole(e.target.value as '' | U['role'])}><option value="">Todos</option><option value="traveler">Viajeros</option><option value="host">Posaderos</option><option value="admin">Admins</option></select>
            <select value={stage} onChange={e => setStage(e.target.value)}><option value="">Toda etapa</option>{CRM_STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            <select value={country} onChange={e => setCountry(e.target.value)}><option value="">Todo país</option>{countries.map(c => <option key={c} value={c}>{c}</option>)}</select>
            <select value={age} onChange={e => setAge(e.target.value)}><option value="">Toda edad</option>{RANGOS_EDAD.map(r => <option key={r.key} value={r.key}>{r.key} años</option>)}</select>
            <select value={tag} onChange={e => setTag(e.target.value)}><option value="">Toda etiqueta</option>{tags.map(t => <option key={t} value={t}>{t}</option>)}</select>
            <label className="cr-muted" style={{ display: 'flex', gap: '.35rem', alignItems: 'center' }}><input type="checkbox" checked={onlyOptIn} onChange={e => setOnlyOptIn(e.target.checked)} />Aceptan correos</label>
          </div>

          <div className="cr-wrap">
            <table className="cr-table">
              <thead><tr><th>Nombre</th><th>Tipo</th><th>Etapa</th><th>Edad</th><th>Residencia</th><th>Actividad</th><th>Registro</th><th>Último acceso</th></tr></thead>
              <tbody>
                {list.map(u => {
                  const st = stageOf(u.crmStage)
                  return (
                    <tr key={u.id} onClick={() => setSel(u)}>
                      <td><b>{u.name}</b><div className="cr-muted">{u.email}</div>{u.crmTags.map(t => <span key={t} className="cr-tag">{t}</span>)}</td>
                      <td>{ROLE[u.role]}{u.role === 'host' && u.perfil?.rolPosada && <div className="cr-muted">{rolLabel(u.perfil.rolPosada)}</div>}</td>
                      <td><span className="cr-pill" style={{ color: st.color, background: st.color + '18' }}>{st.label}</span></td>
                      <td>{edad(u.birthDate) ?? '—'}</td>
                      <td>{residencia(u)}</td>
                      <td>{u.role === 'host'
                        ? <>{u.posadas.length} {u.posadas.length === 1 ? 'alojamiento' : 'alojamientos'}<div className="cr-muted">{u.reservasRecibidas} reservas · {money(u.ventasUsd)}</div></>
                        : <>{u.reservas} reservas<div className="cr-muted">{money(u.gastoUsd)} pagado</div></>}</td>
                      <td>{fmtDate(u.createdAt)}</td>
                      <td>{u.lastLoginAt ? `hace ${daysAgo(u.lastLoginAt)} d` : '—'}</td>
                    </tr>
                  )
                })}
                {list.length === 0 && <tr><td colSpan={8} className="cr-muted" style={{ textAlign: 'center', padding: '2rem' }}>Nadie coincide con estos filtros.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      {sel && <Ficha u={sel} tags={tags} onClose={() => setSel(null)} onSave={p => save(sel, p)} />}
    </div>
  )
}

function Ficha({ u, tags, onClose, onSave }: { u: U; tags: string[]; onClose: () => void; onSave: (p: { crmStage?: string; crmTags?: string[] }) => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [text, setText] = useState('')
  const [newTag, setNewTag] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { fetch(`/api/admin/crm?userId=${u.id}`).then(r => r.ok ? r.json() : { notes: [] }).then(d => setNotes(d.notes)).catch(() => setNotes([])) }, [u.id])
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])

  async function addNote() {
    if (!text.trim()) return
    setBusy(true)
    const r = await fetch('/api/admin/crm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: u.id, note: text }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (r.ok) { setNotes(n => [d.note, ...(n ?? [])]); setText('') }
  }
  async function delNote(id: number) {
    if (!confirm('¿Borrar esta nota?')) return
    await fetch(`/api/admin/crm?noteId=${id}`, { method: 'DELETE' })
    setNotes(n => n?.filter(x => x.id !== id) ?? null)
  }
  const toggleTag = (t: string) => onSave({ crmTags: u.crmTags.includes(t) ? u.crmTags.filter(x => x !== t) : [...u.crmTags, t] })
  const p = u.perfil ?? {}
  const Row = ({ l, v }: { l: string; v: React.ReactNode }) => <div className="cr-row"><span>{l}</span><span>{v || '—'}</span></div>

  return (
    <div className="cr-ov" onClick={onClose}>
      <div className="cr-dr" onClick={e => e.stopPropagation()} role="dialog" aria-label={u.name}>
        <button className="cr-btn g" style={{ float: 'right' }} onClick={onClose}>Cerrar</button>
        <div className="cr-muted">{ROLE[u.role]}{u.role === 'host' && p.rolPosada ? ` · ${rolLabel(p.rolPosada)}` : ''}</div>
        <h2>{u.name}</h2>
        <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap', margin: '.6rem 0 1rem' }}>
          <Link className="cr-btn" href={`/admin/usuarios/${u.id}`}>Ver perfil completo</Link>
          <a className="cr-btn g" href={`mailto:${u.email}`}>Escribir correo</a>
          {u.phone && <a className="cr-btn g" href={waLink(u.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        </div>

        <div className="cr-h">ETAPA</div>
        <div className="cr-chips">{CRM_STAGES.map(s => <button key={s.key} className={`cr-chip${(u.crmStage ?? 'nuevo') === s.key ? ' on' : ''}`} style={{ color: s.color }} onClick={() => onSave({ crmStage: s.key })}>{s.label}</button>)}</div>
        <div className="cr-h" style={{ marginTop: '.8rem' }}>ETIQUETAS</div>
        <div className="cr-chips">{tags.map(t => <button key={t} className={`cr-chip${u.crmTags.includes(t) ? ' on' : ''}`} style={{ color: u.crmTags.includes(t) ? '#B85A0D' : undefined }} onClick={() => toggleTag(t)}>{t}</button>)}</div>
        <form onSubmit={e => { e.preventDefault(); const t = newTag.trim(); if (t && !u.crmTags.includes(t)) onSave({ crmTags: [...u.crmTags, t] }); setNewTag('') }} style={{ display: 'flex', gap: '.4rem', marginBottom: '1rem' }}>
          <input value={newTag} onChange={e => setNewTag(e.target.value)} placeholder="Nueva etiqueta" maxLength={30} style={{ flex: 1, border: '1.5px solid rgba(26,43,76,.12)', borderRadius: 8, padding: '.45rem .6rem', font: 'inherit', fontSize: '.85rem' }} />
          <button className="cr-btn g" type="submit">Añadir</button>
        </form>

        <div className="cr-h">PERFIL</div>
        <Row l="Correo" v={u.email} />
        <Row l="Teléfono" v={u.phone} />
        <Row l="Edad" v={edad(u.birthDate) != null ? `${edad(u.birthDate)} años` : null} />
        <Row l="Género" v={p.genero} />
        <Row l="Residencia" v={residencia(u)} />
        <Row l="Cómo nos conoció" v={u.howHeard} />
        <Row l="Acepta correos" v={u.marketingOptIn ? 'Sí' : 'No'} />
        {u.role === 'host' ? (
          <>
            <Row l="Alojamientos que maneja" v={p.numAlojamientos} />
            <Row l="Dónde vende hoy" v={(p.plataformas ?? []).join(', ')} />
          </>
        ) : (
          <>
            <Row l="Viaja con" v={(p.viajaCon ?? []).join(', ')} />
            <Row l="Le gusta" v={(p.motivos ?? []).join(', ')} />
          </>
        )}
        <Row l="Registro" v={fmtDate(u.createdAt)} />
        <Row l="Último acceso" v={fmtDate(u.lastLoginAt)} />

        <div className="cr-h" style={{ marginTop: '1rem' }}>ACTIVIDAD</div>
        <Row l="Reservas como viajero" v={`${u.reservas} (${u.reservasPagadas} pagadas · ${money(u.gastoUsd)})`} />
        {u.ultimaReserva && <Row l="Última reserva" v={fmtDate(u.ultimaReserva)} />}
        {(u.role === 'host' || u.posadas.length > 0) && <>
          <Row l="Reservas recibidas" v={`${u.reservasRecibidas} · ${money(u.ventasUsd)}`} />
          {u.posadas.map(ps => <Row key={ps.slug} l={ps.alojamiento === 'casa' ? 'Casa' : 'Posada'} v={<a href={`/posadas/${ps.slug}`} target="_blank" rel="noopener noreferrer" style={{ color: '#C96510' }}>{ps.nombre} · {ps.status}</a>} />)}
        </>}

        <div className="cr-h" style={{ marginTop: '1rem' }}>NOTAS DEL EQUIPO</div>
        <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Llamada, acuerdo, próximo paso…" />
        <button className="cr-btn" style={{ marginTop: '.4rem' }} disabled={busy || !text.trim()} onClick={addNote}>{busy ? 'Guardando…' : 'Guardar nota'}</button>
        {notes === null ? <div className="cr-muted" style={{ marginTop: '.5rem' }}>Cargando…</div> : notes.map(n => (
          <div className="cr-note" key={n.id}><small><span>{n.authorName ?? 'Equipo'} · {new Date(n.createdAt).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}</span><button onClick={() => delNote(n.id)}>Borrar</button></small>{n.body}</div>
        ))}
      </div>
    </div>
  )
}
