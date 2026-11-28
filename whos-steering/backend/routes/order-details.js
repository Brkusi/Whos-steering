const jwt = require('jsonwebtoken');
const { createHash, createHmac } = require('node:crypto');
const router = require('express').Router();
const pool = require('../db/pool');
const { adminRequired } = require('../middleware/auth');
const { sendEmail } = require('../lib/mail');
const { buildUpdateEmail, sendBuildUpdateTest } = require('../lib/build-update-email');
const { sanitizeText } = require('../lib/security');
const { contact, configuration } = require('../../frontend/src/lib/orderEditFields.json');
const { savedBuildValue, orderBuildLabel, buildValues, colorOverrides } = require('../../frontend/src/lib/orderBuildDisplay');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const invalid = message => Object.assign(new Error(message), { status: 400 });
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const requiredColumns = new Set(['vehicle_year', 'vehicle_model', 'wheel_style', 'paddle_shifters', 'top_bottom_mat', 'side_mat', 'stripe_mode']);
const retryKey = () => createHmac('sha256', process.env.JWT_SECRET).update('order-edit-retry').digest();
const overrideFields = Object.entries(colorOverrides);
function customerBuildField(key, build) {
  return overrideFields.find(([option, override]) => override === key && build[option])?.[0] ||
    overrideFields.find(([, override]) => override === key)?.[0] || key;
}

const brands = new Set(['BMW','AUDI','INFINITI','MERCEDES','TOYOTA','PORSCHE','DODGE_SRT']);

function readChanges(body) {
  const { revision, contact: requestedContact, items, notificationToken } = body || {};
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
      if (key === 'brand' && !brands.has(clean)) throw invalid('Choose a supported vehicle make.');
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
  return { revision, contactChanges, itemChanges, notificationToken };
}

// All callers construct changes from the fixed field lists above.
async function updateRow(client, table, id, changes) {
  const entries = Object.entries(changes);
  if (!entries.length) return;
  const assignments = entries.map(([field], index) => `${field}=$${index + 2}`);
  await client.query(`UPDATE ${table} SET ${assignments.join(', ')} WHERE id=$1`, [id, ...entries.map(([, value]) => value)]);
}

function emailBuild(item) {
  const build = buildValues(item.config);
  const fields = item.config ? Object.entries(configuration).flatMap(([key, [label]]) => {
    if (build[colorOverrides[key]]) return [];
    const value = orderBuildLabel(key, build[key], build);
    return value ? [[configuration[customerBuildField(key, build)]?.[0] || label, value]] : [];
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
  let changes = [];
  let retry;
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
    if (change.notificationToken) {
      try {
        retry = jwt.verify(change.notificationToken, retryKey(), { algorithms: ['HS256'] });
        if (retry.scope !== 'build-update-retry' || retry.orderId !== order.id || retry.revision !== new Date(order.updated_at).toISOString()) throw new Error();
      } catch {
        throw invalid('This email retry has expired. Reopen the order before making further corrections.');
      }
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

    changes = Object.keys(contactUpdates).map(key => ({ label: contact[key] }));
    changed = changes.length > 0;
    for (const edit of change.itemChanges) {
      const item = items.find(row => row.id === edit.id);
      if (!item) throw invalid('A build item does not belong to this order.');
      const fields = Object.fromEntries(Object.entries(edit.fields).filter(([key, value]) => value !== (item[key] ?? '')));
      const configEdits = Object.entries(edit.config);
      if (configEdits.length && !item.config) throw invalid('This item has no saved wheel configuration.');
      const snapshot = { ...item.config?.config_json };
      const configUpdates = {};
      let snapshotChanged = false;
      const editedOptions = {};
      for (const [key, value] of configEdits) {
        const [, column] = configuration[key];
        if (value === (savedBuildValue(item.config, key) ?? '')) continue;
        editedOptions[key] = value;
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
      if (Object.keys(fields).length || Object.keys(configUpdates).length) {
        changed = true;
        const build = buildValues(item.config);
        const updatedFields = Object.entries(editedOptions).flatMap(([key, value]) => {
          if (build[colorOverrides[key]]) return [];
          const field = customerBuildField(key, build);
          if (!value && field !== key && Object.hasOwn(editedOptions, field) && editedOptions[field]) return [];
          const display = value ? orderBuildLabel(key, value, build) : orderBuildLabel(field, field === key ? value : build[field], build);
          return [{ label: configuration[field][0], value: display || 'Removed' }];
        });
        if (Object.hasOwn(fields, 'item_name')) updatedFields.unshift({ label: 'Build name', value: fields.item_name });
        if (Object.hasOwn(fields, 'item_detail')) updatedFields.push({ label: 'Description', value: fields.item_detail || 'Removed' });
        changes.push({ build: item.item_name, fields: updatedFields });
      }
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
  if (!changed && !retry) return res.json({ revision, email: 'unchanged' });
  if (!changed) changes = retry.changes;
  const message = buildUpdateEmail({ orderNumber: order.id.slice(0, 8).toUpperCase(), builds: items.map(emailBuild), changes });
  const idempotencyKey = 'build-update-' + createHash('sha256').update(`${order.id}:${revision}`).digest('hex');
  try {
    await sendEmail({ to: order.recipient, ...message, idempotencyKey });
    res.json({ revision, email: 'sent' });
  } catch (err) {
    console.error('Build update email failed:', err.message);
    const notificationToken = jwt.sign({ scope: 'build-update-retry', orderId: order.id, revision, changes }, retryKey(), { expiresIn: '1h' });
    res.json({ revision, email: 'failed', notificationToken });
  }
});

module.exports = router;
