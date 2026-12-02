-- Diciembre 2026: comisión 12% para reservas nuevas, descuento de bienvenida y chats congelados.
ALTER TABLE bookings ALTER COLUMN commission_rate SET DEFAULT 0.12;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_usd real;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS frozen_at timestamp;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS frozen_reason text;
