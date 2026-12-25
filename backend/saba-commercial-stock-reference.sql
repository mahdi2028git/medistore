-- Historical only; never used automatically as warehouse free stock.
CREATE TABLE IF NOT EXISTS saba_commercial_stock_reference_v1 (
 id INTEGER PRIMARY KEY CHECK(id=1),
 payload TEXT NOT NULL
);
