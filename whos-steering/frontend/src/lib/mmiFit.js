import options from './mmiThemeOptions.json';
import { PREFIXES, PROVEN } from './mmiVersion';
import { isAudiVin, normalizeVin } from './vin';

// The Audis we support, on the page and in the VIN check.
export const SUPPORTED = [
  { chassis: 'C7', from: 2012, to: 2015, models: 'A6, S6, RS6, A7, S7 and RS7' },
  { chassis: 'D4', from: 2011, to: 2018, models: 'A8 and S8' },
];

export const MMI_VERSIONS = PREFIXES.map(prefix => ({
  label: prefix.includes('US') ? 'North America · US' : 'Europe · EU',
  versions: [...PROVEN, 'P0566', 'P0609', 'P0942', 'K0783', 'K0814', 'K0900', 'K0942'].map(release => `${prefix}${release}`),
}));

const PLATFORMS = { FC: 'C7', '4G': 'C7', FD: 'D4', '4H': 'D4' };
const YEARS = 'ABCDEFGHJK';

// A first look only: the VIN can't show a replaced MMI or changed software.
export function checkVin(value, carId) {
  const vin = normalizeVin(value);
  if (!vin) return null;
  if (!isAudiVin(vin)) return { ok: false, text: 'Enter all 17 characters of your Audi VIN. A VIN never has the letters I, O or Q.' };
  const platform = PLATFORMS[vin.slice(6, 8)];
  const year = 2010 + YEARS.indexOf(vin[9]);
  if (!platform || year < 2010) return { ok: true, text: 'We can’t tell the model from this VIN. Check the model list, or ask us before you buy.' };
  const { from: first, to: last, models } = SUPPORTED.find(item => item.chassis === platform);
  if (platform === 'C7' && year > last) return { ok: false, text: 'This VIN looks like a 2016 or newer A6 or A7. Those have a different MMI and are not supported.' };
  if (year < first || year > last) return { ok: false, text: `This VIN looks like a ${year} Audi ${platform}. We support the ${models} from ${first} to ${last}.` };
  const car = options.cars.find(item => item.id === carId);
  const [from, to] = car ? (car.fits || car.years).split('–').map(Number) : [];
  if (car && (!car.chassis.startsWith(platform) || year < from || year > to)) return { ok: false, text: `This VIN looks like a ${year} Audi ${platform}. That does not match the model you chose.` };
  return { ok: true, text: `${year} Audi ${platform}, a likely match.` };
}
