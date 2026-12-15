'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ofertasTexto } from '@/lib/ofertas'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = {
  posada: Record<string, any>
  rooms: { id: number; name: string; tipo: string | null; capacity: number; precio: number | null }[]
  host: { id: number; name: string; email: string; phone: string | null; country: string | null; region: string | null; verified: string | null; createdAt: string; perfil: Record<string, any> | null } | null
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="sc-row"><div className="sc-k">{k}</div><div className="sc-v">{v === '' || v == null ? <span className="sc-no">—</span> : v}</div></div>
)
const list = (a?: unknown[]) => Array.isArray(a) && a.length ? a.join(' · ') : null

// Todo lo que el posadero envió, tal cual, para comprobar a mano lo que dice la IA.
export default function SolicitudCompleta({ posadaId }: { posadaId: number }) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  async function toggle() {
    if (!open && !d) {
      const res = await fetch(`/api/admin/posadas/${posadaId}`).catch(() => null)
      if (!res?.ok) { setErr('No se pudo cargar la solicitud'); return }
      setD(await res.json())
    }
    setOpen(o => !o)
  }
  const p = d?.posada
  return (
    <div className="sc">
      <style>{`
        .sc{margin:0 0 1rem}
        .sc-btn{font:inherit;font-size:.82rem;font-weight:800;padding:.55rem 1rem;border-radius:8px;border:1.5px solid #1A2B4C;background:#1A2B4C;color:white;cursor:pointer}
        .sc-box{margin-top:.9rem;border:1.5px solid rgba(26,43,76,.1);border-radius:12px;padding:1rem 1.1rem;background:white}
        .sc-h{font-size:.72rem;font-weight:800;letter-spacing:.04em;color:#B85A0D;margin:1.2rem 0 .5rem}
        .sc-box > .sc-h:first-child{margin-top:0}
        .sc-row{display:grid;grid-template-columns:170px 1fr;gap:.8rem;padding:.42rem 0;border-bottom:1px solid rgba(26,43,76,.05);font-size:.84rem}
        @media(max-width:600px){.sc-row{grid-template-columns:1fr;gap:.1rem}}
        .sc-k{color:#5E6A7D;font-weight:600}
        .sc-v{color:#1A2B4C;white-space:pre-wrap;word-break:break-word}
        .sc-v a{color:#B85A0D;font-weight:700}
        .sc-no{color:#B42318;font-weight:700}
        .sc-fotos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.5rem}
        .sc-fotos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;cursor:zoom-in;display:block}
        .sc-tbl{width:100%;border-collapse:collapse;font-size:.82rem;margin:.3rem 0}
        .sc-tbl td,.sc-tbl th{text-align:left;padding:.35rem .4rem;border-bottom:1px solid rgba(26,43,76,.06)}
        .sc-lb{position:fixed;inset:0;background:rgba(10,15,25,.88);display:flex;align-items:center;justify-content:center;z-index:1000;cursor:zoom-out;padding:1rem}
        .sc-lb img{max-width:100%;max-height:100%;border-radius:8px}
      `}</style>
      <button type="button" className="sc-btn" onClick={toggle} aria-expanded={open}>{open ? 'Ocultar la solicitud' : '🔎 Ver la solicitud completa'}</button>
      {err && <div style={{ color: '#B42318', fontSize: '.8rem', marginTop: '.4rem' }}>{err}</div>}
      {open && p && d && (
        <div className="sc-box">
          <div className="sc-h">FOTOS ({(p.imgs ?? []).length})</div>
          {(p.imgs ?? []).length ? <div className="sc-fotos">{p.imgs.map((u: string, i: number) => <img key={i} src={u} alt={`Foto ${i + 1}`} onClick={() => setFoto(u)} />)}</div> : <span className="sc-no">Sin fotos</span>}

          <div className="sc-h">DATOS DE LA POSADA</div>
          <Row k="Nombre" v={p.nombre} />
          <Row k="Tipo" v={`${p.tipo} · ${p.alojamiento === 'casa' ? 'casa completa' : 'por habitaciones'}`} />
          <Row k="Destino" v={p.destino} />
          <Row k="Ubicación en el mapa" v={<a href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noopener noreferrer">{p.lat}, {p.lng} (abrir en Google Maps)</a>} />
          <Row k="Dirección para el huésped" v={p.direccion} />
          <Row k="Descripción" v={p.descripcion ? `${p.descripcion}\n\n(${p.descripcion.length} caracteres)` : null} />
          <Row k="Etiquetas" v={list(p.tags)} />
          <Row k="Servicios" v={list(p.servicios)} />

          <div className="sc-h">PRECIOS Y HABITACIONES</div>
          <Row k="Precio base" v={`$${p.precio}/noche · cobro ${p.precioModo === 'persona' ? 'por persona' : 'por habitación'}`} />
          <Row k="Posada entera" v={p.enteraPrecio ? `$${p.enteraPrecio}/noche` : 'No se ofrece entera'} />
          <Row k="Capacidad" v={p.alojamiento === 'casa'
            ? `Casa completa · ${p.capacidad} ${p.capacidad === 1 ? 'persona' : 'personas'} · ${p.dormitorios ?? '?'} ${p.dormitorios === 1 ? 'dormitorio' : 'dormitorios'} · ${p.banos ?? '?'} ${p.banos === 1 ? 'baño' : 'baños'}`
            : `${p.habitaciones} ${p.habitaciones === 1 ? 'habitación' : 'habitaciones'} · ${p.capacidad} ${p.capacidad === 1 ? 'persona' : 'personas'}`} />
          {d.rooms.length > 0 ? (
            <table className="sc-tbl"><thead><tr><th>Habitación</th><th>Tipo</th><th>Personas</th><th>Precio</th></tr></thead>
              <tbody>{d.rooms.map(r => <tr key={r.id}><td>{r.name}</td><td>{r.tipo ?? 'estándar'}</td><td>{r.capacity}</td><td>${r.precio ?? p.precio}</td></tr>)}</tbody></table>
          ) : <Row k="Habitaciones cargadas" v={p.alojamiento === 'casa' ? 'Se alquila entera (una sola unidad; el calendario la crea al abrirlo)' : null} />}
          <Row k="Ofertas" v={ofertasTexto(p.ofertas, (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? ''))).join('\n') || null} />
          <Row k="Extras" v={(p.extras ?? []).length ? p.extras.map((e: any) => `${e.nombre}: $${e.precio}/${e.unidad}${e.desc ? ` (${e.desc})` : ''}`).join('\n') : null} />

          <div className="sc-h">POLÍTICAS Y PAGOS</div>
          <Row k="Políticas" v={(p.politicas ?? []).length ? p.politicas.join('\n') : null} />
          <Row k="Métodos de pago que acepta" v={list(p.metodoPago)} />
          <Row k="Cómo quiere cobrar" v={(p.datosPago ?? []).length ? p.datosPago.map((x: any) => `${x.metodo}: ${Object.entries(x.datos ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}`).join('\n') : null} />
          <Row k="Mensaje al confirmar" v={p.mensajeConfirmacion} />

          <div className="sc-h">POSADERO</div>
          {d.host ? (<>
            <Row k="Nombre" v={<Link href={`/admin/usuarios/${d.host.id}`}>{d.host.name}</Link>} />
            <Row k="Correo" v={`${d.host.email} · ${d.host.verified ? 'verificado' : 'SIN verificar'}`} />
            <Row k="Teléfono" v={d.host.phone} />
            <Row k="Vive en" v={[d.host.region, d.host.country].filter(Boolean).join(', ')} />
            <Row k="Rol en la posada" v={d.host.perfil?.rolPosada} />
            <Row k="Nombre público / idiomas" v={[p.hostNombre, list(p.hostIdiomas)].filter(Boolean).join(' · ')} />
            <Row k="Cuenta creada" v={new Date(d.host.createdAt).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })} />
          </>) : <Row k="Posadero" v={null} />}
          <div style={{ marginTop: '.9rem' }}><Link href={`/posadas/${p.slug}`} target="_blank" className="btn-preview" style={{ marginLeft: 0 }}>Ver cómo la verá el viajero ↗</Link></div>
        </div>
      )}
      {foto && <div className="sc-lb" onClick={() => setFoto(null)} role="dialog" aria-label="Foto"><img src={foto} alt="" /></div>}
    </div>
  )
}
