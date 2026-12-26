-- Platinum members can order an update of a finished theme order.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS platinum boolean NOT NULL DEFAULT FALSE;

ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS updates_id uuid REFERENCES theme_orders(id) ON DELETE SET NULL;
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS update_note text;
-- { "side": "photos/<random>.jpg", ... }
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS update_photos jsonb;
CREATE INDEX IF NOT EXISTS theme_orders_updates_idx ON theme_orders(updates_id);

-- What the customer has sent so far, before paying.
CREATE TABLE IF NOT EXISTS theme_update_drafts (
  theme_order_id uuid PRIMARY KEY REFERENCES theme_orders(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  -- { "side": { "path": "photos/<random>.jpg", "checked": true }, ... }
  photos jsonb NOT NULL DEFAULT '{}'
);
ALTER TABLE theme_update_drafts ENABLE ROW LEVEL SECURITY;
