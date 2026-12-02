import Link from 'next/link'
import type { Metadata } from 'next'
import NavUser from '@/components/NavUser'
import { getT } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: t('Preguntas frecuentes'),
    description: t('Respuestas a las preguntas más comunes sobre RESER-VE, reservas, pagos y posadas venezolanas.'),
  }
}

const faqs = [
  {
    category: 'Sobre RESER-VE',
    items: [
      {
        q: '¿Qué es RESER-VE?',
        a: 'Una plataforma para encontrar y reservar posadas en Venezuela: Los Roques, Mérida, Mochima, Canaima, Margarita y más destinos. Cada posada tiene su página con fotos, precio, servicios y ubicación, y la coordinación con el posadero se hace por un chat dentro de la plataforma.',
      },
      {
        q: '¿Qué es USDT? ¿Por qué los precios están en USDT?',
        a: 'USDT es un dólar digital (una «stablecoin»): 1 USDT vale siempre 1 dólar estadounidense. Mostramos los precios en USDT porque así los ves igual estés en Venezuela o fuera. No necesitas tener USDT: puedes pagar con Zelle, tarjeta internacional, transferencia en Europa (en euros), Pago Móvil en bolívares o, si quieres, con USDT por Binance.',
      },
      {
        q: '¿El viajero paga alguna comisión?',
        a: 'No. RESER-VE no cobra nada extra al viajero. El precio que ves es el precio final que pagas. Sin sorpresas, sin cargos ocultos.',
      },
      {
        q: '¿Cómo está respaldada la plataforma?',
        a: 'RESER-VE es un proyecto respaldado por Dos Locos de Viaje, una comunidad venezolana de viajeros que cree en el turismo auténtico y responsable. Cada posada listada es revisada manualmente para garantizar calidad.',
      },
    ],
  },
  {
    category: 'Reservas y pagos',
    items: [
      {
        q: '¿Cómo funciona el proceso de reserva?',
        a: 'Durante la fase privada las reservas aún no están abiertas: puedes crear tu cuenta y guardar tus favoritas. Cuando abran: encuentra tu posada, elige fechas y huéspedes y paga tu reserva a RESER-VE. La solicitud le llega al posadero en cuanto pagas y tiene 24 horas para aceptarla; si no la acepta, te devolvemos el 100%. Mientras tanto el dinero queda retenido en RESER-VE, así que está protegido. La llegada y los detalles se coordinan por el chat de RESER-VE.',
      },
      {
        q: '¿Qué métodos de pago se aceptan?',
        a: 'Le pagas la reserva a RESER-VE, en un solo pago: Zelle (en dólares), Pago Móvil en bolívares (a la tasa Binance del día) o Binance (USDT). Pronto también con tarjeta internacional. Los extras que pidas en la posada (comidas, tours) se pagan allá.',
      },
      {
        q: '¿Puedo cancelar mi reserva?',
        a: 'Las políticas de cancelación las define cada posadero de forma individual. Encontrarás los detalles en la página de cada posada. Te recomendamos leerlas antes de confirmar tu reserva y escribirle al anfitrión por el chat de RESER-VE ante cualquier cambio.',
      },
      {
        q: '¿Es seguro pagar por Zelle?',
        a: 'Sí. Pagas a las cuentas oficiales de RESER-VE que aparecen en tu reserva, y nosotros verificamos el pago. El dinero queda retenido en RESER-VE: si la posada no acepta tu solicitud en 24 horas, te lo devolvemos completo. Nunca envíes dinero a datos que te lleguen por WhatsApp, redes o correo: si alguien te lo pide, avísanos.',
      },
    ],
  },
  {
    category: 'Posadas y destinos',
    items: [
      {
        q: '¿Qué es una posada venezolana?',
        a: 'Una posada es un alojamiento pequeño, generalmente familiar, que forma parte de la tradición turística venezolana. A diferencia de los hoteles de cadena, las posadas ofrecen una experiencia personal, auténtica y cercana. El posadero suele vivir en el lugar y conoce a fondo su región.',
      },
      {
        q: '¿Las posadas están verificadas?',
        a: 'Sí. Antes de publicar cualquier posada en RESER-VE, nuestro equipo verifica la información del alojamiento, las fotos y los datos del anfitrión. Además, solo publicamos reseñas de huéspedes con una reserva confirmada en la plataforma.',
      },
      {
        q: '¿Cuáles son los destinos disponibles?',
        a: 'Actualmente cubrimos las principales regiones turísticas de Venezuela: Los Roques, Isla Margarita, Mochima, Morrocoy, Canaima, Gran Sabana, Mérida, Choroní y más. Estamos agregando nuevas posadas constantemente.',
      },
      {
        q: '¿Puedo buscar por región?',
        a: 'Sí. En el buscador puedes seleccionar regiones completas como "Caribe Central", "Los Andes", "Islas del Caribe" o "Gran Sabana y Canaima", y ver todas las posadas disponibles en esa zona.',
      },
    ],
  },
  {
    category: 'Para posaderos',
    items: [
      {
        q: '¿Cómo publico mi posada en RESER-VE?',
        a: 'Crea una cuenta como posadero, entra a tu panel y pulsa "Publicar mi primera posada". Sube fotos, habitaciones, precios y métodos de cobro. Nuestro equipo la revisa en 24–72 horas y te avisa por correo cuando esté publicada. Publicar es gratis.',
      },
      {
        q: '¿Cuánto cobra RESER-VE a los posaderos?',
        a: 'Publicar es gratis y sin mensualidad. Encontrarás las condiciones completas (comisión por reserva confirmada y paridad de precio) en la página para posaderos: reser-ve.com/posaderos.',
      },
      {
        q: '¿Quién controla los precios y disponibilidad?',
        a: 'Tú como posadero tienes control total sobre tus precios, métodos de pago aceptados y políticas de la posada. La comunicación con el huésped se hace por el chat de RESER-VE, para proteger a ambas partes.',
      },
    ],
  },
]

export default async function FaqPage() {
  const t = await getT()
  return (
    <>
      <style>{`
        :root {
          --indigo: #1A2B4C;
          --indigo-deep: #0F1B30;
          --sand: #FDFBF7;
          --cacao: #E67E22;
          --cacao-dark: #C96510;
          --muted: #5E6A7D;
          --line: rgba(26,43,76,0.08);
        }
        *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
        body { font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif; background:var(--sand); color:var(--indigo); }

        .nav {
          position:sticky; top:var(--pp-h,0px); z-index:60;
          display:flex; align-items:center; justify-content:space-between;
          padding:1rem 2rem;
          background:rgba(253,251,247,0.95); backdrop-filter:blur(20px);
          border-bottom:1px solid var(--line);
        }
        .logo { font-size:1.4rem; font-weight:800; letter-spacing:-0.04em; color:var(--indigo); text-decoration:none; }
        .logo span { color:var(--cacao); }
        .nav-back { font-size:0.85rem; color:var(--muted); text-decoration:none; display:flex; align-items:center; gap:0.4rem; transition:color 0.2s; }
        .nav-back:hover { color:var(--indigo); }

        .hero-faq {
          background:linear-gradient(135deg, var(--indigo-deep) 0%, #1e3a6e 100%);
          padding:4rem 2rem 3.5rem;
          text-align:center;
          color:white;
        }
        .hero-faq h1 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:clamp(2.2rem,5vw,3.5rem);
          font-weight:800; letter-spacing:-0.03em;
          margin-bottom:0.9rem;
        }
        .hero-faq p { font-size:1.05rem; color:rgba(255,255,255,0.72); max-width:520px; margin:0 auto; line-height:1.7; }

        .faq-wrap { max-width:760px; margin:0 auto; padding:3.5rem 2rem 5rem; }

        .faq-category { margin-bottom:3rem; }
        .cat-title {
          font-size:0.74rem; font-weight:700; letter-spacing:0;
           color:var(--cacao);
          margin-bottom:1.2rem; padding-bottom:0.7rem;
          border-bottom:2px solid rgba(230,126,34,0.18);
        }

        details {
          border:1.5px solid var(--line);
          border-radius:10px;
          margin-bottom:0.7rem;
          background:white;
          overflow:hidden;
          transition:box-shadow 0.2s;
        }
        details:hover { box-shadow:0 4px 20px rgba(26,43,76,0.07); }
        details[open] { box-shadow:0 4px 20px rgba(26,43,76,0.10); }

        summary {
          display:flex; align-items:center; justify-content:space-between;
          padding:1.1rem 1.3rem;
          font-size:0.95rem; font-weight:600; color:var(--indigo);
          cursor:pointer; list-style:none; gap:1rem;
          user-select:none;
        }
        summary::-webkit-details-marker { display:none; }
        summary::after {
          content:''; flex-shrink:0;
          width:18px; height:18px;
          background:url("data:image/svg+xml,%3Csvg viewBox='0 0 24 24' fill='none' stroke='%237A8699' strokeWidth='2' xmlns='http://www.w3.org/2000/svg'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E") center/contain no-repeat;
          transition:transform 0.22s;
        }
        details[open] summary::after { transform:rotate(180deg); }

        .faq-answer {
          padding:0 1.3rem 1.2rem;
          font-size:0.9rem; color:var(--muted);
          line-height:1.75; border-top:1px solid var(--line);
          padding-top:0.9rem;
        }

        .cta-box {
          background:linear-gradient(135deg, var(--indigo) 0%, #1e3a6e 100%);
          border-radius:12px; padding:3rem 2rem;
          text-align:center; color:white; margin-top:3rem;
        }
        .cta-box h2 {
          font-family:'Playfair Display',Georgia,serif;
          font-size:1.8rem; font-weight:700; margin-bottom:0.7rem;
        }
        .cta-box p { color:rgba(255,255,255,0.72); margin-bottom:1.6rem; font-size:0.95rem; }
        .cta-btns { display:flex; gap:0.8rem; justify-content:center; flex-wrap:wrap; }
        .btn-primary {
          padding:0.85rem 1.6rem; border-radius:8px;
          background:var(--cacao); color:white;
          font-size:0.9rem; font-weight:700;
          text-decoration:none; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;
          box-shadow:0 8px 24px rgba(230,126,34,0.3);
        }
        @media(hover:hover) and (pointer:fine){ .btn-primary:hover { background:var(--cacao-dark); transform:translateY(-1px); } }
        .btn-ghost {
          padding:0.85rem 1.6rem; border-radius:8px;
          background:rgba(255,255,255,0.1); color:white;
          font-size:0.9rem; font-weight:600; border:1.5px solid rgba(255,255,255,0.25);
          text-decoration:none; transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;
        }
        .btn-ghost:hover { background:rgba(255,255,255,0.18); }

        @media(max-width:640px) {
          .hero-faq { padding:3rem 1.25rem 2.5rem; }
          .faq-wrap { padding:2.5rem 1.25rem 4rem; }
        }
      `}</style>

      <nav className="nav">
        <a href="/" className="logo">RESER<span>-VE</span></a>
        <NavUser />
      </nav>

      <section className="hero-faq">
        <h1>{t("Preguntas frecuentes")}</h1>
        <p>{t("Todo lo que necesitas saber antes de reservar tu próxima aventura venezolana.")}</p>
      </section>

      <div className="faq-wrap">
        {faqs.map(cat => (
          <div key={cat.category} className="faq-category">
            <div className="cat-title">{t(cat.category)}</div>
            {cat.items.map(item => (
              <details key={item.q}>
                <summary>{t(item.q)}</summary>
                <div className="faq-answer">{t(item.a)}</div>
              </details>
            ))}
          </div>
        ))}

        <div className="cta-box">
          <h2>{t("¿Tienes otra pregunta?")}</h2>
          <p>{t("Escríbenos y te respondemos en menos de 24 horas.")}</p>
          <div className="cta-btns">
            <a href="mailto:hola@reser-ve.com" className="btn-primary">{t("Contáctanos")}</a>
            <a href="/buscar" className="btn-ghost">{t("Explorar posadas")}</a>
          </div>
        </div>
      </div>
    </>
  )
}
