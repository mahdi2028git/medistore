-- Saba workshop memberships are independent from shop roles.
CREATE TABLE IF NOT EXISTS saba_members (
 user_id INTEGER PRIMARY KEY REFERENCES users(id),
 workshop INTEGER NOT NULL CHECK(workshop IN (1,2)),
 role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('staff','manager')),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','disabled')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS saba_team_daily (
 workshop INTEGER NOT NULL CHECK(workshop IN (1,2)),
 day TEXT NOT NULL,
 stage TEXT NOT NULL,
 heads INTEGER NOT NULL CHECK(heads BETWEEN 0 AND 1000),
 status TEXT NOT NULL CHECK(status IN ('normal','blocked')),
 outputs TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT (datetime('now')),
 PRIMARY KEY(workshop,day,stage)
);
CREATE TABLE IF NOT EXISTS saba_work_tasks (
 id TEXT PRIMARY KEY,
 workshop INTEGER NOT NULL CHECK(workshop IN (1,2)),
 user_id INTEGER NOT NULL REFERENCES users(id),
 day TEXT NOT NULL,
 stage TEXT NOT NULL,
 product TEXT NOT NULL,
 qty INTEGER NOT NULL CHECK(qty>0),
 note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS saba_task_user_day ON saba_work_tasks(user_id,day);
