-- The restore card file, one for every customer. It is not locked to a VIN.
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS restore_file text;
ALTER TABLE theme_settings ADD COLUMN IF NOT EXISTS restore_upload text;
