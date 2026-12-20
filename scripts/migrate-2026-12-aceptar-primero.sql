-- La posada acepta primero y el viajero paga después. Solo añade columnas (no toca datos).
-- Quién canceló y cuándo (decide cuánto se devuelve) y la política vigente al reservar.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at timestamp;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_policy text;
-- Qué admin confirmó o rechazó cada pago.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reviewed_by integer REFERENCES users(id);
