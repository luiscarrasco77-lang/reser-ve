import { pgTable, text, integer, real, boolean, timestamp, serial, json, pgEnum } from 'drizzle-orm/pg-core'

export const userRoleEnum = pgEnum('user_role', ['traveler', 'host', 'admin'])
export const posadaStatusEnum = pgEnum('posada_status', ['draft', 'pending_review', 'active', 'suspended', 'rejected'])
export const bookingStatusEnum = pgEnum('booking_status', ['pending', 'confirmed', 'cancelled', 'completed'])

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: userRoleEnum('role').notNull().default('traveler'),
  phone: text('phone'),
  country: text('country'),
  avatarUrl: text('avatar_url'),
  // Perfil (registro): fecha de nacimiento AAAA-MM-DD, estado/región de residencia y cómo nos conoció.
  birthDate: text('birth_date'),
  region: text('region'),
  howHeard: text('how_heard'),
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  // Resto del perfil (ver lib/profile.ts): género, con quién viaja, rol en la posada, otras plataformas…
  perfil: json('perfil').$type<import('../profile').Perfil>().notNull().default({}),
  // CRM (solo admins): etapa del posadero, etiquetas y última vez que entró.
  crmStage: text('crm_stage'),
  crmTags: json('crm_tags').$type<string[]>().notNull().default([]),
  lastLoginAt: timestamp('last_login_at'),
  // Verificación de correo: null = sin verificar. El token se guarda con hash (sha256).
  emailVerifiedAt: timestamp('email_verified_at'),
  verifyTokenHash: text('verify_token_hash'),
  verifySentAt: timestamp('verify_sent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Mensajes internos del equipo (solo admins). toUserId null = para todos los admins.
export const teamMessages = pgTable('team_messages', {
  id: serial('id').primaryKey(),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  toUserId: integer('to_user_id').references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  readBy: json('read_by').$type<number[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Lista de tareas del equipo (to-do). assigneeId null = sin asignar (de todos).
export const teamTodos = pgTable('team_todos', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  notes: text('notes'),
  assigneeId: integer('assignee_id').references(() => users.id, { onDelete: 'set null' }),
  dueDate: text('due_date'), // AAAA-MM-DD
  done: boolean('done').notNull().default(false),
  doneBy: integer('done_by').references(() => users.id, { onDelete: 'set null' }),
  doneAt: timestamp('done_at'),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdByName: text('created_by_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Notas internas del CRM sobre un usuario (llamadas, acuerdos, seguimiento).
export const crmNotes = pgTable('crm_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export type AiReview = {
  at: string
  veredicto: 'aprobar' | 'rechazar' | 'revisar'
  puntuacion: number
  resumen: string
  fuertes: string[]
  problemas: { gravedad: 'alta' | 'media' | 'baja'; texto: string }[]
  faltantes: string[]
  notaPosadero: string
  avisadoAt?: string | null
}

export const posadas = pgTable('posadas', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  hostId: integer('host_id').references(() => users.id),
  nombre: text('nombre').notNull(),
  destino: text('destino').notNull(),
  destinoSlug: text('destino_slug').notNull(),
  tipo: text('tipo').notNull(),
  precio: integer('precio').notNull(), // USD per night
  habitaciones: integer('habitaciones').notNull(),
  capacidad: integer('capacidad').notNull().default(2),
  rating: real('rating').notNull().default(0),
  reviews: integer('reviews').notNull().default(0),
  descripcion: text('descripcion').notNull(),
  tags: json('tags').$type<string[]>().notNull().default([]),
  servicios: json('servicios').$type<string[]>().notNull().default([]),
  politicas: json('politicas').$type<string[]>().notNull().default([]),
  imgs: json('imgs').$type<string[]>().notNull().default([]),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  // Dirección exacta y cómo llegar (privada: la ven el dueño, los admins y el huésped con reserva confirmada).
  direccion: text('direccion'),
  metodoPago: json('metodo_pago').$type<string[]>().notNull().default([]),
  status: posadaStatusEnum('status').notNull().default('draft'),
  reviewNotes: text('review_notes'),
  // Posada de demostración (catálogo de ejemplo). Se retiran a medida que entran posadas reales.
  isDemo: boolean('is_demo').notNull().default(false),
  // Demo que esta posada real reemplazó al publicarse (cada posada real retira como máximo una).
  replacedDemoId: integer('replaced_demo_id'),
  // Token secreto del enlace iCal de exportación (calendario de la posada).
  icalToken: text('ical_token').unique(),
  // Mensaje que se envía al huésped al confirmar una reserva (privado: puede incluir datos de pago).
  mensajeConfirmacion: text('mensaje_confirmacion'),
  // Datos de cobro del posadero (privados): se muestran al huésped solo con la reserva confirmada.
  // Cómo paga el huésped: todo a RESER-VE, o un anticipo a RESER-VE y el resto en la posada.
  pagoModalidad: text('pago_modalidad').notNull().default('completo'), // completo | anticipo
  anticipoPct: integer('anticipo_pct').notNull().default(50), // 30 | 50
  // Cómo se cobra: por habitación y noche, o por persona y noche (el precio de cada habitación es por persona).
  precioModo: text('precio_modo').notNull().default('habitacion'), // habitacion | persona
  // Solo en modo persona: USD por noche que se suma cuando 1 sola persona ocupa una habitación para 2 o más.
  suplementoIndividual: integer('suplemento_individual'),
  // Alquiler de la posada entera: precio por noche (USD) de todas las habitaciones juntas.
  // null = el posadero no la ofrece entera.
  enteraPrecio: integer('entera_precio'),
  // Qué se publica: una posada (habitaciones) o una casa completa (se alquila entera, para N personas).
  alojamiento: text('alojamiento').notNull().default('posada'), // posada | casa
  dormitorios: integer('dormitorios'),
  banos: integer('banos'),
  // Servicios adicionales que el huésped puede añadir al reservar (desayuno, traslado, tour…).
  extras: json('extras').$type<{ id: string; nombre: string; precio: number; unidad: string; desc?: string }[]>().notNull().default([]),
  datosPago: json('datos_pago').$type<{ metodo: string; datos: Record<string, string> }[]>().notNull().default([]),
  hostNombre: text('host_nombre'),
  hostDesde: text('host_desde'),
  hostIdiomas: json('host_idiomas').$type<string[]>().notNull().default([]),
  // Ofertas: fin de semana, entre semana y estadía larga (ver lib/ofertas.ts).
  ofertas: json('ofertas').$type<import('../ofertas').Ofertas | null>(),
  // Análisis de la IA para la revisión del admin (recomendación, problemas y nota sugerida).
  aiReview: json('ai_review').$type<AiReview | null>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull().unique(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  guestId: integer('guest_id').references(() => users.id).notNull(),
  checkIn: text('check_in').notNull(),   // ISO date string YYYY-MM-DD
  checkOut: text('check_out').notNull(),
  nights: integer('nights').notNull(),
  totalPrice: integer('total_price').notNull(), // USD
  status: bookingStatusEnum('status').notNull().default('pending'),
  paymentMethod: text('payment_method'),
  guestCount: integer('guest_count').notNull().default(1),
  notes: text('notes'),
  hostNotes: text('host_notes'),
  // Recepción (PMS): habitaciones asignadas, estancia y estado del pago.
  roomIds: json('room_ids').$type<number[]>().notNull().default([]),
  stayStatus: text('stay_status'), // null | en_casa | salio
  // Cobro centralizado: el huésped paga el 100% a RESER-VE; RESER-VE retiene la comisión y
  // paga el resto a la posada después de la llegada.
  paymentStatus: text('payment_status').notNull().default('no_aplica'), // no_aplica | pendiente | reportado | parcial | pagado | reembolsado | sin_reembolso
  payDueAt: timestamp('pay_due_at'), // límite para pagar desde que la posada acepta
  hostDueAt: timestamp('host_due_at'), // límite para que el posadero acepte (24 h desde la solicitud)
  cancelledBy: text('cancelled_by'), // guest | host | admin | sistema
  cancelledAt: timestamp('cancelled_at'),
  cancelPolicy: text('cancel_policy'), // política de cancelación vigente al reservar
  commissionRate: real('commission_rate').notNull().default(0.12),
  payoutUsd: real('payout_usd'), // lo que recibe la posada
  payoutStatus: text('payout_status').notNull().default('no_aplica'), // no_aplica | pendiente | pagado
  payoutAt: timestamp('payout_at'),
  // Anticipo: el huésped paga a RESER-VE solo `depositUsd` y el resto en la posada al llegar.
  depositUsd: real('deposit_usd'), // null = pago completo
  // Descuento de bienvenida (5% de la primera reserva). Lo asume RESER-VE: no cambia lo que recibe la posada.
  discountUsd: real('discount_usd'),
  balanceStatus: text('balance_status').notNull().default('no_aplica'), // no_aplica | pendiente | pagado | no_pagado | no_show
  // Habitaciones elegidas por el huésped (tipo, cantidad y precio por noche al reservar).
  extrasSelection: json('extras_selection').$type<{ nombre: string; precio: number; unidad: string; qty: number; total: number }[]>().notNull().default([]),
  // Edades de los niños de la reserva (guestCount ya los incluye). null = solo adultos.
  ninos: json('ninos').$type<number[]>(),
  roomSelection: json('room_selection').$type<{ tipo: string; label: string; qty: number; precio: number; capacity: number }[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  bookingId: integer('booking_id').references(() => bookings.id),
  authorId: integer('author_id').references(() => users.id).notNull(),
  authorName: text('author_name').notNull(),
  authorCountry: text('author_country'),
  rating: integer('rating').notNull(),
  texto: text('texto').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Valoración del huésped que deja el posadero tras la salida (una por reserva). La ven los posaderos y el equipo.
export const guestReviews = pgTable('guest_reviews', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id').references(() => bookings.id).notNull().unique(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  guestId: integer('guest_id').references(() => users.id).notNull(),
  authorId: integer('author_id').references(() => users.id).notNull(),
  rating: integer('rating').notNull(),
  texto: text('texto'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ─── Messaging ─────────────────────────────────────────────────────────────────

export const conversationTypeEnum = pgEnum('conversation_type', ['booking', 'support'])

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  type: conversationTypeEnum('type').notNull(),
  // For booking conversations: the booking this thread is about
  bookingId: integer('booking_id').references(() => bookings.id),
  // Primary user (guest or traveler initiating support)
  userId: integer('user_id').references(() => users.id).notNull(),
  // Host side (null for support conversations with admin)
  hostId: integer('host_id').references(() => users.id),
  subject: text('subject').notNull(),
  // Congelada por intentar sacar el contacto o el pago de RESER-VE (hasta que un admin la reactive).
  frozenAt: timestamp('frozen_at'),
  frozenReason: text('frozen_reason'),
  lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id').references(() => conversations.id).notNull(),
  senderId: integer('sender_id').references(() => users.id).notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').notNull().default('traveler'),
  body: text('body').notNull(),
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ─── Favoritos (wishlist) ──────────────────────────────────────────────────────
// Ocupación que no viene de RESER-VE: reservas por WhatsApp/teléfono anotadas a mano,
// o importadas de Booking/Airbnb vía iCal (feedId). endDate = día de salida (exclusivo).
export const calendarBlocks = pgTable('calendar_blocks', {
  id: serial('id').primaryKey(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD (primera noche)
  endDate: text('end_date').notNull(),     // YYYY-MM-DD (día de salida)
  rooms: integer('rooms').notNull().default(1),
  source: text('source').notNull().default('manual'), // whatsapp | telefono | booking | airbnb | otro | ical
  note: text('note'),
  feedId: integer('feed_id'),
  externalUid: text('external_uid'),
  // Reserva manual completa (recepción): huésped, habitaciones, importe y estado.
  kind: text('kind').notNull().default('reserva'), // reserva | cierre | ical
  guestName: text('guest_name'),
  guestPhone: text('guest_phone'),
  guestEmail: text('guest_email'),
  guestDoc: text('guest_doc'),
  guests: integer('guests'),
  totalUsd: real('total_usd'),
  status: text('status').notNull().default('confirmada'), // confirmada | en_casa | salio | cancelada
  roomIds: json('room_ids').$type<number[]>().notNull().default([]),
  paymentStatus: text('payment_status').notNull().default('sin_pagar'),
  updatedAt: timestamp('updated_at').defaultNow(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Calendarios externos (iCal) que se importan periódicamente.
export const calendarFeeds = pgTable('calendar_feeds', {
  id: serial('id').primaryKey(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  name: text('name').notNull(),
  source: text('source').notNull().default('otro'), // canal: booking | airbnb | expedia | google | otro
  url: text('url'), // enlace iCal del canal (vacío = solo exportamos)
  rooms: integer('rooms').notNull().default(1),
  // Habitaciones que vende este anuncio en el canal. Lo importado ocupa esas habitaciones
  // y el enlace de exportación de la conexión solo marca ocupado cuando alguna lo está.
  roomIds: json('room_ids').$type<number[]>().notNull().default([]),
  exportToken: text('export_token').unique(),
  conflicts: integer('conflicts').notNull().default(0),
  lastSyncAt: timestamp('last_sync_at'),
  lastStatus: text('last_status'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Alertas de moderación: conversaciones sospechosas (detectadas por IA) y reportes de precios.
export const moderationFlags = pgTable('moderation_flags', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(),            // fuera_de_plataforma | precio | conducta | reporte_precio
  severity: text('severity').notNull(),    // media | alta
  reason: text('reason').notNull(),
  excerpt: text('excerpt'),
  conversationId: integer('conversation_id'),
  messageId: integer('message_id'),
  posadaId: integer('posada_id'),
  userId: integer('user_id'),              // quién escribió o reportó
  status: text('status').notNull().default('abierta'), // abierta | revisada | descartada
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Opiniones de los usuarios (p. ej. del posadero al terminar de registrar su posada, en la beta).
export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  posadaId: integer('posada_id'),
  kind: text('kind').notNull().default('registro_posada'),
  rating: integer('rating'),           // 1 a 5
  facilidad: text('facilidad'),        // facil | normal | dificil
  data: json('data').$type<Record<string, unknown>>().notNull().default({}),
  comentario: text('comentario'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const favorites = pgTable('favorites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ─── Recuperación de contraseña ─────────────────────────────────────────────────
export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  token: text('token').notNull().unique(),
  expires: timestamp('expires').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// ─── NextAuth tables (required by @auth/drizzle-adapter) ───────────────────────
export const accounts = pgTable('accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  type: text('type').notNull(),
  provider: text('provider').notNull(),
  providerAccountId: text('provider_account_id').notNull(),
  refreshToken: text('refresh_token'),
  accessToken: text('access_token'),
  expiresAt: integer('expires_at'),
  tokenType: text('token_type'),
  scope: text('scope'),
  idToken: text('id_token'),
  sessionState: text('session_state'),
})

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  sessionToken: text('session_token').notNull().unique(),
  userId: integer('user_id').notNull().references(() => users.id),
  expires: timestamp('expires').notNull(),
})

export const verificationTokens = pgTable('verification_tokens', {
  identifier: text('identifier').notNull(),
  token: text('token').notNull(),
  expires: timestamp('expires').notNull(),
})

// Habitaciones (unidades) de una posada, para asignar reservas en el plano.
export const posadaRooms = pgTable('posada_rooms', {
  id: serial('id').primaryKey(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull().default(2),
  sort: integer('sort').notNull().default(0),
  icalToken: text('ical_token').unique(),
  housekeeping: text('housekeeping').notNull().default('limpia'), // limpia | sucia | revisar | fuera_servicio
  tipo: text('tipo'), // individual | doble | matrimonial | triple | cuadruple | familiar | suite | cabana | null (estándar)
  precio: integer('precio'), // USD por noche; null = precio base de la posada
  // Precio si la ocupan menos personas (cobro por habitación): { "2": 60, "3": 80 }. null = siempre el mismo.
  porOcupacion: json('por_ocupacion').$type<Record<string, number>>(),
})

// Pagos de una reserva (de RESER-VE o manual). Los reporta el huésped o los anota el posadero.
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  posadaId: integer('posada_id').references(() => posadas.id).notNull(),
  bookingId: integer('booking_id').references(() => bookings.id),
  blockId: integer('block_id').references(() => calendarBlocks.id),
  // cobro: huésped → RESER-VE · liquidacion: RESER-VE → posada · reembolso: RESER-VE → huésped
  // directo: huésped → posada (reservas manuales que lleva el posadero)
  kind: text('kind').notNull().default('directo'),
  method: text('method').notNull(), // zelle | pago_movil | transferencia | binance | efectivo_usd | efectivo_bs | tarjeta | otro
  amountUsd: real('amount_usd').notNull(),
  amountBs: real('amount_bs'),
  rate: real('rate'), // tasa usada (Bs por USD; Binance del día)
  reference: text('reference'),
  proofMime: text('proof_mime'),
  proofData: text('proof_data'), // comprobante (base64), solo lo ven las partes
  status: text('status').notNull().default('confirmado'), // reportado | confirmado | rechazado
  note: text('note'),
  createdBy: integer('created_by').references(() => users.id),
  confirmedAt: timestamp('confirmed_at'),
  reviewedBy: integer('reviewed_by').references(() => users.id), // admin que lo confirmó o rechazó
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Tasa oficial del BCV por fecha valor.
export const exchangeRates = pgTable('exchange_rates', {
  id: serial('id').primaryKey(),
  fechaValor: text('fecha_valor').notNull().unique(), // YYYY-MM-DD
  usd: real('usd').notNull(),
  eur: real('eur'),
  source: text('source').notNull(),
  fetchedAt: timestamp('fetched_at').defaultNow().notNull(),
})

// Ajustes de la plataforma editables por los admins (p. ej. las cuentas de cobro de RESER-VE).
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: json('value').$type<unknown>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})
