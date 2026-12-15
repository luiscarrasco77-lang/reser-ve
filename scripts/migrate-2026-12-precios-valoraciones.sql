-- Suplemento individual y valoración de huéspedes (diciembre 2026). Solo añade; no borra nada.
-- Ejecutar ANTES de publicar el código: DATABASE_URL=… npx tsx scripts/run-sql.ts scripts/migrate-2026-12-precios-valoraciones.sql
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS suplemento_individual integer;
CREATE TABLE IF NOT EXISTS guest_reviews (
  id serial PRIMARY KEY,
  booking_id integer NOT NULL UNIQUE REFERENCES bookings(id),
  posada_id integer NOT NULL REFERENCES posadas(id),
  guest_id integer NOT NULL REFERENCES users(id),
  author_id integer NOT NULL REFERENCES users(id),
  rating integer NOT NULL,
  texto text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_reviews_guest_idx ON guest_reviews (guest_id);
