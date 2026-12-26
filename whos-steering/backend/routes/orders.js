const router = require('express').Router();
const pool = require('../db/pool');
router.use(require('./order-details'));
const { authRequired, adminRequired } = require('../middleware/auth');
const { sanitizeText, safeHttpUrl } = require('../lib/security');


const TRACKABLE_STATUSES = ['paid', 'in_build', 'quality_check', 'shipped', 'delivered'];
const PUBLIC_ORDER_STATUSES = [...TRACKABLE_STATUSES, 'cancelled', 'refunded'];

function extractTrackingNumber(note) {
  if (!note || typeof note !== 'string') return null;
  const trimmed = note.trim();
  if (!trimmed) return null;

  // Accept a tracking number pasted by itself (UPS/FedEx/USPS style), or text
  // such as "Tracking: 1Z...". Ordinary admin notes are not exposed.
  if (/^[A-Z0-9][A-Z0-9-]{7,39}$/i.test(trimmed)) return trimmed;

  // Numeric carrier codes are often pasted with spaces. Only accept this
  // relaxed form when the entire note looks like a number rather than prose.
  if (/^[0-9 -]{10,48}$/.test(trimmed)) {
    const compact = trimmed.replace(/[ -]/g, '');
    if (/^\d{10,40}$/.test(compact)) return compact;
  }

  const prefixed = trimmed.match(/(?:tracking(?:\s*(?:number|no\.?|#))?|track)\s*[:#-]?\s*(.+)$/i);
  if (prefixed) {
    const candidate = prefixed[1].trim().replace(/\s+/g, '');
    if (/^[A-Z0-9-]{8,40}$/i.test(candidate)) return candidate;
  }

  return null;
}

function publicStatusLabel(status) {
  return {
    paid: 'Order Confirmed',
    in_build: 'Build In Progress',
    quality_check: 'Quality Check',
    shipped: 'Shipped',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  }[status] || 'Order Confirmed';
}


// POST /api/orders/track — public order progress lookup.
// Requires BOTH the checkout email and the order number. The response contains
// only production/shipping status and never customer/address information.
router.post('/track', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const orderNumber = String(req.body?.orderNumber || '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase();

  if (!email || !orderNumber || !/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({
      error: 'Enter the email used at checkout and a valid order number.',
    });
  }

  // Customers normally see the first 8 characters of the UUID as their order
  // number, but accepting the full UUID as well makes support lookups easier.
  if (!/^[a-f0-9-]{8,36}$/i.test(orderNumber)) {
    return res.status(404).json({
      error: 'We could not find an order matching that email and order number.',
    });
  }

  try {
    const { rows } = await pool.query(
      `SELECT
         o.id,
         o.status,
         o.updated_at,
         o.tracking_carrier,
         o.tracking_number,
         o.tracking_url,
         (
           SELECT sh.note
           FROM order_status_history sh
           WHERE sh.order_id = o.id
             AND sh.note IS NOT NULL
             AND BTRIM(sh.note) <> ''
             AND sh.note <> 'Client or build details corrected.'
           ORDER BY sh.created_at DESC
           LIMIT 1
         ) AS latest_admin_note
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE LOWER(COALESCE(o.guest_email, c.email, '')) = $1
         AND (
           LOWER(o.id::text) = $2
           OR LOWER(LEFT(o.id::text, 8)) = $2
         )
         AND o.status = ANY($3::text[])
       LIMIT 1`,
      [email, orderNumber, PUBLIC_ORDER_STATUSES]
    );

    if (!rows.length) {
      // Keep the response generic so the endpoint cannot be used to confirm
      // whether a specific email or order number exists independently.
      return res.status(404).json({
        error: 'We could not find an order matching that email and order number.',
      });
    }

    const order = rows[0];
    const progressIndex = TRACKABLE_STATUSES.indexOf(order.status);
    const progressPercent = progressIndex >= 0
      ? Math.round(((progressIndex + 1) / TRACKABLE_STATUSES.length) * 100)
      : 0;

    // Legacy/admin convenience: if a tracking number was pasted into the admin
    // note instead of the dedicated tracking box, safely recognize it here.
    const trackingNumber = order.tracking_number || extractTrackingNumber(order.latest_admin_note);

    res.json({
      orderNumber: String(order.id).slice(0, 8).toUpperCase(),
      status: order.status,
      statusLabel: publicStatusLabel(order.status),
      progressIndex,
      progressPercent,
      updatedAt: order.updated_at,
      tracking: trackingNumber
        ? {
            number: trackingNumber,
            carrier: order.tracking_carrier || null,
            url: order.tracking_url || null,
          }
        : null,
    });
  } catch (err) {
    console.error('Public order tracking lookup failed:', err);
    res.status(500).json({ error: 'Unable to check order status right now.' });
  }
});

// GET /api/orders/my  — customer's own orders
router.get('/my', authRequired, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*,
              (
                SELECT json_agg(row_to_json(item_data))
                FROM (
                  SELECT oi.id, oi.item_name, oi.item_detail, oi.unit_price, oi.quantity, oi.line_total,
                         row_to_json(wc) AS config
                  FROM order_items oi
                  LEFT JOIN wheel_configurations wc ON wc.id = oi.wheel_config_id
                  WHERE oi.order_id = o.id
                ) item_data
              ) AS items
       FROM orders o
       WHERE o.customer_id = $1
         AND o.status IN (
           'paid',
           'in_build',
           'quality_check',
           'shipped',
           'delivered',
           'cancelled',
           'refunded'
         )
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// GET /api/orders/admin/stats  — dashboard stats (must be before /:id)
router.get('/admin/stats', adminRequired, async (req, res) => {
  const days = Number(req.query.days || 30);
  if (!Number.isInteger(days) || days < 30 || days > 240 || days % 30 !== 0) {
    return res.status(400).json({ error: 'Days must be a 30-day increment from 30 through 240' });
  }
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status NOT IN ('cancelled','refunded')) AS total_orders,
        COUNT(*) FILTER (WHERE status IN ('paid','in_build','quality_check','shipped','delivered')) AS paid,
        COUNT(*) FILTER (WHERE status IN ('in_build','quality_check','shipped','delivered')) AS in_build,
        COUNT(*) FILTER (WHERE status IN ('shipped','delivered')) AS shipped,
        (SELECT COALESCE(SUM(GREATEST(p.amount-COALESCE(p.refunded_amount,0),0)),0)
           FROM payments p
           JOIN orders paid_order ON paid_order.id=p.order_id
          WHERE p.status='succeeded'
            AND paid_order.status IN ('paid','in_build','quality_check','shipped','delivered')) AS total_revenue,
        (SELECT COALESCE(SUM(GREATEST(p.amount-COALESCE(p.refunded_amount,0),0)),0)
           FROM payments p
           JOIN orders paid_order ON paid_order.id=p.order_id
          WHERE p.status='succeeded'
            AND paid_order.status IN ('paid','in_build','quality_check','shipped','delivered')
            AND p.created_at >= NOW()-($1 * INTERVAL '1 day')) AS revenue_period
      FROM orders
    `, [days]);
    res.json({ ...rows[0], period_days: days });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});


// POST /api/orders/:id/cancel
// Customer cancellation is allowed ONLY while the order is paid and has not
// entered production. Cancellation is paired to a Stripe refund.
router.post('/:id/cancel', authRequired, async (req, res) => {
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the order row so an admin cannot move it into production while a
    // customer cancellation/refund is being processed.
    const { rows } = await client.query(
      `SELECT
         o.id,
         o.customer_id,
         o.guest_email,
         o.status,
         o.total,
         p.id AS payment_id, p.provider, p.paypal_capture_id, p.paypal_order_id, p.amount, p.refunded_amount,
         p.stripe_payment_intent,
         p.status AS payment_status
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.id = $1
       FOR UPDATE OF o`,
      [req.params.id]
    );

    if (!rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = rows[0];

    const ownsOrder =
      order.customer_id === req.user.id ||
      (!order.customer_id && order.guest_email === req.user.email);

    if (!ownsOrder && !req.user.is_admin && !req.user.isAdmin) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Access denied' });
    }

    // "paid" is the cancellation window. Once admin changes status to
    // in_build, quality_check, shipped, etc. cancellation is closed.
    if (order.status !== 'paid') {
      await client.query('ROLLBACK');

      if (['in_build', 'quality_check', 'shipped', 'delivered'].includes(order.status)) {
        return res.status(409).json({
          error: 'This order can no longer be canceled because order processing has started.',
          cancellationClosed: true,
        });
      }

      if (order.status === 'cancelled' || order.status === 'refunded') {
        return res.status(409).json({
          error: 'This order has already been canceled or refunded.',
          alreadyCancelled: true,
        });
      }

      return res.status(409).json({
        error: 'This order is not currently eligible for cancellation.',
      });
    }

    if (await require('../lib/theme-orders').workStarted(client, order.id)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'This order can no longer be canceled because your theme files are being prepared.',
        cancellationClosed: true,
      });
    }

    if(order.provider==='paypal'){
      await client.query('ROLLBACK');
      const payment={id:order.payment_id,order_id:order.id,amount:order.amount,provider:'paypal',paypal_capture_id:order.paypal_capture_id,paypal_order_id:order.paypal_order_id,status:order.payment_status};
      const response=await require('../lib/paypal-refund').issuePaypalRefund(pool,payment,{requestId:'cancel-'+order.id,amount:Math.round((Number(order.amount)-Number(order.refunded_amount||0))*100),reason:'requested_by_customer',note:'Customer cancellation before processing'},req.user.id,'paid');
      await pool.query("UPDATE orders SET status='cancelled',updated_at=NOW() WHERE id=$1 AND status='paid'",[order.id]);
      return res.json({ok:true,orderId:order.id,status:response.refund.status==='COMPLETED'?'refunded':'cancelled',refundId:response.refund.id,refundStatus:response.refund.status,message:'Cancellation and refund submitted to PayPal.'});
    }
    if (!order.stripe_payment_intent) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'No completed Stripe payment is attached to this order.',
      });
    }

    // The idempotency key protects against accidental double-refunds from
    // repeated clicks/retries for the same order.
    const refund = await stripe.refunds.create(
      {
        payment_intent: order.stripe_payment_intent,
        reason: 'requested_by_customer',
        metadata: {
          orderId: order.id,
          cancelledBy: req.user.id || req.user.email || 'customer',
        },
      },
      {
        idempotencyKey: `customer-cancel-${order.id}`,
      }
    );

    await client.query(
      `UPDATE orders
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1`,
      [order.id]
    );

    await client.query(
      `UPDATE payments
       SET refunded_amount = GREATEST(
             COALESCE(refunded_amount, 0),
             $2::numeric
           ),
           refund_reason = 'requested_by_customer',
           updated_at = NOW()
       WHERE order_id = $1`,
      [order.id, (refund.amount / 100).toFixed(2)]
    );

    await client.query(
      `INSERT INTO order_status_history
        (order_id, from_status, to_status, note, changed_by)
       VALUES ($1, 'paid', 'cancelled', $2, $3)`,
      [
        order.id,
        `Customer canceled before processing. Stripe refund ${refund.id} initiated.`,
        req.user.id || null,
      ]
    );

    await client.query('COMMIT');

    res.json({
      ok: true,
      orderId: order.id,
      status: 'cancelled',
      refundId: refund.id,
      refundStatus: refund.status,
      message: 'Order canceled. Refund initiated to the original payment method.',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Customer cancel error:', err);

    const message =
      err?.type === 'StripeInvalidRequestError'
        ? 'This payment could not be refunded automatically. Please contact support.'
        : 'Unable to cancel this order right now. Please try again or contact support.';

    res.status(500).json({ error: message });
  } finally {
    client.release();
  }
});

// GET /api/orders/:id  — single order (customer or admin)
router.get('/:id', authRequired, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, COALESCE(o.guest_email, c.email) AS customer_email,
              p.stripe_payment_intent, p.stripe_charge_id, p.receipt_url, p.status AS payment_status,
              (
                SELECT json_agg(row_to_json(item_data))
                FROM (
                  SELECT oi.id, oi.item_name, oi.item_detail, oi.unit_price, oi.quantity, oi.line_total,
                         row_to_json(wc) AS config
                  FROM order_items oi
                  LEFT JOIN wheel_configurations wc ON wc.id = oi.wheel_config_id
                  WHERE oi.order_id = o.id
                ) item_data
              ) AS items,
              (
                SELECT json_agg(row_to_json(hist_data) ORDER BY hist_data.created_at)
                FROM (
                  SELECT sh.to_status, sh.note, sh.created_at
                  FROM order_status_history sh
                  WHERE sh.order_id = o.id
                ) hist_data
              ) AS status_history
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.id = $1
       GROUP BY o.id, c.email, p.stripe_payment_intent, p.stripe_charge_id, p.receipt_url, p.status`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Order not found' });
    const order = rows[0];
    if (!req.user.isAdmin && !req.user.is_admin && (order.customer_id ? order.customer_id !== req.user.id : order.guest_email !== req.user.email)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    res.json(order);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// ── ADMIN ─────────────────────────────────────────────────────────────────

// GET /api/orders  — all orders (admin)
router.get('/', adminRequired, async (req, res) => {
  const { status, search = '' } = req.query;
  const limit=Math.min(100,Math.max(1,parseInt(req.query.limit,10)||50));
  const page=Math.max(1,parseInt(req.query.page,10)||1);
  const vals=[limit,(page-1)*limit];
  const conditions=[];
  if(status){vals.push(status);conditions.push('o.status = $'+vals.length);}
  if(search){vals.push('%'+String(search).replace(/^#/,'').slice(0,150)+'%');conditions.push('(o.id::text ILIKE $'+vals.length+' OR COALESCE(o.guest_email,c.email) ILIKE $'+vals.length+')');}
  const whereClause=conditions.length?'WHERE '+conditions.join(' AND '):'';

  try {
    const { rows } = await pool.query(
      `SELECT o.*, COALESCE(o.guest_email, c.email) AS customer_email, c.first_name, c.last_name,
              p.stripe_payment_intent, p.status AS payment_status,
              COUNT(oi.id) AS item_count
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN payments p ON p.order_id = o.id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereClause}
       GROUP BY o.id, c.email, c.first_name, c.last_name, p.stripe_payment_intent, p.status
       ORDER BY o.created_at DESC
       LIMIT $1 OFFSET $2`,
      vals
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// PATCH /api/orders/:id/status  — update order status + tracking (admin)
router.patch('/:id/status', adminRequired, async (req, res) => {
  const { status, note, tracking } = req.body;
  const validStatuses = ['pending','payment_processing','paid','in_build','quality_check','shipped','delivered','cancelled','refunded'];
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const cleanNote = sanitizeText(note, 1000);
  const cleanTrackingUrl = tracking?.url ? safeHttpUrl(tracking.url) : null;
  if (tracking?.url && !cleanTrackingUrl) return res.status(400).json({ error: 'Tracking URL must use http or https' });
  const noteTrackingNumber = extractTrackingNumber(cleanNote);
  const resolvedTracking = {
    carrier: sanitizeText(tracking?.carrier, 80) || null,
    number: sanitizeText(tracking?.number, 80) || noteTrackingNumber || null,
    url: cleanTrackingUrl,
  };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: beforeRows } = await client.query(
      `SELECT status FROM orders WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );
    if (!beforeRows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    const previousStatus = beforeRows[0].status;
    if (status === 'refunded' && previousStatus !== 'refunded') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Issue a refund from the Payment center. Refund status is confirmed by the provider.' });
    }

    let updateQuery, updateVals;
    if (resolvedTracking.number || resolvedTracking.carrier || resolvedTracking.url) {
      updateQuery = `UPDATE orders
                     SET status=$1,
                         updated_at=NOW(),
                         tracking_carrier=COALESCE($3, tracking_carrier),
                         tracking_number=COALESCE($4, tracking_number),
                         tracking_url=COALESCE($5, tracking_url)
                     WHERE id=$2
                     RETURNING *`;
      updateVals = [
        status,
        req.params.id,
        resolvedTracking.carrier,
        resolvedTracking.number,
        resolvedTracking.url,
      ];
    } else {
      updateQuery = `UPDATE orders SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *`;
      updateVals  = [status, req.params.id];
    }
    const { rows } = await client.query(updateQuery, updateVals);
    if (!rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Order not found' }); }
    await client.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by) VALUES ($1,$2,$3,$4,$5)`,
      [req.params.id, previousStatus, status, cleanNote || null, req.user.id]
    );
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to update order status' });
  } finally {
    client.release();
  }
});

module.exports = router;
