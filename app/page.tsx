'use client'

import React, { useEffect, useState, useRef, useCallback } from 'react'
import BetaNotice from '@/components/BetaNotice'
import PromoPopup from '@/components/PromoPopup'
import { useRouter } from 'next/navigation'
import { venezuelaLocations } from '@/lib/locations-ve'
import { normalizeStr } from '@/lib/search'
import { regions, findRegionsByQuery, type Region } from '@/lib/regions'
import NavUser from '@/components/NavUser'
import ScrollArrows from '@/components/ScrollArrows'
import { useRevealOnMobile, initialCalendarMonth } from '@/lib/use-reveal'
import LangSwitch from '@/components/LangSwitch'
import { useLang } from '@/components/LangProvider'
import { LOCALE } from '@/lib/i18n'
import FotoPosada from '@/components/FotoPosada'

type HomePosada = { slug: string; nombre: string; destino: string; destinoSlug: string; tipo: string; precio: number; imgs: string[]; isDemo?: boolean; reviews: number; rating: number }

export default function Home() {
  const { t, lang } = useLang()
  const [scrollY, setScrollY] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [activeTab, setActiveTab] = useState<'viajero' | 'posadero'>('viajero')
  const [destinoBusqueda, setDestinoBusqueda] = useState('')
  const [mobOpen, setMobOpen] = useState(false)
  // Search bar state
  type SbSug = { label: string; sub: string; lat?: number; lng?: number; isStatic: boolean; isRegion?: boolean; regionId?: string }
  const [sbSuggestions, setSbSuggestions] = useState<SbSug[]>([])
  const [sbShowSug, setSbShowSug] = useState(false)
  const [sbSugLoading, setSbSugLoading] = useState(false)
  const [sbOverrideLat, setSbOverrideLat] = useState<number | undefined>()
  const [sbOverrideLng, setSbOverrideLng] = useState<number | undefined>()
  const [sbOverrideName, setSbOverrideName] = useState<string | undefined>()
  const [sbRegionId, setSbRegionId] = useState<string>('')
  const [sbCheckIn, setSbCheckIn] = useState<Date | null>(null)
  const [sbCheckOut, setSbCheckOut] = useState<Date | null>(null)
  const [sbFlexible, setSbFlexible] = useState(false)
  const [sbFlexType, setSbFlexType] = useState<'meses'|'semanas'>('meses')
  const [sbFlexMonths, setSbFlexMonths] = useState<string[]>([])
  const [sbFlexWeeks, setSbFlexWeeks] = useState(0)
  const [sbShowDate, setSbShowDate] = useState(false)
  const [sbHover, setSbHover] = useState<Date | null>(null)
  const [sbDateStep, setSbDateStep] = useState<'in'|'out'>('in')
  const [sbViewMonth, setSbViewMonth] = useState(() => initialCalendarMonth())
  const sbSugRef = useRef<HTMLDivElement>(null)
  const sbDateRef = useRef<HTMLDivElement>(null)
  const sbInputRef = useRef<HTMLInputElement>(null)
  const sbLocRef = useRef<HTMLDivElement>(null)
  const sbNomTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [slideIdx, setSlideIdx] = useState(0)
  const [slideKey, setSlideKey] = useState(0)
  const router = useRouter()
  // Teléfono: al abrir sugerencias o fechas, la página baja para que el panel se vea entero.
  useRevealOnMobile(sbShowSug, sbLocRef)
  useRevealOnMobile(sbShowDate, sbDateRef)

  const heroSlides = [
    '/images/CayoDeAgua.webp',
    '/images/Jape.webp',
    '/images/KerepaKupaiWenaII.webp',
    '/images/CayoSombero.webp',
    '/images/RapidosDeMayupa.webp',
    '/images/Medanos.webp',
    '/images/Guacamaya.webp',
  ]

  const [destCounts, setDestCounts] = useState<Record<string, number>>({})
  const [allPosadas, setAllPosadas] = useState<HomePosada[] | null>(null)
  useEffect(() => {
    fetch('/api/posadas').then(r => r.ok ? r.json() : []).then((list: HomePosada[]) => {
      if (!Array.isArray(list)) return
      const counts: Record<string, number> = {}
      for (const p of list) counts[p.destinoSlug] = (counts[p.destinoSlug] ?? 0) + 1
      setDestCounts(counts)
      setAllPosadas(list)
    }).catch(() => setAllPosadas([]))
  }, [])
  // Recomendaciones por "ganas": playa o montaña. Primero las reales; las de ejemplo completan la fila.
  const pick = (slugs: string[]) => {
    const l = (allPosadas ?? []).filter(p => slugs.includes(p.destinoSlug) && p.imgs?.[0])
    return [...l.filter(p => !p.isDemo), ...l.filter(p => p.isDemo)].slice(0, 8)
  }
  const ganas = [
    { id: 'playa', title: t('¿Ganas de playa?'), sub: t('Cayos, arrecifes y pueblos de costa: Los Roques, Margarita, Mochima, Morrocoy y Choroní.'), list: pick(['los-roques', 'isla-margarita', 'mochima', 'morrocoy', 'choroni', 'chichiriviche']) },
    { id: 'montana', title: t('¿Ganas de montaña?'), sub: t('Páramo andino, tepuyes y selva: Mérida, Canaima y la Gran Sabana.'), list: pick(['merida', 'canaima', 'gran-sabana']) },
  ]
  const destCount = (slug: string | null) => slug && destCounts[slug] ? t(destCounts[slug] > 1 ? '{n} posadas' : '{n} posada', { n: destCounts[slug] }) : null

  useEffect(() => {
    // Preload next 2 slides immediately, then stagger the rest to avoid blocking
    heroSlides.slice(1, 3).forEach(src => {
      const img = new window.Image(); img.src = src
    })
    let preloadIdx = 3
    const preloadTimer = setInterval(() => {
      if (preloadIdx < heroSlides.length) {
        const img = new window.Image(); img.src = heroSlides[preloadIdx++]
      } else {
        clearInterval(preloadTimer)
      }
    }, 2000)

    const interval = setInterval(() => {
      setSlideIdx(prev => (prev + 1) % heroSlides.length)
      setSlideKey(k => k + 1)
    }, 7000)
    return () => { clearInterval(interval); clearInterval(preloadTimer) }
  }, [])

  useEffect(() => {
    setLoaded(true)
    const onScroll = () => setScrollY(window.scrollY)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // ── Search bar helpers ────────────────────────────────────────────
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (sbSugRef.current && !sbSugRef.current.contains(e.target as Node) && e.target !== sbInputRef.current) setSbShowSug(false)
      if (sbDateRef.current && !sbDateRef.current.contains(e.target as Node)) setSbShowDate(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const fetchSbSuggestions = useCallback(async (q: string) => {
    if (!q.trim()) { setSbSuggestions([]); return }
    setSbSugLoading(true)
    const ql = q.toLowerCase()
    const staticMatches = venezuelaLocations
      .filter(l => [l.nombre, ...l.aliases].some(a => a.toLowerCase().includes(ql)))
      .slice(0, 4)
      .map(l => ({ label: l.nombre, sub: l.region, lat: l.lat, lng: l.lng, isStatic: true }))
    const regionMatches = findRegionsByQuery(q)
      .slice(0, 3)
      .map(r => ({ label: r.nombre, sub: r.sub, lat: r.lat, lng: r.lng, isStatic: true, isRegion: true, regionId: r.id }))
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
      const data = await res.json()
      const nomMatches = data.slice(0, 8).map((r: any) => {
        const addr = r.address
        const sub = [addr?.state, addr?.municipality || addr?.city || addr?.town || addr?.village]
          .filter(Boolean).join(', ') || 'Venezuela'
        return { label: r.display_name.split(',')[0].trim(), sub, lat: parseFloat(r.lat), lng: parseFloat(r.lon), isStatic: false }
      }).filter((n: any) => !staticMatches.some(s => s.label.toLowerCase() === n.label.toLowerCase()))
      setSbSuggestions([...regionMatches, ...staticMatches, ...nomMatches].slice(0, 8))
    } catch {
      setSbSuggestions([...regionMatches, ...staticMatches].slice(0, 8))
    }
    setSbSugLoading(false)
  }, [])

  useEffect(() => {
    if (sbNomTimer.current) clearTimeout(sbNomTimer.current)
    if (!destinoBusqueda.trim()) { setSbSuggestions([]); return }
    sbNomTimer.current = setTimeout(() => fetchSbSuggestions(destinoBusqueda), 350)
    return () => { if (sbNomTimer.current) clearTimeout(sbNomTimer.current) }
  }, [destinoBusqueda, fetchSbSuggestions])

  function sbHandleDay(date: Date) {
    const today = new Date(); today.setHours(0,0,0,0)
    if (date < today) return
    if (sbDateStep === 'in' || !sbCheckIn || date <= sbCheckIn) {
      setSbCheckIn(date); setSbCheckOut(null); setSbDateStep('out')
    } else {
      setSbCheckOut(date); setSbDateStep('in')
      setTimeout(() => setSbShowDate(false), 280)
    }
  }

  function sbFmtDate(d: Date | null) {
    if (!d) return ''
    return d.toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short' })
  }

  const MONTHS_SHORT_LBL = lang === 'en' ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] : ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
  const sbDateLabel = sbFlexible
    ? sbFlexMonths.length > 0
      ? sbFlexMonths.slice(0,2).map(m => {
          const [y, mo] = m.split('-').map(Number)
          const today = new Date()
          return MONTHS_SHORT_LBL[mo-1] + (today.getFullYear() !== y ? ` ${y}` : '')
        }).join(', ') + (sbFlexMonths.length > 2 ? '…' : '')
      : sbFlexWeeks > 0
        ? t(sbFlexWeeks > 1 ? '{n} semanas' : '{n} semana', { n: sbFlexWeeks })
        : t('Fechas flexibles')
    : sbCheckIn && sbCheckOut
      ? `${sbFmtDate(sbCheckIn)} – ${sbFmtDate(sbCheckOut)}`
      : sbCheckIn ? `${sbFmtDate(sbCheckIn)} – ${t('Salida')}` : t('Fechas')

  const sbNights = sbCheckIn && sbCheckOut
    ? Math.round((sbCheckOut.getTime() - sbCheckIn.getTime()) / 86400000) : 0

  function sbAddMonths(d: Date, n: number) { const r = new Date(d); r.setMonth(r.getMonth() + n); return r }

  function sbIsSameDay(a: Date, b: Date) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  }

  const MONTH_NAMES_SB = lang === 'en' ? ['January','February','March','April','May','June','July','August','September','October','November','December'] : ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
  const today0 = new Date(); today0.setHours(0,0,0,0)
  const sbNext = sbAddMonths(sbViewMonth, 1)

  function renderSbMonth(year: number, month: number) {
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const startOffset = firstDay.getDay()
    const cells: (Date | null)[] = []
    for (let i = 0; i < startOffset; i++) cells.push(null)
    for (let d = 1; d <= lastDay.getDate(); d++) cells.push(new Date(year, month, d))
    const endRange = sbCheckOut || sbHover
    return (
      <div className="sb-cal-month" key={`${year}-${month}`}>
        <div className="sb-cal-mname">{MONTH_NAMES_SB[month]} {year}</div>
        <div className="sb-cal-grid">
          {(lang === 'en' ? ['Su','Mo','Tu','We','Th','Fr','Sa'] : ['Do','Lu','Ma','Mi','Ju','Vi','Sá']).map(d => <div key={d} className="sb-cal-dname">{d}</div>)}
          {cells.map((date, i) => {
            if (!date) return <div key={`e${i}`} />
            const isPast = date < today0
            const isStart = sbCheckIn && sbIsSameDay(date, sbCheckIn)
            const isEnd = sbCheckOut && sbIsSameDay(date, sbCheckOut)
            const inRange = sbCheckIn && endRange && date > sbCheckIn && date < endRange
            const isHovEnd = sbHover && !sbCheckOut && sbIsSameDay(date, sbHover)
            let cls = 'sb-cal-day'
            if (isPast) cls += ' disabled'
            if (isStart) cls += ' start'
            if (isEnd) cls += ' end'
            if (inRange) cls += ' in-range'
            if (isHovEnd && !isEnd) cls += ' hover-end'
            if (isStart && sbCheckOut) cls += ' range-left'
            if (isEnd && !isStart) cls += ' range-right'
            return (
              <button key={date.toISOString()} className={cls} disabled={!!isPast}
                onClick={() => sbHandleDay(date)}
                onMouseEnter={() => { if (sbCheckIn && !sbCheckOut) setSbHover(date) }}
                onMouseLeave={() => setSbHover(null)}>
                {date.getDate()}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  function sbHandleSearch() {
    const params = new URLSearchParams()
    if (destinoBusqueda) params.set('q', destinoBusqueda)
    if (sbOverrideLat !== undefined) params.set('overrideLat', String(sbOverrideLat))
    if (sbOverrideLng !== undefined) params.set('overrideLng', String(sbOverrideLng))
    if (sbOverrideName)              params.set('overrideName', sbOverrideName)
    if (sbRegionId)                  params.set('regionId', sbRegionId)
    if (sbFlexible) {
      params.set('flexible', '1')
      if (sbFlexMonths.length > 0) params.set('flexMonths', sbFlexMonths.join(','))
      if (sbFlexWeeks > 0)         params.set('flexWeeks',  String(sbFlexWeeks))
    } else {
      if (sbCheckIn)  params.set('checkIn',  sbCheckIn.toISOString().split('T')[0])
      if (sbCheckOut) params.set('checkOut', sbCheckOut.toISOString().split('T')[0])
    }
    router.push(`/buscar?${params.toString()}`)
  }

  function selectVenezuela() {
    setDestinoBusqueda('')
    setSbOverrideLat(undefined)
    setSbOverrideLng(undefined)
    setSbOverrideName(undefined)
    setSbRegionId('')
    setSbShowSug(false)
    router.push('/buscar')
  }

  function selectRegionSug(r: Region) {
    setDestinoBusqueda(r.nombre)
    setSbOverrideLat(r.lat)
    setSbOverrideLng(r.lng)
    setSbOverrideName(r.nombre)
    setSbRegionId(r.id)
    setSbShowSug(false)
  }

  const POPULAR_DEST = ['Los Roques', 'Isla Margarita', 'Canaima', 'Mochima', 'Caracas', 'Choroní', 'Mérida']

  const destinos: { name: string; slug: string | null; tag: string; count: string; img: string; wide?: boolean }[] = [
    { name: 'Los Roques', slug: 'los-roques', tag: 'Archipiélago', count: destCount('los-roques') ?? '', img: '/images/Archipielago.webp' },
    { name: 'Mérida', slug: 'merida', tag: 'Los Andes', count: destCount('merida') ?? '', img: '/images/Guacamaya.webp' },
    { name: 'Mochima', slug: 'mochima', tag: 'Costa Oriental', count: destCount('mochima') ?? '', img: '/images/Mochima.webp' },
    { name: 'Morrocoy', slug: 'morrocoy', tag: 'Costa Occidental', count: destCount('morrocoy') ?? '', img: '/images/CayoSombero.webp' },
    { name: 'Canaima', slug: 'canaima', tag: 'Gran Sabana', count: destCount('canaima') ?? '', img: '/images/KerepaKupaiWena.webp' },
    { name: 'Isla Margarita', slug: 'isla-margarita', tag: 'Caribe', count: destCount('isla-margarita') ?? '', img: '/images/PlayaElAgua.webp' },
    { name: t('Todos los destinos'), slug: null, tag: 'Venezuela', count: t('Gran Sabana, Coro, Choroní y más'), img: '/images/PlayaElIndio.webp', wide: true },
  ]

  return (
    <>
      <style>{`
        /* fonts loaded via next/font in layout.tsx */

        :root {
          --indigo: #1A2B4C;
          --indigo-deep: #0F1B30;
          --sand: #FDFBF7;
          --cream: #F5EFE0;
          --cacao: #E67E22;
          --cacao-dark: #C96510;
          --cacao-light: rgba(230,126,34,0.12);
          --text: #1A2B4C;
          --muted: #5B6880;
          --line: rgba(26,43,76,0.08);
          --shadow: 0 8px 32px rgba(26,43,76,0.10);
          --shadow-lg: 0 20px 60px rgba(26,43,76,0.14);
        }

        *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
        html { scroll-behavior:smooth; scrollbar-color:rgba(26,43,76,0.35) transparent; }
        ::selection { background:rgba(230,126,34,0.22); color:var(--indigo); }
        input, textarea { caret-color:var(--cacao); }
        a:focus-visible, button:focus-visible, input:focus-visible, [tabindex]:focus-visible {
          outline:2px solid var(--cacao); outline-offset:3px; border-radius:inherit;
        }
        body {
          font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;
          background:var(--sand);
          color:var(--text); overflow-x:hidden;
        }

        /* ─── KEYFRAMES ─── */
        @keyframes fadeUp { from{opacity:0;transform:translateY(28px)} to{opacity:1;transform:translateY(0)} }
        @keyframes wordIn { from{opacity:0;transform:translateY(32px) rotateX(-12deg)} to{opacity:1;transform:translateY(0) rotateX(0)} }
        @keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-7px)} }
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes pulseShadow {
          0%,100%{box-shadow:0 12px 30px rgba(230,126,34,0.28)}
          50%{box-shadow:0 12px 44px rgba(230,126,34,0.48),0 0 0 10px rgba(230,126,34,0.06)}
        }
        @keyframes slideInRight { from{opacity:0;transform:translateX(30px)} to{opacity:1;transform:translateX(0)} }
        @keyframes kenBurns { from{transform:scale(1)} to{transform:scale(1.08)} }
        @keyframes lineGrow { from{transform:scaleX(0)} to{transform:scaleX(1)} }

        .anim-0 { animation:fadeUp 0.8s cubic-bezier(0.16,1,0.3,1) 0.05s both; }
        .anim-1 { animation:fadeUp 0.8s cubic-bezier(0.16,1,0.3,1) 0.15s both; }
        .anim-2 { animation:fadeUp 0.8s cubic-bezier(0.16,1,0.3,1) 0.28s both; }
        .anim-3 { animation:fadeUp 0.8s cubic-bezier(0.16,1,0.3,1) 0.42s both; }
        .anim-4 { animation:fadeUp 0.8s cubic-bezier(0.16,1,0.3,1) 0.56s both; }

        /* ─── NAV ─── */
        .nav {
          position:fixed; top:var(--pp-h,0px); left:0; right:0; z-index:600;
          display:flex; align-items:center; justify-content:space-between;
          padding:1rem 2rem; transition:transform 0.38s var(--ease-out),background-color 0.38s ease,color 0.38s ease,border-color 0.38s ease,box-shadow 0.38s ease,opacity 0.38s ease;
        }
        .nav.scrolled {
          background:rgba(253,251,247,0.92); backdrop-filter:blur(24px);
          border-bottom:1px solid var(--line);
          box-shadow:0 8px 40px rgba(26,43,76,0.07);
          padding:0.75rem 2rem;
        }
        .logo-img { height:34px; width:auto; display:block; transition:opacity 0.2s; }
        .logo-img:hover { opacity:0.82; }
        .nav-links { display:flex; align-items:center; gap:1.5rem; }
        .nav-link {
          font-size:0.9rem; color:rgba(255,255,255,0.88); text-decoration:none;
          font-weight:500; transition:color 0.22s; position:relative;
        }
        .nav.scrolled .nav-link { color:rgba(26,43,76,0.72); }
        .nav-link::after {
          content:''; position:absolute; bottom:-3px; left:0; right:0;
          height:1.5px; background:var(--cacao); transform:scaleX(0);
          transform-origin:left; transition:transform 0.28s ease;
        }
        @media(hover:hover) and (pointer:fine){ .nav-link:hover::after { transform:scaleX(1); } }
        .nav-link:hover { color:white; }
        .nav.scrolled .nav-link:hover { color:var(--indigo); }
        .nav-cta {
          padding:0.72rem 1.2rem; border-radius:999px;
          font-size:0.84rem; font-weight:700; cursor:pointer;
          background:var(--cacao); border:none; color:white;
          box-shadow:0 10px 28px rgba(230,126,34,0.28); transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;
          font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif; text-decoration:none;
          animation:pulseShadow 3s ease-in-out infinite;
        }
        @media(hover:hover) and (pointer:fine){ .nav-cta:hover { background:var(--cacao-dark); transform:translateY(-1px); animation:none; box-shadow:0 14px 35px rgba(230,126,34,0.38); } }
        .mob-menu-btn{display:none;background:none;border:none;cursor:pointer;padding:0.3rem;color:inherit;}
        .mob-menu-btn svg{display:block;}
        .mob-drawer{position:fixed;inset:0;z-index:700;pointer-events:none;}
        .mob-overlay{position:absolute;inset:0;background:rgba(0,0,0,0.45);opacity:0;transition:opacity 0.25s;}
        .mob-panel{position:absolute;top:0;right:0;bottom:0;width:min(300px,85vw);background:#FDFBF7;transform:translateX(100%);transition:transform 0.28s cubic-bezier(0.16,1,0.3,1);display:flex;flex-direction:column;padding:1.5rem;}
        .mob-drawer.open{pointer-events:all;}
        .mob-drawer.open .mob-overlay{opacity:1;}
        .mob-drawer.open .mob-panel{transform:translateX(0);}
        .mob-close{align-self:flex-end;background:none;border:none;cursor:pointer;padding:0.25rem;color:var(--indigo);margin-bottom:1.5rem;}
        .mob-link{font-size:1rem;font-weight:600;color:var(--indigo);text-decoration:none;padding:0.85rem 0;border-bottom:1px solid rgba(26,43,76,0.07);display:block;}
        .mob-link:last-of-type{border-bottom:none;}
        @media(max-width:768px){.nav-links{display:none;} .nav{padding:1rem;} .nav.scrolled{padding:0.75rem 1rem;} .mob-menu-btn{display:block;}}
        .mob-lang{display:none;align-items:center;gap:.6rem;}
        @media(max-width:768px){.mob-lang{display:flex;}}

        /* ─── HERO ─── */
        .hero {
          min-height:100dvh; position:relative;
          display:flex; flex-direction:column;
          align-items:center; justify-content:center;
          overflow:visible; padding:7rem 1.5rem 3rem;
        }
        /* ─── HERO SLIDESHOW ─── */
        .hero-slideshow { position:absolute; inset:0; overflow:hidden; }
        .hero-slide {
          position:absolute; inset:0;
          background-size:cover; background-position:center;
          opacity:0;
          transition:opacity 1.8s cubic-bezier(0.16,1,0.3,1);
          filter:saturate(1.12) brightness(0.76);
          will-change:opacity, transform;
        }
        .hero-slide.active {
          opacity:1;
          animation:kenBurns 10s ease-in-out forwards;
        }

        /* ─── SLIDE DOTS ─── */
        .slide-dots {
          display:flex; gap:0.5rem; align-items:center; margin-top:1.6rem;
        }
        .slide-dot {
          height:5px; width:5px; border-radius:99px; border:none; cursor:pointer; padding:0;
          background:rgba(255,255,255,0.42);
          transition:transform 0.45s var(--ease-out),background-color 0.45s ease,color 0.45s ease,border-color 0.45s ease,box-shadow 0.45s ease,opacity 0.45s ease;
        }
        .slide-dot:hover { background:rgba(255,255,255,0.72); }
        .slide-dot.active { width:24px; background:white; box-shadow:0 2px 12px rgba(0,0,0,0.28); }
        .hero-overlay {
          position:absolute; inset:0;
          background:linear-gradient(105deg,rgba(15,27,48,0.85) 0%,rgba(26,43,76,0.6) 40%,rgba(26,43,76,0.15) 70%,transparent 100%);
        }
        .hero-overlay2 {
          position:absolute; inset:0;
          background:linear-gradient(180deg,transparent 50%,rgba(15,27,48,0.45) 100%);
        }
        .hero-content {
          position:relative; z-index:2;
          width:100%; max-width:1100px; margin:0 auto; color:white;
        }
        .hero-panel { max-width:640px; padding:1rem 0; }
        .hero-badges { display:flex; gap:0.65rem; flex-wrap:wrap; margin-bottom:1.2rem; }
        .hero-badge {
          display:inline-flex; align-items:center;
          padding:0.48rem 1rem; font-size:0.75rem; font-weight:700;
          border-radius:999px; background:rgba(230,126,34,0.95); color:white;
          box-shadow:0 8px 22px rgba(230,126,34,0.22);
          animation:float 3.5s ease-in-out infinite;
        }
        .hero-badge:nth-child(2) { animation-delay:0.5s; background:rgba(255,255,255,0.18); backdrop-filter:blur(8px); }
        .hero-h1 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(3rem,8vw,6rem); line-height:0.92;
          letter-spacing:-0.04em; font-weight:800; margin-bottom:1.2rem;
        }
        .hero-h1 em { font-style:italic; color:#ffc88a; }
        .hero-word {
          display:inline-block; opacity:0; transform:translateY(36px) rotateX(-14deg);
          animation:wordIn 0.75s cubic-bezier(0.16,1,0.3,1) forwards;
          transform-origin:bottom center;
        }
        .hero-sub {
          max-width:520px; font-size:1.05rem; line-height:1.8;
          color:rgba(255,255,255,0.82); margin-bottom:2rem;
        }
        .hero-btns { display:flex; gap:1rem; flex-wrap:wrap; }
        .btn-primary {
          display:inline-flex; align-items:center; gap:0.5rem;
          text-decoration:none; padding:1.05rem 1.8rem; border-radius:999px;
          font-size:0.95rem; font-weight:700; cursor:pointer;
          background:var(--cacao); border:none; color:white;
          box-shadow:0 12px 32px rgba(230,126,34,0.32); transition:transform 0.25s var(--ease-out),background-color 0.25s ease,color 0.25s ease,border-color 0.25s ease,box-shadow 0.25s ease,opacity 0.25s ease;
          font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;
        }
        @media(hover:hover) and (pointer:fine){ .btn-primary:hover { background:var(--cacao-dark); transform:translateY(-1px); box-shadow:0 18px 42px rgba(230,126,34,0.42); } }
        .btn-primary:active { transform:scale(0.97); }
        .btn-secondary {
          display:inline-flex; align-items:center; gap:0.5rem;
          text-decoration:none; padding:1.05rem 1.8rem; border-radius:999px;
          font-size:0.95rem; font-weight:600; cursor:pointer;
          background:transparent; color:white;
          border:1.5px solid rgba(255,255,255,0.45);
          backdrop-filter:blur(10px); transition:transform 0.25s var(--ease-out),background-color 0.25s ease,color 0.25s ease,border-color 0.25s ease,box-shadow 0.25s ease,opacity 0.25s ease;
          font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;
        }
        @media(hover:hover) and (pointer:fine){ .btn-secondary:hover { background:rgba(255,255,255,0.14); border-color:rgba(255,255,255,0.75); transform:translateY(-2px); } }
        /* ─── SEARCH BAR (Airbnb-style) ─── */
        .search-wrap { position:relative; z-index:500; width:100%; max-width:880px; margin:2rem auto 0; }
        .sb-bar {
          display:flex; align-items:stretch;
          background:rgba(255,255,255,0.97); border:1px solid rgba(255,255,255,0.7);
          backdrop-filter:blur(28px); border-radius:20px; padding:0.5rem;
          box-shadow:0 28px 80px rgba(15,27,48,0.30),0 0 0 1px rgba(255,255,255,0.5);
          gap:0;
        }
        .sb-seg {
          flex:1; position:relative; display:flex; flex-direction:column;
          justify-content:center; padding:0.7rem 1rem; border-right:1.5px solid rgba(26,43,76,0.09);
          cursor:pointer; transition:background 0.18s; border-radius:12px; min-width:0;
        }
        .sb-seg:last-of-type { border-right:none; }
        .sb-seg:hover { background:rgba(26,43,76,0.03); }
        .sb-seg.open { background:rgba(230,126,34,0.07); }
        .sb-seg-lbl { font-size:0.62rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:rgba(26,43,76,0.5); margin-bottom:0.18rem; }
        .sb-seg-val { font-size:0.88rem; font-weight:500; color:#1A2B4C; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .sb-seg-val.ph { color:rgba(26,43,76,0.4); font-weight:400; }
        .sb-input { border:none; outline:none; font-size:0.88rem; font-family:inherit; font-weight:500; color:#1A2B4C; background:transparent; width:100%; padding:2px 0 3px; line-height:1.4; height:auto; }
        .sb-input::placeholder { color:rgba(26,43,76,0.4); font-weight:400; }
        .sb-go {
          flex-shrink:0; display:flex; align-items:center; gap:0.45rem;
          padding:0 1.2rem; margin:0.3rem 0.3rem 0.3rem 0.5rem; border-radius:14px;
          background:var(--cacao); color:white; border:none;
          font-size:0.88rem; font-weight:700; font-family:inherit;
          cursor:pointer; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease; white-space:nowrap;
          box-shadow:0 6px 20px rgba(230,126,34,0.3); min-height:44px;
        }
        @media(hover:hover) and (pointer:fine){ .sb-go:hover { background:var(--cacao-dark); transform:translateY(-1px); } }
        /* Dropdowns */
        .sb-suggest, .sb-date-panel, .sb-pay-panel {
          position:absolute; top:calc(100% + 10px); left:0;
          background:white; border:1.5px solid rgba(26,43,76,0.09);
          border-radius:18px; box-shadow:0 16px 52px rgba(26,43,76,0.16);
          z-index:600; overflow:hidden;
        }
        .sb-suggest { min-width:300px; max-height:380px; overflow-y:auto; scrollbar-width:thin; scrollbar-color:rgba(26,43,76,0.15) transparent; }
        .sb-sug-item { display:flex; align-items:center; gap:0.7rem; padding:0.8rem 1rem; font-size:0.88rem; color:#1A2B4C; cursor:pointer; transition:background 0.14s; }
        .sb-sug-item:hover { background:rgba(26,43,76,0.04); }
        .sb-sug-reg { font-size:0.72rem; color:rgba(26,43,76,0.45); margin-left:auto; padding-left:0.4rem; white-space:nowrap; }
        /* Pre-state suggestion headers */
        .sb-sug-hdr { padding: 0.62rem 1rem 0.3rem; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: var(--muted); }
        .sb-sug-section-hdr { padding: 0.55rem 1rem 0.2rem; font-size: 0.65rem; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: var(--muted); border-top: 1px solid var(--line); margin-top: 0.2rem; }
        /* Suggestion row reuse */
        .sb-sug-row-landing { display:flex; align-items:center; gap:0.7rem; padding:0.72rem 1rem; font-size:0.88rem; color:#1A2B4C; cursor:pointer; transition:background 0.14s; }
        .sb-sug-row-landing:hover { background:rgba(26,43,76,0.04); }
        .sb-sug-icon-sm { font-size:0.85rem; flex-shrink:0; color:rgba(26,43,76,0.45); display:flex; }
        .sb-sug-main-col { flex:1; min-width:0; }
        .sb-sug-name-txt { display:block; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .sb-sug-sub-txt { display:block; font-size:0.71rem; color:rgba(26,43,76,0.45); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .sb-sug-badge-region { font-size:0.6rem; font-weight:700; padding:0.12rem 0.38rem; border-radius:999px; background:rgba(230,126,34,0.1); color:#E67E22; flex-shrink:0; }
        /* Date panel */
        .sb-date-panel { padding:1.1rem; min-width:min(640px,92vw); left:50%; transform:translateX(-50%); }
        .sb-date-modes { display:flex; gap:0.4rem; background:rgba(26,43,76,0.05); border-radius:999px; padding:0.28rem; margin-bottom:1rem; }
        .sb-mode-btn { flex:1; padding:0.45rem; border-radius:999px; font-size:0.82rem; font-weight:600; font-family:inherit; border:none; background:transparent; color:rgba(26,43,76,0.5); cursor:pointer; transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease; }
        .sb-mode-btn.on { background:white; color:#1A2B4C; box-shadow:0 2px 8px rgba(0,0,0,0.08); }
        .sb-cal-nav { display:flex; margin-bottom:0.7rem; }
        .sb-cal-nav-spacer { flex:1; }
        .sb-cal-nav-btn { width:30px; height:30px; border-radius:50%; border:1.5px solid rgba(26,43,76,0.12); background:white; color:#1A2B4C; font-size:1rem; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease; }
        .sb-cal-nav-btn:hover { background:#1A2B4C; color:white; border-color:#1A2B4C; }
        .sb-cal-months { display:grid; grid-template-columns:1fr 1fr; gap:1.25rem; }
        @media(max-width:560px){ .sb-cal-months{grid-template-columns:1fr;} }
        .sb-cal-month { }
        .sb-cal-mname { font-size:0.87rem; font-weight:700; color:#1A2B4C; text-align:center; margin-bottom:0.65rem; }
        .sb-cal-grid { display:grid; grid-template-columns:repeat(7,1fr); gap:2px; }
        .sb-cal-dname { font-size:0.65rem; font-weight:600; color:rgba(26,43,76,0.4); text-align:center; padding:0.2rem 0; }
        .sb-cal-day { aspect-ratio:1; border-radius:50%; border:none; background:transparent; font-size:0.8rem; font-weight:500; color:#1A2B4C; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:transform 0.14s var(--ease-out),background-color 0.14s ease,color 0.14s ease,border-color 0.14s ease,box-shadow 0.14s ease,opacity 0.14s ease; }
        .sb-cal-day:hover:not(.disabled) { background:rgba(26,43,76,0.07); }
        .sb-cal-day.disabled { color:rgba(26,43,76,0.2); cursor:default; }
        .sb-cal-day.start,.sb-cal-day.end { background:#1A2B4C !important; color:white !important; font-weight:700; }
        .sb-cal-day.in-range { background:rgba(26,43,76,0.08); border-radius:0; }
        .sb-cal-day.range-left { border-radius:50% 0 0 50%; }
        .sb-cal-day.range-right { border-radius:0 50% 50% 0; }
        .sb-cal-day.hover-end { background:rgba(26,43,76,0.05); border-radius:50%; }
        .sb-date-footer { display:flex; align-items:center; justify-content:space-between; margin-top:0.9rem; padding-top:0.9rem; border-top:1px solid rgba(26,43,76,0.08); }
        .sb-date-summary { font-size:0.82rem; color:rgba(26,43,76,0.55); }
        .sb-date-clear { font-size:0.8rem; font-weight:600; color:#1A2B4C; background:none; border:none; cursor:pointer; font-family:inherit; text-decoration:underline; }
        /* Payment panel */
        .sb-pay-panel { min-width:210px; right:0; left:auto; }
        .sb-pay-opt { display:flex; align-items:center; justify-content:space-between; padding:0.8rem 1.1rem; font-size:0.87rem; font-weight:500; color:#1A2B4C; cursor:pointer; transition:background 0.14s; gap:0.5rem; }
        .sb-pay-opt:hover { background:rgba(26,43,76,0.04); }
        .sb-pay-opt.sel { color:var(--cacao); font-weight:700; }
        .sb-pay-check { color:var(--cacao); }
        /* Flexible picker */
        .sb-flex-tabs{display:flex;gap:0.35rem;background:rgba(26,43,76,0.05);border-radius:999px;padding:0.25rem;margin-bottom:0.9rem;}
        .sb-flex-tab{flex:1;padding:0.43rem;border-radius:999px;font-size:0.8rem;font-weight:600;font-family:inherit;border:none;background:transparent;color:rgba(26,43,76,0.5);cursor:pointer;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;}
        .sb-flex-tab.on{background:white;color:#1A2B4C;box-shadow:0 2px 7px rgba(0,0,0,0.08);}
        .sb-flex-hint{font-size:0.79rem;color:rgba(26,43,76,0.5);margin-bottom:0.75rem;}
        .sb-flex-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:0.48rem;margin-bottom:0.75rem;}
        @media(max-width:480px){.sb-flex-grid{grid-template-columns:repeat(3,1fr);}}
        .sb-flex-month{border:1.5px solid rgba(26,43,76,0.1);border-radius:12px;padding:0.6rem 0.4rem;cursor:pointer;background:white;font-family:inherit;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;display:flex;flex-direction:column;align-items:center;gap:0.12rem;}
        .sb-flex-month:hover{border-color:#1A2B4C;}
        .sb-flex-month.on{border-color:#1A2B4C;background:#1A2B4C;}
        .sb-flex-month.on .sb-flex-mname,.sb-flex-month.on .sb-flex-myear{color:white;}
        .sb-flex-mname{font-size:0.85rem;font-weight:700;color:#1A2B4C;}
        .sb-flex-myear{font-size:0.67rem;color:rgba(26,43,76,0.4);}
        .sb-flex-weeks{display:flex;gap:0.45rem;flex-wrap:wrap;}
        .sb-flex-chip{padding:0.48rem 1rem;border-radius:999px;border:1.5px solid rgba(26,43,76,0.1);background:white;font-size:0.81rem;font-weight:600;font-family:inherit;color:rgba(26,43,76,0.5);cursor:pointer;transition:transform 0.17s var(--ease-out),background-color 0.17s ease,color 0.17s ease,border-color 0.17s ease,box-shadow 0.17s ease,opacity 0.17s ease;}
        .sb-flex-chip:hover{border-color:#1A2B4C;color:#1A2B4C;}
        .sb-flex-chip.on{background:#1A2B4C;color:white;border-color:#1A2B4C;}
        @media(max-width:780px){
          .sb-bar { flex-direction:column; border-radius:22px; }
          .sb-seg { border-right:none; border-bottom:1.5px solid rgba(26,43,76,0.08); border-radius:0; }
          .sb-seg:last-of-type { border-bottom:none; }
          .sb-go { margin:0.4rem; border-radius:14px; padding:0.85rem; justify-content:center; }
          .sb-date-panel { left:0; transform:none; min-width:calc(100vw - 2.5rem); }
        }

        /* Teléfono: el buscador se lee bien y los paneles caben en pantalla. */
        .sb-seg { scroll-margin-top:calc(var(--pp-h,0px) + 76px); }
        @media(max-width:780px){
          .sb-input, .sb-seg-val { font-size:16px; } /* 16px: iOS no hace zoom al escribir */
          .sb-suggest, .sb-date-panel { position:absolute; left:0; right:0; min-width:0; width:auto; transform:none;
            max-height:calc(100dvh - var(--pp-h,0px) - 76px - 80px - 72px); overflow-y:auto; overscroll-behavior:contain; }
          .sb-date-panel { padding:.85rem; }
          .sb-cal-months { grid-template-columns:1fr; }
          .sb-cal-month + .sb-cal-month { display:none; } /* un mes a la vez; las flechas cambian de mes */
          .sb-cal-grid { max-width:320px; margin:0 auto; }
          .sb-cal-day { aspect-ratio:auto; height:38px; font-size:.85rem; }
          .sb-cal-mname { margin-bottom:.4rem; }
          .sb-date-modes { margin-bottom:.7rem; }
          .sb-date-footer { margin-top:.6rem; padding-top:.6rem; }
          .sb-flex-grid { grid-template-columns:repeat(3,1fr); }
        }


        /* ─── GANAS DE… (filas con scroll lateral, como en las apps de viaje) ─── */
        .ganas { padding-top:2.5rem; padding-bottom:1rem; }
        .ganas-head { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; margin-bottom:1.1rem; }
        .ganas-h2 { font-size:clamp(1.6rem,3.2vw,2.3rem); margin-bottom:.35rem; }
        .ganas-sub { color:var(--muted); font-size:.98rem; line-height:1.55; max-width:60ch; }
        @media(max-width:700px){ .ganas-head { flex-direction:column; align-items:stretch; } .ganas-head .sa { justify-content:space-between; } }
        .ganas-row { display:grid; grid-auto-flow:column; grid-auto-columns:calc((100% - 3 * 1.1rem) / 4); gap:1.1rem; overflow-x:auto; scroll-snap-type:x mandatory; scrollbar-width:none; padding-bottom:.4rem; overscroll-behavior-x:contain; }
        .ganas-row::-webkit-scrollbar { display:none; }
        @media(max-width:1000px){ .ganas-row { grid-auto-columns:calc((100% - 2 * 1.1rem) / 2.4); } }
        @media(max-width:600px){ .ganas-row { grid-auto-columns:78%; gap:.85rem; } }
        .g-card { scroll-snap-align:start; text-decoration:none; color:inherit; display:flex; flex-direction:column; min-width:0; }
        .g-img { position:relative; aspect-ratio:4/3; overflow:hidden; border-radius:14px; background:var(--cream); }
        .g-img img { width:100%; height:100%; object-fit:cover; display:block; transition:transform .5s var(--ease-out); }
        @media(hover:hover) and (pointer:fine){ .g-card:hover .g-img img { transform:scale(1.03); } }
        .g-badge { position:absolute; top:.65rem; left:.65rem; background:rgba(255,255,255,.94); color:var(--indigo); font-size:.75rem; font-weight:700; padding:.3rem .6rem; border-radius:999px; box-shadow:0 2px 8px rgba(15,27,48,.12); }
        .g-top { display:flex; justify-content:space-between; gap:.6rem; margin-top:.7rem; align-items:baseline; }
        .g-name { font-weight:700; font-size:.98rem; color:var(--indigo); line-height:1.3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .g-rate { font-size:.85rem; color:var(--indigo); flex:none; }
        .g-meta { color:var(--muted); font-size:.88rem; margin-top:.15rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .g-price { font-size:.92rem; color:var(--indigo); margin-top:.3rem; font-variant-numeric:tabular-nums; }
        .g-price strong { font-weight:700; }
        .g-skel .g-img { animation:none; }
        .ganas-all { display:inline-block; margin-top:.9rem; color:var(--cacao-dark); font-weight:700; font-size:.92rem; text-decoration:none; }
        @media(hover:hover) and (pointer:fine){ .ganas-all:hover { text-decoration:underline; text-underline-offset:3px; } }

        /* ─── POR QUÉ RESER-VE ─── */
        .porque-grid { display:grid; grid-template-columns:1fr 1fr; gap:1.4rem; }
        @media(max-width:820px){ .porque-grid { grid-template-columns:1fr; } }
        .porque-col { background:white; border:1.5px solid var(--line); border-radius:18px; padding:1.75rem 1.6rem; }
        .porque-host { background:var(--indigo); border-color:var(--indigo); color:white; }
        .porque-who { font-family:'Playfair Display',Georgia,serif; font-size:1.45rem; font-weight:700; color:var(--indigo); margin-bottom:1rem; }
        .porque-host .porque-who { color:white; }
        .porque-list { list-style:none; display:flex; flex-direction:column; }
        .porque-list li { display:flex; flex-direction:column; gap:.2rem; padding:.85rem 0; border-top:1px solid var(--line); border-radius:0; }
        .porque-host .porque-list li { border-top-color:rgba(255,255,255,.14); }
        .porque-list strong { font-size:1rem; color:var(--indigo); }
        .porque-host .porque-list strong { color:white; }
        .porque-list span { font-size:.92rem; line-height:1.6; color:var(--muted); }
        .porque-host .porque-list span { color:rgba(255,255,255,.75); }
        .porque-soon { margin-top:1rem; padding:.8rem 1rem; border-radius:10px; background:rgba(230,126,34,.16); color:#FFD9B0; font-size:.9rem; line-height:1.55; }
        .porque-cta { display:inline-block; margin-top:1rem; color:#FFC88A; font-weight:700; text-decoration:none; font-size:.95rem; }
        @media(hover:hover) and (pointer:fine){ .porque-cta:hover { text-decoration:underline; text-underline-offset:3px; } }

        /* ─── PHOTO MOSAIC ─── */
        .mosaic-section { padding:0; overflow:hidden; }
        .mosaic-grid {
          display:grid;
          grid-template-columns:1.4fr 1fr 1fr;
          grid-template-rows:420px;
          gap:4px;
        }
        @media(max-width:768px){
          .mosaic-grid{grid-template-columns:1fr 1fr;grid-template-rows:240px 240px;}
          .mosaic-item:last-child{grid-column:1/3;}
        }
        @media(max-width:480px){ .mosaic-grid{grid-template-columns:1fr;grid-template-rows:280px 200px 200px;} .mosaic-item:last-child{grid-column:auto;} }
        .mosaic-item {
          position:relative; overflow:hidden; cursor:pointer;
        }
        .mosaic-item img {
          width:100%; height:100%; object-fit:cover;
          transition:transform 0.8s cubic-bezier(0.16,1,0.3,1), filter 0.5s ease;
          filter:brightness(0.88) saturate(1.1);
        }
        @media(hover:hover) and (pointer:fine){ .mosaic-item:hover img { transform:scale(1.03); filter:brightness(0.96) saturate(1.15); } }
        .mosaic-label {
          position:absolute; bottom:0; left:0; right:0;
          background:linear-gradient(to top,rgba(15,27,48,0.75) 0%,transparent 100%);
          padding:2rem 1.5rem 1.25rem;
          font-family:'Playfair Display',Georgia,serif;
          font-size:1.25rem; font-weight:700; color:white;
          transform:translateY(4px); transition:transform 0.4s ease;
        }
        @media(hover:hover) and (pointer:fine){ .mosaic-item:hover .mosaic-label { transform:translateY(0); } }
        .mosaic-tag {
          display:inline-block; font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;
          font-size:0.68rem; font-weight:700; letter-spacing:0.1em;
          color:rgba(255,255,255,0.72); text-transform:uppercase; margin-bottom:0.3rem;
        }

        /* ─── SECTIONS ─── */
        .section { padding:4.5rem 1.5rem; width:100%; max-width:1100px; margin:0 auto; }
        .section + .section { padding-top:1.5rem; }
        .section-h2 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(2rem,4.2vw,3.1rem); line-height:1.04;
          letter-spacing:-0.03em; font-weight:800; color:var(--indigo); margin-bottom:0.85rem;
          text-wrap:balance;
        }
        .section-h2 em { font-style:italic; color:var(--cacao); }
        .section-sub { font-size:1.05rem; line-height:1.75; color:var(--muted); max-width:62ch; margin-bottom:2rem; text-wrap:pretty; }

        /* ─── QUÉ ES UNA POSADA ─── */
        .split-section { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.05fr); gap:4.5rem; align-items:center; }
        @media(max-width:860px){ .split-section{grid-template-columns:1fr; gap:2.5rem;} }
        .split-photo {
          position:relative; border-radius:24px; overflow:hidden;
          aspect-ratio:4/4.6; background:var(--cream);
          box-shadow:0 24px 60px -18px rgba(26,43,76,0.35);
        }
        .split-photo img { width:100%; height:100%; object-fit:cover; display:block; transition:transform 1.2s cubic-bezier(0.16,1,0.3,1); }
        @media(hover:hover) and (pointer:fine){ .split-photo:hover img { transform:scale(1.03); } }
        .facts { display:grid; grid-template-columns:1fr 1fr; column-gap:2rem; margin-top:2.25rem; }
        @media(max-width:480px){ .facts{grid-template-columns:1fr;} }
        .fact { padding:1.1rem 0 1.2rem; border-top:1px solid rgba(26,43,76,0.12); }
        .fact dt { display:flex; align-items:center; gap:0.6rem; font-size:0.95rem; font-weight:700; color:var(--indigo); margin-bottom:0.35rem; }
        .fact-icon { display:inline-flex; flex-shrink:0; }
        .fact dd { font-size:0.88rem; line-height:1.6; color:var(--muted); padding-left:calc(20px + 0.6rem); }

        /* ─── CÓMO FUNCIONA ─── */
        .how-head { display:flex; align-items:flex-end; justify-content:space-between; gap:2rem; flex-wrap:wrap; margin-bottom:2.75rem; }
        .how-head .section-sub { margin-bottom:0; }
        .tabs {
          display:inline-flex; padding:0.3rem; border-radius:999px; flex-shrink:0;
          background:rgba(26,43,76,0.06); gap:0.25rem;
        }
        .tab-btn {
          padding:0.7rem 1.3rem; border:none; border-radius:999px;
          background:transparent; color:rgba(26,43,76,0.7);
          font-size:0.9rem; font-weight:600; cursor:pointer; min-height:44px;
          transition:background 0.25s, color 0.25s, box-shadow 0.25s; font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;
        }
        .tab-btn.active { background:var(--indigo); color:white; box-shadow:0 6px 16px -4px rgba(26,43,76,0.35); }
        .tab-btn:hover:not(.active) { color:var(--indigo); background:rgba(26,43,76,0.07); }
        .steps { list-style:none; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:2rem; position:relative; animation:fadeUp 0.5s cubic-bezier(0.16,1,0.3,1) both; }
        .steps::before { content:''; position:absolute; top:22px; left:22px; right:22px; height:1px; background:rgba(26,43,76,0.14); }
        /* Tablet y teléfono: los pasos van uno al lado del otro y se deslizan. */
        .steps-arrows { display:none; }
        @media(max-width:900px){
          .steps-arrows { display:flex; justify-content:flex-end; margin:-.5rem 0 .9rem; }
          .steps { grid-template-columns:none; grid-auto-flow:column; grid-auto-columns:calc((100% - 1rem) / 2.15); gap:1rem; overflow-x:auto; scroll-snap-type:x mandatory; scrollbar-width:none; overscroll-behavior-x:contain; padding-bottom:.3rem; }
          .steps::-webkit-scrollbar { display:none; }
          .steps::before { display:none; }
          .step { scroll-snap-align:start; background:white; border:1.5px solid var(--line); border-radius:14px; padding:1.1rem 1.1rem 1.2rem; }
          .step-desc { max-width:none; }
        }
        @media(max-width:520px){
          .steps-arrows { justify-content:space-between; }
          .steps { grid-auto-columns:82%; }
          .step-num { width:38px; height:38px; font-size:1.05rem; margin-bottom:.7rem; }
        }
        .step { position:relative; }
        .step-num {
          position:relative; display:inline-flex; align-items:center; justify-content:center;
          width:44px; height:44px; border-radius:50%; margin-bottom:1.1rem;
          background:var(--sand); border:1.5px solid var(--cacao); color:var(--cacao-dark);
          font-family:'Playfair Display',Georgia,serif; font-size:1.2rem; font-weight:800;
          font-variant-numeric:lining-nums;
        }
        .step-title { font-size:1.05rem; font-weight:700; color:var(--indigo); margin-bottom:0.45rem; }
        .step-desc { font-size:0.9rem; line-height:1.65; color:var(--muted); max-width:34ch; }

        /* ─── DESTINATIONS ─── */
        .dest-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); grid-auto-rows:minmax(250px,auto); gap:1rem; margin-top:2rem; }
        @media(max-width:900px){ .dest-grid{grid-template-columns:repeat(2,1fr);} }
        .dest-card {
          position:relative; overflow:hidden; display:block;
          border-radius:20px; text-decoration:none; color:inherit; background:var(--indigo);
          aspect-ratio:4/3;
          box-shadow:0 10px 30px -12px rgba(26,43,76,0.35);
          transition:box-shadow 0.4s ease, transform 0.4s cubic-bezier(0.16,1,0.3,1);
        }
        .dest-card.featured { grid-column:1/3; aspect-ratio:auto; }
        .dest-card-wide { grid-column:2/4; aspect-ratio:auto; }
        @media(max-width:900px){ .dest-card.featured, .dest-card-wide{grid-column:1/3; aspect-ratio:16/9;} }
        @media(hover:hover) and (pointer:fine){ .dest-card:hover { transform:translateY(-2px); box-shadow:0 22px 44px -16px rgba(26,43,76,0.45); } }
        .dest-card img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; display:block; transition:transform 1s cubic-bezier(0.16,1,0.3,1); }
        @media(hover:hover) and (pointer:fine){ .dest-card:hover img { transform:scale(1.03); } }
        .dest-overlay { position:absolute; inset:0; background:linear-gradient(to top,rgba(15,27,48,0.85) 0%,rgba(15,27,48,0.25) 45%,rgba(15,27,48,0) 70%); }
        .dest-info { position:absolute; left:0; right:0; bottom:0; padding:1.4rem 1.5rem; }
        .dest-tag {
          display:block; margin-bottom:0.35rem;
          font-size:0.68rem; font-weight:700; letter-spacing:0.12em; text-transform:uppercase;
          color:#FFD3A6;
          white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
        }
        .dest-name {
          font-family:'Playfair Display',Georgia,serif;
          font-size:1.55rem; font-weight:800; color:white; margin-bottom:0.2rem;
          line-height:1.1; letter-spacing:-0.01em;
        }
        .dest-card.featured .dest-name { font-size:clamp(1.8rem,3vw,2.4rem); }
        .dest-count { font-size:0.85rem; color:rgba(255,255,255,0.85); font-variant-numeric:tabular-nums; }
        .dest-arrow {
          position:absolute; bottom:1.4rem; right:1.4rem; width:40px; height:40px;
          border-radius:50%; background:var(--cacao); color:white;
          display:flex; align-items:center; justify-content:center;
          opacity:0; transform:translateX(-6px);
          transition:opacity 0.3s, transform 0.4s cubic-bezier(0.16,1,0.3,1);
        }
        @media(hover:hover) and (pointer:fine){ .dest-card:hover .dest-arrow, .dest-card:focus-visible .dest-arrow { opacity:1; transform:none; } }
        /* ─── POSADEROS ─── */
        .posadero-section {
          background:var(--cream); border-radius:28px;
          padding:3.5rem; display:grid; grid-template-columns:minmax(0,1.25fr) minmax(0,1fr); gap:3.5rem; align-items:center;
        }
        @media(max-width:860px){ .posadero-section{grid-template-columns:1fr; gap:2rem; padding:2rem;} }
        .feature-list { display:flex; flex-direction:column; margin-top:1.75rem; }
        .feature-item { display:flex; align-items:flex-start; gap:0.8rem; padding:0.7rem 0; border-top:1px solid rgba(26,43,76,0.1); }
        .feature-check { color:var(--cacao-dark); flex-shrink:0; margin-top:0.3rem; }
        .feature-text { font-size:0.94rem; line-height:1.65; color:var(--text); opacity:0.86; }
        .feature-item-note { border-top:none; padding-top:1rem; }
        .feature-item-note .feature-text { font-size:0.85rem; color:var(--muted); opacity:1; }

        /* ─── PLAN CARD ─── */
        .plan-card {
          padding:2.25rem; border-radius:20px; background:white;
          box-shadow:0 24px 50px -20px rgba(26,43,76,0.3);
        }
        .plan-title { font-family:'Playfair Display',Georgia,serif; font-size:1.45rem; font-weight:800; line-height:1.2; color:var(--indigo); letter-spacing:-0.01em; margin-bottom:1.25rem; text-wrap:balance; }
        .plan-items { list-style:none; counter-reset:plan; display:flex; flex-direction:column; gap:0.85rem; margin-bottom:1.75rem; }
        .plan-items li { counter-increment:plan; font-size:0.95rem; color:var(--text); display:flex; gap:0.75rem; align-items:center; }
        .plan-items li::before {
          content:counter(plan); flex-shrink:0; width:26px; height:26px; border-radius:50%;
          display:inline-flex; align-items:center; justify-content:center;
          background:var(--cacao-light); color:var(--cacao-dark); font-weight:700; font-size:0.8rem;
        }
        .full-btn { width:100%; justify-content:center; text-align:center; cursor:pointer; }
        .plan-guide { display:block; text-align:center; margin-top:0.9rem; font-size:0.85rem; color:var(--muted); text-underline-offset:3px; }
        .plan-guide:hover { color:var(--indigo); }

        /* ─── FOOTER ─── */
        .footer {
          background:var(--indigo);
          padding:5rem 1.5rem 2rem;
          color:rgba(255,255,255,0.72);
        }
        .footer-grid {
          max-width:1100px; margin:0 auto;
          display:grid; grid-template-columns:1.8fr 1fr 1fr 1fr;
          gap:3rem; margin-bottom:4rem;
        }
        @media(max-width:900px){ .footer-grid{grid-template-columns:1fr 1fr; gap:2rem;} }
        @media(max-width:560px){ .footer-grid{grid-template-columns:1fr; gap:2rem;} }
        .footer-brand .logo-img-footer { height:28px; filter:brightness(0) invert(1); margin-bottom:1.1rem; }
        .footer-brand p { font-size:0.9rem; line-height:1.7; color:rgba(255,255,255,0.55); max-width:260px; }
        .footer-col h4 { font-size:0.76rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:rgba(255,255,255,0.45); margin-bottom:1.2rem; }
        .footer-col a { display:block; font-size:0.9rem; color:rgba(255,255,255,0.65); text-decoration:none; margin-bottom:0.65rem; transition:color 0.2s; }
        .footer-col a:hover { color:white; }
        @media(max-width:600px){ .footer-col a { padding:0.35rem 0; margin-bottom:0.2rem; } .footer-bottom a { display:inline-block; padding:0.4rem 0; } }
        .footer-bottom {
          max-width:1100px; margin:0 auto;
          border-top:1px solid rgba(255,255,255,0.08);
          padding-top:2rem;
          display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1rem;
        }
        .footer-bottom p { font-size:0.82rem; color:rgba(255,255,255,0.38); }
        .footer-bottom a { color:rgba(255,255,255,0.45); text-decoration:none; font-size:0.82rem; transition:color 0.2s; }
        .footer-bottom a:hover { color:rgba(255,255,255,0.8); }

        @media(max-width:480px){
          .hero-h1{font-size:2.8rem;}
          .hero-sub{font-size:0.95rem;}
        }

        /* ─── Hero y mosaico: ajustes de espacio ─── */
        .hero { min-height:min(94dvh,900px); padding:6rem 1.5rem 2.5rem; }
        .hero-h1 { font-size:clamp(2.8rem,6.4vw,5.2rem); margin-bottom:1rem; }
        .hero-sub { margin-bottom:1.6rem; }
        .slide-dots { margin-top:1.1rem; }
        .search-wrap { margin-top:1.6rem; }
        .mosaic-grid { grid-template-rows:360px; }
        .footer { padding:3.5rem 1.5rem 1.75rem; }
        .footer-grid { margin-bottom:2.5rem; }
        @media(max-width:600px){
          .hero{min-height:auto; padding:5.25rem 1rem 1.5rem;}
          .hero-sub{font-size:0.92rem; line-height:1.55; margin-bottom:1rem;}
          .hero-btns .btn-secondary, .slide-dots{display:none;}
          .hero-btns .btn-primary{flex:1; justify-content:center;}
          .search-wrap{margin-top:1rem;}
          .mosaic-grid{grid-template-columns:repeat(3,72%); grid-template-rows:220px; overflow-x:auto; scroll-snap-type:x mandatory;}
          .mosaic-item{scroll-snap-align:start;}
          .mosaic-item:last-child{grid-column:auto;}
          .section{padding:3rem 1rem;}
          .section + .section{padding-top:1rem;}
          .how-head{margin-bottom:2rem;}
          .dest-grid{grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.6rem; margin-top:1.5rem;}
          .dest-card, .dest-card-wide{grid-column:auto; aspect-ratio:1/1.1; border-radius:16px;}
          .dest-card.featured, .dest-card-wide{grid-column:1/-1; aspect-ratio:16/10;}
          .dest-card:nth-child(6){grid-column:1/-1; aspect-ratio:16/10;}
          .dest-name, .dest-card.featured .dest-name{font-size:1.2rem;}
          .dest-info{padding:0.9rem;}
          .dest-tag{display:none;}
          .footer{padding:3rem 1rem 1.75rem;}
        }

        @media(prefers-reduced-motion:reduce){
          .steps { animation:none; }
          .hero-word { animation:none; opacity:1; transform:none; }
          .hero-badge { animation:none; }
          .nav-cta { animation:none; }
          .hero-bg-img { animation:none; }
        }

        /* Pulsación: el botón se hunde un poco (gana al hover que lo levanta). */
        .nav-cta:active{transform:scale(0.97);}
        .btn-primary:active{transform:scale(0.97);}
        .btn-secondary:active{transform:scale(0.97);}
        .sb-go:active{transform:scale(0.97);}

        /* El segmento activo del buscador se marca al enfocarlo con teclado. */
        .sb-seg:focus-within{background:rgba(230,126,34,0.07);}
      `}</style>


      {/* ── NAV ─────────────────────────────────────────── */}
      <nav className={`nav ${scrollY > 60 ? 'scrolled' : ''}`}>
        <a href="/">
          <img
            src="/images/logo-horizontal.svg"
            alt="RESER-VE"
            className="logo-img"
            style={{ filter: scrollY > 60 ? 'none' : 'brightness(0) invert(1)' }}
          />
        </a>
        <div className="nav-links">
          <a href="/aurora" className="nav-link" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}><img src="/images/aurora/aurora.svg" alt="" width={22} height={22} style={{ borderRadius: '50%' }} />{t('Sueña tu viaje')}</a>
          <a href="/buscar" className="nav-link">{t('Destinos')}</a>
          <a href="/posaderos" className="nav-link">{t('Posaderos')}</a>
          <a href="#como-funciona" className="nav-link">{t('Cómo funciona')}</a>
          <NavUser dark={scrollY < 60} />
        </div>
        <div className="mob-lang">
          <LangSwitch dark={scrollY < 60} />
          <button className="mob-menu-btn" onClick={() => setMobOpen(true)} aria-label={t('Menú')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={scrollY < 60 ? 'white' : '#1A2B4C'} strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      <div className={`mob-drawer${mobOpen ? ' open' : ''}`}>
        <div className="mob-overlay" onClick={() => setMobOpen(false)} />
        <div className="mob-panel">
          <button className="mob-close" onClick={() => setMobOpen(false)} aria-label={t('Cerrar')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1A2B4C" strokeWidth="2.2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <a href="/aurora" className="mob-link" onClick={() => setMobOpen(false)}>{t('Sueña tu viaje con Aurora')}</a>
          <a href="/buscar" className="mob-link" onClick={() => setMobOpen(false)}>{t('Destinos')}</a>
          <a href="/posaderos" className="mob-link" onClick={() => setMobOpen(false)}>{t('Posaderos')}</a>
          <a href="/vision" className="mob-link" onClick={() => setMobOpen(false)}>{t('Sobre nosotros')}</a>
          <a href="#como-funciona" className="mob-link" onClick={() => setMobOpen(false)}>{t('Cómo funciona')}</a>
          <a href="/faq" className="mob-link" onClick={() => setMobOpen(false)}>{t('Preguntas frecuentes')}</a>
          <div style={{marginTop:'1.5rem'}}>
            <NavUser dark={false} hideLang />
          </div>
        </div>
      </div>

      {/* ── HERO ─────────────────────────────────────────── */}
      <section className="hero">
        <div className="hero-slideshow">
          {heroSlides.map((src, i) => (
            <div
              key={i === slideIdx ? `active-${slideKey}` : src}
              className={`hero-slide${i === slideIdx ? ' active' : ''}`}
              style={{ backgroundImage: `url(${src})` }}
            />
          ))}
        </div>
        <div className="hero-overlay" />
        <div className="hero-overlay2" />

        <div className="hero-content">
          <div className="hero-panel">
            <h1 className={`hero-h1 ${loaded ? 'anim-1' : ''}`}>
              {t('Reserva tu')} <em>{t('posada o casa')}</em><br />{t('en Venezuela')}
            </h1>
            <p className={`hero-sub ${loaded ? 'anim-2' : ''}`}>
              {t('Posadas familiares de Los Roques a la Gran Sabana. Compara fotos, precios y formas de pago, y paga exactamente el precio publicado.')}
            </p>
            <div className={`hero-btns ${loaded ? 'anim-3' : ''}`}>
              <a href="/buscar" className="btn-primary">{t('Ver posadas')}</a>
              <a href="/posaderos" className="btn-secondary">{t('Publica tu posada')}</a>
            </div>
            {/* Slide indicators — inline below buttons, no overlap with search bar */}
            <div className="slide-dots">
              {heroSlides.map((_, i) => (
                <button
                  key={i}
                  className={`slide-dot${i === slideIdx ? ' active' : ''}`}
                  onClick={() => { setSlideIdx(i); setSlideKey(k => k + 1) }}
                  aria-label={t('Foto {n}', { n: i + 1 })}
                />
              ))}
            </div>
          </div>
        </div>

        <div className={`search-wrap ${loaded ? 'anim-4' : ''}`}>
          <div className="sb-bar">

            {/* Location */}
            <div className="sb-seg" style={{ flex: '1.6' }} ref={sbLocRef}>
              <div className="sb-seg-lbl">{t('Destino')}</div>
              <input
                ref={sbInputRef}
                className="sb-input"
                aria-label={t('Destino')}
                placeholder={t('¿A dónde vas?')}
                value={destinoBusqueda}
                onChange={e => { setDestinoBusqueda(e.target.value); setSbShowSug(true); setSbOverrideLat(undefined); setSbOverrideLng(undefined); setSbOverrideName(undefined) }}
                onFocus={() => setSbShowSug(true)}
                autoComplete="off"
              />
              {sbShowSug && (
                <div className="sb-suggest" ref={sbSugRef}>
                  {destinoBusqueda === '' ? (
                    /* Pre-state: show Venezuela + popular + regions */
                    <>
                      <div className="sb-sug-hdr">{t('Sugerencias de destinos')}</div>
                      <div className="sb-sug-row-landing" onMouseDown={() => { selectVenezuela() }}>
                        <span className="sb-sug-icon-sm">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        </span>
                        <div className="sb-sug-main-col">
                          <span className="sb-sug-name-txt">{t('Buscar en toda Venezuela')}</span>
                          <span className="sb-sug-sub-txt">{t('Ver todas las posadas disponibles')}</span>
                        </div>
                      </div>
                      <div className="sb-sug-section-hdr">{t('Popular')}</div>
                      {POPULAR_DEST.map(name => {
                        const loc = venezuelaLocations.find(l => l.nombre === name)
                        if (!loc) return null
                        return (
                          <div key={name} className="sb-sug-row-landing" onMouseDown={() => {
                            setDestinoBusqueda(name)
                            setSbOverrideLat(loc.lat); setSbOverrideLng(loc.lng); setSbOverrideName(name)
                            setSbRegionId(''); setSbShowSug(false)
                          }}>
                            <span className="sb-sug-icon-sm">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="rgba(26,43,76,0.45)"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                            </span>
                            <div className="sb-sug-main-col">
                              <span className="sb-sug-name-txt">{name}</span>
                              <span className="sb-sug-sub-txt">{t(loc.region)}</span>
                            </div>
                          </div>
                        )
                      })}
                      <div className="sb-sug-section-hdr">{t('Regiones')}</div>
                      {regions.map(r => (
                        <div key={r.id} className="sb-sug-row-landing" onMouseDown={() => selectRegionSug(r)}>
                          <span className="sb-sug-icon-sm">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>
                          </span>
                          <div className="sb-sug-main-col">
                            <span className="sb-sug-name-txt">{t(r.nombre)}</span>
                            <span className="sb-sug-sub-txt">{r.sub}</span>
                          </div>
                          <span className="sb-sug-badge-region">{t('Región')}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    /* Query typed: show matches */
                    <>
                      {sbSugLoading && sbSuggestions.length === 0 && (
                        <div className="sb-sug-item" style={{color:'rgba(26,43,76,0.45)',fontSize:'0.82rem'}}>
                          {t('Buscando en Venezuela…')}
                        </div>
                      )}
                      {sbSuggestions.map((s, i) => (
                        <div key={i} className="sb-sug-item"
                          onMouseDown={() => {
                            if (s.isRegion && s.regionId) {
                              selectRegionSug({ id: s.regionId, nombre: s.label, lat: s.lat!, lng: s.lng!, sub: s.sub, keywords: [] })
                            } else {
                              setDestinoBusqueda(s.label)
                              setSbOverrideLat(s.lat); setSbOverrideLng(s.lng); setSbOverrideName(s.label)
                              setSbRegionId(''); setSbShowSug(false)
                            }
                          }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="rgba(26,43,76,0.45)" style={{flexShrink:0}}>
                            {s.isRegion
                              ? <><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" fill="none" stroke="rgba(26,43,76,0.45)" strokeWidth="2"/><line x1="8" y1="2" x2="8" y2="18" stroke="rgba(26,43,76,0.45)" strokeWidth="2"/><line x1="16" y1="6" x2="16" y2="22" stroke="rgba(26,43,76,0.45)" strokeWidth="2"/></>
                              : <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                            }
                          </svg>
                          <span style={{flex:1,minWidth:0}}>
                            <span style={{display:'block',fontWeight:500}}>{s.isRegion ? t(s.label) : s.label}</span>
                            <span style={{fontSize:'0.71rem',color:'rgba(26,43,76,0.45)'}}>{s.sub}</span>
                          </span>
                          {s.isRegion
                            ? <span className="sb-sug-badge-region">{t('Región')}</span>
                            : s.isStatic && <span style={{fontSize:'0.6rem',fontWeight:700,padding:'0.12rem 0.38rem',borderRadius:'999px',background:'rgba(230,126,34,0.1)',color:'#E67E22',flexShrink:0}}>{t('Popular')}</span>
                          }
                        </div>
                      ))}
                      {!sbSugLoading && sbSuggestions.length === 0 && destinoBusqueda.length > 1 && (
                        <div className="sb-sug-item" style={{color:'rgba(26,43,76,0.45)',fontSize:'0.82rem'}}>
                          {t('Sin resultados para «{q}»', { q: destinoBusqueda })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Dates */}
            <div
              className={`sb-seg ${sbShowDate ? 'open' : ''}`}
              style={{ flex: '1.3' }}
              ref={sbDateRef}
              onClick={() => setSbShowDate(v => !v)}
            >
              <div className="sb-seg-lbl">{t('Fechas')}</div>
              <div className={`sb-seg-val ${!sbCheckIn && !sbFlexible ? 'ph' : ''}`}>{sbDateLabel}</div>

              {sbShowDate && (
                <div className="sb-date-panel" onClick={e => e.stopPropagation()}>
                  <div className="sb-date-modes">
                    <button className={`sb-mode-btn ${!sbFlexible ? 'on' : ''}`} onClick={() => { setSbFlexible(false); setSbFlexMonths([]); setSbFlexWeeks(0) }}>{t('Fechas exactas')}</button>
                    <button className={`sb-mode-btn ${sbFlexible ? 'on' : ''}`} onClick={() => { setSbFlexible(true); setSbCheckIn(null); setSbCheckOut(null) }}>{t('Fechas flexibles')}</button>
                  </div>
                  {!sbFlexible ? (
                    <>
                      <div className="sb-cal-nav">
                        <button className="sb-cal-nav-btn" onClick={() => setSbViewMonth(m => sbAddMonths(m, -1))}>‹</button>
                        <div className="sb-cal-nav-spacer" />
                        <button className="sb-cal-nav-btn" onClick={() => setSbViewMonth(m => sbAddMonths(m, 1))}>›</button>
                      </div>
                      <div className="sb-cal-months">
                        {renderSbMonth(sbViewMonth.getFullYear(), sbViewMonth.getMonth())}
                        {renderSbMonth(sbNext.getFullYear(), sbNext.getMonth())}
                      </div>
                      <div className="sb-date-footer">
                        <span className="sb-date-summary">
                          {sbNights > 0 ? `${t(sbNights > 1 ? '{n} noches' : '{n} noche', { n: sbNights })}: ${sbFmtDate(sbCheckIn)} – ${sbFmtDate(sbCheckOut)}`
                            : sbDateStep === 'in' ? t('Selecciona entrada') : t('Selecciona salida')}
                        </span>
                        <button className="sb-date-clear" onClick={() => { setSbCheckIn(null); setSbCheckOut(null); setSbDateStep('in') }}>{t('Borrar')}</button>
                      </div>
                    </>
                  ) : (
                    /* Flexible picker — Airbnb style */
                    (() => {
                      const today = new Date()
                      const MONTHS_SHORT_ES = MONTHS_SHORT_LBL
                      const upcoming18 = Array.from({length:18},(_,i)=>{
                        const d=new Date(today.getFullYear(),today.getMonth()+i,1)
                        const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
                        return {key,label:MONTHS_SHORT_ES[d.getMonth()],year:d.getFullYear()}
                      })
                      return (
                        <>
                          <div className="sb-flex-tabs">
                            <button className={`sb-flex-tab${sbFlexType==='meses'?' on':''}`} onClick={()=>setSbFlexType('meses')}>{t('Meses')}</button>
                            <button className={`sb-flex-tab${sbFlexType==='semanas'?' on':''}`} onClick={()=>setSbFlexType('semanas')}>{t('Semanas')}</button>
                          </div>
                          {sbFlexType==='meses' ? (
                            <>
                              <p className="sb-flex-hint">{t('¿En qué mes quieres viajar?')}</p>
                              <div className="sb-flex-grid">
                                {upcoming18.map(({key,label,year})=>(
                                  <button key={key}
                                    className={`sb-flex-month${sbFlexMonths.includes(key)?' on':''}`}
                                    onClick={()=>setSbFlexMonths(prev=>prev.includes(key)?prev.filter(m=>m!==key):[...prev,key])}>
                                    <span className="sb-flex-mname">{label}</span>
                                    <span className="sb-flex-myear">{year}</span>
                                  </button>
                                ))}
                              </div>
                              {sbFlexMonths.length>0 && (
                                <button style={{fontSize:'0.76rem',fontWeight:600,color:'rgba(26,43,76,0.55)',background:'none',border:'none',cursor:'pointer',textDecoration:'underline',fontFamily:'inherit'}}
                                  onClick={()=>setSbFlexMonths([])}>{t('Borrar selección')}</button>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="sb-flex-hint">{t('¿Cuánto tiempo quieres quedarte?')}</p>
                              <div className="sb-flex-weeks">
                                {([{v:0,l:t('Cualquier semana')},{v:1,l:t('{n} semana',{n:1})},{v:2,l:t('{n} semanas',{n:2})},{v:3,l:t('{n} semanas',{n:3})},{v:4,l:t('{n} semanas',{n:4})}]).map(({v,l})=>(
                                  <button key={v} className={`sb-flex-chip${sbFlexWeeks===v?' on':''}`} onClick={()=>setSbFlexWeeks(v as number)}>{l}</button>
                                ))}
                              </div>
                            </>
                          )}
                        </>
                      )
                    })()
                  )}
                </div>
              )}
            </div>

            {/* Go */}
            <button className="sb-go" onClick={sbHandleSearch}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              {t('Buscar')}
            </button>
          </div>
        </div>
      </section>

      {/* ── PHOTO MOSAIC ─────────────────────────────────── */}
      <BetaNotice />
      <PromoPopup />

      <section className="mosaic-section">
        <div className="mosaic-grid">
          <a href="/destinos/los-roques" className="mosaic-item" style={{textDecoration:'none'}}>
            <img
              src="/images/PalafitosEnElCielo.webp"
              alt="Los Roques"
              loading="lazy"
            />
            <div className="mosaic-label">
              <div className="mosaic-tag">{t('Archipiélago')}</div>
              <div>Los Roques</div>
            </div>
          </a>
          <a href="/buscar" className="mosaic-item" style={{textDecoration:'none'}}>
            <img
              src="/images/Waku-lodge-facilities-.webp"
              alt={t('Habitación de una posada en Canaima')}
              loading="lazy"
            />
            <div className="mosaic-label">
              <div className="mosaic-tag">{t('Alojamiento')}</div>
              <div>{t('Posadas familiares')}</div>
            </div>
          </a>
          <a href="/destinos/canaima" className="mosaic-item" style={{textDecoration:'none'}}>
            <img
              src="/images/UruyenI.webp"
              alt="Canaima"
              loading="lazy"
            />
            <div className="mosaic-label">
              <div className="mosaic-tag">{t('Gran Sabana')}</div>
              <div>Canaima</div>
            </div>
          </a>
        </div>
      </section>


      {/* ── GANAS DE… (recomendaciones) ───────────────────── */}
      {ganas.map(g => (
        <section className="section ganas" key={g.id} aria-labelledby={`ganas-${g.id}`}>
          <div className="ganas-head">
            <div>
              <h2 className="section-h2 ganas-h2" id={`ganas-${g.id}`}>{g.title}</h2>
              <p className="ganas-sub">{g.sub}</p>
            </div>
            <ScrollArrows targetId={`row-${g.id}`} />
          </div>
          <div className="ganas-row" id={`row-${g.id}`}>
            {allPosadas === null
              ? [0, 1, 2, 3].map(i => <div key={i} className="g-card g-skel" aria-hidden="true"><div className="g-img" /></div>)
              : g.list.map(p => (
                <a key={p.slug} href={`/posadas/${p.slug}`} className="g-card">
                  <div className="g-img">
                    <FotoPosada src={p.imgs[0]} sizes="(max-width:640px) 70vw, 360px" alt={p.nombre} loading="lazy" />
                    {p.isDemo && <span className="g-badge">{t('Ejemplo')}</span>}
                  </div>
                  <div className="g-top">
                    <span className="g-name">{p.nombre}</span>
                    {!p.isDemo && <span className="g-rate">{p.reviews ? `★ ${p.rating}` : t('Nueva')}</span>}
                  </div>
                  <div className="g-meta">{p.destino} · {t(p.tipo)}</div>
                  <div className="g-price">{t('desde')} <strong>${p.precio}</strong> {t('/noche')}</div>
                </a>
              ))}
          </div>
          <a href="/buscar" className="ganas-all">{t('Ver todas las posadas')} →</a>
        </section>
      ))}

      {/* ── POR QUÉ RESER-VE ─────────────────────────────── */}
      <section className="section porque" id="por-que" aria-labelledby="porque-h">
        <h2 className="section-h2" id="porque-h">{t('¿Por qué reservar con RESER-VE?')}</h2>
        <p className="section-sub">{t('Hecha para cómo se viaja y se cobra en Venezuela: con pagos que sí funcionan y una persona detrás de cada posada.')}</p>
        <div className="porque-grid">
          <div className="porque-col">
            <h3 className="porque-who">{t('Si viajas')}</h3>
            <ul className="porque-list">
              {[
                [t('Pagas como te sirva'), t('Zelle, Binance (USDT), Pago Móvil en bolívares, transferencia en Europa o tarjeta internacional.')],
                [t('Tu dinero, protegido'), t('Solo pagas cuando la posada acepta. RESER-VE guarda tu dinero y le paga a la posada 24 horas después de tu llegada.')],
                [t('Posadas revisadas'), t('Nuestro equipo revisa cada posada antes de publicarla. Y pagas exactamente el precio publicado.')],
                [t('Todo en un solo lugar'), t('Chat con el posadero dentro de la web, y Aurora te arma el itinerario con posadas reales.')],
              ].map(([h, d]) => <li key={h}><strong>{h}</strong><span>{d}</span></li>)}
            </ul>
          </div>
          <div className="porque-col porque-host">
            <h3 className="porque-who">{t('Si tienes una posada')}</h3>
            <ul className="porque-list">
              {[
                [t('Publicar es gratis'), t('Sin mensualidad ni costo de alta. Solo un 12% cuando recibes una reserva confirmada.')],
                [t('Cobramos por ti y te pagamos'), t('El huésped paga como le resulte más fácil y tú recibes tu dinero sin perseguir a nadie.')],
                [t('Tu sistema de reservas, incluido'), t('Calendario por habitación, recepción, pagos e informes, con tus reservas externas y Google Calendar sincronizados.')],
                [t('Reservas sin riesgo'), t('Tú decides a quién aceptas. Si el huésped no paga en 12 horas, tus fechas se liberan solas.')],
              ].map(([h, d]) => <li key={h}><strong>{h}</strong><span>{d}</span></li>)}
            </ul>
            <p className="porque-soon">{t('Próximamente: planes de visibilidad y digitalización de tu posada con fotos y videos profesionales.')}</p>
            <a href="/posaderos" className="porque-cta">{t('Ver todo lo que ofrecemos a posaderos')} →</a>
          </div>
        </div>
      </section>

      {/* ── QUÉ ES UNA POSADA ────────────────────────────── */}
      <section className="section">
        <div className="split-section">
          <div className="split-photo">
            <img
              src="/images/lodge-canaima_01.webp"
              alt={t('Posada en Canaima')}
              loading="lazy"
            />
          </div>
          <div className="split-text">
            <h2 className="section-h2">{t('¿Qué es una posada?')}</h2>
            <p className="section-sub" style={{marginBottom:'0'}}>
              {t('Un alojamiento pequeño, casi siempre familiar. Los dueños viven en el lugar o cerca, conocen bien la zona y atienden en persona. Suelen tener pocas habitaciones, desayuno casero y precios más accesibles que un hotel.')}
            </p>
            <dl className="facts">
              {([
                {
                  icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--cacao)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>,
                  title:t('Bien ubicadas'), desc:t('Frente al mar, en la montaña o junto a los parques nacionales')
                },
                {
                  icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--cacao)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
                  title:t('Atención de los dueños'), desc:t('Te recomiendan tours, traslados y dónde comer')
                },
                {
                  icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--cacao)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
                  title:t('Pago en USD o Bs'), desc:t('Zelle, Binance, Pago Móvil, transferencia en Europa o tarjeta internacional')
                },
                {
                  icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--cacao)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>,
                  title:t('Revisadas'), desc:t('Cada posada pasa por nuestro equipo antes de publicarse')
                },
              ] as {icon:React.ReactNode, title:string, desc:string}[]).map((f,i) => (
                <div className="fact" key={i}>
                  <dt><span className="fact-icon" aria-hidden="true">{f.icon}</span>{f.title}</dt>
                  <dd>{f.desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── CÓMO FUNCIONA ────────────────────────────────── */}
      <section id="como-funciona" className="section">
        <div className="how-head">
          <div>
            <h2 className="section-h2">{t('Así funciona RESER-VE')}</h2>
            <p className="section-sub">{t('Estamos en fase privada: las posadas ya se están publicando y las reservas abren pronto.')}</p>
          </div>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={activeTab === 'viajero'} className={`tab-btn ${activeTab === 'viajero' ? 'active' : ''}`} onClick={() => setActiveTab('viajero')}>
              {t('Soy viajero')}
            </button>
            <button role="tab" aria-selected={activeTab === 'posadero'} className={`tab-btn ${activeTab === 'posadero' ? 'active' : ''}`} onClick={() => setActiveTab('posadero')}>
              {t('Tengo una posada')}
            </button>
          </div>
        </div>

        <div className="steps-arrows"><ScrollArrows targetId="steps-row" key={activeTab} /></div>
        {activeTab === 'viajero' ? (
          <ol className="steps" key={activeTab} id="steps-row">
            {[
              [t('Busca'), t('Filtra por destino, precio y forma de pago, o mira las posadas en el mapa.')],
              [t('Compara'), t('Revisa fotos, servicios, políticas y ubicación de cada posada.')],
              [t('Solicita'), t('Envía tu solicitud sin pagar. La posada tiene 24 horas para aceptar; entonces le pagas a RESER-VE con Zelle, Pago Móvil, Binance o tarjeta.')],
              [t('Viaja'), t('Si cancelas dentro del plazo que fija la posada, te devolvemos tu dinero según su política. Al volver, deja tu reseña.')],
            ].map(([title, desc], i) => (
              <li className="step" key={i}>
                <span className="step-num">{i + 1}</span>
                <h3 className="step-title">{title}</h3>
                <p className="step-desc">{desc}</p>
              </li>
            ))}
          </ol>
        ) : (
          <ol className="steps" key={activeTab} id="steps-row">
            {[
              [t('Crea tu cuenta'), t('Regístrate como posadero. Publicar es gratis y no hay mensualidad.')],
              [t('Publica tu posada'), t('Sube fotos, precios, habitaciones y las formas de pago que aceptas.')],
              [t('La revisamos'), t('Nuestro equipo la revisa en 24 a 72 horas y te avisa por correo.')],
              [t('Recibe solicitudes'), t('Confirmas cada reserva desde tu panel y hablas con el huésped por el chat.')],
            ].map(([title, desc], i) => (
              <li className="step" key={i}>
                <span className="step-num">{i + 1}</span>
                <h3 className="step-title">{title}</h3>
                <p className="step-desc">{desc}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ── DESTINOS ─────────────────────────────────────── */}
      <section id="destinos" className="section">
        <h2 className="section-h2">{t('Explora por destino')}</h2>
        <div className="dest-grid">
          {destinos.map((d, i) => (
            <a
              href={d.slug ? `/destinos/${d.slug}` : '/buscar'}
              className={`dest-card${i === 0 ? ' featured' : ''}${d.wide ? ' dest-card-wide' : ''}`}
              key={i}
            >
              <img src={d.img} alt={d.name} loading={i === 0 ? 'eager' : 'lazy'} />
              <div className="dest-overlay" />
              <div className="dest-info">
                <div className="dest-tag">{t(d.tag)}</div>
                <div className="dest-name">{d.name}</div>
                <div className="dest-count">{d.count}</div>
              </div>
              <span className="dest-arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
            </a>
          ))}
        </div>
      </section>



      {/* ── POSADEROS ────────────────────────────────────── */}
      <section id="posaderos" className="section">
        <div className="posadero-section">
          <div className="posadero-left">
            <h2 className="section-h2" style={{marginBottom:'0.6rem'}}>
              {t('¿Tienes una posada?')}
            </h2>
            <p className="section-sub" style={{marginBottom:'0'}}>
              {t('Publícala gratis y llega a viajeros de Venezuela y del exterior que buscan dónde quedarse. Solo pagas una comisión cuando recibes una reserva confirmada.')}
            </p>
            <div className="feature-list">
              {[
                t('Sin mensualidad ni costo de alta'),
                t('Tu propia página con fotos, servicios, políticas y ubicación'),
                t('Sistema propio de gestión de reservas: calendario por habitación, recepción, pagos e informes, con tus reservas externas y Google Calendar sincronizados'),
                t('Cobramos por ti y te pagamos 24 horas después de la llegada del huésped'),
              ].map((f,i) => (
                <div className="feature-item" key={i}>
                  <svg className="feature-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
                  <div className="feature-text">{f}</div>
                </div>
              ))}
              <div className="feature-item feature-item-note">
                <div className="feature-text">{t('Proyecto respaldado por')} <a href="https://www.instagram.com/doslocosdeviaje/" target="_blank" rel="noopener noreferrer" style={{color:'inherit',textDecoration:'underline',textUnderlineOffset:'2px'}}>Dos Locos de Viaje</a></div>
              </div>
            </div>
          </div>
          <div className="posadero-right">
            <div className="plan-card">
              <h3 className="plan-title">{t('Empezar toma unos 10 minutos')}</h3>
              <ol className="plan-items">
                <li>{t('Crea tu cuenta de posadero')}</li>
                <li>{t('Completa los datos y sube tus fotos')}</li>
                <li>{t('Envíala a revisión')}</li>
              </ol>
              <a href="/register?role=host" className="btn-primary full-btn">{t('Publicar mi posada')}</a>
              <a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener" className="plan-guide">{t('Descargar la guía para posaderos (PDF)')}</a>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────── */}
      <footer className="footer">
        <div className="footer-grid">
          <div className="footer-brand">
            <img src="/images/logo-horizontal.svg" alt="RESER-VE" className="logo-img-footer" />
            <p>{t('Reserva posadas en Venezuela, directamente con sus dueños.')}</p>
          </div>
          <div className="footer-col">
            <h4>{t('Explorar')}</h4>
            <a href="/buscar">{t('Todos los destinos')}</a>
            <a href="/destinos/los-roques">Los Roques</a>
            <a href="/destinos/merida">Mérida</a>
            <a href="/destinos/canaima">Canaima</a>
            <a href="/destinos/isla-margarita">Isla Margarita</a>
          </div>
          <div className="footer-col">
            <h4>{t('Posaderos')}</h4>
            <a href="/register?role=host">{t('Registra tu posada')}</a>
            <a href="/posaderos">{t('Cómo funciona')}</a>
            <a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener">{t('Guía para posaderos (PDF)')}</a>
            <a href="/faq">{t('Preguntas frecuentes')}</a>
          </div>
          <div className="footer-col">
            <h4>{t('Contacto')}</h4>
            <a href="mailto:hola@reser-ve.com">hola@reser-ve.com</a>
            <a href="https://www.instagram.com/reserve.venezuela/" target="_blank" rel="noopener noreferrer">Instagram</a>
            <a href="/faq">{t('Centro de ayuda')}</a>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© 2026 RESER-VE · {t('Respaldado por')} <a href="https://www.instagram.com/doslocosdeviaje/" target="_blank" rel="noopener noreferrer" style={{color:'inherit',textDecoration:'underline',textUnderlineOffset:'2px'}}>Dos Locos de Viaje</a></p>
          <div style={{display:'flex',gap:'1.5rem'}}>
            <a href="/terminos">{t('Términos')}</a>
            <a href="/privacidad">{t('Privacidad')}</a>
            <a href="/vision">{t('Sobre nosotros')}</a>
          </div>
        </div>
      </footer>

      {/* El servicio al cliente ahora es el asistente IA flotante global (components/SupportChat) */}
    </>
  )
}
