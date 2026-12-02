import Link from 'next/link'
import type { Metadata } from 'next'
import NavUser from '@/components/NavUser'
import { getT } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Para posaderos'), description: t('Publica tu posada gratis en RESER-VE. Solo pagas una comisión cuando recibes una reserva confirmada.') }
}

const benefits = [
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 13h3M8 17h6"/></svg>
    ),
    title: "Calendario y reservas por habitación",
    desc: "Todas tus habitaciones, día por día. Anota en segundos las reservas de WhatsApp, teléfono o Instagram y nunca vendas la misma habitación dos veces.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>
    ),
    title: "Booking, Airbnb y Expedia conectados",
    desc: "Sincroniza sus calendarios: lo que se reserva en una web se cierra solo en las demás y en RESER-VE.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>
    ),
    title: "Asistente IA para tu cuaderno",
    desc: "Mándale una foto de tu libreta, tu Excel o un mensaje de WhatsApp y pasa todas tus reservas al calendario de una vez.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M2 10h20M6 15h4"/></svg>
    ),
    title: "Cobros sin perseguir a nadie",
    desc: "RESER-VE cobra al huésped (Zelle, Pago Móvil, Binance) y te paga lo tuyo. En tus reservas propias anotas pagos y saldos, en dólares o bolívares a la tasa del día.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12l9-8 9 8M5 10v10h14V10"/><path d="M9 20v-6h6v6"/></svg>
    ),
    title: "Recepción del día",
    desc: "Quién llega, quién se va y quién está en casa. Check-in y check-out en un toque, estado de limpieza de cada habitación y bloqueos por mantenimiento.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>
    ),
    title: "Estadísticas y libreta de huéspedes",
    desc: "Qué tan llena estuvo tu posada, cuánto ganaste y de dónde vienen tus clientes. Tus huéspedes guardados, con quién repite, y todo exportable a Excel.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>
    ),
    title: "Más viajeros",
    desc: "Tu posada en el buscador, el mapa, las páginas de destino y en Aurora, nuestra asistente de viajes, para viajeros de Venezuela y del exterior.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>
    ),
    title: "Chat seguro y reseñas verificadas",
    desc: "Hablas con cada huésped desde RESER-VE, todo queda registrado. Solo opina quien se alojó de verdad.",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></svg>
    ),
    title: "Ayuda siempre a mano",
    desc: "Chigüi, nuestro asistente, te explica cualquier pantalla con palabras sencillas. Un manual paso a paso y, si lo necesitas, una persona del equipo.",
  },
]

const steps = [
  {
    n: '01',
    title: 'Regístrate',
    desc: 'Crea tu cuenta de posadero y publica tu posada desde tu panel: fotos, habitaciones, precios y métodos de cobro. Toma unos 10 minutos.',
  },
  {
    n: '02',
    title: 'Revisamos tu perfil',
    desc: 'Nuestro equipo verifica la información en 24–72 horas y te avisa por correo. Si falta algo, te ayudamos a completarlo.',
  },
  {
    n: '03',
    title: 'Publicada',
    desc: 'Tu posada aparece en el buscador, el mapa y las sugerencias. Durante la fase privada ya se ve en la web; al abrir las reservas, estarás lista desde el día uno.',
  },
  {
    n: '04',
    title: 'Recibe huéspedes',
    desc: 'Te llega un correo con cada solicitud. La confirmas desde tu panel, el huésped le paga a RESER-VE y te pagamos en cuanto recibimos el dinero (si aceptas cancelaciones, al vencer el plazo para cancelar).',
  },
]

export default async function PosaderosPage() {
  const t = await getT()
  return (
    <>
      <style>{`
        :root {
          --indigo: #1A2B4C;
          --indigo-deep: #0F1B30;
          --sand: #FDFBF7;
          --cream: #F5EFE0;
          --cacao: #E67E22;
          --cacao-dark: #C96510;
          --muted: #5E6A7D;
          --line: rgba(26,43,76,0.08);
          --sh: 0 8px 32px rgba(26,43,76,0.10);
        }
        *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
        body { font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif; background:var(--sand); color:var(--indigo); }

        /* Nav */
        .nav {
          position:sticky; top:var(--pp-h,0px); z-index:60;
          display:flex; align-items:center; justify-content:space-between;
          padding:1rem 2rem;
          background:rgba(253,251,247,0.95); backdrop-filter:blur(20px);
          border-bottom:1px solid var(--line);
        }
        .logo { font-size:1.4rem; font-weight:800; letter-spacing:-0.04em; color:var(--indigo); text-decoration:none; }
        .logo span { color:var(--cacao); }
        .nav-cta {
          padding:0.65rem 1.2rem; border-radius:8px;
          background:var(--cacao); color:white;
          font-size:0.84rem; font-weight:700;
          text-decoration:none; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;
          box-shadow:0 6px 20px rgba(230,126,34,0.25);
        }
        @media(hover:hover) and (pointer:fine){ .nav-cta:hover { background:var(--cacao-dark); transform:translateY(-1px); } }
        /* Hero */
        .hero {
          position:relative; overflow:hidden;
          min-height:82vh; display:flex; align-items:center;
          padding:6rem 2rem 4rem;
        }
        .hero-bg {
          position:absolute; inset:0;
          background-image:url('/images/Jape.webp');
          background-size:cover; background-position:center;
          filter:saturate(1.05) brightness(0.55);
        }
        .hero-overlay {
          position:absolute; inset:0;
          background:linear-gradient(110deg, rgba(15,27,48,0.88) 0%, rgba(26,43,76,0.55) 50%, rgba(26,43,76,0.1) 100%);
        }
        .hero-content { position:relative; z-index:2; max-width:1100px; margin:0 auto; width:100%; }
        .hero-panel { max-width:620px; color:white; }
        .hero-eyebrow {
          display:inline-flex; align-items:center; gap:0.5rem;
          font-size:0.76rem; font-weight:700; letter-spacing:0; 
          background:#B85A0D; color:white;
          padding:0.45rem 1rem; border-radius:999px; margin-bottom:1.5rem;
        }
        .hero h1 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(2.8rem,6vw,5rem);
          font-weight:800; line-height:0.95; letter-spacing:-0.04em;
          margin-bottom:1.4rem;
        }
        .hero h1 em { font-style:italic; color:#ffc88a; }
        .hero-sub { font-size:1.05rem; color:rgba(255,255,255,0.8); line-height:1.75; margin-bottom:2.2rem; max-width:500px; }
        .hero-btns { display:flex; gap:1rem; flex-wrap:wrap; }
        .btn-primary {
          display:inline-flex; align-items:center; gap:0.5rem;
          padding:1rem 1.8rem; border-radius:8px;
          background:var(--cacao); color:white;
          font-size:0.92rem; font-weight:700; text-decoration:none;
          box-shadow:none; transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;
        }
        @media(hover:hover) and (pointer:fine){ .btn-primary:hover { background:var(--cacao-dark); transform:translateY(-2px); } }
        .btn-ghost-white {
          display:inline-flex; align-items:center; gap:0.5rem;
          padding:1rem 1.8rem; border-radius:8px;
          background:rgba(255,255,255,0.1); color:white;
          font-size:0.92rem; font-weight:600; text-decoration:none;
          border:1.5px solid rgba(255,255,255,0.28); transition:transform 0.22s var(--ease-out),background-color 0.22s ease,color 0.22s ease,border-color 0.22s ease,box-shadow 0.22s ease,opacity 0.22s ease;
        }
        .btn-ghost-white:hover { background:rgba(255,255,255,0.18); }

        /* Benefits */
        .section { padding:4rem 2rem; max-width:1100px; margin:0 auto; }
        .sec-eyebrow {
          font-size:0.74rem; font-weight:700; letter-spacing:0; 
          color:#B85A0D; margin-bottom:0.7rem;
        }
        .sec-title {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(1.9rem,4vw,2.9rem); font-weight:700;
          letter-spacing:-0.03em; line-height:1.1;
          margin-bottom:1rem; color:var(--indigo);
        }
        .sec-sub { font-size:1rem; color:var(--muted); line-height:1.7; max-width:540px; margin-bottom:3rem; }

        .benefits-grid {
          display:grid; grid-template-columns:repeat(3,1fr); gap:1.4rem;
        }
        @media(max-width:860px){ .benefits-grid { grid-template-columns:repeat(2,1fr); } }
        @media(max-width:560px){ .benefits-grid { grid-template-columns:1fr; } }

        .benefit-card {
          background:white; border:1.5px solid var(--line);
          border-radius:10px; padding:1.6rem 1.4rem;
          box-shadow:var(--sh); transition:transform 0.24s var(--ease-out),background-color 0.24s ease,color 0.24s ease,border-color 0.24s ease,box-shadow 0.24s ease,opacity 0.24s ease;
        }
        @media(hover:hover) and (pointer:fine){ .benefit-card:hover { transform:translateY(-3px); box-shadow:0 16px 48px rgba(26,43,76,0.12); border-color:rgba(230,126,34,0.2); } }
        .benefit-icon {
          width:52px; height:52px; border-radius:10px;
          background:rgba(230,126,34,0.08); color:var(--cacao);
          display:flex; align-items:center; justify-content:center;
          margin-bottom:1rem;
        }
        .benefit-title { font-size:0.98rem; font-weight:700; margin-bottom:0.48rem; color:var(--indigo); }
        .benefit-desc { font-size:0.86rem; color:var(--muted); line-height:1.65; }

        /* Próximamente */
        .soon { margin-top:2rem; background:var(--indigo); color:white; border-radius:16px; padding:1.9rem 1.7rem; }
        .soon-tag { display:inline-block; font-size:.75rem; font-weight:700; color:var(--indigo); background:#FFC88A; padding:.28rem .7rem; border-radius:999px; margin-bottom:.9rem; }
        .soon-title { font-family:'Playfair Display',Georgia,serif; font-size:1.6rem; font-weight:700; margin-bottom:.5rem; }
        .soon-desc { color:rgba(255,255,255,.75); font-size:.95rem; line-height:1.65; max-width:62ch; margin-bottom:1.4rem; }
        .soon-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:1rem; }
        @media(max-width:760px){ .soon-grid { grid-template-columns:1fr; } }
        .soon-item { display:flex; gap:.8rem; align-items:flex-start; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.12); border-radius:12px; padding:1rem; color:#FFC88A; }
        .soon-item div { display:flex; flex-direction:column; gap:.2rem; }
        .soon-item strong { color:white; font-size:.95rem; }
        .soon-item span { color:rgba(255,255,255,.7); font-size:.86rem; line-height:1.5; }

        /* Terms */
        .terms-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:1.2rem; }
        @media(max-width:860px){ .terms-grid { grid-template-columns:repeat(2,1fr); } }
        @media(max-width:480px){ .terms-grid { grid-template-columns:1fr; } }
        .term { background:white; border:1.5px solid var(--line); border-radius:10px; padding:1.5rem 1.3rem; box-shadow:var(--sh); }
        .term-big { font-family:'Playfair Display',Georgia,serif; font-size:2.1rem; font-weight:800; color:var(--cacao); line-height:1; margin-bottom:.7rem; }
        .term-t { font-size:.95rem; font-weight:700; margin-bottom:.4rem; }
        .term p { font-size:.84rem; color:var(--muted); line-height:1.6; }
        .mvp-note { margin-top:1.6rem; background:var(--cream); border:1.5px solid rgba(230,126,34,0.18); border-radius:10px; padding:1.1rem 1.3rem; font-size:.88rem; line-height:1.65; color:var(--indigo); max-width:72ch; }
        .mvp-note a { color:#B85A0D; font-weight:700; text-decoration:none; }

        /* Steps */
        .steps-section { background:var(--indigo); padding:4.5rem 2rem; }
        .steps-inner { max-width:1100px; margin:0 auto; }
        .steps-section .sec-eyebrow { color:rgba(230,126,34,0.9); }
        .steps-section .sec-title { color:white; }
        .steps-section .sec-sub { color:rgba(255,255,255,0.62); }
        .steps-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:1.2rem; }
        @media(max-width:860px){ .steps-grid { grid-template-columns:repeat(2,1fr); } }
        @media(max-width:480px){ .steps-grid { grid-template-columns:1fr; } }
        .step-card { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:10px; padding:1.5rem 1.3rem; }
        .step-num { font-family:'Playfair Display',Georgia,serif; font-size:2.2rem; font-weight:800; color:rgba(230,126,34,0.5); line-height:1; margin-bottom:0.8rem; }
        .step-title { font-size:0.97rem; font-weight:700; color:white; margin-bottom:0.4rem; }
        .step-desc { font-size:0.83rem; color:rgba(255,255,255,0.55); line-height:1.6; }

        /* Vision callout */
        .vision-callout {
          background:var(--cream); border:1.5px solid rgba(230,126,34,0.18);
          border-radius:12px; padding:2.4rem 2.2rem;
          display:flex; align-items:center; gap:2rem;
          margin-top:3rem; flex-wrap:wrap;
        }
        .vision-text { flex:1; min-width:260px; }
        .vision-text h3 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:1.35rem; font-weight:700; color:var(--indigo);
          margin-bottom:0.5rem;
        }
        .vision-text p { font-size:0.88rem; color:var(--muted); line-height:1.65; }
        .vision-link {
          padding:0.8rem 1.5rem; border-radius:999px;
          background:var(--indigo); color:white;
          font-size:0.86rem; font-weight:700;
          text-decoration:none; white-space:nowrap; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;
          flex-shrink:0;
        }
        @media(hover:hover) and (pointer:fine){ .vision-link:hover { background:#1e3a6e; transform:translateY(-1px); } }
        /* CTA */
        .cta-section { background:var(--cream); padding:4rem 2rem; text-align:center; }
        .cta-box { max-width:580px; margin:0 auto; }
        .cta-box h2 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(1.8rem,4vw,2.6rem); font-weight:700;
          letter-spacing:-0.03em; color:var(--indigo); margin-bottom:0.8rem;
        }
        .cta-box p { font-size:1rem; color:var(--muted); line-height:1.7; margin-bottom:2rem; }
        .cta-btns { display:flex; gap:0.8rem; justify-content:center; flex-wrap:wrap; }
        .btn-indigo {
          padding:0.95rem 1.8rem; border-radius:8px;
          background:var(--indigo); color:white;
          font-size:0.92rem; font-weight:700;
          text-decoration:none; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;
          box-shadow:0 8px 24px rgba(26,43,76,0.22);
        }
        @media(hover:hover) and (pointer:fine){ .btn-indigo:hover { background:#1e3a6e; transform:translateY(-1px); } }
        @media(max-width:640px){
          .hero { min-height:75vh; padding:5rem 1.25rem 3rem; }
          .section { padding:3rem 1.25rem; }
          .steps-section { padding:3.5rem 1.25rem; }
          .cta-section { padding:3rem 1.25rem; }
        }
      `}</style>

      {/* Nav */}
      <nav className="nav">
        <a href="/" className="logo">RESER<span>-VE</span></a>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <a href="/register?role=host" className="nav-cta pos-nav-cta">{t('Registra tu posada')}</a>
          <NavUser />
        </div>
      </nav>

      {/* Hero */}
      <section className="hero">
        <div className="hero-bg" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <div className="hero-panel">
            <div className="hero-eyebrow">{t("Para posaderos · Fase privada")}</div>
            <h1>{t('Publica tu posada')}<br/><em>{t('en RESER-VE')}</em></h1>
            <p className="hero-sub">
              {t("Llega a viajeros de Venezuela y del exterior que buscan dónde quedarse. Publicar es gratis: solo pagas un 10% cuando recibes una reserva confirmada.")}
            </p>
            <div className="hero-btns">
              <a href="/register?role=host" className="btn-primary">
                {t('Publicar mi posada')}
              </a>
              <a href="#como-funciona" className="btn-ghost-white">{t("Cómo funciona")}</a>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <div className="section">
        <div className="sec-eyebrow">{t("Por qué RESER-VE")}</div>
        <h2 className="sec-title">{t("Un sistema completo para tu posada. Gratis.")}</h2>
        <p className="sec-sub">{t("Todo lo que necesitas para gestionar tu posada en un solo lugar: calendario, cobros, recepción, estadísticas y más. Sin mensualidad: solo pagas el 10% de las reservas que te llegan por RESER-VE.")}</p>
        <div className="benefits-grid">
          {benefits.map(b => (
            <div key={b.title} className="benefit-card">
              <div className="benefit-icon">{b.icon}</div>
              <div className="benefit-title">{t(b.title)}</div>
              <div className="benefit-desc">{t(b.desc)}</div>
            </div>
          ))}
        </div>

        {/* Próximas fases: visibilidad y digitalización */}
        <div className="soon">
          <div className="soon-tag">{t('Próximamente')}</div>
          <h3 className="soon-title">{t('Planes de visibilidad y digitalización')}</h3>
          <p className="soon-desc">{t('En las siguientes fases de la plataforma ofreceremos planes para que tu posada destaque, y la digitalización de tu posada con fotos y videos profesionales. Si te unes ahora, serás de los primeros en saberlo.')}</p>
          <div className="soon-grid">
            <div className="soon-item">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>
              <div><strong>{t('Planes de visibilidad')}</strong><span>{t('Más presencia para tu posada dentro de RESER-VE.')}</span></div>
            </div>
            <div className="soon-item">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              <div><strong>{t('Fotos profesionales')}</strong><span>{t('Una sesión de fotos para mostrar tu posada como es.')}</span></div>
            </div>
            <div className="soon-item">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>
              <div><strong>{t('Videos profesionales')}</strong><span>{t('Videos de tu posada para tu página y tus redes.')}</span></div>
            </div>
          </div>
        </div>

        {/* Vision callout */}
        <div className="vision-callout">
          <div className="vision-text">
            <h3>{t("¿Quiénes somos?")}</h3>
            <p>{t("RESER-VE es un proyecto respaldado por Dos Locos de Viaje, una comunidad de viajeros venezolanos. Te contamos por qué nos enfocamos en las posadas.")}</p>
          </div>
          <a href="/vision" className="vision-link">{t("Sobre nosotros")}</a>
        </div>
      </div>

      {/* Condiciones */}
      <section className="section" id="condiciones" style={{paddingTop:0}}>
        <div className="sec-eyebrow">{t("Condiciones claras")}</div>
        <h2 className="sec-title">{t("Reglas simples, sin letra pequeña")}</h2>
        <div className="terms-grid">
          <div className="term"><div className="term-big">0 $</div><div className="term-t">{t('Publicar y mantener tu posada')}</div><p>{t('Sin mensualidad, sin costo de alta, sin permanencia. Puedes pausar tu publicación cuando quieras (al reactivarla pasa por una revisión rápida).')}</p></div>
          <div className="term"><div className="term-big">10%</div><div className="term-t">{t('Solo por reserva confirmada')}</div><p>{t('Lo asume la posada; el viajero paga exactamente tu precio.')} <strong>{t('Tarifa fundadora:')}</strong> {t('si te unes en la fase privada, 10% garantizado 12 meses desde la apertura.')}</p></div>
          <div className="term"><div className="term-big">=</div><div className="term-t">{t('Paridad de precio')}</div><p>{t('El precio en RESER-VE debe ser el mismo que en tus otros canales, y si haces una oferta o promoción en otro lado, también debe estar aquí. Incumplirlo puede llevar a la suspensión.')}</p></div>
          <div className="term"><div className="term-big">{t('Chat')}</div><div className="term-t">{t('Todo por la app')}</div><p>{t('La comunicación con huéspedes se hace por el chat de RESER-VE. Así evitamos fraudes y protegemos a ambas partes.')}</p></div>
        </div>
        <div className="mvp-note">
          <strong>{t('Estamos en fase privada (MVP).')}</strong> {t('Ya puedes crear tu cuenta y publicar tu posada; las reservas del público se abrirán en unas semanas, cuando terminemos de perfeccionar el proceso de pago y reserva. Las posadas fundadoras mantienen el 10% de comisión durante 12 meses tras la apertura y salen primero en el lanzamiento. Más adelante ofreceremos servicios opcionales de fotografía profesional y digitalización.')}
          {' '}<a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener">{t("Lee la guía completa para posaderos →")}</a>
        </div>
      </section>

      {/* Steps */}
      <section className="steps-section" id="como-funciona">
        <div className="steps-inner">
          <div className="sec-eyebrow">{t("Proceso")}</div>
          <h2 className="sec-title" style={{color:'white'}}>{t("Cómo empezar")}</h2>
          <p className="sec-sub">{t("Toma unos 10 minutos.")}</p>
          <div className="steps-grid">
            {steps.map(s => (
              <div key={s.n} className="step-card">
                <div className="step-num">{s.n}</div>
                <div className="step-title">{t(s.title)}</div>
                <div className="step-desc">{t(s.desc)}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="cta-section">
        <div className="cta-box">
          <h2>{t("Publica tu posada")}</h2>
          <p>{t("Crea tu cuenta de posadero y envía tu posada a revisión. Si tienes dudas, escríbenos a hola@reser-ve.com.")}</p>
          <div className="cta-btns">
            <a href="/register?role=host" className="btn-primary">{t("Registrar mi posada")}</a>
            <a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener" className="btn-indigo">{t("Descargar guía (PDF)")}</a>
          </div>
        </div>
      </section>
    </>
  )
}
