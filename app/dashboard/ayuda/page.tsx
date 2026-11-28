'use client'

import { useState } from 'react'
import Link from 'next/link'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles } from '@/components/pms/shared'

// Guía paso a paso del sistema de reservas, pensada para quien nunca usó un programa de gestión.
const SECCIONES: { id: string; icon: string; t: string; intro: string; pasos: string[]; tip?: string; link?: { href: string; l: string } }[] = [
  {
    id: 'empezar', icon: '🏁', t: 'Primeros pasos (5 minutos, una sola vez)',
    intro: 'Antes de anotar reservas, deja tu posada lista.',
    pasos: [
      'Entra a **Habitaciones** y carga lo que tienes: por ejemplo “Agregar **3 Matrimonial**, 2 personas, $40” y “Agregar **1 Cuádruple**, 4 personas, $70”. Ponle nombre a cada una si quieres (“Cabaña Azul”).',
      'El huésped verá esos tipos con su precio y cuántos quedan libres en sus fechas, y elegirá la combinación que le sirva (como en Booking). Si son 5 personas, el sistema le sugiere la opción más económica, p. ej. 1 Cuádruple + 1 Individual.',
      'Arriba eliges si cobras **por habitación** o **por persona**. Abajo, en **Servicios adicionales**, añade lo que el huésped puede sumar al reservar: desayuno ($ por persona y noche), traslado (por unidad), tours…',
      'Entra a **Pagos** y escribe dónde quieres recibir tu dinero de RESER-VE: te pagamos siempre en **dólares**, por Zelle o Binance (USDT).',
      'Si también estás en Booking o Airbnb, entra a **Canales** y conecta sus calendarios (te explicamos cómo ahí mismo). Así esas reservas aparecen solas.',
      'Anota las reservas que ya tienes de aquí en adelante (las del cuaderno o WhatsApp) con **+ Nueva reserva**. ¡Listo! Desde ahora todo está en un solo lugar.',
    ],
    link: { href: '/dashboard/habitaciones', l: 'Configurar habitaciones' },
  },
  {
    id: 'hoy', icon: '☀️', t: 'Cada mañana: la pantalla “Hoy”',
    intro: 'Es lo primero que ves al entrar. Te dice qué pasa hoy en tu posada.',
    pasos: [
      '**Llegadas:** quién llega hoy y a qué habitación. Cuando llegue, tócalo y pulsa **Hacer check-in**.',
      '**Salidas:** quién se va hoy (habitaciones por preparar). Al irse, pulsa **Hacer check-out**.',
      '**En casa:** los huéspedes que están alojados ahora mismo.',
      '**Por cobrar:** cuánto te deben de reservas que anotaste tú, y quién.',
      'Si tienes **solicitudes de RESER-VE** sin responder, aparece un aviso amarillo arriba: respóndelas en menos de 24 horas.',
    ],
    link: { href: '/dashboard', l: 'Ir a Hoy' },
  },
  {
    id: 'nueva', icon: '✍️', t: 'Anotar una reserva que te llegó por WhatsApp, teléfono u otra página',
    intro: 'Hazlo apenas te confirmen. Son menos de 30 segundos y evita vender la misma habitación dos veces.',
    pasos: [
      'Pulsa **+ Nueva reserva** (está en Hoy, en el Plano y en Reservas). En el Plano también puedes tocar directamente el día y la habitación.',
      'Elige la **llegada** y la **salida**, y toca la **habitación** (o varias).',
      'Escribe el **nombre** del huésped y, si quieres, su teléfono, cédula y cuántas personas son.',
      'Elige **de dónde viene** (WhatsApp, Instagram, Booking…): así sabrás qué canal te trae más clientes.',
      'Pon el **total** de la estadía. Si ya te dio un **anticipo**, anótalo en “¿Ya te pagó algo?”.',
      'Pulsa **Crear reserva**. Si esa habitación ya está ocupada esas noches, el sistema te avisa antes de guardar.',
    ],
    tip: '¿Vas a cerrar unos días por vacaciones o mantenimiento? En + Nueva reserva elige “Cerrar habitaciones”.',
  },
  {
    id: 'plano', icon: '🗓️', t: 'El Plano: ver todas tus habitaciones de un vistazo',
    intro: 'Cada fila es una habitación y cada barra de color es una reserva. El color dice de dónde vino.',
    pasos: [
      'Usa **‹ Hoy ›** para moverte en el tiempo, y elige ver 1 semana, 2 semanas o 1 mes.',
      'Toca una **barra** para ver la reserva: datos del huésped, cobros, check-in, editar o cancelar.',
      'Toca un **espacio vacío** para crear una reserva justo ese día en esa habitación.',
      'La fila **“Libres”** de abajo te dice cuántas habitaciones te quedan cada noche (en rojo si estás lleno).',
      'Si una barra tiene **borde rojo**, hay dos reservas en la misma habitación la misma noche: cambia una de habitación.',
      'Las reservas en la fila **“Sin asignar”** todavía no tienen habitación: tócalas y pulsa **Editar** o **Asignar habitaciones**.',
    ],
    link: { href: '/dashboard/planning', l: 'Abrir el Plano' },
  },
  {
    id: 'cobrar', icon: '💵', t: 'Cobrar y llevar las cuentas',
    intro: 'En las reservas que anotas tú, el sistema lleva la cuenta de lo pagado y lo que falta.',
    pasos: [
      'Abre la reserva y, en **Anotar un pago**, elige cómo te pagó (Zelle, Pago Móvil, efectivo…) y el monto.',
      'Si te pagaron en **bolívares**, escribe el monto en Bs: el sistema lo convierte a dólares con la **tasa Binance del día** (la misma que usa RESER-VE), que se actualiza sola cada mañana.',
      'El **saldo pendiente** se calcula solo. En Reservas → “Con saldo pendiente” ves a todos los que te deben.',
      'Las reservas de **RESER-VE** no las cobras tú: el huésped nos paga a nosotros y te transferimos lo cobrado (total − 10%) en cuanto lo recibimos; si aceptas cancelaciones, al vencer el plazo para cancelar. Lo ves en **Pagos**.',
      'Si en **Pagos** elegiste **Anticipo**, el huésped nos paga el 30% o 50% y el resto te lo paga a ti al llegar. En la ficha de la reserva marca **Me pagó**, **No me pagó** o **No se presentó**.',
    ],
    link: { href: '/dashboard/pagos', l: 'Ver mis pagos' },
  },
  {
    id: 'reserve', icon: '🧡', t: 'Cuando llega una solicitud de RESER-VE',
    intro: 'Te llega un correo y aparece un aviso en Hoy.',
    pasos: [
      'Entra a **Reservas → Solicitudes RESER-VE** (o al enlace del correo).',
      'Revisa en el Plano que tengas habitación libre esas fechas.',
      'Las solicitudes te llegan **ya pagadas**: el huésped le paga a RESER-VE al enviarla y el dinero queda retenido.',
      'Pulsa **Confirmar** en menos de **24 horas**. Puedes ajustar el mensaje de bienvenida que le llega al huésped.',
      'Si la rechazas o no respondes a tiempo, se cancela y le devolvemos el 100% al huésped. Si la aceptas, te pagamos (al recibir el dinero o al vencer tu plazo de cancelación).',
      'Le asignamos sola la primera habitación libre. Si quieres otra, **arrastra la barra** en el Plano. El día que llegue, haz el check-in como con cualquier reserva.',
    ],
  },
  {
    id: 'canales', icon: '🔗', t: 'Conectar Booking, Airbnb, Expedia o Google (Canales)',
    intro: 'Para no vender la misma habitación dos veces: lo que se reserve en un canal se cierra solo en los demás.',
    pasos: [
      'Entra a **Canales** y, en la habitación que vendes en Booking (o Airbnb…), pulsa **+ Conectar canal**.',
      'Elige el canal y pega el **enlace iCal** que te da ese canal (te decimos dónde encontrarlo). Sus reservas aparecen en tu Plano.',
      'Copia el **enlace de RESER-VE** que te damos y pégalo en el canal. Así el canal cierra las fechas que se ocupen aquí o por WhatsApp.',
      'Si vendes la posada entera como un solo anuncio (p. ej. en Airbnb), conéctalo en **Anuncios de varias habitaciones**.',
      'Si algo choca, verás un aviso rojo en **Hoy** y en **Canales**: arrastra la reserva a otra habitación libre en el Plano.',
    ],
    tip: 'Los canales leen nuestro enlace cada pocas horas (lo deciden ellos). Para fechas muy cercanas, revisa antes de confirmar.',
    link: { href: '/dashboard/canales', l: 'Ir a Canales' },
  },
  {
    id: 'informes', icon: '📊', t: 'Informes y huéspedes',
    intro: 'Para saber cómo le va a tu posada sin hacer cuentas a mano.',
    pasos: [
      '**Informes:** ocupación del mes, ingresos, tarifa promedio y de qué canal vienen tus reservas. Compara con el mes anterior.',
      '**Huéspedes:** tu libreta de clientes, armada sola. Marca a los que repiten y tiene su WhatsApp a un toque.',
      'Todo se puede **Exportar a Excel** para tu contador o tus registros.',
    ],
    link: { href: '/dashboard/informes', l: 'Ver informes' },
  },
]

function md(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p)
}

export default function AyudaPage() {
  const [open, setOpen] = useState<string>('empezar')
  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .ay-hero{background:linear-gradient(135deg,#1A2B4C,#24406E);color:white;border-radius:12px;padding:1.6rem 1.8rem;margin-bottom:1.2rem}
        .ay-hero h1{font-family:'Playfair Display',Georgia,serif;font-size:1.9rem;margin:0 0 .4rem}
        .ay-hero p{margin:0;color:rgba(255,255,255,.85);line-height:1.55;max-width:720px}
        .ay-sec{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;margin-bottom:.7rem;overflow:hidden}
        .ay-q{width:100%;display:flex;align-items:center;gap:.8rem;background:none;border:none;padding:1rem 1.2rem;font-family:inherit;font-size:1rem;font-weight:700;color:#1A2B4C;cursor:pointer;text-align:left}
        .ay-q span.i{font-size:1.4rem}.ay-q span.c{margin-left:auto;color:#7A8699;transition:transform .2s}
        .ay-body{padding:0 1.2rem 1.2rem 3.4rem}
        .ay-body ol{margin:.6rem 0 0;padding-left:1.1rem}.ay-body li{margin:.45rem 0;line-height:1.55;font-size:.92rem}
        .ay-tip{background:#F6F2EC;border-radius:10px;padding:.65rem .85rem;font-size:.85rem;margin-top:.8rem}
        @media(max-width:600px){.ay-body{padding-left:1.2rem}}
      `}</style>
      <div className="pms" style={{ maxWidth: 900 }}>
        <div className="ay-hero">
          <h1>Cómo usar tu sistema de reservas</h1>
          <p>RESER-VE reemplaza el cuaderno, las notas del teléfono y los mensajes sueltos: todas tus reservas, de cualquier canal, en un solo lugar, sin overbooking y con tus cuentas al día. Sigue estos pasos en orden la primera vez.</p>
        </div>
        {SECCIONES.map((s, i) => (
          <div className="ay-sec" key={s.id}>
            <button className="ay-q" onClick={() => setOpen(open === s.id ? '' : s.id)} aria-expanded={open === s.id}>
              <span className="i">{s.icon}</span><span>{i + 1}. {s.t}</span><span className="c" style={{ transform: open === s.id ? 'rotate(180deg)' : 'none' }}>▾</span>
            </button>
            {open === s.id && (
              <div className="ay-body">
                <div className="pms-muted" style={{ fontSize: '.9rem' }}>{s.intro}</div>
                <ol>{s.pasos.map((p, j) => <li key={j}>{md(p)}</li>)}</ol>
                {s.tip && <div className="ay-tip">💡 {s.tip}</div>}
                {s.link && <Link href={s.link.href} className="pms-btn" style={{ display: 'inline-block', marginTop: '.9rem', textDecoration: 'none' }}>{s.link.l} →</Link>}
              </div>
            )}
          </div>
        ))}
        <div className="pms-card" style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div><b>¿Te trabaste?</b> <span className="pms-muted">Pregúntale a Chigüi (abajo a la derecha) o escríbenos a hola@reser-ve.com. Si prefieres, lo configuramos contigo.</span></div>
          <a href="/docs/Guia-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener noreferrer" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Guía en PDF</a>
        </div>
      </div>
    </>
  )
}
