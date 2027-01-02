// An iPad calls itself a Mac, but only the iPad has a touch screen.
const iPad = () => /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
export const isMobile = () => iPad() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const isMac = () => !isMobile() && /Macintosh/.test(navigator.userAgent);
// The install video for this device.
export const deviceVideo = () => (isMac() ? 'mac' : !isMobile() ? 'windows' : /Android/i.test(navigator.userAgent) ? 'android' : 'iphone');
