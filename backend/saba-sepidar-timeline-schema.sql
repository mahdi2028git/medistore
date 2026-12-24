-- Private historical event ledger. Applied only with authorized, validated seed.
CREATE TABLE IF NOT EXISTS saba_sepidar_daily_orders(
 event_id TEXT PRIMARY KEY, workshop TEXT NOT NULL CHECK(workshop IN('1','2')), order_date TEXT NOT NULL,
 fiscal_period TEXT NOT NULL, order_number TEXT NOT NULL, order_id TEXT NOT NULL,
 product_code TEXT NOT NULL, product_name TEXT NOT NULL, source_unit TEXT NOT NULL, display_unit TEXT NOT NULL,
 requested_quantity REAL NOT NULL CHECK(requested_quantity>=0), center_code TEXT NOT NULL, stage TEXT NOT NULL,
 final_equivalent INTEGER NOT NULL CHECK(final_equivalent IN(0,1)),source_file TEXT NOT NULL,source_row INTEGER NOT NULL,source_as_of TEXT NOT NULL,
 UNIQUE(fiscal_period,order_id),CHECK(order_date<=source_as_of));
CREATE INDEX IF NOT EXISTS saba_sepidar_orders_scope ON saba_sepidar_daily_orders(workshop,order_date);
CREATE TABLE IF NOT EXISTS saba_sepidar_daily_receipts(
 event_id TEXT PRIMARY KEY, workshop TEXT NOT NULL CHECK(workshop IN('1','2')), receipt_date TEXT NOT NULL,
 receipt_number TEXT NOT NULL, receipt_item_id TEXT NOT NULL, receipt_header_id TEXT NOT NULL,
 fiscal_period TEXT NOT NULL,order_number TEXT NOT NULL,order_id TEXT NOT NULL,
 product_code TEXT NOT NULL,product_name TEXT NOT NULL,source_unit TEXT NOT NULL,display_unit TEXT NOT NULL,
 receipt_quantity REAL NOT NULL CHECK(receipt_quantity>=0),center_code TEXT NOT NULL,stage TEXT NOT NULL,warehouse TEXT NOT NULL,
 final_equivalent INTEGER NOT NULL CHECK(final_equivalent IN(0,1)),source_file TEXT NOT NULL,source_row INTEGER NOT NULL,source_as_of TEXT NOT NULL,
 UNIQUE(receipt_header_id,receipt_item_id),CHECK(receipt_date<=source_as_of));
CREATE INDEX IF NOT EXISTS saba_sepidar_receipts_scope ON saba_sepidar_daily_receipts(workshop,receipt_date);
