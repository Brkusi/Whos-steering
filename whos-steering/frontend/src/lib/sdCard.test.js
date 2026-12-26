import { deflateRawSync } from 'node:zlib';
import { cardContents, crc32, readZip } from './sdCard';

const card = (...names) => ({ keys: async function* keys() { yield* names; } });
function zip(name, text) {
  const body = deflateRawSync(text);
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + body.length, 16);
  return Uint8Array.from(Buffer.concat([local, Buffer.from(name), body, central, Buffer.from(name), end])).buffer;
}

test('only an empty card or one of our own cards can be used', async () => {
  expect(await cardContents(card('System Volume Information', '.Trashes'))).toEqual({ names: [], ours: false });
  expect(await cardContents(card('copie_scr.sh', 'run.sh', 'photo.jpg'))).toMatchObject({ ours: true });
  expect(await cardContents(card('lib', 'run.sh', 'install-log.txt'))).toMatchObject({ ours: true });
  expect(await cardContents(card('lib', 'bin', 'README.txt'))).toMatchObject({ ours: false });
  expect(await cardContents(card('run.sh', 'taxes.pdf'))).toMatchObject({ ours: false });
});

test('the zip must be complete and stay on the card', () => {
  expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  global.TextDecoder ||= require('node:util').TextDecoder;
  expect(readZip(zip('run.sh', 'x'))).toHaveLength(1);
  expect(() => readZip(zip('../run.sh', 'x'))).toThrow('unexpected file');
  expect(() => readZip(zip('other.txt', 'x'))).toThrow('not a complete card');
  expect(() => readZip(new ArrayBuffer(40))).toThrow('incomplete');
});
