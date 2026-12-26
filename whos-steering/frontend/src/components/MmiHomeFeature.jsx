import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { THEMES_PATH } from '../lib/mmiThemes';
import { useDialog } from './Experience';
import DirectionalArrow from './DirectionalArrow';
import './MmiHomeFeature.css';

const screenshot = '/mmi-themes/black-a6/home/05-apex.webp';
const PURCHASE = `${THEMES_PATH}#purchase`;
const dismissal = 'ws_mmi_home_popup_v1';

export function MmiShowroomLink() {
  return (
    <div className="mmi-showroom-link">
      <Link className="mmi-showroom-main" to={THEMES_PATH}>
        <img className="mmi-showroom-image" src={screenshot} alt="" width="800" height="480" loading="lazy" />
        <span className="mmi-showroom-copy">
          <strong>Audi MMI 3G+ Software</strong>
          <span>18 switchable themes for your Audi</span>
        </span>
        <span className="mmi-showroom-action">Explore MMI <DirectionalArrow /></span>
      </Link>
      <Link className="mmi-showroom-buy" to={PURCHASE}>Start my purchase</Link>
    </div>
  );
}

// Shown once per visit. The newsletter popup waits for the next time.
export const mmiPopupSeen = () => {
  try { return Boolean(sessionStorage.getItem(dismissal)); } catch { return true; }
};

export default function MmiHomeFeature() {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (mmiPopupSeen()) return undefined;
    const timer = setTimeout(() => {
      setOpen(true);
      try {
        sessionStorage.setItem(dismissal, '1');
      } catch {}
    }, 1400);
    return () => clearTimeout(timer);
  }, []);

  const close = () => setOpen(false);
  useDialog(dialog, open, close);

  return <>
    {open && <div className="mmi-popup-overlay" onClick={event => {
      if (event.target === event.currentTarget) close();
    }}>
      <section className="mmi-popup" role="dialog" aria-modal="true" tabIndex={-1} ref={dialog} aria-labelledby="mmi-popup-title">
        <button type="button" className="mmi-popup-close" aria-label="Close Audi MMI popup" onClick={close}>×</button>
        <div className="mmi-popup-visual">
          <img src={screenshot} alt="Audi MMI home screen in Apex" width="800" height="480" />
        </div>
        <div className="mmi-popup-copy">
          <h2 id="mmi-popup-title">Audi MMI <em>3G+ Software</em></h2>
          <p>Switch between 18 cockpit themes. Choose Platinum to put your own car in the interface and on the startup screen.</p>
          <div className="mmi-popup-actions">
            <Link className="btn" to={PURCHASE}>Start my purchase</Link>
            <Link to={THEMES_PATH}>Explore Audi MMI <DirectionalArrow /></Link>
          </div>
        </div>
      </section>
    </div>}
  </>;
}
