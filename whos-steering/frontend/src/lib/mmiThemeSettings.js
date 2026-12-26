// The switches for the theme page. Everything here is safe to change by hand.

// Audi's original screens, 800x480, from our own car. Put both files in
// public/mmi-themes/before/ and set originalScreensReady to true: the slider
// then goes live everywhere. Never use a drawn or downloaded Audi screen.
export const originalScreensReady = false;
export const ORIGINAL_SCREENS = {
  'home': '/mmi-themes/before/home-before.png',
  'drive-select': '/mmi-themes/before/drive-select-before.png',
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
