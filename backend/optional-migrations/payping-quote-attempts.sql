-- Draft only: no route or deployment in this branch.
CREATE TABLE IF NOT EXISTS order_payment_attempts (
  order_id TEXT PRIMARY KEY NOT NULL REFERENCES order_quotes(order_id),
  attempt_id TEXT NOT NULL UNIQUE,
  return_key TEXT NOT NULL UNIQUE,
  amount_rial INTEGER NOT NULL CHECK(amount_rial > 0 AND amount_rial % 10 = 0),
  state TEXT NOT NULL CHECK(state IN ('creating','ready','create_review','verifying','pending','verify_review','paid')),
  payment_code TEXT UNIQUE,
  redirect_url TEXT,
  gateway_amount_toman INTEGER CHECK(gateway_amount_toman > 0),
  payment_ref_id INTEGER UNIQUE CHECK(payment_ref_id > 0),
  verify_lease TEXT,
  verify_deadline TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  CHECK ((state = 'paid') = (paid_at IS NOT NULL AND payment_ref_id IS NOT NULL))
);
