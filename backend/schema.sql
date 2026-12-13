CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_rial INTEGER CHECK(price_rial >= 0));
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items(order_id TEXT NOT NULL REFERENCES orders(id),product_id INTEGER NOT NULL REFERENCES products(id),quantity INTEGER NOT NULL CHECK(quantity>0));

-- Stable operational read models; no version-specific tables or destructive migration.
CREATE TABLE IF NOT EXISTS catalog_registration_updates(id INTEGER PRIMARY KEY,name TEXT NOT NULL,gtin TEXT UNIQUE,irc_code TEXT,ir_code TEXT,status TEXT NOT NULL CHECK(status IN ('approved','pending','cancelled')),source_file TEXT NOT NULL,source_sheet TEXT,source_row INTEGER,record_version TEXT NOT NULL DEFAULT 'v1',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS catalog_visibility(product_id INTEGER PRIMARY KEY,visible INTEGER NOT NULL CHECK(visible IN (0,1)),featured INTEGER NOT NULL CHECK(featured IN (0,1) AND featured<=visible),record_version TEXT NOT NULL DEFAULT 'v1',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

-- Display details; original registrations and Sepidar IDs are not modified.
CREATE TABLE IF NOT EXISTS catalog_product_profiles(product_id INTEGER PRIMARY KEY,payload TEXT NOT NULL CHECK(json_valid(payload)),updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

-- Marketplace onboarding metadata only; no secrets or fake integration status.
CREATE TABLE IF NOT EXISTS marketplace_channels(id TEXT PRIMARY KEY CHECK(id IN ('torob','digikala','basalam','emalls')),stage TEXT NOT NULL CHECK(stage IN ('not_registered','pending','approved')),profile_url TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
