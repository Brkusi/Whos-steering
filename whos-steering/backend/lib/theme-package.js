const zlib = require('node:zlib');

const MAX_BYTES = 100 * 1024 * 1024;
const PACK = 'themes.wspack';
const REQUIRED = ['run.sh', 'ws.pub', PACK];
const RESTORE = ['restart/go-on.sh', 'run.sh', 'copie_scr.sh'];
const reject = message => Object.assign(new Error(message), { status: 400 });

async function readDirectory(file) {
  const tailStart = Math.max(0, file.size - 65557);
  const tail = await file.read(tailStart, file.size - tailStart);
  const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > tail.length) throw reject('This is not a complete zip file.');
  const directory = await file.read(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12));
  const entries = new Map();
  for (let at = 0; at + 46 <= directory.length && directory.readUInt32LE(at) === 0x02014b50;) {
    const nameLength = directory.readUInt16LE(at + 28);
    const name = directory.toString('utf8', at + 46, at + 46 + nameLength).replaceAll('\\', '/');
    entries.set(name, { method: directory.readUInt16LE(at + 10), offset: directory.readUInt32LE(at + 42) });
    at += 46 + nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
  }
  return entries;
}

// The order tool writes the order number in clear text at the start of the
// locked package. Nothing is unlocked here and no key is involved.
async function readOrderNumber(file, entry) {
  const local = await file.read(entry.offset, 30);
  const dataStart = entry.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  const raw = await file.read(dataStart, 65536);
  if (![0, 8].includes(entry.method)) throw reject('This zip uses an unsupported compression. Use the normal Windows zip.');
  const start = entry.method === 8 ? zlib.inflateRawSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH }) : raw;
  if (start.toString('latin1', 0, 8) !== 'WSPACK02') throw reject('The theme package in this zip is not one from the order tool.');
  return start.toString('utf8', 12, 12 + start.readUInt32BE(8)).match(/^order=(.+)$/m)?.[1];
}

// The restore card is one file for every customer, so it must not be a theme package.
async function checkRestoreCard(file) {
  if (file.size > MAX_BYTES) throw reject('The zip is larger than 100 MB.');
  const names = [...(await readDirectory(file)).keys()];
  if (names.some(name => /\.pem$/i.test(name) || name.endsWith(PACK) || name.endsWith('ws.pub'))) throw reject('This is a theme package, not the restore card.');
  if (RESTORE.some(name => !names.includes(name))) {
    throw reject(names.some(name => name.endsWith(`/${RESTORE[0]}`))
      ? 'The files are inside a folder. Upload the restore card zip as it is.'
      : 'This is not the restore card zip.');
  }
}

async function checkPackage(file, orderNumber) {
  if (file.size > MAX_BYTES) throw reject('The zip is larger than 100 MB.');
  const entries = await readDirectory(file);
  const names = [...entries.keys()];
  if (names.some(name => /(^|\/)master[^/]*\.pem$/i.test(name))) throw reject('This zip contains your master key. Do not send it to anyone. Make the zip again without the key.');
  if (REQUIRED.some(name => !entries.has(name))) {
    throw reject(names.some(name => name.endsWith(`/${PACK}`))
      ? 'The files are inside a folder. Open that folder, select everything in it and zip that.'
      : 'This is not a finished order package. Upload the zip of the folder the order tool made.');
  }
  const packed = await readOrderNumber(file, entries.get(PACK));
  if (packed !== orderNumber) throw reject(`This package was made for order ${packed || 'unknown'}, not for ${orderNumber}.`);
}

module.exports = { checkPackage, checkRestoreCard };
