import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ThemeDownloads from './ThemeDownloads';
import Checkout from '../pages/Checkout';
import { apiFetch } from '../lib/api';
import { AuthProvider, CartProvider } from '../context';
import { GOLD_WAIT } from '../lib/mmiRules';
import { THEME_OPTIONS, orderImage } from '../lib/mmiThemes';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn(), authToken: () => global.sessionStorage.getItem('ws_token'), warmAccountService: jest.fn() }));
jest.mock('@stripe/stripe-js', () => ({ loadStripe: jest.fn() }));

const ALL = THEME_OPTIONS.photos.map(photo => photo.id);
const ORDER = { id: 'card-1', orderNumber: 'WS-1-1', detail: 'A6, Mythos Black', car: 'a6', color: 'Mythos Black', optics: 'Black optics', vinLast4: '0001', state: 'ready', tier: 'platinum', orderStatus: 'delivered', update: { productType: 'mmi-theme-update', note: '', photos: ALL, refundText: 'Test refund rule' } };
let root, host, orders;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  sessionStorage.clear();
  apiFetch.mockImplementation(path => (path === '/api/theme-orders/my' ? Promise.resolve(orders)
    : path.endsWith('/update') ? Promise.resolve({ ok: true })
      : path === '/api/auth/me' ? Promise.resolve({ email: 'buyer@example.com' }) : Promise.reject(new Error('offline'))));
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

async function mount(element) {
  await act(async () => { root.render(<MemoryRouter><AuthProvider><CartProvider>{element}</CartProvider></AuthProvider></MemoryRouter>); });
}
const button = text => [...host.querySelectorAll('button')].find(item => item.textContent.includes(text));
const click = item => act(async () => { item.click(); });

test('the account names the wait for Gold files being prepared, and only for those', async () => {
  const waits = [{ tier: 'gold', state: 'preparing' }, { tier: 'gold', state: 'ready' }, { tier: 'platinum', state: 'preparing' }];
  orders = waits.map((wait, index) => ({ ...ORDER, ...wait, id: `card-${index}`, update: null }));
  await mount(<ThemeDownloads />);
  expect([...host.querySelectorAll('.theme-download')].map(card => card.textContent.includes(GOLD_WAIT))).toEqual([true, false, false]);
});

test('only cards that can be updated offer it, and payment waits for all six photos', async () => {
  orders = [{ ...ORDER, update: null }];
  await mount(<ThemeDownloads />);
  expect(button('Update the look')).toBeUndefined();
  act(() => root.unmount());
  root = createRoot(host);
  orders = [{ ...ORDER, update: { ...ORDER.update, photos: ALL.slice(1) } }];
  await mount(<ThemeDownloads />);
  await click(button('Update the look, $19.99'));
  expect(host.querySelectorAll('.theme-photo')).toHaveLength(6);
  expect(host.textContent).toContain('1 photo still missing.');
  const guide = [...host.querySelectorAll('.theme-update a')].find(link => link.textContent.includes('photo guide'));
  expect(guide.target).toBe('_blank');
  expect(require('node:fs').existsSync(`public${guide.getAttribute('href')}`)).toBe(true);
  expect(host.textContent).toContain('Test refund rule');
  expect(button('Continue to payment').disabled).toBe(true);
});

test('a finished order offers the theme and the restore card with the steps', async () => {
  orders = [{ ...ORDER, update: null, sdCard: true, restoreFile: true }, { ...ORDER, id: 'card-2', update: null, state: 'refunded', restoreFile: true }, { ...ORDER, id: 'card-3', update: null, state: 'preparing', restoreFile: false }];
  await mount(<ThemeDownloads />);
  const picture = host.querySelector('.theme-order-screen img').getAttribute('src');
  expect(picture).toBe('/mmi-themes/orders/a6/mythos-black/black-optics.webp');
  THEME_OPTIONS.cars.forEach(car => THEME_OPTIONS.colors.forEach(color => THEME_OPTIONS.optics.forEach(optics => {
    expect(require('node:fs').existsSync(`public${orderImage({ car: car.id, color, optics })}`)).toBe(true);
  })));
  const [ready, refunded, preparing] = [...host.querySelectorAll('.theme-download')].map(card => card.textContent);
  expect(ready).toMatch(/Theme.*Restore card/);
  expect(ready).toContain('can’t be on the same card');
  expect(refunded).not.toMatch(/ThemeDownload zip/);
  expect(refunded).toContain('Restore cardDownload zipHow to put this zip on your SD card');
  const videos = [...host.querySelectorAll('.theme-download')].map(card => card.querySelector('video')?.getAttribute('src'));
  expect(videos).toEqual(['/mmi-themes/install/card.mp4', undefined, '/mmi-themes/install/windows.mp4']);
  const steps = [...host.querySelectorAll('.theme-zip a')].map(link => link.getAttribute('href'));
  expect(steps).toEqual(Array(3).fill('/products/audi-mmi-3g-themes/install?car=a6#sd-card'));
  expect(preparing).not.toContain('Download');
  expect(button('Put on SD card')).toBeUndefined();
  expect(ready).toContain('Open this page in Chrome or Edge on a computer. Brave,');
  expect(preparing).not.toContain('Open this page in Chrome');
  await click(host.querySelector('[aria-label="Download the restore card zip"]'));
  expect(apiFetch).toHaveBeenCalledWith('/api/theme-orders/card-1/restore-download', { method: 'POST' });
});

test('the update goes into the cart once at its own price', async () => {
  orders = [ORDER];
  await mount(<ThemeDownloads />);
  await click(button('Update the look'));
  await click(button('Continue to payment'));
  act(() => root.unmount());
  root = createRoot(host);
  await mount(<ThemeDownloads />);
  await click(button('Update the look'));
  await click(button('Continue to payment'));
  const cart = JSON.parse(sessionStorage.getItem('ws_cart'));
  expect(cart).toHaveLength(1);
  expect(cart[0]).toMatchObject({ price: 19.99, config: { productType: 'mmi-theme-update', themeOrderId: 'card-1' } });
});

test('checkout of an update asks for no VIN and no shipping address, and fixes an old price', async () => {
  sessionStorage.setItem('ws_token', 'token');
  sessionStorage.setItem('ws_cart', JSON.stringify([{ cartId: 1, name: 'MMI Card Update', detail: '', price: 1, quantity: 1, config: { productType: 'mmi-theme-update', themeOrderId: 'card-1' } }]));
  await mount(<Checkout />);
  expect(host.querySelector('#checkout-email')).not.toBeNull();
  expect(host.querySelector('.theme-vin')).toBeNull();
  expect(host.querySelector('#checkout-address1')).toBeNull();
  expect(host.textContent).toContain('$19.99');
  expect(apiFetch).not.toHaveBeenCalledWith('/api/theme-orders/offer');
});

test('Gold owners see the upgrade, and a new Platinum order asks for its photos without another payment', async () => {
  orders = [{ ...ORDER, tier: 'gold', update: { ...ORDER.update, productType: 'mmi-theme-upgrade' } }];
  await mount(<ThemeDownloads />);
  await click(button('Upgrade to Platinum, $59.99'));
  act(() => host.querySelectorAll('.theme-card-choices input')[1].click());
  expect(button('Continue to payment, $84.98')).toBeDefined();
  act(() => root.unmount());
  root = createRoot(host);
  orders = [{ ...ORDER, state: 'preparing', needsPhotos: true, photoRequest: 'The wheel is blurry', update: { ...ORDER.update, productType: null } }];
  await mount(<ThemeDownloads />);
  expect(host.textContent).toContain('The wheel is blurry');
  expect(button('Continue to payment')).toBeUndefined();
  await click(button('Send my photos'));
  expect(host.textContent).toContain('We got your photos');
});
