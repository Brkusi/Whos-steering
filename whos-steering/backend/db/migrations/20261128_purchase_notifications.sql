CREATE TABLE IF NOT EXISTS purchase_notification_settings (
  singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  email text NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_notification_queue (
  order_id uuid PRIMARY KEY,
  recipient text NOT NULL,
  provider text NOT NULL,
  amount numeric(10,2) NOT NULL,
  currency text NOT NULL,
  items jsonb NOT NULL,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz
);

ALTER TABLE purchase_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_notification_queue ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS purchase_notification_due_idx
  ON purchase_notification_queue(next_attempt_at) WHERE sent_at IS NULL;

CREATE OR REPLACE FUNCTION queue_purchase_notification() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status <> 'succeeded' OR NEW.amount <= 0 THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'succeeded' THEN RETURN NEW; END IF;

  INSERT INTO purchase_notification_queue (order_id, recipient, provider, amount, currency, items)
  SELECT NEW.order_id, s.email,
         CASE WHEN NEW.stripe_payment_intent IS NULL THEN 'PayPal' ELSE 'Stripe' END,
         NEW.amount, NEW.currency,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object('name', oi.item_name, 'quantity', oi.quantity) ORDER BY oi.id)
           FROM order_items oi WHERE oi.order_id = NEW.order_id
         ), '[]'::jsonb)
  FROM purchase_notification_settings s
  WHERE s.singleton
  ON CONFLICT (order_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'purchase_notification_on_payment' AND tgrelid = 'public.payments'::regclass
  ) THEN
    CREATE TRIGGER purchase_notification_on_payment
      AFTER INSERT OR UPDATE OF status ON payments
      FOR EACH ROW EXECUTE FUNCTION queue_purchase_notification();
  END IF;
END;
$$;
