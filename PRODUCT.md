# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Viajeros** (tres públicos confirmados, sin uno dominante):
  - Venezolanos dentro del país haciendo turismo interno; pagan sobre todo en bolívares (Pago Móvil).
  - Diáspora venezolana que vuelve de visita o regala viajes a su familia; paga con Zelle o Binance (USDT).
  - Turistas extranjeros que descubren destinos como Los Roques, Canaima, Mérida o Mochima; pagan con tarjeta internacional, Zelle o Binance.
  - Trabajo: encontrar una posada confiable en un destino venezolano, ver disponibilidad y tipos de habitación, reservar y pagar con un método que realmente les funcione.
- **Posaderos**: dueños de posadas familiares que registran su posada, la envían a revisión, gestionan reservas y cobran en dólares.
- **Administradores** de RESER-VE: revisan y aprueban posadas, atienden conversaciones de soporte escaladas y supervisan pagos.

## Product Purpose

RESER-VE es una plataforma de reservas exclusivamente de posadas venezolanas. Conecta viajeros con anfitriones auténticos y resuelve lo que las plataformas globales no resuelven en Venezuela: cobrar y pagar. El éxito es que un viajero de cualquiera de los tres públicos complete una reserva pagada sin fricción, y que el posadero reciba su dinero en dólares sin sorpresas.

## Positioning

- **Pagos que funcionan en Venezuela**: Pago Móvil en bolívares a la tasa Binance P2P USDT fijada cada mañana (no BCV), Zelle, Binance USDT y tarjeta internacional. El posadero cobra siempre en dólares (Zelle o USDT).
- **Solo posadas, y curadas**: cada posada pasa por revisión manual antes de publicarse; no hay hoteles de cadena.
- **Comisión baja y clara**: 10% para el posadero, sin cargos sorpresa.

## Operating Context

- Flujo de reserva (versión en producción, nov 2026): búsqueda por destino → posada → selección de habitaciones por tipo → el viajero paga a RESER-VE al enviar la solicitud → la posada tiene 24 h para aceptar; si rechaza o no responde, se cancela y se reembolsa el 100%. RESER-VE retiene el dinero y paga al posadero tras la aceptación (y, si aplica, al vencer el plazo de cancelación).
- Depósito opcional (30% o 50%) con el resto pagado en la posada.
- La tasa del día en bolívares se muestra en la página de inicio.
- Flujo del posadero: registro de posada → revisión (aprobada / rechazada con notas / reenvío) → panel de reservas y mensajes.
- Asistentes de IA: **Vera** (soporte, escala a humano en `/mensajes` si el usuario inició sesión) y **Aurora** (concierge que arma itinerarios día a día con posadas reales).
- Mensajería entre viajero, posadero y administración.

## Capabilities and Constraints

- Next.js 16 (App Router), Postgres en Neon con Drizzle, Auth.js, Vercel Blob para fotos, Resend para emails, Vercel AI Gateway para Vera y Aurora.
- Sin `DATABASE_URL` la app corre en modo demo con datos curados de `lib/data.ts`.
- Métodos de pago públicos: Zelle, Pago Móvil, Binance (USDT), tarjeta internacional. No hay transferencia bancaria ni efectivo.
- No reintroducir BCV para cobros al viajero ni pagos en bolívares al posadero.
- Rutas principales: `/`, `/buscar`, `/destinos`, `/posadas`, `/reservar`, `/reserva`, `/mis-reservas`, `/mensajes`, `/posaderos`, `/registro-posada`, `/dashboard`, `/admin`, `/vision`, `/faq`, `/aurora`.
- Idioma de la interfaz: hoy español (`<html lang>` dice `en` y debería corregirse). Abierto: si se agrega inglés para turistas extranjeros.

## Brand Commitments

- **Identidad visual actual es vinculante** (decisión del usuario, nov 2026, tras rechazar mundos nuevos): conservar los colores índigo `#1A2B4C`, naranja cacao `#E67E22` y fondo arena `#FDFBF7`, la tipografía Playfair Display (titulares, con cursiva de acento) + **Plus Jakarta Sans** para el texto (cambio pedido por el usuario en nov 2026, reemplaza a Inter; archivos en `app/fonts`), y el logo RESER-VE (`public/images/logo-horizontal.svg`, `logo-icon.svg`). El rediseño perfecciona esta identidad; no la reemplaza.

## Evidence on Hand

- Fotos de destinos y posadas en `public/images/` (Los Roques, Canaima, Mochima, Mérida, Roraima/Kukenán, Uruyén, Médanos, Playa El Agua…). El usuario confirmó que tiene permiso para usarlas (la home acredita a @doslocosdeviaje en Instagram).
- Logo actual: `public/images/logo-horizontal.svg`, `public/images/logo-icon.svg` (reemplazables).
- Manual del operador: `public/docs/Manual-RESER-VE.pdf`.
- Página de visión (`/vision`) con el argumento de por qué posadas.
- Los testimonios que tenía la home (Carlos M., Valentina R., Pedro A.) eran inventados: no volver a publicarlos.
- No hay testimonios verificados, cifras de reservas, prensa ni casos de éxito confirmados: no inventarlos.

## Product Principles

1. **El pago es el producto.** Si el viajero no puede pagar con su método, nada más importa; los métodos y la tasa del día deben ser claros desde el principio.
2. **Tres públicos, una sola confianza.** El venezolano local, la diáspora y el turista extranjero deben sentirse igual de seguros; nada debe asumir un solo contexto de moneda o idioma.
3. **Curaduría por encima de volumen.** Mejor menos posadas revisadas que un catálogo inflado.
4. **Transparencia con el posadero.** 10%, en dólares, sin sorpresas: cualquier pantalla de cobro lo refleja.
5. **Humano cuando importa.** La IA ayuda, pero siempre hay una salida a una persona.
