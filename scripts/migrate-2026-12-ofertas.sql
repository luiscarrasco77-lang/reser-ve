-- Diciembre 2026: ofertas de las posadas (fin de semana, entre semana, estadía larga).
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS ofertas json;
