-- Access for the order helper on the company PC. Only a hash of its code is kept.
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS helper_code_hash text;
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS helper_created_by uuid REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS helper_created_at timestamptz;
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS helper_used_at timestamptz;
