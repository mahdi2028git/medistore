-- Additive, private order intake only. Apply after verified backend availability.
CREATE TABLE IF NOT EXISTS saba_customer_order_rate_v1 (
 bucket TEXT PRIMARY KEY,
 used INTEGER NOT NULL CHECK(used>0),
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS saba_customer_order_rate_expiry ON saba_customer_order_rate_v1(expires);
CREATE TABLE IF NOT EXISTS saba_customer_order_requests_v1 (
 request_id TEXT PRIMARY KEY,
 request_hash TEXT NOT NULL,
 received INTEGER NOT NULL,
 received_date TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),
 revision INTEGER NOT NULL DEFAULT 1,
 payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS saba_customer_order_status_received ON saba_customer_order_requests_v1(status,received DESC,request_id);
CREATE INDEX IF NOT EXISTS saba_customer_order_received ON saba_customer_order_requests_v1(received DESC,request_id);
CREATE TABLE IF NOT EXISTS saba_commercial_demand_v1 (
 request_id TEXT NOT NULL,
 line_number INTEGER NOT NULL,
 shop TEXT NOT NULL CHECK(shop IN ('1','2')),
 product_code TEXT NOT NULL,
 product_name TEXT NOT NULL,
 unit TEXT NOT NULL CHECK(unit IN ('عدد','ست')),
 quantity INTEGER NOT NULL CHECK(quantity>0),
 due_date TEXT NOT NULL,
 urgent INTEGER NOT NULL CHECK(urgent IN (0,1)),
 kind TEXT NOT NULL,
 confirmed_at INTEGER NOT NULL,
 PRIMARY KEY(request_id,line_number)
);
CREATE INDEX IF NOT EXISTS saba_commercial_demand_shop_due ON saba_commercial_demand_v1(shop,due_date);

CREATE TABLE IF NOT EXISTS saba_customer_order_review_audit_v1 (
 request_id TEXT NOT NULL,
 prior_revision INTEGER NOT NULL,
 decided_at INTEGER NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),
 approval_context TEXT NOT NULL,
 PRIMARY KEY(request_id,prior_revision)
);
