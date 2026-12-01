-- Perfil de usuario, CRM y casas completas (diciembre 2026). Solo añade: no borra ni cambia datos.
ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS region text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS how_heard text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS perfil json NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN IF NOT EXISTS crm_stage text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS crm_tags json NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamp;

CREATE TABLE IF NOT EXISTS crm_notes (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id integer REFERENCES users(id) ON DELETE SET NULL,
  author_name text,
  body text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_notes_user_idx ON crm_notes(user_id);

ALTER TABLE posadas ADD COLUMN IF NOT EXISTS alojamiento text NOT NULL DEFAULT 'posada';
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS dormitorios integer;
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS banos integer;
