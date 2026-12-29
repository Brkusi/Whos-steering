-- Gold and Platinum packages, and the cards that are shipped.
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'gold' CHECK (tier IN ('gold','platinum'));
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS sd_card boolean NOT NULL DEFAULT FALSE;
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS restore_card boolean NOT NULL DEFAULT FALSE;
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS mmi_version text;
-- What was wrong with the photos, when new ones are needed.
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS photo_request text;
ALTER TABLE theme_orders DROP CONSTRAINT IF EXISTS theme_orders_pending_email_check;
ALTER TABLE theme_orders ADD CONSTRAINT theme_orders_pending_email_check CHECK (pending_email IN ('ready','vin_problem','photos','update'));
