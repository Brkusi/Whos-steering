const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const orderDetails = require('../routes/order-details');

test('order corrections require an admin and persist before notifying the corrected recipient', async t => {
  const orderId = '12345678-1234-4234-8234-123456789012';
  const itemId = '23456789-1234-4234-8234-123456789012';
  const configId = '34567890-1234-4234-8234-123456789012';
  let revision = '2026-11-27T10:00:00.000Z';
  let order = { id: orderId, status: 'in_build', updated_at: revision, guest_email: 'old@example.com' };
  const item = {
    id: itemId,
    wheel_config_id: configId,
    item_name: 'BMW Custom Wheel',
    config: { brand: 'BMW', vehicle_year: '2019', config_json: {} },
  };
  const statements = [];
  const messages = [];
  t.mock.method(pool, 'connect', async () => ({
    release() {},
    async query(sql, values) {
      statements.push([sql, values]);
      if (sql.includes('FROM orders o')) return { rows: [{ ...order }] };
      if (sql.includes('FROM order_items oi')) return { rows: [structuredClone(item)] };
      if (sql.startsWith('UPDATE orders SET guest_email')) order.guest_email = values[1];
      if (sql.startsWith('UPDATE wheel_configurations')) {
        item.config.vehicle_year = values[1];
        item.config.config_json = values[2];
      }
      if (sql.startsWith('UPDATE orders SET updated_at')) {
        revision = '2026-11-27T10:01:00.000Z';
        order.updated_at = revision;
        return { rows: [{ updated_at: revision }] };
      }
      return { rows: [] };
    },
  }));
  const realFetch = global.fetch;
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(statements.at(-1)[0], 'COMMIT');
    messages.push({ ...JSON.parse(options.body), key: options.headers['Idempotency-Key'] });
    return messages.length === 1
      ? new Response('{}', { status: 503 })
      : Response.json({ id: 'mock-message-id' });
  });
  const env = { JWT_SECRET: process.env.JWT_SECRET, RESEND_API_KEY: process.env.RESEND_API_KEY };
  process.env.JWT_SECRET = 'order-details-unit-test';
  process.env.RESEND_API_KEY = 'fake-key';
  t.after(() => {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const server = express().use(express.json()).use(orderDetails).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const patch = (body, isAdmin) => realFetch(`${base}/${orderId}/details`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt.sign({ id: orderId, isAdmin }, process.env.JWT_SECRET)}`,
    },
    body: JSON.stringify(body),
  });
  const edit = {
    revision,
    contact: { guest_email: 'Corrected@Example.com' },
    items: [{ id: itemId, config: { vehicleYear: '2020', stitchColor: '#CC2200', customNotes: 'Black & gold' } }],
  };
  assert.equal((await patch(edit, false)).status, 403);
  assert.equal(statements.length, 0);
  assert.equal((await patch({ ...edit, items: [{ id: orderId, config: {} }] }, true)).status, 400);
  assert.equal(statements.at(-1)[0], 'ROLLBACK');
  const saved = await (await patch(edit, true)).json();
  assert.equal(saved.revision, revision);
  assert.equal(saved.email, 'failed');
  assert.ok(saved.notificationToken);
  assert.throws(() => jwt.verify(saved.notificationToken, process.env.JWT_SECRET));
  assert.equal(order.guest_email, 'corrected@example.com');
  assert.equal(item.config.vehicle_year, '2020');
  assert.equal(item.config.config_json.vehicleYear, '2020');
  assert.equal(item.config.config_json.customNotes, 'Black & gold');
  assert.equal((await patch(edit, true)).status, 409);
  assert.equal((await (await patch({ revision, contact: {}, items: [] }, true)).json()).email, 'unchanged');
  const retried = await (await patch({ revision, contact: {}, items: [], notificationToken: saved.notificationToken }, true)).json();
  assert.equal(retried.email, 'sent');
  assert.deepEqual(messages[0], messages[1]);
  assert.deepEqual(messages[1].to, ['corrected@example.com']);
  assert.equal(messages[1].subject, 'Your build has been updated');
  assert.match(messages[1].html, /2020/);
  assert.match(messages[1].html, /What changed/);
  assert.match(messages[1].html, /Order email updated/);
  assert.match(messages[1].html, /Vehicle year: 2020/);
  assert.match(messages[1].html, /Stitch color: Red/);
  assert.doesNotMatch(messages[1].html, /#CC2200|Custom config/i);
  assert.match(messages[1].html, /Black &amp; gold/);
  assert.doesNotMatch(messages[1].html, /old@example.com/);

  const sample = await realFetch(`${base}/admin/build-update-email/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt.sign({ id: orderId, isAdmin: true }, process.env.JWT_SECRET)}`,
    },
    body: JSON.stringify({ email: 'sample@example.com' }),
  });
  assert.equal(sample.status, 200);
  assert.deepEqual(messages[2].to, ['sample@example.com']);
  assert.match(messages[2].html, /DEMO-001/);
  assert.doesNotMatch(messages[2].html, /Black &amp; gold/);
});
