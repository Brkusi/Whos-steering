CREATE SEQUENCE IF NOT EXISTS theme_order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS theme_settings (
  singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  sales_open boolean NOT NULL DEFAULT FALSE,
  price_cents integer CHECK (price_cents >= 50),
  refund_text text NOT NULL DEFAULT '',
  software_text text NOT NULL DEFAULT '',
  restore_text text NOT NULL DEFAULT ''
);
INSERT INTO theme_settings (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

-- One row per order line: one car, one VIN, one download.
CREATE TABLE IF NOT EXISTS theme_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE CASCADE,
  order_number text NOT NULL UNIQUE CHECK (order_number ~ '^[A-Za-z0-9-]{3,40}$'),
  car text NOT NULL,
  color text NOT NULL,
  optics text NOT NULL,
  vin text NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','preparing','vin_problem','ready')),
  downloads_stopped boolean NOT NULL DEFAULT FALSE,
  file_path text,
  upload_path text,
  upload_checked boolean NOT NULL DEFAULT FALSE,
  paid_email_sent_at timestamptz,
  pending_email text CHECK (pending_email IN ('ready','vin_problem')),
  email_sequence integer NOT NULL DEFAULT 0,
  email_attempts integer NOT NULL DEFAULT 0,
  email_next_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS theme_orders_order_idx ON theme_orders(order_id);

CREATE TABLE IF NOT EXISTS theme_vin_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  theme_order_id uuid NOT NULL REFERENCES theme_orders(id) ON DELETE CASCADE,
  old_vin text NOT NULL,
  new_vin text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','declined','replaced')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES customers(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS theme_vin_changes_open_idx ON theme_vin_changes(theme_order_id) WHERE status = 'requested';

CREATE TABLE IF NOT EXISTS theme_downloads (
  id bigserial PRIMARY KEY,
  theme_order_id uuid NOT NULL REFERENCES theme_orders(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS theme_downloads_recent_idx ON theme_downloads(theme_order_id, created_at);

ALTER TABLE theme_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE theme_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE theme_vin_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE theme_downloads ENABLE ROW LEVEL SECURITY;
