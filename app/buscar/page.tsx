'use client'

import { useState, useEffect, useRef, Suspense, useCallback, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { type Posada } from '@/lib/data'
import { venezuelaLocations } from '@/lib/locations-ve'
import { searchPosadas, resolveLocation, type SearchOptions } from '@/lib/search'
import { regions, findRegionsByQuery, type Region } from '@/lib/regions'
import NavUser from '@/components/NavUser'
import Avatar from '@/components/Avatar'
import FotoVisor from '@/components/FotoVisor'
import { useRevealOnMobile, initialCalendarMonth } from '@/lib/use-reveal'
import { ratingText } from '@/lib/rating'
import { PAGO_PUBLICO } from '@/lib/payments-client'
import { useBookingsOpen, PrivatePhaseNotice } from '@/components/PrivatePhase'
import { useLang, useT } from '@/components/LangProvider'
import { LOCALE, type Lang } from '@/lib/i18n'
import { useWelcomePromo, conDescuento, fmtUsd } from '@/components/useWelcomePromo'
import FotoPosada from '@/components/FotoPosada'

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100%', background: '#e8edf0', borderRadius: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', color: '#5E6A7D', fontFamily: 'inherit', fontSize: '0.9rem' }}>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#5E6A7D" strokeWidth="1.5" style={{ display: 'block', margin: '0 auto 0.5rem' }}><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>
        <MapLoadingText />
      </div>
    </div>
  ),
})

function MapLoadingText() { return <>{useT()('Cargando mapa…')}</> }

// ─── Date helpers ─────────────────────────────────────────────────────────────
const MONTHS: Record<Lang, string[]> = {
  es: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],
  en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
}
const MONTHS_SHORT: Record<Lang, string[]> = {
  es: ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
}
const DAYS: Record<Lang, string[]> = { es: ['Do','Lu','Ma','Mi','Ju','Vi','Sá'], en: ['Su','Mo','Tu','We','Th','Fr','Sa'] }

function fmtDate(d: Date | null, lang: Lang) {
  if (!d) return ''
  return d.toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short' })
}
function isSameDay(a: Date, b: Date) {
  return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate()
}
function addMonths(d: Date, n: number) { const r=new Date(d); r.setMonth(r.getMonth()+n); return r }

// ─── Calendar (exact dates) ───────────────────────────────────────────────────
function Calendar({
  checkIn, checkOut, onCheckIn, onCheckOut, compact=false,
}: {
  checkIn: Date|null; checkOut: Date|null
  onCheckIn:(d:Date|null)=>void; onCheckOut:(d:Date|null)=>void
  compact?: boolean
}) {
  const { t, lang } = useLang()
  const today = new Date(); today.setHours(0,0,0,0)
  const [view, setView] = useState(()=>initialCalendarMonth(checkIn))
  const [hover, setHover] = useState<Date|null>(null)
  const [step, setStep] = useState<'in'|'out'>(checkIn?'out':'in')
  const next = addMonths(view,1)

  function handleDay(date: Date) {
    if (date < today) return
    if (step==='in' || !checkIn || date <= checkIn) {
      onCheckIn(date); onCheckOut(null); setStep('out')
    } else {
      onCheckOut(date); setStep('in')
    }
  }

  function renderMonth(year: number, month: number) {
    const first = new Date(year,month,1)
    const last  = new Date(year,month+1,0)
    const cells: (Date|null)[] = []
    for (let i=0;i<first.getDay();i++) cells.push(null)
    for (let d=1;d<=last.getDate();d++) cells.push(new Date(year,month,d))
    const end = checkOut || hover
    return (
      <div className="cal-col" key={`${year}-${month}`}>
        <div className="cal-mname">{MONTHS[lang][month]} {year}</div>
        <div className="cal-grid">
          {DAYS[lang].map(d=><div key={d} className="cal-dname">{d}</div>)}
          {cells.map((date,i)=>{
            if (!date) return <div key={`e${i}`}/>
            const past = date < today
            const isS  = checkIn && isSameDay(date,checkIn)
            const isE  = checkOut && isSameDay(date,checkOut)
            const inR  = checkIn && end && date>checkIn && date<end
            const hovE = hover && !checkOut && isSameDay(date,hover)
            let cls='cal-day'
            if (past)          cls+=' dis'
            if (isS)           cls+=' st'
            if (isE)           cls+=' en'
            if (inR)           cls+=' rng'
            if (isS&&checkOut) cls+=' rl'
            if (isE&&!isS)     cls+=' rr'
            if (hovE&&!isE)    cls+=' hov'
            return (
              <button key={date.toISOString()} className={cls} disabled={!!past}
                onClick={()=>handleDay(date)}
                onMouseEnter={()=>{if(checkIn&&!checkOut)setHover(date)}}
                onMouseLeave={()=>setHover(null)}>
                {date.getDate()}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const nights = checkIn&&checkOut ? Math.round((checkOut.getTime()-checkIn.getTime())/86400000) : 0

  return (
    <div className={`cal-wrap${compact?' compact':''}`}>
      <div className="cal-nav">
        <button className="cal-nav-btn" onClick={()=>setView(v=>addMonths(v,-1))}>‹</button>
        <div style={{flex:1}}/>
        <button className="cal-nav-btn" onClick={()=>setView(v=>addMonths(v,1))}>›</button>
      </div>
      <div className={compact ? 'cal-single' : 'cal-double'}>
        {renderMonth(view.getFullYear(), view.getMonth())}
        {!compact && renderMonth(next.getFullYear(), next.getMonth())}
      </div>
      <div className="cal-footer">
        <span className="cal-summary">
          {nights>0
            ? `${t(nights>1?'{n} noches':'{n} noche',{n:nights})}: ${fmtDate(checkIn,lang)} – ${fmtDate(checkOut,lang)}`
            : step==='in' ? t('Selecciona la entrada') : t('Ahora elige la salida')}
        </span>
        <button className="cal-clear" onClick={()=>{onCheckIn(null);onCheckOut(null);setStep('in')}}>
          {t("Borrar fechas")}
        </button>
      </div>
    </div>
  )
}

// ─── Flexible dates picker (Airbnb-style) ────────────────────────────────────
function FlexiblePicker({
  flexType, onFlexType,
  flexMonths, onFlexMonths,
  flexWeeks, onFlexWeeks,
}: {
  flexType: 'meses'|'semanas'
  onFlexType: (t:'meses'|'semanas')=>void
  flexMonths: string[]
  onFlexMonths: (m:string[])=>void
  flexWeeks: number
  onFlexWeeks: (w:number)=>void
}) {
  const { t, lang } = useLang()
  // Build upcoming 18 months
  const today = new Date()
  const upcoming: {key:string;label:string;year:number;month:number}[] = []
  for (let i=0;i<18;i++) {
    const d = addMonths(new Date(today.getFullYear(),today.getMonth(),1), i)
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
    upcoming.push({ key, label: MONTHS_SHORT[lang][d.getMonth()], year: d.getFullYear(), month: d.getMonth() })
  }

  function toggleMonth(key: string) {
    onFlexMonths(flexMonths.includes(key) ? flexMonths.filter(m=>m!==key) : [...flexMonths, key])
  }

  const WEEK_OPTS = [
    {v:1,l:t('{n} semana',{n:1})},
    {v:2,l:t('{n} semanas',{n:2})},
    {v:3,l:t('{n} semanas',{n:3})},
    {v:4,l:t('{n} semanas',{n:4})},
  ]

  return (
    <div className="flex-picker">
      {/* Type tabs */}
      <div className="flex-tabs">
        <button className={`flex-tab${flexType==='meses'?' on':''}`} onClick={()=>onFlexType('meses')}>{t("Meses")}</button>
        <button className={`flex-tab${flexType==='semanas'?' on':''}`} onClick={()=>onFlexType('semanas')}>{t("Semanas")}</button>
      </div>

      {flexType==='meses' && (
        <>
          <p className="flex-hint">{t("¿En qué mes quieres viajar?")}</p>
          <div className="flex-months-grid">
            {upcoming.map(({key,label,year})=>(
              <button key={key} className={`flex-month${flexMonths.includes(key)?' on':''}`}
                onClick={()=>toggleMonth(key)}>
                <span className="flex-month-name">{label}</span>
                <span className="flex-month-year">{year}</span>
              </button>
            ))}
          </div>
          {flexMonths.length>0 && (
            <div className="flex-clear-row">
              <button className="flex-clear" onClick={()=>onFlexMonths([])}>{t("Borrar selección")}</button>
            </div>
          )}
        </>
      )}

      {flexType==='semanas' && (
        <>
          <p className="flex-hint">{t("¿Cuánto tiempo quieres quedarte?")}</p>
          <div className="flex-weeks-row">
            <button className={`flex-week-chip${flexWeeks===0?' on':''}`} onClick={()=>onFlexWeeks(0)}>{t("Cualquier semana")}</button>
            {WEEK_OPTS.map(({v,l})=>(
              <button key={v} className={`flex-week-chip${flexWeeks===v?' on':''}`} onClick={()=>onFlexWeeks(v)}>{l}</button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Posada Detail Drawer ─────────────────────────────────────────────────────
function PosadaDrawer({ posada, onClose }: { posada: Posada; onClose: ()=>void }) {
  const router = useRouter()
  const { t, lang } = useLang()
  const bookingsOpen = useBookingsOpen()
  const [imgIdx,   setImgIdx]   = useState(0)
  const [checkIn,  setCheckIn]  = useState<Date|null>(null)
  const [checkOut, setCheckOut] = useState<Date|null>(null)
  const [pago,     setPago]     = useState('')
  const [showDates, setShowDates] = useState(false)
  const [showPago,  setShowPago]  = useState(false)

  const nights = checkIn&&checkOut ? Math.round((checkOut.getTime()-checkIn.getTime())/86400000) : 0
  const promo  = useWelcomePromo()
  const dto    = !!promo?.eligible
  const total  = nights * posada.precio
  const totalDto = dto ? conDescuento(total, promo!.pct) : total

  const PAGO_OPTS = PAGO_PUBLICO

  function handleReserve() {
    const params = new URLSearchParams()
    if (checkIn)  params.set('checkIn',  checkIn.toISOString().split('T')[0])
    if (checkOut) params.set('checkOut', checkOut.toISOString().split('T')[0])
    if (pago)     params.set('pago', pago)
    router.push(`/posadas/${posada.slug}?${params.toString()}`)
  }

  return (
    <>
      <button className="drw-close" onClick={onClose} aria-label={t('Cerrar')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <div className="drw-gal">
        <FotoVisor imgs={posada.imgs} i={imgIdx} ancho={450} alt={posada.nombre} className="drw-img" />
        <div className="drw-dots">
          {posada.imgs.map((_,i)=>(
            <button key={i} className={`drw-dot${i===imgIdx?' on':''}`} onClick={()=>setImgIdx(i)} aria-label={t('Foto {n}',{n:i+1})}/>
          ))}
        </div>
        {imgIdx>0 && <button className="drw-arrow left" onClick={()=>setImgIdx(i=>i-1)}>‹</button>}
        {imgIdx<posada.imgs.length-1 && <button className="drw-arrow right" onClick={()=>setImgIdx(i=>i+1)}>›</button>}
        <div className="drw-tipo-badge">{t(posada.tipo)}</div>
      </div>
      <div className="drw-body">
        <div className="drw-header">
          <div style={{flex:1,minWidth:0}}>
            <h2 className="drw-name">{posada.nombre}</h2>
            <div className="drw-meta">
              <span className="drw-rnum">{ratingText(posada.rating, posada.reviews, false, t, posada.isDemo)}</span>
              <span style={{color:'var(--muted)'}}>·</span>
              <span className="drw-rooms">{posada.alojamiento === 'casa' ? t('Casa completa') : t('{n} hab.',{n:posada.habitaciones})}</span>
            </div>
          </div>
          <div className="drw-price-block">
            {dto && <span className="drw-old">${posada.precio}</span>}
            <span className="drw-price">{fmtUsd(dto ? conDescuento(posada.precio, promo!.pct) : posada.precio)}</span>
            <span className="drw-unit">{posada.precioModo === 'persona' ? t('/persona') : t('/noche')}</span>
            {dto && <span className="promo-pill">−{promo!.pct}%</span>}
          </div>
        </div>
        <div className="drw-tags">
          {posada.tags.map(tg=><span key={tg} className="drw-tag">{t(tg)}</span>)}
        </div>
        <p className="drw-desc">{posada.descripcion}</p>
        <div className="drw-div"/>
        <div className="drw-sec-title">{t("Selecciona tus fechas")}</div>
        <div className="drw-dates-bar" onClick={()=>setShowDates(v=>!v)}>
          <div className="drw-date-seg">
            <span className="drw-date-lbl">{t('ENTRADA')}</span>
            <span className={`drw-date-val${!checkIn?' ph':''}`}>{checkIn?fmtDate(checkIn,lang):t('Agregar fecha')}</span>
          </div>
          <div style={{color:'var(--muted)',padding:'0 0.5rem',fontSize:'0.9rem'}}>→</div>
          <div className="drw-date-seg">
            <span className="drw-date-lbl">{t('SALIDA')}</span>
            <span className={`drw-date-val${!checkOut?' ph':''}`}>{checkOut?fmtDate(checkOut,lang):t('Agregar fecha')}</span>
          </div>
          <div style={{marginLeft:'auto',paddingRight:'0.75rem',color:'var(--muted)',fontSize:'0.8rem'}}>
            {showDates?'▲':'▼'}
          </div>
        </div>
        {showDates && (
          <div style={{marginBottom:'0.5rem'}}>
            <Calendar checkIn={checkIn} checkOut={checkOut} onCheckIn={setCheckIn} onCheckOut={setCheckOut} compact/>
          </div>
        )}
        <div className="drw-div"/>
        <div className="drw-sec-title">{t("Método de pago")}</div>
        <div className="drw-pay-sel" onClick={()=>setShowPago(v=>!v)}>
          <span className={pago?'':'ph'}>{pago?t(pago):t('Selecciona un método')}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
        {showPago && (
          <div className="drw-pay-opts">
            {PAGO_OPTS.map(v=>(
              <div key={v} className={`drw-pay-opt${pago===v?' sel':''}`} onClick={()=>{setPago(v);setShowPago(false)}}>
                {t(v)}{pago===v&&<span style={{color:'var(--cacao)',marginLeft:'auto'}}>✓</span>}
              </div>
            ))}
          </div>
        )}
        <div className="drw-accepted">
          {PAGO_PUBLICO.map(m=><span key={m} className="drw-pay-badge">{t(m)}</span>)}
        </div>
        <div className="drw-div"/>
        {nights>0 && (
          <div className="drw-price-summary">
            <div className="dps-row"><span>${posada.precio} × {t(nights>1?'{n} noches':'{n} noche',{n:nights})}</span><span>${total}</span></div>
            {dto && <div className="dps-row" style={{color:'#067647'}}><span>{t('Bienvenida −{pct}% (primera reserva)',{pct:promo!.pct})}</span><span>−{fmtUsd(Math.round((total-totalDto)*100)/100)}</span></div>}
            <div className="dps-total"><span>{t("Total estimado")}</span><span>{fmtUsd(totalDto)}</span></div>
          </div>
        )}
        <div className="drw-ctas">
          {bookingsOpen ? (
            <button className="drw-btn-res" onClick={handleReserve}>
              {nights>0 ? t('Reservar · ${total}',{total}) : t('Reservar ahora')}
            </button>
          ) : <PrivatePhaseNotice compact />}
          <Link href={`/posadas/${posada.slug}`} className="drw-btn-det">
            {t("Ver todos los detalles →")}
          </Link>
        </div>
        <div className="drw-host">
          <Avatar src={posada.host.foto} size={38} letters={(posada.host.nombre || 'P')[0]} background="var(--indigo)" />
          <div>
            <div className="drw-host-name">{t('Anfitrión: {name}',{name:posada.host.nombre})}</div>
            <div className="drw-host-info">{t('Posadero desde {y}',{y:posada.host.desde})} · {posada.host.idiomas.map(i=>t(i)).join(', ')}</div>
          </div>
        </div>
      </div>
    </>
  )
}

// ─── Nominatim suggestion type ────────────────────────────────────────────────
type NominatimResult = {
  place_id: number
  display_name: string
  lat: string
  lon: string
  type: string
  address?: { state?: string; country?: string; municipality?: string; city?: string; town?: string; village?: string }
}

// ─── Payment filter options ───────────────────────────────────────────────────
const PAY_OPTS = [
  {value:'',label:'Cualquier opción'},
  {value:'Zelle',label:'Zelle'},
  {value:'Pago Móvil',label:'Pago Móvil'},
  {value:'Binance',label:'Binance (USDT)'},
  {value:'Tarjeta',label:'Tarjeta internacional'},
]

// ─── Main ─────────────────────────────────────────────────────────────────────
function BuscarContent() {
  const promo = useWelcomePromo()
  const searchParams = useSearchParams()
  const { t, lang } = useLang()

  // Location — pick up override coords passed from landing page search
  const [query,       setQuery]       = useState(searchParams.get('q') || '')
  const [overrideLat, setOverrideLat] = useState<number|undefined>(
    searchParams.get('overrideLat') ? parseFloat(searchParams.get('overrideLat')!) : undefined
  )
  const [overrideLng, setOverrideLng] = useState<number|undefined>(
    searchParams.get('overrideLng') ? parseFloat(searchParams.get('overrideLng')!) : undefined
  )
  const [overrideName,setOverrideName]= useState<string|undefined>(
    searchParams.get('overrideName') || undefined
  )

  // Dates
  const [dateMode, setDateMode] = useState<'exactas'|'flexibles'>('exactas')
  const [checkIn,  setCheckIn]  = useState<Date|null>(null)
  const [checkOut, setCheckOut] = useState<Date|null>(null)
  // Flexible
  const [flexType,   setFlexType]   = useState<'meses'|'semanas'>('meses')
  const [flexMonths, setFlexMonths] = useState<string[]>([])
  const [flexWeeks,  setFlexWeeks]  = useState(0)

  // Filters
  const [metodoPago, setMetodoPago] = useState(searchParams.get('pago') || '')
  const [precioMax,  setPrecioMax]  = useState(200)
  const [sort,       setSort]       = useState<'rating'|'precio'|'distancia'>('rating')

  // UI state
  const [showDate,    setShowDate]    = useState(false)
  const [suggestions, setSuggestions] = useState<Array<{label:string;sub:string;lat?:number;lng?:number;isStatic:boolean;isRegion?:boolean;regionId?:string}>>([])
  const [showSug,     setShowSug]     = useState(false)
  const [sugLoading,  setSugLoading]  = useState(false)
  const [regionId,    setRegionId]    = useState(searchParams.get('regionId') || '')

  const [hoveredSlug,    setHoveredSlug]    = useState<string|null>(null)
  const [selectedPosada, setSelectedPosada] = useState<Posada|null>(null)
  const [mobileTab,      setMobileTab]      = useState<'lista'|'mapa'>('lista')
  // Slugs currently visible in the map viewport (for Airbnb-style pan behaviour)
  const [viewportSlugs,  setViewportSlugs]  = useState<string[]|null>(null)
  const [allPosadas,     setAllPosadas]     = useState<Posada[]>([])

  // Fetch posadas from API on mount
  useEffect(() => {
    fetch('/api/posadas').then(r => r.json()).then(data => {
      if (Array.isArray(data)) {
        setAllPosadas(data)
        // Sin reseñas verificadas, ordenar por valoración no dice nada: empezamos por precio.
        if (!data.some((p: Posada) => p.reviews > 0)) setSort(s => s === 'rating' ? 'precio' : s)
      }
    }).catch(() => {})
  }, [])

  const inputRef  = useRef<HTMLInputElement>(null)
  const dateRef   = useRef<HTMLDivElement>(null)
  const locRef    = useRef<HTMLDivElement>(null)
  const sugRef    = useRef<HTMLDivElement>(null)
  // Teléfono: al abrir sugerencias o fechas, la página baja para que el panel se vea entero.
  useRevealOnMobile(showSug, locRef)
  useRevealOnMobile(showDate, dateRef)
  const nomTimer  = useRef<ReturnType<typeof setTimeout>|null>(null)

  // Close panels on outside click
  useEffect(()=>{
    function h(e:MouseEvent){
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) setShowDate(false)
      if (sugRef.current  && !sugRef.current.contains(e.target as Node) && e.target!==inputRef.current) setShowSug(false)
    }
    document.addEventListener('mousedown',h)
    return ()=>document.removeEventListener('mousedown',h)
  },[])

  // Vista previa como en Airbnb: "atrás" (navegador o teléfono) la cierra en vez de salir del buscador,
  // y la página de fondo no se mueve mientras está abierta.
  const drawerOpen = !!selectedPosada
  useEffect(() => {
    if (!drawerOpen) return
    window.history.pushState({ rvDrawer: true }, '')
    const onPop = () => setSelectedPosada(null)
    window.addEventListener('popstate', onPop)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('popstate', onPop)
      document.body.style.overflow = prevOverflow
      // Cerrada con la X, tocando fuera o con Esc: quita la entrada que añadimos.
      if (window.history.state?.rvDrawer) window.history.back()
    }
  }, [drawerOpen])

  // Escape key closes drawer
  useEffect(()=>{
    const h=(e:KeyboardEvent)=>{ if(e.key==='Escape') setSelectedPosada(null) }
    document.addEventListener('keydown',h)
    return ()=>document.removeEventListener('keydown',h)
  },[])

  // Autocomplete: static list + Nominatim
  const fetchSuggestions = useCallback(async (q: string) => {
    if (!q.trim()) { setSuggestions([]); return }
    setSugLoading(true)

    // 1) Static matches
    const ql = q.toLowerCase()
    const staticMatches = venezuelaLocations
      .filter(l=>[l.nombre,...l.aliases].some(a=>a.toLowerCase().includes(ql)))
      .slice(0,4)
      .map(l=>({ label:l.nombre, sub:l.region, lat:l.lat, lng:l.lng, isStatic:true }))

    // 1b) Destinos con posadas publicadas (ej. "Chichi" → Chichiriviche), con el centro de sus posadas.
    const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const byDest = new Map<string, { n: number; lat: number; lng: number; count: number }>()
    for (const p of allPosadas) {
      if (!p.destino || !norm(p.destino).includes(norm(q))) continue
      const d = byDest.get(p.destino) ?? { n: 0, lat: 0, lng: 0, count: 0 }
      d.lat += p.lat; d.lng += p.lng; d.count++; byDest.set(p.destino, d)
    }
    const destMatches = [...byDest.entries()]
      .filter(([nombre]) => !staticMatches.some(s => norm(s.label) === norm(nombre)))
      .slice(0, 3)
      .map(([nombre, d]) => ({ label: nombre, sub: `${d.count} ${d.count === 1 ? 'posada' : 'posadas'}`, lat: d.lat / d.count, lng: d.lng / d.count, isStatic: true }))
    staticMatches.unshift(...destMatches)

    // 2) Region matches
    const regionMatches = findRegionsByQuery(q)
      .slice(0, 3)
      .map(r => ({ label: r.nombre, sub: r.sub, lat: r.lat, lng: r.lng, isStatic: true, isRegion: true, regionId: r.id }))

    // 3) Nominatim via server-side proxy (no CORS / rate-limit issues)
    try {
      const res  = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
      const data: NominatimResult[] = await res.json()

      const nomMatches = data
        .slice(0, 8)
        .map(r => {
          const addr = r.address
          const sub  = [addr?.state, addr?.municipality || addr?.city || addr?.town || addr?.village]
            .filter(Boolean).join(', ') || 'Venezuela'
          const label = r.display_name.split(',')[0].trim()
          return { label, sub, lat: parseFloat(r.lat), lng: parseFloat(r.lon), isStatic: false }
        })
        .filter(n => !staticMatches.some(s => s.label.toLowerCase() === n.label.toLowerCase()))

      setSuggestions([...regionMatches, ...staticMatches, ...nomMatches].slice(0, 8))
    } catch {
      setSuggestions([...regionMatches, ...staticMatches].slice(0, 8))
    }
    setSugLoading(false)
  }, [allPosadas])

  useEffect(()=>{
    if (nomTimer.current) clearTimeout(nomTimer.current)
    if (!query.trim()) { setSuggestions([]); return }
    nomTimer.current = setTimeout(()=>fetchSuggestions(query), 350)
    return ()=>{ if(nomTimer.current) clearTimeout(nomTimer.current) }
  }, [query, fetchSuggestions])

  function selectSuggestion(s:{label:string;sub:string;lat?:number;lng?:number}) {
    setQuery(s.label)
    if (s.lat!==undefined && s.lng!==undefined) {
      setOverrideLat(s.lat); setOverrideLng(s.lng); setOverrideName(s.label)
    } else {
      setOverrideLat(undefined); setOverrideLng(undefined); setOverrideName(undefined)
    }
    setRegionId('')
    setShowSug(false)
  }

  function clearLocation() {
    setQuery(''); setOverrideLat(undefined); setOverrideLng(undefined); setOverrideName(undefined)
    setRegionId(''); setSuggestions([])
  }

  function selectRegion(r: Region) {
    setQuery(r.nombre)
    setOverrideLat(r.lat)
    setOverrideLng(r.lng)
    setOverrideName(r.nombre)
    setRegionId(r.id)
    setShowSug(false)
  }

  // Date label
  const isFlexible = dateMode==='flexibles'
  const dateLabel = isFlexible
    ? flexMonths.length>0
      ? flexMonths.slice(0,2).map(m=>{
          const [y,mo]=m.split('-').map(Number)
          return MONTHS_SHORT[lang][mo-1]+(new Date().getFullYear()!==y?` ${y}`:'')
        }).join(', ')+(flexMonths.length>2?'…':'')
      : flexType==='semanas' && flexWeeks>0
        ? t(flexWeeks>1?'{n} semanas':'{n} semana',{n:flexWeeks})
        : t('Fechas flexibles')
    : checkIn&&checkOut ? `${fmtDate(checkIn,lang)} – ${fmtDate(checkOut,lang)}`
    : checkIn ? `${fmtDate(checkIn,lang)} – ${t('Salida')}`
    : t('Fechas')

  const sliderPct = ((precioMax-40)/(200-40))*100

  // Stable opts reference — only recalculate when search params actually change
  // This breaks the infinite re-render loop caused by searchPosadas returning a new array every render
  const searchResults = useMemo(
    () => searchPosadas(allPosadas, { query, metodoPago, precioMax: precioMax >= 200 ? Infinity : precioMax, sort, overrideLat, overrideLng, overrideName, regionId }),
    [allPosadas, query, metodoPago, precioMax, sort, overrideLat, overrideLng, overrideName, regionId] // eslint-disable-line react-hooks/exhaustive-deps
  )

  // searchKey changes only when the USER issues a new search (not on viewport pan)
  const searchKey = `${query}|${overrideLat}|${overrideLng}|${sort}|${metodoPago}|${precioMax}`

  // Merge viewport posadas (Airbnb pan-to-see behaviour)
  const results = useMemo(() => {
    if (!viewportSlugs || viewportSlugs.length === 0) return searchResults
    const inSearch = new Set(searchResults.map(r => r.posada.slug))
    const extra = allPosadas
      .filter(p => viewportSlugs.includes(p.slug) && !inSearch.has(p.slug))
      .filter(p => precioMax >= 200 || p.precio <= precioMax)
      .filter(p => !metodoPago || PAGO_PUBLICO.some(m => m.toLowerCase().includes(metodoPago.toLowerCase())))
      .map(p => ({ posada: p, distanceKm: null as number | null, isProximity: true }))
    return [...searchResults, ...extra]
  }, [searchResults, viewportSlugs, allPosadas, precioMax, metodoPago]) // eslint-disable-line react-hooks/exhaustive-deps

  const isProximity = searchResults.length > 0 && searchResults.every(r=>r.isProximity)
  const resolvedLoc = overrideName || (query ? resolveLocation(query)?.location.nombre : undefined)

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.09);--sh:0 4px 24px rgba(26,43,76,0.10);--shl:0 16px 52px rgba(26,43,76,0.16);}
        *{margin:0;padding:0;box-sizing:border-box;}
        html,body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);}
        .nav{position:sticky;top:var(--pp-h,0px);z-index:200;display:flex;align-items:center;justify-content:space-between;padding:0.9rem 1.75rem;background:white;border-bottom:1px solid var(--line);}
        .logo{font-size:1.5rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .logo span{color:var(--cacao);}
        .nav-links{display:flex;align-items:center;gap:1rem;}
        .nav-link{font-size:0.85rem;color:var(--muted);text-decoration:none;font-weight:500;transition:color 0.2s;}
        .nav-link:hover{color:var(--indigo);}
        .nav-cta{padding:0.58rem 1rem;border-radius:8px;font-size:0.82rem;font-weight:600;text-decoration:none;background:var(--cacao);color:white;}
        @media(max-width:768px){.nav-links .nav-link{display:none;}}
        .sb-wrap{background:white;border-bottom:1px solid var(--line);padding:0.8rem 1.75rem;position:sticky;top:calc(57px + var(--pp-h,0px));z-index:190;}
        .sb-bar{display:flex;align-items:stretch;border:1.5px solid var(--line);border-radius:10px;background:white;box-shadow:var(--sh);max-width:860px;margin:0 auto;overflow:visible;position:relative;}
        .sb-seg{flex:1;position:relative;display:flex;flex-direction:column;justify-content:center;padding:0.62rem 1rem;border-right:1.5px solid var(--line);cursor:pointer;transition:background 0.17s;min-width:0;}
        .sb-seg:last-of-type{border-right:none;}
        .sb-seg:hover,.sb-seg.open{background:rgba(26,43,76,0.03);}
        .sb-seg.open{background:rgba(230,126,34,0.05);}
        .sb-lbl{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.14rem;}
        .sb-val{font-size:0.86rem;font-weight:500;color:var(--indigo);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .sb-ph{color:var(--muted)!important;font-weight:400!important;}
        .sb-loc-row{display:flex;align-items:center;gap:0.4rem;}
        .sb-txt{border:none;outline:none;font-size:0.86rem;font-family:inherit;font-weight:500;color:var(--indigo);background:transparent;flex:1;padding:2px 0 3px;line-height:1.4;height:auto;min-width:0;}
        .sb-txt::placeholder{color:var(--muted);font-weight:400;}
        .sb-clear{background:none;border:none;cursor:pointer;color:var(--muted);font-size:0.9rem;padding:0 0.1rem;flex-shrink:0;display:flex;align-items:center;transition:color 0.15s;}
        .sb-clear:hover{color:var(--indigo);}
        .sb-go{flex-shrink:0;display:flex;align-items:center;gap:0.42rem;padding:0 1.05rem;margin:0.32rem;border-radius:12px;background:var(--cacao);color:white;border:none;font-size:0.86rem;font-weight:700;font-family:inherit;cursor:pointer;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;white-space:nowrap;min-height:40px;}
        .sb-go:hover{background:var(--cacao-dark);}
        @media(max-width:680px){.sb-bar{flex-direction:column;border-radius:10px;}.sb-seg{border-right:none;border-bottom:1.5px solid var(--line);}.sb-seg:last-of-type{border-bottom:none;}.sb-go{margin:0.38rem;justify-content:center;}}
        /* Suggestion dropdown */
        .sb-drop{position:absolute;top:calc(100% + 9px);left:0;background:white;border:1.5px solid var(--line);border-radius:10px;box-shadow:var(--shl);z-index:300;overflow:hidden;min-width:300px;max-height:380px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(26,43,76,0.15) transparent;}
        /* Ensure dropdowns always clear the map below */
        .sb-bar{overflow:visible!important;}
        .sb-sug-row{display:flex;align-items:center;gap:0.65rem;padding:0.72rem 1rem;font-size:0.85rem;color:var(--indigo);cursor:pointer;transition:background 0.12s;}
        .sb-sug-row:hover{background:rgba(26,43,76,0.04);}
        .sb-sug-icon{font-size:0.85rem;flex-shrink:0;}
        .sb-sug-main{flex:1;min-width:0;}
        .sb-sug-name{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .sb-sug-sub{font-size:0.71rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .sb-sug-badge{font-size:0.6rem;font-weight:700;padding:0.15rem 0.4rem;border-radius:999px;background:rgba(230,126,34,0.12);color:var(--cacao);flex-shrink:0;}
        .sb-sug-loading{padding:0.8rem 1rem;font-size:0.82rem;color:var(--muted);display:flex;align-items:center;gap:0.5rem;}
        .sb-sug-hdr{padding:0.62rem 1rem 0.3rem;font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);}
        .sb-sug-section-hdr{padding:0.55rem 1rem 0.2rem;font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);border-top:1px solid var(--line);margin-top:0.2rem;}
        /* Date picker panel */
        .sb-date-drop{position:absolute;top:calc(100% + 9px);left:50%;transform:translateX(-50%);background:white;border:1.5px solid var(--line);border-radius:12px;box-shadow:var(--shl);z-index:300;padding:1.05rem;min-width:min(640px,90vw);}
        @media(max-width:640px){.sb-date-drop{left:0;transform:none;min-width:calc(100vw - 2rem);}}
        .sb-modes{display:flex;gap:0.32rem;background:rgba(26,43,76,0.05);border-radius:999px;padding:0.24rem;margin-bottom:0.9rem;}
        .sb-mode{flex:1;padding:0.43rem;border-radius:999px;font-size:0.8rem;font-weight:600;font-family:inherit;border:none;background:transparent;color:var(--muted);cursor:pointer;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;}
        .sb-mode.on{background:white;color:var(--indigo);box-shadow:0 2px 7px rgba(0,0,0,0.08);}
        /* Payment dropdown */
        .sb-pay-drop{position:absolute;top:calc(100% + 9px);right:0;left:auto;background:white;border:1.5px solid var(--line);border-radius:10px;box-shadow:var(--shl);z-index:300;min-width:210px;overflow:hidden;}
        .sb-pay-row{display:flex;align-items:center;justify-content:space-between;padding:0.76rem 1.1rem;font-size:0.86rem;font-weight:500;color:var(--indigo);cursor:pointer;transition:background 0.13s;gap:0.45rem;}
        .sb-pay-row:hover{background:rgba(26,43,76,0.04);}
        .sb-pay-row.sel{color:var(--cacao);font-weight:700;}
        /* Calendar */
        .cal-wrap{padding:0.15rem 0;}
        .cal-nav{display:flex;align-items:center;margin-bottom:0.62rem;}
        .cal-nav-btn{width:28px;height:28px;border-radius:50%;border:1.5px solid var(--line);background:white;color:var(--indigo);font-size:0.95rem;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform 0.16s var(--ease-out),background-color 0.16s ease,color 0.16s ease,border-color 0.16s ease,box-shadow 0.16s ease,opacity 0.16s ease;flex-shrink:0;}
        .cal-nav-btn:hover{background:var(--indigo);color:white;border-color:var(--indigo);}
        .cal-double{display:grid;grid-template-columns:1fr 1fr;gap:1.1rem;}
        .cal-single{display:grid;grid-template-columns:1fr;}
        @media(max-width:520px){.cal-double{grid-template-columns:1fr;}}
        .cal-mname{font-size:0.85rem;font-weight:700;color:var(--indigo);text-align:center;margin-bottom:0.55rem;}
        .cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;}
        .cal-dname{font-size:0.62rem;font-weight:600;color:var(--muted);text-align:center;padding:0.16rem 0;}
        .cal-day{aspect-ratio:1;border-radius:50%;border:none;background:transparent;font-size:0.78rem;font-weight:500;color:var(--indigo);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform 0.12s var(--ease-out),background-color 0.12s ease,color 0.12s ease,border-color 0.12s ease,box-shadow 0.12s ease,opacity 0.12s ease;}
        .cal-day:hover:not(.dis){background:rgba(26,43,76,0.07);}
        .cal-day.dis{color:rgba(26,43,76,0.22);cursor:default;}
        .cal-day.st,.cal-day.en{background:var(--indigo)!important;color:white!important;font-weight:700;}
        .cal-day.rng{background:rgba(26,43,76,0.08);border-radius:0;}
        .cal-day.rl{border-radius:50% 0 0 50%;}
        .cal-day.rr{border-radius:0 50% 50% 0;}
        .cal-day.hov{background:rgba(26,43,76,0.05);}
        .cal-footer{display:flex;align-items:center;justify-content:space-between;margin-top:0.85rem;padding-top:0.85rem;border-top:1px solid var(--line);}
        .cal-summary{font-size:0.8rem;color:var(--muted);}
        .cal-clear{font-size:0.78rem;font-weight:600;color:var(--indigo);background:none;border:none;cursor:pointer;font-family:inherit;text-decoration:underline;}
        /* Flexible picker */
        .flex-picker{padding:0.1rem 0;}
        .flex-tabs{display:flex;gap:0.35rem;background:rgba(26,43,76,0.05);border-radius:999px;padding:0.25rem;margin-bottom:0.9rem;}
        .flex-tab{flex:1;padding:0.45rem;border-radius:999px;font-size:0.81rem;font-weight:600;font-family:inherit;border:none;background:transparent;color:var(--muted);cursor:pointer;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;}
        .flex-tab.on{background:white;color:var(--indigo);box-shadow:0 2px 7px rgba(0,0,0,0.08);}
        .flex-hint{font-size:0.8rem;color:var(--muted);margin-bottom:0.75rem;}
        .flex-months-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:0.5rem;margin-bottom:0.75rem;}
        @media(max-width:480px){.flex-months-grid{grid-template-columns:repeat(3,1fr);}}
        .flex-month{border:1.5px solid var(--line);border-radius:12px;padding:0.62rem 0.5rem;cursor:pointer;background:white;font-family:inherit;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;display:flex;flex-direction:column;align-items:center;gap:0.15rem;}
        .flex-month:hover{border-color:var(--indigo);}
        .flex-month.on{border-color:var(--indigo);background:var(--indigo);}
        .flex-month.on .flex-month-name,.flex-month.on .flex-month-year{color:white;}
        .flex-month-name{font-size:0.86rem;font-weight:700;color:var(--indigo);}
        .flex-month-year{font-size:0.68rem;color:var(--muted);}
        .flex-clear-row{display:flex;justify-content:flex-end;}
        .flex-clear{font-size:0.78rem;font-weight:600;color:var(--muted);background:none;border:none;cursor:pointer;font-family:inherit;text-decoration:underline;}
        .flex-weeks-row{display:flex;gap:0.5rem;flex-wrap:wrap;}
        .flex-week-chip{padding:0.5rem 1rem;border-radius:999px;border:1.5px solid var(--line);background:white;font-size:0.82rem;font-weight:600;font-family:inherit;color:var(--muted);cursor:pointer;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;}
        .flex-week-chip:hover{border-color:var(--indigo);color:var(--indigo);}
        .flex-week-chip.on{background:var(--indigo);color:white;border-color:var(--indigo);}
        /* Layout */
        .page-wrap{display:flex;height:calc(100dvh - 57px - 62px - var(--pp-h,0px));}
        .list-col{width:52%;min-width:310px;overflow-y:auto;padding:1.05rem 1.2rem 5rem;scrollbar-width:thin;scrollbar-color:rgba(26,43,76,0.15) transparent;}
        .map-col{flex:1;padding:0.65rem;background:var(--sand);position:relative;z-index:0;isolation:isolate;}
        .map-inner{width:100%;height:100%;border-radius:12px;overflow:hidden;box-shadow:var(--sh);}

        /* ── Mobile: full-screen map tab ─────────────────────────────────── */
        @media(max-width:860px){
          /* list view */
          .page-wrap{height:auto;flex-direction:column;}
          .list-col{width:100%;overflow-y:visible;padding:1rem 1rem 5rem;}
          /* map col hidden by default; fills the screen when active */
          .map-col{
            display:none;
            position:fixed;
            inset:var(--pp-h,0px) 0 0 0;
            padding:0;
            z-index:10;
            background:white;
          }
          .map-col.show{display:block;}
          .map-inner{border-radius:0;box-shadow:none;}
          .list-col.hide{display:none;}
        }

        /* Floating Lista/Mapa toggle */
        .m-tabs{display:none;position:fixed;bottom:1.5rem;left:50%;transform:translateX(-50%);background:var(--indigo);border-radius:999px;padding:0.32rem;gap:0.18rem;box-shadow:0 8px 28px rgba(26,43,76,0.35);z-index:50;}
        .m-tab{padding:0.52rem 1.15rem;border-radius:999px;font-size:0.81rem;font-weight:600;font-family:inherit;border:none;cursor:pointer;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;color:rgba(255,255,255,0.52);background:transparent;display:flex;align-items:center;gap:0.3rem;}
        .m-tab.on{background:white;color:var(--indigo);}
        @media(max-width:860px){.m-tabs{display:flex;}}
        @media(max-width:767px){.m-tabs{bottom:calc(76px + env(safe-area-inset-bottom));}}
        /* Price */
        .price-box{background:white;border:1.5px solid var(--line);border-radius:10px;padding:0.88rem 1.1rem;margin-bottom:1rem;}
        .price-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:0.52rem;}
        .price-lbl{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);}
        .price-val{font-size:0.92rem;font-weight:800;color:var(--indigo);}
        .price-val small{font-size:0.68rem;font-weight:400;color:var(--muted);}
        .sl-wrap{position:relative;}
        .sl-track{position:absolute;top:50%;transform:translateY(-50%);left:0;height:3px;border-radius:3px;pointer-events:none;background:linear-gradient(to right,var(--cacao) ${sliderPct}%,rgba(26,43,76,0.12) ${sliderPct}%);width:100%;}
        .slider{width:100%;appearance:none;-webkit-appearance:none;background:transparent;height:20px;cursor:pointer;position:relative;z-index:1;}
        .slider::-webkit-slider-thumb{-webkit-appearance:none;width:17px;height:17px;border-radius:50%;background:var(--cacao);border:3px solid white;box-shadow:0 2px 7px rgba(230,126,34,0.35);cursor:pointer;}
        .slider::-moz-range-thumb{width:17px;height:17px;border-radius:50%;background:var(--cacao);border:3px solid white;box-shadow:0 2px 7px rgba(230,126,34,0.35);}
        .price-ends{display:flex;justify-content:space-between;font-size:0.66rem;color:var(--muted);margin-top:0.1rem;}
        /* Results */
        .res-hdr{margin-bottom:0.88rem;}
        .res-count{font-size:0.82rem;color:var(--muted);margin-bottom:0.62rem;}
        .res-count strong{color:var(--indigo);font-weight:700;}
        .sort-row{display:flex;align-items:center;gap:0.32rem;flex-wrap:wrap;}
        .sort-lbl{font-size:0.72rem;color:var(--muted);}
        .sort-chip{padding:0.3rem 0.72rem;border-radius:999px;font-size:0.76rem;font-weight:600;font-family:inherit;border:1.5px solid var(--line);background:white;color:var(--muted);cursor:pointer;transition:transform 0.16s var(--ease-out),background-color 0.16s ease,color 0.16s ease,border-color 0.16s ease,box-shadow 0.16s ease,opacity 0.16s ease;}
        .sort-chip.on{background:var(--indigo);color:white;border-color:var(--indigo);}
        .sort-chip:hover:not(.on){border-color:rgba(26,43,76,0.2);color:var(--indigo);}
        /* Proximity */
        .prox-box{display:flex;align-items:flex-start;gap:0.68rem;background:rgba(230,126,34,0.07);border:1.5px solid rgba(230,126,34,0.2);border-radius:10px;padding:0.82rem 0.95rem;margin-bottom:0.95rem;}
        .prox-icon{font-size:1.15rem;flex-shrink:0;}
        .prox-txt p{font-size:0.86rem;font-weight:600;color:var(--indigo);margin-bottom:0.13rem;}
        .prox-txt span{font-size:0.78rem;color:var(--muted);}
        /* Cards */
        .cards{display:flex;flex-direction:column;gap:1rem;}
        .card{background:#fff;border:1px solid rgba(26,43,76,0.07);border-radius:16px !important;overflow:hidden;display:flex;height:188px;box-shadow:0 1px 2px rgba(26,43,76,0.04),0 6px 20px rgba(26,43,76,0.05);transition:transform .28s var(--ease-out),box-shadow .28s ease,border-color .28s ease;cursor:pointer;}
        .card *{border-radius:0}
        @media(hover:hover) and (pointer:fine){ .card:hover,.card.hov{box-shadow:0 2px 4px rgba(26,43,76,0.04),0 18px 40px rgba(26,43,76,0.11);transform:translateY(-2px);border-color:rgba(230,126,34,0.22);} }
        .c-img{width:clamp(130px,38%,236px);flex-shrink:0;position:relative;overflow:hidden;background:#EEE9E1;}
        .c-img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .6s var(--ease-out);display:block;}
        @media(hover:hover) and (pointer:fine){ .card:hover .c-img img,.card.hov .c-img img{transform:scale(1.04);} }
        .c-demo{position:absolute;top:.6rem;left:.6rem;background:rgba(255,255,255,.92);color:var(--indigo);font-size:.62rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:.22rem .55rem;border-radius:999px !important;}
        .c-body{flex:1;padding:1.05rem 1.25rem 1rem;display:flex;flex-direction:column;min-width:0;}
        .c-eyebrow{display:flex;align-items:center;gap:.4rem;font-size:.66rem;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#8A6A4B;margin-bottom:.35rem;white-space:nowrap;overflow:hidden;}
        .c-dot{opacity:.5}
        .c-place{display:inline-flex;align-items:center;gap:.25rem;overflow:hidden;text-overflow:ellipsis;color:rgba(26,43,76,.5)}
        .c-place svg{color:var(--cacao);flex-shrink:0}
        .c-name{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:1.14rem;font-weight:700;letter-spacing:-.02em;color:var(--indigo);line-height:1.28;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}
        .c-rate{display:flex;align-items:center;gap:.3rem;margin-top:.35rem;font-size:.78rem;color:var(--indigo)}
        .c-rate b{font-weight:700}
        .c-star{color:#E67E22}
        .c-rcount{color:rgba(26,43,76,.5)}
        .c-new{font-size:.68rem;font-weight:600;color:#067647;background:rgba(6,118,71,.08);padding:.14rem .5rem;border-radius:999px !important;}
        .c-tags{display:flex;gap:.3rem;flex-wrap:wrap;max-height:1.45rem;overflow:hidden;margin:.6rem 0 0;}
        .ctag{font-size:.68rem;padding:.2rem .55rem;border-radius:999px !important;background:#F6F2EC;color:rgba(26,43,76,.7);white-space:nowrap;}
        .c-more{background:transparent;color:rgba(26,43,76,.45)}
        .c-foot{display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:.6rem;}
        .c-price{display:inline-flex;align-items:baseline;gap:.15rem;background:var(--indigo);color:#fff;border-radius:10px !important;padding:.34rem .7rem;white-space:nowrap}
        .c-price b{font-size:.95rem;font-weight:800}
        .c-unit{font-size:.7rem;font-weight:400;opacity:.85}
        .c-cta{font-size:.78rem;font-weight:600;color:var(--cacao);display:inline-flex;align-items:center;gap:.3rem;white-space:nowrap}
        .c-cta i{font-style:normal;transition:transform .2s}
        @media(hover:hover) and (pointer:fine){ .card:hover .c-cta i,.card.hov .c-cta i{transform:translateX(3px)} }
        .c-pay{display:flex;gap:0.23rem;flex-wrap:wrap;margin-top:0.35rem;}
        .ptag{font-size:0.64rem;background:rgba(26,43,76,0.05);padding:0.12rem 0.38rem;border-radius:6px;color:var(--muted);}
        @media(max-width:500px){.card{flex-direction:column;height:auto;}.c-img{width:100%;height:190px;}.c-body{padding:.95rem 1rem .9rem}}
        .empty{text-align:center;padding:3.5rem 1.5rem;}
        .empty p{font-size:1.02rem;font-weight:700;color:var(--indigo);margin-bottom:0.32rem;}
        .empty span{font-size:0.84rem;color:var(--muted);}
        /* Drawer */
        .drw-overlay{position:fixed;inset:0;background:rgba(15,27,48,0.48);z-index:1100;overscroll-behavior:contain;backdrop-filter:blur(4px);display:flex;justify-content:flex-end;}
        @media(max-width:660px){.drw-overlay{align-items:flex-end;}}
        .drw{background:white;width:min(450px,96vw);height:100dvh;display:flex;flex-direction:column;box-shadow:-20px 0 80px rgba(0,0,0,0.18);animation:drwIn 0.28s cubic-bezier(0.16,1,0.3,1) both;overflow:hidden;position:relative;}
        @media(max-width:660px){.drw{width:100%;height:92dvh;max-height:calc(100dvh - 12px);border-radius:12px 20px 0 0;animation:drwUp 0.28s cubic-bezier(0.16,1,0.3,1) both;}}
        @keyframes drwIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
        @keyframes drwUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
        .drw-close{position:absolute;top:0.85rem;right:0.85rem;z-index:10;width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,0.92);border:1px solid rgba(0,0,0,0.1);backdrop-filter:blur(6px);cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.14);transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;}
        @media(hover:hover) and (pointer:fine){ .drw-close:hover{transform:scale(1.04);background:white;} }
        .drw-gal{flex-shrink:0;height:220px;position:relative;overflow:hidden;background:#EEE9E1;}
        .drw-img{width:100%;height:100%;object-fit:cover;display:block;}
        .drw-dots{position:absolute;bottom:0.65rem;left:50%;transform:translateX(-50%);display:flex;gap:0.32rem;}
        .drw-dot{width:6px;height:6px;border-radius:50%;border:none;background:rgba(255,255,255,0.48);cursor:pointer;padding:0;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        .drw-dot.on{background:white;width:16px;border-radius:3px;}
        .drw-arrow{position:absolute;top:50%;transform:translateY(-50%);width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,0.9);border:none;cursor:pointer;font-size:1rem;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.14);transition:transform 0.16s var(--ease-out),background-color 0.16s ease,color 0.16s ease,border-color 0.16s ease,box-shadow 0.16s ease,opacity 0.16s ease;}
        @media(hover:hover) and (pointer:fine){ .drw-arrow:hover{background:white;transform:translateY(-50%) scale(1.04);} }
        .drw-arrow.left{left:0.65rem;}
        .drw-arrow.right{right:0.65rem;}
        .drw-tipo-badge{position:absolute;bottom:0.65rem;left:0.7rem;background:rgba(26,43,76,0.72);color:white;font-size:0.62rem;font-weight:700;padding:0.22rem 0.6rem;border-radius:999px;backdrop-filter:blur(3px);}
        .drw-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:1.15rem 1.3rem calc(2rem + env(safe-area-inset-bottom,0px));scrollbar-width:thin;scrollbar-color:rgba(26,43,76,0.15) transparent;}
        .drw-header{display:flex;align-items:flex-start;justify-content:space-between;gap:0.7rem;margin-bottom:0.6rem;}
        .drw-name{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-size:1.25rem;font-weight:700;letter-spacing:-.02em;color:var(--indigo);line-height:1.2;}
        .drw-meta{display:flex;align-items:center;gap:0.38rem;margin-top:0.32rem;flex-wrap:wrap;}
        .drw-stars{font-size:0.78rem;color:#F59E0B;}
        .drw-rnum{font-size:0.81rem;font-weight:700;color:var(--indigo);}
        .drw-rrev,.drw-rooms{font-size:0.75rem;color:var(--muted);}
        .drw-price-block{text-align:right;flex-shrink:0;}
        .drw-price{font-size:1.45rem;font-weight:800;color:var(--indigo);display:block;}
        .drw-old{font-size:.85rem;color:var(--muted);text-decoration:line-through;display:block}
        .promo-pill{display:inline-block;margin-top:.2rem;font-size:.7rem;font-weight:800;color:#067647;background:rgba(6,118,71,.1);padding:.12rem .45rem;border-radius:99px}
        .c-old{font-weight:500;color:rgba(255,255,255,.6);text-decoration:line-through;margin-right:.25rem;font-size:.72rem}
        .promo-bar{background:rgba(6,118,71,.07);border:1px solid rgba(6,118,71,.22);color:#067647;border-radius:10px;padding:.6rem .8rem;font-size:.82rem;font-weight:600;line-height:1.45;margin:0 0 .8rem}
        .promo-bar a{color:#067647;text-decoration:underline;font-weight:800;margin-left:.2rem}
        .drw-unit{font-size:0.74rem;color:var(--muted);}
        .drw-tags{display:flex;gap:0.28rem;flex-wrap:wrap;margin-bottom:0.7rem;}
        .drw-tag{font-size:0.67rem;padding:0.18rem 0.5rem;border-radius:999px;border:1px solid var(--line);color:var(--muted);}
        .drw-desc{font-size:0.84rem;color:var(--muted);line-height:1.62;}
        .drw-div{height:1px;background:var(--line);margin:1rem 0;}
        .drw-sec-title{font-size:0.78rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.65rem;}
        .drw-dates-bar{display:flex;align-items:center;border:1.5px solid var(--line);border-radius:10px;overflow:hidden;cursor:pointer;transition:border-color 0.2s;margin-bottom:0.65rem;}
        .drw-dates-bar:hover{border-color:rgba(230,126,34,0.38);}
        .drw-date-seg{flex:1;padding:0.7rem 0.85rem;}
        .drw-date-lbl{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);display:block;margin-bottom:0.15rem;}
        .drw-date-val{font-size:0.86rem;font-weight:600;color:var(--indigo);}
        .drw-date-val.ph{color:var(--muted);font-weight:400;}
        .drw-pay-sel{display:flex;align-items:center;justify-content:space-between;border:1.5px solid var(--line);border-radius:12px;padding:0.76rem 0.95rem;cursor:pointer;font-size:0.85rem;font-weight:500;color:var(--indigo);transition:border-color 0.2s;margin-bottom:0.48rem;}
        .drw-pay-sel:hover{border-color:rgba(230,126,34,0.38);}
        .drw-pay-sel .ph{color:var(--muted);font-weight:400;}
        .drw-pay-opts{background:white;border:1.5px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:0.55rem;}
        .drw-pay-opt{display:flex;align-items:center;padding:0.72rem 0.95rem;font-size:0.84rem;color:var(--indigo);cursor:pointer;transition:background 0.12s;}
        .drw-pay-opt:hover{background:rgba(26,43,76,0.04);}
        .drw-pay-opt.sel{color:var(--cacao);font-weight:700;}
        .drw-accepted{display:flex;gap:0.28rem;flex-wrap:wrap;margin-bottom:0.2rem;}
        .drw-pay-badge{font-size:0.66rem;background:rgba(26,43,76,0.05);padding:0.16rem 0.46rem;border-radius:7px;color:var(--muted);}
        .drw-price-summary{background:rgba(26,43,76,0.03);border-radius:12px;padding:0.85rem;margin-bottom:0.95rem;}
        .dps-row{display:flex;justify-content:space-between;font-size:0.84rem;color:var(--muted);margin-bottom:0.38rem;}
        .dps-total{display:flex;justify-content:space-between;font-size:0.93rem;font-weight:700;color:var(--indigo);padding-top:0.48rem;border-top:1px solid var(--line);}
        .drw-ctas{display:flex;flex-direction:column;gap:0.6rem;margin-bottom:1rem;}
        .drw-btn-res{width:100%;padding:0.95rem;border-radius:10px;background:var(--cacao);color:white;border:none;font-size:0.93rem;font-weight:700;font-family:inherit;cursor:pointer;box-shadow:0 7px 22px rgba(230,126,34,0.27);transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        @media(hover:hover) and (pointer:fine){ .drw-btn-res:hover{background:var(--cacao-dark);transform:translateY(-1px);} }
        .drw-btn-det{display:block;text-align:center;padding:0.82rem;border-radius:10px;border:1.5px solid var(--line);color:var(--indigo);text-decoration:none;font-size:0.85rem;font-weight:600;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;}
        .drw-btn-det:hover{border-color:var(--indigo);background:rgba(26,43,76,0.03);}
        .drw-host{display:flex;align-items:center;gap:0.8rem;background:rgba(26,43,76,0.03);border-radius:12px;padding:0.82rem;}
        .drw-host-name{font-size:0.84rem;font-weight:600;color:var(--indigo);}
        .drw-host-info{font-size:0.74rem;color:var(--muted);margin-top:0.12rem;}

        /* Pulsación: el botón se hunde un poco (gana al hover que lo levanta). */
        .drw-btn-res:active{transform:scale(0.97);}
        .sb-go:active{transform:scale(0.97);}
        .card:active{transform:scale(0.99);}

        /* El segmento activo del buscador se marca al enfocarlo con teclado. */
        .sb-seg:focus-within{background:rgba(230,126,34,0.07);}

        /* ── Teléfono: la barra no se queda fija tapando la lista; paneles que caben ── */
        .sb-seg{scroll-margin-top:calc(var(--pp-h,0px) + 70px);}
        @media(max-width:680px){
          .sb-wrap{position:static;padding:.6rem 1rem;}
          .sb-txt,.sb-val{font-size:16px!important;} /* 16px: iOS no hace zoom al escribir */
          .sb-drop,.sb-date-drop{left:0;right:0;min-width:0;width:auto;transform:none;max-height:calc(100dvh - var(--pp-h,0px) - 70px - 80px - 72px);overflow-y:auto;overscroll-behavior:contain;}
          .sb-date-drop{padding:.85rem;}
          .cal-double{grid-template-columns:1fr;}
          .cal-double > :nth-child(2){display:none;} /* un mes a la vez */
          .cal-grid{max-width:320px;margin:0 auto;}
          .cal-day{aspect-ratio:auto;height:38px;font-size:.85rem;}
        }
      `}</style>

      {/* NAV */}
      <nav className="nav">
        <Link href="/" className="logo">RESER<span>-VE</span></Link>
        <div className="nav-links">
          <Link href="/#destinos" className="nav-link">{t("Destinos")}</Link>
          <Link href="/posaderos" className="nav-link">{t("Posaderos")}</Link>
          <Link href="/#como-funciona" className="nav-link">{t("Cómo funciona")}</Link>
          <NavUser />
        </div>
      </nav>

      {/* SEARCH BAR */}
      <div className="sb-wrap">
        <div className="sb-bar">
          {/* Location */}
          <div className="sb-seg" style={{flex:'1.6'}} ref={locRef}>
            <div className="sb-lbl">{t("Destino")}</div>
            <div className="sb-loc-row">
              <input ref={inputRef} className="sb-txt" aria-label={t('Destino')} placeholder={t('¿A dónde vas?')} value={query}
                onChange={e=>{setQuery(e.target.value);setOverrideLat(undefined);setOverrideLng(undefined);setShowSug(true)}}
                onFocus={()=>setShowSug(true)} autoComplete="off"/>
              {query && <button className="sb-clear" onClick={clearLocation} aria-label={t('Borrar')}>✕</button>}
            </div>
            {showSug && (
              <div className="sb-drop" ref={sugRef}>
                {query === '' ? (
                  /* Pre-state */
                  <>
                    <div className="sb-sug-hdr">{t("Sugerencias de destinos")}</div>
                    <div className="sb-sug-row" onMouseDown={()=>{clearLocation();setShowSug(false)}}>
                      <span className="sb-sug-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></span>
                      <div className="sb-sug-main">
                        <div className="sb-sug-name">{t("Buscar en toda Venezuela")}</div>
                        <div className="sb-sug-sub">{t("Ver todas las posadas disponibles")}</div>
                      </div>
                    </div>
                    <div className="sb-sug-section-hdr">{t("Popular")}</div>
                    {['Los Roques','Isla Margarita','Canaima','Mochima','Caracas','Choroní','Mérida'].map(name => {
                      const loc = venezuelaLocations.find(l=>l.nombre===name)
                      if (!loc) return null
                      return (
                        <div key={name} className="sb-sug-row" onMouseDown={()=>selectSuggestion({label:name,sub:loc.region,lat:loc.lat,lng:loc.lng})}>
                          <span className="sb-sug-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="#5E6A7D"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg></span>
                          <div className="sb-sug-main">
                            <div className="sb-sug-name">{name}</div>
                            <div className="sb-sug-sub">{t(loc.region)}</div>
                          </div>
                        </div>
                      )
                    })}
                    <div className="sb-sug-section-hdr">{t("Regiones")}</div>
                    {regions.map(r=>(
                      <div key={r.id} className="sb-sug-row" onMouseDown={()=>selectRegion(r)}>
                        <span className="sb-sug-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg></span>
                        <div className="sb-sug-main">
                          <div className="sb-sug-name">{t(r.nombre)}</div>
                          <div className="sb-sug-sub">{r.sub}</div>
                        </div>
                        <span className="sb-sug-badge">{t("Región")}</span>
                      </div>
                    ))}
                  </>
                ) : (
                  /* Query typed */
                  <>
                    {sugLoading && suggestions.length===0 && (
                      <div className="sb-sug-loading">
                        <span>⟳</span> {t('Buscando en Venezuela…')}
                      </div>
                    )}
                    {suggestions.map((s,i)=>(
                      <div key={i} className="sb-sug-row" onMouseDown={()=>s.isRegion&&s.regionId ? selectRegion({id:s.regionId,nombre:s.label,lat:s.lat!,lng:s.lng!,sub:s.sub,keywords:[]}) : selectSuggestion(s)}>
                        <span className="sb-sug-icon">
                          {s.isRegion
                            ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5E6A7D" strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>
                            : <svg width="14" height="14" viewBox="0 0 24 24" fill="#5E6A7D"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                          }
                        </span>
                        <div className="sb-sug-main">
                          <div className="sb-sug-name">{s.isRegion ? t(s.label) : s.label}</div>
                          <div className="sb-sug-sub">{s.sub}</div>
                        </div>
                        {s.isRegion
                          ? <span className="sb-sug-badge">{t("Región")}</span>
                          : s.isStatic && <span className="sb-sug-badge">{t("Popular")}</span>
                        }
                      </div>
                    ))}
                    {!sugLoading && suggestions.length===0 && query.length>1 && (
                      <div className="sb-sug-loading">{t('Sin resultados para «{q}»',{q:query})}</div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Dates */}
          <div className={`sb-seg${showDate?' open':''}`} style={{flex:'1.3'}} ref={dateRef}
            onClick={()=>setShowDate(v=>!v)}>
            <div className="sb-lbl">{t("Fechas")}</div>
            <div className={`sb-val${!checkIn&&!isFlexible?' sb-ph':''}`}>{dateLabel}</div>
            {showDate && (
              <div className="sb-date-drop" onClick={e=>e.stopPropagation()}>
                <div className="sb-modes">
                  <button className={`sb-mode${dateMode==='exactas'?' on':''}`} onClick={()=>setDateMode('exactas')}>{t("Fechas exactas")}</button>
                  <button className={`sb-mode${dateMode==='flexibles'?' on':''}`} onClick={()=>setDateMode('flexibles')}>{t("Fechas flexibles")}</button>
                </div>
                {dateMode==='exactas'
                  ? <Calendar checkIn={checkIn} checkOut={checkOut} onCheckIn={setCheckIn} onCheckOut={setCheckOut}/>
                  : <FlexiblePicker flexType={flexType} onFlexType={setFlexType} flexMonths={flexMonths} onFlexMonths={setFlexMonths} flexWeeks={flexWeeks} onFlexWeeks={setFlexWeeks}/>
                }
              </div>
            )}
          </div>

          <button className="sb-go" onClick={()=>{setShowSug(false);setShowDate(false)}}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            {t("Buscar")}
          </button>
        </div>
      </div>

      {/* MAIN */}
      <div className="page-wrap">
        <div className={`list-col${mobileTab==='mapa'?' hide':''}`}>
          <div className="price-box">
            <div className="price-row">
              <span className="price-lbl">{t("Precio máximo / noche")}</span>
              <span className="price-val">{precioMax >= 200 ? t('Sin límite') : <>${precioMax} <small>USD</small></>}</span>
            </div>
            <div className="sl-wrap">
              <div className="sl-track"/>
              <input type="range" className="slider" aria-label={t('Precio máximo / noche')} min={40} max={200} step={5} value={precioMax} onChange={e=>setPrecioMax(Number(e.target.value))}/>
            </div>
            <div className="price-ends"><span>$40</span><span>$200+</span></div>
          </div>

          {promo?.eligible ? (
            <div className="promo-bar" role="note">🎁 {t('Tienes {pct}% de descuento en tu primera reserva. Los precios ya lo incluyen.',{pct:promo.pct})}</div>
          ) : promo?.active && !promo.loggedIn ? (
            <div className="promo-bar" role="note">🎁 {t('Regístrate antes del 31 de diciembre y tu primera reserva tiene un {pct}% de descuento.',{pct:promo.pct})} <Link href="/register">{t('Crear cuenta')}</Link></div>
          ) : null}
          <div className="res-hdr">
            <p className="res-count">
              <strong>{results.length}</strong> {t(results.length!==1?'posadas encontradas':'posada encontrada')}
              {resolvedLoc&&` ${t('cerca de {place}',{place:resolvedLoc})}`}
            </p>
            <div className="sort-row">
              <span className="sort-lbl">{t("Ordenar:")}</span>
              {([...(allPosadas.some(p=>p.reviews>0)?[{v:'rating',l:t('Valoración')}]:[]),{v:'precio',l:t('Precio')},...(results.some(r=>r.distanceKm!==null)?[{v:'distancia',l:t('Distancia')}]:[])] as {v:string,l:string}[]).map(({v,l})=>(
                <button key={v} className={`sort-chip${sort===v?' on':''}`} onClick={()=>setSort(v as any)}>{l}</button>
              ))}
            </div>
          </div>

          {isProximity&&query&&(
            <div className="prox-box">
              <div className="prox-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></div>
              <div className="prox-txt">
                <p>{t('No hay posadas exactas en «{q}»',{q:query})}</p>
                <span>{resolvedLoc?t('Mostrando las más cercanas a {place}',{place:resolvedLoc}):t('Mostrando las más cercanas')}</span>
              </div>
            </div>
          )}

          {results.length===0 ? (
            <div className="empty"><p>{t("Sin resultados")}</p><span>{t("Prueba con otro destino o ajusta los filtros")}</span></div>
          ) : (
            <div className="cards">
              {results.map(({posada:p,distanceKm,isProximity:isProx})=>(
                <div key={p.slug}
                  className={`card${hoveredSlug===p.slug?' hov':''}`}
                  onMouseEnter={()=>setHoveredSlug(p.slug)}
                  onMouseLeave={()=>setHoveredSlug(null)}
                  onClick={()=>setSelectedPosada(p)}
                >
                  <div className="c-img">
                    <FotoPosada src={p.imgs[0]} sizes="(max-width:500px) 70vw, 236px" alt={p.nombre} loading="lazy"/>
                    {p.isDemo && <div className="c-demo">{t('Ejemplo')}</div>}
                  </div>
                  <div className="c-body">
                    <div className="c-eyebrow">
                      <span>{t(p.tipo)}</span>
                      <span className="c-dot" aria-hidden>·</span>
                      <span className="c-place">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                        {distanceKm!==null ? `${distanceKm<10?Math.round(distanceKm*10)/10:Math.round(distanceKm)} km${isProx?` · ${t('zona cercana')}`:''}` : p.destino}
                      </span>
                    </div>
                    <div className="c-name">{p.nombre}</div>
                    {!p.isDemo && <div className="c-rate">
                      {p.reviews > 0
                        ? <><span className="c-star" aria-hidden>★</span><b>{p.rating}</b><span className="c-rcount">· {t(p.reviews === 1 ? '{n} reseña' : '{n} reseñas', { n: p.reviews })}</span></>
                        : <span className="c-new">{ratingText(p.rating, p.reviews, true, t, p.isDemo)}</span>}
                    </div>}
                    <div className="c-tags">{p.tags.slice(0, 3).map(tg=><span key={tg} className="ctag">{t(tg)}</span>)}{p.tags.length > 3 && <span className="ctag c-more">+{p.tags.length - 3}</span>}</div>
                    <div className="c-foot">
                      <div className="c-price">
                        {promo?.eligible && <span className="c-old">${p.precio}</span>}
                        <b>{fmtUsd(promo?.eligible ? conDescuento(p.precio, promo.pct) : p.precio)}</b>
                        <span className="c-unit">{p.precioModo === 'persona' ? t('/persona') : t('/noche')}</span>
                      </div>
                      <span className="c-cta">{t("Ver detalles")} <i aria-hidden>→</i></span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`map-col${mobileTab==='mapa'?' show':''}`}>
          {/* Back button visible only on mobile map view */}
          <button
            onClick={()=>setMobileTab('lista')}
            style={{
              display:'none',position:'absolute',top:'0.9rem',left:'0.9rem',zIndex:20,
              background:'white',border:'none',borderRadius:'999px',
              padding:'0.5rem 0.9rem',fontSize:'0.82rem',fontWeight:700,
              color:'var(--indigo)',boxShadow:'0 2px 12px rgba(0,0,0,0.18)',
              cursor:'pointer',fontFamily:'inherit',
              alignItems:'center',gap:'0.35rem',
            }}
            className="map-back-btn"
            aria-label={t('Volver a la lista')}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            {t("Lista")}
          </button>
          <style>{`.map-back-btn{display:none!important;} @media(max-width:860px){.map-back-btn{display:flex!important;}}`}</style>
          <div className="map-inner">
            <MapView
              results={searchResults}
              allPosadas={allPosadas}
              searchKey={searchKey}
              mobileVisible={mobileTab === 'mapa'}
              hoveredSlug={hoveredSlug}
              onHover={setHoveredSlug}
              onSelect={slug=>{
                const p=allPosadas.find(x=>x.slug===slug)
                if (p) setSelectedPosada(p)
              }}
              onViewportChange={slugs => setViewportSlugs(slugs)}
              onUserPan={()=>{
                setQuery(''); setOverrideLat(undefined); setOverrideLng(undefined); setOverrideName(undefined)
              }}
            />
          </div>
        </div>
      </div>

      <div className="m-tabs">
        <button className={`m-tab${mobileTab==='lista'?' on':''}`} onClick={()=>setMobileTab('lista')}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="4" width="18" height="2.5" rx="1"/><rect x="3" y="10.75" width="18" height="2.5" rx="1"/><rect x="3" y="17.5" width="18" height="2.5" rx="1"/></svg>
          {t("Lista")}
        </button>
        <button className={`m-tab${mobileTab==='mapa'?' on':''}`} onClick={()=>setMobileTab('mapa')}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/></svg>
          {t("Mapa")}
        </button>
      </div>

      {selectedPosada && (
        <div className="drw-overlay" onClick={()=>setSelectedPosada(null)}>
          <div className="drw" onClick={e=>e.stopPropagation()}>
            <PosadaDrawer posada={selectedPosada} onClose={()=>setSelectedPosada(null)}/>
          </div>
        </div>
      )}
    </>
  )
}

export default function Buscar() {
  return (
    <Suspense fallback={
      <div style={{minHeight:'100dvh',background:'#FDFBF7',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit',color:'#1A2B4C',fontSize:'0.9rem'}}>
        <LoadingText />
      </div>
    }>
      <BuscarContent/>
    </Suspense>
  )
}

function LoadingText() { return <>{useT()('Cargando…')}</> }
