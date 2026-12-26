const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const r2 = require('./r2');

// New files go to Cloudflare R2 once its settings are in Render. Their path starts
// with r2/. Files from before stay in the Supabase bucket and keep working.
const R2 = 'r2/';
const SITE = 'https://whossteering.com';
const inR2 = path => path.startsWith(R2);
const r2Key = path => path.slice(R2.length);

const BUCKET = 'theme-downloads';
let client;
function bucket() {
  return storage().from(BUCKET);
}
function storage() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) throw new Error('File storage is not configured');
  client ||= createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  return client.storage;
}
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

async function ensureBucket() {
  const { data, error } = await storage().getBucket(BUCKET);
  if (data) {
    if (data.public) throw new Error(`The storage bucket ${BUCKET} is public. Make it private first.`);
    return;
  }
  if (Number(error?.statusCode ?? error?.status) !== 404 && !/not found/i.test(error?.message || '')) throw error;
  unwrap(await storage().createBucket(BUCKET, { public: false }));
}

const newPath = (extension, folder = '') => `${r2.missing().length ? '' : R2}${folder}${crypto.randomUUID()}.${extension}`;

async function uploadUrl(path) {
  if (inR2(path)) return r2.uploadUrl(r2Key(path));
  await ensureBucket();
  return unwrap(await bucket().createSignedUploadUrl(path)).signedUrl;
}

async function downloadUrl(path, seconds, filename) {
  if (inR2(path)) return r2.downloadUrl(r2Key(path), seconds, filename);
  return unwrap(await bucket().createSignedUrl(path, seconds, { download: filename })).signedUrl;
}

async function remove(path) {
  if (inR2(path)) { await r2.remove(r2Key(path)); return; }
  unwrap(await bucket().remove([path]));
}

// Reads parts of a stored file, so checking a zip does not pull it into memory.
async function openFile(path) {
  const url = await downloadUrl(path, 300, 'check.zip');
  async function request(range) {
    const response = await fetch(url, { headers: { Range: range }, signal: AbortSignal.timeout(60000) });
    if (response.status !== 206) {
      await response.body?.cancel();
      throw new Error(`Storage answered ${response.status} to a partial read`);
    }
    return response;
  }
  const first = await request('bytes=0-0');
  await first.arrayBuffer();
  const size = Number(first.headers.get('content-range')?.split('/')[1]);
  if (!Number.isSafeInteger(size)) throw new Error('Storage did not report the file size');
  return {
    size,
    read: async (start, length) => Buffer.from(await (await request(`bytes=${start}-${Math.min(size, start + length) - 1}`)).arrayBuffer()),
  };
}

// What Admin lists under file storage.
async function readiness() {
  const check = async (label, work) => ({ label, ready: await work().then(() => true, error => {
    console.error(`${label} is not ready:`, error.message);
    return false;
  }) });
  const missing = r2.missing();
  if (missing.length === r2.NAMES.length) return [await check('Private file storage (Supabase)', ensureBucket)];
  if (missing.length) return [{ label: `Cloudflare R2 settings in Render: ${missing.join(', ')}`, ready: false }];
  return Promise.all([
    check('Private file storage (Cloudflare R2)', async () => r2.checkAccess()),
    check('Cloudflare R2 CORS policy for the website', async () => r2.checkWebsite(SITE)),
  ]);
}

module.exports = { readiness, newPath, uploadUrl, downloadUrl, remove, openFile };
