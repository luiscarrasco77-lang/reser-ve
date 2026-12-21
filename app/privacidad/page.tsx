import Link from 'next/link'
import type { Metadata } from 'next'
import NavUser from '@/components/NavUser'
import { getT } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Política de Privacidad'), description: t('Cómo RESER-VE recopila, usa y protege tus datos.') }
}

const SECCIONES: { t: string; p: string[] }[] = [
  { t: '1. Datos que recopilamos', p: [
    'Recopilamos los datos que nos proporcionas al crear una cuenta (nombre, correo electrónico y contraseña cifrada), al reservar (fechas, número de huéspedes, método de pago preferido y notas) y al comunicarte con posaderos o con soporte.',
    'Si publicas una posada, recopilamos la información del listado (fotos, descripción, ubicación, precios y datos de contacto).',
    'Al crear tu cuenta también te pedimos tu fecha de nacimiento (para confirmar que eres mayor de edad), tu país y estado de residencia y, si eres posadero, tu rol en el alojamiento. Otros datos son opcionales: teléfono, género, cómo te gusta viajar, dónde recibes reservas hoy y cómo nos conociste. Los usamos para conocer a nuestra comunidad, recomendarte posadas y mejorar el servicio; solo los ve el equipo de RESER-VE y puedes cambiarlos en «Mi cuenta».',
    'Puedes añadir una foto de perfil; es opcional. La ven las personas con las que hablas en el chat y, si publicas una posada, cualquiera que visite su página. Puedes cambiarla o quitarla cuando quieras en «Mi cuenta», y se borra si eliminas tu cuenta.',
  ]},
  { t: '2. Cómo usamos tus datos', p: [
    'Usamos tus datos para operar la plataforma: mostrar posadas, gestionar solicitudes de reserva, facilitar la comunicación entre viajero y posadero, enviar notificaciones por correo y mejorar el servicio.',
    'No vendemos tus datos personales a terceros.',
    'Solo te enviamos ofertas y novedades por correo si lo aceptas; puedes dejar de recibirlas cuando quieras.',
  ]},
  { t: '3. Asistente de IA', p: [
    'Nuestros asistentes de IA (Chigüi y Aurora) procesan tus mensajes para ayudarte a reservar y responder consultas. No compartimos datos sensibles de pago con ellos y sus respuestas pueden contener errores.',
  ]},
  { t: '4. Con quién compartimos datos', p: [
    'Compartimos con el posadero los datos necesarios para gestionar tu reserva (nombre, fechas, contacto). Usamos proveedores de infraestructura (alojamiento, base de datos, envío de correos) que procesan datos en nuestro nombre bajo acuerdos de confidencialidad.',
  ]},
  { t: '5. Seguridad', p: [
    'Las contraseñas se almacenan cifradas. Aplicamos medidas razonables para proteger tu información, aunque ningún sistema es 100% infalible. Nunca te pediremos tu contraseña ni datos completos de tarjeta por correo o chat.',
  ]},
  { t: '6. Tus derechos', p: [
    'Puedes acceder, corregir o eliminar tus datos personales escribiéndonos. También puedes cerrar tu cuenta en cualquier momento.',
  ]},
  { t: '7. Cookies', p: [
    'Usamos cookies estrictamente necesarias para mantener tu sesión iniciada, recordar tu idioma y el funcionamiento del sitio.',
  ]},
  { t: '8. Contacto', p: [
    'Para cualquier asunto relacionado con tu privacidad, escríbenos a hola@reser-ve.com.',
  ]},
]

export default async function PrivacidadPage() {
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
        <h1>{t("Política de Privacidad")}</h1>
        <div className="sub">{t('Última actualización: diciembre 2026')}{t('_legal_nota') !== '_legal_nota' && <> · {t('_legal_nota')}</>}</div>
        {SECCIONES.map(s => (
          <section key={s.t}>
            <h2>{t(s.t)}</h2>
            {s.p.map((par, i) => <p key={i}>{t(par)}</p>)}
          </section>
        ))}
        <div className="foot">
          {t('Consulta también nuestros')} <Link href="/terminos" style={{ color: 'var(--cacao)' }}>{t('Términos y Condiciones')}</Link>.
        </div>
      </main>
    </>
  )
}
