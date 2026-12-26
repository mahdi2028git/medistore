CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_rial INTEGER CHECK(price_rial >= 0));
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items(order_id TEXT NOT NULL REFERENCES orders(id),product_id INTEGER NOT NULL REFERENCES products(id),quantity INTEGER NOT NULL CHECK(quantity>0));

-- An approved quote is immutable and is never treated as proof of payment.
CREATE TABLE IF NOT EXISTS order_quotes (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES orders(id),
 amount_rial INTEGER NOT NULL CHECK(typeof(amount_rial)='integer' AND amount_rial BETWEEN 10 AND 1000000000000 AND amount_rial%10=0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at TEXT NOT NULL
);

-- Stable operational read models; no version-specific tables or destructive migration.
CREATE TABLE IF NOT EXISTS catalog_registration_updates(id INTEGER PRIMARY KEY,name TEXT NOT NULL,gtin TEXT UNIQUE,irc_code TEXT,ir_code TEXT,status TEXT NOT NULL CHECK(status IN ('approved','pending','cancelled')),source_file TEXT NOT NULL,source_sheet TEXT,source_row INTEGER,record_version TEXT NOT NULL DEFAULT 'v1',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS catalog_visibility(product_id INTEGER PRIMARY KEY,visible INTEGER NOT NULL CHECK(visible IN (0,1)),featured INTEGER NOT NULL CHECK(featured IN (0,1) AND featured<=visible),record_version TEXT NOT NULL DEFAULT 'v1',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

-- Display details; original registrations and Sepidar IDs are not modified.
CREATE TABLE IF NOT EXISTS catalog_product_profiles(product_id INTEGER PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload)),updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

-- Inventory and credential dedicated to the Livo integration.
CREATE TABLE IF NOT EXISTS livo_api_credentials(id INTEGER PRIMARY KEY CHECK(id=1),token_sha256 TEXT NOT NULL CHECK(length(token_sha256)=64));
CREATE TABLE IF NOT EXISTS livo_stock(product_id INTEGER PRIMARY KEY,quantity INTEGER NOT NULL CHECK(quantity BETWEEN 0 AND 1000000000),updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS livo_stock_requests(request_id TEXT PRIMARY KEY,payload TEXT NOT NULL,nonce TEXT NOT NULL);

-- Storefront customer SMS, isolated from staff/manager credentials.
CREATE TABLE IF NOT EXISTS sms_rate(bucket TEXT PRIMARY KEY,expires_at INTEGER NOT NULL,hits INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sms_rate_expiry ON sms_rate(expires_at);
CREATE TABLE IF NOT EXISTS sms_challenges(mobile TEXT PRIMARY KEY,id TEXT NOT NULL UNIQUE,kind TEXT NOT NULL CHECK(kind IN ('auth','link')),user_id INTEGER,digest TEXT NOT NULL,requested_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL,delivered INTEGER NOT NULL CHECK(delivered IN (0,1)));
CREATE INDEX IF NOT EXISTS sms_challenges_expiry ON sms_challenges(expires_at);
CREATE TABLE IF NOT EXISTS sms_customer_phones(mobile TEXT PRIMARY KEY,user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE);

-- Customer SMS recovery; additive and safe to apply repeatedly.
CREATE TABLE IF NOT EXISTS sms_reset_challenges (
 mobile TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK(kind='reset'),
 user_id INTEGER REFERENCES users(id), digest TEXT NOT NULL, requested_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL, delivered INTEGER NOT NULL, claim TEXT
);
CREATE INDEX IF NOT EXISTS sms_reset_expiry ON sms_reset_challenges(expires_at);

-- Public survey destinations only; no answer or private report data.
CREATE TABLE IF NOT EXISTS saba_public_workshop_links (workshop INTEGER PRIMARY KEY CHECK(workshop IN (1, 2)), url TEXT NOT NULL);

-- 0003: one manager-approved storefront photo per product, using the existing database.
CREATE TABLE IF NOT EXISTS catalog_product_photos (
 product_id INTEGER PRIMARY KEY,
 version TEXT NOT NULL CHECK(length(version)=64),
 bytes_b64 TEXT NOT NULL CHECK(length(bytes_b64) BETWEEN 1 AND 327680),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1200),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1200),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Additive customer Google identity link; staff identities cannot use this route.
CREATE TABLE IF NOT EXISTS customer_google_identities (subject TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id), email TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS customer_email_verified (user_id INTEGER PRIMARY KEY REFERENCES users(id), email TEXT NOT NULL, verified_at INTEGER NOT NULL);

-- Bounded optional product embeddings (no raw query text).
CREATE TABLE IF NOT EXISTS meditoos_search_vector_cache(cache_key TEXT PRIMARY KEY,vector TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS meditoos_search_vector_cache_expiry ON meditoos_search_vector_cache(expires);
CREATE TABLE IF NOT EXISTS meditoos_search_budget(day TEXT PRIMARY KEY,calls INTEGER NOT NULL,input_bytes INTEGER NOT NULL);

-- SMS delivery diagnostics: no recipient, OTP, key, response text or request id.
CREATE TABLE IF NOT EXISTS sms_delivery_diagnostics(hour INTEGER NOT NULL,category TEXT NOT NULL,http_status INTEGER NOT NULL,provider_status INTEGER NOT NULL,hits INTEGER NOT NULL,PRIMARY KEY(hour,category,http_status,provider_status));
CREATE TABLE IF NOT EXISTS sms_credit_probes(probe_id TEXT PRIMARY KEY,created_at INTEGER NOT NULL,completed_at INTEGER,category TEXT NOT NULL,http_status INTEGER,provider_status INTEGER,credit TEXT NOT NULL);

-- Operator-armed one-shot SMS test; no recipient, code, message ID, or raw provider response.
CREATE TABLE IF NOT EXISTS sms_send_probes(probe_id TEXT PRIMARY KEY,created_at INTEGER NOT NULL,completed_at INTEGER,category TEXT NOT NULL,http_status INTEGER,provider_status INTEGER);

-- Customer-owned private profile; addresses are never part of public catalog.
CREATE TABLE IF NOT EXISTS customer_profile_details(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,province TEXT NOT NULL DEFAULT '',city TEXT NOT NULL DEFAULT '',address TEXT NOT NULL DEFAULT '',postal_code TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS customer_profile_email_challenges(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,base_email TEXT NOT NULL,target_email TEXT NOT NULL,digest TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,delivered INTEGER NOT NULL CHECK(delivered IN (0,1)),claim TEXT);

-- No customer identities, recipient addresses, message bodies, codes, or provider receipts are retained in diagnostics.
CREATE TABLE IF NOT EXISTS customer_email_delivery_diagnostics(hour INTEGER NOT NULL,purpose TEXT NOT NULL,provider TEXT NOT NULL,category TEXT NOT NULL,http_status INTEGER NOT NULL,provider_code TEXT NOT NULL,hits INTEGER NOT NULL,PRIMARY KEY(hour,purpose,provider,category,http_status,provider_code));
CREATE TABLE IF NOT EXISTS customer_email_connectivity_probes(probe_id TEXT PRIMARY KEY,created_at INTEGER NOT NULL,completed_at INTEGER,category TEXT NOT NULL,http_status INTEGER,provider_code TEXT,domain_verified TEXT NOT NULL);

-- Optional customer-selected delivery point, private to the authenticated owner. No change to existing address rows.
CREATE TABLE IF NOT EXISTS customer_profile_location(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,latitude REAL NOT NULL CHECK(typeof(latitude) IN ('real','integer') AND latitude BETWEEN -90 AND 90),longitude REAL NOT NULL CHECK(typeof(longitude) IN ('real','integer') AND longitude BETWEEN -180 AND 180));

-- Versioned six digit email OTP: bound secret HMAC, capped attempts; no plaintext code.
CREATE TABLE IF NOT EXISTS customer_profile_email_codes(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,base_email TEXT NOT NULL,target_email TEXT NOT NULL,challenge_id TEXT NOT NULL,digest TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,delivered INTEGER NOT NULL CHECK(delivered IN (0,1)),attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 5),claim TEXT);

CREATE TABLE IF NOT EXISTS customer_email_codes(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),email TEXT NOT NULL,challenge_id TEXT NOT NULL,digest TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,delivered INTEGER NOT NULL CHECK(delivered IN (0,1)),attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 5),claim TEXT,PRIMARY KEY(user_id,purpose));

-- Bounded, read-only storefront planning demand and owner order lookup.
CREATE INDEX IF NOT EXISTS orders_status_created_v1 ON orders(status,created_at,id);
CREATE INDEX IF NOT EXISTS order_items_order_v1 ON order_items(order_id,product_id);

-- Optional manager-confirmed product-specific productive time; historical receipt counts remain immutable.
CREATE TABLE IF NOT EXISTS saba_hourly_observation_v1(shop TEXT NOT NULL CHECK(shop IN ('1','2')),code TEXT NOT NULL,unit TEXT NOT NULL,stage TEXT NOT NULL CHECK(stage IN ('cut','intermediate','finished')),date TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),minutes INTEGER NOT NULL CHECK(minutes BETWEEN 1 AND 1440),source TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(shop,code,unit,stage,date));
CREATE TABLE IF NOT EXISTS saba_hourly_scenario_v1(shop TEXT NOT NULL CHECK(shop IN ('1','2')),code TEXT NOT NULL,unit TEXT NOT NULL,scenario TEXT NOT NULL CHECK(json_valid(scenario)),source TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(shop,code,unit));

-- Manager-reported usual productive day, deliberately separate from each measured observation.
CREATE TABLE IF NOT EXISTS saba_hourly_normal_day_v1(shop TEXT PRIMARY KEY CHECK(shop IN ('1','2')),minutes INTEGER NOT NULL CHECK(minutes BETWEEN 1 AND 1440),source TEXT NOT NULL,updated_at INTEGER NOT NULL);

-- Manager-reported nominal final single-unit packaging hint, never a measured receipt rate.
CREATE TABLE IF NOT EXISTS saba_product_final_pack_hint_v1(shop TEXT NOT NULL CHECK(shop IN ('1','2')),code TEXT NOT NULL,unit TEXT NOT NULL CHECK(unit IN ('ست','عدد')),seconds_per_unit INTEGER NOT NULL CHECK(seconds_per_unit BETWEEN 1 AND 86400),source TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(shop,code,unit));

-- Owner-assigned sales responsibility stays separate from production/admin roles.
CREATE TABLE IF NOT EXISTS planning_sales_staff (user_id INTEGER PRIMARY KEY);

-- Unified email login/signup: challenges are keyed by email, not user; existing accounts are not modified.
CREATE TABLE IF NOT EXISTS customer_email_auth_codes(email TEXT PRIMARY KEY,challenge_id TEXT NOT NULL UNIQUE,digest TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,delivered INTEGER NOT NULL CHECK(delivered IN (0,1)),attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 5),claim TEXT);
CREATE INDEX IF NOT EXISTS customer_email_auth_expiry ON customer_email_auth_codes(expires_at);
CREATE TABLE IF NOT EXISTS customer_email_rate(bucket TEXT PRIMARY KEY,expires_at INTEGER NOT NULL,hits INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS customer_email_rate_expiry ON customer_email_rate(expires_at);
