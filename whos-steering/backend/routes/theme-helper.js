// The order helper on the company PC: it locks Gold themes to the VIN there and
// uploads them. It also puts finished orders on the SD cards we ship. Its code
// opens these calls only and never the admin pages.
const crypto = require('node:crypto');
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db/pool');
const themes = require('../lib/theme-orders');
const storage = require('../lib/theme-storage');
const versions = require('../lib/theme-versions');
const { handle, removeFiles, startUpload, checkUpload, release } = require('../lib/theme-release');
const { vinNeedsSecondLook } = require('../../frontend/src/lib/vin');

const { reject, transaction } = themes;
const LINK_SECONDS = 600;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash = code => crypto.createHash('sha256').update(code).digest('hex');

// Replaces the code from before, so only one PC works at a time.
async function createCode(adminId) {
  const code = `wsh_${crypto.randomBytes(32).toString('base64url')}`;
  await pool.query('UPDATE theme_settings SET helper_code_hash=$1,helper_created_by=$2,helper_created_at=now(),helper_used_at=NULL WHERE singleton', [hash(code), adminId]);
  return code;
}

async function removeCode() {
  await pool.query('UPDATE theme_settings SET helper_code_hash=NULL,helper_created_by=NULL,helper_created_at=NULL,helper_used_at=NULL WHERE singleton');
}

// Stops working when the admin who made the code is no longer an admin.
async function helperRequired(req, res, next) {
  try {
    await themes.initialize();
    const code = /^Bearer (wsh_[\w-]{43})$/.exec(req.headers.authorization || '')?.[1];
    const { rows: [access] } = code ? await pool.query(
      `UPDATE theme_settings s SET helper_used_at=now() FROM customers c
       WHERE s.singleton AND s.helper_code_hash=$1 AND c.id=s.helper_created_by AND c.is_admin RETURNING c.id`, [hash(code)]
    ) : { rows: [] };
    if (!access) return res.status(401).json({ error: 'This connection code does not work. Make a new one in Admin, Theme downloads.' });
    req.adminId = access.id;
    next();
  } catch (error) {
    console.error('Order helper check failed:', error.message);
    res.status(500).json({ error: 'This did not work. Please try again.' });
  }
}

const isOpen = row => row.tier === 'gold' && !row.updates_id && !row.downloads_stopped && ['queued', 'preparing'].includes(row.state);
function openGoldOnly(row) {
  if (!isOpen(row)) throw reject(409, 'The helper cannot work on this order. Open it in Admin, Theme downloads.');
}

router.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 200 }), helperRequired);
router.param('id', (req, res, next, id) => (uuid.test(id) ? next() : res.status(404).json({ error: 'Order not found.' })));

const listed = row => ({
  id: row.id,
  orderNumber: row.order_number,
  shopOrder: row.order_id.slice(0, 8).toUpperCase(),
  detail: themes.themeDetail(row),
  look: { car: row.car, color: row.color, optics: row.optics },
  vinLast4: row.vin.slice(-4),
  sdCard: row.sd_card,
  restoreCard: row.restore_card,
  createdAt: row.created_at,
});

router.get('/orders', handle(async () => {
  const { rows } = await pool.query(
    `SELECT t.*,EXISTS(SELECT 1 FROM theme_vin_changes v WHERE v.theme_order_id=t.id AND v.status='requested') AS correction_requested
     FROM theme_orders t JOIN orders o ON o.id=t.order_id
     WHERE o.status=ANY($1) AND t.tier='gold' AND t.updates_id IS NULL AND NOT t.downloads_stopped AND t.state IN ('queued','preparing')
     ORDER BY t.created_at,t.order_number LIMIT 100`, [themes.PAID_STATUSES]
  );
  return rows.map(row => ({
    ...listed(row),
    carZip: themes.carZip(row),
    vinWarning: vinNeedsSecondLook(row.vin),
    correctionRequested: row.correction_requested,
    uploaded: row.upload_checked,
  }));
}));

// Released orders of every kind, because their cards are made from the released file.
router.get('/finished', handle(async () => {
  const { rows } = await pool.query(
    `SELECT t.* FROM theme_orders t JOIN orders o ON o.id=t.order_id
     WHERE o.status=ANY($1) AND NOT t.downloads_stopped AND t.state='ready' AND t.file_path IS NOT NULL
     ORDER BY t.created_at DESC,t.order_number DESC LIMIT 200`, [themes.PAID_STATUSES]
  );
  return rows.map(row => ({ ...listed(row), tier: row.tier, isUpdate: Boolean(row.updates_id) }));
}));

// The released file for a card. With the VIN the helper can open the package as
// the car would, so a card for the wrong car is never shipped.
router.post('/:id/card', handle(async req => {
  const row = await transaction(client => themes.lockLine(client, req.params.id));
  if (themes.publicState(row) !== 'ready' || !row.file_path) throw reject(409, 'This order has no released file. Refresh the list.');
  return { orderNumber: row.order_number, vin: row.vin, url: await storage.downloadUrl(row.file_path, LINK_SECONDS, `WhosSteering-${row.order_number}.zip`) };
}));

// One restore card for every car.
router.post('/restore-card', handle(async () => {
  const { restore_file: path } = await themes.getSettings();
  if (!path) throw reject(409, 'There is no restore card file yet. Upload it in Admin, Theme downloads.');
  return { url: await storage.downloadUrl(path, LINK_SECONDS, 'WhosSteering-Restore-Card.zip') };
}));

// The full VIN leaves the server only here and for a card, once the customer can no longer change it.
router.post('/:id/start', handle(async req => transaction(async client => {
  const row = await themes.lockLine(client, req.params.id);
  openGoldOnly(row);
  await themes.startPreparing(client, row, req.adminId);
  return { orderNumber: row.order_number, carZip: themes.carZip(row), vin: row.vin };
})));

// The helper names the VIN it locked the files to. Later VIN changes discard the upload.
router.post('/:id/upload', handle(req => startUpload(req.params.id, req.adminId, row => {
  openGoldOnly(row);
  if (req.body?.vin !== row.vin) throw reject(409, 'The VIN on this order changed. Refresh the list and start again.');
})));

router.post('/:id/upload/check', handle(req => checkUpload(req.params.id, openGoldOnly)));

router.post('/:id/release', handle(async req => {
  const obsolete = await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    openGoldOnly(row);
    return release(client, row, req.body?.vinLast4, req.adminId);
  });
  await removeFiles(obsolete);
  return { ok: true };
}));

// New versions for Gold orders that already have their files. The customer keeps
// the old file until the new one is released.
async function needsVersionOnly(row, client) {
  const { rowCount } = await client.query(`SELECT 1 FROM theme_orders t JOIN orders o ON o.id=t.order_id WHERE t.id=$1 AND t.tier='gold' AND ${versions.NEEDS_VERSION}`, [row.id]);
  if (!rowCount) throw reject(409, 'This order does not need the update any more. Refresh the list.');
}

router.get('/updates', handle(async () => {
  const version = await versions.latest();
  const { rows } = await pool.query(
    `SELECT t.* FROM theme_orders t JOIN orders o ON o.id=t.order_id
     WHERE t.tier='gold' AND ${versions.NEEDS_VERSION} ORDER BY t.created_at,t.order_number LIMIT 200`
  );
  return {
    version: version && { name: version.name, changes: versions.changeList(version) },
    orders: rows.map(row => ({ ...listed(row), carZip: themes.carZip(row), uploaded: row.upload_checked })),
  };
}));

// Writes down what is new, so one press in the helper can do a whole update.
// It sends nothing, and the same name again only changes the words.
router.post('/version', handle(async req => {
  const { name, changes } = versions.read(req.body);
  await transaction(async client => {
    await client.query('LOCK TABLE theme_releases IN SHARE ROW EXCLUSIVE MODE');
    const now = await versions.latest(client);
    if (now?.name === name) await client.query('UPDATE theme_releases SET changes=$2 WHERE id=$1', [now.id, changes]);
    else await client.query('INSERT INTO theme_releases(name,changes) VALUES($1,$2)', [name, changes]);
  });
  return { ok: true };
}));

// Also hands out the file the customer has now, so the helper can tell what changed.
router.post('/updates/:id/start', handle(async req => transaction(async client => {
  const row = await themes.lockLine(client, req.params.id);
  await needsVersionOnly(row, client);
  return { orderNumber: row.order_number, carZip: themes.carZip(row), vin: row.vin, url: await storage.downloadUrl(row.file_path, LINK_SECONDS, `WhosSteering-${row.order_number}.zip`) };
})));

router.post('/updates/:id/upload', handle(req => startUpload(req.params.id, req.adminId, async (row, client) => {
  await needsVersionOnly(row, client);
  if (req.body?.vin !== row.vin) throw reject(409, 'The VIN on this order changed. Refresh the list and start again.');
})));

router.post('/updates/:id/upload/check', handle(req => checkUpload(req.params.id, needsVersionOnly)));

router.post('/updates/:id/release', handle(async req => {
  const obsolete = await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    await needsVersionOnly(row, client);
    return release(client, row, req.body?.vinLast4, req.adminId);
  });
  await removeFiles(obsolete);
  return { ok: true };
}));

// Made with the newest car files before the update was written down: no email.
router.post('/updates/:id/current', handle(async req => {
  const obsolete = await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    await needsVersionOnly(row, client);
    await client.query('UPDATE theme_orders SET release_id=$2,upload_path=NULL,upload_checked=FALSE WHERE id=$1', [row.id, (await versions.latest(client)).id]);
    return [row.upload_path].filter(Boolean);
  });
  await removeFiles(obsolete);
  return { ok: true };
}));

module.exports = { router, createCode, removeCode };
