-- Precio según cuántas personas ocupan la habitación (cobro por habitación)
ALTER TABLE posada_rooms ADD COLUMN IF NOT EXISTS por_ocupacion json;
