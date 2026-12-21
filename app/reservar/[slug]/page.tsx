'use client'

import { useState, useEffect, Suspense } from 'react'
import { descuentoLabel, minNochesFalla, ninosTexto, pesoPago, plazas, precioEstadia, temporadaLabel, type Ofertas } from '@/lib/ofertas'
import { rango } from '@/components/viaje/ui'
import DateInput from '@/components/DateInput'
import Link from 'next/link'
import { useSearchParams, useRouter, useParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { type Posada } from '@/lib/data'
import { useBookingsOpen, PrivatePhaseNotice } from '@/components/PrivatePhase'
import { BOOKINGS_OPEN } from '@/lib/constants'
import { useLang, useT } from '@/components/LangProvider'
import type { Lang } from '@/lib/i18n'
import { extraTotal, extraUnidad, isEntera, nightlyPrice, precioMinimo, soloRooms, suggest, tramosOcupacion, usaOcupacion, type Extra, type PrecioModo, type RoomOffer } from '@/lib/room-types'
import { PAGO_PUBLICO } from '@/lib/payments-client'
import { cancelSummary } from '@/lib/cancellation'
import { welcomeDiscount } from '@/lib/promo'

const MONTHS: Record<Lang, string[]> = {
  es: ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
}
function fmt(fecha: string, lang: Lang) {
  if (!fecha) return ''
  const [y, m, d] = fecha.split('-')
  return lang === 'en' ? `${MONTHS.en[+m-1]} ${+d}, ${y}` : `${d} ${MONTHS.es[+m-1]} ${y}`
}

function ReservarContent() {
  const rawParams = useParams<{ slug: string }>()
  const slug = rawParams?.slug ?? ''
  const searchParams = useSearchParams()
  const router = useRouter()
  const { t, lang } = useLang()
  const { data: session, status: authStatus } = useSession()
  const bookingsOpen = useBookingsOpen()

  const [posada, setPosada] = useState<Posada & { id: number } | null>(null)
  const [loadingPosada, setLoadingPosada] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const [llegada, setLlegada] = useState(searchParams.get('llegada') || '')
  const [salida, setSalida] = useState(searchParams.get('salida') || '')
  // Personas: adultos + niños (con la edad de cada niño, que puede cambiar el precio).
  const edadesUrl = (searchParams.get('ninos') || '').split(',').filter(Boolean).map(Number).filter(n => n >= 0 && n <= 17).slice(0, 8)
  const [edades, setEdades] = useState<number[]>(edadesUrl)
  const [adultos, setAdultos] = useState(Math.max(1, Number(searchParams.get('huespedes') || 2) - edadesUrl.length))
  // Tipos de habitación con precio y disponibilidad en las fechas; selección { tipo: cantidad }.
  const [offers, setOffers] = useState<RoomOffer[] | null>(null)
  const [modo, setModo] = useState<PrecioModo>('habitacion')
  const [suplemento, setSuplemento] = useState(0)
  const [extras, setExtras] = useState<Extra[]>([])
  const [ofertas, setOfertas] = useState<Ofertas | null>(null)
  const totalPers = adultos + edades.length
  // Plazas (camas) y personas que pagan (niños con descuento en fracción).
  const huespedes = plazas(adultos, edades, ofertas?.ninos)
  const pago = pesoPago(adultos, edades, ofertas?.ninos)
  const [exSel, setExSel] = useState<Record<string, number>>({})
  const [sel, setSel] = useState<Record<string, number>>({})
  const [touched, setTouched] = useState(false)
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  // 5% de bienvenida en la primera reserva (si le toca).
  const [promo, setPromo] = useState(false)
  useEffect(() => { fetch('/api/promo').then(r => r.ok ? r.json() : null).then(d => setPromo(!!d?.eligible)).catch(() => {}) }, [])
  const [bookedRanges, setBookedRanges] = useState<{ checkIn: string; checkOut: string }[]>([])

  // Cargar fechas ocupadas para avisar de solapamientos antes de enviar.
  useEffect(() => {
    if (!slug) return
    fetch(`/api/posadas/${slug}/availability`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (Array.isArray(d?.ranges)) setBookedRanges(d.ranges) })
      .catch(() => {})
  }, [slug])

  const fechasOcupadas = llegada && salida && bookedRanges.some(r => llegada < r.checkOut && salida > r.checkIn)

  useEffect(() => {
    if (!slug) return
    const q = llegada && salida && salida > llegada ? `?checkIn=${llegada}&checkOut=${salida}` : ''
    let off = false
    fetch(`/api/posadas/${slug}/rooms${q}`).then(r => r.ok ? r.json() : null).then(d => {
      if (!off && Array.isArray(d?.types)) { setOffers(d.types); setModo(d.modo === 'persona' ? 'persona' : 'habitacion'); setSuplemento(Number(d.suplemento) || 0); setExtras(d.extras ?? []); setOfertas(d.ofertas ?? null); setTouched(false) }
    }).catch(() => {})
    return () => { off = true }
  }, [slug, llegada, salida])

  // Sugerencia automática: la combinación más barata para el número de huéspedes.
  useEffect(() => {
    if (!offers || touched) return
    setSel(suggest(offers, huespedes, modo) ?? {})
  }, [offers, huespedes, touched, modo])

  // Fetch posada from API
  useEffect(() => {
    fetch(`/api/posadas/${slug}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data || data.error) { setNotFound(true); return }
        // Map DB row to Posada shape
        setPosada({
          ...data,
          host: { nombre: data.hostNombre ?? '', desde: data.hostDesde ?? '', idiomas: data.hostIdiomas ?? [] },
          reseñas: [],
          tags: data.tags ?? [],
          servicios: data.servicios ?? [],
          politicas: data.politicas ?? [],
          imgs: data.imgs ?? [],
          metodoPago: data.metodoPago ?? [],
        })
      })
      .finally(() => setLoadingPosada(false))
  }, [slug])

  // Redirect to login if not authenticated
  useEffect(() => {
    if (authStatus === 'unauthenticated' && BOOKINGS_OPEN) {
      router.push(`/login?callbackUrl=/reservar/${slug}${window.location.search}`)
    }
  }, [authStatus, slug, router])

  const noches = llegada && salida
    ? Math.max(0, Math.round((new Date(salida).getTime() - new Date(llegada).getTime()) / 86400000))
    : 0
  const chosen = (offers ?? []).filter(o => (sel[o.key] ?? 0) > 0).map(o => ({ o, qty: sel[o.key] }))
  const chosenUnits = chosen.map(c => ({ key: c.o.key, precio: c.o.precio, capacity: c.o.capacity, qty: c.qty, porOcupacion: c.o.porOcupacion }))
  const agrupado = modo === 'persona' || usaOcupacion(chosenUnits, modo)
  const tramoTxt = (x: { desde: number; hasta: number }) => x.desde === x.hasta ? t(x.hasta === 1 ? '{n} persona' : '{n} personas', { n: x.hasta }) : t('{a}–{b} personas', { a: x.desde, b: x.hasta })
  const porNoche = nightlyPrice(chosenUnits, huespedes, modo, suplemento, pago)
  const nSolas = suplemento > 0 ? soloRooms(chosenUnits, huespedes, modo) : 0
  const capSel = chosen.reduce((n, c) => n + c.qty * c.o.capacity, 0)
  const exChosen = extras.filter(x => (exSel[x.id] ?? 0) > 0).map(x => ({ x, qty: exSel[x.id], total: Math.round(extraTotal(x, pago, noches, exSel[x.id]) * 100) / 100 }))
  const totalExtras = exChosen.reduce((n, e) => n + e.total, 0)
  // El viajero paga solo alojamiento + extras; la comisión la asume la posada.
  const estadia = precioEstadia(porNoche, llegada, noches, ofertas)
  const faltaMin = noches > 0 ? minNochesFalla(llegada, noches, ofertas) : null
  const reglasNinos = ninosTexto(ofertas?.ninos, t, modo !== 'persona')
  const soloAdultos = !!posada?.politicas?.some((p: string) => /solo adultos/i.test(p))
  const total = Math.round(estadia.total + totalExtras)
  const unidadPrecio = modo === 'persona' ? t('por persona / noche') : t('por noche')
  const sinCupo = !!offers && offers.length > 0 && llegada && salida && offers.every(o => o.libres === 0)
  const faltaCupo = chosen.length > 0 && capSel < huespedes
  // La posada entera es excluyente: al elegirla se quitan las habitaciones sueltas, y al revés.
  const setQty = (k: string, q: number) => {
    setTouched(true)
    const entera = (offers ?? []).some(o => o.key === k && isEntera(o))
    setSel(s0 => {
      if (q > 0 && entera) return { [k]: 1 }
      const next = { ...s0, [k]: q }
      if (q > 0) for (const o of offers ?? []) if (isEntera(o)) delete next[o.key]
      return next
    })
  }


  const handleConfirmar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!posada || noches < 1) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          posadaId: posada.id,
          checkIn: llegada,
          checkOut: salida,
          nights: noches,
          totalPrice: total,
          rooms: chosen.map(c => ({ key: c.o.key, qty: c.qty })),
          extras: exChosen.map(e => ({ id: e.x.id, qty: e.qty })),
          guestCount: totalPers,
          ninos: edades,
          notes: notes || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(t(data.error || 'Error al crear la reserva')); setSubmitting(false); return }
      // Solo pasamos el id; la página de confirmación obtiene los detalles de forma segura.
      // El botón sigue ocupado hasta que cargue la página siguiente (sin parpadeo ni doble envío).
      router.push(`/reserva/confirmada?id=${data.id}`)
    } catch {
      setError(t('Error de red. Intenta de nuevo.'))
      setSubmitting(false)
    }
  }

  const isLoading = loadingPosada || authStatus === 'loading'

  if (isLoading) {
    return <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}>{t("Cargando…")}</div>
  }

  if (notFound || !posada) {
    return (
      <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C',gap:'1rem'}}>
        <p style={{fontSize:'1.1rem',fontWeight:700}}>{t("Posada no encontrada")}</p>
        <Link href="/buscar" style={{color:'#E67E22',textDecoration:'none'}}>{t("← Volver a búsqueda")}</Link>
      </div>
    )
  }

  if (!bookingsOpen) {
    return (
      <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'2rem 1.25rem',gap:'1rem'}}>
        <div style={{maxWidth:420,width:'100%'}}><PrivatePhaseNotice /></div>
        <Link href={`/posadas/${slug}`} style={{color:'#E67E22',textDecoration:'none',fontFamily:'var(--font-jakarta), sans-serif',fontWeight:700,fontSize:'0.9rem'}}>{t('← Volver a {name}', { name: posada.nombre })}</Link>
      </div>
    )
  }

  if (authStatus === 'unauthenticated') {
    return <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}>{t("Redirigiendo…")}</div>
  }

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--cream:#F5EFE0;--text:#1A2B4C;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *{margin:0;padding:0;box-sizing:border-box;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:#fff;color:var(--text);min-height:100vh;}
        .nav{position:sticky;top:var(--pp-h,0px);z-index:60;display:flex;align-items:center;justify-content:space-between;padding:1rem 2rem;background:rgba(253,251,247,0.92);backdrop-filter:blur(18px);border-bottom:1px solid var(--line);box-shadow:0 4px 20px rgba(26,43,76,0.05);}
        .logo{font-size:1.6rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .logo span{color:var(--cacao);}
        .nav-back{font-size:0.85rem;color:var(--muted);text-decoration:none;font-weight:500;transition:color 0.2s;}
        .nav-back:hover{color:var(--indigo);}
        .page{max-width:980px;margin:0 auto;padding:2.5rem 1.5rem 6rem;}
        .page-title{font-family:'Playfair Display',Georgia,serif;font-size:clamp(1.6rem,3.5vw,2.2rem);font-weight:700;letter-spacing:-0.02em;color:var(--indigo);margin-bottom:0.3rem;}
        .page-sub{font-size:0.88rem;color:var(--muted);margin-bottom:2.5rem;}
        .layout{display:grid;grid-template-columns:1fr 320px;gap:2.5rem;align-items:start;}
        @media(max-width:860px){.layout{grid-template-columns:1fr;}}
        .layout>*{min-width:0}
        .form-input{min-width:0;max-width:100%}
        .form-section{margin-bottom:2rem;}
        .section-label{font-size:0.74rem;letter-spacing:0;color:var(--cacao);font-weight:700;margin-bottom:1rem;display:flex;align-items:center;gap:0.5rem;}
        .section-label::before{content:'';width:0.9rem;height:2px;background:var(--cacao);border-radius:2px;}
        .form-group{margin-bottom:1.1rem;}
        .form-label{display:block;font-size:0.75rem;font-weight:600;color:var(--indigo);margin-bottom:0.4rem;}
        .form-label .req{color:var(--cacao);margin-left:2px;}
        .form-input{width:100%;padding:0.85rem 1rem;border:1.5px solid var(--line);border-radius:12px;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:0.9rem;color:var(--text);background:white;outline:none;transition:border-color 0.22s,box-shadow 0.22s;}
        .form-input:focus{border-color:var(--cacao);box-shadow:0 0 0 3px rgba(230,126,34,0.12);}
        .form-input::placeholder{color:rgba(26,43,76,0.25);}
        .form-row{display:grid;grid-template-columns:1fr 1fr;gap:1rem;}
        @media(max-width:500px){.form-row{grid-template-columns:1fr;}}
        .hab-guests{display:flex;align-items:center;justify-content:space-between;background:white;border:1.5px solid var(--line);border-radius:10px;padding:.7rem 1rem;margin-bottom:.9rem;font-weight:600;font-size:.9rem;}
        .stepper{display:flex;align-items:center;gap:.8rem;}
        .hab-edades{display:flex;flex-wrap:wrap;gap:.5rem .8rem;margin:-.4rem 0 .9rem}
        .hab-edades label{display:flex;flex-direction:column;gap:.2rem;font-size:.74rem;font-weight:700;color:var(--indigo)}
        .hab-edades select{border:1.5px solid var(--line);border-radius:8px;padding:.4rem .5rem;font:inherit;font-size:.85rem;background:#fff}
        .hab-reglas{font-size:.78rem;color:var(--muted);margin:-.4rem 0 .9rem;line-height:1.5}
        .stepper button{width:34px;height:34px;border-radius:50%;border:1.5px solid var(--line);background:white;font-size:1.1rem;cursor:pointer;color:var(--indigo);}
        .stepper button:disabled{opacity:.35;cursor:not-allowed;}
        .hab-list{display:flex;flex-direction:column;gap:.6rem;}
        .hab{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:.8rem;align-items:center;background:white;border:1.5px solid var(--line);border-radius:10px;padding:.85rem 1rem;transition:border-color .2s;}
        .hab.on{border-color:var(--cacao);background:rgba(230,126,34,0.04);}
        .hab-entera{border-style:dashed;}
        .hab-entera.on{border-style:solid;}
        .hab-entera-pick{display:inline-flex;align-items:center;gap:.45rem;font-weight:600;font-size:.88rem;color:var(--indigo);cursor:pointer;min-height:44px;padding:0 .4rem;}
        .hab-entera-pick input{width:18px;height:18px;accent-color:#C96510;cursor:pointer;}
        .hab.off{opacity:.55;}
        .hab-name{font-weight:700;font-size:.92rem;color:var(--indigo);}
        .hab-cap{font-size:.7rem;margin-left:.3rem;letter-spacing:-.1em;}
        .hab-meta{font-size:.75rem;color:var(--muted);margin-top:.15rem;}
        .hab-left{font-size:.72rem;color:#15803d;font-weight:600;margin-top:.25rem;}
        .hab-left.warn{color:#C2410C;}
        .hab.off .hab-left{color:var(--muted);}
        .hab-price{text-align:right;line-height:1.15;}
        .hab-price strong{display:block;font-size:1rem;color:var(--indigo);}
        .hab-price span{font-size:.68rem;color:var(--muted);}
        .hab-qty{padding:.5rem .4rem;border:1.5px solid var(--line);border-radius:10px;font-family:inherit;font-size:.85rem;background:white;color:var(--indigo);max-width:110px;}
        @media(max-width:520px){.hab{grid-template-columns:minmax(0,1fr) auto;}.hab-qty{grid-column:1/-1;max-width:none;width:100%;}}
        .ex-check{display:flex;align-items:center;gap:.35rem;font-size:.82rem;font-weight:600;color:var(--indigo);cursor:pointer;white-space:nowrap;}
        .ex-check input{width:18px;height:18px;accent-color:#E67E22;}
        .hab-empty{font-size:.85rem;color:var(--muted);font-style:italic;padding:.5rem 0;}
        .hab-status{margin-top:.8rem;font-size:.82rem;color:#15803d;font-weight:600;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;}
        .hab-status.bad{color:#B42318;}
        .hab-reset{background:none;border:none;color:var(--cacao);font-weight:700;cursor:pointer;font-family:inherit;font-size:.78rem;text-decoration:underline;}
        .pay-info{background:white;border:1.5px solid var(--line);border-radius:10px;padding:.9rem 1rem;margin-bottom:1.25rem;}
        .pay-chips{display:flex;flex-wrap:wrap;gap:.4rem;margin-bottom:.5rem;}
        .pay-chips span{font-size:.75rem;font-weight:700;background:rgba(26,43,76,.05);border-radius:999px;padding:.3rem .65rem;color:var(--indigo);}
        .pay-info p{font-size:.78rem;color:var(--muted);line-height:1.5;}
        hr{border:none;border-top:1px solid var(--line);margin:1.75rem 0;}
        .btn-confirmar{width:100%;padding:1.15rem;background:linear-gradient(135deg,var(--cacao),var(--cacao-dark));color:white;font-size:0.95rem;font-weight:700;border:none;border-radius:8px;cursor:pointer;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;box-shadow:none;transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;letter-spacing:0.01em;}
        @media(hover:hover) and (pointer:fine){ .btn-confirmar:hover:not(:disabled){transform:translateY(-1px);box-shadow:none;filter:brightness(1.05);} }
        .btn-confirmar:disabled{opacity:0.4;cursor:not-allowed;transform:none;box-shadow:none;}
        .btn-confirmar[aria-busy="true"]{opacity:1;cursor:progress;}
        .nota{font-size:0.74rem;color:var(--muted);text-align:center;margin-top:0.75rem;line-height:1.6;}
        .error-banner{background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.25);border-radius:10px;padding:0.75rem 1rem;font-size:0.84rem;color:#dc2626;margin-bottom:1.25rem;}
        .guest-info{display:flex;align-items:center;gap:0.5rem;font-size:0.83rem;color:var(--muted);padding:0.65rem 1rem;background:rgba(26,43,76,0.03);border-radius:10px;margin-bottom:1.25rem;}
        .guest-avatar{width:28px;height:28px;border-radius:50%;background:var(--cacao);color:white;display:flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:700;flex-shrink:0;}
        .resumen{position:sticky;top:calc(var(--pp-h,0px) + 5.5rem);background:white;border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:0 8px 32px rgba(26,43,76,0.10);}
        .resumen-img-wrap{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;}
        .resumen-img{width:100%;height:100%;object-fit:cover;display:block;}
        .resumen-body{padding:1.25rem;}
        .resumen-nombre{font-size:1rem;font-weight:800;letter-spacing:-0.03em;color:var(--indigo);margin-bottom:0.2rem;}
        .resumen-dest{font-size:0.78rem;color:var(--muted);margin-bottom:1rem;}
        .resumen-hr{height:1px;background:var(--line);margin:0.9rem 0;}
        .resumen-linea{display:flex;justify-content:space-between;font-size:0.82rem;color:var(--muted);margin-bottom:0.4rem;}
        .resumen-total{display:flex;justify-content:space-between;font-size:1rem;font-weight:800;color:var(--indigo);border-top:1px solid var(--line);padding-top:0.75rem;margin-top:0.5rem;}
        .resumen-no-fechas{font-size:0.82rem;color:var(--muted);text-align:center;padding:0.75rem 0;font-style:italic;}
        .resumen-rating{font-size:0.78rem;color:var(--muted);}
        .resumen-rating strong{color:var(--cacao);}
        .trust-row{display:flex;align-items:center;gap:0.4rem;font-size:0.72rem;color:var(--muted);margin-top:0.75rem;}
        .trust-row svg{flex-shrink:0;opacity:0.5;}

        /* Aspecto limpio: fondo blanco, títulos grandes y líneas finas. */
        :where(.page) *{border-radius:0}
        .nav{height:68px;padding:0 2rem;background:#fff;box-shadow:none;border-bottom:1px solid #E7E5E0;backdrop-filter:none}
        .logo{font-size:1.35rem}
        .page{max-width:1080px;padding-top:2.5rem}
        .page-title{font-family:inherit;font-size:2rem;letter-spacing:-.03em;line-height:1.15}
        .page-sub{font-size:1rem;margin-top:.5rem}
        .layout{grid-template-columns:minmax(0,1fr) 380px;gap:5rem}
        .section-label{font-size:1.35rem;font-weight:700;letter-spacing:-.02em;color:var(--indigo);margin-bottom:1.1rem}
        .section-label::before{display:none}
        hr{border-top-color:#E7E5E0;margin:2rem 0}
        .form-label{font-size:.92rem}
        .form-input{border:1px solid #B9BFCA;font-size:1rem;padding:.95rem 1rem}
        .guest-info{background:none;padding:0;font-size:.95rem;margin-bottom:2rem}.guest-info span{min-width:0;overflow-wrap:anywhere}
        .hab-guests{border:none;border-bottom:1px solid #E7E5E0;padding:.9rem 0;margin:0;font-size:1rem}
        .hab-guests small{display:block;font-size:.88rem}
        .stepper button{border:1px solid #98A2B3;border-radius:50% !important;width:36px;height:36px}
        .stepper strong{min-width:1.2rem;text-align:center}
        .hab-edades,.hab-reglas{margin:1rem 0 0;font-size:.92rem}
        .hab-edades label{font-size:.88rem}.hab-edades select{font-size:1rem;padding:.6rem}
        .hab-list{gap:.8rem;margin-top:1.25rem}
        .hab{border:1px solid #D8DBE2;border-radius:14px;padding:1.15rem 1.2rem;gap:1.1rem}
        .hab.on{border-color:var(--indigo);background:#fff;box-shadow:inset 0 0 0 1px var(--indigo)}
        .hab-name{font-size:1.05rem}
        .hab-meta,.hab-left{font-size:.9rem;line-height:1.45}
        .hab-left{color:var(--muted);font-weight:500}.hab-left.warn{color:#B54708;font-weight:600}
        .hab-price strong{font-size:1.15rem}.hab-price span{font-size:.85rem}
        .hab-qty{border:1px solid #98A2B3;font-size:1rem;padding:.7rem .6rem}
        .hab-status{font-size:.95rem;color:#05603A}.hab-reset{font-size:.92rem;color:var(--indigo)}
        .ex-check{font-size:.95rem}
        .pay-info{border:none;padding:0}
        .pay-chips span{font-size:.9rem;font-weight:600;background:#fff;border:1px solid #D8DBE2;border-radius:999px;padding:.45rem .85rem}
        .pay-info p{font-size:.95rem;margin-top:.9rem}
        .btn-confirmar{background:var(--cacao);font-size:1rem;min-height:54px;padding:1rem}
        .nota{font-size:.9rem;text-align:left}
        .trust-row{display:none}
        .total-movil{display:none}
        .resumen{top:calc(var(--pp-h,0px) + 6rem);border:1px solid #E7E5E0;border-radius:16px;box-shadow:none;padding:1.5rem}
        .resumen-img-wrap{aspect-ratio:3/2;border-radius:12px}
        .resumen-body{padding:1.1rem 0 0}
        .resumen-nombre{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:1.3rem;font-weight:700;letter-spacing:-.02em;line-height:1.25}
        .resumen-dest{font-size:.95rem;margin-bottom:.2rem}.resumen-rating{font-size:.95rem}
        .resumen-hr{background:#E7E5E0;margin:1.1rem 0}
        .resumen-linea{font-size:.95rem;gap:1rem;margin-bottom:.6rem;line-height:1.45}
        .resumen-total{font-size:1.1rem;padding-top:1rem;margin-top:.9rem;border-top-color:#E7E5E0}
        .resumen-no-fechas{font-size:.95rem;font-style:normal;text-align:left}
        @media(max-width:860px){
          .layout{grid-template-columns:1fr;gap:1rem}
          .page{padding:1.75rem 1.25rem 8rem}
          .total-movil{display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid #E7E5E0;padding:1.1rem 0;font-size:1rem}
          .total-movil strong{font-size:1.35rem}
        }

        /* Pulsación: el botón se hunde un poco (gana al hover que lo levanta). */
        .btn-confirmar:not(:disabled):active{transform:scale(0.97);}
      `}</style>
      <nav className="nav">
        <Link href="/" className="logo">RESER<span>-VE</span></Link>
        <div style={{display:'flex',alignItems:'center',gap:'1.5rem'}}>
          <Link href={`/posadas/${slug}`} className="nav-back">{t("← Volver")}</Link>
        </div>
      </nav>

      <div className="page">
        <div className="page-title">{t("Completa tu reserva")}</div>
        <div className="page-sub">{t("Revisa los detalles y confirma. El posadero aceptará en 24h.")}</div>

        <form onSubmit={handleConfirmar}>
          <div className="layout">
            <div>

              {session?.user && (
                <div className="guest-info">
                  <div className="guest-avatar">{session.user.name?.charAt(0).toUpperCase()}</div>
                  <span>{t('Reservando como')} <strong>{session.user.name}</strong> · {session.user.email}</span>
                </div>
              )}

              <div className="form-section">
                <div className="section-label">{t("Fechas de estancia")}</div>
                <div className="form-row">
                  <div className="form-group" style={{marginBottom:0}}>
                    <label className="form-label">{t('Llegada')} <span className="req">*</span></label>
                    <DateInput className="form-input" value={llegada} onChange={setLlegada} required min={new Date().toISOString().split('T')[0]} aria-label={t('Llegada')} />
                  </div>
                  <div className="form-group" style={{marginBottom:0}}>
                    <label className="form-label">{t('Salida')} <span className="req">*</span></label>
                    <DateInput className="form-input" value={salida} onChange={setSalida} required min={llegada || new Date().toISOString().split('T')[0]} aria-label={t('Salida')} />
                  </div>
                </div>
              </div>

              <hr />

              <div className="form-section">
                <div className="section-label">{t("Huéspedes y habitaciones")}</div>
                <div className="hab-guests">
                  <span>{t('Adultos')}</span>
                  <div className="stepper">
                    <button type="button" onClick={() => { setTouched(false); setAdultos(h => Math.max(1, h - 1)) }} disabled={adultos <= 1} aria-label="-">−</button>
                    <strong>{adultos}</strong>
                    <button type="button" onClick={() => { setTouched(false); setAdultos(h => h + 1) }} disabled={huespedes >= (posada.capacidad || 50)} aria-label="+">+</button>
                  </div>
                </div>
                {!soloAdultos && <div className="hab-guests">
                  <span>{t('Niños')} <small style={{ fontWeight: 500, color: 'var(--muted)' }}>{t('0 a 17 años')}</small></span>
                  <div className="stepper">
                    <button type="button" onClick={() => { setTouched(false); setEdades(a => a.slice(0, -1)) }} disabled={edades.length === 0} aria-label="-">−</button>
                    <strong>{edades.length}</strong>
                    <button type="button" onClick={() => { setTouched(false); setEdades(a => [...a, 5]) }} disabled={edades.length >= 8 || huespedes >= (posada.capacidad || 50)} aria-label="+">+</button>
                  </div>
                </div>}
                {edades.length > 0 && (
                  <div className="hab-edades">
                    {edades.map((e, i) => (
                      <label key={i}>{t('Niño {n}', { n: i + 1 })}
                        <select value={e} onChange={ev => { setTouched(false); setEdades(a => a.map((x, j) => j === i ? Number(ev.target.value) : x)) }}>
                          {Array.from({ length: 18 }, (_, a) => <option key={a} value={a}>{a === 0 ? t('menos de 1 año') : t(a === 1 ? '{n} año' : '{n} años', { n: a })}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                {reglasNinos.length > 0 && <div className="hab-reglas">{reglasNinos.join(' · ')}</div>}
                {faltaMin && <div className="hab-reglas" style={{ color: '#B42318', fontWeight: 700 }}>{t('En {x} la estadía mínima es de {n} noches.', { x: faltaMin.nombre, n: faltaMin.min })}</div>}
                {!offers ? <div className="hab-empty">{t('Cargando…')}</div> : offers.length === 0 ? (
                  <div className="hab-empty">{t('Esta posada aún no tiene habitaciones cargadas.')}</div>
                ) : (
                  <div className="hab-list">
                    {offers.map(o => {
                      const q = sel[o.key] ?? 0
                      if (isEntera(o)) return (
                        <div key={o.key} className={`hab hab-entera${q > 0 ? ' on' : ''}${o.libres === 0 ? ' off' : ''}`}>
                          <div className="hab-info">
                            <div className="hab-name">{t('Posada entera')}</div>
                            <div className="hab-meta">{t('Todas las habitaciones, solo para tu grupo · hasta {n} personas', { n: o.capacity })}</div>
                            <div className="hab-left">{o.libres === 0 ? t('No disponible entera en tus fechas') : t('Disponible entera en tus fechas')}</div>
                          </div>
                          <div className="hab-price"><strong>${o.precio}</strong><span>{t('por noche')}</span></div>
                          <label className="hab-entera-pick">
                            <input type="checkbox" checked={q > 0} disabled={o.libres === 0} onChange={e => setQty(o.key, e.target.checked ? 1 : 0)} />
                            {t('Elegir')}
                          </label>
                        </div>
                      )
                      return (
                        <div key={o.key} className={`hab${q > 0 ? ' on' : ''}${o.libres === 0 ? ' off' : ''}`}>
                          <div className="hab-info">
                            <div className="hab-name">{t(o.label)} </div>
                            <div className="hab-meta">{t(o.capacity === 1 ? 'Para {n} persona' : 'Para {n} personas', { n: o.capacity })}{o.camas ? ` · ${t(o.camas)}` : ''}</div>
                            {tramosOcupacion(o.precio, o.capacity, o.porOcupacion).length > 0 && <div className="hab-meta">{tramosOcupacion(o.precio, o.capacity, o.porOcupacion).map(x => `${tramoTxt(x)}: $${x.precio}`).join(' · ')}</div>}
                            <div className={`hab-left${o.libres > 0 && o.libres <= 2 ? ' warn' : ''}`}>
                              {o.libres === 0 ? t('No disponible en tus fechas') : o.libres === 1 ? t('¡Solo queda 1!') : t('{n} disponibles', { n: o.libres })}
                            </div>
                          </div>
                          <div className="hab-price">{o.porOcupacion ? <span>{t('desde')}</span> : null}<strong>${precioMinimo(o)}</strong><span>{unidadPrecio}</span></div>
                          <select className="hab-qty" value={q} disabled={o.libres === 0} onChange={e => setQty(o.key, Number(e.target.value))} aria-label={t('Cantidad')}>
                            {Array.from({ length: o.libres + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? '0' : o.porOcupacion ? String(n) : `${n} · $${n * o.precio}`}</option>)}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                )}
                {offers && offers.length > 0 && (
                  <div className={`hab-status${faltaCupo ? ' bad' : ''}`}>
                    {sinCupo ? t('No quedan habitaciones en esas fechas. Prueba con otras.')
                      : chosen.length === 0 ? t('Elige al menos una habitación.')
                      : faltaCupo ? t('Las habitaciones elegidas son para {c} personas y son {g} huéspedes: agrega otra.', { c: capSel, g: huespedes })
                      : `✓ ${chosen.map(c => `${c.qty} × ${t(c.o.label)}`).join(' + ')} · ${t(capSel === 1 ? 'para {n} persona' : 'para {n} personas', { n: capSel })}`}
                    {touched && <button type="button" className="hab-reset" onClick={() => setTouched(false)}>{t('Usar la opción más económica')}</button>}
                  </div>
                )}
              </div>

              {extras.length > 0 && (<>
              <hr />
              <div className="form-section">
                <div className="section-label">{t('Servicios adicionales')}</div>
                <div className="hab-list">
                  {extras.map(x => {
                    const q = exSel[x.id] ?? 0
                    return (
                      <div key={x.id} className={`hab${q > 0 ? ' on' : ''}`}>
                        <div className="hab-info">
                          <div className="hab-name">{x.nombre}</div>
                          <div className="hab-meta">${x.precio} {t(extraUnidad(x.unidad).label)}{x.desc ? ` · ${x.desc}` : ''}</div>
                          {q > 0 && noches > 0 && <div className="hab-left">+ ${Math.round(extraTotal(x, pago, noches, q) * 100) / 100} {t('en total')}</div>}
                        </div>
                        <span />
                        {x.unidad === 'unidad' ? (
                          <select className="hab-qty" value={q} onChange={e => setExSel(s0 => ({ ...s0, [x.id]: Number(e.target.value) }))} aria-label={t('Cantidad')}>
                            {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                          </select>
                        ) : (
                          <label className="ex-check"><input type="checkbox" checked={q > 0} onChange={e => setExSel(s0 => ({ ...s0, [x.id]: e.target.checked ? 1 : 0 }))} /> {t('Añadir')}</label>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
              </>)}

              <hr />

              <div className="form-section">
                <div className="section-label">{t("Notas para el posadero (opcional)")}</div>
                <div className="form-group">
                  <textarea
                    className="form-input"
                    placeholder={t('Hora de llegada estimada, peticiones especiales, alergias…')}
                    rows={3}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={{resize:'vertical'}}
                  />
                </div>
              </div>

              <hr />

              <div className="form-section">
                <div className="section-label">{t("Cómo pagas")}</div>
                <div className="pay-info">
                  <div className="pay-chips">{PAGO_PUBLICO.map(m => <span key={m}>{t(m)}</span>)}</div>
                  <p>{t('Pagas una sola vez a RESER-VE, cuando la posada acepte tu solicitud. En bolívares, a la tasa Binance del momento.')}</p>
                </div>
                {fechasOcupadas && (
                  <div className="error-banner" style={{ marginBottom: '1rem' }}>
                    {t("Esas fechas no están disponibles para esta posada. Por favor elige otras.")}
                  </div>
                )}
                {error && <div className="error-banner ui-appear" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
                {noches > 0 && chosen.length > 0 && <div className="total-movil"><span>{t('Total')} · {t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })}</span><strong>${promo ? Math.round((total - welcomeDiscount(total)) * 100) / 100 : total}</strong></div>}
                <button type="submit" className="btn-confirmar" aria-busy={submitting} disabled={!llegada || !salida || noches < 1 || submitting || !!fechasOcupadas || chosen.length === 0 || faltaCupo || !!faltaMin}>
                  {submitting
                    ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}><span className="btn-spinner" aria-hidden="true" />{t('Enviando solicitud…')}</span>
                    : t('Enviar solicitud')}
                </button>
                {llegada && noches > 0 && posada && cancelSummary(posada.politicas, llegada, t, lang) && <p className="nota" style={{ color: '#067647', fontWeight: 600 }}>{cancelSummary(posada.politicas, llegada, t, lang)}</p>}
                <p className="nota">
                  {t('Ahora no pagas nada. La posada tiene 24 horas para aceptar.')}<br />{t('Cuando acepte, tendrás hasta 12 horas para pagar y asegurar tu reserva.')}
                </p>
                <div className="trust-row">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  {t("Tu reserva queda registrada y protegida en RESER-VE")}
                </div>
              </div>
            </div>

            <div>
              <div className="resumen">
                <div className="resumen-img-wrap">
                  {posada.imgs[0] && <img src={posada.imgs[0]} alt={posada.nombre} className="resumen-img" />}
                </div>
                <div className="resumen-body">
                  <div className="resumen-nombre">{posada.nombre}</div>
                  <div className="resumen-dest">{posada.destino} · {t(posada.tipo)}</div>
                  {posada.reviews > 0 && <div className="resumen-rating"><strong>★ {posada.rating}</strong> · {t('{n} reseñas', { n: posada.reviews })}</div>}
                  {noches > 0 ? (
                    <>
                      <div className="resumen-hr" />
                      <div className="resumen-linea" style={{ fontWeight: 600, color: 'var(--indigo)' }}><span>{rango(llegada, salida, lang)}</span><span>{t(noches>1?'{n} noches':'{n} noche', { n: noches })}</span></div>
                      {chosen.map(c => (
                        <div className="resumen-linea" key={c.o.key}><span>{c.qty} × {t(c.o.label)}{agrupado ? '' : ` · $${c.o.precio} × ${t(noches>1?'{n} noches':'{n} noche', { n: noches })}`}</span><span>{agrupado ? '' : `$${c.qty * c.o.precio * noches}`}</span></div>
                      ))}
                      {agrupado && chosen.length > 0 && <div className="resumen-linea"><span>{t('Alojamiento')} · ${porNoche} × {t(noches>1?'{n} noches':'{n} noche', { n: noches })}</span><span>${porNoche * noches}</span></div>}
                      {noches > 0 && nSolas > 0 && <div className="resumen-linea"><span>{t('Incluye suplemento por viajar solo: {n} × ${s} × {x}', { n: nSolas, s: suplemento, x: t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches }) })}</span><span>${nSolas * suplemento * noches}</span></div>}
                      {noches > 0 && estadia.temporadas.map(x => <div className="resumen-linea" key={x.nombre + x.pct} style={{ color: x.monto > 0 ? '#B54708' : '#067647', fontWeight: 700 }}><span>{temporadaLabel(x, t)}</span><span>{x.monto > 0 ? '+' : '−'}${Math.abs(x.monto)}</span></div>)}
                      {noches > 0 && estadia.descuentos.map(d => <div className="resumen-linea" key={d.tipo} style={{ color: '#067647', fontWeight: 700 }}><span>{descuentoLabel(d, t)}</span><span>−${d.monto}</span></div>)}
                      {exChosen.map(e => <div className="resumen-linea" key={e.x.id}><span>{e.x.nombre}{e.x.unidad === 'unidad' ? ` × ${e.qty}` : ''}</span><span>${e.total}</span></div>)}
                      <div className="resumen-linea"><span>{edades.length ? `${t(adultos === 1 ? '{n} adulto' : '{n} adultos', { n: adultos })} · ${t(edades.length === 1 ? '{n} niño' : '{n} niños', { n: edades.length })}` : t('{n} huéspedes', { n: totalPers })}</span><span /></div>
                      {promo && total > 0 && <div className="resumen-linea" style={{ color: '#067647', fontWeight: 700 }}><span>{t('Descuento de bienvenida ({p}%)', { p: 5 })}</span><span>−${welcomeDiscount(total)}</span></div>}
                      <div className="resumen-total"><span>{t("Total")}</span><span>${promo ? Math.round((total - welcomeDiscount(total)) * 100) / 100 : total}</span></div>
                    </>
                  ) : (
                    <>
                      <div className="resumen-hr" />
                      <div className="resumen-no-fechas">{t("Selecciona fechas para ver el total")}</div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </>
  )
}

export default function ReservarPage() {
  return (
    <Suspense fallback={<div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}><LoadingText /></div>}>
      <ReservarContent />
    </Suspense>
  )
}

function LoadingText() { return <>{useT()('Cargando…')}</> }
