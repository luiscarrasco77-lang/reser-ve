-- Verificación de correo (diciembre 2026). Solo añade columnas.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_token_hash text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_sent_at timestamp;
-- Las cuentas que ya existen quedan verificadas (no se bloquea a nadie).
UPDATE users SET email_verified_at = now() WHERE email_verified_at IS NULL;
