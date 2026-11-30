-- 2026-11: tasa BCV, cobro centralizado, recepción (PMS). Ya aplicado en producción.
alter table posadas add column if not exists mensaje_confirmacion text;
alter table bookings add column if not exists room_ids json not null default '[]';
alter table bookings add column if not exists stay_status text;
alter table bookings add column if not exists payment_status text not null default 'sin_pagar';
alter table bookings add column if not exists deposit_usd real;
alter table bookings add column if not exists deposit_status text not null default 'no_aplica';
alter table bookings add column if not exists deposit_due_at timestamp;
alter table calendar_blocks add column if not exists kind text not null default 'reserva';
alter table calendar_blocks add column if not exists guest_name text;
alter table calendar_blocks add column if not exists guest_phone text;
alter table calendar_blocks add column if not exists guest_email text;
alter table calendar_blocks add column if not exists guest_doc text;
alter table calendar_blocks add column if not exists guests integer;
alter table calendar_blocks add column if not exists total_usd real;
alter table calendar_blocks add column if not exists status text not null default 'confirmada';
alter table calendar_blocks add column if not exists room_ids json not null default '[]';
alter table calendar_blocks add column if not exists payment_status text not null default 'sin_pagar';
alter table calendar_blocks add column if not exists updated_at timestamp default now();
update calendar_blocks set kind = 'ical' where feed_id is not null and kind = 'reserva';
update calendar_blocks set kind = 'cierre' where source = 'cerrado' and kind = 'reserva';
update calendar_blocks set guest_name = note where kind = 'reserva' and guest_name is null;
alter table posadas add column if not exists datos_pago json not null default '[]';
create table if not exists posada_rooms (id serial primary key, posada_id integer not null references posadas(id), name text not null, capacity integer not null default 2, sort integer not null default 0);
create table if not exists payments (id serial primary key, posada_id integer not null references posadas(id), booking_id integer references bookings(id), block_id integer references calendar_blocks(id), payee text not null default 'posada', method text not null, amount_usd real not null, amount_bs real, rate real, reference text, proof_mime text, proof_data text, status text not null default 'confirmado', note text, created_by integer references users(id), confirmed_at timestamp, created_at timestamp not null default now());
create table if not exists exchange_rates (id serial primary key, fecha_valor text not null unique, usd real not null, eur real, source text not null, fetched_at timestamp not null default now());
create table if not exists app_settings (key text primary key, value json, updated_at timestamp not null default now());
create index if not exists payments_booking_idx on payments(booking_id);
create index if not exists payments_block_idx on payments(block_id);
create index if not exists rooms_posada_idx on posada_rooms(posada_id);
alter table bookings drop column if exists deposit_usd;
alter table bookings drop column if exists deposit_status;
alter table bookings drop column if exists deposit_due_at;
alter table bookings alter column payment_status set default 'no_aplica';
update bookings set payment_status = 'no_aplica' where payment_status = 'sin_pagar';
alter table bookings add column if not exists pay_due_at timestamp;
alter table bookings add column if not exists commission_rate real not null default 0.1;
alter table bookings add column if not exists payout_usd real;
alter table bookings add column if not exists payout_status text not null default 'no_aplica';
alter table bookings add column if not exists payout_at timestamp;
alter table payments drop column if exists payee;
alter table payments add column if not exists kind text not null default 'directo';

-- 2026-11b: canales por habitación (iCal bidireccional), limpieza, anticipo + resto en la posada.
alter table posada_rooms add column if not exists ical_token text unique;
alter table posada_rooms add column if not exists housekeeping text not null default 'limpia';
alter table calendar_feeds add column if not exists room_ids json not null default '[]';
alter table calendar_feeds add column if not exists export_token text unique;
alter table calendar_feeds alter column url drop not null;
alter table calendar_feeds add column if not exists conflicts integer not null default 0;
alter table posadas add column if not exists pago_modalidad text not null default 'completo';
alter table posadas add column if not exists anticipo_pct integer not null default 50;
alter table bookings add column if not exists deposit_usd real;
alter table bookings add column if not exists balance_status text not null default 'no_aplica';

-- 2026-11c: tipos de habitación con precio propio (selección tipo Booking).
alter table posada_rooms add column if not exists tipo text;
alter table posada_rooms add column if not exists precio integer;
alter table bookings add column if not exists room_selection json not null default '[]';

-- 2026-11d: precio por habitación o por persona, servicios adicionales.
alter table posadas add column if not exists precio_modo text not null default 'habitacion';
alter table posadas add column if not exists extras json not null default '[]';
alter table bookings add column if not exists extras_selection json not null default '[]';

-- 2026-11e: el huésped paga al solicitar; el posadero tiene 24 h desde el pago para aceptar.
alter table bookings add column if not exists host_due_at timestamp;

-- 2026-11f: alquilar la posada entera (opcional; precio por noche de toda la posada).
alter table posadas add column if not exists entera_precio integer;
