import options from './mmiThemeOptions.json';
import { isThemeType } from './mmiThemePrice';

export const THEME_OPTIONS = options;
export const SUPPORT_EMAIL = 'service@whossteering.com';
export const THEMES_PATH = '/products/audi-mmi-3g-themes';
export const INSTALL_PATH = '/products/audi-mmi-3g-themes/install';
// Example pictures and rules for the six Platinum photos. The emails in backend/lib/theme-orders.js link to it too.
export const PHOTO_GUIDE = '/mmi-themes/platinum-photo-guide.pdf';
// Free, read-only and the same for everybody. Not a theme file, so it may be public. See docs/mmi-themes.md.
export const COMPATIBILITY_CHECK = '/mmi-themes/WhosSteering-Compatibility-Check.zip';
export const THEMES_WAITLIST = 'audi-mmi-themes';
export const GAUGES_WAITLIST = 'mmi-active-gauges';

export const THEMES = [
  ['01-ignition-red', 'Ignition Red', '#ef4444', 'Black and red, with a front view of the car over a five-icon menu bar.'],
  ['02-carbon-card', 'Carbon Card', '#ff6338', 'Clean dark cards for the song and the drive mode, with a full side view.'],
  ['03-showroom', 'Showroom', '#f5c518', 'A ceiling lamp lights the car on a dark, reflecting floor.'],
  ['04-night-run', 'Night Run', '#ff5bd8', 'Neon highway exit signs slide past, one exit for each menu item.'],
  ['05-apex', 'Apex', '#ff3b30', 'Motorsport red and white stripes with slanted menu tabs.'],
  ['06-launch-control', 'Launch Control', '#ffd60a', 'A dial around the car, start lights and a number for each menu item. The dial and the gear are part of the design, not engine data.'],
  ['07-light-glacier', 'Light Glacier', '#5aa9ff', 'Bright, light gray and blue, with large buttons.'],
  ['08-dark-glacier', 'Dark Glacier', '#4c9dff', 'The Glacier layout in deep blue-gray.'],
  ['09-pixel-arcade', 'Pixel Arcade', '#ffb020', 'An 8-bit game screen with a pixel car and a “Select stage” menu. The score is decoration.'],
  ['10-dawn-to-dusk', 'Dawn to Dusk', '#d98cc9', 'Mountains and a sky that changes color as you move through the menu.'],
  ['11-halo', 'Halo', '#ffc21a', 'Navy and yellow with a rolling menu wheel.'],
  ['12-monolith', 'Monolith', '#4f86ff', 'A giant outlined model name behind the car, with a slim icon bar.'],
  ['13-midnight-1', 'Midnight 1', '#b15cff', 'A purple neon tube above the side view.'],
  ['14-midnight-2', 'Midnight 2', '#b15cff', 'A purple neon line on the floor with the front view.'],
  ['15-night-road', 'Night Road', '#e6d5a0', 'Seen from above, the headlights light up the selected menu item.'],
  ['16-blackout', 'Blackout', '#f5c518', 'A dark front view with glowing daytime running lights.'],
  ['17-smoke-show', 'Smoke Show', '#ff5c5c', 'A burnout in thick colored smoke.'],
  ['18-car-tower', 'Car Tower', '#ff8a2b', 'A car elevator that moves to a new floor for each menu item.'],
].map(([id, name, accent, text]) => ({ id, name, accent, text, number: id.slice(0, 2) }));

export const FEATURED_THEMES = ['04-night-run', '18-car-tower', '17-smoke-show', '16-blackout', '10-dawn-to-dusk', '07-light-glacier'].map(id => THEMES.find(theme => theme.id === id));

export const EXAMPLE_CARS = [
  { id: 'black-a6', label: 'Creator’s car', name: 'the creator’s car, a black A6' },
  { id: 'blue-rs6-avant', label: 'Blue RS6 Avant', name: 'RS6 Avant in Sepang Blue, black optics' },
  { id: 'gray-s8-plus', label: 'Gray S8 plus', name: 'S8 plus in Daytona Gray, black optics' },
];
export const SCREENS = { 'home': 'Home', 'drive-select': 'Audi drive select' };

export const themeImage = (theme, screen = 'home', car = 'black-a6') => `/mmi-themes/${car}/${screen}/${theme.id}.webp`;
export const themeLoop = theme => `/mmi-themes/loops/${theme.id}.webp`;
export const themeAlt = (theme, screen, car) => `${theme.name} theme, ${SCREENS[screen]} screen, ${EXAMPLE_CARS.find(item => item.id === car).name}`;

export const isThemeItem = item => isThemeType(item.config?.productType);
// Updates and upgrades use the car and VIN of an earlier order.
export const isUpdateItem = item => isThemeItem(item) && item.config.productType !== options.productType;
const THEME_NAMES = [...Object.values(options.tiers), options.upgrade, options.update].map(product => product.name);
export const isThemeName = name => THEME_NAMES.some(themeName => name?.startsWith(themeName));
export const carImage = ({ car, color, optics }) => `/mmi-themes/cars/${car}/${color.toLowerCase().replace(' metallic', '').replace(/ /g, '-')}/${optics.toLowerCase().replace(' ', '-')}.webp`;
// The Home screen of the Apex theme with this car, made from the pictures in its download.
export const orderImage = ({ car, color, optics }) => `/mmi-themes/orders/${[car, color, optics].map(part => part.toLowerCase().replace(/ /g, '-')).join('/')}.webp`;
// The start-up animation with this car, a looping picture like a GIF, so nothing on the page can stop it.
export const bootImage = ({ car, color, optics }) => `/mmi-themes/boot/${[car, color, optics].map(part => part.toLowerCase().replace(/ /g, '-')).join('/')}.webp`;
export const themeCar = id => options.cars.find(car => car.id === id);
export const themeMoney = cents => `$${(cents / 100).toFixed(2)}`;
// `years` names the file on the company PC. `fits` is there when we support more years than that.
export const orderedCarName = car => `${car.label} (${car.chassis}, ${car.fits || car.years})`;
