// New versions of the themes, for customers who already have theirs.
const pool = require('../db/pool');
const { sanitizeText } = require('./security');
const { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber } = require('./email-theme');
const { cars } = require('../../frontend/src/lib/mmiThemeOptions.json');

const PAID = "('paid','in_build','quality_check','shipped','delivered')";
const reject = (status, message) => Object.assign(new Error(message), { status });
const RESTART = {
  press: ['A6, A7, S6, S7, RS6 and RS7', 'press MENU, the control knob and the top-right softkey together'],
  hold: ['A8 and S8', 'hold TONE, the control knob and the top-right softkey together, then release'],
};

// Released orders without the newest version. An order that a paid upgrade or
// card update replaced is left out. Needs theme_orders t and orders o.
const NEEDS_VERSION = `o.status IN ${PAID} AND t.state='ready' AND t.file_path IS NOT NULL AND NOT t.downloads_stopped
  AND t.release_id IS DISTINCT FROM (SELECT id FROM theme_releases ORDER BY created_at DESC LIMIT 1)
  AND EXISTS(SELECT 1 FROM theme_releases)
  AND NOT EXISTS(SELECT 1 FROM theme_orders n JOIN orders p ON p.id=n.order_id WHERE n.updates_id=t.id AND p.status IN ${PAID})`;

const latest = async (db = pool) => (await db.query('SELECT * FROM theme_releases ORDER BY created_at DESC LIMIT 1')).rows[0] || null;
const changeList = version => version.changes.split('\n').map(line => line.trim()).filter(Boolean);

function read(body) {
  const name = sanitizeText(body?.name, 40);
  const changes = String(body?.changes || '').split('\n').map(line => sanitizeText(line, 300).replace(/^[-•*]\s*/, '')).filter(Boolean).slice(0, 20).join('\n');
  if (!name) throw reject(400, 'Give the update a name, such as Version 1.1.');
  if (!changes) throw reject(400, 'Write what is new, one change per line.');
  return { name, changes };
}

function updateEmail(row, version) {
  const subject = 'An update for your MMI themes is ready';
  const own = cars.find(car => car.id === row.car).restart;
  const list = (tag, items) => `<${tag} style="margin:0 0 16px;padding-left:22px">${items.map(item => `<li style="margin:0 0 8px">${item}</li>`).join('')}</${tag}>`;
  return {
    subject,
    html: `${emailHeading(subject)}<p>${emailOrderNumber(row.order_number)}</p><p>${escapeHtml(row.detail)}</p>
      <p>The version you have is good and keeps working. The newest one, ${escapeHtml(version.name)}, is even better, and it is included with your order.</p>
      <h2>What’s new</h2>${list('ul', changeList(version).map(escapeHtml))}
      <h2>How to install it</h2>
      ${list('ol', [
        'On a computer, sign in to your account and get your theme again. It now holds the newest version. In Chrome or Edge, “Put on SD card” does the copying for you.',
        'You can use the same SD card. Erase the old files first, so only the new ones are on it.',
        'Park somewhere safe with enough time. The install can take up to 35 minutes, and the MMI must stay on the whole time.',
        'Turn the MMI on, wait 3 full minutes, then put the card in.',
        'If the screen asks for a restart, leave the card in and restart the MMI as shown below. If it doesn’t ask, just let it work.',
        'When it says “Install complete”, take the card out and restart the MMI as shown below.',
        'If it says “Not finished”, restart the MMI, wait 3 minutes and put the card in again. It carries on where it stopped.',
      ])}
      <h2>How to restart the MMI</h2>
      ${list('ul', Object.entries(RESTART).map(([way, [models, keys]]) => `<strong>${models}${way === own ? ' (your car)' : ''}:</strong> ${keys}.`))}
      ${emailButton('Get the update', `${SITE}/account`)}
      <p>You don’t need to go back to the original Audi look first. The files are for the Audi with VIN ending ${escapeHtml(row.vin.slice(-4))}.</p>
      <p>Happy with what you have? Then you don’t need to do anything.</p>
      <p style="font-size:14px;margin:0"><a href="${SITE}/products/audi-mmi-3g-themes/install?car=${escapeHtml(row.car)}">All install steps</a>. <a href="${SITE}/products/audi-mmi-3g-themes/install?car=${escapeHtml(row.car)}#video">Watch a first install</a>. Need help? <a href="mailto:service@whossteering.com">Contact support</a>.</p>`,
  };
}

module.exports = { NEEDS_VERSION, latest, changeList, read, updateEmail };
