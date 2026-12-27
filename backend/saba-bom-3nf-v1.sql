-- Additive, replayable migration from the validated private BOM snapshot.
-- Keep the source snapshot as audit evidence and legacy fallback; never delete existing tables.
CREATE UNIQUE INDEX IF NOT EXISTS goods_master_code_unique_v1 ON goods_master(code);

CREATE TABLE IF NOT EXISTS saba_bom_sources_v1 (revision INTEGER PRIMARY KEY CHECK(revision>=1), source_file TEXT NOT NULL, source_sha256 TEXT NOT NULL, source_date TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS saba_bom_headers_v1 (revision INTEGER NOT NULL REFERENCES saba_bom_sources_v1(revision), source_formula_id TEXT NOT NULL, product_code TEXT NOT NULL REFERENCES goods_master(code), formula_code TEXT NOT NULL, version TEXT NOT NULL, output_unit TEXT NOT NULL, output_quantity REAL NOT NULL CHECK(output_quantity>0), last_edited TEXT, scope TEXT NOT NULL, workshop TEXT, station TEXT, PRIMARY KEY(revision,source_formula_id));

CREATE TABLE IF NOT EXISTS saba_bom_lines_v1 (revision INTEGER NOT NULL, source_formula_id TEXT NOT NULL, source_row INTEGER NOT NULL, material_code TEXT NOT NULL REFERENCES goods_master(code), measure_unit TEXT NOT NULL, quantity REAL NOT NULL CHECK(quantity>0), PRIMARY KEY(revision,source_formula_id,source_row), FOREIGN KEY(revision,source_formula_id) REFERENCES saba_bom_headers_v1(revision,source_formula_id));

CREATE TABLE IF NOT EXISTS saba_bom_catalog_members_v1(revision INTEGER NOT NULL REFERENCES saba_bom_sources_v1(revision),product_code TEXT NOT NULL REFERENCES goods_master(code),source_position INTEGER,PRIMARY KEY(revision,product_code));

CREATE INDEX IF NOT EXISTS saba_bom_header_product_v1 ON saba_bom_headers_v1(product_code,revision);

CREATE INDEX IF NOT EXISTS saba_bom_line_material_v1 ON saba_bom_lines_v1(material_code,revision);

CREATE TRIGGER IF NOT EXISTS saba_bom_reject_cycle_insert_v1 BEFORE INSERT ON saba_bom_lines_v1 WHEN EXISTS(WITH RECURSIVE reach(code) AS (SELECT NEW.material_code UNION SELECT l.material_code FROM reach r JOIN saba_bom_headers_v1 h ON h.product_code=r.code AND h.revision=NEW.revision JOIN saba_bom_lines_v1 l ON l.revision=h.revision AND l.source_formula_id=h.source_formula_id) SELECT 1 FROM reach WHERE code=(SELECT product_code FROM saba_bom_headers_v1 WHERE revision=NEW.revision AND source_formula_id=NEW.source_formula_id)) BEGIN SELECT RAISE(ABORT,'BOM cycle is not allowed'); END;

CREATE TRIGGER IF NOT EXISTS saba_bom_reject_cycle_update_v1 BEFORE UPDATE OF revision,source_formula_id,material_code ON saba_bom_lines_v1 WHEN EXISTS(WITH RECURSIVE reach(code) AS (SELECT NEW.material_code UNION SELECT l.material_code FROM reach r JOIN saba_bom_headers_v1 h ON h.product_code=r.code AND h.revision=NEW.revision JOIN saba_bom_lines_v1 l ON l.revision=h.revision AND l.source_formula_id=h.source_formula_id WHERE NOT(l.revision=OLD.revision AND l.source_formula_id=OLD.source_formula_id AND l.source_row=OLD.source_row)) SELECT 1 FROM reach WHERE code=(SELECT product_code FROM saba_bom_headers_v1 WHERE revision=NEW.revision AND source_formula_id=NEW.source_formula_id)) BEGIN SELECT RAISE(ABORT,'BOM cycle is not allowed'); END;

CREATE TRIGGER IF NOT EXISTS saba_bom_guard_header_identity_v1 BEFORE UPDATE OF product_code,revision,source_formula_id ON saba_bom_headers_v1 WHEN EXISTS(SELECT 1 FROM saba_bom_lines_v1 WHERE revision=OLD.revision AND source_formula_id=OLD.source_formula_id) AND (NEW.product_code<>OLD.product_code OR NEW.revision<>OLD.revision OR NEW.source_formula_id<>OLD.source_formula_id) BEGIN SELECT RAISE(ABORT,'Create a new BOM header instead'); END;

INSERT OR IGNORE INTO saba_bom_sources_v1(revision,source_file,source_sha256,source_date) SELECT revision,json_extract(payload,'$.sourceFile'),json_extract(payload,'$.sourceSha256'),json_extract(payload,'$.sourceDate') FROM saba_operator_bom_snapshot;

CREATE UNIQUE INDEX IF NOT EXISTS saba_bom_catalog_position_unique_v1 ON saba_bom_catalog_members_v1(revision,source_position);
INSERT OR IGNORE INTO saba_bom_catalog_members_v1(revision,product_code,source_position) SELECT revision,json_extract(c.value,'$.code'),CAST(c.key AS INTEGER) FROM saba_operator_bom_snapshot,json_each(payload,'$.catalog') c;

INSERT OR IGNORE INTO saba_bom_headers_v1(revision,source_formula_id,product_code,formula_code,version,output_unit,output_quantity,last_edited,scope,workshop,station) SELECT revision,json_extract(v.value,'$.formulaId'),json_extract(v.value,'$.productCode'),json_extract(v.value,'$.formulaCode'),json_extract(v.value,'$.version'),json_extract(v.value,'$.outputUnit'),CAST(json_extract(v.value,'$.outputQuantity') AS REAL),json_extract(v.value,'$.lastEdited'),json_extract(v.value,'$.scope'),json_extract(v.value,'$.workshop'),json_extract(v.value,'$.station') FROM saba_operator_bom_snapshot,json_each(payload,'$.variants') v;

INSERT OR IGNORE INTO saba_bom_lines_v1(revision,source_formula_id,source_row,material_code,measure_unit,quantity) SELECT revision,json_extract(v.value,'$.formulaId'),json_extract(m.value,'$.sourceRow'),json_extract(m.value,'$.code'),json_extract(m.value,'$.unit'),CAST(json_extract(m.value,'$.quantity') AS REAL) FROM saba_operator_bom_snapshot,json_each(payload,'$.variants') v,json_each(v.value,'$.materials') m;

UPDATE saba_bom_catalog_members_v1 SET source_position=(SELECT CAST(c.key AS INTEGER) FROM saba_operator_bom_snapshot s,json_each(s.payload,'$.catalog') c WHERE s.revision=saba_bom_catalog_members_v1.revision AND json_extract(c.value,'$.code')=saba_bom_catalog_members_v1.product_code) WHERE source_position IS NULL;
