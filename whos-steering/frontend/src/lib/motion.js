import { useSyncExternalStore } from 'react';

// One switch for everything on the site that moves by itself. It plays unless the visitor
// pauses it, or their device asks for less motion. The choice is kept for the next visit.
const KEY = 'ws_motion';
const listeners = new Set();
let choice;

const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const lessMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

export function motionOn() {
  if (choice === undefined) choice = saved() || (lessMotion() ? 'off' : 'on');
  return choice === 'on';
}
// The CSS animations read this attribute, see experience.css.
const mark = () => { document.documentElement.dataset.motion = motionOn() ? 'on' : 'off'; };

export function setMotion(on) {
  choice = on ? 'on' : 'off';
  try { localStorage.setItem(KEY, choice); } catch {}
  mark();
  listeners.forEach(listener => listener());
}
export function forgetMotion() { choice = undefined; }

const subscribe = listener => { mark(); listeners.add(listener); return () => listeners.delete(listener); };
export const useMotion = () => useSyncExternalStore(subscribe, motionOn, () => true);
