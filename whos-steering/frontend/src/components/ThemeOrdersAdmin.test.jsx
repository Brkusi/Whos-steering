import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { apiFetch } from '../lib/api';
import { OrderHelper } from './ThemeOrdersAdmin';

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
