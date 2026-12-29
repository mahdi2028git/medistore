
-- Text-only intake evidence; originals identified by source hash and page.
CREATE TABLE IF NOT EXISTS saba_paper_auto_intake_v1 (
 source_sha TEXT NOT NULL,page INTEGER NOT NULL,actor TEXT NOT NULL,received INTEGER NOT NULL,
 source_name TEXT NOT NULL,shop TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','native-pending')),
 native_id TEXT,original_payload TEXT NOT NULL,analysis TEXT NOT NULL,PRIMARY KEY(source_sha,page)
);
CREATE TABLE IF NOT EXISTS saba_paper_ocr_rate_v1(actor TEXT NOT NULL,day INTEGER NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(actor,day));

CREATE TABLE IF NOT EXISTS saba_paper_auto_review_attempt_v1 (
 attempt_id TEXT PRIMARY KEY,source_sha TEXT NOT NULL,page INTEGER NOT NULL,actor TEXT NOT NULL,
 received INTEGER NOT NULL,previous_analysis TEXT NOT NULL,reviewed_analysis TEXT NOT NULL
);
