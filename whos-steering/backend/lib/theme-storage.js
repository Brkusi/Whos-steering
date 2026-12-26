const { createClient } = require('@supabase/supabase-js');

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

async function uploadUrl(path) {
  await ensureBucket();
  return unwrap(await bucket().createSignedUploadUrl(path)).signedUrl;
}

async function downloadUrl(path, seconds, filename) {
  return unwrap(await bucket().createSignedUrl(path, seconds, { download: filename })).signedUrl;
}

async function remove(path) {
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

module.exports = { ensureBucket, uploadUrl, downloadUrl, remove, openFile };
