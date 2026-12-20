'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import OfertasEditor from '@/components/pms/OfertasEditor'
import NinosEditor from '@/components/pms/NinosEditor'
import type { Ofertas } from '@/lib/ofertas'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles, PosadaPicker, usePms } from '@/components/pms/shared'
import { EXTRA_UNIDADES, ROOM_TIPOS, extraUnidad, precioOcupada, roomTipo, tramoLabel, tramosOcupacion, type Extra, type PorOcupacion } from '@/lib/room-types'

type Row = { id?: number; name: string; capacity: number; tipo: string; precio: number; porOcupacion?: PorOcupacion | null }

function HabitacionesInner() {
  const { data, setPosada, reload } = usePms()
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [add, setAdd] = useState({ tipo: 'matrimonial', qty: 1, capacity: 2, precio: 0 })
  const [modo, setModo] = useState<'habitacion' | 'persona'>('habitacion')
  const [suplemento, setSuplemento] = useState(0)
  const [extras, setExtras] = useState<Extra[]>([])
  // Alquilar la posada entera: activado + precio por noche de toda la posada.
  const [entera, setEntera] = useState(false)
  const [enteraPrecio, setEnteraPrecio] = useState(0)
  const [ofertas, setOfertas] = useState<Ofertas>({})
  // Se registró como casa completa pero en realidad tiene varias cabañas o habitaciones: pasa a la vista de posada.
  const [aPosada, setAPosada] = useState(false)
  // Precio según cuántas personas ocupan la habitación (solo cobro por habitación).
  const [ocup, setOcup] = useState(false)
  const base = data?.posada?.precio ?? 0
  useEffect(() => {
    if (!data) return
    setAPosada(false)
    setRows(data.rooms.map(r => ({ id: r.id, name: r.name, capacity: r.capacity, tipo: r.tipo || 'estandar', precio: r.precio ?? data.posada?.precio ?? 0, porOcupacion: r.porOcupacion ?? null })))
    setOcup(data.rooms.some(r => r.porOcupacion && Object.keys(r.porOcupacion).length > 0))
    setAdd(a => ({ ...a, precio: a.precio || data.posada?.precio || 0 }))
    setModo(data.posada?.precioModo === 'persona' ? 'persona' : 'habitacion')
    setSuplemento(Number(data.posada?.suplementoIndividual) || 0)
    setExtras((data.posada?.extras ?? []) as Extra[])
    const ep = (data.posada as { enteraPrecio?: number | null } | undefined)?.enteraPrecio ?? null
    setEntera(!!ep); setEnteraPrecio(ep ?? 0)
    setOfertas(((data.posada as { ofertas?: Ofertas | null } | undefined)?.ofertas ?? {}) as Ofertas)
  }, [data])

  // Resumen por tipo, como lo verá el huésped.
  const resumen = useMemo(() => {
    const m = new Map<string, { label: string; capacity: number; precio: number; n: number; tramos: ReturnType<typeof tramosOcupacion> }>()
    for (const r of rows) {
      const po = ocup && modo === 'habitacion' ? r.porOcupacion : null
      const k = `${r.tipo}|${r.capacity}|${r.precio}|${JSON.stringify(po ?? {})}`
      const x = m.get(k) ?? { label: roomTipo(r.tipo).label, capacity: r.capacity, precio: r.precio, n: 0, tramos: tramosOcupacion(r.precio, r.capacity, po) }
      x.n++; m.set(k, x)
    }
    return [...m.values()].sort((a, b) => a.precio - b.precio)
  }, [rows, ocup, modo])

  async function save() {
    setBusy(true); setMsg('')
    const r = await fetch('/api/host/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data!.posada!.slug, rooms: rows.map(r => ({ ...r, porOcupacion: ocup && modo === 'habitacion' ? r.porOcupacion : null })), precioModo: modo, suplementoIndividual: modo === 'persona' && suplemento > 0 ? suplemento : null, extras, enteraPrecio: entera && enteraPrecio > 0 ? enteraPrecio : null, ofertas, ...(aPosada ? { alojamiento: 'posada' } : {}) }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    setMsg(r.ok ? `✓ Guardado: ${d.habitaciones} ${d.habitaciones === 1 ? 'habitación' : 'habitaciones'} para ${d.capacidad} personas, desde $${d.precio} ${modo === 'persona' ? 'por persona y noche' : 'la noche'}.` : d.error ?? 'No se pudo guardar')
    if (r.ok) reload()
  }
  const setEx = (i: number, v: Partial<Extra>) => setExtras(xs => xs.map((x, j) => j === i ? { ...x, ...v } : x))
  const unit = modo === 'persona' ? 'USD/persona' : 'USD/noche'
  const dobles = rows.filter(r => r.capacity === 2 && r.precio > 0).length ? rows.filter(r => r.capacity === 2 && r.precio > 0) : rows.filter(r => r.capacity >= 2 && r.precio > 0)
  const ejemploPrecio = dobles.length ? Math.min(...dobles.map(r => r.precio)) : 0
  const set = (i: number, v: Partial<Row>) => setRows(rs => rs.map((x, j) => j === i ? { ...x, ...v } : x))
  // Precio de la habitación i cuando la ocupan n personas (vacío = el de la siguiente ocupación).
  const setOc = (i: number, n: number, v: number) => setRows(rs => rs.map((x, j) => {
    if (j !== i) return x
    const m = { ...(x.porOcupacion ?? {}) }
    if (v > 0) m[String(n)] = v; else delete m[String(n)]
    return { ...x, porOcupacion: Object.keys(m).length ? m : null }
  }))
  const copyOc = (i: number) => setRows(rs => rs.map(x => x.tipo === rs[i].tipo && x.capacity === rs[i].capacity ? { ...x, porOcupacion: rs[i].porOcupacion ? { ...rs[i].porOcupacion } : null } : x))
  const move = (i: number, d: number) => setRows(rs => { const c = [...rs]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c })
  function addRooms() {
    const t = roomTipo(add.tipo)
    setRows(rs => {
      const same = rs.filter(r => r.tipo === add.tipo).length
      return [...rs, ...Array.from({ length: Math.max(1, Math.min(50, add.qty)) }, (_, k) => ({
        name: `${t.label} ${same + k + 1}`, tipo: add.tipo, capacity: Math.max(1, add.capacity), precio: Math.max(1, add.precio || base),
      }))]
    })
  }

  // Casa completa: una sola unidad. Solo se elige para cuántas personas y el precio por noche.
  if (data?.posada?.alojamiento === 'casa' && !aPosada) {
    const casa = rows[0] ?? { name: 'Casa completa', tipo: 'casa', capacity: data.posada.capacidad, precio: data.posada.precio }
    const setCasa = (v: Partial<Row>) => setRows([{ ...casa, ...v, tipo: 'casa', name: 'Casa completa' }])
    const saveCasa = async () => {
      setBusy(true); setMsg('')
      const r = await fetch('/api/host/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data.posada!.slug, rooms: [{ ...casa, tipo: 'casa', name: 'Casa completa' }], precioModo: 'habitacion', extras, enteraPrecio: null, ofertas }) })
      const d = await r.json().catch(() => ({}))
      setBusy(false)
      setMsg(r.ok ? `✓ Guardado: casa completa para ${d.capacidad} personas, $${d.precio} la noche.` : d.error ?? 'No se pudo guardar')
      if (r.ok) reload()
    }
    return (
      <>
        <DashboardNav />
        <PmsStyles />
        <div className="pms" style={{ maxWidth: 640 }}>
          <div className="pms-head">
            <div><h1>Mi casa y precio</h1><p className="pms-sub">Tu casa se alquila completa a un solo grupo. Di para cuántas personas es y cuánto cobras por noche.</p></div>
            <PosadaPicker data={data} onChange={setPosada} />
          </div>
          <div className="pms-card" style={{ background: '#FFF8EF', marginBottom: '1rem' }}>
            <b>¿Tienes varias cabañas, apartamentos o habitaciones?</b>
            <p className="pms-muted pms-small" style={{ margin: '.25rem 0 .7rem' }}>Entonces no es una casa completa. Cámbiala a posada y podrás poner cuántas tienes de cada tipo, para cuántas personas es cada una y si cobras por noche o por persona.</p>
            <button className="pms-btn ghost" onClick={() => { setRows([]); setModo('habitacion'); setAdd({ tipo: 'cabana', qty: 1, capacity: 4, precio: 0 }); setMsg(''); setAPosada(true) }}>Tengo varias: cambiar a posada</button>
          </div>
          <div className="pms-card">
            <div className="pms-grid2">
              <label className="pms-field">¿Para cuántas personas?<input className="pms-in" type="number" min={1} max={100} value={casa.capacity || ''} onChange={e => setCasa({ capacity: Math.max(1, parseInt(e.target.value) || 1) })} /></label>
              <label className="pms-field">Precio por noche (USD)<input className="pms-in" type="number" min={1} max={10000} value={casa.precio || ''} onChange={e => setCasa({ precio: Math.max(0, parseInt(e.target.value) || 0) })} /></label>
            </div>
            <p className="pms-muted pms-small">El huésped verá «Casa completa · hasta {casa.capacity} personas · ${casa.precio} la noche». Los dormitorios y baños se cambian en <a href={`/dashboard/posada/${data.posada.slug}/editar`} style={{ color: '#C96510', fontWeight: 700 }}>Editar casa</a>.</p>
            <h3 style={{ margin: '1.2rem 0 .2rem', fontSize: '1rem' }}>Ofertas <span className="pms-muted" style={{ fontWeight: 500, fontSize: '.8rem' }}>(opcional)</span></h3>
            <OfertasEditor value={ofertas} onChange={setOfertas} casa precioNoche={casa.precio} />
            <h3 style={{ margin: '1.2rem 0 .2rem', fontSize: '1rem' }}>Niños <span className="pms-muted" style={{ fontWeight: 500, fontSize: '.8rem' }}>(opcional)</span></h3>
            <NinosEditor value={ofertas} onChange={setOfertas} porPersona={false} casa />
            <div className="pms-actions"><button className="pms-btn" disabled={busy || casa.precio < 1} onClick={saveCasa}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
            {msg && <div className="pms-muted" role="status" style={{ marginTop: '.6rem' }}>{msg}</div>}
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .hb-row{display:grid;grid-template-columns:22px minmax(0,1.4fr) minmax(0,1fr) 70px 86px auto;gap:.5rem;align-items:center;padding:.45rem 0;border-bottom:1px solid rgba(26,43,76,.06)}
        .hb-modo{display:flex;flex-wrap:wrap;gap:.6rem;align-items:stretch;margin-bottom:1rem}
        .hb-entera{border:1.5px dashed rgba(230,126,34,.45);background:#FFFBF5;padding:.85rem 1rem;margin-bottom:1rem;display:flex;flex-direction:column;gap:.7rem}
        .hb-entera-toggle{display:flex;gap:.7rem;align-items:flex-start;cursor:pointer;color:#1A2B4C}
        .hb-entera-toggle input{width:18px;height:18px;margin-top:2px;accent-color:#C96510;flex:none}
        .hb-entera-toggle span{display:flex;flex-direction:column;gap:.2rem;font-size:.9rem}
        .hb-entera-toggle small,.hb-entera-price small{color:#5B6880;font-size:.8rem;line-height:1.45}
        .hb-entera-price{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .8rem;font-size:.85rem;font-weight:600;color:#1A2B4C}
        .hb-sup{display:flex;flex-direction:column;gap:.35rem;background:#FDF4EA;border:1.5px solid rgba(230,126,34,.25);border-radius:12px;padding:.8rem .9rem;margin:-.3rem 0 1rem;font-size:.84rem;color:#1A2B4C}.hb-sup small{color:#5E6A7D;font-size:.76rem}
        .hb-modo>span{width:100%;font-weight:700;font-size:.85rem;color:#1A2B4C}
        .hb-modo button{flex:1 1 220px;text-align:left;border:1.5px solid rgba(26,43,76,.12);background:#fff;padding:.7rem .85rem;font:700 .88rem inherit;color:#1A2B4C;cursor:pointer;display:flex;flex-direction:column;gap:.2rem}
        .hb-modo button small{font-weight:500;font-size:.75rem;color:#5E6A7D}
        .hb-modo button.on{border-color:#E67E22;background:#FFF7EF}
        .hb-ex{margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid rgba(26,43,76,.1)}
        .hb-ex h2{font-size:1.05rem;margin:0 0 .2rem;color:#1A2B4C}
        .hb-ex-row{display:grid;grid-template-columns:minmax(0,1.6fr) 90px minmax(0,1.3fr) auto;gap:.5rem;align-items:center;padding:.5rem 0;border-bottom:1px solid rgba(26,43,76,.06)}
        .hb-ex-desc{grid-column:1/-1}
        .hb-ex-quick{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.75rem;align-items:center}
        @media(max-width:640px){.hb-ex-row{grid-template-columns:minmax(0,1fr) 80px auto}.hb-ex-row select{grid-column:1/-1;grid-row:2}}
        .hb-oc{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:.45rem .7rem;align-items:flex-end;background:#FBF6EE;border-radius:10px;padding:.55rem .7rem;margin:.1rem 0 .2rem}
        .hb-oc label{display:flex;flex-direction:column;gap:.2rem;font-size:.72rem;font-weight:700;color:#1A2B4C}
        .hb-oc input{width:84px}
        .hb-oc-t{width:100%;font-size:.76rem;font-weight:700;color:#5E6A7D}
        .hb-head{font-size:0.74rem;letter-spacing:0;color:#5E6A7D;font-weight:700;border-bottom:1px solid rgba(26,43,76,.12)}
        .hb-btns{display:flex;gap:.25rem}
        .hb-add{display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-end;background:#FBF6EE;border-radius:10px;padding:.9rem;margin-bottom:1rem}
        .hb-add label{display:flex;flex-direction:column;gap:.25rem;font-size:.72rem;font-weight:700;color:#1A2B4C}
        .hb-sum{display:flex;flex-wrap:wrap;gap:.5rem;margin:.25rem 0 1rem}
        .hb-pill{background:white;border:1px solid rgba(26,43,76,.1);border-radius:12px;padding:.5rem .75rem;font-size:.8rem}
        @media(max-width:640px){
          .hb-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}
          .hb-row>.hb-n{display:none}
          .hb-row .hb-name{grid-column:1/-1}
          .hb-head{display:none}
        }
      `}</style>
      <div className="pms" style={{ maxWidth: 860 }}>
        <div className="pms-head">
          <div><h1>Mis habitaciones y precios</h1><p className="pms-sub">Di qué habitaciones tienes, de qué tipo, para cuántas personas y a qué precio. El huésped verá los tipos disponibles en sus fechas y elegirá la combinación que le sirva, como en Booking.</p></div>
          {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
        </div>
        {!data?.posada ? <div className="pms-card pms-muted">Cargando…</div> : (
          <div className="pms-card">
            {aPosada && (
              <div className="hb-sup" style={{ margin: '0 0 1rem' }}>
                <b>Estás cambiando de casa completa a posada</b>
                <span>1. Elige si cobras por habitación o por persona. 2. Agrega abajo cada tipo de cabaña o habitación. 3. Pulsa Guardar. Hasta que guardes no cambia nada.</span>
                <button type="button" className="pms-btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => reload()}>Dejarla como casa completa</button>
              </div>
            )}
            <div className="hb-modo">
              <span>¿Cómo cobras?</span>
              <button className={modo === 'habitacion' ? 'on' : ''} onClick={() => setModo('habitacion')}>Por habitación<small>Cada habitación tiene su precio por noche. Lo normal si solo ofreces alojamiento.</small></button>
              <button className={modo === 'persona' ? 'on' : ''} onClick={() => setModo('persona')}>Por persona<small>Cada persona paga su noche. Lo normal si incluyes comidas, paseos o excursiones (como en Los Roques).</small></button>
            </div>
            {modo === 'persona' && (
              <div className="hb-sup">
                <label htmlFor="hb-sup-in"><strong>¿Y si alguien viaja solo?</strong> Suplemento por noche cuando 1 sola persona ocupa una habitación para 2 o más (USD)</label>
                <input id="hb-sup-in" className="pms-in" style={{ width: 110 }} type="number" min={0} max={10000} placeholder="Ej: 30" value={suplemento || ''} onChange={e => setSuplemento(Math.max(0, parseInt(e.target.value) || 0))} />
                <small>{suplemento > 0 && ejemploPrecio
                  ? `Ejemplo: con $${ejemploPrecio} por persona, una persona sola paga $${ejemploPrecio + suplemento} la noche y dos personas pagan $${ejemploPrecio * 2}.`
                  : 'Déjalo vacío si no cobras recargo. Las habitaciones individuales nunca llevan suplemento.'}</small>
              </div>
            )}
            {modo === 'habitacion' && (
              <div className="hb-entera">
                <label className="hb-entera-toggle">
                  <input type="checkbox" checked={ocup} onChange={e => setOcup(e.target.checked)} />
                  <span><strong>El precio cambia según cuántas personas la ocupan</strong><small>Por ejemplo, una habitación para 4 que cobras como matrimonial si van 2, como triple si van 3 y como cuádruple si van 4. Debajo de cada habitación pones cuánto cuesta con menos personas.</small></span>
                </label>
              </div>
            )}
            <div className="hb-entera">
              <label className="hb-entera-toggle">
                <input type="checkbox" checked={entera} onChange={e => { setEntera(e.target.checked); if (e.target.checked && !enteraPrecio) setEnteraPrecio(rows.reduce((s, r) => s + r.precio, 0)) }} />
                <span><strong>Permitir alquilar la posada entera</strong><small>El huésped puede reservar todas las habitaciones para su grupo, a un precio por noche que tú fijas. Solo se ofrece en fechas en que todas estén libres.</small></span>
              </label>
              {entera && (
                <label className="hb-entera-price">Precio por noche de la posada entera (USD)
                  <input className="pms-in" style={{ width: 120 }} type="number" min={1} max={50000} value={enteraPrecio || ''} onChange={e => setEnteraPrecio(parseInt(e.target.value) || 0)} />
                  <small>Para {rows.reduce((s, r) => s + r.capacity, 0)} personas · por separado sumarían ${rows.reduce((s, r) => s + r.precio, 0)} por noche</small>
                </label>
              )}
            </div>
            <div className="hb-add">
              <label>Agregar
                <input className="pms-in" style={{ width: 64 }} type="number" min={1} max={50} value={add.qty} onChange={e => setAdd(a => ({ ...a, qty: parseInt(e.target.value) || 1 }))} />
              </label>
              <label>Tipo
                <select className="pms-select" value={add.tipo} onChange={e => { const t = roomTipo(e.target.value); setAdd(a => ({ ...a, tipo: t.key, capacity: t.cap })) }}>
                  {ROOM_TIPOS.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label>Personas c/u
                <input className="pms-in" style={{ width: 70 }} type="number" min={1} max={50} value={add.capacity} onChange={e => setAdd(a => ({ ...a, capacity: parseInt(e.target.value) || 1 }))} />
              </label>
              <label>{modo === 'persona' ? 'Precio/persona/noche' : 'Precio/noche (USD)'}
                <input className="pms-in" style={{ width: 90 }} type="number" min={1} value={add.precio} onChange={e => setAdd(a => ({ ...a, precio: parseInt(e.target.value) || 0 }))} />
              </label>
              <button className="pms-btn ghost" onClick={addRooms}>+ Agregar</button>
            </div>

            {resumen.length > 0 && (
              <div className="hb-sum">
                {resumen.map((x, i) => <span key={i} className="hb-pill"><b>{x.n} × {x.label}</b> · {x.capacity} pers. · {x.tramos.length ? x.tramos.map(tr => `${tramoLabel(tr)} $${tr.precio}`).join(' · ') : `$${x.precio}/${modo === 'persona' ? 'persona/noche' : 'noche'}`}</span>)}
              </div>
            )}

            <div className="hb-row hb-head"><span className="hb-n" /><span>Nombre</span><span>Tipo</span><span>Personas</span><span>{unit}</span><span /></div>
            {rows.map((r, i) => (
              <div key={r.id ?? `n${i}`} className="hb-row">
                <span className="hb-n pms-muted pms-small">{i + 1}</span>
                <input className="pms-in hb-name" style={{ minWidth: 0 }} value={r.name} maxLength={40} onChange={e => set(i, { name: e.target.value })} placeholder="Ej: Cabaña Azul, Hab. 3 vista al mar" />
                <select className="pms-select" style={{ minWidth: 0 }} value={r.tipo} onChange={e => set(i, { tipo: e.target.value, capacity: roomTipo(e.target.value).cap })} title="Tipo de habitación">
                  {ROOM_TIPOS.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
                <input className="pms-in" style={{ minWidth: 0 }} type="number" min={1} max={50} value={r.capacity} onChange={e => set(i, { capacity: parseInt(e.target.value) || 1 })} title="Personas" />
                <input className="pms-in" style={{ minWidth: 0 }} type="number" min={1} value={r.precio} onChange={e => set(i, { precio: parseInt(e.target.value) || 0 })} title="Precio por noche (USD)" />
                <span className="hb-btns">
                  <button className="pms-chip" disabled={i === 0} onClick={() => move(i, -1)} title="Subir">↑</button>
                  <button className="pms-chip" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="Bajar">↓</button>
                  <button className="pms-chip" disabled={rows.length <= 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} title="Quitar" style={{ color: '#B42318' }}>✕</button>
                </span>
                {ocup && modo === 'habitacion' && r.capacity >= 2 && (
                  <div className="hb-oc">
                    <span className="hb-oc-t">Si van menos personas:</span>
                    {Array.from({ length: r.capacity - 1 }, (_, k) => k + 1).map(n => (
                      <label key={n}>{n} {n === 1 ? 'persona' : 'personas'}
                        <input className="pms-in" type="number" min={1} max={Math.max(1, r.precio - 1)} placeholder={`$${precioOcupada(r.precio, r.capacity, r.porOcupacion, n)}`} value={r.porOcupacion?.[String(n)] || ''} onChange={e => setOc(i, n, parseInt(e.target.value) || 0)} />
                      </label>
                    ))}
                    <label>{r.capacity} personas<input className="pms-in" disabled value={`$${r.precio}`} /></label>
                    {rows.filter(x => x.tipo === r.tipo && x.capacity === r.capacity).length > 1 && (
                      <button className="pms-chip" onClick={() => copyOc(i)}>Copiar a todas las de tipo {roomTipo(r.tipo).label}</button>
                    )}
                    {r.porOcupacion && Object.values(r.porOcupacion).some(v => v >= r.precio) && <small style={{ color: '#B42318', width: '100%' }}>Con menos personas el precio debe ser menor que ${r.precio}.</small>}
                  </div>
                )}
              </div>
            ))}
            <div className="pms-actions">
              <button className="pms-btn" disabled={busy || rows.some(r => r.precio < 1) || (entera && enteraPrecio < 1)} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
            </div>
            {msg && <div className={msg.startsWith('✓') ? 'pms-ok' : 'pms-err'}>{msg}</div>}
            <div className="hb-ex">
              <h2>Servicios adicionales</h2>
              <p className="pms-muted pms-small">Lo que el huésped puede añadir al reservar: desayuno, cena, traslado, tours… Se suma al total y se cobra junto con la reserva.</p>
              {extras.map((x, i) => (
                <div key={x.id || i} className="hb-ex-row">
                  <input className="pms-in" value={x.nombre} maxLength={60} placeholder="Ej: Desayuno criollo" onChange={e => setEx(i, { nombre: e.target.value })} />
                  <input className="pms-in" type="number" min={0} step="0.5" value={x.precio || ''} placeholder="USD" onChange={e => setEx(i, { precio: Number(e.target.value) })} />
                  <select className="pms-select" value={x.unidad} onChange={e => setEx(i, { unidad: e.target.value })}>
                    {EXTRA_UNIDADES.map(u => <option key={u.key} value={u.key}>{u.label}</option>)}
                  </select>
                  <button className="pms-chip" title="Quitar" style={{ color: '#B42318' }} onClick={() => setExtras(xs => xs.filter((_, j) => j !== i))}>✕</button>
                  <input className="pms-in hb-ex-desc" value={x.desc ?? ''} maxLength={160} placeholder="Detalle opcional (qué incluye, horario…)" onChange={e => setEx(i, { desc: e.target.value })} />
                </div>
              ))}
              <div className="hb-ex-quick">
                <button className="pms-btn ghost" onClick={() => setExtras(xs => [...xs, { id: '', nombre: '', precio: 0, unidad: 'persona_noche' }])}>+ Agregar servicio</button>
                {[['Desayuno', 10, 'persona_noche'], ['Cena', 15, 'persona_noche'], ['Traslado desde el aeropuerto', 30, 'unidad'], ['Tour en lancha', 25, 'persona']].filter(([n]) => !extras.some(x => x.nombre === n)).map(([n, pr, u]) => (
                  <button key={n as string} className="pms-chip" onClick={() => setExtras(xs => [...xs, { id: '', nombre: n as string, precio: pr as number, unidad: u as string }])}>+ {n} (${pr} {extraUnidad(u as string).short})</button>
                ))}
              </div>
              <h3 style={{ margin: '1.2rem 0 .2rem', fontSize: '1rem' }}>Ofertas <span className="pms-muted" style={{ fontWeight: 500, fontSize: '.8rem' }}>(opcional)</span></h3>
              <OfertasEditor value={ofertas} onChange={setOfertas} casa={false} precioNoche={base} />
              <h3 style={{ margin: '1.2rem 0 .2rem', fontSize: '1rem' }}>Niños <span className="pms-muted" style={{ fontWeight: 500, fontSize: '.8rem' }}>(opcional)</span></h3>
              <NinosEditor value={ofertas} onChange={setOfertas} porPersona={modo === 'persona'} casa={false} />
              <div className="pms-actions"><button className="pms-btn" disabled={busy || rows.some(r => r.precio < 1) || (entera && enteraPrecio < 1)} onClick={save}>{busy ? 'Guardando…' : 'Guardar todo'}</button></div>
            </div>
            <p className="pms-muted pms-small" style={{ marginTop: '1rem' }}>Las habitaciones del mismo tipo, capacidad y precio se muestran juntas al huésped (“3 Matrimoniales disponibles”). El número de habitaciones, la capacidad total y el precio “desde” de tu posada se ajustan solos. Si quitas una habitación, sus reservas quedan en “Sin asignar” en el plano.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function HabitacionesPage() { return <Suspense><HabitacionesInner /></Suspense> }
