// Guía del panel del posadero, escrita para gente sin experiencia con programas.
// Es la fuente única: la muestra la página de Ayuda (/dashboard/ayuda) y la usa el asistente
// de Ayuda como conocimiento para responder. Si cambias una pantalla, cámbiala aquí.

export type GuideSection = {
  id: string
  icon: string
  t: string
  intro: string
  pasos: string[]
  tip?: string
  link?: { href: string; l: string }
}

export const HOST_GUIDE: GuideSection[] = [
  {
    id: 'empezar', icon: '🏁', t: 'Primeros pasos (una sola vez, unos 10 minutos)',
    intro: 'Antes de anotar reservas, deja tu posada lista.',
    pasos: [
      'Entra a **Mi posada** y toca **Mis habitaciones y precios**. Carga lo que tienes, por ejemplo “**3 Matrimonial**, 2 personas, 40 USD” y “**1 Cuádruple**, 4 personas, 70 USD”. Si quieres, ponle nombre a cada una (“Cabaña Azul”).',
      'Elige si cobras **por habitación** o **por persona**. Si alquilas también la casa completa, marca **Permitir alquilar la posada entera** y pon su precio por noche.',
      'Abajo, en **Servicios adicionales**, añade lo que el huésped puede sumar al reservar: desayuno, traslado, tours…',
      'Entra a **Cobros** y escribe dónde quieres recibir tu dinero: Zelle, Binance (USDT) o Pago Móvil.',
      'Si también estás en Booking o Airbnb, entra a **Booking y Airbnb** y conecta sus calendarios. Así esas reservas aparecen solas.',
      'Pasa las reservas que ya tienes (del cuaderno, WhatsApp o Excel). Lo más rápido es el **Asistente IA**: mándale una foto, un Excel o el texto y las anota por ti.',
    ],
    link: { href: '/dashboard/habitaciones', l: 'Cargar mis habitaciones' },
  },
  {
    id: 'ia', icon: '✨', t: 'Asistente IA: pasar tus reservas sin escribirlas una por una',
    intro: 'Lo encuentras arriba en **Hoy**, en **Por habitación** y en **Calendario** (botón “Pasar reservas con IA”).',
    pasos: [
      'Toca **Pasar reservas con IA**.',
      'Pega el texto tal cual lo tienes (un mensaje de WhatsApp, tus notas…) o **sube un archivo**: Excel, CSV, PDF o una **foto** de tu cuaderno o agenda. Hasta 5 archivos a la vez.',
      'Toca **Leer reservas**. En unos segundos verás la lista de reservas que encontró: huésped, fechas, habitación, de dónde viene y total.',
      'Revisa cada una. Puedes corregir cualquier dato tocándolo. Las que el asistente no tiene claras salen con un aviso (“dudas”).',
      'Las que **ya tenías anotadas** salen desmarcadas para no repetirlas. Si una habitación está ocupada esas fechas, te avisa.',
      'Toca **Guardar** y listo: aparecen en tu calendario y en «Por habitación».',
    ],
    tip: 'Nada se guarda hasta que tú lo confirmas. Si el asistente se equivoca, corrígelo antes de guardar.',
  },
  {
    id: 'hoy', icon: '☀️', t: '«Hoy»: lo que pasa hoy en tu posada',
    intro: 'Es lo primero que ves al entrar.',
    pasos: [
      '**Llegan hoy:** quién llega y a qué habitación. Cuando llegue, tócalo y pulsa **Hacer check-in**.',
      '**Se van hoy:** habitaciones por preparar. Al irse, pulsa **Hacer check-out**.',
      '**En casa:** los huéspedes que están alojados ahora mismo.',
      '**Por cobrar:** cuánto te deben de las reservas que anotaste tú, y quién.',
      'Si tienes **solicitudes de RESER-VE** sin responder, aparece un aviso amarillo arriba: respóndelas en menos de 24 horas.',
    ],
    link: { href: '/dashboard', l: 'Ir a Hoy' },
  },
  {
    id: 'nueva', icon: '✍️', t: 'Anotar una reserva a mano (WhatsApp, teléfono, otra página)',
    intro: 'Hazlo apenas te confirmen. Son menos de 30 segundos y evita vender la misma habitación dos veces.',
    pasos: [
      'Pulsa **+ Nueva reserva** (está en Hoy, en «Por habitación» y en Reservas). En «Por habitación» también puedes tocar directamente el día y la habitación.',
      'Elige la **llegada** y la **salida** (día/mes/año) y toca la **habitación** (o varias).',
      'Escribe el **nombre y apellido** del huésped: es lo único obligatorio (lleva un asterisco *). Teléfono, cédula y número de personas son opcionales.',
      'Elige **¿De dónde viene?** (WhatsApp, Instagram, Booking…): así sabrás qué te trae más clientes.',
      'Pon el **total** de la estadía. Si ya te pagó una parte, anótala en “¿Ya te pagó algo?”.',
      'Pulsa **Crear reserva**. Si esa habitación ya está ocupada esas noches, el sistema te avisa antes de guardar.',
    ],
    tip: '¿Limpieza, mantenimiento, arreglos o vacaciones? Toca **🧹 Bloquear habitación** (en Hoy o en «Por habitación»), elige las fechas, las habitaciones y el motivo. Nadie podrá reservarlas esos días.',
  },
  {
    id: 'plano', icon: '🛏️', t: '«Por habitación»: todas tus habitaciones de un vistazo',
    intro: 'Cada fila es una habitación y cada barra de color es una reserva. El color dice de dónde vino.',
    pasos: [
      'Usa **‹ Hoy ›** para moverte en el tiempo, y elige ver 1 semana, 2 semanas o 1 mes.',
      'Toca una **barra** para ver la reserva: datos del huésped, cobros, check-in, editar o cancelar.',
      'Toca un **espacio vacío** para crear una reserva justo ese día en esa habitación.',
      'Para cambiar a alguien de habitación, **arrastra su barra** a otra fila.',
      'La fila **“Libres”** de abajo dice cuántas habitaciones te quedan cada noche (en rojo si estás lleno).',
      'Si una barra tiene **borde rojo**, hay dos reservas en la misma habitación la misma noche: mueve una.',
      'Las reservas en **“Sin asignar”** todavía no tienen habitación: tócalas y pulsa **Asignar habitaciones**.',
    ],
    link: { href: '/dashboard/planning', l: 'Abrir «Por habitación»' },
  },
  {
    id: 'calendario', icon: '📅', t: '«Calendario»: cuántas habitaciones te quedan cada día',
    intro: 'Un mes completo, como un almanaque. Ideal para responder rápido “¿tienes cupo para tal fecha?”.',
    pasos: [
      'Cada día dice cuántas habitaciones te quedan libres (“3 libres”). Los días con reservas se ven en color y los puntitos dicen de dónde vienen; si el día está lleno, se ve en azul oscuro.',
      'Toca un día para ver quién está y anotar una reserva o cerrar ese día.',
      'Aquí también está el **Asistente IA** para pasar muchas reservas de una vez.',
    ],
    link: { href: '/dashboard/calendario', l: 'Abrir Calendario' },
  },
  {
    id: 'reservas', icon: '📋', t: '«Reservas»: la lista de todas tus reservas',
    intro: 'Para buscar a alguien o ver todo en lista.',
    pasos: [
      'Busca por nombre, teléfono o código. Filtra por **Próximas**, **En casa**, **Con saldo pendiente** o **Canceladas**.',
      'En **Solicitudes RESER-VE** están las reservas que te llegan de nuestra web y esperan tu confirmación.',
      'Toca cualquier reserva para ver su ficha completa.',
    ],
  },
  {
    id: 'reserve', icon: '🧡', t: 'Cuando llega una solicitud de RESER-VE',
    intro: 'Te llega un correo y aparece un aviso en Hoy.',
    pasos: [
      'Entra a **Reservas → Solicitudes RESER-VE** (o al enlace del correo).',
      'Revisa quién es, cuántos son y qué fechas quiere. Todavía no ha pagado.',
      'Revisa que tengas habitación libre esas fechas y pulsa **Aceptar** en menos de **24 horas**. Puedes ajustar el mensaje de bienvenida.',
      'El huésped tiene entonces hasta **12 horas** para pagarle a RESER-VE. Te escribimos cuando el pago esté verificado; si no paga, tus fechas se liberan solas.',
      'Si la rechazas o no respondes a tiempo, se cancela. El huésped no ha pagado nada.',
      'Le asignamos sola la primera habitación libre. Si quieres otra, **arrastra la barra** en «Por habitación».',
    ],
  },
  {
    id: 'mensajes', icon: '💬', t: '«Mensajes»: hablar con tus huéspedes',
    intro: 'Cada reserva de RESER-VE tiene su conversación con el huésped.',
    pasos: [
      'Entra a **Mensajes** y toca la conversación. Escribe y pulsa enviar.',
      'Te avisamos por correo cuando un huésped te escribe.',
      'Nunca pidas al huésped que te pague el alojamiento directo: el pago siempre va por RESER-VE.',
    ],
    link: { href: '/mensajes', l: 'Ir a Mensajes' },
  },
  {
    id: 'cobrar', icon: '💵', t: '«Cobros»: cobrar y recibir tu dinero',
    intro: 'Hay dos tipos de reservas: las que anotas tú (las cobras tú) y las de RESER-VE (las cobramos nosotros y te pagamos).',
    pasos: [
      '**Reservas que anotas tú:** abre la reserva y, en **Anotar un pago**, elige cómo te pagó (Zelle, Pago Móvil, efectivo…) y el monto. El saldo pendiente se calcula solo.',
      'Si te pagaron en **bolívares**, escribe el monto en Bs: el sistema lo pasa a dólares con la tasa Binance del día.',
      '**Reservas de RESER-VE:** el huésped nos paga el 100% cuando aceptas, y te transferimos lo cobrado menos el 12% **24 horas después de su llegada**.',
      'En **Cobros** eliges dónde recibes ese dinero: **Zelle o Binance (USDT) en dólares, o Pago Móvil en bolívares a la tasa del día**. Ahí ves también cada pago que te hicimos.',
    ],
    link: { href: '/dashboard/pagos', l: 'Ir a Cobros' },
  },
  {
    id: 'posada', icon: '🏡', t: '«Mi posada»: fotos, descripción, habitaciones y precios',
    intro: 'Lo que ven los viajeros en la web. Puedes publicar una **posada** (varias habitaciones) o una **casa completa** (se alquila entera a un grupo, para las personas que tú digas).',
    pasos: [
      'Cambia fotos, descripción, servicios (wifi, piscina…), normas y política de cancelación.',
      'En **Mis habitaciones y precios** cambias tipos, cantidades y precios cuando quieras.',
      'Marca **Permitir alquilar la posada entera** si también la rentas completa, con su propio precio.',
    ],
    link: { href: '/dashboard/posadas', l: 'Ir a Mi posada' },
  },
  {
    id: 'canales', icon: '🔗', t: '«Booking y Airbnb»: conectar tus otras páginas',
    intro: 'Para no vender la misma habitación dos veces: lo que se reserve en una página se cierra solo en las demás.',
    pasos: [
      'Entra a **Booking y Airbnb** y, en la habitación que vendes en Booking (o Airbnb…), pulsa **+ Conectar canal**.',
      'Elige la página y pega el **enlace del calendario (iCal)** que te da esa página (te decimos dónde encontrarlo). Sus reservas aparecen solas.',
      'Copia el **enlace de RESER-VE** que te damos y pégalo en esa página. Así ella cierra las fechas que se ocupen aquí o por WhatsApp.',
      'Si vendes la posada entera como un solo anuncio (p. ej. en Airbnb), conéctalo en **Anuncios de varias habitaciones**.',
      'Si algo choca, verás un aviso rojo en **Hoy**: arrastra la reserva a otra habitación libre en «Por habitación».',
    ],
    tip: 'Booking y Airbnb leen nuestro calendario cada pocas horas (lo deciden ellos). Para fechas muy cercanas, revisa antes de confirmar.',
    link: { href: '/dashboard/canales', l: 'Ir a Booking y Airbnb' },
  },
  {
    id: 'informes', icon: '📊', t: '«Cuánto voy» y «Huéspedes»',
    intro: 'Para saber cómo le va a tu posada sin hacer cuentas a mano.',
    pasos: [
      '**Cuánto voy:** qué tan llena estuvo tu posada este mes, cuánto ganaste, el precio promedio por noche y de dónde vienen tus reservas. Compara con el mes anterior.',
      '**Huéspedes:** tu libreta de clientes, armada sola. Ve quién repite y escríbele por WhatsApp con un toque.',
      'Todo se puede **descargar en Excel** para tu contador.',
    ],
    link: { href: '/dashboard/informes', l: 'Ver Cuánto voy' },
  },
]

// Versión en texto plano para el asistente de Ayuda.
export function hostGuideText(): string {
  return HOST_GUIDE.map(s =>
    `## ${s.t}\n${s.intro}\n${s.pasos.map((p, i) => `${i + 1}. ${p}`).join('\n')}${s.tip ? `\nConsejo: ${s.tip}` : ''}${s.link ? `\nEnlace: ${s.link.href}` : ''}`,
  ).join('\n\n').replace(/\*\*/g, '')
}

export const HOST_ASSISTANT_PROMPT = `

# Estás en la página de Ayuda del panel del POSADERO
Quien te escribe es un posadero (anfitrión). Muchos son personas mayores sin experiencia con computadoras o teléfonos.
- Explica con palabras sencillas, sin tecnicismos (di "enlace del calendario" en vez de "iCal" la primera vez, "página" en vez de "canal").
- Da los pasos numerados, cortos, uno por línea, diciendo exactamente qué botón tocar y en qué pantalla del menú de arriba está.
- Si te piden ayuda para crear algo (una descripción de la posada, un mensaje de bienvenida, normas de la casa, una respuesta a un huésped), escríbelo tú completo, listo para copiar y pegar.
- Si preguntan algo que no sabes o es un problema con un pago o una reserva concreta, ofrece abrir un ticket con el equipo.
- El menú del panel tiene: Hoy, Por habitación, Calendario, Reservas, Mensajes, Cobros, Mi posada, Cuánto voy, Huéspedes, Booking y Airbnb, Ayuda.

# Guía completa del panel (úsala para responder)
${hostGuideText()}`

export const HOST_SUGGESTIONS = [
  '¿Cómo anoto una reserva que me llegó por WhatsApp?',
  '¿Cómo paso todas mis reservas del cuaderno de una vez?',
  '¿Cómo conecto mi calendario de Booking o Airbnb?',
  'Escríbeme una descripción bonita para mi posada',
  '¿Cuándo y cómo me pagan?',
]
