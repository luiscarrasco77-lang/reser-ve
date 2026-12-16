-- Edades de los niños de cada reserva (precios para niños)
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ninos json;
