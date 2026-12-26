import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useCart } from '../context';
import { useDialog } from '../components/Experience';
import { ProductWaitlist, WaitlistUnsubscribe } from '../components/ProductWaitlist';
import ThemeSlider from '../components/ThemeSlider';
import { CONFIRMED_IN_CAR, isTestSite, originalScreensReady } from '../lib/mmiThemeSettings';
import {
  EXAMPLE_CARS, FEATURED_THEMES, GAUGES_WAITLIST, INSTALL_PATH, SCREENS, SLIDER_THEMES, THEMES, THEMES_PATH, THEMES_WAITLIST,
  THEME_OPTIONS, orderedCarName, themeAlt, themeCar, themeImage, themeLoop, themeMoney,
} from '../lib/mmiThemes';
import './MmiThemes.css';

const SAMPLE_NOTE = 'Screens shown are renderings of the software with sample data. Available functions depend on the car’s equipment.';

const EVERY_THEME = [
  ['Its own three pages', 'Each theme has its own Home, Car page and Audi drive select page.'],
  ['Edge to edge', 'Pages fill the whole screen, without the black borders of the older pages.'],
  ['Time, day and date', 'Always at the top, with the names of the four corner keys in a new, easier font.'],
  ['Now playing on Home', 'Song title and artist or the radio station, with small moving bars.'],
  ['Drive mode on Home', 'See the current Audi drive select mode without opening the menu.'],
  ['Trip miles', 'Counted by GPS, starting at zero. They do not match the instrument cluster exactly, and you can reset them in the Audi settings list.'],
  ['Connection icons', 'Bluetooth and Wi-Fi icons appear on Home only while something is connected.'],
  ['Oil level status', 'Shown on Home, next to the trip miles.'],
  CONFIRMED_IN_CAR.homeSwitches && ['You choose what Home shows', 'Switches for trip, oil level, now playing and drive mode in the Audi settings list.'],
].filter(Boolean);

const SHARED_PAGES = [
  'Setup MMI, with a picture carousel to pick a theme',
  'Radio: stations, band, functions and settings',
  'Media: player, source and settings',
  'Telephone, call lists and phone settings',
  'Tone: bass, treble, balance and fader, BOSE sound',
  'Set individual, driver assist, vehicle settings, lighting, central locking and seats',
  'Servicing and checks: oil level, service intervals and tire pressure',
  'Navigation menus: destination, route and settings. The map itself stays Audi’s',
  'Parking aid settings, time and date, units and language',
  CONFIRMED_IN_CAR.trafficPages && 'Info: traffic messages on a road, with distance and delay',
].filter(Boolean);

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => setReduced(Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)), []);
  return reduced;
}

function HeroScreen({ reducedMotion }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [intro, setIntro] = useState(originalScreensReady);
  const theme = FEATURED_THEMES[index];
  const running = !paused && !reducedMotion && !intro;
  useEffect(() => {
    if (!running) return undefined;
    const next = (index + 1) % FEATURED_THEMES.length;
    const picture = new Image();
    picture.src = themeImage(FEATURED_THEMES[next]);
    let stopped = false;
    const timer = setTimeout(() => {
      const show = () => { if (!stopped && document.visibilityState === 'visible') setIndex(next); };
      (picture.decode ? picture.decode() : Promise.resolve()).then(show, show);
    }, 4500);
    return () => { stopped = true; clearTimeout(timer); };
  }, [index, running]);
  if (intro && !reducedMotion) return <div className="theme-hero-screen"><ThemeSlider theme={FEATURED_THEMES[0]} onDone={() => setIntro(false)} /></div>;
  return <div className="theme-hero-screen" style={{ '--accent': theme.accent }}>
    <div className="theme-bezel"><img key={theme.id} src={themeImage(theme)} alt={themeAlt(theme, 'home', 'black-a6')} width="800" height="480" fetchpriority="high" /></div>
    <div className="theme-hero-caption"><span>{theme.name}</span>{!reducedMotion && <button type="button" className="theme-text-button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'}</button>}</div>
  </div>;
}

function ThemeCard({ theme, car, reducedMotion, onOpen }) {
  const [moving, setMoving] = useState(false);
  const play = moving && car === 'black-a6' && !reducedMotion;
  return <li><button type="button" className="theme-card" style={{ '--accent': theme.accent }} aria-haspopup="dialog"
    onClick={onOpen} onPointerEnter={event => setMoving(event.pointerType === 'mouse')} onPointerLeave={() => setMoving(false)}>
    <span className="theme-screen">
      <img src={themeImage(theme, 'home', car)} alt={themeAlt(theme, 'home', car)} width="800" height="480" loading="lazy" />
      {play && <img className="theme-loop" src={themeLoop(theme)} alt="" />}
    </span>
    <span className="theme-card-name">{theme.name}</span>
  </button></li>;
}

function ThemeDialog({ theme, car, reducedMotion, compare, onClose, onMove }) {
  const panel = useRef(null);
  const [view, setView] = useState('home');
  const [moving, setMoving] = useState(false);
  useDialog(panel, true, onClose);
  useEffect(() => setMoving(false), [theme, view]);
  const canMove = car === 'black-a6' && view === 'home';
  const onKeyDown = event => {
    if (event.target.closest('[role="slider"]')) return;
    if (event.key === 'ArrowLeft') onMove(-1);
    if (event.key === 'ArrowRight') onMove(1);
  };
  const swipe = useRef(null);
  return <div className="theme-dialog-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="theme-dialog" ref={panel} role="dialog" aria-modal="true" aria-labelledby="theme-dialog-title" tabIndex={-1} style={{ '--accent': theme.accent }} onKeyDown={onKeyDown}>
      <div className="theme-dialog-head">
        <h2 id="theme-dialog-title">{theme.name}</h2>
        <button type="button" className="theme-close" aria-label="Close" onClick={onClose}><svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" /></svg></button>
      </div>
      <div className="theme-tabs" role="group" aria-label="Screen">
        {Object.entries(SCREENS).map(([id, label]) => <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
        {compare && <button type="button" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>Compare with original</button>}
      </div>
      {view === 'compare'
        ? <ThemeSlider theme={theme} car={car} />
        : <div className="theme-screen" onTouchStart={event => { swipe.current = event.touches[0].clientX; }} onTouchEnd={event => {
          const distance = event.changedTouches[0].clientX - swipe.current;
          if (Math.abs(distance) > 50) onMove(distance > 0 ? -1 : 1);
        }}>
          <img key={theme.id + view + car} src={themeImage(theme, view, car)} alt={themeAlt(theme, view, car)} width="800" height="480" />
          {canMove && moving && <img className="theme-loop" src={themeLoop(theme)} alt="" />}
        </div>}
      <p>{theme.text}</p>
      <div className="theme-dialog-foot">
        <button type="button" className="theme-text-button" onClick={() => onMove(-1)}>Previous theme</button>
        {canMove && <button type="button" className="theme-text-button" aria-pressed={moving} onClick={() => setMoving(!moving)}>{moving ? 'Stop' : reducedMotion ? 'Play animation' : 'Turn the menu knob'}</button>}
        <button type="button" className="theme-text-button" onClick={() => onMove(1)}>Next theme</button>
      </div>
    </div>
  </div>;
}

function Compare({ car }) {
  const [index, setIndex] = useState(0);
  const [screen, setScreen] = useState('home');
  const theme = SLIDER_THEMES[index];
  return <section className="theme-section" id="before-after">
    <h2>From Audi’s screen to yours</h2>
    {!originalScreensReady && <p className="theme-test-note">Test view. This section is not on the live site until the original Audi pictures are in.</p>}
    <div className="theme-tabs" role="group" aria-label="Screen to compare">{Object.entries(SCREENS).map(([id, label]) => <button type="button" key={id} aria-pressed={screen === id} onClick={() => setScreen(id)}>{label}</button>)}</div>
    <ThemeSlider theme={theme} screen={screen} car={car} onNext={() => setIndex(current => (current + 1) % SLIDER_THEMES.length)} />
    <div className="theme-names" role="group" aria-label="Theme to compare">{THEMES.map(item => <button type="button" key={item.id} aria-pressed={item === theme} onClick={() => setIndex(SLIDER_THEMES.indexOf(item))}>{item.name}</button>)}</div>
    <p className="theme-note">{originalScreensReady && 'Original Audi screen: a screenshot from our own A6. '}WhosSteering? screen: a rendering of our software with sample data.</p>
  </section>;
}

function OrderPanel({ offer }) {
  const { addItem, setCartOpen } = useCart();
  const [choice, setChoice] = useState({ car: '', color: '', optics: '' });
  const [error, setError] = useState('');
  const set = (key, value) => { setChoice({ ...choice, [key]: value }); setError(''); };
  function add(event) {
    event.preventDefault();
    if (!choice.car || !choice.color || !choice.optics) { setError('Choose your model, color and trim first.'); return; }
    addItem({
      name: THEME_OPTIONS.name,
      detail: `${orderedCarName(themeCar(choice.car))} · ${choice.color} · ${choice.optics}`,
      price: offer.priceCents / 100,
      config: { productType: THEME_OPTIONS.productType, ...choice },
    });
    setCartOpen(true);
  }
  if (!offer?.open) return <div className="theme-order-panel">
    <h3>{offer ? 'Not on sale yet' : 'Checking availability…'}</h3>
    {offer && <><p>Leave your email and we’ll tell you when you can order.</p>
      <ProductWaitlist product={THEMES_WAITLIST} button="Tell me when I can order" consentText="Email me when the Audi 3G MMI themes are available." /></>}
  </div>;
  return <form className="theme-order-panel theme-form" onSubmit={add}>
    <h3>All 18 themes, {themeMoney(offer.priceCents)}</h3>
    <div><label className="fl" htmlFor="theme-car">Model and years</label><select className="fi" id="theme-car" value={choice.car} onChange={event => set('car', event.target.value)}><option value="">Choose your car</option>{THEME_OPTIONS.cars.map(car => <option key={car.id} value={car.id}>{orderedCarName(car)}</option>)}</select></div>
    <div className="theme-form-row">
      <div><label className="fl" htmlFor="theme-color">Color</label><select className="fi" id="theme-color" value={choice.color} onChange={event => set('color', event.target.value)}><option value="">Choose the color</option>{THEME_OPTIONS.colors.map(color => <option key={color}>{color}</option>)}</select></div>
      <div><label className="fl" htmlFor="theme-optics">Trim</label><select className="fi" id="theme-optics" value={choice.optics} onChange={event => set('optics', event.target.value)}><option value="">Choose the trim</option>{THEME_OPTIONS.optics.map(optics => <option key={optics}>{optics}</option>)}</select></div>
    </div>
    <p>You enter your VIN at checkout. Your download is locked to that VIN and will not install in any other car.</p>
    <dl className="theme-terms"><dt>MMI software it needs</dt><dd>{offer.softwareText}</dd><dt>Refunds</dt><dd>{offer.refundText}</dd></dl>
    {error && <p className="theme-error" role="alert">{error}</p>}
    <button className="btn">Add to cart</button>
  </form>;
}

function CheckYourCar() {
  const blank = { name: '', email: '', model: '', year: '', software: '' };
  const [form, setForm] = useState(blank);
  const [photo, setPhoto] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const field = key => ({ className: 'fi', id: `check-${key}`, value: form[key], onChange: event => setForm({ ...form, [key]: event.target.value }) });
  async function submit(event) {
    event.preventDefault();
    if (photo?.size > 10 * 1024 * 1024) { setError('Choose a photo smaller than 10 MB.'); return; }
    setStatus('sending');
    setError('');
    try {
      let photoUrl = '';
      if (photo) {
        const body = new FormData();
        body.append('photo', photo);
        const response = await fetch(`${process.env.REACT_APP_API_URL || ''}/api/upload/wheel-photo`, { method: 'POST', body });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.url) throw new Error(result.error || 'The photo could not be sent. Try again, or send the form without it.');
        photoUrl = result.url;
      }
      await apiFetch('/api/contact', { method: 'POST', body: JSON.stringify({
        name: form.name,
        email: form.email,
        vehicle: `${form.year} Audi ${form.model}`,
        message: `Audi 3G MMI themes: please check my car.\nModel: ${form.model}\nYear: ${form.year}\nMMI software version: ${form.software || 'not given'}\nPhoto of the screen: ${photoUrl || 'not sent'}`,
      }) });
      setForm(blank);
      setPhoto(null);
      setStatus('done');
    } catch (problem) {
      setError(problem.message);
      setStatus('idle');
    }
  }
  return <section className="theme-section theme-split" id="check-your-car">
    <div><h2>Check your car</h2><p>Send us your model, year and MMI software version, and we’ll tell you if the themes fit. A photo of the MMI screen helps.</p><p>We developed and tested the themes in our own A6 (C7) 3.0T. The other models get the same themes with their own car pictures.</p></div>
    {status === 'done' ? <p className="theme-waitlist-done" role="status">Thank you. We’ll reply to your email.</p> : <form className="theme-form" onSubmit={submit}>
      <div className="theme-form-row">
        <div><label className="fl" htmlFor="check-model">Model</label><select required {...field('model')}><option value="">Choose</option>{[...new Set(THEME_OPTIONS.cars.map(car => car.label))].map(label => <option key={label}>{label}</option>)}<option>Another Audi</option></select></div>
        <div><label className="fl" htmlFor="check-year">Year</label><input required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="Four digits, such as 2014" {...field('year')} /></div>
      </div>
      <div><label className="fl" htmlFor="check-software">MMI software version (if you know it)</label><input maxLength={80} {...field('software')} /></div>
      <div><label className="fl" htmlFor="check-photo">Photo of the MMI screen (optional)</label><input className="fi" id="check-photo" type="file" accept="image/*" onChange={event => setPhoto(event.target.files[0] || null)} /></div>
      <div className="theme-form-row">
        <div><label className="fl" htmlFor="check-name">Name</label><input required maxLength={100} autoComplete="name" {...field('name')} /></div>
        <div><label className="fl" htmlFor="check-email">Email</label><input required type="email" maxLength={254} autoComplete="email" {...field('email')} /></div>
      </div>
      {error && <p className="theme-error" role="alert">{error}</p>}
      <button className="btn" disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : 'Check my car'}</button>
    </form>}
  </section>;
}

export function MmiThemesCard() {
  return <article className="catalog-accessory-card">
    <Link to={THEMES_PATH} className="catalog-accessory-media" aria-label="Explore the Audi 3G MMI themes"><img src={themeImage(FEATURED_THEMES[0])} alt={themeAlt(FEATURED_THEMES[0], 'home', 'black-a6')} loading="lazy" /><span className="catalog-accessory-label">AUDI</span></Link>
    <div className="catalog-accessory-body"><h2><Link to={THEMES_PATH}>AUDI 3G MMI THEMES</Link></h2><p className="catalog-accessory-meta">13 Audi models · 6, 7 and 8 series</p><p>18 new looks for the screen you already have, with your own model and color in every theme.</p><div className="catalog-accessory-tags"><span>18 THEMES</span><span>YOUR CAR, YOUR COLOR</span><span>SD CARD INSTALL</span></div><div className="catalog-accessory-price" /><Link className="btn" to={THEMES_PATH}>VIEW DETAILS</Link></div>
  </article>;
}

export default function MmiThemes() {
  const reducedMotion = useReducedMotion();
  const [car, setCar] = useState('black-a6');
  const [open, setOpen] = useState(null);
  const [offer, setOffer] = useState(null);
  const [testSite, setTestSite] = useState(false);
  useEffect(() => {
    setTestSite(isTestSite());
    apiFetch('/api/theme-orders/offer').then(setOffer, () => setOffer({ open: false }));
  }, []);
  const compare = originalScreensReady || testSite;
  const questions = [
    ['Does it fit my car?', <>It is made for the 13 models in the <a href="#order">order form list</a>, with the Audi 3G MMI. {offer?.softwareText || 'Not sure about your MMI software?'} <a href="#check-your-car">Check your car</a> before you order.</>],
    ['Why do you need my VIN?', 'We lock your files to it. They install in the car with that VIN and in no other car. If the VIN on the order is wrong, nothing is installed, and we can correct it.'],
    ['How long does the install take?', <>Up to 35 minutes, with the car parked and the MMI on the whole time. See <Link to={INSTALL_PATH}>all the steps</Link>.</>],
    ['Do I need a new screen?', 'No. The themes run on the original screen, and you use the original MMI knob and buttons.'],
    ['Can I switch themes myself?', 'Yes. Open Setup MMI, then Themes, and pick one. The MMI does not need a restart.'],
    ['Do the original functions still work?', 'The themes change how the menus look and add information to them. The navigation map stays Audi’s. What you see depends on the equipment in your car.'],
    CONFIRMED_IN_CAR.spanishAndFrench && ['Which languages are included?', 'English, Spanish and French. The themes follow the language set in the MMI.'],
    ['When will live gauges be ready?', 'They are in development and have no date yet. Sign up above and we’ll tell you.'],
    ['How do I go back to the original look?', offer?.restoreText || <>Please <Link to="/contact">ask us</Link> before you order.</>],
    ['Is this made by Audi?', 'No. WhosSteering? is an independent company, and Audi did not make or approve these themes.'],
  ].filter(Boolean);

  return <main className="themes-page">
    <header className="theme-hero">
      <div><h1>The screen your Audi should have had</h1>
        <p>18 themes for the Audi 3G MMI, with your own model and color. They install from an SD card, on the screen you already have.</p>
        <div className="theme-actions"><a className="btn" href="#themes">See all 18 themes</a><a className="btn-outline" href="#check-your-car">Check your car</a></div>
      </div>
      <HeroScreen reducedMotion={reducedMotion} />
    </header>
    <WaitlistUnsubscribe />

    <section className="theme-section" id="themes">
      <h2>All 18 themes</h2>
      <div className="theme-tabs" role="group" aria-label="Example car">{EXAMPLE_CARS.map(item => <button type="button" key={item.id} aria-pressed={car === item.id} onClick={() => setCar(item.id)}>{item.label}</button>)}</div>
      <p className="theme-note">Three examples. <a href="#order">Your download shows the model, color and trim you order.</a></p>
      <ul className="theme-grid">{THEMES.map((theme, index) => <ThemeCard key={theme.id} theme={theme} car={car} reducedMotion={reducedMotion} onOpen={() => setOpen(index)} />)}</ul>
      <p className="theme-note">{SAMPLE_NOTE}</p>
    </section>

    <section className="theme-section theme-split theme-switch">
      <img className="theme-list-image" src="/mmi-themes/themes-list.webp" alt="The Themes page in Setup MMI, with Night Run selected" width="800" height="480" loading="lazy" />
      <div><h2>Switch themes yourself, in the car</h2><p>All 18 are included. Open Setup MMI, then Themes, turn the knob and pick one. Set up themes while parked.</p></div>
    </section>

    {compare && <Compare car={car} />}

    <section className="theme-section">
      <h2>More than new pictures</h2>
      <dl className="theme-features">{EVERY_THEME.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
    </section>

    <section className="theme-section theme-split">
      <div><h2>Audi drive select, redrawn</h2><p>You see the ride height move, with the engine, steering and suspension setting of each mode. Which modes appear depends on the car.</p><p>When the MMI has time during start-up, it opens with your own model and color: the front of the car in the dark, its daytime running lights and the rings.</p></div>
      <img className="theme-list-image" src={themeImage(THEMES[5], 'drive-select', car)} alt={themeAlt(THEMES[5], 'drive-select', car)} width="800" height="480" loading="lazy" />
    </section>

    <section className="theme-section theme-split">
      <h2>The other pages match, too</h2>
      <div><p>These pages share one new design and take the accent color of your theme.</p><ul className="theme-list">{SHARED_PAGES.map(page => <li key={page}>{page}</li>)}</ul></div>
    </section>

    <section className="theme-section theme-split" id="gauges">
      <div><h2>Coming soon</h2><p className="theme-status">In development</p>
        <h3>Active Gauges</h3><p>Live engine data from a DS1 and other Wi-Fi dongles. Gauges is already in the menu and opens a “coming soon” screen. We are designing three looks: Telemetry Grid, Cockpit and Data Logger.</p>
        <p className="theme-status">In development</p><h3>Animated seat screens</h3><p>A drawn seat that shows what is moving, and a seat memory screen.</p></div>
      <div className="theme-order-panel"><h3>Tell me when Gauges is ready</h3><ProductWaitlist product={GAUGES_WAITLIST} button="Tell me" consentText="Email me when Active Gauges is ready." /></div>
    </section>

    <section className="theme-section theme-split" id="order">
      <div><h2>Made for your car</h2>
        <ol className="theme-steps">
          <li>Pick your car, color and trim, and enter your VIN at checkout.</li>
          <li>We lock your files to your VIN, and you download them from your account.</li>
          <li>Copy them to an SD card, put it in the car and follow the steps on the screen.</li>
          <li>Pick a theme in Setup MMI, then Themes.</li>
        </ol>
        <p><Link className="theme-link" to={INSTALL_PATH}>Read the full install steps</Link></p>
        <h3>13 Audi models with the 3G MMI</h3>
        <ul className="theme-cars">{THEME_OPTIONS.cars.map(item => <li key={item.id}><strong>{item.label}</strong> {item.years}</li>)}</ul>
      </div>
      <OrderPanel offer={offer} />
    </section>

    <CheckYourCar />

    <section className="theme-section theme-faq"><h2>Questions</h2>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
    {open !== null && <ThemeDialog theme={THEMES[open]} car={car} reducedMotion={reducedMotion} compare={compare} onClose={() => setOpen(null)} onMove={by => setOpen((open + by + THEMES.length) % THEMES.length)} />}
  </main>;
}
