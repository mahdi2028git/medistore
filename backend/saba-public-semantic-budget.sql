-- Optional, bounded public semantic search counter. No queries or user data stored.
CREATE TABLE IF NOT EXISTS saba_public_semantic_budget_v1(day TEXT PRIMARY KEY,used INTEGER NOT NULL CHECK(used>0));
