'use client'

import { useState, useRef, useEffect } from 'react'
import DateInput from '@/components/DateInput'
import Link from 'next/link'
import { useRouter, useParams } from 'next/navigation'
import { type Posada } from '@/lib/data'
import NavUser from '@/components/NavUser'
import Avatar from '@/components/Avatar'
import FotoVisor from '@/components/FotoVisor'
import { cancelSummary } from '@/lib/cancellation'
import { useBookingsOpen, PrivatePhaseNotice } from '@/components/PrivatePhase'
import FavoriteButton from '@/components/FavoriteButton'
import { SITE_URL } from '@/lib/constants'
import { ratingText } from '@/lib/rating'
import { PAGO_PUBLICO } from '@/lib/payments-client'
import { isEntera, extraUnidad, nightlyPrice, precioMinimo, soloRooms, suggest, tramosOcupacion, usaOcupacion, type Extra, type PrecioModo, type RoomOffer } from '@/lib/room-types'
import { useLang } from '@/components/LangProvider'
import MapaFicha from '@/components/MapaFicha'
import { useWelcomePromo } from '@/components/useWelcomePromo'
import PoliticasFicha from '@/components/PoliticasFicha'
import { descuentoLabel, hasOfertas, minNochesFalla, ninosTexto, ofertasTexto, pesoPago, plazas, precioEstadia, temporadaLabel, temporadasTexto, type Ofertas } from '@/lib/ofertas'
import FotoPosada from '@/components/FotoPosada'

// Convierte la respuesta de /api/posadas/[slug] (campos planos de la BD) a la forma Posada.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toPosada(data: any): Posada {
  return {
    ...data,
    tags: data.tags ?? [],
    servicios: data.servicios ?? [],
    politicas: data.politicas ?? [],
    imgs: data.imgs ?? [],
    metodoPago: data.metodoPago ?? [],
    host: { nombre: data.hostNombre ?? data.host?.nombre ?? '', desde: data.hostDesde ?? data.host?.desde ?? '', idiomas: data.hostIdiomas ?? data.host?.idiomas ?? [], foto: data.hostFoto ?? data.host?.foto ?? null },
    reseñas: data.reseñas ?? [],
  }
}

// `initial` llega renderizado desde el servidor para posadas activas: la ficha se ve al instante.
// Sin él (posada no activa que previsualiza su dueño o un admin) se pide a la API como antes.
export default function FichaPosada({ initial = null }: { initial?: Record<string, unknown> | null }) {
  const promo = useWelcomePromo()
  const rawParams = useParams<{ slug: string }>()
  const slug = rawParams?.slug ?? ''
  const router = useRouter()
  const { t, lang } = useLang()
  const bookingsOpen = useBookingsOpen()

  const [posada, setPosada] = useState<Posada | null>(() => initial ? toPosada(initial) : null)
  const [loading, setLoading] = useState(!initial)
  const [notFound, setNotFound] = useState(false)
  const [imgActiva, setImgActiva] = useState(0)
  const [lightbox, setLightbox] = useState<number | null>(null)
  // El visor se cierra solo si el clic empezó en el fondo, no en una flecha o en la foto.
  const fondoPulsado = useRef(false)
  const [fechaEntrada, setFechaEntrada] = useState('')
  const [fechaSalida, setFechaSalida] = useState('')
  const [adultos, setAdultos] = useState(2)
  // Edad de cada niño (el precio puede depender de ella).
  const [edades, setEdades] = useState<number[]>([])
  const [contactando, setContactando] = useState(false)
  const [offers, setOffers] = useState<RoomOffer[] | null>(null)
  const [modo, setModo] = useState<PrecioModo>('habitacion')
  const [suplemento, setSuplemento] = useState(0)
  const [extras, setExtras] = useState<Extra[]>([])
  const [ofertas, setOfertas] = useState<Ofertas | null>(null)

  // Tipos de habitación (con disponibilidad si hay fechas).
  useEffect(() => {
    if (!slug) return
    const q = fechaEntrada && fechaSalida && fechaSalida > fechaEntrada ? `?checkIn=${fechaEntrada}&checkOut=${fechaSalida}` : ''
    let off = false
    fetch(`/api/posadas/${slug}/rooms${q}`).then(r => r.ok ? r.json() : null).then(d => { if (!off && Array.isArray(d?.types)) { setOffers(d.types); setModo(d.modo === 'persona' ? 'persona' : 'habitacion'); setSuplemento(Number(d.suplemento) || 0); setExtras(d.extras ?? []); setOfertas(d.ofertas ?? null) } }).catch(() => {})
    return () => { off = true }
  }, [slug, fechaEntrada, fechaSalida])

  useEffect(() => {
    if (!slug || initial) return
    fetch(`/api/posadas/${slug}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data || data.error) { setNotFound(true); return }
        setPosada(toPosada(data))
      })
      .finally(() => setLoading(false))
  }, [slug, initial])

  useEffect(() => {
    if (lightbox === null) return
    function onKey(e: KeyboardEvent) {
      if (!posada) return
      if (e.key === 'Escape') setLightbox(null)
      if (e.key === 'ArrowRight') setLightbox(i => i !== null ? (i + 1) % posada!.imgs.length : null)
      if (e.key === 'ArrowLeft') setLightbox(i => i !== null ? (i - 1 + posada!.imgs.length) % posada!.imgs.length : null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, posada])

  if (!rawParams) return null

  if (loading) {
    return <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}>{t("Cargando…")}</div>
  }

  if (notFound || !posada) {
    return (
      <div style={{minHeight:'100vh',background:'#FDFBF7',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C',gap:'1rem'}}>
        <p style={{fontSize:'1.2rem',fontWeight:700}}>{t("Posada no encontrada")}</p>
        <Link href="/buscar" style={{color:'#E67E22',textDecoration:'none',fontSize:'0.9rem'}}>{t("← Volver a búsqueda")}</Link>
      </div>
    )
  }

  const noches = fechaEntrada && fechaSalida
    ? Math.max(0, Math.round((new Date(fechaSalida).getTime() - new Date(fechaEntrada).getTime()) / 86400000))
    : 0

  // Plazas: personas que ocupan cama (los bebés que duermen con los padres no cuentan, si la posada lo dice).
  const totalPers = adultos + edades.length
  const huespedes = plazas(adultos, edades, ofertas?.ninos)
  const pago = pesoPago(adultos, edades, ofertas?.ninos)
  const reglasNinos = ninosTexto(ofertas?.ninos, t, modo !== 'persona')
  // «Solo adultos» en las normas: no se ofrecen niños.
  const soloAdultos = posada.politicas.some(p => /solo adultos/i.test(p))
  const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
  const fechasMal = !!fechaEntrada && !!fechaSalida && fechaSalida <= fechaEntrada
  const fechaPasada = !!fechaEntrada && fechaEntrada < hoy
  const temps = temporadasTexto(ofertas, t)
  const faltaMin = noches > 0 ? minNochesFalla(fechaEntrada, noches, ofertas) : null
  const combo = offers && offers.length ? suggest(offers, huespedes, modo) : null
  const comboLines = combo ? (offers ?? []).filter(o => combo[o.key]).map(o => ({ o, qty: combo[o.key] })) : []
  const comboChosen = comboLines.map(c => ({ key: c.o.key, precio: c.o.precio, capacity: c.o.capacity, qty: c.qty, porOcupacion: c.o.porOcupacion }))
  // Precio por ocupación: el total depende de cuántos van, así que se muestra junto (como por persona).
  const agrupado = modo === 'persona' || usaOcupacion(comboChosen, modo)
  const tramoTxt = (x: { desde: number; hasta: number }) => x.desde === x.hasta ? t(x.hasta === 1 ? '{n} persona' : '{n} personas', { n: x.hasta }) : t('{a}–{b} personas', { a: x.desde, b: x.hasta })
  const porNoche = nightlyPrice(comboChosen, huespedes, modo, suplemento, pago)
  // Habitaciones para 2+ que ocupa 1 sola persona: llevan el suplemento individual de la posada.
  const nSolas = suplemento > 0 ? soloRooms(comboChosen, huespedes, modo) : 0
  const unidadPrecio = modo === 'persona' ? t('por persona / noche') : t('por noche')
  const nRooms = comboLines.reduce((n, c) => n + c.qty, 0)
  // "Desde": el precio más bajo de una habitación (la posada entera no cuenta).
  const roomOnly = (offers ?? []).filter(o => !isEntera(o))
  const desde = roomOnly.length ? Math.min(...roomOnly.map(o => precioMinimo(o))) : null
  // Con fechas y huéspedes: precio total de la estadía (como Airbnb/Booking), con el 5% si le toca.
  const conTotal = noches > 0 && porNoche > 0 && !fechaPasada
  const estadia = conTotal ? precioEstadia(porNoche, fechaEntrada, noches, ofertas) : null
  // Igual que el servidor: el total de la estadía se redondea a dólares enteros.
  const subtotal = estadia ? Math.round(estadia.total) : 0
  const dtoBienvenida = conTotal && promo?.eligible ? Math.round(subtotal * promo.pct) / 100 : 0
  const total = Math.round((subtotal - dtoBienvenida) * 100) / 100
  const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`

  const handleReservar = () => {
    const qs = new URLSearchParams()
    if (fechaEntrada) qs.set('llegada', fechaEntrada)
    if (fechaSalida) qs.set('salida', fechaSalida)
    qs.set('huespedes', String(totalPers))
    if (edades.length) qs.set('ninos', edades.join(','))
    router.push(`/reservar/${slug}?${qs.toString()}`)
  }

  const contactarPosadero = async () => {
    const id = (posada as any).id
    if (!id || contactando) return
    setContactando(true)
    try {
      const res = await fetch('/api/conversations/with-host', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ posadaId: id }),
      })
      if (res.status === 401) { router.push(`/login?callbackUrl=/posadas/${slug}`); return }
      const data = await res.json()
      if (res.ok && data.id) router.push(`/mensajes/${data.id}`)
    } catch { /* noop */ } finally { setContactando(false) }
  }

  const isDemo = !!posada.isDemo
  const isSuperhost = !isDemo && posada.reviews >= 5 && posada.rating >= 4.8

  const renderStars = (rating: number) => {
    return Array.from({length: 5}, (_, i) => (
      <span key={i} style={{color: i < rating ? 'var(--cacao)' : 'rgba(26,43,76,0.15)', fontSize:'1rem'}}>★</span>
    ))
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'LodgingBusiness',
          name: posada.nombre,
          description: posada.descripcion,
          image: posada.imgs?.map(i => i.startsWith('http') ? i : `${SITE_URL}${i}`),
          address: { '@type': 'PostalAddress', addressLocality: posada.destino, addressCountry: 'VE' },
          geo: { '@type': 'GeoCoordinates', latitude: posada.lat, longitude: posada.lng },
          priceRange: `$${posada.precio}`,
          ...(posada.reviews > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: posada.rating, reviewCount: posada.reviews } } : {}),
        }) }}
      />
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,700&family=Inter:wght@300;400;500;600;700;800&display=swap');
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--cream:#F5EFE0;--text:#1A2B4C;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *{margin:0;padding:0;box-sizing:border-box;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:radial-gradient(circle at top left,rgba(230,126,34,0.05) 0%,transparent 30%),linear-gradient(180deg,#fffefb 0%,var(--sand) 100%);color:var(--text);}
        .grain{position:fixed;inset:0;pointer-events:none;z-index:100;opacity:0.018;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");}
        .nav{position:sticky;top:var(--pp-h,0px);z-index:60;display:flex;align-items:center;justify-content:space-between;padding:1rem 2rem;background:rgba(253,251,247,0.92);backdrop-filter:blur(18px);border-bottom:1px solid var(--line);box-shadow:0 4px 20px rgba(26,43,76,0.05);}
        .logo{font-size:1.6rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .logo span{color:var(--cacao);}
        .nav-back{font-size:0.85rem;color:var(--muted);text-decoration:none;font-weight:500;display:flex;align-items:center;gap:0.4rem;transition:color 0.2s;}
        .nav-back:hover{color:var(--indigo);}
        .page{max-width:1100px;margin:0 auto;padding:2rem 1.5rem 6rem;}
        .breadcrumb{font-size:0.8rem;color:var(--muted);margin-bottom:1.5rem;display:flex;align-items:center;gap:0.5rem;}
        .breadcrumb a{color:var(--muted);text-decoration:none;transition:color 0.2s;}
        .breadcrumb a:hover{color:var(--indigo);}
        .breadcrumb span{color:var(--cacao);font-weight:600;}

        /* GALERÍA — cuadrícula: una grande + hasta 4 pequeñas (como Airbnb) */
        .gallery{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:1fr 1fr;gap:6px;height:420px;border-radius:10px;overflow:hidden;margin-bottom:1.75rem;position:relative;}
        .gallery.n1{grid-template-columns:1fr;grid-template-rows:1fr;}
        .gallery.n2{grid-template-columns:2fr 1fr;grid-template-rows:1fr;}
        .gallery.n3{grid-template-columns:2fr 1fr;}
        .gallery.n4{grid-template-columns:2fr 1fr 1fr;}
        .g-cell{overflow:hidden;cursor:zoom-in;background:#eee;border-radius:0;}
        .g-cell img{width:100%;height:100%;object-fit:cover;display:block;transition:filter .2s;}
        .g-cell:hover img{filter:brightness(.92);}
        .g-cell.main{grid-row:1/-1;}
        .gallery.n4 .g-cell:nth-child(4){grid-column:2/4;}
        .g-all{position:absolute;right:12px;bottom:12px;background:#fff;color:var(--indigo);border:1px solid rgba(0,0,0,.15) !important;border-radius:8px !important;padding:.45rem .8rem;font:600 .8rem var(--font-jakarta),'Plus Jakarta Sans',sans-serif;cursor:pointer;}
        @media(max-width:768px){
          .gallery,.gallery.n2,.gallery.n3,.gallery.n4{grid-template-columns:1fr;grid-template-rows:1fr;height:250px;}
          .g-cell:not(.main){display:none;}
        }

        /* LIGHTBOX */
        .lb-overlay{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,0.94);display:flex;align-items:center;justify-content:center;animation:lb-in 0.18s ease;}
        @keyframes lb-in{from{opacity:0}to{opacity:1}}
        .lb-img{max-width:90vw;max-height:88vh;object-fit:contain;border-radius:8px;box-shadow:0 30px 80px rgba(0,0,0,0.6);}
        .lb-close{position:fixed;top:1.25rem;right:1.5rem;background:rgba(255,255,255,0.12);border:none;color:white;width:40px;height:40px;border-radius:50%;font-size:1.1rem;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background 0.15s;z-index:1000;}
        .lb-close:hover{background:rgba(255,255,255,0.25);}
        .lb-arrow{position:fixed;top:50%;transform:translateY(-50%);background:rgba(255,255,255,0.12);border:none;color:white;width:48px;height:48px;border-radius:50%;font-size:1.3rem;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background 0.15s;z-index:1000;}
        .lb-arrow:hover{background:rgba(255,255,255,0.25);}
        .lb-arrow.prev{left:1.5rem;}
        .lb-arrow.next{right:1.5rem;}
        .lb-counter{position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%);color:rgba(255,255,255,0.55);font-size:0.82rem;font-weight:600;z-index:1000;}

        .layout{display:grid;grid-template-columns:1fr 340px;gap:3rem;align-items:start;}
        @media(max-width:900px){.layout{grid-template-columns:1fr;}}
        .layout>*{min-width:0}
        .booking-field{min-width:0}
        .booking-field input{min-width:0;width:100%;max-width:100%}

        /* LEFT */
        .ficha-tipo{font-size:0.74rem;letter-spacing:0;color:#B85A0D;font-weight:700;margin-bottom:0.6rem;}
        .ficha-nombre{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:clamp(1.75rem,4.5vw,2.6rem);font-weight:700;letter-spacing:-0.03em;color:var(--indigo);margin-bottom:0.75rem;line-height:1.1;}
        .ficha-meta{display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;flex-wrap:wrap;}
        .ficha-rating{font-size:0.88rem;color:var(--cacao);font-weight:700;}
        .ficha-reviews{font-size:0.82rem;color:var(--muted);}
        .ficha-hab{font-size:0.82rem;color:var(--muted);padding-left:1rem;border-left:1px solid var(--line);}
        hr{border:none;border-top:1px solid var(--line);margin:1.75rem 0;}
        .section-label{font-size:0.74rem;letter-spacing:0;color:#B85A0D;font-weight:700;margin-bottom:0.9rem;}
        .descripcion{font-size:0.94rem;line-height:1.85;color:var(--muted);margin-bottom:1.5rem;max-width:68ch;}

        /* SERVICIOS — pill chips */
        .servicios-grid{display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1.5rem;}
        .servicio{display:inline-flex;align-items:center;gap:0.5rem;padding:0.5rem 1rem;background:rgba(26,43,76,0.04);border:1px solid var(--line);border-radius:999px;font-size:0.82rem;color:var(--text);cursor:default;transition:background 0.2s,border-color 0.2s;}
        .servicio:hover{background:rgba(230,126,34,0.06);border-color:rgba(230,126,34,0.2);}
        .servicio-dot{width:6px;height:6px;border-radius:50%;background:var(--cacao);flex-shrink:0;}

        /* HOST CARD */
        .host-card{display:flex;align-items:flex-start;gap:1.25rem;padding:1.25rem;background:white;border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 32px rgba(26,43,76,0.10);margin-bottom:1.5rem;}
        .host-nombre-wrap{display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.25rem;}
        .host-nombre{font-size:0.95rem;font-weight:700;color:var(--indigo);}
        .host-badge{font-size:0.65rem;padding:0.2rem 0.55rem;border-radius:999px;background:linear-gradient(135deg,rgba(230,126,34,0.15),rgba(230,126,34,0.08));color:var(--cacao);font-weight:700;letter-spacing:0.04em;border:1px solid rgba(230,126,34,0.2);}
        .host-meta{font-size:0.8rem;color:var(--muted);line-height:1.7;}
        .politicas{display:flex;flex-direction:column;gap:0.5rem;margin-bottom:1.5rem;}
        .politica{font-size:0.85rem;color:var(--text);display:flex;gap:0.75rem;align-items:flex-start;padding:0.55rem 0;border-bottom:1px solid rgba(26,43,76,0.05);}
        .politica::before{content:'→';color:var(--cacao);flex-shrink:0;font-size:0.8rem;margin-top:0.05rem;}

        /* REVIEWS — 2-col grid */
        .reseñas{display:grid;grid-template-columns:1fr 1fr;gap:1rem;}
        @media(max-width:640px){.reseñas{grid-template-columns:1fr;}}
        .reseña{padding:1.25rem;background:white;border:1px solid var(--line);border-radius:10px;box-shadow:0 2px 10px rgba(26,43,76,0.04);}
        .reseña-quote{font-size:3rem;color:rgba(230,126,34,0.1);line-height:0.8;margin-bottom:0.5rem;font-family:'Playfair Display',serif;}
        .reseña-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:0.6rem;}
        .reseña-autor{font-size:0.88rem;font-weight:700;color:var(--indigo);}
        .reseña-pais{font-size:0.75rem;color:var(--muted);}
        .reseña-stars{display:flex;gap:1px;margin-bottom:0.1rem;}
        .reseña-texto{font-size:0.85rem;color:var(--muted);line-height:1.7;font-style:italic;}

        /* BOOKING CARD */
        .m-book{display:none}
        @media(max-width:900px){
          .m-book{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:880;background:#fff;border-top:1px solid #E6E6E6;padding:10px 16px calc(10px + env(safe-area-inset-bottom));align-items:center;justify-content:space-between;gap:12px;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif}
          .m-book-price{display:flex;flex-direction:column;line-height:1.25;min-width:0}
          .m-book-price strong{font-size:1rem;color:var(--indigo)}
          .m-book-price span{font-size:.8rem;color:var(--muted);margin-left:0}
          .m-book-price em{font-style:normal;font-size:.78rem;color:var(--indigo);text-decoration:underline;font-weight:600}
          .m-book-btn{background:var(--cacao);color:#fff;border:none;border-radius:8px !important;padding:.85rem 1.4rem;font:700 .95rem var(--font-jakarta),'Plus Jakarta Sans',sans-serif;cursor:pointer;white-space:nowrap}
          body{padding-bottom:calc(76px + env(safe-area-inset-bottom))}
          .sc-fab{bottom:calc(84px + env(safe-area-inset-bottom)) !important;right:1rem !important;width:52px !important;height:52px !important}
          .booking-card{position:static !important}
        }
        .demo-notice{display:flex;flex-direction:column;gap:.3rem;margin:1.1rem 0 .4rem;padding:.9rem 1.1rem;border-radius:12px;background:rgba(26,43,76,0.06);color:var(--indigo);font-size:.9rem;line-height:1.55;}
        .demo-notice strong{font-size:.92rem;}
        .demo-notice span{color:var(--muted);}
        .demo-notice a{color:#C96510;font-weight:700;text-decoration:none;margin-top:.2rem;}
        .demo-notice a:hover{text-decoration:underline;text-underline-offset:3px;}
        .demo-notice-compact{margin:.8rem 0;text-align:center;align-items:center;}
        .booking-card{position:sticky;top:calc(var(--pp-h,0px) + 5.5rem);background:linear-gradient(180deg,white 0%,rgba(253,251,247,0.5) 100%);border:1px solid var(--line);border-radius:12px;padding:1.75rem;box-shadow:0 8px 32px rgba(26,43,76,0.10);}
        .booking-precio{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:2.1rem;font-weight:800;letter-spacing:-0.03em;color:var(--indigo);margin-bottom:0.2rem;line-height:1;}
        .booking-ofertas{margin-top:.4rem;font-size:.78rem;font-weight:700;color:#067647;line-height:1.45}
        .booking-precio-sub{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:.82rem;font-weight:600;color:var(--muted);letter-spacing:0;margin-top:.35rem}
        .booking-precio span{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:0.82rem;font-weight:400;letter-spacing:0;color:var(--muted);}
        .booking-rating{font-size:0.8rem;color:var(--muted);margin-bottom:1.25rem;}
        .booking-rating strong{color:#B85A0D;}
        .booking-fields{border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-bottom:0.75rem;}
        .booking-row{display:grid;grid-template-columns:1fr 1fr;}
        .booking-field{padding:0.75rem 1rem;}
        .booking-field:first-child{border-right:1px solid var(--line);}
        .booking-field label{display:block;font-size:0.74rem;letter-spacing:0;color:#B85A0D;font-weight:700;margin-bottom:0.3rem;}
        .booking-field input,.booking-field select{background:transparent;border:none;outline:none;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:0.85rem;color:var(--text);width:100%;font-weight:500;}
        .hab-tabla{display:flex;flex-direction:column;gap:.5rem;margin-bottom:1.75rem;}
        .hab-fila{display:flex;justify-content:space-between;gap:1rem;align-items:center;border:1px solid var(--line);border-radius:10px;padding:.8rem 1rem;background:white;}
        .hab-n{font-weight:700;font-size:.92rem;color:var(--indigo);}
        .hab-x{font-weight:500;color:var(--muted);font-size:.78rem;}
        .hab-d{font-size:.76rem;color:var(--muted);margin-top:.15rem;}
        .hab-fila-entera{border-style:dashed;background:#FFFBF5;}
        .hab-l{font-size:.72rem;color:#15803d;font-weight:600;margin-top:.2rem;}
        .hab-l.no{color:var(--muted);}
        .hab-p{font-weight:800;color:var(--indigo);text-align:right;white-space:nowrap;}
        .hab-p span{display:block;font-size:.66rem;font-weight:500;color:var(--muted);}
        .booking-rooms{border:1px solid var(--line);border-radius:12px;padding:.75rem 1rem;margin:-.4rem 0 1.1rem;font-size:.85rem;color:var(--indigo);background:#FFFBF5;}
        .booking-rooms-h{font-weight:700;margin-bottom:.25rem;}
        .booking-rooms span{color:var(--muted);}
        .booking-rooms-p{margin-top:.35rem;font-weight:700;color:var(--cacao-dark,#C96510);}
        .booking-huespedes{border:1px solid var(--line);border-radius:10px;padding:0.75rem 1rem;margin-bottom:1.1rem;}
        .booking-huespedes label{display:block;font-size:0.74rem;letter-spacing:0;color:var(--cacao);font-weight:700;margin-bottom:0.3rem;}
        .booking-hues2{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}
        .booking-edades{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:-.6rem 0 1rem;font-size:.76rem;color:var(--muted);font-weight:600}
        .booking-edades span{width:100%}
        .booking-edades select{border:1px solid var(--line);border-radius:8px;padding:.35rem .5rem;font:inherit;font-size:.8rem;background:#fff;color:var(--text)}
        .booking-reglas{font-size:.74rem;color:var(--muted);line-height:1.5;margin:-.5rem 0 1rem;display:flex;flex-direction:column;gap:.2rem}
        .booking-huespedes select{background:transparent;border:none;outline:none;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:0.85rem;color:var(--text);width:100%;font-weight:500;}
        .btn-reservar{width:100%;padding:1.1rem;background:var(--cacao);color:white;font-size:0.9rem;font-weight:700;border:none;border-radius:8px;cursor:pointer;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;box-shadow:none;transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;margin-bottom:0.65rem;display:flex;align-items:center;justify-content:center;gap:0.5rem;}
        .btn-reservar:disabled{opacity:.45;cursor:not-allowed;transform:none}
        @media(hover:hover) and (pointer:fine){ .btn-reservar:not(:disabled):hover{background:var(--cacao-dark);transform:translateY(-1px);} }
        .btn-reservar-arrow{margin-left:auto;font-size:1rem;}
        .btn-protegida{display:flex;align-items:center;justify-content:center;gap:0.4rem;font-size:0.72rem;color:var(--muted);margin-bottom:0.75rem;line-height:1.5;}
        .btn-whatsapp{width:100%;padding:0.85rem;background:transparent;border:1px solid var(--line);color:var(--indigo);font-size:0.82rem;font-weight:600;border-radius:8px;cursor:pointer;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;}
        .btn-whatsapp:hover{border-color:var(--indigo);background:rgba(26,43,76,0.03);}
        .booking-desglose{border-top:1px solid var(--line);padding-top:1rem;margin:0 0 1.1rem;}
        .booking-linea{display:flex;justify-content:space-between;font-size:0.82rem;color:var(--muted);margin-bottom:0.45rem;}
        .booking-total{display:flex;justify-content:space-between;font-size:0.95rem;font-weight:800;color:var(--indigo);border-top:1px solid var(--line);padding-top:0.75rem;margin-top:0.5rem;}
        .booking-cancel{font-size:0.78rem;color:#067647;background:rgba(14,159,110,.07);border-radius:8px;padding:.55rem .7rem;margin-top:.8rem;line-height:1.5;}
        .booking-nota{font-size:0.72rem;color:var(--muted);text-align:center;margin-top:0.85rem;line-height:1.6;}
        .booking-badges{display:flex;gap:0.5rem;justify-content:center;margin-top:0.75rem;flex-wrap:wrap;}
        .booking-badge{font-size:0.72rem;padding:0.25rem 0.55rem;border-radius:999px;border:1px solid var(--line);color:var(--muted);}

        /* Pulsación: el botón se hunde un poco (gana al hover que lo levanta). */
        .btn-reservar:active{transform:scale(0.97);}
        .m-book-btn:active{transform:scale(0.97);}
        .g-all:active{transform:scale(0.97);}

        /* Campos sin borde propio: el foco se ve en su contenedor. */
        .booking-field:focus-within,.booking-huespedes:focus-within{box-shadow:inset 0 0 0 2px #B85A0D;border-radius:10px;}
      `}</style>
      <div className="grain" />
      <nav className="nav">
        <Link href="/" className="logo">RESER<span>-VE</span></Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <Link href="/buscar" className="nav-back">{t("← Volver a búsqueda")}</Link>
          <NavUser />
        </div>
      </nav>
      <div className="page">
        <div className="breadcrumb">
          <Link href="/">{t("Inicio")}</Link> /
          <Link href="/buscar">{t("Posadas")}</Link> /
          <span>{posada.destino}</span>
        </div>

        {/* GALERÍA: una grande + hasta 4 pequeñas */}
        <div className={`gallery n${Math.min(5, posada.imgs.length)}`}>
          {posada.imgs.slice(0, 5).map((img, i) => (
            <div key={i} className={`g-cell${i === 0 ? ' main' : ''}`} onClick={() => { setImgActiva(i); setLightbox(i) }}>
              <FotoPosada src={img} sizes={i === 0 ? '(max-width:767px) 90vw, 600px' : '(max-width:767px) 1px, 320px'} alt={`${posada.nombre} ${i + 1}`} />
            </div>
          ))}
          {posada.imgs.length > 1 && <button type="button" className="g-all" onClick={() => setLightbox(0)}>{t('Ver las {n} fotos', { n: posada.imgs.length })}</button>}
        </div>

        <div className="m-book">
          <div className="m-book-price">
            <strong>{conTotal ? usd(total) : `$${desde ?? posada.precio}`}</strong>
            <span>{conTotal ? `${t('total')} · ${t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })}` : t('noche')}{desde != null && offers!.length > 1 && !(noches > 0) ? ` · ${t('desde')}` : ''}</span>
            {fechaEntrada && fechaSalida ? <em>{fechaEntrada.slice(8)}/{fechaEntrada.slice(5, 7)} – {fechaSalida.slice(8)}/{fechaSalida.slice(5, 7)}</em> : <em>{t('Elige tus fechas')}</em>}
          </div>
          <button type="button" className="m-book-btn" onClick={() => {
            if (bookingsOpen && !isDemo && noches > 0) handleReservar()
            else document.getElementById('reservar')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }}>{bookingsOpen && !isDemo && noches > 0 ? t('Reservar') : t('Ver disponibilidad')}</button>
        </div>

        {/* LIGHTBOX */}
        {lightbox !== null && (
          <div className="lb-overlay" onPointerDown={e => { fondoPulsado.current = e.target === e.currentTarget }} onClick={() => { if (fondoPulsado.current) setLightbox(null) }}>
            <button type="button" className="lb-close" aria-label={t('Cerrar')} onClick={e => { e.stopPropagation(); setLightbox(null) }}>✕</button>
            {posada.imgs.length > 1 && (
              <>
                <button type="button" className="lb-arrow prev" aria-label={t('Anterior')} onClick={e => { e.stopPropagation(); setLightbox(i => i !== null ? (i - 1 + posada!.imgs.length) % posada!.imgs.length : 0) }}>‹</button>
                <button type="button" className="lb-arrow next" aria-label={t('Siguiente')} onClick={e => { e.stopPropagation(); setLightbox(i => i !== null ? (i + 1) % posada!.imgs.length : 0) }}>›</button>
              </>
            )}
            <FotoVisor imgs={posada.imgs} i={lightbox} className="lb-img" alt={`${posada.nombre} ${lightbox + 1}`} onClick={e => e.stopPropagation()} />
            {posada.imgs.length > 1 && (
              <div className="lb-counter">{lightbox + 1} / {posada.imgs.length}</div>
            )}
          </div>
        )}

        <div className="layout">
          <div>
            <div className="ficha-tipo">{t(posada.tipo)}</div>
            <h1 className="ficha-nombre">{posada.nombre}</h1>
            <div className="ficha-meta">
              <span className="ficha-rating">{ratingText(posada.rating, posada.reviews, false, t, isDemo)}</span>
              {posada.alojamiento === 'casa' ? (
                <span className="ficha-hab">{[
                  t('Casa completa'),
                  t(posada.capacidad === 1 ? 'hasta {n} persona' : 'hasta {n} personas', { n: posada.capacidad }),
                  posada.dormitorios ? t(posada.dormitorios === 1 ? '{n} dormitorio' : '{n} dormitorios', { n: posada.dormitorios }) : null,
                  posada.banos ? t(posada.banos === 1 ? '{n} baño' : '{n} baños', { n: posada.banos }) : null,
                ].filter(Boolean).join(' · ')}</span>
              ) : (
                <span className="ficha-hab">{t(posada.habitaciones === 1 ? '{n} habitación' : '{n} habitaciones', { n: posada.habitaciones })}</span>
              )}
            </div>
            {isDemo && (
              <div className="demo-notice" role="note">
                <strong>{t('Posada de ejemplo')}</strong>
                <span>{t('Muestra cómo se verá una ficha en RESER-VE. No es un alojamiento real y no se puede reservar.')}</span>
              </div>
            )}
            <hr />
            <div className="section-label">{posada.alojamiento === 'casa' ? t('Sobre esta casa') : t('Sobre esta posada')}</div>
            <p className="descripcion" style={{ whiteSpace: 'pre-line' }}>{posada.descripcion}</p>
            {offers && offers.length > 0 && (<>
              <div className="section-label">{posada.alojamiento === 'casa' ? t('La casa') : t('Habitaciones')}</div>
              <div className="hab-tabla">
                {offers.map(o => isEntera(o) ? (
                  <div className="hab-fila hab-fila-entera" key={o.key}>
                    <div>
                      <div className="hab-n">{t('Posada entera')}</div>
                      <div className="hab-d">{t('Todas las habitaciones, solo para tu grupo · hasta {n} personas', { n: o.capacity })}</div>
                      {fechaEntrada && fechaSalida && <div className={`hab-l${o.libres ? '' : ' no'}`}>{o.libres ? t('Disponible entera en tus fechas') : t('No disponible entera en tus fechas')}</div>}
                    </div>
                    <div className="hab-p">${o.precio}<span>{unidadPrecio}</span></div>
                  </div>
                ) : (
                  <div className="hab-fila" key={o.key}>
                    <div>
                      <div className="hab-n">{t(o.label)} <span className="hab-x">× {o.total}</span></div>
                      <div className="hab-d">{t(o.capacity === 1 ? 'Para {n} persona' : 'Para {n} personas', { n: o.capacity })}{o.camas ? ` · ${t(o.camas)}` : ''}</div>
                      {tramosOcupacion(o.precio, o.capacity, o.porOcupacion).length > 0 && <div className="hab-d">{tramosOcupacion(o.precio, o.capacity, o.porOcupacion).map(x => `${tramoTxt(x)}: $${x.precio}`).join(' · ')}</div>}
                      {fechaEntrada && fechaSalida && <div className={`hab-l${o.libres ? '' : ' no'}`}>{o.libres ? t('{n} disponibles', { n: o.libres }) : t('No disponible en tus fechas')}</div>}
                    </div>
                    <div className="hab-p">{o.porOcupacion ? <span style={{ marginRight: '.25rem' }}>{t('desde')}</span> : null}${precioMinimo(o)}<span>{unidadPrecio}</span></div>
                  </div>
                ))}
              </div>
            </>)}
            {extras.length > 0 && (<>
              <div className="section-label">{t('Servicios adicionales')}</div>
              <div className="hab-tabla">
                {extras.map(x => (
                  <div className="hab-fila" key={x.id}>
                    <div><div className="hab-n">{x.nombre}</div>{x.desc && <div className="hab-d">{x.desc}</div>}</div>
                    <div className="hab-p">${x.precio}<span>{t(extraUnidad(x.unidad).label)}</span></div>
                  </div>
                ))}
              </div>
              <p className="hab-d" style={{ margin: '-1.2rem 0 1.75rem' }}>{t('Los eliges en el siguiente paso, al reservar.')}</p>
            </>)}
            <div className="section-label">{t("Servicios incluidos")}</div>
            <div className="servicios-grid">
              {posada.servicios.map(s => (
                <div className="servicio" key={s}>
                  <span className="servicio-dot" />
                  {t(s)}
                </div>
              ))}
            </div>
            <hr />
            {!isDemo && (<>
            <div className="section-label">{t("Tu anfitrión")}</div>
            <div className="host-card">
              <Avatar src={posada.host.foto} size={56} letters={(posada.host.nombre || 'P')[0]} />
              <div>
                <div className="host-nombre-wrap">
                  <div className="host-nombre">{posada.host.nombre || t('Posadero')}</div>
                  {isSuperhost && <span className="host-badge">{t("Superposadero")}</span>}
                </div>
                {(posada.host.desde || posada.host.idiomas.length > 0) && (
                  <div className="host-meta">
                    {[posada.host.desde && t('Posadero desde {y}', { y: posada.host.desde }), posada.host.idiomas.length > 0 && t('Idiomas: {list}', { list: posada.host.idiomas.map(i => t(i)).join(', ') })].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </div>
            </>)}
            {!isDemo && Number.isFinite(posada.lat) && Number.isFinite(posada.lng) && (posada.lat !== 0 || posada.lng !== 0) && (
              <>
                <div className="section-label">{t('Ubicación')}</div>
                <MapaFicha lat={posada.lat} lng={posada.lng} lugar={posada.destino} />
              </>
            )}
            {posada.politicas.length > 0 && <div className="section-label">{t(posada.alojamiento === 'casa' ? 'Normas de la casa' : 'Políticas de la posada')}</div>}
            <PoliticasFicha politicas={posada.politicas} />
            {!isDemo && posada.reseñas.length > 0 && (
              <>
                <hr />
                <div className="section-label">{t('Reseñas · ★ {r} · {n} opiniones', { r: posada.rating, n: posada.reviews })}</div>
                <div className="reseñas">
                  {posada.reseñas.map((r, i) => (
                    <div className="reseña" key={i}>
                      <div className="reseña-quote">"</div>
                      <div className="reseña-header">
                        <div>
                          <div className="reseña-autor">{r.autor}</div>
                          <div className="reseña-pais">{r.pais}</div>
                        </div>
                        <div className="reseña-stars">
                          {renderStars(r.rating)}
                        </div>
                      </div>
                      <p className="reseña-texto">"{r.texto}"</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="booking-card" id="reservar">
              {conTotal ? (
                <div className="booking-precio">{usd(total)} <span>{t('USD en total')}</span>
                  <div className="booking-precio-sub">{t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })} · {t(totalPers === 1 ? '{n} huésped' : '{n} huéspedes', { n: totalPers })}{dtoBienvenida > 0 ? ` · ${t('con tu −{pct}%', { pct: promo!.pct })}` : ''}</div>
                </div>
              ) : (
                <div className="booking-precio">{desde != null && offers!.length > 1 && <span style={{ marginRight: '.3rem' }}>{t('desde')}</span>}${desde ?? posada.precio} <span>{modo === 'persona' ? t('USD / persona / noche') : t('USD / noche')}</span></div>
              )}
              {modo === 'persona' && suplemento > 0 && !conTotal && <div style={{ margin: '.3rem 0 .2rem', fontSize: '.78rem', color: 'var(--muted)' }}>{t('Si viajas solo en una habitación para 2 o más: +${s} por noche.', { s: suplemento })}</div>}
              {promo?.eligible && !conTotal && <div role="note" style={{ margin: '.35rem 0 .2rem', fontSize: '.8rem', fontWeight: 700, color: '#067647', background: 'rgba(6,118,71,.07)', borderRadius: 8, padding: '.4rem .6rem' }}>🎁 {t('Tu primera reserva tiene −{pct}%: se descuenta del total al reservar.', { pct: promo.pct })}</div>}
              <div className="booking-rating"><strong>{ratingText(posada.rating, posada.reviews, false, t, isDemo)}</strong></div>
              <div className="booking-fields">
                <div className="booking-row">
                  <div className="booking-field">
                    <label>{t("Llegada")}</label>
                    <DateInput value={fechaEntrada} min={hoy} onChange={setFechaEntrada} aria-label={t('Llegada')} />
                  </div>
                  <div className="booking-field">
                    <label>{t("Salida")}</label>
                    <DateInput value={fechaSalida} min={fechaEntrada || hoy} onChange={setFechaSalida} aria-label={t('Salida')} />
                  </div>
                </div>
              </div>
              <div className="booking-huespedes booking-hues2">
                <div>
                  <label>{t('Adultos')}</label>
                  <select value={adultos} onChange={e => setAdultos(Number(e.target.value))}>
                    {Array.from({ length: Math.max(1, Math.min(30, posada.capacidad || 6)) }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                {!soloAdultos && <div>
                  <label>{t('Niños')}</label>
                  <select value={edades.length} onChange={e => { const n = Number(e.target.value); setEdades(a => n > a.length ? [...a, ...Array(n - a.length).fill(5)] : a.slice(0, n)) }}>
                    {Array.from({ length: 9 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>}
                {soloAdultos && <div><label>{t('Niños')}</label><span style={{ fontSize: '.8rem', color: 'var(--muted)' }}>{t('Solo adultos')}</span></div>}
              </div>
              {edades.length > 0 && (
                <div className="booking-edades">
                  <span>{t(edades.length === 1 ? 'Edad del niño' : 'Edad de los niños')}</span>
                  {edades.map((e, i) => (
                    <select key={i} aria-label={t('Edad del niño {n}', { n: i + 1 })} value={e} onChange={ev => setEdades(a => a.map((x, j) => j === i ? Number(ev.target.value) : x))}>
                      {Array.from({ length: 18 }, (_, a) => <option key={a} value={a}>{a === 0 ? t('menos de 1 año') : t(a === 1 ? '{n} año' : '{n} años', { n: a })}</option>)}
                    </select>
                  ))}
                </div>
              )}
              {(reglasNinos.length > 0 || temps.length > 0) && (
                <div className="booking-reglas">
                  {reglasNinos.length > 0 && <div>👶 {reglasNinos.join(' · ')}</div>}
                  {temps.length > 0 && <div>📅 {temps.join(' · ')}</div>}
                </div>
              )}
              {(fechasMal || fechaPasada) && <div className="booking-rooms" style={{ color: '#B42318' }}>{fechasMal ? t('La salida debe ser después de la llegada.') : t('La llegada no puede ser una fecha pasada.')}</div>}
              {faltaMin && <div className="booking-rooms" style={{ color: '#B42318' }}>{t('En {x} la estadía mínima es de {n} noches.', { x: faltaMin.nombre, n: faltaMin.min })}</div>}
              {comboLines.length > 0 && (
                <div className="booking-rooms">
                  <div className="booking-rooms-h">{posada.alojamiento === 'casa' ? t('Reservas la casa completa') : t(nRooms === 1 ? 'Reservas 1 habitación' : 'Reservas {n} habitaciones', { n: nRooms })}</div>
                  {comboLines.map(c => <div key={c.o.key}>{c.qty} × {t(c.o.label)} <span>· {t(c.o.capacity === 1 ? 'para {n} persona' : 'para {n} personas', { n: c.o.capacity })}</span></div>)}
                  {hasOfertas(ofertas) && <div className="booking-ofertas">🏷️ {ofertasTexto(ofertas, t).join(' · ')}</div>}
                  <div className="booking-rooms-p">{conTotal ? `$${porNoche} ${t('por noche')}${modo === 'persona' ? ` (${t(totalPers === 1 ? '{n} huésped' : '{n} huéspedes', { n: totalPers })})` : ''} × ${t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })}` : <>${porNoche} {t('por noche')} · <span style={{ fontWeight: 500 }}>{t('elige tus fechas para ver el total')}</span></>}</div>
                </div>
              )}
              {offers && offers.length > 0 && !combo && (
                <div className="booking-rooms" style={{ color: '#B42318' }}>{huespedes > posada.capacidad
                  ? t('Esta posada admite hasta {n} personas.', { n: posada.capacidad })
                  : t('No quedan habitaciones para {n} huéspedes en esas fechas.', { n: totalPers })}</div>
              )}
              {noches > 0 && comboLines.length > 0 && (
                <div className="booking-desglose ui-appear">
                  {comboLines.map(c => (
                    <div className="booking-linea" key={c.o.key}>
                      <span>{c.qty} × {t(c.o.label)}{agrupado ? '' : ` · $${c.o.precio}`} × {t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })}</span>
                      <span>{agrupado ? '' : `$${c.qty * c.o.precio * noches}`}</span>
                    </div>
                  ))}
                  {agrupado && (
                    <div className="booking-linea"><span>{modo === 'persona' ? t(totalPers === 1 ? '{n} persona' : '{n} personas', { n: totalPers }) : t('Alojamiento')} × {t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })}</span><span>{usd((porNoche - nSolas * suplemento) * noches)}</span></div>
                  )}
                  {nSolas > 0 && (
                    <div className="booking-linea"><span>{t('Incluye suplemento por viajar solo: {n} × ${s} × {x}', { n: nSolas, s: suplemento, x: t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches }) })}</span><span>{usd(nSolas * suplemento * noches)}</span></div>
                  )}
                  {estadia?.temporadas.map(x => (
                    <div className="booking-linea" key={x.nombre + x.pct} style={{ color: x.monto > 0 ? '#B54708' : '#067647' }}><span>{temporadaLabel(x, t)}</span><span>{x.monto > 0 ? '+' : '−'}{usd(Math.abs(x.monto))}</span></div>
                  ))}
                  {estadia?.descuentos.map(d => (
                    <div className="booking-linea" key={d.tipo} style={{ color: '#067647' }}><span>{descuentoLabel(d, t)}</span><span>−{usd(d.monto)}</span></div>
                  ))}
                  {dtoBienvenida > 0 && (
                    <div className="booking-linea" style={{ color: '#067647' }}><span>{t('Bienvenida −{pct}% (primera reserva)', { pct: promo!.pct })}</span><span>−{usd(dtoBienvenida)}</span></div>
                  )}
                  <div className="booking-total">
                    <span>{t("Total")}</span>
                    <span>{usd(total)}</span>
                  </div>
                  {posada.alojamiento !== 'casa' && <p style={{ fontSize: '.7rem', color: 'var(--muted)', marginTop: '.4rem' }}>{t(totalPers === 1 ? 'La opción más económica para 1 huésped. Puedes cambiar las habitaciones en el siguiente paso.' : 'La opción más económica para {n} huéspedes. Puedes cambiar las habitaciones en el siguiente paso.', { n: totalPers })}</p>}
                </div>
              )}
              {isDemo ? (
                <div className="demo-notice demo-notice-compact" role="note">
                  <strong>{t('No disponible para reservar')}</strong>
                  <span>{t('Es una posada de ejemplo. Explora las posadas reales en el buscador.')}</span>
                  <a href="/buscar">{t('Ver posadas')} →</a>
                </div>
              ) : bookingsOpen ? (<>
              <button className="btn-reservar" onClick={handleReservar} disabled={!!faltaMin || fechasMal || fechaPasada}>
                <span>{noches > 0 ? t(noches > 1 ? 'Reservar · {n} noches' : 'Reservar · {n} noche', { n: noches }) : t('Reservar ahora')}</span>
                <span className="btn-reservar-arrow">→</span>
              </button>
              <div className="btn-protegida">
                <svg width="12" height="14" viewBox="0 0 12 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M6 0.5L1 2.5V6.5C1 9.5 3.2 12.3 6 13C8.8 12.3 11 9.5 11 6.5V2.5L6 0.5Z" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                  <path d="M4 7L5.5 8.5L8 5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {t('Pago protegido · Solo pagas si la posada acepta')}
              </div>
              <button className="btn-whatsapp" style={{ fontWeight: 700, color: 'var(--cacao)', borderColor: 'rgba(230,126,34,0.4)' }} onClick={contactarPosadero} disabled={contactando}>
                {contactando ? t('Abriendo chat…') : t('Escribir al posadero')}
              </button>
              <p style={{ fontSize: '0.68rem', color: 'var(--muted)', textAlign: 'center', marginTop: '0.4rem' }}>
                {t("Chatea con el posadero dentro de RESER-VE. Por tu seguridad, mantén la comunicación y el pago en la plataforma.")}
              </p>
              </>) : <PrivatePhaseNotice />}
              {!isDemo && (posada as any).id && (
                <div style={{ marginTop: '0.6rem', display: 'flex', justifyContent: 'center' }}>
                  <FavoriteButton posadaId={(posada as any).id} variant="full" />
                </div>
              )}
              {fechaEntrada && noches > 0 && cancelSummary(posada.politicas, fechaEntrada, t, lang) && <p className="booking-cancel ui-appear">{cancelSummary(posada.politicas, fechaEntrada, t, lang)}</p>}
              {bookingsOpen && !isDemo && <p className="booking-nota">{t('Solicitas sin pagar. Si la posada acepta, le pagas a RESER-VE para asegurar tu reserva.')}</p>}
              <div className="booking-badges">
                {PAGO_PUBLICO.map(m => (
                  <span className="booking-badge" key={m}>{t(m)}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
