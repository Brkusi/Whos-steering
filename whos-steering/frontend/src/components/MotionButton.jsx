import { setMotion, useMotion } from '../lib/motion';
import './MotionButton.css';

// WCAG 2.2.2: what starts by itself and moves for more than five seconds can be paused.
export default function MotionButton() {
  const on = useMotion();
  const label = on ? 'Pause moving pictures' : 'Play moving pictures';
  return <button type="button" className="motion-button" aria-label={label} title={label} onClick={() => setMotion(!on)}>
    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">{on ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M4 2l10 6-10 6z" />}</svg>
  </button>;
}
