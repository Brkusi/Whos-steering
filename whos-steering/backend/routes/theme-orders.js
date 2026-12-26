const crypto = require('node:crypto');
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db/pool');
const { authRequired, adminRequired } = require('../middleware/auth');
const { mailReady } = require('../lib/mail');
const { sanitizeText } = require('../lib/security');
const storage = require('../lib/theme-storage');
const { checkPackage, checkRestoreCard } = require('../lib/theme-package');
const themes = require('../lib/theme-orders');
const updates = require('../lib/theme-updates');
const options = require('../../frontend/src/lib/mmiThemeOptions.json');
const { vinNeedsSecondLook } = require('../../frontend/src/lib/vin');

const { reject, transaction } = themes;
const LINK_SECONDS = 10 * 60;
const DOWNLOADS_PER_HOUR = 5;
// Anyone who could have installed a theme may take it off again, refunded or not.
const HAD_FILES = "t.state='ready' OR EXISTS(SELECT 1 FROM theme_downloads d WHERE d.theme_order_id=t.id)";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Log the message only: database errors can carry the row, and so the VIN.
const handle = work => async (req, res) => {
  try {
    await themes.initialize();
    res.set('Cache-Control', 'no-store').json(await work(req));
  } catch (error) {
    if (!error.status) console.error('Theme order request failed:', error.message);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'This did not work. Please try again.' });
  }
};

// The login token can be up to 30 days old, so ask the database as well.
async function currentAdmin(req, res, next) {
  try {
    const { rows } = await pool.query('SELECT is_admin FROM customers WHERE id=$1', [req.user.id]);
    if (rows[0]?.is_admin) return next();
    res.status(403).json({ error: 'Admin access required' });
  } catch (error) {
    console.error('Admin check failed:', error.message);
    res.status(500).json({ error: 'Unable to check admin access.' });
  }
}

async function removeFiles(paths) {
  for (const path of paths) await storage.remove(path).catch(error => console.error('Theme file cleanup failed:', error.message));
}

router.param('id', (req, res, next, id) => (uuid.test(id) ? next() : res.status(404).json({ error: 'Order not found.' })));

router.get('/offer', handle(async () => {
  const settings = await themes.getSettings();
  return settings.sales_open
    ? { open: true, refundText: settings.refund_text, softwareText: settings.software_text }
    : { open: false };
}));

router.use(authRequired);

router.get('/my', handle(async req => {
  const { rows } = await pool.query(
    `SELECT t.*,o.status AS order_status,
       EXISTS(SELECT 1 FROM theme_vin_changes v WHERE v.theme_order_id=t.id AND v.status='requested') AS correction_requested,
       (${HAD_FILES}) AS had_files,
       (${updates.CAN_UPDATE}) AS can_update,(${updates.NEEDS_PHOTOS}) AS needs_photos,c.platinum AS member,d.note AS draft_note,d.photos AS draft_photos
     FROM theme_orders t JOIN orders o ON o.id=t.order_id JOIN customers c ON c.id=o.customer_id
     LEFT JOIN theme_update_drafts d ON d.theme_order_id=t.id
     WHERE o.customer_id=$1 AND o.status NOT IN ('pending','payment_processing') ORDER BY t.created_at DESC,t.order_number`, [req.user.id]
  );
  const { refund_text: refundText, restore_file: restoreFile } = await themes.getSettings();
  return rows.map(row => ({
    id: row.id,
    orderId: row.order_id,
    orderNumber: row.order_number,
    car: row.car,
    color: row.color,
    optics: row.optics,
    detail: themes.themeDetail(row),
    vinLast4: row.vin.slice(-4),
    state: themes.publicState(row),
    correctionRequested: row.correction_requested,
    canCorrectVin: themes.canCorrectVin(row),
    tier: row.tier,
    isUpdate: Boolean(row.updates_id),
    sdCard: row.sd_card,
    restoreCard: row.restore_card,
    restoreFile: Boolean(restoreFile && row.had_files),
    orderStatus: row.order_status,
    needsPhotos: row.needs_photos,
    photoRequest: row.photo_request,
    update: row.can_update || row.needs_photos ? {
      productType: row.needs_photos ? null : updates.updateProduct(row).productType,
      note: row.draft_note || '',
      photos: Object.entries(row.draft_photos || {}).filter(([, photo]) => photo.checked).map(([slot]) => slot),
      refundText,
    } : null,
  }));
}));

router.post('/:id/vin-correction', rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), handle(async req => {
  const vin = themes.readVin(req.body);
  await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    if (row.customer_id !== req.user.id) throw reject(404, 'Order not found.');
    if (!themes.canCorrectVin(row)) throw reject(409, 'We already started on your files. Please contact service@whossteering.com with your order number.');
    if (vin === row.vin) throw reject(400, 'This is the VIN we already have.');
    await client.query("UPDATE theme_vin_changes SET status='replaced',decided_at=now() WHERE theme_order_id=$1 AND status='requested'", [row.id]);
    await client.query('INSERT INTO theme_vin_changes(theme_order_id,old_vin,new_vin) VALUES($1,$2,$3)', [row.id, row.vin, vin]);
  });
  return { ok: true };
}));

router.post('/:id/download', handle(async req => transaction(async client => {
  const row = await themes.lockLine(client, req.params.id);
  if (row.customer_id !== req.user.id) throw reject(404, 'Order not found.');
  if (themes.publicState(row) !== 'ready' || !row.file_path) throw reject(403, 'This download is not available.');
  const { rows: [{ recent }] } = await client.query(
    "SELECT count(*)::int AS recent FROM theme_downloads WHERE theme_order_id=$1 AND created_at>now()-interval '1 hour'", [row.id]
  );
  if (recent >= DOWNLOADS_PER_HOUR) throw reject(429, 'You have downloaded this several times. Please try again in an hour.');
  const url = await storage.downloadUrl(row.file_path, LINK_SECONDS, `WhosSteering-${row.order_number}.zip`);
  await client.query('INSERT INTO theme_downloads(theme_order_id) VALUES($1)', [row.id]);
  return { url };
})));

router.post('/:id/restore-download', rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), handle(async req => {
  const { rows: [row] } = await pool.query(
    `SELECT (${HAD_FILES}) AS had_files FROM theme_orders t JOIN orders o ON o.id=t.order_id WHERE t.id=$1 AND o.customer_id=$2`, [req.params.id, req.user.id]
  );
  if (!row) throw reject(404, 'Order not found.');
  const { restore_file: path } = await themes.getSettings();
  if (!row.had_files || !path) throw reject(403, 'This download is not available.');
  return { url: await storage.downloadUrl(path, LINK_SECONDS, 'WhosSteering-Restore-Card.zip') };
}));

const photoLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 60 });

router.post('/:id/update/photo', photoLimit, handle(async req => {
  const { path, obsolete } = await transaction(client => updates.startPhoto(client, req.params.id, req.user.id, req.body?.slot));
  await removeFiles(obsolete);
  return { url: await storage.uploadUrl(path) };
}));

router.post('/:id/update/photo/check', photoLimit, handle(async req => {
  await transaction(client => updates.checkPhoto(client, req.params.id, req.user.id, req.body?.slot));
  return { ok: true };
}));

router.post('/:id/update', handle(async req => {
  await transaction(client => updates.submit(client, req.params.id, req.user.id, req.body?.note));
  return { ok: true };
}));

router.use('/admin', adminRequired, currentAdmin);

async function readiness(settings) {
  const storageReady = await storage.ensureBucket().then(() => true, error => {
    console.error('Theme storage is not ready:', error.message);
    return false;
  });
  const paypalOn = process.env.PAYPAL_ENABLED === 'true';
  return [
    ['Refund rule', Boolean(settings.refund_text)],
    ['MMI software it needs', Boolean(settings.software_text)],
    ['Restore card file', Boolean(settings.restore_file)],
    ['Private file storage (Supabase)', storageReady],
    ['Email (Resend)', mailReady()],
    ['Stripe payments and webhook', Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET)],
    ...(paypalOn ? [['PayPal webhook', Boolean(process.env.PAYPAL_WEBHOOK_ID)]] : []),
  ].map(([label, ready]) => ({ label, ready }));
}

async function settingsView() {
  const settings = await themes.getSettings();
  return {
    salesOpen: settings.sales_open,
    refundText: settings.refund_text,
    softwareText: settings.software_text,
    restoreFile: Boolean(settings.restore_file),
    readiness: await readiness(settings),
    testPayments: /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || ''),
  };
}

router.get('/admin/settings', handle(settingsView));

router.put('/admin/settings', handle(async req => {
  const { salesOpen } = req.body || {};
  if (typeof salesOpen !== 'boolean') throw reject(400, 'Choose whether sales are open.');
  const next = {
    refund_text: sanitizeText(req.body.refundText, 1500),
    software_text: sanitizeText(req.body.softwareText, 1500),
  };
  if (salesOpen) {
    const missing = (await readiness({ ...await themes.getSettings(), ...next })).filter(item => !item.ready).map(item => item.label);
    if (missing.length) throw reject(409, `Sales stay closed. Still missing: ${missing.join(', ')}.`);
  }
  await pool.query(
    'UPDATE theme_settings SET sales_open=$1,refund_text=$2,software_text=$3 WHERE singleton',
    [salesOpen, next.refund_text, next.software_text]
  );
  return settingsView();
}));

router.post('/admin/restore-file', handle(async () => {
  const path = `restore/${crypto.randomUUID()}.zip`;
  const url = await storage.uploadUrl(path);
  const { restore_upload: previous } = await themes.getSettings();
  await pool.query('UPDATE theme_settings SET restore_upload=$1 WHERE singleton', [path]);
  if (previous) await removeFiles([previous]);
  return { url };
}));

router.post('/admin/restore-file/check', handle(async () => {
  const { restore_upload: path, restore_file: previous } = await themes.getSettings();
  if (!path) throw reject(409, 'Upload the restore card zip first.');
  await checkRestoreCard(await storage.openFile(path));
  const { rowCount } = await pool.query('UPDATE theme_settings SET restore_file=$1,restore_upload=NULL WHERE singleton AND restore_upload=$1', [path]);
  if (!rowCount) throw reject(409, 'The file changed during the upload. Please upload it again.');
  if (previous) await removeFiles([previous]);
  return settingsView();
}));

router.get('/admin/orders', handle(async req => {
  const waiting = req.query.view !== 'all';
  const { rows } = await pool.query(
    `SELECT t.*,o.status AS order_status,c.email,c.platinum,
       (SELECT u.order_number FROM theme_orders u WHERE u.id=t.updates_id) AS updates_number,
       (SELECT max(d.created_at) FROM theme_downloads d WHERE d.theme_order_id=t.id) AS last_download,
       (SELECT count(*)::int FROM theme_downloads d WHERE d.theme_order_id=t.id) AS downloads,
       (SELECT json_agg(json_build_object('id',v.id,'oldVin',v.old_vin,'newVin',v.new_vin,'status',v.status,'createdAt',v.created_at) ORDER BY v.created_at DESC)
          FROM theme_vin_changes v WHERE v.theme_order_id=t.id) AS vin_changes
     FROM theme_orders t JOIN orders o ON o.id=t.order_id JOIN customers c ON c.id=o.customer_id
     WHERE ${waiting ? "o.status=ANY($1) AND t.state<>'ready' AND NOT t.downloads_stopped" : 'o.status=ANY($1)'}
     ORDER BY t.created_at ${waiting ? 'ASC' : 'DESC'},t.order_number LIMIT 200`,
    [waiting ? themes.PAID_STATUSES : [...themes.PAID_STATUSES, 'refunded', 'cancelled']]
  );
  return rows.map(row => {
    const car = options.cars.find(option => option.id === row.car);
    return {
      id: row.id,
      orderNumber: row.order_number,
      shopOrder: row.order_id.slice(0, 8).toUpperCase(),
      detail: themes.themeDetail(row),
      carZip: `${car.label} (${car.chassis}, ${car.years.replace('–', '-')}) - ${row.color} - ${row.optics}.zip`,
      platinum: row.platinum,
      tier: row.tier,
      sdCard: row.sd_card,
      restoreCard: row.restore_card,
      mmiVersion: row.mmi_version,
      updates: row.updates_number,
      hasPhotos: Boolean(row.update_photos),
      photoRequest: row.photo_request,
      note: row.update_note,
      vin: row.vin,
      vinWarning: vinNeedsSecondLook(row.vin),
      email: row.email,
      createdAt: row.created_at,
      state: ['refunded', 'cancelled'].includes(row.order_status) ? 'refunded' : row.state,
      downloadsStopped: row.downloads_stopped,
      uploadWaiting: row.upload_checked,
      downloads: row.downloads,
      lastDownload: row.last_download,
      vinChanges: row.vin_changes || [],
    };
  });
}));

const adminAction = work => handle(async req => {
  const obsolete = await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    return work(client, row, req);
  });
  await removeFiles(obsolete || []);
  return { ok: true };
});

router.get('/admin/:id/photos', handle(async req => {
  const { rows: [row] } = await pool.query('SELECT order_number,update_photos FROM theme_orders WHERE id=$1', [req.params.id]);
  if (!row?.update_photos) throw reject(404, 'This order has no photos.');
  return updates.photoLinks(row);
}));

router.post('/admin/:id/photos-again', adminAction(async (client, row, req) => {
  themes.requirePaid(row);
  await updates.requestPhotos(client, row, req.body?.reason);
  await themes.queueEmail(client, row.id, 'photos');
}));

router.post('/admin/:id/platinum', adminAction(async (client, row, req) => {
  if (typeof req.body?.platinum !== 'boolean') throw reject(400, 'Choose whether this customer is a platinum member.');
  await client.query('UPDATE customers SET platinum=$2 WHERE id=$1', [row.customer_id, req.body.platinum]);
}));

router.post('/admin/:id/start', adminAction(async (client, row, req) => {
  await themes.startPreparing(client, row, req.user.id);
}));

router.post('/admin/:id/vin-problem', adminAction(async (client, row) => {
  themes.requirePaid(row);
  if (row.state === 'vin_problem') return;
  await client.query("UPDATE theme_orders SET state='vin_problem' WHERE id=$1", [row.id]);
  await themes.queueEmail(client, row.id, 'vin_problem');
}));

router.post('/admin/:id/vin-decision', adminAction(async (client, row, req) => {
  const approve = req.body?.approve;
  if (typeof approve !== 'boolean') throw reject(400, 'Approve or decline the correction.');
  const { rows: [change] } = await client.query(
    "UPDATE theme_vin_changes SET status=$3,decided_at=now(),decided_by=$4 WHERE id=$2 AND theme_order_id=$1 AND status='requested' RETURNING new_vin",
    [row.id, uuid.test(req.body.changeId) ? req.body.changeId : null, approve ? 'approved' : 'declined', req.user.id]
  );
  if (!change) throw reject(409, 'This request changed. Refresh the list.');
  return approve ? themes.changeVin(client, row, change.new_vin) : [];
}));

router.post('/admin/:id/vin', adminAction(async (client, row, req) => {
  themes.requirePaid(row);
  const vin = themes.readVin(req.body);
  if (vin === row.vin) throw reject(400, 'This is the VIN already on the order.');
  await client.query("UPDATE theme_vin_changes SET status='replaced',decided_at=now(),decided_by=$2 WHERE theme_order_id=$1 AND status='requested'", [row.id, req.user.id]);
  await client.query("INSERT INTO theme_vin_changes(theme_order_id,old_vin,new_vin,status,decided_at,decided_by) VALUES($1,$2,$3,'approved',now(),$4)", [row.id, row.vin, vin, req.user.id]);
  return themes.changeVin(client, row, vin);
}));

router.post('/admin/:id/stop-downloads', adminAction(async (client, row, req) => {
  if (typeof req.body?.stopped !== 'boolean') throw reject(400, 'Choose whether to stop the downloads.');
  await client.query('UPDATE theme_orders SET downloads_stopped=$2 WHERE id=$1', [row.id, req.body.stopped]);
}));

router.post('/admin/:id/upload', handle(async req => {
  const path = `${crypto.randomUUID()}.zip`;
  const url = await storage.uploadUrl(path);
  const previous = await transaction(async client => {
    const row = await themes.lockLine(client, req.params.id);
    await themes.startPreparing(client, row, req.user.id);
    await client.query('UPDATE theme_orders SET upload_path=$2,upload_checked=FALSE WHERE id=$1', [row.id, path]);
    return row.upload_path;
  });
  if (previous) await removeFiles([previous]);
  return { url };
}));

router.post('/admin/:id/upload/check', handle(async req => {
  const { rows: [row] } = await pool.query('SELECT order_number,upload_path FROM theme_orders WHERE id=$1', [req.params.id]);
  if (!row?.upload_path) throw reject(409, 'Upload the zip first.');
  await checkPackage(await storage.openFile(row.upload_path), row.order_number);
  const { rowCount } = await pool.query('UPDATE theme_orders SET upload_checked=TRUE WHERE id=$1 AND upload_path=$2', [req.params.id, row.upload_path]);
  if (!rowCount) throw reject(409, 'The order changed during the upload. Refresh the list and upload again.');
  return { ok: true };
}));

router.post('/admin/:id/confirm', adminAction(async (client, row, req) => {
  themes.requirePaid(row);
  if (!row.upload_path || !row.upload_checked) throw reject(409, 'Upload the zip first.');
  if (req.body?.vinLast4 !== row.vin.slice(-4)) throw reject(409, 'The VIN on this order changed. Refresh the list.');
  await client.query("UPDATE theme_orders SET state='ready',file_path=upload_path,upload_path=NULL,upload_checked=FALSE WHERE id=$1", [row.id]);
  await client.query('DELETE FROM theme_update_drafts WHERE theme_order_id=$1', [row.updates_id]);
  await themes.queueEmail(client, row.id, 'ready');
  const { rowCount: unfinished } = await client.query(
    `SELECT 1 FROM order_items i LEFT JOIN theme_orders t ON t.order_item_id=i.id
     WHERE i.order_id=$1 AND t.state IS DISTINCT FROM 'ready' LIMIT 1`, [row.order_id]
  );
  // A card is still to be shipped, so that order goes on under Orders.
  const { rowCount: cards } = await client.query('SELECT 1 FROM theme_orders WHERE order_id=$1 AND (sd_card OR restore_card) LIMIT 1', [row.order_id]);
  if (!unfinished && !cards) await themes.setOrderStatus(client, row.order_id, ['paid', 'in_build'], 'delivered', 'Theme files are ready to download', req.user.id);
  return row.file_path ? [row.file_path] : [];
}));

module.exports = router;
