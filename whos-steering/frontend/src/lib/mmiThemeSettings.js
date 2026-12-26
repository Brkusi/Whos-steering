// The switches for the theme page. Everything here is safe to change by hand.
// The theme pictures are kept by browsers for a day, see netlify.toml.

// Audi's original screens, 800x480, photographed in our own car and straightened.
// Set originalScreensReady to false to take the slider off the live site.
// Never use a drawn or downloaded Audi screen.
export const originalScreensReady = true;
export const ORIGINAL_SCREENS = {
  'home': '/mmi-themes/before/home-before.webp',
  'drive-select': '/mmi-themes/before/drive-select-before.webp',
};

// [CONFIRM] Hidden until each one is checked in the car.
export const CONFIRMED_IN_CAR = {
  trafficPages: false,
  homeSwitches: false,
  spanishAndFrench: false,
};

// Draft features show only on this computer and on Netlify preview links
// (deploy-preview-12--site.netlify.app), never on the live site.
export const isTestSite = () => typeof window !== 'undefined' &&
  (/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) || window.location.hostname.includes('--'));
