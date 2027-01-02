const fs = require('node:fs/promises');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const { mailReady, sendEmail } = require('./mail');
const { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber } = require('./email-theme');
const options = require('../../frontend/src/lib/mmiThemeOptions.json');
const installVideos = require('../../frontend/src/lib/installVideos.json');
const { normalizeVin, isAudiVin } = require('../../frontend/src/lib/vin');
const { isThemeType, themeProduct } = require('../../frontend/src/lib/mmiThemePrice');
const { sanitizeText } = require('./security');
const updates = require('./theme-updates');
const versions = require('./theme-versions');
const { registerMmiPromos } = require('./mmi-promos');

const PAID_STATUSES = ['paid', 'in_build', 'quality_check', 'shipped', 'delivered'];
const reject = (status, message) => Object.assign(new Error(message), { status });
const isThemeItem = item => isThemeType(item?.config?.productType);
const carLabel = id => {
  const car = options.cars.find(option => option.id === id);
  return `Audi ${car.label} ${car.fits || car.years}`;
};
// The name of the theme zip on the company PC.
const carZip = line => {
  const car = options.cars.find(option => option.id === line.car);
  return `${car.label} (${car.chassis}, ${car.years.replace('–', '-')}) - ${line.color} - ${line.optics}.zip`;
};
const themeDetail = line => `${line.is_test ? 'TEST ORDER · ' : ''}${[carLabel(line.car), line.color, line.optics].filter(Boolean).join(' · ')}`;

let initialization;
function initialize() {
  initialization ||= (async () => {
    const migrations = await Promise.all(['20261226_theme_orders.sql', '20261226_theme_updates.sql', '20261226_theme_packages.sql', '20261226_theme_restore.sql', '20261226_theme_helper.sql', '20261226_theme_test_order.sql', '20261227_mmi_promos.sql', '20261229_theme_releases.sql']
      .map(name => fs.readFile(path.join(__dirname, '../db/migrations', name), 'utf8')));
    await transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(8391207)');
      for (const migration of migrations) await client.query(migration);
      await registerMmiPromos(client);
    });
  })().catch(error => {
    initialization = null;
    throw error;
  });
  return initialization;
}

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function getSettings(db = pool) {
  await initialize();
  return (await db.query('SELECT * FROM theme_settings WHERE singleton')).rows[0];
}

function readVin({ vin, vinRepeat, vinConfirmed } = {}) {
  const clean = normalizeVin(vin);
  if (!isAudiVin(clean)) throw reject(400, 'Enter the 17-character VIN of your Audi.');
  if (clean !== normalizeVin(vinRepeat)) throw reject(400, 'The two VINs do not match.');
  if (vinConfirmed !== true) throw reject(400, 'Confirm that the VIN is correct and belongs to your car.');
  return clean;
}

// Everything about a theme line is decided here, from the database and the
// signed login. Nothing the browser says about price or ownership is trusted.
async function prepareCheckout(authorization, cartItems) {
  let userId;
  try {
    userId = jwt.verify(String(authorization || '').replace(/^Bearer /, ''), process.env.JWT_SECRET).id;
  } catch {
    throw reject(401, 'Sign in to your account to order a theme package.');
  }
  const settings = await getSettings();
  if (!settings.sales_open && cartItems.some(item => isThemeItem(item) && !updates.isUpdateItem(item))) throw reject(409, 'Theme packages are not on sale yet.');
  const { rows: [customer] } = await pool.query('SELECT id,email FROM customers WHERE id=$1', [userId]);
  if (!customer) throw reject(401, 'Sign in to your account to order a theme package.');

  const lines = new Map();
  for (const item of cartItems.filter(isThemeItem)) {
    const product = themeProduct(item.config);
    if (!product) throw reject(400, 'Choose Gold or Platinum again.');
    if (Math.round(Number(item.price) * 100) !== product.priceCents) {
      throw reject(409, 'The price changed. Remove the MMI package from your cart and add it again.');
    }
    if (updates.isUpdateItem(item)) {
      const line = await transaction(client => updates.checkoutLine(client, item, customer.id));
      if ([...lines.values()].some(other => other.updatesId === line.updatesId)) throw reject(400, 'Add one update for each card.');
      lines.set(item, line);
      continue;
    }
    const { car } = item.config;
    // Platinum is made from the customer's photos, so it has no color or trim.
    const [color, optics] = item.config.tier === 'platinum' ? ['', ''] : [item.config.color, item.config.optics];
    if (!options.cars.some(option => option.id === car)) throw reject(400, 'Choose your car again.');
    if (item.config.tier !== 'platinum' && (!options.colors.includes(color) || !options.optics.includes(optics))) throw reject(400, 'Choose your color and trim again.');
    if ((item.quantity ?? 1) !== 1) throw reject(400, 'Add one theme package for each car.');
    if (item.config.factorySoftware !== true) throw reject(400, 'Confirm that your MMI runs unmodified factory software.');
    lines.set(item, { ...product, tier: item.config.tier, sdCard: item.config.sdCard === true, restoreCard: item.config.restoreCard === true, car, color, optics, mmiVersion: sanitizeText(item.config.mmiVersion, 60) || null, vin: readVin(item) });
  }
  return { email: customer.email, lines };
}

const shipsCard = line => line.sdCard || line.restoreCard;

// Cards ship within the contiguous United States only.
function checkCardAddress(lines, address) {
  if (![...lines.values()].some(shipsCard)) return;
  if (!['name', 'address1', 'city', 'state', 'zip'].every(key => String(address?.[key] || '').trim())) throw reject(400, 'Enter the shipping address for your card.');
  const outside = /^(AK|HI|PR|GU|VI|AS|MP|AA|AE|AP|alaska|hawaii|puerto rico|guam|(u\.?s\.? )?virgin islands|american samoa|northern mariana islands)$/i;
  if (address.country !== 'US' || outside.test(address.state.trim())) throw reject(400, 'We ship cards within the contiguous United States only. Choose the download without a card instead.');
}

async function saveLines(client, orderId, lines) {
  const { rows: [{ number }] } = await client.query("SELECT nextval('theme_order_number_seq') AS number");
  for (const [index, line] of lines.entries()) {
    await client.query(
      `INSERT INTO theme_orders(order_id,order_item_id,order_number,car,color,optics,vin,updates_id,update_note,update_photos,tier,sd_card,restore_card,mmi_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [orderId, line.orderItemId, `WS-${number}-${index + 1}`, line.car, line.color, line.optics, line.vin, line.updatesId || null, line.updateNote || null, line.updatePhotos || null, line.tier, line.sdCard, line.restoreCard, line.mmiVersion]
    );
  }
}

function publicState(row) {
  if (['refunded', 'cancelled'].includes(row.order_status)) return 'refunded';
  if (!PAID_STATUSES.includes(row.order_status)) return 'waiting_payment';
  if (row.downloads_stopped) return 'stopped';
  return { queued: 'preparing', preparing: 'preparing' }[row.state] || row.state;
}

const canCorrectVin = row => PAID_STATUSES.includes(row.order_status) && !row.downloads_stopped && ['queued', 'vin_problem'].includes(row.state);

// Locks the order first, in the same order as cancellation and refunds.
async function lockLine(client, id) {
  await client.query('SELECT id FROM orders WHERE id=(SELECT order_id FROM theme_orders WHERE id=$1) FOR UPDATE', [id]);
  const { rows: [row] } = await client.query(
    `SELECT t.*,o.status AS order_status,o.customer_id FROM theme_orders t JOIN orders o ON o.id=t.order_id
     WHERE t.id=$1 FOR UPDATE OF t`, [id]
  );
  if (!row) throw reject(404, 'Order not found.');
  return row;
}

function requirePaid(row) {
  if (!PAID_STATUSES.includes(row.order_status)) throw reject(409, 'This order is not paid, or it was refunded.');
}

async function setOrderStatus(client, orderId, from, to, note, adminId) {
  const { rowCount } = await client.query('UPDATE orders SET status=$2,updated_at=NOW() WHERE id=$1 AND status=ANY($3)', [orderId, to, from]);
  if (rowCount) {
    await client.query('INSERT INTO order_status_history(order_id,to_status,note,changed_by) VALUES($1,$2,$3,$4)', [orderId, to, note, adminId]);
  }
}

// Closes the customer's cancellation and VIN correction before work begins.
async function startPreparing(client, row, adminId) {
  requirePaid(row);
  if (row.state === 'vin_problem') throw reject(409, 'Correct the VIN first.');
  const { rowCount } = await client.query("SELECT 1 FROM theme_vin_changes WHERE theme_order_id=$1 AND status='requested'", [row.id]);
  if (rowCount) throw reject(409, 'The customer asked for a VIN correction. Decide on it first.');
  if (row.state === 'queued') await client.query("UPDATE theme_orders SET state='preparing' WHERE id=$1", [row.id]);
  await setOrderStatus(client, row.order_id, ['paid'], 'in_build', 'Theme files are being prepared', adminId);
}

// A package locked to the old VIN is useless, so it goes away with that VIN.
async function changeVin(client, row, vin) {
  await client.query(
    `UPDATE theme_orders SET vin=$2,state=CASE WHEN state='vin_problem' THEN 'queued' WHEN state='ready' THEN 'preparing' ELSE state END,
       file_path=NULL,upload_path=NULL,upload_checked=FALSE,pending_email=NULL WHERE id=$1`, [row.id, vin]
  );
  return [row.file_path, row.upload_path].filter(Boolean);
}

async function queueEmail(client, id, kind) {
  await client.query(
    'UPDATE theme_orders SET pending_email=$2,email_sequence=email_sequence+1,email_attempts=0,email_next_at=now() WHERE id=$1', [id, kind]
  );
}

// Used by customer cancellation. Tolerates a database without theme tables.
async function workStarted(client, orderId) {
  const { rows: [{ ready }] } = await client.query("SELECT to_regclass('public.theme_orders') IS NOT NULL AS ready");
  if (!ready) return false;
  return (await client.query("SELECT 1 FROM theme_orders WHERE order_id=$1 AND state IN ('preparing','ready') LIMIT 1", [orderId])).rowCount > 0;
}

const PHOTO_GUIDE = `<a href="${SITE}/mmi-themes/platinum-photo-guide.pdf">See the photo guide (PDF)</a>`;

// For every customer, with a download or a prebuilt card. The card needs no computer, so its own video comes first.
function videoLinks(row) {
  const link = ({ id, label }) => `<a href="${SITE}/products/audi-mmi-3g-themes/install?car=${escapeHtml(row.car)}&amp;video=${id}#video">${label}</a>`;
  const card = installVideos.find(video => video.id === 'card');
  const download = installVideos.filter(video => video !== card).map(link).join(', ');
  return `<h2>Watch how to install it</h2>${row.sd_card ? `<p>With the card we ship to you: ${link(card)}</p><p>With the download: ${download}</p>` : `<p>Choose your device: ${download}</p>`}`;
}

function customerEmail(kind, row) {
  if (kind === 'update') return versions.updateEmail({ ...row, detail: themeDetail(row) }, { name: row.version_name, changes: row.version_changes });
  const [subject, body, button] = {
    photos: ['We need a better photo of your car', `Please log in and replace the photo. ${escapeHtml(row.photo_request || '')}</p><p>${PHOTO_GUIDE} for the right angles.`, 'Replace the photo'],
    paid: ['We are preparing your theme files', `We are preparing your files. They are locked to the car with the VIN ending ${row.vin.slice(-4)}. We will email you when they are ready to download.${row.tier === 'gold' ? ' It can take up to 12 hours after your payment, but it is typically quick.' : ''}`, 'View your order'],
    ...(row.tier === 'platinum' && !row.update_photos && { paid: ['Send us the photos of your car', `Thank you for your Platinum order. Please log in and send us six photos of your car. We make your artwork from them within 12 to 24 business hours after they arrive.</p><p>${PHOTO_GUIDE} before you take them.`, 'Send your photos'] }),
    ready: ['Your theme files are ready', `Download your theme files, factory restore file and SD card instructions from your account. The files are for the Audi with VIN ending ${row.vin.slice(-4)}.`, 'Go to your account'],
    vin_problem: ['Please check your VIN', `There is a problem with the VIN on your order. It ends in ${row.vin.slice(-4)}. Please log in and check it, so we can prepare your files.`, 'Check your VIN'],
  }[kind];
  return {
    subject,
    html: `${emailHeading(subject)}<p>${emailOrderNumber(row.order_number)}</p><p>${escapeHtml(themeDetail(row))}</p><p>${body}</p>${emailButton(button, `${SITE}/account`)}${['paid', 'ready'].includes(kind) ? videoLinks(row) : ''}<p style="font-size:14px;margin:0">Need help? <a href="mailto:service@whossteering.com">Contact support</a>.</p>`,
  };
}

// The email is due because of the saved state, not because a payment message
// arrived. A repeated webhook therefore cannot send it twice.
async function deliverNext() {
  return transaction(async client => {
    const { rows: [row] } = await client.query(
      `SELECT t.*,c.email,r.name AS version_name,r.changes AS version_changes
       FROM theme_orders t JOIN orders o ON o.id=t.order_id JOIN customers c ON c.id=o.customer_id LEFT JOIN theme_releases r ON r.id=t.release_id
       WHERE o.status=ANY($1) AND NOT t.downloads_stopped AND t.email_next_at<=now() AND (t.paid_email_sent_at IS NULL OR t.pending_email IS NOT NULL)
       ORDER BY t.email_next_at FOR UPDATE OF t SKIP LOCKED LIMIT 1`, [PAID_STATUSES]
    );
    if (!row) return false;
    const kind = row.paid_email_sent_at ? row.pending_email : 'paid';
    try {
      await sendEmail({ to: row.email, idempotencyKey: `theme-${row.id}-${kind}-${kind === 'paid' ? 0 : row.email_sequence}`, ...customerEmail(kind, row) });
    } catch (error) {
      console.error('Theme order email failed:', error.message);
      await client.query('UPDATE theme_orders SET email_attempts=email_attempts+1,email_next_at=now()+make_interval(secs=>LEAST(3600,30*power(2,LEAST(email_attempts,7)))) WHERE id=$1', [row.id]);
      return true;
    }
    await client.query(kind === 'paid'
      ? 'UPDATE theme_orders SET paid_email_sent_at=now(),email_attempts=0 WHERE id=$1'
      : 'UPDATE theme_orders SET pending_email=NULL,email_attempts=0 WHERE id=$1', [row.id]);
    return true;
  });
}

function start() {
  async function tick() {
    try {
      await initialize();
      if (mailReady()) {
        for (let count = 0; count < 20 && await deliverNext(); count++);
      }
    } catch (error) {
      console.error('Theme order worker failed:', error.message);
    } finally {
      setTimeout(tick, 20000).unref();
    }
  }
  tick();
}

module.exports = {
  PAID_STATUSES, reject, isThemeItem, carLabel, themeDetail, carZip, initialize, transaction, getSettings, readVin, prepareCheckout, shipsCard, checkCardAddress, saveLines,
  publicState, canCorrectVin, lockLine, requirePaid, setOrderStatus, startPreparing, changeVin, queueEmail, workStarted, customerEmail, deliverNext, start,
};
