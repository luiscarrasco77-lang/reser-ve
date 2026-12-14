'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { channel } from '@/lib/channels'
import Equipo from './Equipo'
import Opiniones from './Opiniones'
import AiReviewPanel, { AiChip } from './AiReviewPanel'
import SolicitudCompleta from './SolicitudCompleta'
import type { AiReview } from '@/lib/db/schema'
import { adminDeleteUser } from '@/lib/admin-delete-client'

// ─── Types ────────────────────────────────────────────────────────────────────
type Stats = { totalUsers: number; totalPosadas: number; totalBookings: number; pendingReview: number; pendingBookings: number; revenue: number; commission?: number; channels?: { source: string; reservas: number; noches: number }[] }
type Posada = { id: number; slug: string; nombre: string; destino: string; tipo: string; precio: number; status: string; hostName: string; hostEmail: string; hostId?: number | null; createdAt: string; reviewNotes: string | null; imgs: string[]; isDemo?: boolean; aiReview?: AiReview | null }
type Booking = { id: number; bookingCode: string; posadaNombre: string; posadaSlug: string; guestName: string; guestEmail: string; checkIn: string; checkOut: string; nights: number; totalPrice: number; status: string; paymentMethod: string | null; createdAt: string }
type User = { id: number; name: string; email: string; role: string; country: string | null; createdAt: string }

// ─── Helpers ─────────────────────────────────────────────────────────────────
const POSADA_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  draft:          { label: 'Borrador',    color: '#5E6A7D', bg: 'rgba(122,134,153,0.1)' },
  pending_review: { label: 'En revisión', color: '#92400e', bg: 'rgba(245,158,11,0.12)' },
  active:         { label: 'Activa',      color: '#047857', bg: 'rgba(16,185,129,0.1)'  },
  suspended:      { label: 'Suspendida',  color: '#b91c1c', bg: 'rgba(239,68,68,0.08)'  },
  rejected:       { label: 'Necesita cambios',   color: '#b91c1c', bg: 'rgba(239,68,68,0.08)'  },
}
const BOOKING_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  pending:   { label: 'Pendiente',  color: '#92400e', bg: 'rgba(245,158,11,0.12)' },
  confirmed: { label: 'Confirmada', color: '#047857', bg: 'rgba(16,185,129,0.1)'  },
  cancelled: { label: 'Cancelada',  color: '#b91c1c', bg: 'rgba(239,68,68,0.08)'  },
  completed: { label: 'Completada', color: '#4338ca', bg: 'rgba(99,102,241,0.1)'  },
}
const ROLES: Record<string, { label: string; color: string }> = {
  traveler: { label: 'Viajero',  color: '#1A2B4C' },
  host:     { label: 'Posadero', color: '#E67E22' },
  admin:    { label: 'Admin',    color: '#dc2626'  },
}
function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })
}
function Badge({ status, map }: { status: string; map: Record<string, { label: string; color: string; bg: string }> }) {
  const s = map[status] ?? { label: status, color: '#5E6A7D', bg: 'rgba(122,134,153,0.1)' }
  return <span style={{ display:'inline-block', padding:'0.2rem 0.6rem', borderRadius:'99px', fontSize:'0.7rem', fontWeight:700, background:s.bg, color:s.color }}>{s.label}</span>
}

type Tab = 'overview' | 'review' | 'posadas' | 'bookings' | 'users' | 'alertas' | 'opiniones' | 'equipo'
type Flag = { id: number; kind: string; severity: string; reason: string; excerpt: string | null; conversationId: number | null; status: string; createdAt: string; userName: string | null; userRole: string | null; posada: { nombre: string; slug: string } | null }
const FLAG_LABEL: Record<string, string> = { fuera_de_plataforma: 'Fuera de la plataforma', precio: 'Precio distinto', conducta: 'Conducta', reporte_precio: 'Reporte de precio' }

export default function AdminDashboard({ adminName, adminEmail }: { adminName: string; adminEmail: string }) {
  const [tab, setTab] = useState<Tab>('overview')
  // Mensajes internos del equipo sin leer (para el globito del menú).
  const [teamUnread, setTeamUnread] = useState(0)
  useEffect(() => { fetch('/api/admin/team').then(r => r.ok ? r.json() : null).then(d => setTeamUnread(d?.unread ?? 0)).catch(() => {}) }, [])
  // ?tab=alertas (enlace del correo de alerta) abre directamente esa pestaña.
  // ?tab=… abre directamente esa sección (lo usan el menú plegable y los enlaces de otras pantallas).
  useEffect(() => {
    const read = () => {
      const t = new URLSearchParams(window.location.search).get('tab') ?? 'overview'
      setTab(['overview', 'review', 'posadas', 'bookings', 'users', 'alertas', 'opiniones', 'equipo'].includes(t) ? t as Tab : 'overview')
    }
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])
  // Teléfono: la pestaña activa siempre a la vista en la fila deslizable.
  useEffect(() => { document.querySelector('.m-tab.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [tab])
  // Cambiar de sección deja una entrada en el historial (como en Airbnb): «atrás» vuelve a la anterior.
  function go(t: Tab) {
    setTab(t); setSearch('')
    const url = t === 'overview' ? '/admin' : `/admin?tab=${t}`
    if (window.location.pathname + window.location.search !== url) window.history.pushState({ tab: t }, '', url)
    window.scrollTo({ top: 0 })
  }
  const [flags, setFlags] = useState<Flag[]>([])
  const [flagFilter, setFlagFilter] = useState<'abierta' | 'todas'>('abierta')
  const loadFlags = useCallback(() => fetch('/api/admin/flags').then(r => r.ok ? r.json() : []).then(setFlags).catch(() => {}), [])
  useEffect(() => { loadFlags() }, [loadFlags])
  async function setFlagStatus(id: number, status: string) {
    await fetch('/api/admin/flags', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) })
    loadFlags()
  }
  const [stats, setStats] = useState<Stats | null>(null)
  const [posadas, setPosadas] = useState<Posada[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(false)

  // Review state
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({})
  const [reviewLoading, setReviewLoading] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<number | null>(null)

  // Filters
  const [posadaFilter, setPosadaFilter] = useState('all')
  const [bookingFilter, setBookingFilter] = useState('all')
  const [userFilter, setUserFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [demo, setDemo] = useState<{ demoActive: number; demoRetired: number; realActive: number } | null>(null)
  const fetchDemo = useCallback(() => fetch('/api/admin/demo').then(r => r.json()).then(setDemo).catch(() => {}), [])
  useEffect(() => { if (tab === 'posadas') fetchDemo() }, [tab, fetchDemo])

  async function demoAction(action: 'hide' | 'show') {
    const msg = action === 'hide'
      ? '¿Retirar TODAS las posadas de demostración? Dejarán de verse en la web (puedes restaurarlas cuando quieras).'
      : '¿Volver a mostrar todas las posadas de demostración retiradas?'
    if (!confirm(msg)) return
    const res = await fetch('/api/admin/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { alert(data.error ?? 'No se pudo completar'); return }
    alert(`Listo: ${data.changed} posada(s) ${action === 'hide' ? 'retiradas' : 'restauradas'}.`)
    fetchDemo(); fetchData('posadas'); fetchStats()
  }

  const fetchStats = useCallback(() =>
    fetch('/api/admin/stats').then(r => r.json()).then(setStats).catch(() => {}), [])

  const fetchData = useCallback((t: Tab) => {
    setLoading(true)
    const endpoints: Record<string, string> = { posadas: '/api/admin/posadas', bookings: '/api/admin/bookings', users: '/api/admin/users', review: '/api/admin/posadas' }
    const ep = endpoints[t]
    if (!ep) { setLoading(false); return }
    fetch(ep).then(r => r.json()).then(data => {
      if (t === 'posadas' || t === 'review') setPosadas(data)
      if (t === 'bookings') setBookings(data)
      if (t === 'users') setUsers(data)
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  useEffect(() => { fetchStats() }, [fetchStats])
  useEffect(() => { fetchData(tab) }, [tab, fetchData])

  async function reviewPosada(id: number, action: 'approve' | 'reject') {
    const notes = reviewNotes[id] ?? ''
    if (action === 'reject' && !notes.trim()) { alert('Escribe qué cambios necesita la posada.'); return }
    if (!confirm(action === 'approve' ? '¿Aprobar y publicar esta posada? El posadero recibirá un correo.' : '¿Pedir cambios antes de publicar? El posadero recibirá tus notas por correo y en Mensajes.')) return
    setReviewLoading(id)
    const res = await fetch(`/api/admin/posadas/${id}/review`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, notes }),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) { alert(out.error ?? 'No se pudo actualizar'); setReviewLoading(null); return }
    if (action === 'reject') alert(out.emailed
      ? '✓ Listo. Le pedimos al posadero los cambios por correo y por Mensajes.'
      : out.messaged ? '⚠ Cambios pedidos. El correo no se pudo enviar, pero el posadero tiene la nota en su bandeja de Mensajes.' : '⚠ Cambios pedidos, pero no se pudo avisar al posadero. Escríbele desde su perfil.')
    setPosadas(prev => prev.map(p => p.id === id ? { ...p, status: action === 'approve' ? 'active' : 'rejected' } : p))
    setExpanded(null)
    fetchStats()
    setReviewLoading(null)
  }

  async function suspendPosada(id: number, suspend: boolean) {
    if (!confirm(suspend ? '¿Suspender esta posada? Dejará de verse en el buscador.' : '¿Volver a publicar esta posada? El posadero recibirá un correo.')) return
    const res = await fetch(`/api/admin/posadas/${id}/review`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: suspend ? 'suspend' : 'approve', notes: suspend ? 'Suspendida por el administrador.' : '' }),
    })
    if (!res.ok) { alert((await res.json().catch(() => ({}))).error ?? 'No se pudo actualizar'); return }
    setPosadas(prev => prev.map(p => p.id === id ? { ...p, status: suspend ? 'suspended' : 'active' } : p))
  }

  async function changeRole(id: number, role: string) {
    if (!confirm(`¿Cambiar el rol de este usuario a "${role}"?`)) return
    const res = await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    })
    if (!res.ok) { alert((await res.json().catch(() => ({}))).error ?? 'No se pudo cambiar el rol'); return }
    setUsers(prev => prev.map(u => u.id === id ? { ...u, role } : u))
  }

  const pending = posadas.filter(p => p.status === 'pending_review')
  const others = posadas.filter(p => !p.isDemo && ['active', 'suspended', 'rejected'].includes(p.status) && p.reviewNotes !== 'Pausada por el posadero.')
  const [scanAll, setScanAll] = useState(false)
  async function analyzeAll() {
    if (!confirm('¿Analizar con la IA todas las posadas reales? Tarda unos minutos y no avisa a nadie.')) return
    setScanAll(true)
    const res = await fetch('/api/admin/posadas/ia', { method: 'POST' })
    const out = await res.json().catch(() => ({}))
    setScanAll(false)
    if (!res.ok) { alert(out.error ?? 'No se pudo completar'); return }
    alert(`Listo: ${out.ok} de ${out.total} analizadas${out.fail ? ` (${out.fail} fallaron, vuelve a intentarlo)` : ''}.`)
    fetchData('review')
  }
  const filteredPosadas = posadas.filter(p => (posadaFilter === 'all' || p.status === posadaFilter) && (!search || p.nombre.toLowerCase().includes(search.toLowerCase()) || p.destino.toLowerCase().includes(search.toLowerCase())))
  const filteredBookings = bookings.filter(b => (bookingFilter === 'all' || b.status === bookingFilter) && (!search || b.bookingCode.includes(search.toUpperCase()) || b.guestName.toLowerCase().includes(search.toLowerCase()) || b.posadaNombre.toLowerCase().includes(search.toLowerCase())))
  const filteredUsers = users.filter(u => (userFilter === 'all' || u.role === userFilter) && (!search || u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase())))

  const NAV: { id: Tab; label: string; badge?: number }[] = [
    { id: 'overview',  label: 'Resumen' },
    { id: 'review',    label: 'Revisión', badge: stats?.pendingReview || undefined },
    { id: 'posadas',   label: 'Posadas' },
    { id: 'bookings',  label: 'Reservas', badge: stats?.pendingBookings || undefined },
    { id: 'users',     label: 'Usuarios' },
    { id: 'alertas',   label: 'Alertas', badge: flags.filter(f => f.status === 'abierta').length || undefined },
    { id: 'opiniones', label: 'Opiniones (beta)' },
    { id: 'equipo',    label: 'Equipo · mensajes y tareas', badge: teamUnread || undefined },
  ]

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.09);--green:#10b981;--red:#ef4444;}
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:#F4F6F9;color:var(--indigo);}
        a{color:inherit;text-decoration:none;}

        /* Sidebar */
        .layout{display:grid;grid-template-columns:220px 1fr;min-height:100vh;}
        .sidebar{background:var(--indigo);color:white;display:flex;flex-direction:column;position:sticky;top:var(--pp-h,0px);height:calc(100vh - var(--pp-h,0px));}
        .sb-logo{padding:1.5rem 1.4rem 1rem;font-size:1.3rem;font-weight:800;letter-spacing:-0.04em;border-bottom:1px solid rgba(255,255,255,0.08);flex-shrink:0;}
        .sb-logo span{color:var(--cacao);}
        .sb-badge{display:inline-block;background:rgba(239,68,68,0.9);color:white;font-size:0.65rem;font-weight:700;padding:0.15rem 0.45rem;border-radius:99px;margin-left:0.4rem;vertical-align:middle;}
        .sb-admin{padding:0.85rem 1.4rem;font-size:0.78rem;color:rgba(255,255,255,0.45);border-bottom:1px solid rgba(255,255,255,0.08);flex-shrink:0;}
        .sb-admin strong{display:block;color:rgba(255,255,255,0.75);font-size:0.82rem;margin-bottom:0.1rem;}
        .sb-nav{flex:1;padding:0.75rem 0;overflow-y:auto;}
        .sb-item{display:flex;align-items:center;gap:0.6rem;padding:0.7rem 1.4rem;font-size:0.88rem;font-weight:500;color:rgba(255,255,255,0.6);cursor:pointer;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;border-left:3px solid transparent;}
        .sb-item:hover{background:rgba(255,255,255,0.07);color:white;}
        .sb-item.active{background:rgba(230,126,34,0.15);color:white;border-left-color:var(--cacao);}
        .sb-badge-count{margin-left:auto;background:var(--cacao);color:white;font-size:0.65rem;font-weight:700;padding:0.15rem 0.45rem;border-radius:99px;}
        .sb-footer{padding:1rem 1.4rem;border-top:1px solid rgba(255,255,255,0.08);flex-shrink:0;}
        .sb-footer a{font-size:0.8rem;color:rgba(255,255,255,0.45);display:block;margin-bottom:0.4rem;transition:color 0.18s;}
        .sb-footer a:hover{color:rgba(255,255,255,0.75);}

        /* Main */
        .main{padding:2rem 2.5rem;overflow-x:hidden;}
        .page-title{font-size:1.5rem;font-weight:800;letter-spacing:-0.03em;margin-bottom:0.25rem;}
        .page-sub{font-size:0.85rem;color:var(--muted);margin-bottom:1.75rem;}

        /* Stats grid */
        .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem;margin-bottom:2rem;}
        .stat{background:white;border-radius:10px;padding:1.2rem 1.4rem;box-shadow:0 2px 8px rgba(26,43,76,0.06);}
        .stat-label{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.4rem;}
        .stat-val{font-size:2rem;font-weight:800;letter-spacing:-0.03em;color:var(--indigo);}
        .stat-val.cacao{color:var(--cacao);}
        .stat-val.green{color:var(--green);}
        .stat-val.red{color:var(--red);}

        /* Table */
        .table-wrap{background:white;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(26,43,76,0.06);}
        .table-toolbar{padding:1rem 1.25rem;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;}
        .table-title{font-size:0.88rem;font-weight:700;color:var(--indigo);flex:1;}
        .search-input{padding:0.45rem 0.85rem;border:1.5px solid var(--line);border-radius:8px;font-size:0.82rem;font-family:inherit;color:var(--indigo);outline:none;width:200px;transition:border-color 0.18s;}
        .search-input:focus{border-color:var(--cacao);}
        .filter-select{padding:0.42rem 0.75rem;border:1.5px solid var(--line);border-radius:8px;font-size:0.8rem;font-family:inherit;color:var(--indigo);outline:none;background:white;cursor:pointer;}
        .tbl{width:100%;border-collapse:collapse;}
        .tbl th{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);padding:0.7rem 1rem;text-align:left;background:rgba(26,43,76,0.02);border-bottom:1.5px solid var(--line);}
        .tbl td{padding:0.8rem 1rem;font-size:0.84rem;border-bottom:1px solid var(--line);vertical-align:middle;}
        .tbl tr:last-child td{border-bottom:none;}
        .tbl tr:hover td{background:rgba(26,43,76,0.015);}
        .tbl-name{font-weight:600;}
        .tbl-sub{font-size:0.75rem;color:var(--muted);margin-top:0.1rem;}
        .tbl-link{color:var(--cacao);font-size:0.78rem;font-weight:600;}
        .tbl-link:hover{text-decoration:underline;}
        .action-btn{padding:0.28rem 0.7rem;border-radius:6px;font-size:0.75rem;font-weight:600;cursor:pointer;font-family:inherit;border:1.5px solid;transition:transform 0.15s var(--ease-out),background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease,box-shadow 0.15s ease,opacity 0.15s ease;}
        .btn-sus{color:var(--red);border-color:rgba(239,68,68,0.3);background:rgba(239,68,68,0.04);}
        .btn-sus:hover{background:rgba(239,68,68,0.1);}
        .btn-act{color:var(--green);border-color:rgba(16,185,129,0.3);background:rgba(16,185,129,0.04);}
        .btn-act:hover{background:rgba(16,185,129,0.1);}
        .role-select{padding:0.25rem 0.5rem;border:1.5px solid var(--line);border-radius:6px;font-size:0.78rem;font-family:inherit;color:var(--indigo);outline:none;background:white;cursor:pointer;}
        .empty-row td{text-align:center;padding:2.5rem;color:var(--muted);font-size:0.88rem;}
        .loading-row td{text-align:center;padding:2rem;color:var(--muted);font-size:0.85rem;}

        /* Review cards */
        .review-card{background:white;border-radius:10px;margin-bottom:0.85rem;overflow:hidden;box-shadow:0 2px 8px rgba(26,43,76,0.06);}
        .rc-header{display:flex;align-items:center;gap:1rem;padding:1.1rem 1.25rem;cursor:pointer;transition:background 0.15s;}
        .rc-header:hover{background:rgba(26,43,76,0.02);}
        .rc-img{width:72px;height:54px;border-radius:8px;object-fit:cover;background:rgba(26,43,76,0.06);flex-shrink:0;}
        .rc-info{flex:1;min-width:0;}
        .rc-name{font-weight:700;font-size:0.95rem;margin-bottom:0.2rem;}
        .rc-meta{font-size:0.78rem;color:var(--muted);display:flex;flex-wrap:wrap;gap:0.5rem;}
        .rc-tag{background:rgba(26,43,76,0.06);padding:0.15rem 0.5rem;border-radius:99px;font-size:0.7rem;font-weight:600;}
        .rc-chevron{color:var(--muted);transition:transform 0.2s;flex-shrink:0;}
        .rc-body{border-top:1.5px solid var(--line);padding:1.25rem;}
        .rc-imgs{display:flex;gap:0.5rem;overflow-x:auto;margin-bottom:1rem;}
        .rc-img-thumb{width:100px;height:75px;object-fit:cover;border-radius:8px;flex-shrink:0;}
        .rc-desc{font-size:0.86rem;color:var(--muted);line-height:1.65;margin-bottom:1.25rem;}
        .rc-actions{background:rgba(26,43,76,0.03);border-radius:10px;padding:1rem;}
        .rc-notes-label{font-size:0.72rem;font-weight:600;color:var(--indigo);display:block;margin-bottom:0.4rem;}
        .rc-notes{width:100%;padding:0.65rem 0.85rem;border:1.5px solid var(--line);border-radius:8px;font-family:inherit;font-size:0.84rem;outline:none;resize:vertical;transition:border-color 0.18s;margin-bottom:0.85rem;}
        .rc-notes:focus{border-color:var(--cacao);}
        .rc-btns{display:flex;align-items:center;gap:0.6rem;}
        .btn-approve{padding:0.55rem 1.25rem;border-radius:8px;font-size:0.84rem;font-weight:700;border:none;color:white;background:linear-gradient(135deg,var(--green),#059669);cursor:pointer;font-family:inherit;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;}
        @media(hover:hover) and (pointer:fine){ .btn-approve:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 6px 16px rgba(16,185,129,0.3);} }
        .btn-reject{padding:0.55rem 1.1rem;border-radius:8px;font-size:0.84rem;font-weight:700;cursor:pointer;font-family:inherit;color:var(--red);background:rgba(239,68,68,0.07);border:1.5px solid rgba(239,68,68,0.25);transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;}
        .btn-reject:hover:not(:disabled){background:rgba(239,68,68,0.14);}
        .btn-preview{display:inline-flex;align-items:center;gap:0.35rem;font-size:0.8rem;font-weight:600;color:var(--muted);padding:0.4rem 0.75rem;border:1.5px solid var(--line);border-radius:8px;background:white;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;margin-left:auto;}
        .btn-preview:hover{color:var(--indigo);border-color:rgba(26,43,76,0.25);}
        :disabled{opacity:0.5;cursor:not-allowed!important;transform:none!important;}
        .alert-banner{background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:0.85rem 1.1rem;font-size:0.84rem;color:#92400e;margin-bottom:1.5rem;display:flex;align-items:center;gap:0.6rem;}

        .m-nav{display:none}
        @media(max-width:768px){
          .m-nav{display:block;position:fixed;top:var(--pp-h,0px);left:0;right:0;z-index:60;background:#1A2B4C;padding:.55rem 0 .6rem;box-shadow:0 6px 18px rgba(15,27,48,.18)}
          .main{padding-top:calc(1.25rem + 104px)!important}
          .m-top{display:flex;align-items:center;gap:.7rem;padding:0 1rem .45rem;min-height:36px}
          .m-logo{color:#fff;font-weight:800;font-size:1rem;letter-spacing:-.03em}.m-logo>span:first-child{color:#E67E22}
          .m-nav .m-back{background:rgba(255,255,255,.12);color:#fff;border:none;font:inherit;font-weight:700;font-size:.88rem;padding:.45rem .8rem;border-radius:99px !important;cursor:pointer;min-height:36px}
          .m-title{color:rgba(255,255,255,.75);font-size:.85rem;font-weight:600;margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
          .m-tabs{display:flex;gap:.4rem;overflow-x:auto;padding:0 1rem;scrollbar-width:none;-webkit-overflow-scrolling:touch;scroll-snap-type:x proximity}
          .m-tabs::-webkit-scrollbar{display:none}
          .m-nav .m-tab{flex:none;display:inline-flex;align-items:center;gap:.35rem;background:rgba(255,255,255,.08);color:rgba(255,255,255,.85);border:none;font:inherit;font-size:.84rem;font-weight:600;padding:.5rem .85rem;border-radius:99px !important;cursor:pointer;text-decoration:none;white-space:nowrap;scroll-snap-align:start;min-height:36px}
          .m-nav .m-tab.on{background:#E67E22;color:#fff}
          .m-badge{background:#E67E22;color:#fff;border-radius:99px;font-size:.68rem;font-weight:800;padding:0 .4rem;min-width:18px;text-align:center}
          .m-tab.on .m-badge{background:#fff;color:#C96510}
          .layout{grid-template-columns:1fr;}
          .sidebar{display:none;}
          .main{padding:1.25rem;}
        }
      `}</style>

      <div className="layout">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sb-logo">RESER<span>-VE</span> <span className="sb-badge">ADMIN</span></div>
          <div className="sb-admin"><strong>{adminName}</strong>{adminEmail}</div>
          <nav className="sb-nav">
            {NAV.map(n => (
              <div key={n.id} className={`sb-item${tab === n.id ? ' active' : ''}`} onClick={() => go(n.id)}>
                {n.label}
                {n.badge ? <span className="sb-badge-count">{n.badge}</span> : null}
              </div>
            ))}
            <Link href="/mensajes" className="sb-item" style={{display:'block',marginTop:'0.25rem'}}>
              Mensajes (todos)
            </Link>
            <Link href="/dashboard/calendario" className="sb-item" style={{display:'block'}}>
              Calendarios
            </Link>
            <Link href="/admin/crm" className="sb-item" style={{display:'block',fontWeight:700,color:'#E67E22'}}>
              CRM · usuarios
            </Link>
            <Link href="/admin/pagos" className="sb-item" style={{display:'block',fontWeight:700,color:'#E67E22'}}>
              Cobros y pagos
            </Link>
            <Link href="/admin/correo" className="sb-item" style={{display:'block'}}>
              Correo hola@
            </Link>
          </nav>
          <div className="sb-footer">
            <a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener noreferrer">Guía de posaderos (PDF)</a>
            <Link href="/">← Volver al sitio</Link>
            <Link href="/api/auth/signout">Cerrar sesión</Link>
          </div>
        </aside>

        {/* Main */}
        <main className="main">
          {/* Teléfono: la barra lateral no cabe; arriba quedan siempre todas las secciones y un «atrás» claro. */}
          <div className="m-nav">
            <div className="m-top">
              {tab !== 'overview'
                ? <button className="m-back" onClick={() => go('overview')} aria-label="Volver al resumen">‹ Resumen</button>
                : <span className="m-logo">RESER<span>-VE</span> <span className="sb-badge">ADMIN</span></span>}
              <span className="m-title">{NAV.find(n => n.id === tab)?.label}</span>
            </div>
            <div className="m-tabs" role="tablist">
              {NAV.map(n => (
                <button key={n.id} role="tab" aria-selected={tab === n.id} className={`m-tab${tab === n.id ? ' on' : ''}`} onClick={() => go(n.id)}>
                  {n.label.replace(' · mensajes y tareas', '')}{n.badge ? <span className="m-badge">{n.badge}</span> : null}
                </button>
              ))}
              <a className="m-tab" href="/admin/crm">CRM</a>
              <a className="m-tab" href="/admin/pagos">Cobros</a>
              <a className="m-tab" href="/mensajes">Mensajes</a>
              <a className="m-tab" href="/dashboard/calendario">Calendarios</a>
              <a className="m-tab" href="/admin/correo">Correo</a>
            </div>
          </div>

          {/* ── OVERVIEW ── */}
          {tab === 'opiniones' && (
            <>
              <div className="page-title">Opiniones de los posaderos</div>
              <div className="page-sub">Lo que nos cuentan al terminar de registrar su posada. Estamos en beta: aquí está lo que más hay que mejorar.</div>
              <Opiniones />
            </>
          )}
          {tab === 'equipo' && (
            <div>
              <h1 style={{ fontFamily: "'Playfair Display',Georgia,serif", fontSize: '1.7rem', margin: '0 0 .3rem' }}>Equipo</h1>
              <p style={{ color: 'var(--muted)', fontSize: '.88rem', margin: '0 0 1.2rem' }}>Mensajes entre admins (a todos o a uno en concreto) y la lista de tareas del equipo.</p>
              <Equipo onUnread={setTeamUnread} />
            </div>
          )}

          {tab === 'overview' && (
            <>
              <div className="page-title">Panel de administración</div>
              <div className="page-sub">Bienvenido, {adminName}. Aquí tienes el estado general de la plataforma.</div>

              {stats ? (
                <div className="stats">
                  <div className="stat"><div className="stat-label">Usuarios</div><div className="stat-val">{stats.totalUsers}</div></div>
                  <div className="stat"><div className="stat-label">Posadas</div><div className="stat-val">{stats.totalPosadas}</div></div>
                  <div className="stat"><div className="stat-label">Reservas</div><div className="stat-val">{stats.totalBookings}</div></div>
                  <div className="stat"><div className="stat-label">En revisión</div><div className={`stat-val ${stats.pendingReview > 0 ? 'red' : 'green'}`}>{stats.pendingReview}</div></div>
                  <div className="stat"><div className="stat-label">Reservas pendientes</div><div className="stat-val cacao">{stats.pendingBookings}</div></div>
                  <div className="stat"><div className="stat-label">Comisión RESER-VE (12%)</div><div className="stat-val green">${Number(stats.commission ?? 0).toLocaleString()}</div><div style={{fontSize:'0.72rem',color:'var(--muted)'}}>sobre ${Number(stats.revenue).toLocaleString()} en reservas confirmadas</div></div>
                </div>
              ) : (
                <div style={{color:'var(--muted)',fontSize:'0.9rem'}}>Cargando estadísticas…</div>
              )}

              {stats?.channels && stats.channels.length > 0 && (() => {
                const max = stats.channels![0].noches || 1
                return (
                  <div style={{ background: 'white', border: '1.5px solid var(--line)', borderRadius: 12, padding: '1rem 1.2rem', margin: '0 0 1rem' }}>
                    <div style={{ fontWeight: 700, marginBottom: '.2rem' }}>Canales de reserva de los posaderos</div>
                    <div style={{ fontSize: '.78rem', color: 'var(--muted)', marginBottom: '.7rem' }}>Noches-habitación por canal, según lo que los posaderos anotan o sincronizan en su calendario (solo posadas reales).</div>
                    {stats.channels!.map(c => (
                      <div key={c.source} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 140px', gap: '.6rem', alignItems: 'center', fontSize: '.82rem', margin: '.3rem 0' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}><i style={{ width: 8, height: 8, borderRadius: '50%', background: channel(c.source).color, display: 'inline-block' }} />{channel(c.source).label}</span>
                        <span style={{ height: 8, background: 'rgba(26,43,76,.07)', borderRadius: 6, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${(c.noches / max) * 100}%`, background: channel(c.source).color }} /></span>
                        <span style={{ color: 'var(--muted)', textAlign: 'right' }}>{c.noches} noches · {c.reservas} reservas</span>
                      </div>
                    ))}
                  </div>
                )
              })()}

              {stats && stats.pendingReview > 0 && (
                <div className="alert-banner">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{flexShrink:0}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  <span>Tienes <strong>{stats.pendingReview} posada{stats.pendingReview > 1 ? 's' : ''}</strong> esperando revisión. <button onClick={() => go('review')} style={{background:'none',border:'none',color:'#92400e',fontWeight:700,cursor:'pointer',textDecoration:'underline',fontFamily:'inherit',fontSize:'inherit'}}>Revisar ahora →</button></span>
                </div>
              )}

              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'1rem',marginTop:'0.5rem'}}>
                {NAV.filter(n => n.id !== 'overview').map(n => (
                  <div key={n.id} onClick={() => go(n.id)} style={{background:'white',border:'1.5px solid var(--line)',borderRadius:'12px',padding:'1.1rem 1.3rem',cursor:'pointer',transition:'box-shadow 0.18s',boxShadow:'0 2px 8px rgba(26,43,76,0.05)'}} onMouseEnter={e=>(e.currentTarget.style.boxShadow='0 6px 20px rgba(26,43,76,0.10)')} onMouseLeave={e=>(e.currentTarget.style.boxShadow='0 2px 8px rgba(26,43,76,0.05)')}>
                    <div style={{fontWeight:700,fontSize:'0.9rem',marginBottom:'0.2rem'}}>{n.label}</div>
                    <div style={{fontSize:'0.78rem',color:'var(--muted)'}}>Gestionar →</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── REVIEW QUEUE ── */}
          {tab === 'review' && (
            <>
              <div className="page-title">Cola de revisión</div>
              <div className="page-sub">Aprueba las posadas o pide cambios antes de publicarlas. El posadero recibe tu nota con lo que debe cambiar. La IA analiza cada posada al enviarse y te da su recomendación.</div>
              <div style={{ margin: '-.4rem 0 1.2rem' }}>
                <button className="action-btn btn-act" disabled={scanAll} onClick={analyzeAll}>{scanAll ? 'Analizando todas… (puede tardar unos minutos)' : '✨ Analizar todas las posadas con IA'}</button>
              </div>

              {loading && <div style={{color:'var(--muted)',fontSize:'0.88rem'}}>Cargando…</div>}

              {!loading && pending.length === 0 && (
                <div style={{background:'white',borderRadius:'14px',padding:'3rem',textAlign:'center',color:'var(--muted)',fontSize:'0.9rem',boxShadow:'0 2px 8px rgba(26,43,76,0.06)'}}>
                  No hay posadas pendientes de revisión.
                </div>
              )}

              {pending.map(p => {
                const imgs = Array.isArray(p.imgs) ? p.imgs : []
                const isOpen = expanded === p.id
                return (
                  <div key={p.id} className="review-card">
                    <div className="rc-header" onClick={() => setExpanded(isOpen ? null : p.id)}>
                      {imgs[0] ? <img src={imgs[0]} alt={p.nombre} className="rc-img" /> : <div className="rc-img" style={{display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.4rem'}}>🏡</div>}
                      <div className="rc-info">
                        <div className="rc-name">{p.nombre}</div>
                        <div className="rc-meta">
                          <span className="rc-tag">{p.destino}</span>
                          <span className="rc-tag">{p.tipo}</span>
                          <span className="rc-tag">${p.precio}/noche</span>
                          {p.hostName && <span style={{color:'var(--muted)'}}>Posadero: {p.hostId ? <Link href={`/admin/usuarios/${p.hostId}`} style={{color:'var(--indigo)',fontWeight:700}}>{p.hostName}</Link> : <strong style={{color:'var(--indigo)'}}>{p.hostName}</strong>}</span>}
                          <span style={{color:'var(--muted)'}}>Enviada: {fmtDate(p.createdAt)}</span>
                          <AiChip review={p.aiReview} />
                        </div>
                      </div>
                      <svg className="rc-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{transform:isOpen?'rotate(180deg)':undefined}}><polyline points="6 9 12 15 18 9"/></svg>
                    </div>

                    {isOpen && (
                      <div className="rc-body">
                        {imgs.length > 0 && (
                          <div className="rc-imgs">{imgs.map((img, i) => <img key={i} src={img} alt="" className="rc-img-thumb" />)}</div>
                        )}
                        <p className="rc-desc">{(p as any).descripcion ?? 'Sin descripción.'}</p>
                        <p className="rc-desc" style={{ whiteSpace: 'pre-wrap' }}><strong>📍 Dirección:</strong> {(p as any).direccion || 'Sin dirección (posada anterior a este campo).'}</p>
                        <SolicitudCompleta posadaId={p.id} />
                        <AiReviewPanel posadaId={p.id} review={p.aiReview} onChange={r => setPosadas(prev => prev.map(x => x.id === p.id ? { ...x, aiReview: r } : x))} onUseNote={n => setReviewNotes(prev => ({ ...prev, [p.id]: n }))} />
                        <div className="rc-actions">
                          <label className="rc-notes-label">Notas para el posadero (obligatorio para pedir cambios, opcional para aprobar)</label>
                          <textarea className="rc-notes" rows={3} value={reviewNotes[p.id] ?? ''} onChange={e => setReviewNotes(prev => ({ ...prev, [p.id]: e.target.value }))} placeholder="Ej: Faltan fotos del baño, mejora la descripción…" />
                          <div className="rc-btns">
                            <button className="btn-approve" disabled={reviewLoading === p.id} onClick={() => reviewPosada(p.id, 'approve')}>
                              {reviewLoading === p.id ? '…' : '✓ Aprobar y publicar'}
                            </button>
                            <button className="btn-reject" disabled={reviewLoading === p.id} onClick={() => reviewPosada(p.id, 'reject')}>
                              {reviewLoading === p.id ? '…' : 'Solicitar cambios antes de publicar'}
                            </button>
                            <Link href={`/posadas/${p.slug}`} target="_blank" className="btn-preview">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                              Ver página
                            </Link>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}

              {!loading && others.length > 0 && (
                <>
                  <div className="page-title" style={{ fontSize: '1.05rem', marginTop: '2rem' }}>Otras posadas</div>
                  <div className="page-sub">Publicadas, pausadas o con cambios pedidos. El análisis de la IA te dice si conviene pedirles mejoras.</div>
                  {others.map(p => {
                    const isOpen = expanded === p.id
                    return (
                      <div key={p.id} className="review-card">
                        <div className="rc-header" onClick={() => setExpanded(isOpen ? null : p.id)}>
                          {p.imgs?.[0] ? <img src={p.imgs[0]} alt={p.nombre} className="rc-img" /> : <div className="rc-img" style={{display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.4rem'}}>🏡</div>}
                          <div className="rc-info">
                            <div className="rc-name">{p.nombre}</div>
                            <div className="rc-meta">
                              <Badge status={p.status} map={POSADA_STATUS} />
                              <span className="rc-tag">{p.destino}</span>
                              {p.hostName && <span style={{color:'var(--muted)'}}>Posadero: {p.hostName}</span>}
                              <AiChip review={p.aiReview} />
                            </div>
                          </div>
                          <svg className="rc-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{transform:isOpen?'rotate(180deg)':undefined}}><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                        {isOpen && (
                          <div className="rc-body">
                            <SolicitudCompleta posadaId={p.id} />
                            <AiReviewPanel posadaId={p.id} review={p.aiReview} onChange={r => setPosadas(prev => prev.map(x => x.id === p.id ? { ...x, aiReview: r } : x))} />
                            <Link href={`/posadas/${p.slug}`} target="_blank" className="btn-preview" style={{ marginLeft: 0 }}>Ver página</Link>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </>
              )}
            </>
          )}

          {/* ── POSADAS ── */}
          {tab === 'posadas' && (
            <>
              <div className="page-title">Todas las posadas</div>
              <div className="page-sub">Gestiona el estado de cada posada. Puedes suspender o reactivar cualquiera.</div>
              {demo && (
                <div style={{background:'#FFF8EE',border:'1.5px solid rgba(230,126,34,0.25)',borderRadius:12,padding:'0.9rem 1.1rem',margin:'0 0 1rem',fontSize:'0.86rem',lineHeight:1.55,display:'flex',gap:'1rem',alignItems:'center',flexWrap:'wrap'}}>
                  <div style={{flex:1,minWidth:260}}>
                    <strong>Posadas de demostración:</strong> {demo.demoActive} visibles · {demo.demoRetired} retiradas · <strong>{demo.realActive} reales publicadas</strong>.<br/>
                    <span style={{color:'var(--muted)'}}>Cada vez que apruebas una posada real se retira automáticamente una demo del mismo destino. Antes de abrir al público, retira las que queden.</span>
                  </div>
                  {demo.demoActive > 0 && <button className="action-btn btn-sus" onClick={() => demoAction('hide')}>Retirar todas las demo</button>}
                  {demo.demoRetired > 0 && <button className="action-btn btn-act" onClick={() => demoAction('show')}>Restaurar demos</button>}
                </div>
              )}
              <div className="table-wrap">
                <div className="table-toolbar">
                  <span className="table-title">Posadas ({filteredPosadas.length})</span>
                  <input className="search-input" placeholder="Buscar…" value={search} onChange={e => setSearch(e.target.value)} />
                  <select className="filter-select" value={posadaFilter} onChange={e => setPosadaFilter(e.target.value)}>
                    <option value="all">Todos los estados</option>
                    {Object.entries(POSADA_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <table className="tbl">
                  <thead><tr><th>Posada</th><th>Destino</th><th>Precio</th><th>Posadero</th><th>Estado</th><th>Fecha</th><th>Acción</th></tr></thead>
                  <tbody>
                    {loading ? <tr><td colSpan={7} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Cargando…</td></tr>
                    : filteredPosadas.length === 0 ? <tr><td colSpan={7} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Sin resultados</td></tr>
                    : filteredPosadas.map(p => (
                      <tr key={p.id}>
                        <td>
                          <div className="tbl-name">{p.nombre}{p.isDemo && <span style={{marginLeft:6,fontSize:'0.65rem',fontWeight:800,background:'rgba(26,43,76,0.08)',color:'var(--muted)',padding:'2px 6px',borderRadius:6}}>DEMO</span>}</div>
                          <Link href={`/posadas/${p.slug}`} target="_blank" className="tbl-link">Ver →</Link>
                          <Link href={`/dashboard/calendario?posada=${p.slug}`} className="tbl-link" style={{ marginLeft: 10 }}>Calendario →</Link>
                        </td>
                        <td>{p.destino}</td>
                        <td>${p.precio}</td>
                        <td>
                          <div className="tbl-name" style={{fontWeight:500}}>{p.hostId ? <Link href={`/admin/usuarios/${p.hostId}`} style={{color:'var(--indigo)'}}>{p.hostName || '—'}</Link> : (p.hostName || '—')}</div>
                          <div className="tbl-sub">{p.hostEmail}</div>
                        </td>
                        <td><Badge status={p.status} map={POSADA_STATUS} /></td>
                        <td style={{color:'var(--muted)',fontSize:'0.78rem'}}>{fmtDate(p.createdAt)}</td>
                        <td>
                          {p.status === 'active' && <button className="action-btn btn-sus" onClick={() => suspendPosada(p.id, true)}>Suspender</button>}
                          {p.status === 'suspended' && p.reviewNotes !== 'Pausada por el posadero.' && <button className="action-btn btn-act" onClick={() => suspendPosada(p.id, false)}>Reactivar</button>}
                          {p.status === 'suspended' && p.reviewNotes === 'Pausada por el posadero.' && <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Pausada por el posadero</span>}
                          {p.status === 'pending_review' && <button className="action-btn btn-act" onClick={() => { go('review'); setExpanded(p.id) }}>Revisar</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ── BOOKINGS ── */}
          {tab === 'bookings' && (
            <>
              <div className="page-title">Todas las reservas</div>
              <div className="page-sub">Historial completo de reservas en la plataforma.</div>
              <div className="table-wrap">
                <div className="table-toolbar">
                  <span className="table-title">Reservas ({filteredBookings.length})</span>
                  <input className="search-input" placeholder="Buscar código, viajero…" value={search} onChange={e => setSearch(e.target.value)} />
                  <select className="filter-select" value={bookingFilter} onChange={e => setBookingFilter(e.target.value)}>
                    <option value="all">Todos los estados</option>
                    {Object.entries(BOOKING_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <table className="tbl">
                  <thead><tr><th>Código</th><th>Posada</th><th>Viajero</th><th>Fechas</th><th>Total</th><th>Pago</th><th>Estado</th></tr></thead>
                  <tbody>
                    {loading ? <tr><td colSpan={7} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Cargando…</td></tr>
                    : filteredBookings.length === 0 ? <tr><td colSpan={7} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Sin resultados</td></tr>
                    : filteredBookings.map(b => (
                      <tr key={b.id}>
                        <td><span style={{fontFamily:'monospace',fontWeight:700,fontSize:'0.82rem'}}>{b.bookingCode}</span></td>
                        <td>
                          <div className="tbl-name">{b.posadaNombre}</div>
                          {b.posadaSlug && <Link href={`/posadas/${b.posadaSlug}`} target="_blank" className="tbl-link">Ver →</Link>}
                        </td>
                        <td>
                          <div className="tbl-name" style={{fontWeight:500}}>{b.guestName}</div>
                          <div className="tbl-sub">{b.guestEmail}</div>
                        </td>
                        <td style={{fontSize:'0.8rem',color:'var(--muted)'}}>{b.checkIn} → {b.checkOut}<br/><span style={{color:'var(--indigo)',fontWeight:600}}>{b.nights}n</span></td>
                        <td style={{fontWeight:700}}>${b.totalPrice}</td>
                        <td style={{fontSize:'0.78rem',color:'var(--muted)'}}>{b.paymentMethod ?? '—'}</td>
                        <td><Badge status={b.status} map={BOOKING_STATUS} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ── USERS ── */}
          {tab === 'alertas' && (
            <>
              <div className="page-title">Alertas de moderación</div>
              <div className="page-sub">El agente de IA revisa los chats entre viajeros y posaderos y avisa si alguien intenta reservar o pagar por fuera, ofrece otro precio o se comporta mal.</div>
              <div style={{ display: 'flex', gap: '.5rem', margin: '0 0 1rem' }}>
                {(['abierta', 'todas'] as const).map(f => (
                  <button key={f} className="filter-select" style={{ fontWeight: flagFilter === f ? 800 : 500 }} onClick={() => setFlagFilter(f)}>{f === 'abierta' ? 'Pendientes' : 'Todas'}</button>
                ))}
              </div>
              {flags.filter(f => flagFilter === 'todas' || f.status === 'abierta').length === 0 ? (
                <div style={{ color: 'var(--muted)', fontSize: '.9rem' }}>No hay alertas pendientes.</div>
              ) : flags.filter(f => flagFilter === 'todas' || f.status === 'abierta').map(f => (
                <div key={f.id} style={{ background: 'white', border: `1.5px solid ${f.severity === 'alta' ? 'rgba(220,38,38,.35)' : 'var(--line)'}`, borderRadius: 12, padding: '1rem 1.1rem', marginBottom: '.7rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 800 }}>{FLAG_LABEL[f.kind] ?? f.kind} <span style={{ fontSize: '.72rem', fontWeight: 700, color: f.severity === 'alta' ? '#B42318' : '#B54708', marginLeft: 6 }}>{f.severity === 'alta' ? 'ALTA' : 'MEDIA'}</span></div>
                    <div style={{ fontSize: '.78rem', color: 'var(--muted)' }}>{new Date(f.createdAt).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })} · {f.status}</div>
                  </div>
                  <div style={{ fontSize: '.86rem', margin: '.4rem 0' }}>{f.reason}</div>
                  {f.excerpt && <div style={{ fontSize: '.82rem', background: 'var(--sand, #FDFBF7)', borderLeft: '3px solid var(--cacao)', padding: '.5rem .7rem', borderRadius: '0 8px 8px 0', margin: '.4rem 0', whiteSpace: 'pre-wrap' }}>{f.excerpt}</div>}
                  <div style={{ fontSize: '.8rem', color: 'var(--muted)' }}>
                    {f.userName && <>Escrito por <b>{f.userName}</b>{f.userRole ? ` (${f.userRole === 'host' ? 'posadero' : f.userRole === 'traveler' ? 'viajero' : f.userRole})` : ''} · </>}
                    {f.posada && <Link href={`/posadas/${f.posada.slug}`} target="_blank" className="tbl-link">{f.posada.nombre}</Link>}
                  </div>
                  <div style={{ display: 'flex', gap: '.5rem', marginTop: '.6rem', flexWrap: 'wrap' }}>
                    {f.conversationId && <Link href={`/mensajes/${f.conversationId}`} className="action-btn btn-act" style={{ textDecoration: 'none' }}>Ver conversación</Link>}
                    {f.status === 'abierta' && <button className="action-btn btn-act" onClick={() => setFlagStatus(f.id, 'revisada')}>Marcar revisada</button>}
                    {f.status === 'abierta' && <button className="action-btn btn-sus" onClick={() => setFlagStatus(f.id, 'descartada')}>Descartar</button>}
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === 'users' && (
            <>
              <div className="page-title">Usuarios</div>
              <div className="page-sub">Gestiona los roles. Puedes hacer a alguien posadero, viajero o admin.</div>
              <div className="table-wrap">
                <div className="table-toolbar">
                  <span className="table-title">Usuarios ({filteredUsers.length})</span>
                  <input className="search-input" placeholder="Buscar nombre o email…" value={search} onChange={e => setSearch(e.target.value)} />
                  <select className="filter-select" value={userFilter} onChange={e => setUserFilter(e.target.value)}>
                    <option value="all">Todos los roles</option>
                    {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <table className="tbl">
                  <thead><tr><th>Usuario</th><th>Email</th><th>País</th><th>Rol</th><th>Registrado</th><th>Cambiar rol</th></tr></thead>
                  <tbody>
                    {loading ? <tr><td colSpan={6} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Cargando…</td></tr>
                    : filteredUsers.length === 0 ? <tr><td colSpan={6} style={{textAlign:'center',padding:'2rem',color:'var(--muted)'}}>Sin resultados</td></tr>
                    : filteredUsers.map(u => (
                      <tr key={u.id}>
                        <td><Link href={`/admin/usuarios/${u.id}`} className="tbl-name" style={{ color: 'var(--indigo)', fontWeight: 700 }}>{u.name}</Link></td>
                        <td style={{fontSize:'0.8rem',color:'var(--muted)'}}>{u.email}</td>
                        <td style={{fontSize:'0.8rem',color:'var(--muted)'}}>{u.country ?? '—'}</td>
                        <td><Badge status={u.role} map={Object.fromEntries(Object.entries(ROLES).map(([k,v])=>[k,{...v,bg:`rgba(0,0,0,0.05)`}]))} /></td>
                        <td style={{fontSize:'0.78rem',color:'var(--muted)'}}>{fmtDate(u.createdAt)}</td>
                        <td>
                          {u.email !== adminEmail && (
                            <select className="role-select" value={u.role} onChange={e => changeRole(u.id, e.target.value)}>
                              <option value="traveler">Viajero</option>
                              <option value="host">Posadero</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                          {u.role !== 'admin' && (
                            <button className="action-btn" style={{ marginLeft: '.4rem', color: '#B42318', borderColor: 'rgba(180,35,24,.3)' }} onClick={async () => { if (await adminDeleteUser(u.id, u.name)) setUsers(prev => prev.filter(x => x.id !== u.id)) }}>Eliminar</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

        </main>
      </div>
    </>
  )
}
