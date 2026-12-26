// The order helper on the company PC: it locks Gold themes to the VIN there and
// uploads them. Its code opens these calls only and never the admin pages.
const crypto = require('node:crypto');
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db/pool');
const themes = require('../lib/theme-orders');
const { handle, removeFiles, startUpload, checkUpload, release } = require('../lib/theme-release');
const { vinNeedsSecondLook } = require('../../frontend/src/lib/vin');

const { reject, transaction } = themes;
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

router.get('/orders', handle(async () => {
  const { rows } = await pool.query(
    `SELECT t.*,EXISTS(SELECT 1 FROM theme_vin_changes v WHERE v.theme_order_id=t.id AND v.status='requested') AS correction_requested
     FROM theme_orders t JOIN orders o ON o.id=t.order_id
     WHERE o.status=ANY($1) AND t.tier='gold' AND t.updates_id IS NULL AND NOT t.downloads_stopped AND t.state IN ('queued','preparing')
     ORDER BY t.created_at,t.order_number LIMIT 100`, [themes.PAID_STATUSES]
  );
  return rows.map(row => ({
    id: row.id,
    orderNumber: row.order_number,
    detail: themes.themeDetail(row),
    carZip: themes.carZip(row),
    vinLast4: row.vin.slice(-4),
    vinWarning: vinNeedsSecondLook(row.vin),
    correctionRequested: row.correction_requested,
    uploaded: row.upload_checked,
    sdCard: row.sd_card,
    restoreCard: row.restore_card,
    createdAt: row.created_at,
  }));
}));

// The full VIN leaves the server only here, once the customer can no longer change it.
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

module.exports = { router, createCode, removeCode };
