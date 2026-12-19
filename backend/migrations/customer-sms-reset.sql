CREATE TABLE IF NOT EXISTS sms_reset_challenges (
 mobile TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK(kind='reset'),
 user_id INTEGER REFERENCES users(id), digest TEXT NOT NULL, requested_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL, delivered INTEGER NOT NULL, claim TEXT
);
CREATE INDEX IF NOT EXISTS sms_reset_expiry ON sms_reset_challenges(expires_at);
