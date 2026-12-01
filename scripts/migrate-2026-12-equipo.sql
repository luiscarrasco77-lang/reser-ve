-- Mensajes internos y tareas del equipo (diciembre 2026). Solo crea tablas nuevas.
CREATE TABLE IF NOT EXISTS team_messages (
  id serial PRIMARY KEY,
  author_id integer REFERENCES users(id) ON DELETE SET NULL,
  author_name text NOT NULL,
  to_user_id integer REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  read_by json NOT NULL DEFAULT '[]',
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS team_todos (
  id serial PRIMARY KEY,
  title text NOT NULL,
  notes text,
  assignee_id integer REFERENCES users(id) ON DELETE SET NULL,
  due_date text,
  done boolean NOT NULL DEFAULT false,
  done_by integer REFERENCES users(id) ON DELETE SET NULL,
  done_at timestamp,
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  created_by_name text,
  created_at timestamp NOT NULL DEFAULT now()
);
