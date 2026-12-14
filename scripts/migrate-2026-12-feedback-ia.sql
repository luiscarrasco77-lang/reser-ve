-- Diciembre 2026: análisis de la IA en la revisión de posadas y opiniones de los posaderos (beta).
ALTER TABLE posadas ADD COLUMN IF NOT EXISTS ai_review json;
CREATE TABLE IF NOT EXISTS feedback (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  posada_id integer,
  kind text NOT NULL DEFAULT 'registro_posada',
  rating integer,
  facilidad text,
  data json NOT NULL DEFAULT '{}',
  comentario text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feedback_user_idx ON feedback(user_id);
