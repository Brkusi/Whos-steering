const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const r2 = require('../lib/r2');
const storage = require('../lib/theme-storage');

const SUPABASE = { SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' };
const settings = values => Object.assign(process.env, { R2_BUCKET_URL: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', ...SUPABASE, ...values });
const KEYS = { R2_ACCESS_KEY_ID: 'AKIDEXAMPLE', R2_SECRET_ACCESS_KEY: 'example-secret' };

test('a signed link matches the one from the AWS library', () => {
  // Spaces and a line break around a pasted value must not matter.
  settings({ ...KEYS, R2_BUCKET_URL: ' https://abc123.r2.cloudflarestorage.com/theme-downloads/\n' });
  const link = r2.link('GET', 'restore/a b.zip', 600, { 'response-content-disposition': 'attachment; filename="WhosSteering (1).zip"' }, new Date('2026-12-26T23:00:00Z'));
  assert.ok(link.startsWith('https://abc123.r2.cloudflarestorage.com/theme-downloads/restore/a%20b.zip?'));
  assert.equal(new URL(link).searchParams.get('X-Amz-Signature'), 'a249a189f1595a72246bc6c7696369a5b8aee14dd182aabe59d2cfcc69bd47cd');
  assert.ok(!link.includes('example-secret'));
});

test('new files go to R2 only when all three settings are there', async () => {
  settings({});
  assert.match(storage.newPath('zip', 'restore/'), /^restore\/[\w-]{36}\.zip$/);
  settings(KEYS);
  assert.match(storage.newPath('zip'), /^[\w-]{36}\.zip$/);
  assert.deepEqual(await storage.readiness(), [{ label: 'Cloudflare R2 settings in Render: R2_BUCKET_URL', ready: false }]);
  settings({ ...KEYS, R2_BUCKET_URL: 'https://abc123.r2.cloudflarestorage.com/theme-downloads' });
  assert.match(storage.newPath('jpg', 'photos/'), /^r2\/photos\/[\w-]{36}\.jpg$/);
});

test('files are stored, read in parts, downloaded and deleted in R2', async t => {
  const files = new Map();
  let allowed = 'https://whossteering.com';
  let refuse = false;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.method === 'OPTIONS') return res.writeHead(allowed ? 204 : 403, allowed ? { 'access-control-allow-origin': allowed } : {}).end();
    if (refuse) return res.writeHead(403).end();
    if (req.method === 'PUT') { files.set(url.pathname, Buffer.concat(chunks)); return res.end(); }
    if (req.method === 'DELETE') { files.delete(url.pathname); return res.writeHead(204).end(); }
    const file = files.get(url.pathname);
    if (!file) return res.writeHead(404).end();
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '') || [];
    if (!from) return res.end(file);
    return res.writeHead(206, { 'content-range': `bytes ${from}-${to}/${file.length}` }).end(file.subarray(Number(from), Number(to) + 1));
  });
  await new Promise(resolve => server.listen(0, resolve));
  t.after(() => server.close());
  settings({ ...KEYS, R2_BUCKET_URL: `http://localhost:${server.address().port}/theme-downloads` });
  t.mock.method(console, 'error', () => {});

  const path = storage.newPath('zip');
  await fetch(await storage.uploadUrl(path), { method: 'PUT', body: 'hello theme' });
  assert.deepEqual([...files.keys()], [`/theme-downloads/${path.slice(3)}`]);
  const file = await storage.openFile(path);
  assert.equal(file.size, 11);
  assert.equal((await file.read(6, 50)).toString(), 'theme');
  const download = new URL(await storage.downloadUrl(path, 600, 'WhosSteering-WS-1001-1.zip'));
  assert.equal(download.searchParams.get('response-content-disposition'), 'attachment; filename="WhosSteering-WS-1001-1.zip"');
  assert.equal(download.searchParams.get('X-Amz-Expires'), '600');
  await storage.remove(path);
  assert.equal(files.size, 0);

  const ready = async () => (await storage.readiness()).map(item => item.ready);
  assert.deepEqual(await ready(), [true, true]);
  assert.equal(files.size, 0);
  allowed = '';
  assert.deepEqual(await ready(), [true, false]);
  allowed = 'https://whossteering.com';
  refuse = true;
  assert.deepEqual(await ready(), [false, true]);
});
