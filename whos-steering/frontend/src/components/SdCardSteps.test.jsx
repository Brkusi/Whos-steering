import { renderToStaticMarkup } from 'react-dom/server';
import SdCardSteps from './SdCardSteps';

const AGENTS = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/26.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/140.0 Mobile Safari/537.36',
};
function steps(agent, touch = 0) {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(AGENTS[agent]);
  Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true });
  return renderToStaticMarkup(<SdCardSteps />);
}
afterEach(() => { jest.restoreAllMocks(); delete navigator.maxTouchPoints; });

test('the visitor’s own system comes first', () => {
  const windows = steps('windows', 10);
  expect(windows.indexOf('Windows:')).toBeLessThan(windows.indexOf('Mac:'));
  expect(windows).not.toContain('iPhone');
  const mac = steps('mac');
  expect(mac.indexOf('Mac:')).toBeLessThan(mac.indexOf('Windows:'));
  expect(mac).toContain('Safari often unzips it for you');
});

test('phones and iPads get their own steps', () => {
  for (const phone of [steps('iphone', 5), steps('mac', 5), steps('android', 5)]) {
    expect(phone).toContain('card reader');
    expect(phone).toContain('MS-DOS (FAT) is FAT32');
    expect(phone).toContain('run.sh');
    expect(phone).not.toContain('File Explorer');
  }
  const android = steps('android', 5);
  expect(android.indexOf('Android:')).toBeLessThan(android.indexOf('iPhone or iPad:'));
});
