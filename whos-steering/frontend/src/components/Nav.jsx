import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useCart, useAuth } from '../context';
import CartDrawer from './CartDrawer';
import { THEMES_PATH } from '../lib/mmiThemes';
import AnnouncementBar from './AnnouncementBar';
import {LIGHTS_CLUSTERS_CATALOG} from '../lib/ambientLighting';
export default function Nav() {
  const {
    count,
    cartOpen,
    setCartOpen
  } = useCart();
  const {
    user
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const menuButton = useRef(null);
  useEffect(() => setMenuOpen(false), [location]);
  const lightsSelected = location.pathname === '/catalog' && ['digital-clusters-lighting', 'lighting'].includes(new URLSearchParams(location.search).get('category'));
  const catalogLinkClass = ({isActive}) => isActive && !lightsSelected ? 'active' : '';
  const lightsLink = <Link to={LIGHTS_CLUSTERS_CATALOG} className={lightsSelected ? 'active' : undefined} aria-current={lightsSelected ? 'page' : undefined}>LIGHTING/CLUSTERS</Link>;
  const links = [['/catalog', 'CATALOG'], ['/build', 'CONFIGURE'], ['/track-order', 'TRACK'], ['/contact', 'CONTACT']];
  return <>
    <AnnouncementBar />
    <header className="site-header site-header-original" onKeyDown={e => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <Link className="site-logo" to="/" aria-label="Who's Steering home"><img src="/ws-logo.png" alt="Who's Steering" /></Link>
      <nav className="desktop-links" aria-label="Main navigation">{links.slice(0, 2).map(([to, label]) => <NavLink key={to} to={to} className={to === '/catalog' ? catalogLinkClass : to === '/build' && location.pathname === '/configure' ? 'active' : undefined}>{label}</NavLink>)}{lightsLink}{user?.is_admin && <NavLink to="/admin">Admin</NavLink>}</nav>
      <div className="header-actions"><nav className="desktop-links" aria-label="Support navigation">{links.slice(2).map(([to,label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</nav><NavLink className="account-link" to={user ? '/account' : '/login'}>{user ? 'ACCOUNT' : 'LOGIN'}</NavLink><button className="icon-button cart-trigger" aria-label={`Open cart, ${count} items`} onClick={() => setCartOpen(true)}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 7h14l-2 9H8L5 3H2" /><circle cx="9" cy="20" r="1" /><circle cx="17" cy="20" r="1" /></svg>{count > 0 && <span key={count}>{count}</span>}</button><button ref={menuButton} className="icon-button menu-toggle" aria-expanded={menuOpen} aria-controls="mobile-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? '✕' : '☰'}</button></div>
      {menuOpen && <nav id="mobile-menu" className="mobile-menu" aria-label="Mobile navigation">{links.map(([to, label]) => <NavLink key={to} to={to} className={to === '/catalog' ? catalogLinkClass : undefined}>{label}<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 19 5M5 5h14v14"/></svg></NavLink>)}{lightsLink}<Link to={THEMES_PATH}>AUDI MMI SOFTWARE</Link><Link to={user ? '/account' : '/login'}>{user ? 'ACCOUNT' : 'LOGIN'}</Link>{user?.is_admin && <Link to="/admin">Admin dashboard</Link>}</nav>}
    </header><CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
  </>;
}
