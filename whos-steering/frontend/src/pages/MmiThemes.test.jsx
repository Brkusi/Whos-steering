import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import MmiThemes from './MmiThemes';
import MmiInstall from './MmiInstall';
import Checkout from './Checkout';
import ThemeSlider from '../components/ThemeSlider';
import { apiFetch } from '../lib/api';
import { AuthProvider, CartProvider } from '../context';
import { INSTALL_PATH, THEMES, THEMES_PATH, THEME_OPTIONS } from '../lib/mmiThemes';
import { originalScreensReady } from '../lib/mmiThemeSettings';
import { seoForRoute } from '../lib/seoCatalog';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn(), authToken: () => global.sessionStorage.getItem('ws_token'), warmAccountService: jest.fn() }));
jest.mock('@stripe/stripe-js', () => ({ loadStripe: jest.fn() }));

// Made up.
const VIN = 'WAUZZZ4G0EN000000';
const OFFER = { open: true, priceCents: 12300, refundText: 'Test refund rule', softwareText: 'Test software', restoreText: '' };
const wait = () => act(async () => { await Promise.resolve(); });
let root, host, answers;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  sessionStorage.clear();
  answers = { '/api/theme-orders/offer': { open: false } };
  apiFetch.mockImplementation(path => (path in answers ? Promise.resolve(answers[path]) : Promise.reject(new Error('offline'))));
  apiFetch.mockClear();
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

async function mount(element, entry = THEMES_PATH) {
  act(() => root.render(<MemoryRouter initialEntries={[entry]}><AuthProvider><CartProvider>{element}</CartProvider></AuthProvider></MemoryRouter>));
  await wait();
}
function type(input, value) {
  const proto = input.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
const button = text => [...host.querySelectorAll('button')].find(item => item.textContent === text);

test('shows all 18 themes for each example car and nothing to buy while sales are closed', async () => {
  await mount(<MmiThemes />);
  const pictures = () => [...host.querySelectorAll('.theme-card img')].map(image => image.getAttribute('src'));
  expect(pictures()).toEqual(THEMES.map(theme => `/mmi-themes/black-a6/home/${theme.id}.webp`));
  act(() => button('Gray S8 plus').click());
  expect(pictures()).toEqual(THEMES.map(theme => `/mmi-themes/gray-s8-plus/home/${theme.id}.webp`));
  expect(host.textContent).toContain('Not on sale yet');
  expect(button('Add to cart')).toBeUndefined();
  expect(host.textContent).not.toMatch(/\[(ADD|CONFIRM)\]/);
});

test('the large view switches screens and closes with Escape', async () => {
  await mount(<MmiThemes />);
  act(() => host.querySelectorAll('.theme-card')[3].click());
  const dialog = host.querySelector('[role="dialog"]');
  expect(dialog.textContent).toContain('Night Run');
  act(() => [...dialog.querySelectorAll('button')].find(item => item.textContent === 'Audi drive select').click());
  expect(dialog.querySelector('img').getAttribute('src')).toBe('/mmi-themes/black-a6/drive-select/04-night-run.webp');
  act(() => { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(host.querySelector('[role="dialog"]')).toBeNull();
});

test('an open offer puts the chosen car in the cart at the server price', async () => {
  answers['/api/theme-orders/offer'] = OFFER;
  await mount(<MmiThemes />);
  expect(host.textContent).toContain('Test refund rule');
  type(host.querySelector('#theme-car'), 's8-plus');
  type(host.querySelector('#theme-color'), 'Daytona Gray');
  type(host.querySelector('#theme-optics'), 'Black optics');
  act(() => button('Add to cart').click());
  const [item] = JSON.parse(sessionStorage.getItem('ws_cart'));
  expect(item).toMatchObject({ price: 123, config: { productType: 'mmi-theme', car: 's8-plus', color: 'Daytona Gray', optics: 'Black optics' } });
});

test('checkout asks for an account, then for the VIN, and never stores the VIN', async () => {
  answers['/api/theme-orders/offer'] = OFFER;
  sessionStorage.setItem('ws_cart', JSON.stringify([{ cartId: 1, name: THEME_OPTIONS.name, detail: 'A6', price: 99, config: { productType: 'mmi-theme', car: 'a6', color: 'Daytona Gray', optics: 'Black optics' } }]));
  await mount(<Checkout />, '/checkout');
  expect(host.querySelector('a[href="/login?next=/checkout"]')).not.toBeNull();
  expect(host.querySelector('.theme-vin')).toBeNull();

  act(() => root.unmount());
  root = createRoot(host);
  sessionStorage.setItem('ws_token', 'test');
  sessionStorage.setItem('ws_user', JSON.stringify({ email: 'driver@example.com' }));
  answers['/api/auth/me'] = { email: 'driver@example.com' };
  await mount(<Checkout />, '/checkout');
  expect(host.querySelector('#checkout-address1')).toBeNull();
  expect(host.querySelector('#checkout-email').readOnly).toBe(true);
  expect(host.textContent).toContain('$123.00');

  type(host.querySelector('#checkout-name'), 'Test Driver');
  const pay = [...host.querySelectorAll('button')].find(item => item.textContent.startsWith('Continue to payment'));
  await act(async () => pay.click());
  expect(host.querySelector('.theme-vin [role="alert"]').textContent).toContain('17-character');
  const [vin, repeat] = host.querySelectorAll('.theme-vin input.fi');
  type(vin, 'wauzzz4g0en 000000');
  type(repeat, VIN);
  act(() => host.querySelector('.theme-vin input[type="checkbox"]').click());
  await act(async () => pay.click());
  const call = apiFetch.mock.calls.find(([path]) => path === '/api/checkout/create-intent');
  const [line] = JSON.parse(call[1].body).cartItems;
  expect(line).toMatchObject({ price: 123, vinRepeat: VIN, vinConfirmed: true });
  expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toMatch(/WAUZZZ/i);
});

test('the install page shows only the restart keys of the chosen car', async () => {
  await mount(<MmiInstall />, `${INSTALL_PATH}?car=s8`);
  expect(host.textContent).toContain('Hold TONE');
  expect(host.textContent).not.toContain('Press MENU');
  type(host.querySelector('#install-car'), 'rs7');
  expect(host.textContent).toContain('Press MENU');
  expect(host.textContent).not.toContain('Hold TONE');
});

test('the slider moves by keyboard and shows a plain placeholder without the original pictures', async () => {
  await mount(<ThemeSlider theme={THEMES[0]} />);
  const slider = host.querySelector('[role="slider"]');
  const key = name => act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })); });
  key('Home');
  expect(slider.getAttribute('aria-valuenow')).toBe('0');
  key('ArrowRight');
  expect(slider.getAttribute('aria-valuenow')).toBe('5');
  key('End');
  expect(host.querySelector('.theme-slider').style.getPropertyValue('--pos')).toBe('100%');
  if (!originalScreensReady) expect(host.textContent).toContain('Original Audi screen: photo coming soon');
});

test('both pages are open to search engines', () => {
  [THEMES_PATH, INSTALL_PATH].forEach(path => expect(seoForRoute(path)).toMatchObject({ noindex: false, canonical: `https://whossteering.com${path}/` }));
});
