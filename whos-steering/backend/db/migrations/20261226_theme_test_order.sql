-- Made by an admin to try the order helper. Never sold, and removed afterwards.
ALTER TABLE theme_orders ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT FALSE;
