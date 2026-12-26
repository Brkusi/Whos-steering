const { test, expect } = require('@playwright/test');

test('home and search-facing pages render with working navigation', async ({ page, request }) => {
  await page.route('https://**/*', async route => route.abort());
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('a.site-logo')).toHaveAttribute('href', '/');
  const catalog = await request.get('/catalog/');
  expect(catalog.ok()).toBe(true);
  expect(await catalog.text()).toContain('application/ld+json');
});

test('home remains usable on a slow connection', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Network throttling uses Chromium DevTools');
  await page.route('https://**/*', async route => route.abort());
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false, latency: 400, downloadThroughput: 180_000, uploadThroughput: 80_000,
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('a.site-logo')).toBeVisible();
});
