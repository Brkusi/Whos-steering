const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../db/pool');
const { mailReady, sendEmail } = require('./mail');
const { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber } = require('./email-theme');

function purchaseEmail({ orderNumber, provider, amount, currency, items, test = false }) {
  const subject = test ? 'Test: New purchase on Who’s Steering' : `New purchase on Who’s Steering · #${orderNumber}`;
  const itemList = items.map(({ name, quantity }) =>
    `<li>${escapeHtml(quantity)} × ${escapeHtml(name)}</li>`).join('');
  return {
    subject,
    html: `${emailHeading('New purchase')}
      <p>${test ? 'This is a test notification for a sample purchase.' : 'A customer completed a purchase on Who’s Steering.'}</p>
      <p>${emailOrderNumber(orderNumber)}<br>
      Payment received: <strong>${escapeHtml(Number(amount).toFixed(2))} ${escapeHtml(currency.toUpperCase())}</strong><br>
      Payment method: ${escapeHtml(provider)}</p>
      ${itemList ? `<ul style="padding-left:22px;margin:0 0 16px">${itemList}</ul>` : ''}
      ${emailButton('View orders in Admin', `${SITE}/admin`)}`,
  };
}

let initialization;
function initialize() {
  if (!initialization) {
    initialization = (async () => {
      const migration = await fs.readFile(path.join(__dirname, '../db/migrations/20261128_purchase_notifications.sql'), 'utf8');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(8391206)');
        await client.query(migration);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch(error => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
}

async function getRecipient() {
  await initialize();
  const { rows } = await pool.query('SELECT email FROM purchase_notification_settings WHERE singleton');
  return rows[0]?.email || '';
}

async function setRecipient(email) {
  await initialize();
  await pool.query(
    'INSERT INTO purchase_notification_settings (email) VALUES ($1) ON CONFLICT (singleton) DO UPDATE SET email=EXCLUDED.email',
    [email]
  );
}

async function sendTest(to) {
  return sendEmail({
    to,
    ...purchaseEmail({
      orderNumber: 'DEMO-001',
      provider: 'Stripe',
      amount: '549.99',
      currency: 'usd',
      items: [{ name: 'Custom Steering Wheel', quantity: 1 }],
      test: true,
    }),
  });
}

async function deliverNext() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [purchase] } = await client.query(
      `SELECT * FROM purchase_notification_queue WHERE sent_at IS NULL AND next_attempt_at <= now()
       ORDER BY next_attempt_at FOR UPDATE SKIP LOCKED LIMIT 1`
    );

    if (purchase) {
      let sent = false;
      try {
        await sendEmail({
          to: purchase.recipient,
          idempotencyKey: `purchase-notification-${purchase.order_id}`,
          ...purchaseEmail({ ...purchase, orderNumber: purchase.order_id.slice(0, 8).toUpperCase() }),
        });
        sent = true;
      } catch (error) {
        console.error('Purchase notification email failed:', error.message);
      }

      if (sent) {
        await client.query('UPDATE purchase_notification_queue SET sent_at=now() WHERE order_id=$1', [purchase.order_id]);
      } else {
        await client.query(
          `UPDATE purchase_notification_queue
             SET attempts=attempts+1, next_attempt_at=now()+make_interval(secs => LEAST(3600,30*power(2,LEAST(attempts,7))))
           WHERE order_id=$1`, [purchase.order_id]
        );
      }
    }

    await client.query('COMMIT');
    return Boolean(purchase);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function start() {
  async function tick() {
    try {
      await initialize();
      if (mailReady()) {
        for (let count = 0; count < 20; count++) {
          if (!await deliverNext()) break;
        }
      }
    } catch (error) {
      console.error('Purchase notification worker failed:', error.message);
    } finally {
      setTimeout(tick, 20000).unref();
    }
  }
  tick();
}

module.exports = { getRecipient, setRecipient, sendTest, start };
