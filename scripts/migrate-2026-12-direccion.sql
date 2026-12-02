-- Dirección exacta y cómo llegar a la posada (las coordenadas pasan a ser opcionales en el formulario).
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS direccion text;
