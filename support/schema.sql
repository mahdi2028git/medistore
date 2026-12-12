CREATE TABLE IF NOT EXISTS saba_developer_todo (id TEXT PRIMARY KEY, area TEXT NOT NULL, message TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'new' CHECK(state IN ('new','review','done','closed')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, source_hash TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS saba_todo_recent ON saba_developer_todo(created_at);
CREATE TABLE IF NOT EXISTS meditoos_push_subscriptions (endpoint TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_status INTEGER, last_attempt TEXT);
