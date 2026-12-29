const pool = require('../db/pool');
const storage = require('./theme-storage');
const themes = require('./theme-orders');
const { checkPackage } = require('./theme-package');
const versions = require('./theme-versions');

const { reject, transaction } = themes;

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

async function removeFiles(paths) {
  for (const path of paths) await storage.remove(path).catch(error => console.error('Theme file cleanup failed:', error.message));
}

// The admin page and the order helper share these steps. `allow` can refuse an order.
async function startUpload(id, adminId, allow = () => {}) {
  const path = storage.newPath('zip');
  const url = await storage.uploadUrl(path);
  const previous = await transaction(async client => {
    const row = await themes.lockLine(client, id);
    await allow(row, client);
    await themes.startPreparing(client, row, adminId);
    await client.query('UPDATE theme_orders SET upload_path=$2,upload_checked=FALSE WHERE id=$1', [row.id, path]);
    return row.upload_path;
  });
  if (previous) await removeFiles([previous]);
  return { url };
}

async function checkUpload(id, allow = () => {}) {
  const row = await transaction(async client => {
    const found = await themes.lockLine(client, id);
    await allow(found, client);
    return found;
  });
  if (!row.upload_path) throw reject(409, 'Upload the zip first.');
  await checkPackage(await storage.openFile(row.upload_path), row.order_number);
  const { rowCount } = await pool.query('UPDATE theme_orders SET upload_checked=TRUE WHERE id=$1 AND upload_path=$2', [id, row.upload_path]);
  if (!rowCount) throw reject(409, 'The order changed during the upload. Refresh the list and upload again.');
  return { ok: true };
}

// Returns the files that are no longer needed.
async function release(client, row, vinLast4, adminId) {
  themes.requirePaid(row);
  if (!row.upload_path || !row.upload_checked) throw reject(409, 'Upload the zip first.');
  if (vinLast4 !== row.vin.slice(-4)) throw reject(409, 'The VIN on this order changed. Refresh the list.');
  // Someone who already had files gets the email about the new version instead.
  const version = await versions.latest(client);
  const isNewVersion = Boolean(row.file_path && version && row.release_id !== version.id);
  await client.query("UPDATE theme_orders SET state='ready',file_path=upload_path,upload_path=NULL,upload_checked=FALSE,release_id=$2 WHERE id=$1", [row.id, version?.id || null]);
  await client.query('DELETE FROM theme_update_drafts WHERE theme_order_id=$1', [row.updates_id]);
  await themes.queueEmail(client, row.id, isNewVersion ? 'update' : 'ready');
  const { rowCount: unfinished } = await client.query(
    `SELECT 1 FROM order_items i LEFT JOIN theme_orders t ON t.order_item_id=i.id
     WHERE i.order_id=$1 AND t.state IS DISTINCT FROM 'ready' LIMIT 1`, [row.order_id]
  );
  // A card is still to be shipped, so that order goes on under Orders.
  const { rowCount: cards } = await client.query('SELECT 1 FROM theme_orders WHERE order_id=$1 AND (sd_card OR restore_card) LIMIT 1', [row.order_id]);
  if (!unfinished && !cards) await themes.setOrderStatus(client, row.order_id, ['paid', 'in_build'], 'delivered', 'Theme files are ready to download', adminId);
  return row.file_path ? [row.file_path] : [];
}

module.exports = { handle, removeFiles, startUpload, checkUpload, release };
