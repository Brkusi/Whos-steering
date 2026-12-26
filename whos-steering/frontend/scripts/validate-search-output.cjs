const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const build = path.resolve(__dirname, '../build');
const read = file => fs.readFileSync(path.join(build, file), 'utf8');
const origin = 'https://whossteering.com';
const sitemap = read('sitemap.xml');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.ok(urls.length > 1, 'Sitemap contains published storefront routes');
assert.equal(new Set(urls).size, urls.length, 'Sitemap contains unique URLs');
assert.ok(read('robots.txt').includes(`Sitemap: ${origin}/sitemap.xml`));
for (const url of urls) {
  const { origin: host, pathname } = new URL(url);
  assert.equal(host, origin);
  const page = read(path.join(pathname.slice(1), 'index.html'));
  assert.ok(page.includes(`rel="canonical" href="${url}"`), url);
  assert.match(page, /name="description" content="[^"]+"/);
  assert.match(page, /property="og:image" content="https:\/\//);
  assert.doesNotMatch(page, /content="noindex/);
  const schema = page.match(/<script id="route-schema" type="application\/ld\+json">([^<]+)<\/script>/);
  assert.ok(schema, `Missing structured data for ${url}`);
  assert.ok(JSON.parse(schema[1])['@context'], url);
}
for (const route of ['account', 'admin', 'checkout', 'login']) {
  assert.ok(!urls.includes(`${origin}/${route}`), route);
  assert.match(read(`${route}/index.html`), /name="robots" content="noindex,follow"/);
}
console.log(`Validated ${urls.length} sitemap pages and private-route indexing rules.`);
