import { act } from 'react';
import { createRoot } from 'react-dom/client';
import OrderDetailsEditor from './OrderDetailsEditor';
import { apiFetch } from '../lib/api';

jest.mock('../lib/api', () => ({ apiFetch: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

test('prefills snapshot and legacy options, offers wheel-specific options and saves custom wording', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const order = {
    id: 'order', updated_at: '2026-11-28T03:00:00.000Z', guest_email: 'buyer@example.test',
    shipping_name: 'Test Customer',
    items: [{
      id: 'item', item_name: 'Audi Custom Wheel', item_detail: '2016 Audi S4 · B8.5 · Forged Carbon',
      config: {
        config_json: {
          brand: 'AUDI', stitchColor: '#CC2200', heated: false, b85PaddleSymbolCol: '#111111',
          bmwLowerTrim: 'Original', startStopButtons: false, bmwShape: 'Flat bottom',
          paddleLength: 'Short', plasticTrimCol: '#CC2200', audiLogoCol: '#111111',
          airbagMat: 'Smooth Leather', airbagCol: '#111111',
        },
        vehicle_year: '2016', vehicle_model: 'S4', top_bottom_mat: 'Forged Carbon', side_mat: 'Smooth Leather',
        paddle_shifters: 'Racing Style 1', airbag_compat: true,
      },
    }],
  };
  const field = label => [...host.querySelectorAll('label')].find(element => [...element.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join('') === label).querySelector('input, select, textarea');
  const set = (input, value) => act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });

  try {
    act(() => root.render(<OrderDetailsEditor order={order} onSaved={jest.fn()} onCancel={jest.fn()} />));
    expect(field('Recipient name').value).toBe('Test Customer');
    expect(field('Vehicle year').value).toBe('2016');
    expect(field('Vehicle model').value).toBe('S4');
    expect(field('Heated steering').value).toBe('no');
    expect(field('Airbag cover').value).toBe('yes');
    expect(field('Wheel family').value).toBe('B8.5');
    expect(field('Stitch color').selectedOptions[0].textContent).toBe('Red');
    expect(field('Racing paddle symbol color').selectedOptions[0].textContent).toBe('Black');
    const labels = () => [...host.querySelectorAll('label')].map(element => element.firstChild.textContent);
    for (const unavailable of ['Lower trim', 'Start / stop and drive select buttons', 'Wheel shape', 'Paddle length', 'Plastic trim color', 'Audi logo color']) {
      expect(labels()).not.toContain(unavailable);
    }
    expect(labels()).toContain('Airbag cover color');
    set(field('Airbag cover'), 'no');
    expect(labels()).not.toContain('Airbag cover color');
    set(field('Airbag cover'), 'yes');
    set(field('Paddle shifters'), 'Magnetic');
    expect(labels()).toContain('Paddle length');
    expect(labels()).not.toContain('Racing paddle symbol color');
    set(field('Paddle length'), 'Long');
    set(field('Paddle shifters'), 'Racing Style 1');
    expect(labels()).not.toContain('Paddle length');
    expect([...field('Paddle shifters').options].map(option => option.textContent)).toContain('Racing Style 2');

    set(field('Stitch color'), '__custom__');
    set(field('Enter stitch color'), 'Sunflower gold');
    apiFetch.mockResolvedValue({ email: 'sent' });
    await act(async () => host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    const payload = JSON.parse(apiFetch.mock.calls[0][1].body);
    expect(payload.items).toEqual([{ id: 'item', config: { stitchCustomColor: 'Sunflower gold' } }]);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
