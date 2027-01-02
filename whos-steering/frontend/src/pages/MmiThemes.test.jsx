import React, { act } from 'react';
import { existsSync } from 'fs';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import MmiThemes from './MmiThemes';
import MmiInstall from './MmiInstall';
import Checkout from './Checkout';
import RefundPolicy from './RefundPolicy';
import { GOLD_WAIT, MMI_REFUND_RULE } from '../lib/mmiRules';
import ThemeSlider from '../components/ThemeSlider';
import { apiFetch } from '../lib/api';
import { AuthProvider, CartProvider } from '../context';
import { COMPATIBILITY_CHECK, INSTALL_PATH, THEMES, THEMES_PATH, THEME_OPTIONS, bootImage, carImage, themeMoney } from '../lib/mmiThemes';
import { originalScreensReady } from '../lib/mmiThemeSettings';
import installVideos from '../lib/installVideos.json';
import { seoForRoute } from '../lib/seoCatalog';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn(), authToken: () => global.sessionStorage.getItem('ws_token'), warmAccountService: jest.fn() }));
jest.mock('@stripe/stripe-js', () => ({ loadStripe: jest.fn() }));

// Made up.
const VIN = 'WAUZZZ4G0EN000000';
const OFFER = { open: true, refundText: 'Test refund rule', softwareText: 'Test software' };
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

const PICK = { productType: 'mmi-theme', car: 's8-plus', color: 'Daytona Gray', optics: 'Black optics', mmiVersion: 'HN+R_US_AU_P0609', factorySoftware: true };

test('shows all 18 themes for each example car and nothing to buy while sales are closed', async () => {
  await mount(<MmiThemes />);
  const pictures = () => [...host.querySelectorAll('.mmi-strip img')].map(image => image.getAttribute('src'));
  expect(pictures()).toEqual(THEMES.map(theme => `/mmi-themes/black-a6/home/${theme.id}.webp`));
  act(() => button('Gray S8 plus').click());
  expect(pictures()).toEqual(THEMES.map(theme => `/mmi-themes/gray-s8-plus/home/${theme.id}.webp`));
  act(() => host.querySelectorAll('.mmi-strip button')[3].click());
  act(() => button('Audi drive select').click());
  expect(host.querySelector('.theme-slider-theme').getAttribute('src')).toBe('/mmi-themes/gray-s8-plus/drive-select/04-night-run.webp');
  act(() => button('Theme only').click());
  expect(host.querySelector('.mmi-screen').getAttribute('src')).toBe('/mmi-themes/gray-s8-plus/drive-select/04-night-run.webp');
  expect(host.textContent).toContain('Not on sale yet');
  expect(button('Continue to checkout')).toBeUndefined();
  expect(host.textContent).not.toMatch(/\[(ADD|CONFIRM)\]/);
});

function CheckoutDestination() {
  return <output data-testid="destination">{useLocation().pathname}</output>;
}

test('Check your car offers the free SD card check with its steps, and the form for everyone else', async () => {
  await mount(<MmiThemes />);
  const link = [...host.querySelectorAll('a[download]')].find(item => item.textContent === 'Download the free check');
  expect(link.getAttribute('href')).toBe(COMPATIBILITY_CHECK);
  expect(existsSync(`public${COMPATIBILITY_CHECK}`)).toBe(true);
  const card = host.querySelector('.mmi-check-card');
  expect(host.querySelector('#check-your-car').nextElementSibling).toBe(card);
  expect(card.textContent).toContain('Wait 3 full minutes');
  ['Compatible:', 'Ask first:', 'Not compatible:', 'Try again:'].forEach(result => expect(card.textContent).toContain(result));
  expect(card.textContent).not.toContain('Label it “Theme”');
  expect(button('Check my car')).toBeDefined();
});

test('Platinum starts at package selection and continues directly to checkout without storing the VIN', async () => {
  answers['/api/theme-orders/offer'] = OFFER;
  await mount(<><MmiThemes /><CheckoutDestination /></>);
  expect(host.textContent).toContain('Test refund rule');
  expect(host.querySelector('.mmi-purchase').textContent).toContain(GOLD_WAIT);
  act(() => button('Continue to checkout').click());
  expect(host.querySelector('.mmi-purchase [role="alert"]').textContent).toContain('Select your model');
  type(host.querySelector('#mmi-car'), 's8-plus');
  type(host.querySelector('#mmi-color'), 'Daytona Gray');
  expect(host.querySelector('.mmi-car img').getAttribute('src')).toBe('/mmi-themes/cars/s8-plus/daytona-gray/black-optics.webp');
  type(host.querySelector('#mmi-vin'), 'WAUZZZ4G0EN000000');
  expect(host.textContent).toContain('does not match the model');
  type(host.querySelector('#mmi-vin'), 'WAUZZZ4G0BN000000');
  expect(host.textContent).toContain('A6, S6, RS6, A7, S7 and RS7 from 2012 to 2015');
  type(host.querySelector('#mmi-vin'), 'WAUZZZ4H0GN000000');
  type(host.querySelector('#mmi-version'), 'hn+r_us_au_p0609 ');
  expect(host.textContent).toContain('Older versions like P0358, P0487 and P0532');
  act(() => host.querySelector('#mmi-factory').click());
  const [buyPlatinum, buyGold] = host.querySelectorAll('.mmi-buy-options .mmi-start');
  const [gold, platinum] = host.querySelectorAll('.mmi-package input');
  expect(buyPlatinum.textContent).toContain(themeMoney(THEME_OPTIONS.tiers.platinum.priceCents));
  expect(buyGold.textContent).toContain(`${themeMoney(THEME_OPTIONS.tiers.gold.priceCents)} · Full package`);
  act(() => buyPlatinum.click());
  expect(platinum.checked).toBe(true);
  act(() => buyGold.click());
  expect(gold.checked).toBe(true);
  act(() => buyPlatinum.click());
  expect(platinum.checked).toBe(true);
  expect(host.querySelector('.mmi-purchase').textContent).toContain('After payment, upload six photos');
  expect(host.querySelector('#mmi-color, #mmi-optics')).toBeNull();
  expect(host.querySelector('.mmi-car').textContent).toContain('example picture');
  act(() => host.querySelector('#mmi-sd').click());
  act(() => host.querySelector('#mmi-restore').click());
  act(() => button('Continue to checkout').click());
  expect(host.querySelector('[data-testid="destination"]').textContent).toBe('/checkout');
  const [item] = JSON.parse(sessionStorage.getItem('ws_cart'));
  const { color, optics, ...model } = PICK;
  expect(item).toMatchObject({ name: 'Audi MMI 3G+ Platinum with SD card and restore card', price: 179.97 });
  expect(item.config).toEqual({ ...model, tier: 'platinum', sdCard: true, restoreCard: true });
  expect(item.detail).not.toMatch(/Gray|optics/);
  expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toMatch(/WAUZZZ/i);
});

test('Platinum needs only the model, Gold also the paint', async () => {
  answers['/api/theme-orders/offer'] = OFFER;
  await mount(<><MmiThemes /><CheckoutDestination /></>);
  type(host.querySelector('#mmi-car'), 's8-plus');
  type(host.querySelector('#mmi-vin'), 'WAUZZZ4H0GN000000');
  act(() => host.querySelector('#mmi-factory').click());
  act(() => button('Continue to checkout').click());
  expect(host.querySelector('.mmi-purchase [role="alert"]').textContent).toContain('Select your paint');
  act(() => host.querySelectorAll('.mmi-package input')[1].click());
  act(() => button('Continue to checkout').click());
  expect(host.querySelector('[data-testid="destination"]').textContent).toBe('/checkout');
});

test('the purchase buttons lead to the purchase box', async () => {
  await mount(<MmiThemes />);
  expect(host.querySelector('#purchase')).not.toBeNull();
  const links = host.querySelectorAll('.mmi-start, .mmi-floating');
  expect(links).toHaveLength(3);
  links.forEach(link => expect(link.getAttribute('href')).toBe('#purchase'));
  expect(button('Creator’s car')).toBeDefined();
  expect(host.textContent).not.toContain('Black A6');
});

test('every model, paint and trim has a car picture', () => {
  THEME_OPTIONS.cars.forEach(car => THEME_OPTIONS.colors.forEach(color => THEME_OPTIONS.optics.forEach(optics => {
    const picture = `public${carImage({ car: car.id, color, optics })}`;
    expect([picture, require('fs').existsSync(picture)]).toEqual([picture, true]);
  })));
});

test('checkout asks for an account, then for the VIN, and never stores the VIN', async () => {
  answers['/api/theme-orders/offer'] = OFFER;
  const cart = config => sessionStorage.setItem('ws_cart', JSON.stringify([{ cartId: 1, name: 'x', detail: 'S8', price: 1, config: { ...PICK, tier: 'gold', ...config } }]));
  cart();
  await mount(<Checkout />, '/checkout');
  expect(host.querySelector('a[href="/login?next=/checkout"]')).not.toBeNull();
  expect(host.querySelector('.theme-vin')).toBeNull();

  const restart = () => { act(() => root.unmount()); root = createRoot(host); };
  sessionStorage.setItem('ws_token', 'test');
  sessionStorage.setItem('ws_user', JSON.stringify({ email: 'driver@example.com' }));
  answers['/api/auth/me'] = { email: 'driver@example.com' };
  restart();
  cart({ restoreCard: true });
  await mount(<Checkout />, '/checkout');
  expect(host.querySelector('#checkout-address1')).not.toBeNull();
  expect(host.textContent).toContain('$104.98');
  restart();
  cart();
  await mount(<Checkout />, '/checkout');
  expect(host.querySelector('#checkout-address1')).toBeNull();
  expect(host.querySelector('#checkout-email').readOnly).toBe(true);
  expect(host.textContent).toContain('$79.99');
  const code = host.querySelector('input[aria-label="Promo code"]');
  const apply = async (name, scope) => {
    answers['/api/checkout/validate-promo'] = { valid: true, code: name, percentOff: 10, scope };
    type(code, name);
    await act(async () => [...host.querySelectorAll('button')].find(item => item.textContent === 'APPLY').click());
  };
  await apply('safe');
  expect(host.textContent).toContain('does not apply to MMI packages');
  expect(host.textContent).not.toContain('$71.99');
  await apply('complaints', 'all');
  expect(host.textContent).toContain('$71.99');

  type(host.querySelector('#checkout-name'), 'Test Driver');
  const pay = [...host.querySelectorAll('button')].find(item => item.textContent.startsWith('Continue to payment'));
  const [vin, repeat] = host.querySelectorAll('.theme-vin input.fi');
  type(vin, 'WAU');
  await act(async () => pay.click());
  expect(host.querySelector('.theme-vin [role="alert"]').textContent).toContain('17-character');
  type(vin, 'wauzzz4g0en 000000');
  type(repeat, VIN);
  act(() => host.querySelector('.theme-vin input[type="checkbox"]').click());
  await act(async () => pay.click());
  const call = apiFetch.mock.calls.find(([path]) => path === '/api/checkout/create-intent');
  const [line] = JSON.parse(call[1].body).cartItems;
  expect(line).toMatchObject({ price: 79.99, vinRepeat: VIN, vinConfirmed: true });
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

test('the install videos wait for the visitor, and an email link opens the right one', async () => {
  await mount(<MmiInstall />, `${INSTALL_PATH}?car=s8&video=card#video`);
  const video = () => host.querySelector('#video + .install-videos video');
  expect(video().getAttribute('src')).toBe('/mmi-themes/install/card.mp4');
  expect(video().autoplay).toBe(false);
  expect(video().getAttribute('preload')).toBe('none');
  const choices = [...host.querySelectorAll('.install-video-choices button')];
  expect(choices.map(item => item.textContent)).toEqual(['Windows 1:03', 'Mac 1:09', 'iPhone 1:13', 'Android 1:14', 'Prebuilt card 0:33']);
  act(() => choices[1].click());
  expect(video().getAttribute('src')).toBe('/mmi-themes/install/mac.mp4');
  expect(choices[1].getAttribute('aria-pressed')).toBe('true');
  installVideos.forEach(({ id }) => ['mp4', 'webp'].forEach(type => expect(existsSync(`public/mmi-themes/install/${id}.${type}`)).toBe(true)));
});

test('the slider moves by keyboard and shows the original Audi screen', async () => {
  await mount(<ThemeSlider theme={THEMES[0]} />);
  const slider = host.querySelector('[role="slider"]');
  const key = name => act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })); });
  key('Home');
  expect(slider.getAttribute('aria-valuenow')).toBe('0');
  key('ArrowRight');
  expect(slider.getAttribute('aria-valuenow')).toBe('5');
  key('End');
  expect(host.querySelector('.theme-slider').style.getPropertyValue('--pos')).toBe('100%');
  if (originalScreensReady) expect(host.querySelector('img[alt="Original Audi Home screen"]')).not.toBeNull();
});

test('the refund page shows the rules for the MMI software, short enough for Admin', async () => {
  expect(MMI_REFUND_RULE.length).toBeLessThanOrEqual(1500);
  await mount(<RefundPolicy />, '/refund-policy');
  expect(host.querySelector('#mmi-software').textContent).toContain('install-log.txt');
  expect([...host.querySelectorAll('#mmi-software strong')].map(item => item.textContent)).toContain('The VIN on your order is wrong');
});

test('both pages are open to search engines', () => {
  [THEMES_PATH, INSTALL_PATH].forEach(path => expect(seoForRoute(path)).toMatchObject({ noindex: false, canonical: `https://whossteering.com${path}/` }));
});

test('the start-up animation of the chosen car plays by itself and can be paused', async () => {
  const fs = require('fs'), path = require('path');
  await mount(<MmiThemes />);
  const inBuy = () => host.querySelector('#fit .mmi-boot');
  expect(host.querySelectorAll('#purchase .mmi-boot')).toHaveLength(1);
  expect(inBuy().textContent).toContain('example');
  type(host.querySelector('#mmi-car'), 's8-plus');
  type(host.querySelector('#mmi-color'), 'Glacier White Metallic');
  type(host.querySelector('#mmi-optics'), 'Aluminium optics');
  const wanted = bootImage({ car: 's8-plus', color: 'Glacier White Metallic', optics: 'Aluminium optics' });
  expect(inBuy().querySelector('img').getAttribute('src')).toBe(wanted);
  expect(inBuy().querySelector('video')).toBeNull();
  act(() => inBuy().querySelector('[aria-label="Pause moving pictures"]').click());
  const still = carImage({ car: 's8-plus', color: 'Glacier White Metallic', optics: 'Aluminium optics' });
  expect(inBuy().querySelector('img').getAttribute('src')).toBe(still);
  act(() => inBuy().querySelector('[aria-label="Play moving pictures"]').click());
  expect(inBuy().querySelector('img').getAttribute('src')).toBe(wanted);
  THEME_OPTIONS.cars.forEach(car => THEME_OPTIONS.colors.forEach(color => THEME_OPTIONS.optics.forEach(optics =>
    expect(fs.existsSync(path.join(__dirname, '../../public', bootImage({ car: car.id, color, optics })))).toBe(true))));
});
