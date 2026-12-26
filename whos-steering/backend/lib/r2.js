// Cloudflare R2 through its S3 address. Every request is a signed link
// (AWS Signature Version 4), so the keys stay on this server.
const crypto = require('node:crypto');

const NAMES = ['R2_BUCKET_URL', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'];
const setting = name => (process.env[name] || '').trim();
const missing = () => NAMES.filter(name => !setting(name));

const sha256 = text => crypto.createHash('sha256').update(text).digest('hex');
const hmac = (key, text) => crypto.createHmac('sha256', key).update(text).digest();
const encode = text => encodeURIComponent(text).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

// R2_BUCKET_URL is the "S3 API" address of the bucket: https://ACCOUNT.r2.cloudflarestorage.com/BUCKET
function link(method, key, seconds, params = {}, now = new Date()) {
  const base = new URL(setting('R2_BUCKET_URL'));
  const bucket = base.pathname.replace(/\/+$/, '');
  if (!bucket) throw new Error('R2_BUCKET_URL has no bucket name at its end');
  const path = [bucket, ...key.split('/').filter(Boolean).map(encode)].join('/');
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = time.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const query = Object.entries({
    ...params,
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${setting('R2_ACCESS_KEY_ID')}/${scope}`,
    'X-Amz-Date': time,
    'X-Amz-Expires': String(seconds),
    'X-Amz-SignedHeaders': 'host',
  }).map(([name, value]) => `${encode(name)}=${encode(value)}`).sort().join('&');
  const request = [method, path, query, `host:${base.host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const signingKey = [day, 'auto', 's3', 'aws4_request'].reduce(hmac, `AWS4${setting('R2_SECRET_ACCESS_KEY')}`);
  const signature = hmac(signingKey, ['AWS4-HMAC-SHA256', time, scope, sha256(request)].join('\n')).toString('hex');
  return `${base.origin}${path}?${query}&X-Amz-Signature=${signature}`;
}

async function send(method, key, options = {}) {
  const response = await fetch(link(method, key, 60), { signal: AbortSignal.timeout(10000), ...options, method });
  const text = await response.text();
  if (!response.ok) throw new Error(`R2 answered ${response.status} to ${method}`);
  return text;
}

const uploadUrl = key => link('PUT', key, 2 * 60 * 60);
const downloadUrl = (key, seconds, filename) => link('GET', key, seconds, { 'response-content-disposition': `attachment; filename="${filename}"` });
const remove = key => send('DELETE', key);

// Writes, reads and deletes a small file, so a wrong key or bucket shows up in Admin.
async function checkAccess() {
  const key = `check/${crypto.randomUUID()}.txt`;
  await send('PUT', key, { body: key });
  try {
    if (await send('GET', key) !== key) throw new Error('R2 returned a different file');
  } finally { await remove(key); }
}

// Browsers ask R2 first whether this website may send files there.
async function checkWebsite(origin) {
  for (const method of ['PUT', 'GET']) {
    const response = await fetch(link(method, 'check/cors.txt', 60), {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': method, ...(method === 'PUT' && { 'Access-Control-Request-Headers': 'cache-control,content-type' }) },
      signal: AbortSignal.timeout(10000),
    });
    await response.body?.cancel();
    if (!response.ok || !['*', origin].includes(response.headers.get('access-control-allow-origin'))) throw new Error(`R2 does not let ${origin} use ${method}`);
  }
}

module.exports = { NAMES, missing, link, uploadUrl, downloadUrl, remove, checkAccess, checkWebsite };
