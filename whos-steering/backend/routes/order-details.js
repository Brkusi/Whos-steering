const { createHash } = require('node:crypto');
const router = require('express').Router();
const pool = require('../db/pool');
const { adminRequired } = require('../middleware/auth');
const { sendEmail } = require('../lib/mail');
const { buildUpdateEmail, sendBuildUpdateTest } = require('../lib/build-update-email');
const { sanitizeText } = require('../lib/security');
const { contact, configuration } = require('../../frontend/src/lib/orderEditFields.json');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const invalid = message => Object.assign(new Error(message), { status: 400 });
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const requiredColumns = new Set(['vehicle_year', 'vehicle_model', 'wheel_style', 'paddle_shifters', 'top_bottom_mat', 'side_mat', 'stripe_mode']);
const configValue = (config, key, column) => config.config_json?.[key] ?? config[column];

function readChanges(body) {
  const { revision, contact: requestedContact, items, retryEmail } = body || {};
  if (typeof revision !== 'string' || !Number.isFinite(Date.parse(revision)) || !isObject(requestedContact) || !Array.isArray(items)) {
    throw invalid('Invalid order details.');
  }
  const contactChanges = Object.fromEntries(Object.entries(requestedContact).map(([key, value]) => {
    if (!Object.hasOwn(contact, key) || typeof value !== 'string') throw invalid('Invalid contact field.');
    const clean = sanitizeText(value, key === 'guest_email' ? 254 : 200);
    if (key === 'guest_email' && !emailPattern.test(clean)) throw invalid('Enter a valid order email.');
    return [key, key === 'guest_email' ? clean.toLowerCase() : clean];
  }));
  const ids = new Set();
  const itemChanges = items.map(item => {
    if (!isObject(item) || typeof item.id !== 'string' || !uuid.test(item.id) || ids.has(item.id) || !isObject(item.config)) {
      throw invalid('Invalid build item.');
    }
    ids.add(item.id);
    const config = Object.fromEntries(Object.entries(item.config).map(([key, value]) => {
      if (!Object.hasOwn(configuration, key)) throw invalid('Invalid build field.');
      const [label, column, boolean] = configuration[key];
      if (typeof value !== (boolean ? 'boolean' : 'string')) throw invalid(`Invalid value for ${label}.`);
      const clean = boolean ? value : sanitizeText(value, key === 'customNotes' ? 1500 : 150);
      if (requiredColumns.has(column) && !clean && !['vehicle_year', 'vehicle_model'].includes(column)) {
        throw invalid(`${label} is required.`);
      }
      return [key, clean];
    }));
    const fields = {};
    for (const [key, limit] of [['item_name', 180], ['item_detail', 1500]]) {
      if (!Object.hasOwn(item, key)) continue;
      if (typeof item[key] !== 'string') throw invalid('Invalid build description.');
      fields[key] = sanitizeText(item[key], limit);
    }
    if (fields.item_name === '') throw invalid('Build name is required.');
    return { id: item.id, fields, config };
  });
  return { revision, contactChanges, itemChanges, retryEmail: retryEmail === true };
}

// All callers construct changes from the fixed field lists above.
async function updateRow(client, table, id, changes) {
  const entries = Object.entries(changes);
  if (!entries.length) return;
  const assignments = entries.map(([field], index) => `${field}=$${index + 2}`);
  await client.query(`UPDATE ${table} SET ${assignments.join(', ')} WHERE id=$1`, [id, ...entries.map(([, value]) => value)]);
}

function emailBuild(item) {
  const fields = item.config ? Object.entries(configuration).flatMap(([key, [label, column]]) => {
    const value = configValue(item.config, key, column);
    if (typeof value === 'boolean') return [[label, value ? 'Yes' : 'No']];
    return typeof value === 'string' && value ? [[label, value]] : [];
  }) : [];
  return { name: item.item_name, detail: item.item_detail, fields };
}

router.post('/admin/build-update-email/test', adminRequired, async (req, res) => {
  const to = sanitizeText(req.body?.email, 254);
  if (!emailPattern.test(to)) return res.status(400).json({ error: 'Enter a valid test email.' });
  try {
    res.json({ messageId: await sendBuildUpdateTest(to) });
  } catch (err) {
    console.error('Build update test email failed:', err.message);
    res.status(502).json({ error: 'The email service did not accept the test message.' });
  }
});

router.patch('/:id/details', adminRequired, async (req, res) => {
  let change;
  try {
    if (!uuid.test(req.params.id)) throw invalid('Invalid order number.');
    change = readChanges(req.body);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  let client;
  let order;
  let items;
  let changed = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT o.*, c.email AS account_email FROM orders o
       LEFT JOIN customers c ON c.id=o.customer_id WHERE o.id=$1 FOR UPDATE OF o`, [req.params.id]
    );
    order = result.rows[0];
    if (!order) throw Object.assign(new Error('Order not found.'), { status: 404 });
    if (new Date(order.updated_at).toISOString() !== new Date(change.revision).toISOString()) {
      throw Object.assign(new Error('This order changed while you were editing. Reopen it and try again.'), { status: 409 });
    }
    const itemResult = await client.query(
      `SELECT oi.*, row_to_json(wc) AS config FROM order_items oi
       LEFT JOIN wheel_configurations wc ON wc.id=oi.wheel_config_id
       WHERE oi.order_id=$1 ORDER BY oi.id FOR UPDATE OF oi`, [order.id]
    );
    items = itemResult.rows;
    const contactUpdates = Object.fromEntries(Object.entries(change.contactChanges)
      .filter(([key, value]) => value !== ((key === 'guest_email' ? order.guest_email || order.account_email : order[key]) ?? '')));
    const recipient = contactUpdates.guest_email || order.guest_email || order.account_email;
    if (!recipient || !emailPattern.test(recipient)) throw invalid('Enter a valid order email before saving.');

    changed = Object.keys(contactUpdates).length > 0;
    for (const edit of change.itemChanges) {
      const item = items.find(row => row.id === edit.id);
      if (!item) throw invalid('A build item does not belong to this order.');
      const fields = Object.fromEntries(Object.entries(edit.fields).filter(([key, value]) => value !== (item[key] ?? '')));
      const configEdits = Object.entries(edit.config);
      if (configEdits.length && !item.config) throw invalid('This item has no saved wheel configuration.');
      const snapshot = { ...item.config?.config_json };
      const configUpdates = {};
      let snapshotChanged = false;
      for (const [key, value] of configEdits) {
        const [, column] = configuration[key];
        if (value === (configValue(item.config, key, column) ?? '')) continue;
        // Legacy builds still read their original column-backed configuration.
        snapshot[key] = value;
        if (Object.keys(item.config.config_json || {}).length || !column) snapshotChanged = true;
        if (column) configUpdates[column] = requiredColumns.has(column) || typeof value === 'boolean' ? value : value || null;
      }
      if (snapshotChanged) {
        if (!Object.keys(item.config.config_json || {}).length) {
          for (const [key, [, column]] of Object.entries(configuration)) {
            if (column && item.config[column] != null && !Object.hasOwn(snapshot, key)) snapshot[key] = item.config[column];
          }
          snapshot.brand = item.config.brand;
        }
        configUpdates.config_json = snapshot;
      }
      await updateRow(client, 'order_items', item.id, fields);
      if (!item.wheel_config_id && Object.keys(fields).length) {
        await client.query(
          'UPDATE custom_orders SET title=COALESCE($2,title), description=COALESCE($3,description) WHERE order_id=$1',
          [order.id, fields.item_name ?? null, fields.item_detail ?? null]
        );
      }
      await updateRow(client, 'wheel_configurations', item.wheel_config_id, configUpdates);
      Object.assign(item, fields);
      if (item.config) Object.assign(item.config, configUpdates);
      changed ||= Boolean(Object.keys(fields).length || Object.keys(configUpdates).length);
    }

    if (changed) {
      await updateRow(client, 'orders', order.id, contactUpdates);
      const { rows } = await client.query('UPDATE orders SET updated_at=clock_timestamp() WHERE id=$1 RETURNING updated_at', [order.id]);
      order.updated_at = rows[0].updated_at;
      await client.query(
        'INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by) VALUES ($1,$2,$2,$3,$4)',
        [order.id, order.status, 'Client or build details corrected.', req.user.id]
      );
    }
    order.recipient = recipient;
    await client.query('COMMIT');
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (!err.status) console.error('Order details update failed:', err);
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Could not update order details.' });
  } finally {
    client?.release();
  }

  const revision = new Date(order.updated_at).toISOString();
  if (!changed && !change.retryEmail) return res.json({ revision, email: 'unchanged' });
  const message = buildUpdateEmail({ orderNumber: order.id.slice(0, 8).toUpperCase(), builds: items.map(emailBuild) });
  const idempotencyKey = 'build-update-' + createHash('sha256').update(`${order.id}:${revision}`).digest('hex');
  try {
    await sendEmail({ to: order.recipient, ...message, idempotencyKey });
    res.json({ revision, email: 'sent' });
  } catch (err) {
    console.error('Build update email failed:', err.message);
    res.json({ revision, email: 'failed' });
  }
});

module.exports = router;
