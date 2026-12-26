import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// These pages load after the address does, so a link to a section needs help.
export function useHashScroll(changed) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    const section = document.getElementById(hash.slice(1));
    const go = () => section?.scrollIntoView?.({ behavior: 'instant' });
    go();
    // Late fonts and pictures move the page. Go there once more, unless the visitor scrolled.
    const timer = setTimeout(go, 700);
    const stop = () => clearTimeout(timer);
    const moves = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    moves.forEach(name => window.addEventListener(name, stop, { once: true, passive: true }));
    return () => { stop(); moves.forEach(name => window.removeEventListener(name, stop)); };
  }, [hash, changed]);
}
