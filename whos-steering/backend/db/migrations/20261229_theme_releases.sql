-- New versions of the themes for customers who already have them.
CREATE TABLE IF NOT EXISTS theme_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (name <> ''),
  -- What is new, one change per line. Customers read it in the email and the account.
  changes text NOT NULL CHECK (changes <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE theme_releases ENABLE ROW LEVEL SECURITY;
-- The version an order holds. Empty for files from before the first update.
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS release_id uuid REFERENCES theme_releases(id) ON DELETE SET NULL;
