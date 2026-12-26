// The switches for the theme page. Everything here is safe to change by hand.
// The theme pictures are kept by browsers for a day, see netlify.toml.

// Audi's original screens, made from photos of our own MMI: straightened and cleaned up,
// with the words set again in a similar typeface exactly where they were.
// Set originalScreensReady to false to take the slider off the live site.
// Our own MMI has two extra Drive Select modes, Efficiency and Race, that stock U.S. cars
// do not have. The page says whose car it is.
// Never use a drawn or downloaded Audi screen.
export const originalScreensReady = true;
export const ORIGINAL_SCREENS = {
  'home': '/mmi-themes/before/home-factory.webp',
  'drive-select': '/mmi-themes/before/drive-select-factory.webp',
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
