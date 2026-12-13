-- Up Migration
CREATE TABLE browser_sessions (
  session_hash bytea PRIMARY KEY CHECK (octet_length(session_hash) = 32),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE FUNCTION revoke_browser_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM browser_sessions WHERE user_id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_revoke_browser_sessions
AFTER UPDATE OF password_hash, role, must_change_password ON users
FOR EACH ROW WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash
  OR OLD.role IS DISTINCT FROM NEW.role
  OR OLD.must_change_password IS DISTINCT FROM NEW.must_change_password)
EXECUTE FUNCTION revoke_browser_sessions();
