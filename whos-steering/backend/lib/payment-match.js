// A payment only counts when Stripe received exactly what the order asked for.
async function paymentMatchesOrder(db, intent) {
  const { rows: [payment] } = await db.query(
    'SELECT amount,currency FROM payments WHERE stripe_payment_intent=$1 AND order_id::text=$2',
    [intent.id, intent.metadata?.orderId || '']
  );
  const matches = Boolean(payment) && intent.currency === payment.currency.toLowerCase() &&
    intent.amount_received === Math.round(Number(payment.amount) * 100);
  if (!matches) console.error(`Payment ${intent.id} does not match its order. The order was not marked as paid.`);
  return matches;
}

module.exports = { paymentMatchesOrder };
