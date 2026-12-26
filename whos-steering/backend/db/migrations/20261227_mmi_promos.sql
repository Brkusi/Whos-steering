CREATE TABLE IF NOT EXISTS mmi_promo_codes (
  code_hash text PRIMARY KEY,
  percent_off smallint NOT NULL CHECK (percent_off BETWEEN 1 AND 99),
  order_id uuid UNIQUE REFERENCES orders(id)
);

INSERT INTO mmi_promo_codes (code_hash, percent_off) VALUES
  ('7b69d16f7946f9b0539c7fb1de4e3d2c179fe722d7540d601091b5d6d9ab8cf6', 50),
  ('74aaf334880707b6065a3a949f74a3ab3c931242d5341eeffcf3fe74648275fb', 50),
  ('136710811ef1bc3ec77ee8d13ace64b1fce938f27d58405b80ef43c0faf1638c', 20),
  ('7b621ce35af46927ae686d53ccb56773f3c2fbb64c7260458e20ef9572c6934d', 20)
ON CONFLICT (code_hash) DO NOTHING;
