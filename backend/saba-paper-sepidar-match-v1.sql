-- Reviewed production-form links; separate from operator approval and stock.
CREATE TABLE IF NOT EXISTS saba_paper_sepidar_match_v1 (source_sha TEXT NOT NULL,page INTEGER NOT NULL,match_payload TEXT NOT NULL,match_orders TEXT NOT NULL CHECK(json_valid(match_orders)),source_import_sha TEXT NOT NULL,created INTEGER NOT NULL,reason TEXT NOT NULL,PRIMARY KEY(source_sha,page));
