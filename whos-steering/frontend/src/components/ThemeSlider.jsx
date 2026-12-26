import { useCallback, useEffect, useRef, useState } from 'react';
import { ORIGINAL_SCREENS, originalScreensReady } from '../lib/mmiThemeSettings';
import { SCREENS, themeAlt, themeImage } from '../lib/mmiThemes';
import './ThemeSlider.css';

const HOLD_ORIGINAL = 1200, SLIDE = 1400, HOLD_THEME = 3000, RESUME = 6000;
const ease = t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = value => Math.min(100, Math.max(0, value));

// Both screens stay still; only the edge between them moves. At 100 the
// original Audi screen covers the frame, at 0 the theme does.
export default function ThemeSlider({ theme, screen = 'home', car = 'black-a6', onNext, onDone }) {
  const root = useRef(null), handle = useRef(null);
  const position = useRef(100), drag = useRef(null), resumeAt = useRef(0);
  const [playing, setPlaying] = useState(true);
  const [still, setStill] = useState(false);
  const [visible, setVisible] = useState(false);
  const next = useRef({ onNext, onDone });
  next.current = { onNext, onDone };
  const image = themeImage(theme, screen, car);

  const moveTo = useCallback(value => {
    position.current = clamp(value);
    root.current?.style.setProperty('--pos', `${position.current}%`);
    const shown = Math.round(position.current);
    handle.current?.setAttribute('aria-valuenow', shown);
    handle.current?.setAttribute('aria-valuetext', `${shown} percent original Audi screen`);
  }, []);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return undefined;
    const update = () => { setStill(query.matches); if (query.matches) moveTo(50); };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [moveTo]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    let onScreen = false;
    const update = () => setVisible(onScreen && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); }, { threshold: .4 });
    observer.observe(root.current);
    document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);

  useEffect(() => {
    if (!playing || still || !visible) return undefined;
    let frame, stopped = false, step = position.current >= 99 ? 'original' : 'uncover', started = null, from = position.current;
    const go = (name, now) => { step = name; started = now; from = position.current; };
    const tick = now => {
      if (stopped) return;
      frame = requestAnimationFrame(tick);
      if (drag.current || now < resumeAt.current) { started = null; step = 'uncover'; return; }
      if (started === null) { started = now; from = position.current; }
      const time = now - started;
      if (step === 'original' && time >= HOLD_ORIGINAL) go('uncover', now);
      else if (step === 'uncover') {
        moveTo(from * (1 - ease(Math.min(1, time / SLIDE))));
        if (time >= SLIDE) go('theme', now);
      } else if (step === 'theme' && time >= HOLD_THEME) {
        if (next.current.onDone) { stopped = true; next.current.onDone(); return; }
        go('cover', now);
      } else if (step === 'cover') {
        moveTo(from + (100 - from) * ease(Math.min(1, time / SLIDE)));
        if (time >= SLIDE) { go('original', now); next.current.onNext?.(); }
      }
    };
    // Wait for the picture, so the divider never uncovers an empty frame.
    const picture = new Image();
    picture.src = image;
    const start = () => { if (!stopped) frame = requestAnimationFrame(tick); };
    (picture.decode ? picture.decode() : Promise.resolve()).then(start, start);
    return () => { stopped = true; cancelAnimationFrame(frame); };
  }, [playing, still, visible, image, moveTo]);

  const touched = () => { resumeAt.current = performance.now() + RESUME; };
  const follow = event => {
    const box = root.current.querySelector('.theme-slider-frame').getBoundingClientRect();
    moveTo(((event.clientX - box.left) / box.width) * 100);
    touched();
  };
  const onPointerDown = event => {
    if (event.button) return;
    drag.current = event.pointerId;
    touched();
    // A finger may be starting to scroll the page, so wait until it moves sideways.
    if (event.pointerType === 'mouse') follow(event);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = event => { if (drag.current === event.pointerId) follow(event); };
  const onPointerEnd = event => { if (drag.current === event.pointerId) { drag.current = null; touched(); } };
  const onKeyDown = event => {
    const to = {
      ArrowLeft: position.current - 5, ArrowDown: position.current - 5,
      ArrowRight: position.current + 5, ArrowUp: position.current + 5, Home: 0, End: 100,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    moveTo(to);
    touched();
  };

  return <div className="theme-slider" ref={root} style={{ '--accent': theme.accent }}>
    <div className="theme-slider-labels">
      <span>Original Audi screen{car === 'black-a6' ? '' : ' (from an A6)'}</span>
      <span>WhosSteering? {theme.name}</span>
    </div>
    <div className="theme-slider-frame" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      {originalScreensReady
        ? <img src={ORIGINAL_SCREENS[screen]} alt={`Original Audi ${SCREENS[screen]} screen`} width="800" height="480" draggable="false" />
        : <div className="theme-slider-placeholder">Original Audi screen: photo coming soon</div>}
      <img className="theme-slider-theme" src={image} alt={themeAlt(theme, screen, car)} width="800" height="480" draggable="false" />
      <div className="theme-slider-track">
        <div className="theme-slider-handle" ref={handle} role="slider" tabIndex={0} aria-label="Compare the original Audi screen with the theme" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100} onKeyDown={onKeyDown}>
          <span aria-hidden="true"><svg width="22" height="14" viewBox="0 0 22 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2 1 7l5 5M16 2l5 5-5 5" /></svg></span>
        </div>
      </div>
    </div>
    {!still && !onDone && <button type="button" className="theme-text-button theme-slider-play" aria-pressed={!playing} onClick={() => { resumeAt.current = 0; setPlaying(!playing); }}>{playing ? 'Pause the slide' : 'Play the slide'}</button>}
  </div>;
}
