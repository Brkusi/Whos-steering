import options from './mmiThemeOptions.json';
import { isAudiVin, normalizeVin } from './vin';

export const MMI_VERSIONS = ['US', 'EU'].map(region => ({
  region,
  label: region === 'US' ? 'North America · US' : 'Europe · EU',
  versions: ['P0566', 'P0609', 'P0942', 'K0783', 'K0814', 'K0900', 'K0942'].map(release => `HN+R_${region}_AU_${release}`),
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
  if (platform === 'C7' && year > 2015) return { ok: false, text: 'This VIN looks like a 2016 or newer A6 or A7. Those have a different MMI and are not supported.' };
  const car = options.cars.find(item => item.id === carId);
  const [from, to] = car ? car.years.split('–').map(Number) : [];
  if (car && (!car.chassis.startsWith(platform) || year < from || year > to)) return { ok: false, text: `This VIN looks like a ${year} Audi ${platform}. That does not match the model you chose.` };
  return { ok: true, text: `${year} Audi ${platform}, a likely match.` };
}
