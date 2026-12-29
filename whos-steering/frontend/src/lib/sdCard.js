// Puts the files of a zip straight onto an SD card. Works in Chrome and Edge on
// a computer; Brave turns this off, and other browsers and phones don't have it.
export const canWriteCards = () => typeof window.showDirectoryPicker === 'function' && typeof window.DecompressionStream === 'function' &&
  !navigator.userAgentData?.mobile && !/Android|iPhone|iPad/i.test(navigator.userAgent);

// What Windows, macOS and cameras leave on an empty card.
const SYSTEM = /^(\.|System Volume Information$|\$RECYCLE\.BIN$|LOST\.DIR$|DCIM$)/i;
const OURS = /^(run\.sh|copie_scr\.sh|ws\.pub|themes\.wspack|lib|bin|reader|restart|update|README\.txt|[\w-]*log\.txt)$/i;
const MARKS = /^(run\.sh|ws\.pub|themes\.wspack|reader|restart)$/i;
// The MMI starts a card with this file, so an unfinished card must not have it.
const STARTER = 'copie_scr.sh';

const CRC = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});
export function crc32(bytes) {
  let crc = -1;
  for (let at = 0; at < bytes.length; at++) crc = CRC[(crc ^ bytes[at]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

export function readZip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('The download was incomplete. Please try again.');
  const files = [];
  let at = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0; count--) {
    const nameLength = view.getUint16(at + 28, true);
    const path = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)).replaceAll('\\', '/').split('/');
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    if (path.some(part => part === '..' || part === '.') || path[0] === '') throw new Error('This download has an unexpected file in it.');
    if (path[path.length - 1]) {
      files.push({ path, method: view.getUint16(at + 10, true), crc: view.getUint32(at + 16, true), data: new Uint8Array(buffer, start, view.getUint32(at + 20, true)) });
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  if (!files.some(file => file.path.join('/') === 'run.sh')) throw new Error('This download is not a complete card.');
  return files;
}

const unpack = async ({ method, data }) => (method === 0 ? data
  : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new window.DecompressionStream('deflate-raw'))).arrayBuffer()));

// { names, ours }: what is on the card, and whether it is one of our cards.
export async function cardContents(card) {
  const names = [];
  for await (const name of card.keys()) if (!SYSTEM.test(name)) names.push(name);
  return { names, ours: names.includes(STARTER) || (names.some(name => MARKS.test(name)) && names.every(name => OURS.test(name))) };
}

export async function eraseCard(card, names) {
  // The starter first: if this stops halfway, the MMI ignores the card.
  for (const name of [...names].sort((a, b) => (b === STARTER) - (a === STARTER))) await card.removeEntry(name, { recursive: true });
}

// Writes every file and reads it back. Returns how many files are on the card.
export async function writeCard(card, unsorted, onProgress) {
  const files = [...unsorted].sort((a, b) => (a.path[0] === STARTER) - (b.path[0] === STARTER));
  const total = files.reduce((sum, file) => sum + file.data.length, 0);
  let done = 0;
  for (const file of files) {
    let folder = card;
    for (const part of file.path.slice(0, -1)) folder = await folder.getDirectoryHandle(part, { create: true });
    const bytes = await unpack(file);
    if (crc32(bytes) !== file.crc) throw new Error('The download was damaged on the way. Please try again.');
    const handle = await folder.getFileHandle(file.path[file.path.length - 1], { create: true });
    const writer = await handle.createWritable();
    await writer.write(bytes);
    await writer.close();
    if (crc32(new Uint8Array(await (await handle.getFile()).arrayBuffer())) !== file.crc) throw new Error('A file did not arrive on the card correctly. Format the card and try again, or use another card.');
    done += file.data.length;
    onProgress?.(done / total);
  }
  return files.length;
}

export function cardProblem(error) {
  return {
    QuotaExceededError: 'The card is full. Use an empty card.',
    NoModificationAllowedError: 'The card can’t be written. Check the small lock switch on its side.',
    NotAllowedError: 'Your browser did not allow writing to the card. Try again and choose “Save changes” or “Allow”, or use Download zip.',
    NotFoundError: 'The card is gone. Put it back in and start again.',
    AbortError: 'Your browser stopped a file. Use Download zip instead.',
  }[error.name] || error.message;
}
