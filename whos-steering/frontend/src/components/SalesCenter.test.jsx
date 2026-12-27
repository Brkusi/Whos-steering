import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SalesCenter from './SalesCenter';
import { apiFetch } from '../lib/api';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn() }));
let container, root;
const lead = { id: 'lead-1', email: 'driver@example.test', status: 'open', created_at: '2026-09-29T13:00:00Z', payload: { brand: 'BMW', year: '2020', model: 'M3', photoUrl: 'https://example.test/wheel.jpg', config: {brand:'BMW',wheelStyleType:'G-Series Pre LCI',bmwShape:'Flat bottom',topBottomMat:'Forged Carbon',topBottomCarbonCol:'#1A0A2E',sideMat:'Perforated Leather',sideCol:'#CC2200',paddleShifters:'Magnetic',paddleLength:'Long',ledDisplay:true,heated:true,airbagCompat:false} } };
const report = {
  events: [{ event: 'configure_started', count: '5' }], counts: [{ kind: 'build', count: '2' }],
  orders: { purchases: '1', revenue: '799.99' }, recovered: { orders: '0', revenue: '0' },
  activity: { events: [], orders: [] }, recentSaves: [], fitment: { open: '1', resolved: '0', oldest_open: lead.created_at },
  email: true, recovery: false
};
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
  apiFetch.mockReset();
  apiFetch.mockImplementation((path, options) => {
    if (options?.method === 'POST') return Promise.resolve({ status: 'resolved', sentAt: lead.created_at });
    if (options?.method === 'PATCH') return Promise.resolve({ ok: true });
    if (path.startsWith('/api/sales/admin/fitment')) return Promise.resolve({ leads: [lead], total: 1, hasMore: false, confirmationAvailable: true });
    return Promise.resolve(report);
  });
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

test('sales period and chart controls update, and a fitment request can be resolved', async () => {
  await act(async () => root.render(<SalesCenter />));
  expect(container.textContent).toContain('Fitment inbox');
  expect(container.textContent).toContain('$799.99');
  await act(async () => [...container.querySelectorAll('.sales-period button')][0].click());
  expect(apiFetch.mock.calls.some(([path]) => path === '/api/sales/admin?days=7')).toBe(true);
  act(() => [...container.querySelectorAll('.sales-metric-tabs button')][1].click());
  expect(container.querySelector('.sales-metric-tabs button.active').textContent).toBe('Checkout starts');
  await act(async () => container.querySelector('.sales-fitment-row').click());
  expect(container.textContent).toContain('driver@example.test');
  expect(container.querySelector('.sales-fitment-row').textContent).toContain('G-Series Pre LCI');
  expect(container.querySelector('.sales-fitment-selections').textContent).toContain('Forged Carbon');
  expect(container.querySelector('.sales-fitment-selections').textContent).toContain('Perforated Leather');
  expect(container.querySelector('.sales-fitment-selections').textContent).toContain('Carbon Magnetic');
  expect(container.querySelector('.sales-fitment-selections').textContent).toContain('Purple');
  expect(container.querySelector('.sales-fitment-actions a').href).toBe('https://example.test/wheel.jpg');
  expect(container.querySelectorAll('.sales-fitment-actions a')[1].href).toBe('https://webmail.porkbun.com/');
  await act(async () => [...container.querySelectorAll('.sales-fitment-actions button')].find(button => button.textContent === 'Resolve without email').click());
  expect(apiFetch).toHaveBeenCalledWith('/api/sales/admin/lead-1', { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) });
  expect(container.textContent).toContain('Fitment request resolved.');
});

test('confirming compatible fitment sends the email through the approval endpoint', async () => {
  await act(async () => root.render(<SalesCenter />));
  await act(async () => container.querySelector('.sales-fitment-row').click());
  await act(async () => [...container.querySelectorAll('.sales-fitment-actions button')]
    .find(button => button.textContent === 'Confirm fitment & send email').click());
  expect(apiFetch).toHaveBeenCalledWith('/api/sales/admin/fitment/lead-1/confirm', { method: 'POST' });
  expect(container.textContent).toContain('Fitment confirmed and confirmation email sent.');
  expect(container.textContent).not.toContain('Confirm fitment & send email');
});
