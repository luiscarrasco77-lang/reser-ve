import Link from 'next/link'
import type { Metadata } from 'next'
import NavUser from '@/components/NavUser'
import { getT } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Términos y Condiciones'), description: t('Términos y condiciones de uso de RESER-VE.') }
}

const SECCIONES: { t: string; p: string[] }[] = [
  { t: '1. Qué es RESER-VE', p: [
    'RESER-VE es una plataforma que conecta viajeros con posadas y anfitriones locales ("posaderos") en Venezuela. RESER-VE facilita el descubrimiento y la solicitud de reservas, pero no es propietaria ni operadora de las posadas listadas.',
    'La relación de alojamiento se establece directamente entre el viajero y el posadero.',
  ]},
  { t: '2. Reservas y pagos', p: [
    'Al solicitar una reserva, el viajero envía una solicitud que el posadero puede confirmar o rechazar. Una reserva solo es firme cuando el posadero la confirma.',
    'El precio mostrado es el precio final que paga el viajero; RESER-VE no añade comisiones al viajero. Al enviar la solicitud, el viajero paga el importe a RESER-VE, que lo recibe en nombre del posadero, a través de los métodos disponibles (Zelle, Pago Móvil, Binance o tarjeta internacional). Los pagos en bolívares se calculan a la tasa del día que publica RESER-VE, tomada del mercado de USDT en Binance P2P y fijada cada mañana. Si el pago no se reporta dentro de las 3 horas siguientes, la solicitud se cancela y las fechas vuelven a quedar disponibles. RESER-VE retiene el pago mientras la posada decide: si la posada no acepta la solicitud en 24 horas, o la rechaza, RESER-VE devuelve al viajero el 100% de lo pagado por el mismo medio (los pagos en bolívares se devuelven por el mismo monto en bolívares).',
    'Anticipo: si la posada lo indica, el viajero paga a RESER-VE solo un anticipo (30% o 50% del total) y el resto directamente al posadero al llegar, en dólares o en bolívares a la tasa que acuerde con el posadero. RESER-VE no responde por ese segundo pago; el posadero indica en la plataforma si lo recibió, si no se pagó o si el viajero no se presentó.',
    'RESER-VE paga al posadero lo cobrado por la reserva, descontada su comisión sobre el total, en dólares (Zelle o USDT por Binance), en cuanto RESER-VE recibe el pago. Si la política de cancelación de la posada todavía permite al viajero cancelar con reembolso, RESER-VE retiene el importe hasta que vence ese plazo y entonces lo paga; si el viajero cancela dentro del plazo, se le reembolsa según la política. Los reembolsos por cancelación se calculan según la política de cancelación publicada por la posada y los realiza RESER-VE por el mismo medio de pago o uno equivalente. El viajero nunca debe pagar el alojamiento al posadero ni a terceros por fuera de la plataforma.',
  ]},
  { t: '3. Cancelaciones', p: [
    'Cada posada define su propia política de cancelación, indicada en su página. El viajero puede cancelar una solicitud en estado "pendiente" desde su panel de reservas.',
    'Las solicitudes pagadas que el posadero no acepte en 24 horas se cancelan automáticamente y se reembolsan íntegramente.',
    'Si el posadero cancela una reserva confirmada sin una causa justificada (hechos imprevisibles que impidan la estadía), el viajero recibe el reembolso total de lo pagado a RESER-VE, y RESER-VE puede bloquear esas fechas en el calendario de la posada, aplicar una penalización al posadero o suspender su anuncio.',
    'Está prohibido pactar o realizar pagos del alojamiento por fuera de RESER-VE (en efectivo, transferencias directas u otros medios), salvo el resto en la posada cuando la reserva tiene anticipo. RESER-VE puede suspender las cuentas que lo hagan.',
  ]},
  { t: '4. Responsabilidades del posadero', p: [
    'El posadero es responsable de la exactitud de la información publicada (fotos, precios, servicios, disponibilidad) y de la calidad del alojamiento. RESER-VE revisa las posadas antes de publicarlas, pero no garantiza cada estancia.',
    'Paridad de precios: el precio publicado en RESER-VE debe ser igual o mejor que el ofrecido por el posadero en otros canales (WhatsApp, redes sociales, página propia, Booking, Airbnb u otros) para la misma posada y fechas. No se permite inflar el precio en la plataforma para trasladar la comisión al viajero.',
    'Ofertas y promociones: si el posadero ofrece un descuento, promoción o tarifa especial en cualquier otro canal, debe ofrecer la misma condición en RESER-VE durante el mismo periodo.',
    'Comunicación y pagos dentro de la plataforma: el posadero no debe invitar a los viajeros que lo contactaron por RESER-VE a reservar o pagar por otros canales para evitar la comisión.',
    'Incumplimientos: RESER-VE revisa las conversaciones de la plataforma con herramientas automáticas y atiende los avisos de los viajeros. Incumplir la paridad de precios, las ofertas equivalentes o la regla de comunicación dentro de la plataforma puede dar lugar a un aviso y, si se repite, a la suspensión de la posada o de la cuenta.',
  ]},
  { t: '5. Conducta del usuario', p: [
    'Los usuarios se comprometen a proporcionar información veraz, a no usar la plataforma con fines fraudulentos y a tratar con respeto a anfitriones y demás viajeros.',
    'Para prevenir fraudes y proteger a ambas partes, los mensajes entre viajeros y posaderos pueden ser revisados de forma automatizada y, si hay una alerta, por el equipo de RESER-VE.',
    'RESER-VE puede suspender cuentas o posadas que incumplan estos términos.',
  ]},
  { t: '6. Reseñas', p: [
    'Solo los viajeros con una reserva confirmada o completada pueden dejar reseñas. Las reseñas deben ser honestas y respetuosas.',
  ]},
  { t: '7. Limitación de responsabilidad', p: [
    'RESER-VE actúa como intermediario tecnológico. No se hace responsable de disputas, daños o incumplimientos derivados de la relación directa entre viajero y posadero, dentro de lo permitido por la ley.',
  ]},
  { t: '8. Cambios', p: [
    'RESER-VE puede actualizar estos términos. El uso continuado de la plataforma implica la aceptación de la versión vigente.',
  ]},
]

export default async function TerminosPage() {
  const t = await getT()
  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--sand:#FDFBF7;--muted:#5d6b80;--line:rgba(26,43,76,0.1);}
        *,*::before,*::after{box-sizing:border-box;}
        body{margin:0;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;background:var(--sand);color:var(--indigo);}
        .nav{background:white;border-bottom:1.5px solid var(--line);padding:0 2rem;height:64px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:var(--pp-h,0px);z-index:50;}
        .logo{font-size:1.25rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .logo span{color:var(--cacao);}
        .back{font-size:0.85rem;color:var(--muted);text-decoration:none;font-weight:600;}
        .wrap{max-width:760px;margin:0 auto;padding:3rem 1.5rem 5rem;}
        h1{font-family:'Playfair Display',Georgia,serif;font-size:2.2rem;font-weight:700;margin:0 0 .3rem;}
        .sub{color:var(--muted);font-size:.9rem;margin-bottom:2.5rem;}
        h2{font-size:1.1rem;font-weight:800;margin:2rem 0 .6rem;color:var(--indigo);}
        p{line-height:1.75;color:#33445c;margin:.5rem 0;font-size:.95rem;}
        .foot{margin-top:3rem;padding-top:1.5rem;border-top:1px solid var(--line);font-size:.85rem;color:var(--muted);}
      `}</style>
      <nav className="nav">
        <Link href="/" className="logo">RESER<span>-VE</span></Link>
        <NavUser />
      </nav>
      <main className="wrap">
        <h1>{t("Términos y Condiciones")}</h1>
        <div className="sub">{t('Última actualización: noviembre 2026')}{t('_legal_nota') !== '_legal_nota' && <> · {t('_legal_nota')}</>}</div>
        {SECCIONES.map(s => (
          <section key={s.t}>
            <h2>{t(s.t)}</h2>
            {s.p.map((par, i) => <p key={i}>{t(par)}</p>)}
          </section>
        ))}
        <div className="foot">
          {t('¿Dudas sobre estos términos? Escríbenos a')} <a href="mailto:hola@reser-ve.com" style={{ color: 'var(--cacao)' }}>hola@reser-ve.com</a> · {t('Consulta también nuestra')} <Link href="/privacidad" style={{ color: 'var(--cacao)' }}>{t('Política de Privacidad')}</Link>.
        </div>
      </main>
    </>
  )
}
