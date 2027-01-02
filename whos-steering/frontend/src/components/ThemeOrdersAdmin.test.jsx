import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { apiFetch } from '../lib/api';
import { OrderHelper, ThemeVersion } from './ThemeOrdersAdmin';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn() }));

test('the connection code of the order helper is shown once and can be ended', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  apiFetch.mockImplementation(async (path, { method } = {}) => (method === 'POST' ? { code: 'wsh_test' } : { helper: null }));
  const box = document.createElement('div');
  const root = createRoot(box);
  const button = name => [...box.querySelectorAll('button')].find(item => item.textContent === name);
  await act(async () => root.render(<OrderHelper />));
  expect(button('Disconnect')).toBeUndefined();
  await act(async () => button('Connect the helper').click());
  expect(box.querySelector('#helper-code').value).toBe('wsh_test');
  await act(async () => button('Disconnect').click());
  expect(apiFetch).toHaveBeenLastCalledWith('/api/theme-orders/admin/helper', { method: 'DELETE' });
  expect(box.querySelector('#helper-code')).toBeNull();
  expect(box.textContent).toContain('no longer works');
  await act(async () => root.unmount());
});

test('a test order can be made and removed', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  apiFetch.mockImplementation(async (path, { method } = {}) => ({ helper: null, testOrder: method === 'POST' ? 'WS-1-1' : null }));
  const box = document.createElement('div');
  const root = createRoot(box);
  const button = name => [...box.querySelectorAll('button')].find(item => item.textContent === name);
  const onChanged = jest.fn();
  await act(async () => root.render(<OrderHelper onChanged={onChanged} />));
  await act(async () => button('Make a test order').click());
  expect(box.textContent).toContain('Test order WS-1-1 is ready');
  await act(async () => button('Remove the test order').click());
  expect(box.textContent).toContain('files are gone');
  expect(onChanged).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
});

test('an update can be written, checked as an email and tested', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const saved = { version: { id: 'v', name: 'Version 1.1', changes: 'New button', createdAt: '2026-12-29T00:00:00Z' }, used: 0, gold: 2, platinum: 1, email: { subject: 'An update', html: '<p>New button</p>' } };
  apiFetch.mockImplementation(async (path, { method } = {}) => (path.endsWith('version-test') ? { email: 'a@example.com' } : method === 'POST' ? saved : { version: null }));
  const box = document.createElement('div');
  const root = createRoot(box);
  const button = name => [...box.querySelectorAll('button')].find(item => item.textContent === name);
  await act(async () => root.render(<ThemeVersion />));
  await act(async () => button('Write a new update').click());
  await act(async () => box.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(box.textContent).toContain('2 Gold and 1 Platinum orders');
  expect(box.textContent).toContain('No customer got an email');
  expect(box.querySelector('iframe').getAttribute('srcdoc')).toContain('New button');
  await act(async () => button('Send me a test email').click());
  expect(box.textContent).toContain('a@example.com');
  await act(async () => root.unmount());
});
