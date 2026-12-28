CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  github_id INTEGER NOT NULL,
  login TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_expiry ON sessions (expires_at);
