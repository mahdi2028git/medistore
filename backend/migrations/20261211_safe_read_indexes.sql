-- Optional, non-destructive D1 tuning. Tested against the existing medistore-db schema.
-- Execute only after staging verification; no data updates or table replacements.
-- Hot paths: user order history, admin newest orders, item expansion, counts.
CREATE INDEX IF NOT EXISTS idx_meditoos_orders_user_created
  ON orders(user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_meditoos_orders_created
  ON orders(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_meditoos_order_items_order
  ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_meditoos_orders_status
  ON orders(status);
CREATE INDEX IF NOT EXISTS idx_meditoos_users_role
  ON users(role);
