const crypto = require('node:crypto');
const storage = require('./theme-storage');
const { sanitizeText } = require('./security');
const { photos: SLOTS, upgrade, update } = require('../../frontend/src/lib/mmiThemeOptions.json');
const { themeProduct } = require('../../frontend/src/lib/mmiThemePrice');

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PAID = "('paid','in_build','quality_check','shipped','delivered')";
const reject = (status, message) => Object.assign(new Error(message), { status });
const isUpdateItem = item => [upgrade.productType, update.productType].includes(item?.config?.productType);

// Platinum members update a card, Gold owners upgrade it to Platinum.
const updateProduct = card => (card.tier === 'platinum' || card.member ? update : upgrade);

// A card can be updated once it is ready, while no other paid update of it
// exists. The newest card is then the one to update.
const CAN_UPDATE = `o.status IN ${PAID} AND t.state='ready' AND NOT t.downloads_stopped
  AND NOT EXISTS(SELECT 1 FROM theme_orders n JOIN orders p ON p.id=n.order_id WHERE n.updates_id=t.id AND p.status IN ${PAID})`;

// A new Platinum order needs the photos after payment.
const NEEDS_PHOTOS = `t.tier='platinum' AND t.update_photos IS NULL AND NOT t.downloads_stopped AND o.status IN ${PAID}`;

async function findCard(client, id, customerId) {
  const { rows: [card] } = await client.query(
    `SELECT t.*,c.platinum AS member,(${CAN_UPDATE}) AS can_update,(${NEEDS_PHOTOS}) AS needs_photos FROM theme_orders t JOIN orders o ON o.id=t.order_id JOIN customers c ON c.id=o.customer_id
     WHERE t.id=$1 AND c.id=$2 FOR UPDATE OF t`, [id, customerId]
  );
  if (!card) throw reject(404, 'Order not found.');
  if (!card.can_update && !card.needs_photos) throw reject(403, 'This card cannot be updated right now. Please contact service@whossteering.com with your order number.');
  return card;
}

async function draftOf(client, id) {
  await client.query('INSERT INTO theme_update_drafts(theme_order_id) VALUES($1) ON CONFLICT DO NOTHING', [id]);
  return (await client.query('SELECT * FROM theme_update_drafts WHERE theme_order_id=$1 FOR UPDATE', [id])).rows[0];
}

const savePhotos = (client, id, photos) => client.query('UPDATE theme_update_drafts SET photos=$2 WHERE theme_order_id=$1', [id, photos]);

function readSlot(slot) {
  if (!SLOTS.some(photo => photo.id === slot)) throw reject(400, 'Choose one of the listed photos.');
  return slot;
}

// Returns the upload link, and the photo it replaces unless an order uses it.
async function startPhoto(client, id, customerId, slotName) {
  const slot = readSlot(slotName);
  const card = await findCard(client, id, customerId);
  const { photos } = await draftOf(client, card.id);
  const path = `photos/${crypto.randomUUID()}.jpg`;
  const old = photos[slot]?.path;
  const { rowCount: inUse } = await client.query('SELECT 1 FROM theme_orders WHERE updates_id=$1 AND update_photos->>$2=$3 LIMIT 1', [card.id, slot, old || '']);
  await savePhotos(client, card.id, { ...photos, [slot]: { path, checked: false } });
  return { path, obsolete: old && !inUse ? [old] : [] };
}

async function checkPhoto(client, id, customerId, slotName) {
  const slot = readSlot(slotName);
  const card = await findCard(client, id, customerId);
  const { photos } = await draftOf(client, card.id);
  if (!photos[slot]) throw reject(409, 'Choose the photo again.');
  const file = await storage.openFile(photos[slot].path);
  const start = await file.read(0, 3);
  if (file.size > MAX_PHOTO_BYTES || start.toString('hex') !== 'ffd8ff') throw reject(400, 'This photo could not be read. Choose another one.');
  await savePhotos(client, card.id, { ...photos, [slot]: { ...photos[slot], checked: true } });
}

const photoPaths = draft => Object.fromEntries(SLOTS.map(({ id }) => [id, draft.photos[id].path]));

// Photos of a paid Platinum order go straight to that order. For an update
// they wait in the draft until it is paid.
async function submit(client, id, customerId, text) {
  const card = await findCard(client, id, customerId);
  const draft = await draftOf(client, card.id);
  requireAllPhotos(draft);
  const note = sanitizeText(text, 1500);
  if (card.needs_photos) {
    await client.query('UPDATE theme_orders SET update_photos=$2,update_note=$3,photo_request=NULL WHERE id=$1', [card.id, photoPaths(draft), note]);
    await client.query('DELETE FROM theme_update_drafts WHERE theme_order_id=$1', [card.id]);
  } else {
    await client.query('UPDATE theme_update_drafts SET note=$2 WHERE theme_order_id=$1', [card.id, note]);
  }
}

// Gives the photos back to the customer, who then replaces only the bad ones.
async function requestPhotos(client, row, text) {
  const request = sanitizeText(text, 500);
  if (!request) throw reject(400, 'Write which photo you need again, and why.');
  if (!row.update_photos) throw reject(409, 'The customer has not sent the photos yet.');
  const photos = Object.fromEntries(Object.entries(row.update_photos).map(([slot, path]) => [slot, { path, checked: true }]));
  await client.query(`INSERT INTO theme_update_drafts(theme_order_id,note,photos) VALUES($1,$2,$3)
    ON CONFLICT (theme_order_id) DO UPDATE SET note=EXCLUDED.note,photos=EXCLUDED.photos`, [row.id, row.update_note || '', photos]);
  await client.query('UPDATE theme_orders SET update_photos=NULL,photo_request=$2 WHERE id=$1', [row.id, request]);
}

function requireAllPhotos(draft) {
  const missing = SLOTS.filter(photo => !draft.photos[photo.id]?.checked).map(photo => photo.label);
  if (missing.length) throw reject(400, `Still missing: ${missing.join(', ')}.`);
}

// The car and the VIN come from the card that is updated, never from the cart.
async function checkoutLine(client, item, customerId) {
  const id = String(item.config.themeOrderId || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw reject(400, 'Choose the card to update again.');
  if ((item.quantity ?? 1) !== 1) throw reject(400, 'Add one update for each card.');
  const card = await findCard(client, id, customerId);
  if (!card.can_update || updateProduct(card).productType !== item.config.productType) throw reject(409, 'This order changed. Remove it from your cart and choose it again in your account.');
  const draft = await draftOf(client, card.id);
  requireAllPhotos(draft);
  return {
    ...themeProduct(item.config), tier: 'platinum', sdCard: item.config.sdCard === true, restoreCard: item.config.restoreCard === true, mmiVersion: card.mmi_version,
    car: card.car, color: card.color, optics: card.optics, vin: card.vin,
    updatesId: card.id, updateNote: draft.note,
    updatePhotos: photoPaths(draft),
  };
}

const photoLinks = row => Promise.all(SLOTS.filter(photo => row.update_photos?.[photo.id]).map(async photo => ({
  label: photo.label,
  url: await storage.downloadUrl(row.update_photos[photo.id], 600, `${row.order_number}-${photo.id}.jpg`),
})));

module.exports = { CAN_UPDATE, NEEDS_PHOTOS, updateProduct, isUpdateItem, startPhoto, checkPhoto, submit, requestPhotos, checkoutLine, photoLinks };
