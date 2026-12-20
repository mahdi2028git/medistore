CREATE TABLE IF NOT EXISTS customer_email_verified (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), email TEXT NOT NULL, verified_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS customer_email_challenges (
 user_id INTEGER NOT NULL REFERENCES users(id), purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),
 email TEXT NOT NULL, digest TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, claim TEXT,
 PRIMARY KEY (user_id,purpose)
);
CREATE TABLE IF NOT EXISTS customer_email_rate (
 bucket TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, hits INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_email_rate_expiry ON customer_email_rate(expires_at);
