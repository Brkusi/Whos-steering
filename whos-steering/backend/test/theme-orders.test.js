const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { normalizeVin, isAudiVin, vinNeedsSecondLook } = require('../../frontend/src/lib/vin');
const { checkPackage, checkRestoreCard } = require('../lib/theme-package');

// Made-up VINs. The second has a check digit that does not fit.
const VIN = 'WAUZZZ4G1DN000001';
const OTHER_VIN = 'WUAZZZ4G2EN000002';

function zip(files, { method = 8 } = {}) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const body = method === 8 ? zlib.deflateRawSync(content) : Buffer.from(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(zlib.crc32(content), 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), body);
    directory.push(central, Buffer.from(name));
    offset += 30 + name.length + body.length;
  }
  const list = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, end]);
}
function pack(order) {
  const head = Buffer.from(`order=${order}\nsalt=00\n`);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(head.length);
  return Buffer.concat([Buffer.from('WSPACK02'), length, head, require('node:crypto').randomBytes(200000)]);
}
const orderZip = (order, prefix = '', extra = {}, settings) =>
  zip({ [`${prefix}run.sh`]: 'x', [`${prefix}ws.pub`]: 'x', [`${prefix}themes.wspack`]: pack(order), ...extra }, settings);
const restoreZip = (prefix = '', extra = {}) => zip({ [`${prefix}run.sh`]: 'x', [`${prefix}copie_scr.sh`]: 'x', [`${prefix}restart/go-on.sh`]: 'x', ...extra });
const asFile = buffer => ({ size: buffer.length, read: async (start, length) => buffer.subarray(start, start + length) });

test('VIN rule accepts Audi VINs only and treats the check digit as a hint', () => {
  assert.equal(normalizeVin(' wauzzz4g1-dn 000001 '), VIN);
  assert.equal(isAudiVin(VIN), true);
  for (const bad of ['WAUZZZ4G1DN00001', 'WAUZZZ4G1DN00000A', 'WAUZZZ4G1DI000001', 'WBAZZZ4G1DN000001', '']) assert.equal(isAudiVin(bad), false);
  const fitting = [...'0123456789X'].map(digit => `WAU2GAFC${digit}DN000001`).filter(vin => !vinNeedsSecondLook(vin));
  assert.equal(fitting.length, 1);
  assert.equal(vinNeedsSecondLook('WAUZZZ4GZDN000001'), false);
});

test('package check accepts only the finished package of this order', async () => {
  await checkPackage(asFile(orderZip('WS-1001-1')), 'WS-1001-1');
  await checkPackage(asFile(orderZip('WS-1001-1', '', {}, { method: 0 })), 'WS-1001-1');
  await assert.rejects(checkPackage(asFile(orderZip('WS-1002-1')), 'WS-1001-1'), /made for order WS-1002-1/);
  await assert.rejects(checkPackage(asFile(orderZip('WS-1001-1', 'folder/')), 'WS-1001-1'), /inside a folder/);
  await assert.rejects(checkPackage(asFile(orderZip('WS-1001-1', '', { 'master.pem': 'x' })), 'WS-1001-1'), /master key/);
  await assert.rejects(checkPackage(asFile(zip({ 'manifest.txt': 'x' })), 'WS-1001-1'), /not a finished order package/);
  await assert.rejects(checkPackage(asFile(Buffer.from('not a zip')), 'WS-1001-1'), /not a complete zip/);
});

// Needs an empty throwaway PostgreSQL database.
test('the restore card check refuses theme packages and folders', async () => {
  await checkRestoreCard(asFile(restoreZip()));
  await assert.rejects(checkRestoreCard(asFile(orderZip('WS-1001-1'))), /theme package/);
  await assert.rejects(checkRestoreCard(asFile(restoreZip('', { 'themes.wspack': 'x' }))), /theme package/);
  await assert.rejects(checkRestoreCard(asFile(restoreZip('card/'))), /inside a folder/);
  await assert.rejects(checkRestoreCard(asFile(zip({ 'run.sh': 'x' }))), /not the restore card/);
});

test('theme orders from checkout to download', { skip: !process.env.TEST_DATABASE_URL && 'TEST_DATABASE_URL is not set' }, async t => {
  Object.assign(process.env, {
    DATABASE_URL: process.env.TEST_DATABASE_URL, JWT_SECRET: 'test', PORT: '3987', RENDER: 'true', RESEND_API_KEY: 're_test', FRONTEND_URL: 'http://localhost:3000',
    STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test', PAYPAL_ENABLED: 'true', PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'x', PAYPAL_WEBHOOK_ID: 'x',
    SUPABASE_URL: 'http://localhost:1', SUPABASE_SERVICE_KEY: 'x',
  });
  delete process.env.NODE_ENV;
  const fs = require('node:fs');
  const path = require('node:path');
  const stub = (name, exports) => { require.cache[require.resolve(name)] = { id: name, loaded: true, exports }; };

  const files = new Map();
  let lastLink;
  stub('../lib/theme-storage', {
    readiness: async () => [{ label: 'Private file storage', ready: true }],
    newPath: (extension, folder = '') => `${folder}${require('node:crypto').randomUUID()}.${extension}`,
    uploadUrl: async name => `https://storage.test/upload/${name}`,
    downloadUrl: async (name, seconds, filename) => (lastLink = { name, seconds, filename }, `https://storage.test/${name}`),
    remove: async name => { files.delete(name); },
    openFile: async name => asFile(files.get(name)),
  });
  const realStripe = require('stripe');
  const intents = new Map();
  let refunds = 0;
  stub('stripe', () => ({
    webhooks: realStripe('sk_test_x').webhooks,
    paymentIntents: {
      create: async args => {
        const intent = { id: `pi_${intents.size + 1}`, client_secret: 'secret', status: 'requires_payment_method', ...args };
        intents.set(intent.id, intent);
        return intent;
      },
      retrieve: async id => intents.get(id),
      cancel: async id => Object.assign(intents.get(id), { status: 'canceled' }),
    },
    refunds: { create: async () => ({ id: `re_${++refunds}`, amount: 1, status: 'succeeded' }) },
  }));

  const emails = [];
  const paypalOrders = new Map();
  let paypalSignature = 'SUCCESS';
  const realFetch = global.fetch;
  global.fetch = async (url, init = {}) => {
    const target = String(url);
    const answer = body => new Response(JSON.stringify(body), { status: 200 });
    if (target.includes('api.resend.com')) {
      if (!emails.some(mail => mail.key === init.headers['Idempotency-Key'])) emails.push({ key: init.headers['Idempotency-Key'], ...JSON.parse(init.body) });
      return answer({ id: 'mail' });
    }
    if (!target.includes('paypal.com')) return realFetch(url, init);
    if (target.endsWith('/token')) return answer({ access_token: 'x' });
    if (target.includes('verify-webhook-signature')) return answer({ verification_status: paypalSignature });
    if (init.method === 'POST') {
      const order = { id: `PP${paypalOrders.size + 1}`, status: 'CREATED', ...JSON.parse(init.body), links: [{ rel: 'payer-action', href: 'https://paypal.test' }] };
      paypalOrders.set(order.id, order);
      return answer(order);
    }
    return answer(paypalOrders.get(target.split('/').pop()));
  };

  const pool = require('../db/pool');
  const migration = name => fs.readFileSync(path.join(__dirname, '../db', name), 'utf8');
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await pool.query(migration('schema.sql'));
  await pool.query(migration('migrations/2026-09-07_payment_center.sql'));
  const logged = [];
  t.mock.method(console, 'error', (...args) => logged.push(args.map(String).join(' ')));
  const server = require('../server');
  const themes = require('../lib/theme-orders');
  await themes.initialize();
  await require('../lib/sales').initialize();
  t.after(async () => {
    global.fetch = realFetch;
    server.close();
    server.closeAllConnections();
    setTimeout(() => pool.end(), 100);
  });

  const jwt = require('jsonwebtoken');
  async function person(email, isAdmin = false) {
    const { rows: [row] } = await pool.query('INSERT INTO customers(email,is_admin) VALUES($1,$2) RETURNING id', [email, isAdmin]);
    return jwt.sign({ id: row.id, email, isAdmin }, 'test');
  }
  const buyer = await person('buyer@example.com');
  const stranger = await person('stranger@example.com');
  const admin = await person('admin@example.com', true);
  const { rows: [exAdmin] } = await pool.query("INSERT INTO customers(email) VALUES('former@example.com') RETURNING id");
  const formerAdmin = jwt.sign({ id: exAdmin.id, isAdmin: true }, 'test');

  // Each call comes from its own address, so the checkout limit per address doesn't stop this long test.
  let calls = 0;
  async function call(method, url, token, body, headers = {}) {
    calls += 1;
    const response = await fetch(`http://localhost:3987${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.${calls >> 8}.${calls & 255}`, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: typeof body === 'string' ? body : body && JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const PICK = { productType: 'mmi-theme', tier: 'gold', car: 'a6', color: 'Mythos Black', optics: 'Black optics', factorySoftware: true };
  const line = (changes = {}) => ({
    name: 'Theme', price: 79.99, quantity: 1, config: { ...PICK },
    vin: VIN, vinRepeat: VIN, vinConfirmed: true, ...changes,
  });
  const checkout = (token, cartItems, extra = {}) => call('POST', '/api/checkout/create-intent', token, { cartItems, customer: { email: 'typed@example.com' }, ...extra });
  async function webhook(intentId, changes = {}) {
    const intent = intents.get(intentId);
    const payload = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { ...intent, status: 'succeeded', latest_charge: 'ch', amount_received: intent.amount, ...changes } } });
    return call('POST', '/api/checkout/webhook', null, payload, { 'stripe-signature': realStripe('sk_test_x').webhooks.generateTestHeaderString({ payload, secret: 'whsec_test' }) });
  }
  const mine = async (token = buyer) => (await call('GET', '/api/theme-orders/my', token)).body;
  const act = (id, action, body, token = admin) => call('POST', `/api/theme-orders/admin/${id}/${action}`, token, body || {});
  const flushEmails = async () => { while (await themes.deliverNext()); };
  async function buy(...lines) {
    const result = await checkout(buyer, lines.length ? lines : [line()]);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal((await webhook(`pi_${intents.size}`)).status, 200);
    return (await mine()).filter(item => item.orderId === result.body.orderId);
  }
  async function deliver(item, content = orderZip(item.orderNumber)) {
    const upload = await act(item.id, 'upload');
    assert.equal(upload.status, 200, JSON.stringify(upload.body));
    files.set(upload.body.url.split('/').pop(), content);
    const check = await act(item.id, 'upload/check');
    return check.status === 200 ? act(item.id, 'confirm', { vinLast4: item.vinLast4 }) : check;
  }

  await t.test('sales stay closed until everything is filled in', async () => {
    assert.deepEqual((await call('GET', '/api/theme-orders/offer')).body, { open: false });
    assert.equal((await checkout(buyer, [line()])).status, 409);
    const incomplete = await call('PUT', '/api/theme-orders/admin/settings', admin, { salesOpen: true });
    assert.equal(incomplete.status, 409);
    assert.match(incomplete.body.error, /Refund rule.*Restore card file/);
    const restore = action => call('POST', `/api/theme-orders/admin/restore-file${action}`, admin);
    assert.equal((await restore('/check')).status, 409);
    assert.equal((await call('POST', '/api/theme-orders/admin/restore-file', buyer)).status, 403);
    const uploaded = async content => { files.set((await restore('')).body.url.replace('https://storage.test/upload/', ''), content); return restore('/check'); };
    assert.equal((await uploaded(orderZip('WS-1-1'))).status, 400);
    assert.equal((await uploaded(restoreZip())).body.restoreFile, true);
    assert.equal((await uploaded(restoreZip())).status, 200);
    assert.equal([...files.keys()].filter(name => name.startsWith('restore/')).length, 1);
    const open = await call('PUT', '/api/theme-orders/admin/settings', admin, { salesOpen: true, refundText: 'r', softwareText: 's' });
    assert.equal(open.status, 200);
    assert.equal((await call('GET', '/api/theme-orders/offer')).body.open, true);
  });

  await t.test('the server refuses bad VINs, guests, old prices and unknown cars', async () => {
    assert.equal((await checkout(null, [line()])).status, 401);
    for (const bad of [{ vin: 'WAU123', vinRepeat: 'WAU123' }, { vinRepeat: OTHER_VIN }, { vinConfirmed: false }, { vin: undefined }, { quantity: 2 },
      { config: { ...PICK, car: 'q7' } }, { config: { ...PICK, tier: 'free' } }, { config: { ...PICK, factorySoftware: false } }]) {
      assert.equal((await checkout(buyer, [line(bad)])).status, 400);
    }
    assert.equal((await checkout(buyer, [line({ price: 1 })])).status, 409);
    assert.equal(intents.size, 0);
  });

  await t.test('the VIN stays out of payment data, order data, saved carts and logs', async () => {
    process.env.SALES_POSTAL_ADDRESS = 'x';
    await checkout(buyer, [line()], { recoveryConsent: true });
    await call('POST', '/api/checkout/create-intent', buyer, `{"vin":"${VIN}",`);
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.doesNotMatch(JSON.stringify([...intents.values()]), new RegExp(VIN));
    const { rows } = await pool.query("SELECT payload::text FROM sales_leads WHERE kind='checkout'");
    assert.equal(rows.length, 1);
    assert.doesNotMatch(rows[0].payload, new RegExp(VIN));
    assert.doesNotMatch(logged.join('\n'), new RegExp(VIN));
    delete process.env.SALES_POSTAL_ADDRESS;
    assert.deepEqual(await mine(), []);
  });

  await t.test('only a matching, signed Stripe message marks the order paid, and only once', async () => {
    const { body: { orderId } } = await checkout(buyer, [line()]);
    const intentId = `pi_${intents.size}`;
    const status = async () => (await pool.query('SELECT status FROM orders WHERE id=$1', [orderId])).rows[0].status;
    const forged = await call('POST', '/api/checkout/webhook', null, '{}', { 'stripe-signature': 't=1,v1=00' });
    assert.equal(forged.status, 400);
    await webhook(intentId, { amount_received: 100 });
    await webhook(intentId, { currency: 'eur' });
    assert.equal(await status(), 'pending');
    await webhook(intentId);
    await webhook(intentId);
    assert.equal(await status(), 'paid');
    const history = await pool.query("SELECT 1 FROM order_status_history WHERE order_id=$1 AND to_status='paid'", [orderId]);
    assert.equal(history.rowCount, 1);
    emails.length = 0;
    await flushEmails();
    await webhook(intentId);
    await flushEmails();
    assert.equal(emails.length, 1);
    assert.deepEqual(emails[0].to, ['buyer@example.com']);
    assert.match(emails[0].html, /VIN ending 0001/);
    assert.match(emails[0].html, /up to 12 hours after your payment, but it is typically quick/);
    assert.match(emails[0].html, /install\?car=\w[\w-]*&amp;video=windows#video">Windows<\/a>, <a[^>]*video=mac#video">Mac<.*video=iphone#video">iPhone<.*video=android#video">Android</);
    assert.doesNotMatch(emails[0].html, /video=card/);
    assert.doesNotMatch(emails[0].html, new RegExp(VIN));
  });

  await t.test('PayPal: signed message, right amount, no shipping address, once', async () => {
    const { status, body } = await checkout(buyer, [line()], { provider: 'paypal' });
    assert.equal(status, 200, JSON.stringify(body));
    const paypalOrder = [...paypalOrders.values()].at(-1);
    assert.equal(paypalOrder.payment_source.paypal.experience_context.shipping_preference, 'NO_SHIPPING');
    assert.doesNotMatch(JSON.stringify(paypalOrder), new RegExp(VIN));
    const headers = Object.fromEntries(['auth-algo', 'cert-url', 'transmission-id', 'transmission-sig', 'transmission-time'].map(name => [`paypal-${name}`, 'x']));
    const message = { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { supplementary_data: { related_ids: { order_id: paypalOrder.id } } } };
    const send = () => call('POST', '/api/paypal/webhook', null, message, headers);
    const status2 = async () => (await pool.query('SELECT status FROM orders WHERE id=$1', [body.orderId])).rows[0].status;
    const capture = value => { paypalOrder.purchase_units[0].payments = { captures: [{ id: 'cap', status: 'COMPLETED', amount: { currency_code: 'USD', value } }] }; };
    capture('1.00');
    assert.equal((await send()).status, 500);
    capture('79.99');
    paypalSignature = 'FAILURE';
    assert.equal((await send()).status, 400);
    assert.equal(await status2(), 'pending');
    paypalSignature = 'SUCCESS';
    await send();
    await send();
    assert.equal(await status2(), 'paid');
    assert.equal((await pool.query("SELECT 1 FROM order_status_history WHERE order_id=$1 AND to_status='paid'", [body.orderId])).rowCount, 1);
  });

  await t.test('two cars get two order numbers and two VINs', async () => {
    const lines = await buy(line(), line({ vin: OTHER_VIN, vinRepeat: OTHER_VIN, config: { ...PICK, car: 's8-plus', color: 'Daytona Gray' } }));
    assert.deepEqual(lines.map(item => item.vinLast4), ['0001', '0002']);
    assert.match(lines[0].orderNumber, /^WS-\d+-1$/);
    assert.equal(lines[1].orderNumber, lines[0].orderNumber.replace(/1$/, '2'));
  });

  await t.test('admin pages are closed to everyone but a current admin', async () => {
    const [item] = await buy();
    for (const token of [null, buyer, formerAdmin]) {
      for (const [method, url] of [['GET', 'orders'], ['GET', 'settings'], ['PUT', 'settings'], ['POST', `${item.id}/upload`], ['POST', `${item.id}/confirm`]]) {
        const result = await call(method, `/api/theme-orders/admin/${url}`, token, method === 'GET' ? undefined : {});
        assert.ok([401, 403].includes(result.status), `${method} ${url} ${result.status}`);
      }
    }
    const { body } = await call('GET', '/api/theme-orders/admin/orders', admin);
    assert.equal(body.find(row => row.id === item.id).vin, VIN);
    assert.equal(body[0].carZip, 'A6 (C7, 2012-2015) - Mythos Black - Black optics.zip');
    assert.doesNotMatch(JSON.stringify(await mine()), new RegExp(VIN));
    assert.doesNotMatch(JSON.stringify((await call('GET', `/api/orders/${item.orderId}`, buyer)).body), new RegExp(VIN));
  });

  await t.test('the MMI version is optional, any text is kept and only admin sees it', async () => {
    for (const [mmiVersion, shown] of [[undefined, null], ['', null], ['<HN+R_CN_AU_P0400>', 'HN+R_CN_AU_P0400']]) {
      const [order] = await buy(line({ config: { ...PICK, mmiVersion } }));
      const { body } = await call('GET', '/api/theme-orders/admin/orders', admin);
      assert.equal(body.find(row => row.id === order.id).mmiVersion, shown);
      await pool.query('DELETE FROM theme_orders WHERE id=$1', [order.id]);
    }
  });

  await t.test('upload, confirm, download, replace and refund', async () => {
    const [item] = await buy();
    const download = (token = buyer) => call('POST', `/api/theme-orders/${item.id}/download`, token);
    assert.equal((await download()).status, 403);
    const restore = (token = buyer) => call('POST', `/api/theme-orders/${item.id}/restore-download`, token);
    assert.equal((await restore()).status, 403);
    assert.equal(item.restoreFile, false);
    assert.equal((await act(item.id, 'confirm', { vinLast4: '0001' })).status, 409);
    assert.match((await deliver(item, orderZip('WS-1-1'))).body.error, /made for order WS-1-1/);
    assert.equal((await act(item.id, 'confirm', { vinLast4: '0001' })).status, 409);
    assert.equal((await call('POST', `/api/orders/${item.orderId}/cancel`, buyer)).status, 409);
    emails.length = 0;
    assert.equal((await deliver(item)).status, 200);
    await flushEmails();
    assert.equal(emails.filter(mail => /ready/.test(mail.subject)).length, 1);
    assert.match(emails.find(mail => /ready/.test(mail.subject)).html, /video=windows#video/);
    assert.equal((await pool.query('SELECT status FROM orders WHERE id=$1', [item.orderId])).rows[0].status, 'delivered');

    assert.equal((await download(null)).status, 401);
    assert.equal((await download(stranger)).status, 404);
    assert.equal((await restore(stranger)).status, 404);
    assert.equal((await restore()).status, 200);
    assert.equal(lastLink.filename, 'WhosSteering-Restore-Card.zip');
    assert.ok(files.has(lastLink.name));
    assert.equal((await download()).status, 200);
    const first = lastLink;
    assert.equal(first.seconds, 600);
    assert.match(first.name, /^[0-9a-f-]{36}\.zip$/);
    assert.equal(first.filename, `WhosSteering-${item.orderNumber}.zip`);

    assert.equal((await deliver(item)).status, 200);
    assert.equal(files.has(first.name), false);
    await download();
    assert.notEqual(lastLink.name, first.name);
    for (let count = 0; count < 3; count++) assert.equal((await download()).status, 200);
    assert.equal((await download()).status, 429);
    await pool.query("UPDATE theme_downloads SET created_at=now()-interval '2 hours'");

    await act(item.id, 'stop-downloads', { stopped: true });
    assert.equal((await download()).status, 403);
    await act(item.id, 'stop-downloads', { stopped: false });
    await pool.query("UPDATE orders SET status='refunded' WHERE id=$1", [item.orderId]);
    assert.equal((await download()).status, 403);
    assert.equal((await restore()).status, 200);
    const refunded = (await mine()).find(row => row.id === item.id);
    assert.deepEqual([refunded.state, refunded.restoreFile], ['refunded', true]);
    assert.equal((await act(item.id, 'upload')).status, 409);
  });

  await t.test('VIN corrections need approval, are recorded, and close when work starts', async () => {
    const [item] = await buy();
    const correct = (token = buyer, vin = OTHER_VIN) => call('POST', `/api/theme-orders/${item.id}/vin-correction`, token, { vin, vinRepeat: vin, vinConfirmed: true });
    assert.equal((await correct(stranger)).status, 404);
    assert.equal((await correct()).status, 200);
    assert.equal((await act(item.id, 'start')).status, 409);
    const find = async () => (await call('GET', '/api/theme-orders/admin/orders?view=all', admin)).body.find(row => row.id === item.id);
    const [request] = (await find()).vinChanges;
    assert.equal((await find()).vin, VIN);
    assert.equal((await act(item.id, 'vin-decision', { changeId: request.id, approve: true })).status, 200);
    assert.equal((await find()).vin, OTHER_VIN);
    assert.equal((await find()).vinChanges[0].status, 'approved');
    assert.equal((await act(item.id, 'start')).status, 200);
    assert.equal((await correct(buyer, VIN)).status, 409);

    assert.equal((await deliver({ ...item, vinLast4: '0002' })).status, 200);
    emails.length = 0;
    assert.equal((await act(item.id, 'vin-problem')).status, 200);
    await flushEmails();
    assert.equal(emails.filter(mail => /check your VIN/.test(mail.subject)).length, 1);
    assert.equal((await call('POST', `/api/theme-orders/${item.id}/download`, buyer)).status, 403);
    assert.equal((await act(item.id, 'vin', { vin: VIN, vinRepeat: VIN, vinConfirmed: true })).status, 200);
    const after = await find();
    assert.equal(after.vin, VIN);
    assert.equal(after.state, 'queued');
  });

  await t.test('platinum members update a finished card with new photos for 19.99', async () => {
    const [card] = await buy();
    const find = async id => (await mine()).find(row => row.id === id);
    const send = (action, body, token = buyer) => call('POST', `/api/theme-orders/${card.id}/update${action}`, token, body);
    const { photos: SLOTS } = require('../../frontend/src/lib/mmiThemeOptions.json');
    const cart = (changes = {}) => ({ name: 'x', price: 19.99, quantity: 1, config: { productType: 'mmi-theme-update', themeOrderId: card.id }, ...changes });
    const photo = async (slot, content = Buffer.from('ffd8ffe000', 'hex')) => {
      const { status, body } = await send('/photo', { slot });
      assert.equal(status, 200, JSON.stringify(body));
      const name = body.url.split('/upload/')[1];
      files.set(name, content);
      return { name, check: await send('/photo/check', { slot }) };
    };
    assert.equal((await act(card.id, 'platinum', { platinum: true }, buyer)).status, 403);
    assert.equal((await act(card.id, 'platinum', { platinum: true })).status, 200);
    assert.equal((await find(card.id)).update, null);
    await deliver(card);
    assert.deepEqual((await find(card.id)).update.photos, []);
    await act(card.id, 'platinum', { platinum: false });
    assert.equal((await find(card.id)).update.productType, 'mmi-theme-upgrade');
    await act(card.id, 'platinum', { platinum: true });

    assert.equal((await send('/photo', { slot: 'side' }, stranger)).status, 404);
    assert.equal((await send('/photo', { slot: '__proto__' })).status, 400);
    assert.equal((await photo('side', Buffer.from('<html>'))).check.status, 400);
    const first = await photo('side');
    for (const { id } of SLOTS.slice(1)) assert.equal((await photo(id)).check.status, 200);
    const second = await photo('side');
    assert.equal(files.has(first.name), false);
    assert.equal((await send('', { note: 'New wheels' })).status, 200);

    const sales = salesOpen => call('PUT', '/api/theme-orders/admin/settings', admin, { salesOpen, refundText: 'r', softwareText: 's' });
    await sales(false);
    assert.equal((await checkout(null, [cart()])).status, 401);
    assert.equal((await checkout(stranger, [cart()])).status, 404);
    for (const bad of [{ price: 1 }, { quantity: 2 }, { config: { productType: 'mmi-theme-update', themeOrderId: 'x' } }]) {
      assert.ok([400, 409].includes((await checkout(buyer, [cart(bad)])).status));
    }
    assert.equal((await checkout(buyer, [cart(), cart()])).status, 400);
    const [order] = await buy(cart({ vin: OTHER_VIN }));
    assert.equal([...intents.values()].at(-1).amount, 1999);
    assert.equal(order.vinLast4, '0001');
    assert.equal(order.isUpdate, true);
    assert.equal((await find(card.id)).update, null);
    assert.equal((await checkout(buyer, [cart()])).status, 403);

    const row = (await call('GET', '/api/theme-orders/admin/orders', admin)).body.find(item => item.id === order.id);
    assert.equal(row.updates, card.orderNumber);
    assert.equal(row.note, 'New wheels');
    assert.equal(row.vin, VIN);
    const photos = `/api/theme-orders/admin/${order.id}/photos`;
    assert.equal((await call('GET', photos, buyer)).status, 403);
    const links = (await call('GET', photos, admin)).body;
    assert.equal(links.length, 6);
    assert.ok(links[0].url.endsWith(second.name));
    assert.equal((await deliver(order)).status, 200);
    assert.equal((await call('POST', `/api/theme-orders/${order.id}/download`, buyer)).status, 200);
    assert.deepEqual((await find(order.id)).update.photos, []);
    await sales(true);
  });

  await t.test('Platinum sends photos after payment, Gold can upgrade, general promo codes except one exclude MMI', async () => {
    const { photos: SLOTS } = require('../../frontend/src/lib/mmiThemeOptions.json');
    const find = async id => (await mine()).find(row => row.id === id);
    const sendPhotos = async id => {
      for (const { id: slot } of SLOTS) {
        const { body } = await call('POST', `/api/theme-orders/${id}/update/photo`, buyer, { slot });
        files.set(body.url.split('/upload/')[1], Buffer.from('ffd8ffe000', 'hex'));
        await call('POST', `/api/theme-orders/${id}/update/photo/check`, buyer, { slot });
      }
      return call('POST', `/api/theme-orders/${id}/update`, buyer, { note: 'Black grille' });
    };
    const wheel = { name: 'Kit', price: 1, quantity: 1, config: { productType: 'ambient-lighting', lightingVariant: '6-in-1' } };
    await pool.query("UPDATE theme_downloads SET created_at=now()-interval '2 hours'");
    await checkout(null, [wheel], { promoCode: 'safe' });
    const plain = [...intents.values()].at(-1).amount;
    await checkout(buyer, [wheel, line()], { promoCode: 'safe' });
    assert.equal([...intents.values()].at(-1).amount, plain + 7999);
    // "complaints" is the one general code that also covers the MMI packages.
    await checkout(buyer, [line()], { promoCode: 'complaints' });
    assert.equal([...intents.values()].at(-1).amount, 7199);

    emails.length = 0;
    for (const missing of ['color', 'optics']) assert.equal((await checkout(buyer, [line({ config: { ...PICK, [missing]: undefined } })])).status, 400);
    const [platinum] = await buy(line({ price: 119.99, config: { ...PICK, tier: 'platinum', color: undefined, optics: undefined } }));
    assert.equal(platinum.detail, 'Audi A6 2012–2015');
    await flushEmails();
    assert.equal(emails.filter(mail => /Send us the photos/.test(mail.subject)).length, 1);
    assert.match(emails.find(mail => /Send us the photos/.test(mail.subject)).html, /whossteering\.com\/mmi-themes\/platinum-photo-guide\.pdf/);
    assert.equal(platinum.needsPhotos, true);
    assert.equal((await call('POST', `/api/theme-orders/${platinum.id}/update`, buyer, { note: '' })).status, 400);
    assert.equal((await sendPhotos(platinum.id)).status, 200);
    assert.equal((await find(platinum.id)).needsPhotos, false);
    assert.equal((await act(platinum.id, 'photos-again', {})).status, 400);
    assert.equal((await act(platinum.id, 'photos-again', { reason: 'The <b>wheel</b> is blurry' })).status, 200);
    await flushEmails();
    assert.match(emails.at(-1).subject, /better photo/);
    assert.match(emails.at(-1).html, /platinum-photo-guide\.pdf/);
    assert.doesNotMatch(emails.at(-1).html, /<b>wheel/);
    assert.deepEqual((await find(platinum.id)).update.photos.length, 6);
    assert.equal((await sendPhotos(platinum.id)).status, 200);
    assert.equal((await deliver(platinum)).status, 200);
    assert.equal((await find(platinum.id)).update.productType, 'mmi-theme-update');

    const [gold] = await buy();
    await act(gold.id, 'platinum', { platinum: false });
    await deliver(gold);
    assert.equal((await sendPhotos(gold.id)).status, 200);
    const cart = (productType, price) => ({ name: 'x', price, quantity: 1, config: { productType, themeOrderId: gold.id } });
    assert.equal((await checkout(buyer, [cart('mmi-theme-update', 19.99)])).status, 409);
    const [upgraded] = await buy(cart('mmi-theme-upgrade', 59.99));
    assert.equal([...intents.values()].at(-1).amount, 5999);
    assert.equal(upgraded.tier, 'platinum');
    assert.equal(upgraded.needsPhotos, false);
  });

  await t.test('the prebuilt SD card ships in the contiguous US and the order waits for shipping', async () => {
    const card = line({ price: 114.98, config: { ...PICK, sdCard: true } });
    const address = { name: 'Test', address1: '1 Main St', city: 'New York', state: 'NY', zip: '10001', country: 'US' };
    for (const shippingAddress of [undefined, { ...address, zip: '' }, { ...address, state: 'hi' }, { ...address, country: 'CA' }]) {
      assert.equal((await checkout(buyer, [card], { shippingAddress })).status, 400);
    }
    const { body } = await checkout(buyer, [card], { shippingAddress: address });
    await flushEmails();
    emails.length = 0;
    await webhook(`pi_${intents.size}`);
    const item = (await mine()).find(row => row.orderId === body.orderId);
    assert.equal(item.sdCard, true);
    await flushEmails();
    assert.equal((await deliver(item)).status, 200);
    await flushEmails();
    assert.equal(emails.length, 2);
    for (const { html } of emails) assert.match(html, /card we ship to you: <a[^>]*video=card#video">.*With the download: <a[^>]*video=windows#video"/);
    const restore = config => line({ price: 104.98, config: { ...PICK, restoreCard: true, ...config } });
    assert.equal((await checkout(buyer, [restore()])).status, 400);
    assert.equal((await checkout(buyer, [restore()], { shippingAddress: address })).status, 200);
    assert.equal([...intents.values()].at(-1).amount, 10498);
    assert.equal((await checkout(buyer, [restore({ restoreCard: 'yes' })], { shippingAddress: address })).status, 409);
    const { rows: [order] } = await pool.query('SELECT status,shipping_city FROM orders WHERE id=$1', [body.orderId]);
    assert.deepEqual(order, { status: 'in_build', shipping_city: 'New York' });
  });

  await t.test('the order helper works on open Gold orders and nothing else', async () => {
    await pool.query("UPDATE theme_orders SET state='ready' WHERE state<>'ready'");
    const access = (method, token = admin) => call(method, '/api/theme-orders/admin/helper', token, method === 'POST' ? {} : undefined);
    assert.equal((await access('POST', buyer)).status, 403);
    const { body: { code: oldCode } } = await access('POST');
    const { body: { code } } = await access('POST');
    const { rows: [saved] } = await pool.query('SELECT * FROM theme_settings');
    assert.doesNotMatch(JSON.stringify(saved), new RegExp(code));
    const help = (action, body, token = code) => call(body ? 'POST' : 'GET', `/api/theme-helper/${action}`, token, body);
    for (const token of [null, admin, oldCode, `${code}x`]) assert.equal((await help('orders', undefined, token)).status, 401);
    for (const url of ['admin/orders', 'admin/settings', 'my']) assert.equal((await call('GET', `/api/theme-orders/${url}`, code)).status, 401);

    const [gold] = await buy();
    const [platinum] = await buy(line({ price: 119.99, config: { ...PICK, tier: 'platinum' } }));
    const { body: list } = await help('orders');
    assert.deepEqual(list.map(row => row.orderNumber), [gold.orderNumber]);
    assert.equal(list[0].vinLast4, '0001');
    assert.doesNotMatch(JSON.stringify(list), new RegExp(`${VIN}|example.com`));
    for (const action of ['start', 'upload', 'upload/check', 'release']) assert.equal((await help(`${platinum.id}/${action}`, { vin: VIN, vinLast4: '0001' })).status, 409);

    assert.deepEqual((await help(`${gold.id}/start`, {})).body, { orderNumber: gold.orderNumber, carZip: 'A6 (C7, 2012-2015) - Mythos Black - Black optics.zip', vin: VIN });
    assert.equal((await help(`${gold.id}/release`, { vinLast4: '0001' })).status, 409);
    const upload = async (vin, content) => {
      const { status, body } = await help(`${gold.id}/upload`, { vin });
      if (status !== 200) return status;
      files.set(body.url.split('/').pop(), content);
      return (await help(`${gold.id}/upload/check`, {})).status;
    };
    // Same last four characters, another car.
    const sameEnd = 'WUAZZZ4G2EN000001';
    assert.equal(await upload(sameEnd, orderZip(gold.orderNumber)), 409);
    assert.equal(await upload(VIN, orderZip('WS-1-1')), 400);
    assert.equal(await upload(VIN, orderZip(gold.orderNumber)), 200);
    assert.equal((await help('orders')).body[0].uploaded, true);
    await act(gold.id, 'vin', { vin: sameEnd, vinRepeat: sameEnd, vinConfirmed: true });
    assert.equal((await help(`${gold.id}/release`, { vinLast4: '0001' })).status, 409);
    assert.equal(await upload(sameEnd, orderZip(gold.orderNumber)), 200);
    await flushEmails();
    emails.length = 0;
    assert.equal((await help(`${gold.id}/release`, { vinLast4: '0001' })).status, 200);
    await flushEmails();
    assert.equal(emails.filter(mail => /ready/.test(mail.subject)).length, 1);
    assert.equal((await call('POST', `/api/theme-orders/${gold.id}/download`, buyer)).status, 200);
    assert.equal((await help(`${gold.id}/upload`, { vin: sameEnd })).status, 409);
    assert.deepEqual((await help('orders')).body, []);

    // Released orders stay on the list for cards, without the VIN or the customer.
    const { body: finished } = await help('finished');
    const done = finished.find(row => row.id === gold.id);
    assert.deepEqual([done.orderNumber, done.shopOrder, done.vinLast4, done.tier], [gold.orderNumber, gold.orderId.slice(0, 8).toUpperCase(), '0001', 'gold']);
    assert.deepEqual(done.look, { car: 'a6', color: 'Mythos Black', optics: 'Black optics' });
    assert.equal(finished.some(row => row.id === platinum.id), false);
    assert.doesNotMatch(JSON.stringify(finished), new RegExp(`${sameEnd}|example.com`));
    const card = (await help(`${gold.id}/card`, {})).body;
    assert.deepEqual([card.orderNumber, card.vin], [gold.orderNumber, sameEnd]);
    assert.ok(card.url);
    assert.equal((await help(`${platinum.id}/card`, {})).status, 409);
    for (const token of [null, admin, oldCode]) assert.equal((await help(`${gold.id}/card`, {}, token)).status, 401);
    assert.ok((await help('restore-card', {})).body.url);
    await pool.query('UPDATE theme_orders SET downloads_stopped=TRUE WHERE id=$1', [gold.id]);
    assert.equal((await help(`${gold.id}/card`, {})).status, 409);
    assert.equal((await help('finished')).body.some(row => row.id === gold.id), false);
    await pool.query('UPDATE theme_orders SET downloads_stopped=FALSE WHERE id=$1', [gold.id]);

    assert.ok((await call('GET', '/api/theme-orders/admin/settings', admin)).body.helper.usedAt);
    await pool.query("UPDATE customers SET is_admin=FALSE WHERE email='admin@example.com'");
    assert.equal((await help('orders')).status, 401);
    await pool.query("UPDATE customers SET is_admin=TRUE WHERE email='admin@example.com'");
    assert.equal((await help('orders')).status, 200);
    assert.equal((await access('DELETE')).body.helper, null);
    assert.equal((await help('orders')).status, 401);
    assert.doesNotMatch(logged.join('\n'), new RegExp(`${VIN}|${sameEnd}|${code}`));
  });

  await t.test('a new version reaches customers who already have their files, one by one', async () => {
    await pool.query("UPDATE theme_orders SET downloads_stopped=TRUE");
    const version = (method, body, id = '', token = admin) => call(method, `/api/theme-orders/admin/version${id}`, token, body);
    const { body: { code } } = await call('POST', '/api/theme-orders/admin/helper', admin, {});
    const help = (action, body, token = code) => call(body ? 'POST' : 'GET', `/api/theme-helper/${action}`, token, body);
    const [gold, other] = await buy(line(), line({ vin: OTHER_VIN, vinRepeat: OTHER_VIN, config: { ...PICK, car: 's8-plus' } }));
    for (const item of [gold, other]) assert.equal((await deliver(item)).status, 200);
    await flushEmails();
    const only = async () => (await help('updates')).body.orders.map(row => row.orderNumber);
    assert.deepEqual((await help('updates')).body, { version: null, orders: [] });
    assert.equal((await help(`updates/${gold.id}/start`, {})).status, 409);

    assert.equal((await version('POST', { name: 'x', changes: 'y' }, '', buyer)).status, 403);
    assert.equal((await version('POST', { name: 'Version 1.1', changes: ' \n' })).status, 400);
    emails.length = 0;
    const made = await version('POST', { name: 'Version 1.1', changes: '- Themes in the main menu\n\nA & B' });
    assert.equal(made.body.version.changes, 'Themes in the main menu\nA & B');
    assert.deepEqual([made.body.gold, made.body.platinum, made.body.used], [2, 0, 0]);
    assert.match(made.body.email.html, /<li[^>]*>A &amp; B<\/li>/);
    await flushEmails();
    assert.equal(emails.length, 0);
    assert.deepEqual((await version('POST', {}, '-test')).body, { email: 'admin@example.com' });
    assert.deepEqual(emails.map(mail => mail.to), [['admin@example.com']]);
    assert.equal((await mine()).find(row => row.id === gold.id).version, null);

    // The helper can write it down too: the same name keeps one version, and nobody gets an email.
    assert.equal((await help('version', { name: 'Version 1.1', changes: 'x' }, buyer)).status, 401);
    assert.equal((await help('version', { name: 'Version 1.1', changes: '' })).status, 400);
    emails.length = 0;
    assert.equal((await help('version', { name: 'Version 1.1', changes: 'Themes in the main menu\nA & B' })).status, 200);
    assert.equal((await pool.query('SELECT 1 FROM theme_releases')).rowCount, 1);
    await flushEmails();
    assert.equal(emails.length, 0);

    // The old file stays until the new one is released.
    assert.deepEqual(await only(), [gold.orderNumber, other.orderNumber]);
    assert.equal((await help(`${gold.id}/upload`, { vin: VIN })).status, 409);
    const started = (await help(`updates/${gold.id}/start`, {})).body;
    assert.deepEqual([started.orderNumber, started.vin], [gold.orderNumber, VIN]);
    const oldFile = started.url.split('/').pop();
    assert.equal((await help(`updates/${gold.id}/release`, { vinLast4: '0001' })).status, 409);
    assert.equal((await help(`updates/${gold.id}/upload`, { vin: OTHER_VIN })).status, 409);
    const { body: { url } } = await help(`updates/${gold.id}/upload`, { vin: VIN });
    files.set(url.split('/').pop(), orderZip(gold.orderNumber, '', { 'update/m1.txt': 'to m2' }));
    assert.equal((await help(`updates/${gold.id}/upload/check`, {})).status, 200);
    assert.equal((await help('updates')).body.orders[0].uploaded, true);
    assert.equal((await call('POST', `/api/theme-orders/${gold.id}/download`, buyer)).status, 200);
    assert.equal(lastLink.name, oldFile);
    emails.length = 0;
    await flushEmails();
    assert.equal(emails.length, 0);
    assert.equal((await help(`updates/${gold.id}/release`, { vinLast4: '0001' })).status, 200);
    await flushEmails();
    await flushEmails();
    assert.equal(emails.length, 1);
    assert.deepEqual(emails[0].to, ['buyer@example.com']);
    assert.match(emails[0].subject, /^An update for your MMI themes is ready$/);
    for (const text of [/is good and keeps working/, /Version 1\.1/, /Themes in the main menu/, /How to install it/, /RS7 \(your car\):<\/strong> press MENU/, /A8 and S8:<\/strong> hold TONE/, /ending 0001/, /#video">Watch a first install</]) assert.match(emails[0].html, text);
    assert.doesNotMatch(emails[0].html, new RegExp(VIN));
    assert.equal(files.has(oldFile), false);
    assert.deepEqual((await mine()).find(row => row.id === gold.id).version, { name: 'Version 1.1', changes: ['Themes in the main menu', 'A & B'] });
    assert.deepEqual(await only(), [other.orderNumber]);

    // Files that are already the newest are marked without an email.
    assert.equal((await help(`updates/${other.id}/current`, {})).status, 200);
    assert.equal((await help(`updates/${other.id}/current`, {})).status, 409);
    assert.deepEqual(await only(), []);
    assert.equal((await version('DELETE', undefined, `/${made.body.version.id}`)).status, 409);

    // New orders get the usual email and hold the newest version. A server start in between changes nothing.
    const [fresh] = await buy();
    emails.length = 0;
    assert.equal((await deliver(fresh)).status, 200);
    await flushEmails();
    assert.deepEqual(emails.map(mail => mail.subject).filter(subject => !/preparing/.test(subject)), ['Your theme files are ready']);
    assert.deepEqual(await only(), []);
    await pool.query("UPDATE theme_orders SET pending_email='update',email_next_at=now()+interval '1 hour' WHERE id=$1", [gold.id]);
    for (const name of ['20261226_theme_packages.sql', '20261229_theme_releases.sql']) await pool.query(migration(`migrations/${name}`));
    await pool.query('UPDATE theme_orders SET pending_email=NULL WHERE id=$1', [gold.id]);

    // The next version asks for all of them again.
    const second = await version('POST', { name: 'Version 1.2', changes: 'c' });
    assert.equal(second.body.gold, 3);
    assert.equal((await version('PUT', { name: 'Version 1.2', changes: 'd' }, `/${second.body.version.id}`)).body.version.changes, 'd');
    assert.equal((await version('DELETE', undefined, `/${second.body.version.id}`)).body.version.name, 'Version 1.1');
    assert.equal((await version('GET')).body.gold, 0);
    assert.doesNotMatch(logged.join('\n'), new RegExp(VIN));
  });

  await t.test('an admin can make one free test order and remove it without a trace', async () => {
    await pool.query("UPDATE theme_orders SET state='ready' WHERE state<>'ready'");
    const testOrder = (method, token = admin) => call(method, '/api/theme-orders/admin/test-order', token, method === 'POST' ? {} : undefined);
    const count = async () => (await pool.query('SELECT (SELECT count(*)::int FROM orders) AS orders,(SELECT count(*)::int FROM theme_orders) AS lines')).rows[0];
    const before = await count();
    const filesBefore = files.size;
    assert.equal((await testOrder('POST', buyer)).status, 403);
    assert.equal((await testOrder('DELETE', buyer)).status, 403);
    const { body: { testOrder: number } } = await testOrder('POST');
    assert.match(number, /^WS-\d+-1$/);
    assert.equal((await testOrder('POST')).status, 409);
    const { body: { code } } = await call('POST', '/api/theme-orders/admin/helper', admin, {});
    const [row] = (await call('GET', '/api/theme-helper/orders', code)).body;
    assert.deepEqual([row.orderNumber, row.vinLast4], [number, '0000']);
    assert.match(row.detail, /^TEST ORDER/);
    assert.equal((await deliver(row)).status, 200);
    await flushEmails();
    assert.deepEqual(emails.at(-1).to, ['admin@example.com']);
    assert.equal((await call('POST', `/api/theme-orders/${row.id}/download`, admin)).status, 200);
    assert.equal((await pool.query("SELECT 1 FROM purchase_notification_queue q JOIN theme_orders t ON t.order_id=q.order_id WHERE t.is_test")).rowCount, 0);
    assert.equal((await testOrder('DELETE')).body.testOrder, null);
    assert.deepEqual(await count(), before);
    assert.equal(files.size, filesBefore);
  });

  await t.test('cancelling before work starts still works', async () => {
    const [item] = await buy();
    assert.equal((await call('POST', `/api/orders/${item.orderId}/cancel`, buyer)).status, 200);
    assert.equal(refunds, 1);
    assert.equal((await act(item.id, 'start')).status, 409);
  });

  await t.test('MMI code discounts only MMI and can be paid only once', async () => {
    const code = 'mmi50-0123456789abcdef';
    const hash = require('node:crypto').createHash('sha256').update(code).digest('hex');
    await pool.query('INSERT INTO mmi_promo_codes (code_hash, percent_off) VALUES ($1, 50)', [hash]);
    const kit = { name: 'Kit', price: 1, quantity: 1, config: { productType: 'ambient-lighting', lightingVariant: '6-in-1' } };
    const plain = await checkout(null, [kit]);
    assert.equal(plain.status, 200);
    assert.equal((await checkout(null, [kit], { promoCode: code })).status, 400);
    const preview = await call('POST', '/api/checkout/validate-promo', buyer, { code: code.toUpperCase() });
    assert.equal(preview.body.scope, 'mmi');
    assert.equal(preview.body.percentOff, 50);
    const attempts = await Promise.all([
      checkout(buyer, [kit, line()], { promoCode: code }),
      checkout(buyer, [kit, line()], { promoCode: code }),
    ]);
    assert.deepEqual(attempts.map(result => result.status), [200, 200]);
    const withCode = () => [...intents.values()].filter(intent => intent.metadata.promoCode === 'mmi-single-use');
    assert.deepEqual(withCode().map(intent => intent.status).sort(), ['canceled', 'requires_payment_method']);
    const { body: order } = attempts[0];
    assert.equal(order.discount, '40.00');
    assert.equal(Number(order.amount), Number(plain.body.amount) + 39.99);
    assert.equal([...intents.values()].at(-1).metadata.promoCode, 'mmi-single-use');

    // Someone else can't take over a code whose payment has started.
    assert.equal((await call('POST', '/api/checkout/validate-promo', stranger, { code })).body.valid, false);
    assert.equal((await checkout(stranger, [line()], { promoCode: code })).status, 409);

    // A payment that was never made gives the code back, also after PayPal, and the closed one can't be captured.
    const viaPaypal = await checkout(buyer, [line()], { promoCode: code, provider: 'paypal' });
    assert.equal(viaPaypal.status, 200);
    assert.equal(withCode().filter(intent => intent.status !== 'canceled').length, 0);
    assert.equal((await call('POST', '/api/checkout/validate-promo', buyer, { code })).body.valid, true);
    const last = await checkout(buyer, [line()], { promoCode: code });
    assert.equal(last.status, 200);
    const closed = await call('POST', '/api/paypal/capture', null, { orderId: viaPaypal.body.orderId, checkoutToken: viaPaypal.body.checkoutToken });
    assert.equal(closed.body.paid, false);
    assert.equal(closed.body.paymentStatus, 'canceled');

    const intent = [...intents.values()].at(-1);
    await webhook(intent.id);
    assert.equal((await call('POST', '/api/checkout/validate-promo', buyer, { code })).body.valid, false);
    assert.equal((await checkout(buyer, [line()], { promoCode: code })).status, 409);
  });

  await t.test('other products still check out as a guest', async () => {
    const result = await checkout(null, [{ name: 'Kit', price: 1, quantity: 1, config: { productType: 'ambient-lighting', lightingVariant: '6-in-1' } }]);
    assert.equal(result.status, 200);
    await webhook(`pi_${intents.size}`);
    assert.equal((await pool.query('SELECT status FROM orders WHERE id=$1', [result.body.orderId])).rows[0].status, 'paid');
  });
});
