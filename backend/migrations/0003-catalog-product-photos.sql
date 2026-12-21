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
