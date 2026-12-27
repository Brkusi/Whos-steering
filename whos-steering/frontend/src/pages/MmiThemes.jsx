import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useCart } from '../context';
import { ProductWaitlist, WaitlistUnsubscribe } from '../components/ProductWaitlist';
import MmiRule from '../components/MmiRule';
import MotionButton from '../components/MotionButton';
import ThemeSlider from '../components/ThemeSlider';
import { checkedVin } from '../components/ThemeVinFields';
import { useMotion } from '../lib/motion';
import { useHashScroll } from '../lib/useHashScroll';
import { CONFIRMED_IN_CAR, isTestSite, originalScreensReady } from '../lib/mmiThemeSettings';
import { MMI_VERSIONS, SUPPORTED, checkVin } from '../lib/mmiFit';
import { checkVersion } from '../lib/mmiVersion';
import { GOLD_WAIT } from '../lib/mmiRules';
import { themeProduct } from '../lib/mmiThemePrice';
import {
  EXAMPLE_CARS, FEATURED_THEMES, GAUGES_WAITLIST, INSTALL_PATH, SCREENS, SUPPORT_EMAIL, THEMES, THEMES_PATH, THEMES_WAITLIST,
  THEME_OPTIONS, bootImage, carImage, orderedCarName, themeAlt, themeCar, themeImage, themeLoop, themeMoney,
} from '../lib/mmiThemes';
import './MmiThemes.css';

const { tiers, upgrade, sdCard, restoreCard, photos } = THEME_OPTIONS;
const APEX = THEMES.find(theme => theme.id === '05-apex');
const SECTIONS = [['purchase', 'Buy now'], ['themes', 'Themes'], ['fit', 'Compatibility'], ['install', 'Installation'], ['support', 'Support']];

const FEATURES = [
  ['All 18 themes with on-the-fly switching', true],
  ['Custom Home screen with Car, Media, Radio, Navigation and Telephone shortcuts', true],
  ['Home status display with time, media, trip and drive mode', true],
  ['Drive Select vehicle view with equipment-dependent modes and ride height', true],
  ['Factory MMI controller navigation', true],
  ['Your model, paint and trim from our standard vehicle artwork', true],
  ['All V1 updates, including live gauges and select OBD and DS1 support when available', true],
  ['Artwork made from photos of your own car: paint, wheels and fitment', false],
  ['Your engine bay, recreated from the hood-open photo', false],
  ['Personalized startup screen featuring your car', false],
  [`Changed your car? New artwork later for ${themeMoney(THEME_OPTIONS.update.priceCents)}`, false],
];

// One place for all 18 themes: a large screen, its settings beside it, and small pictures to choose from.
function Gallery({ comparable }) {
  const motion = useMotion();
  const strip = useRef(null);
  const [index, setIndex] = useState(0);
  // The before and after view moves through the themes until the visitor chooses one.
  const [picked, setPicked] = useState(false);
  const [compare, setCompare] = useState(true);
  const [screen, setScreen] = useState('home');
  const [car, setCar] = useState('black-a6');
  const theme = THEMES[index];
  const comparing = comparable && compare;
  const show = next => setIndex((next + THEMES.length) % THEMES.length);
  const pick = next => { setPicked(true); show(next); };
  const moving = screen === 'home' && car === 'black-a6' && motion;
  useEffect(() => {
    // Keeps the chosen theme in view in the row on phones, without moving the page.
    const row = strip.current, item = row.children[index];
    row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
  }, [index]);
  return <section id="themes">
    <h2>Explore all <b>18 themes</b></h2>
    <div className="mmi-gallery">
      <div className="mmi-stage">{comparing
        ? <ThemeSlider theme={theme} screen={screen} car={car} onNext={picked ? undefined : () => show(index + 1)} />
        : <img className="mmi-screen" src={moving ? themeLoop(theme) : themeImage(theme, screen, car)} alt={themeAlt(theme, screen, car)} width="800" height="480" />}</div>
      <div className="mmi-pager"><button type="button" aria-label="Previous theme" onClick={() => pick(index - 1)}>←</button><strong aria-live={picked ? 'polite' : 'off'}>{theme.name} · {index + 1} / {THEMES.length}</strong><MotionButton /><button type="button" aria-label="Next theme" onClick={() => pick(index + 1)}>→</button></div>
      <div className="mmi-strip" ref={strip} role="group" aria-label="Choose a theme">{THEMES.map((item, at) => <button type="button" key={item.id} title={item.name} aria-pressed={at === index} onClick={() => pick(at)}><img src={themeImage(item, screen, car)} alt={item.name} width="800" height="480" loading="lazy" /></button>)}</div>
      <div className="mmi-options">
        <p className="mmi-theme-text">{theme.text}</p>
        <div className="mmi-choice" role="group" aria-label="Theme screen">{Object.entries(SCREENS).map(([id, label]) => <button type="button" key={id} aria-pressed={screen === id} onClick={() => setScreen(id)}>{label}</button>)}</div>
        {comparable && <div className="mmi-choice" role="group" aria-label="View"><button type="button" aria-pressed={compare} onClick={() => setCompare(true)}>Before and after</button><button type="button" aria-pressed={!compare} onClick={() => setCompare(false)}>Theme only</button></div>}
        <div className="mmi-choice" role="group" aria-label="Example car">{EXAMPLE_CARS.map(item => <button type="button" key={item.id} aria-pressed={car === item.id} onClick={() => setCar(item.id)}>{item.label}</button>)}</div>
      </div>
    </div>
    <details><summary>About these pictures, and where to switch themes in the car</summary>
      <p>Theme screens are renderings of the software with sample data. Available functions depend on the car’s equipment.{originalScreensReady && ' Audi’s original screens are cleaned-up photos of the creator’s car. Its Drive Select also shows Efficiency and Race, which a stock U.S. car does not have.'}</p>
      <p>While parked, go to Setup MMI, then Themes. You can switch themes without restarting.</p><img className="mmi-wide" src="/mmi-themes/themes-list.webp" alt="Theme selection in Setup MMI" width="800" height="480" loading="lazy" /></details>
  </section>;
}

// Always in reach, except where the purchase box itself is on the screen.
function PurchaseButton() {
  const [there, setThere] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setThere(entry.isIntersecting));
    observer.observe(document.getElementById('purchase'));
    return () => observer.disconnect();
  }, []);
  return there ? null : <a className="mmi-floating" href="#purchase">Start my purchase</a>;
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
  return <details id="check-your-car"><summary>Not sure? Ask us to check your car</summary>
    <p>Send us your model, year and MMI software version. A photo of the Version information screen helps.</p>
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
  </details>;
}

function Packages({ tier, setTier }) {
  return <section id="pricing" className="mmi-order-step" aria-labelledby="mmi-packages-heading">
    <h3 id="mmi-packages-heading">1. Choose your <b>package</b></h3>
    <div className="mmi-plans" role="radiogroup" aria-label="Package">
      {[['gold', 'Gold', 'Your model and color from our standard artwork'], ['platinum', 'Platinum', 'Artwork made from photos of your own car']].map(([id, label, text]) => <label className="mmi-package" key={id}>
        <input type="radio" name="mmi-tier" checked={tier === id} onChange={() => setTier(id)} /><span><strong>{themeMoney(tiers[id].priceCents)}</strong><em>{label}</em><small>{text}</small></span>
      </label>)}
    </div>
    {tier === 'platinum' && <p className="mmi-package-note">Pay first, then upload six photos in your account. Your custom artwork and startup screen take 12–24 business hours after we receive your photos.</p>}
    <a className="mmi-secondary" href="#fit">Continue to your Audi</a>
    <details className="mmi-order-details">
      <summary>Compare everything included</summary>
      <table className="mmi-compare" aria-label="Gold and Platinum features">
        <thead><tr><th scope="col">Features and add-ons</th><th scope="col">Gold</th><th scope="col">Platinum</th></tr></thead>
        <tbody>{FEATURES.map(([text, gold]) => <tr key={text}><th scope="row">{text}</th><td>{gold ? '✓ Included' : <span aria-label="Not included">✕</span>}</td><td>✓ {text.includes('$') ? 'Available' : 'Included'}</td></tr>)}
          <tr><th scope="row">Restore card file to download, brings back the original Audi look</th><td>✓ Included</td><td>✓ Included</td></tr>
          <tr><th scope="row">Prebuilt SD card, free shipping in the contiguous U.S.</th><td>+{themeMoney(sdCard.priceCents)} <span>optional</span></td><td>+{themeMoney(sdCard.priceCents)} <span>optional</span></td></tr>
          <tr><th scope="row">Restore card, free shipping in the contiguous U.S.</th><td>+{themeMoney(restoreCard.priceCents)} <span>optional</span></td><td>+{themeMoney(restoreCard.priceCents)} <span>optional</span></td></tr></tbody>
      </table>
      <div className="mmi-note"><strong>Gold files are typically ready quickly</strong><p>{GOLD_WAIT} We email you when you can download them.</p></div>
      <div className="mmi-note"><strong>Platinum artwork takes 12–24 business hours</strong><p>The time starts when your six photos are in. Check your email in case we need a clearer photo or a better angle. See the <a href="#photos">photo guide</a>.</p></div>
      <p>All V1 updates are free for Gold and Platinum. Live gauges and support for select OBD setups, including Dyno Spectrum DS1, are in development and have no date yet.</p>
    </details>
  </section>;
}

function GoldUpgrade() {
  return <section className="mmi-upgrade-card"><span className="mmi-tag">For Gold owners</span>
    <h2>Have Gold and want the full <b>Platinum</b> package?</h2>
    <p>Upgrade your Gold order for <strong>{themeMoney(upgrade.priceCents)}</strong>. You get artwork made from photos of your car, including its wheels, paint, fitment and engine bay, plus a personalized startup screen.</p>
    <Link className="mmi-secondary" to="/account">Upgrade in your account</Link>
  </section>;
}

// A looping picture, not a video: phones play it by themselves, also in a battery saving mode.
// Paused, it shows the car without the animation.
function BootScreen({ build, platinum }) {
  const motion = useMotion();
  const chosen = Boolean(build.car && build.color);
  const shown = chosen ? build : { car: 'rs6-avant', color: 'Sepang Blue', optics: 'Black optics' };
  const name = `Audi ${themeCar(shown.car).label} · ${shown.color} · ${shown.optics}`;
  return <figure className="mmi-boot">
    <img key={bootImage(shown)} src={motion ? bootImage(shown) : carImage(shown)} alt={`Start-up ${motion ? 'animation' : 'screen'} with an ${name}`} width="640" height="384" draggable="false" /><MotionButton />
    <figcaption><strong>{chosen ? 'Your start-up screen' : 'Start-up screen, example'}</strong>{name}{platinum && <span>Shown with our standard picture. Platinum uses your own car.</span>}</figcaption>
  </figure>;
}

const versionOf = build => (build.version === 'other' ? build.otherVersion : build.version);

function Fit({ build, set, platinum }) {
  const software = build.version === 'other' ? checkVersion(build.otherVersion) : null;
  const result = checkVin(build.vin, build.car);
  const ready = build.car && build.color;
  const name = ready && `Audi ${themeCar(build.car).label} · ${build.color} · ${build.optics}`;
  return <section id="fit" className="mmi-order-step" aria-labelledby="mmi-fit-heading">
    <h3 id="mmi-fit-heading">2. Check your <b>Audi</b></h3>
    <p>Fields marked with an asterisk are required. To find your software version, open <strong>Setup MMI, then Version information</strong>, and read the first line.</p>
    <div className="mmi-build" id="select-build">
      <div className="mmi-build-layout">
        <div className="mmi-fields">
          <label>Audi model <span className="mmi-required" aria-hidden="true">*</span><select id="mmi-car" aria-required="true" value={build.car} onChange={event => set('car', event.target.value)}><option value="">Select model</option>{THEME_OPTIONS.cars.map(car => <option key={car.id} value={car.id}>{orderedCarName(car)}</option>)}</select></label>
          <label>Paint <span className="mmi-required" aria-hidden="true">*</span><select id="mmi-color" aria-required="true" value={build.color} onChange={event => set('color', event.target.value)}><option value="">Select paint</option>{THEME_OPTIONS.colors.map(color => <option key={color}>{color}</option>)}</select></label>
          <label>Exterior trim<select id="mmi-optics" value={build.optics} onChange={event => set('optics', event.target.value)}>{THEME_OPTIONS.optics.map(optics => <option key={optics}>{optics}</option>)}</select></label>
          <p>{platinum ? 'With Platinum, we match the wheels and details to your photos.' : 'Gold shows the standard wheels in the picture.'}</p>
        </div>
        <figure className="mmi-car"><div>{ready ? <img src={carImage(build)} alt={`Front view of an ${name}`} width="1104" height="552" /> : <p>Choose your model and paint to see your Audi.</p>}</div>{ready && <figcaption aria-live="polite">{name}</figcaption>}</figure>
        <BootScreen build={build} platinum={platinum} />
      </div>
    </div>
    <div className="mmi-two">
      <div><label>VIN <span className="mmi-required" aria-hidden="true">*</span><input id="mmi-vin" aria-required="true" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={24} placeholder="17-character VIN" value={build.vin} onChange={event => set('vin', event.target.value.toUpperCase())} /></label>
        <p className={result && !result.ok ? 'mmi-hint wrong' : 'mmi-hint'} role="status">{result?.text || 'We lock your files to this VIN. You confirm it again at checkout.'}</p></div>
      <div><label>MMI software version <span className="mmi-required" aria-hidden="true">*</span><select id="mmi-version" aria-required="true" value={build.version} onChange={event => set('version', event.target.value)}><option value="">Choose the version shown on your MMI</option>{MMI_VERSIONS.map(group => <optgroup key={group.label} label={group.label}>{group.versions.map(version => <option key={version}>{version}</option>)}</optgroup>)}<option value="other">My version is not in this list</option></select></label>
        {build.version === 'other' && <><label>Your version<input id="mmi-other-version" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60} placeholder="HN+R_US_AU_P0609" value={build.otherVersion} onChange={event => set('otherVersion', event.target.value.toUpperCase())} /></label>
          <p className={software && !software.ok ? 'mmi-hint wrong' : 'mmi-hint'} role="status">{!software ? 'Type the first line of the Version information screen.' : software.ok ? 'We support this version.' : <>{software.text} <a href="#check-your-car">Ask us to check your car</a>.</>}</p></>}
        <label className="mmi-check"><input id="mmi-factory" type="checkbox" aria-required="true" checked={build.factorySoftware} onChange={event => set('factorySoftware', event.target.checked)} /> <span>My MMI runs unmodified factory software. <span className="mmi-required" aria-hidden="true">*</span></span></label></div>
    </div>
    <h4 id="supported">What we support</h4>
    <table><tbody>{SUPPORTED.map(({ chassis, from, to, models }) => <tr key={chassis}><th scope="row">{models}</th><td>{from}–{to}</td><td>{chassis}</td></tr>)}</tbody></table>
    <ul>
      <li>Your software version has to start with <strong>HN+R_US_AU_</strong> or <strong>HN+R_EU_AU_</strong>. We do not support other regions.</li>
      <li>P0358, P0487 and P0532 are proven to work. If you have another version older than <strong>P0566</strong> or <strong>K0566</strong>, <a href="#check-your-car">ask us before you buy</a>. Older software can have trouble with the install, so we may need to run a test first.</li>
    </ul>
    <details><summary>What does not work</summary>
      <p>C7.5 cars from 2016, MHI2 and MIB2 systems, and all B8 and B8.5 cars (A4, S4, allroad, A5, S5, RS5, Q5, SQ5) are not supported. Modified software, such as K1511_R, K1512_R, MJan and changed cluster or speedometer maps, is not supported either.</p>
      <p>We developed and tested the software in our own Audi A6 C7 3.0T with the eight-speed automatic. The other models get the same themes with their own car pictures.</p>
    </details>
    <CheckYourCar />
    <a className="mmi-secondary mmi-fit-continue" href="#delivery">Continue to delivery</a>
  </section>;
}

function PhotoGuide() {
  return <section id="photos"><div className="mmi-photo-panel">
    <h2>Your <b>Platinum photos</b></h2>
    <p>Six angles give us the details we need to recreate your car, wheels and engine bay. You send them from your account right after you order.</p>
    <ol className="mmi-angles">{photos.map(photo => <li key={photo.id}><strong>{photo.label}</strong>{photo.help}</li>)}</ol>
    <h3>Before you shoot</h3>
    <ul><li>Park the car, keep the wheels straight and turn on the daytime running lights and taillights.</li><li>Shoot in open shade or soft daylight, without flash, glare or wet pavement.</li><li>Use a plain background and leave space around the whole car in photos 1 to 5.</li><li>Use the original photos, at least 3,000 pixels wide if you can. No filters and no portrait blur.</li></ul>
  </div></section>;
}

function Purchase({ offer, build, tier, cards, setCards }) {
  const { addItem } = useCart();
  const navigate = useNavigate();
  const submitted = useRef(false);
  const [reviewAttempted, setReviewAttempted] = useState(false);
  const config = { productType: THEME_OPTIONS.productType, tier, sdCard: cards.sdCard, restoreCard: cards.restoreCard, car: build.car, color: build.color, optics: build.optics, mmiVersion: checkVersion(versionOf(build))?.version || '', factorySoftware: build.factorySoftware };
  const product = themeProduct(config);
  const vin = checkVin(build.vin, build.car);
  const missing = [
    ['mmi-car', 'Select your model.', build.car],
    ['mmi-color', 'Select your paint.', build.color],
    ['mmi-vin', 'Enter the VIN for your Audi.', vin?.ok],
    build.version === 'other'
      ? ['mmi-other-version', 'Enter a software version that we support.', config.mmiVersion]
      : ['mmi-version', 'Choose your factory MMI software version.', config.mmiVersion],
    ['mmi-factory', 'Confirm you run unmodified factory software.', build.factorySoftware],
  ].find(([, , ready]) => !ready);

  function checkout() {
    if (missing) {
      setReviewAttempted(true);
      return;
    }
    if (submitted.current) return;
    submitted.current = true;
    checkedVin.value = build.vin;
    addItem({ name: product.name, detail: `${orderedCarName(themeCar(build.car))} · ${build.color} · ${build.optics}`, price: product.priceCents / 100, quantity: 1, config });
    navigate('/checkout');
  }
  return <section id="delivery" className="mmi-order-step" aria-labelledby="mmi-delivery-heading">
    <h3 id="mmi-delivery-heading">3. Review and <b>check out</b></h3>
    {offer?.open ? <>
      <div className="mmi-delivery-layout">
        <div>
          <p>Your package includes theme and factory restore downloads. Add ready-to-insert cards if you want them shipped.</p>
          <div className="mmi-delivery-options">
            <label className="mmi-check"><input id="mmi-sd" type="checkbox" checked={cards.sdCard} onChange={event => setCards({ ...cards, sdCard: event.target.checked })} /> <span>Prebuilt SD card (optional) <strong>+{themeMoney(sdCard.priceCents)}</strong></span></label>
            <label className="mmi-check"><input id="mmi-restore" type="checkbox" checked={cards.restoreCard} onChange={event => setCards({ ...cards, restoreCard: event.target.checked })} /> <span>Prebuilt restore card (optional) <strong>+{themeMoney(restoreCard.priceCents)}</strong></span></label>
          </div>
          <p className="mmi-hint">Standard shipping is included in the contiguous U.S.</p>
        </div>
        <div className="mmi-purchase">
          <div>
            <p className="mmi-total"><span>{product.name}</span><strong>{themeMoney(product.priceCents)}</strong></p>
            {tier === 'platinum'
              ? <p>After payment, upload six photos from <strong>Audi MMI Downloads</strong> in your account. <a href="#photos">See the required angles.</a></p>
              : <p>{GOLD_WAIT} We email you when your files are ready.</p>}
            <p>Sign in or create an account at checkout. Any eligible promo code is applied there.</p>
            <details><summary>Compatibility and refund rules</summary><h4>Supported software</h4><MmiRule text={offer.softwareText} /><h4>Refunds</h4><MmiRule text={offer.refundText} /></details>
            {reviewAttempted && missing && <p className="theme-error" role="alert">{missing[1]} <a href={`#${missing[0]}`} onClick={() => document.getElementById(missing[0])?.focus()}>Go to this field</a></p>}
            <button type="button" className="mmi-primary" onClick={checkout}>Continue to checkout</button>
          </div>
        </div>
      </div>
    </> : <>
      <p>{offer ? 'Not on sale yet. Leave your email and we’ll tell you when you can order.' : 'Checking availability…'}</p>
      {offer && <ProductWaitlist product={THEMES_WAITLIST} button="Tell me when I can order" consentText="Email me when the Audi MMI 3G+ software is available." />}
    </>}
  </section>;
}

export function MmiThemesCard() {
  return <article className="catalog-accessory-card">
    <Link to={THEMES_PATH} className="catalog-accessory-media" aria-label="Explore the Audi 3G MMI themes"><img src={themeImage(FEATURED_THEMES[0])} alt={themeAlt(FEATURED_THEMES[0], 'home', 'black-a6')} loading="lazy" /><span className="catalog-accessory-label">AUDI</span></Link>
    <div className="catalog-accessory-body"><h2><Link to={THEMES_PATH}>AUDI MMI 3G+ SOFTWARE</Link></h2><p className="catalog-accessory-meta">A6 and A7 family 2012–2015 · A8 and S8 2011–2018</p><p>18 switchable themes for the screen you already have. Choose Platinum to put your own car on it.</p><div className="catalog-accessory-tags"><span>18 THEMES</span><span>YOUR CAR, YOUR COLOR</span><span>SD CARD INSTALL</span></div><div className="catalog-accessory-price">From {themeMoney(THEME_OPTIONS.tiers.gold.priceCents)}</div><Link className="btn" to={THEMES_PATH}>VIEW DETAILS</Link></div>
  </article>;
}

export default function MmiThemes() {
  const [offer, setOffer] = useState(null);
  const [testSite, setTestSite] = useState(false);
  const [tier, setTier] = useState('gold');
  const [cards, setCards] = useState({ sdCard: false, restoreCard: false });
  // The VIN stays here and in memory for the checkout, never in the cart.
  const [build, setBuild] = useState({ car: '', color: '', optics: THEME_OPTIONS.optics[0], vin: '', version: '', otherVersion: '', factorySoftware: false });
  useEffect(() => {
    setTestSite(isTestSite());
    apiFetch('/api/theme-orders/offer').then(setOffer, () => setOffer({ open: false }));
  }, []);
  useHashScroll(testSite);
  const set = (key, value) => setBuild(current => ({ ...current, [key]: value }));
  const questions = [
    ['Will it work in my Audi?', <>We support {SUPPORTED.map(({ chassis, from, to, models }) => `the ${from}–${to} ${models} (${chassis})`).join(', and ')}. The MMI software version has to start with HN+R_US_AU_ or HN+R_EU_AU_. <a href="#supported">See what to do with older versions</a>.</>],
    ['Do I need a replacement screen?', 'No. The software uses your factory MMI display, rotary knob and buttons.'],
    ['Why do you need my VIN?', 'We lock your files to it. They install in the car with that VIN and in no other car. If the VIN on the order is wrong, nothing is installed. Within 14 days of your order, we correct it at no charge.'],
    ['Can I get a refund?', <>Yes, if your MMI is not supported and you tell us within 14 days, before you install, or if the install does not finish and we cannot solve it. Once the software is installed in a supported car, the order is automatically ineligible. See <Link to="/refund-policy#mmi-software">the refund rules</Link>.</>],
    ['Can I change themes after I install?', 'Yes. While parked, open Setup MMI, then Themes, to switch without restarting.'],
    ['Where do I get my files and updates?', <>In <Link to="/account">your account</Link>. Your installer appears there when it is ready, and we email you. With Gold, it can take up to 12 hours after your payment, but it is typically quick. With Platinum, allow 12–24 business hours after your six photos are in. V1 updates are included at no additional cost.</>],
    ['How do I upgrade from Gold?', <>Sign in to the account you bought Gold with. Next to your order, you can upgrade for {themeMoney(upgrade.priceCents)}.</>],
    ['I changed my car. Can the screen change, too?', <>Yes, with Platinum. Choose “Update the look” in your account, send the same six photos again, and get a new download for {themeMoney(THEME_OPTIONS.update.priceCents)}.</>],
    ['How long does the install take?', <>Up to 35 minutes, with the car parked and the MMI on the whole time. See <Link to={INSTALL_PATH}>all the steps</Link>.</>],
    ['What if “Install complete” never appears?', <>Leave the card in and the MMI on. If nothing changes after 35 minutes, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order number and your MMI software version.</>],
    ['How do I go back to the original look?', <>With the restore card. It puts Audi’s own screens back and removes everything we added. The file is in your account with every order, with <Link to={`${INSTALL_PATH}#restore`}>steps to use it</Link>. You can also add a <a href="#delivery">ready-made restore card</a> for {themeMoney(restoreCard.priceCents)} (optional), with free shipping within the contiguous U.S.</>],
    CONFIRMED_IN_CAR.spanishAndFrench && ['Which languages are included?', 'English, Spanish and French. The themes follow the language set in the MMI.'],
    ['Is this an Audi product?', 'No. Who’s Steering is independent and is not affiliated with, sponsored by or endorsed by AUDI AG.'],
  ].filter(Boolean);

  return <main className="mmi3g">
    <nav className="mmi-nav" aria-label="Product sections"><div>{SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</div></nav>
    <div className="mmi-page">
      <section id="overview" className="mmi-hero">
        <div><h1>Audi MMI 3G+ <b>Software</b></h1>
          <strong>Custom software by Complaints</strong>
          <p>Switch between 18 themes on the fly. Preview the Home and Drive Select screens, check your Audi, and choose your package.</p>
          <div className="mmi-buy-options">
            <a className="mmi-primary mmi-start" href="#purchase" onClick={() => setTier('platinum')}>Buy Platinum <span>{themeMoney(tiers.platinum.priceCents)} · Custom artwork of your Audi</span></a>
            <a className="mmi-primary mmi-start" href="#purchase" onClick={() => setTier('gold')}>Buy Gold <span>{themeMoney(tiers.gold.priceCents)} · Full package</span></a>
          </div>
          <a className="mmi-secondary" href="#fit">Check compatibility</a>
        </div>
        <img src={themeImage(APEX)} alt={themeAlt(APEX, 'home', 'black-a6')} width="800" height="480" fetchpriority="high" />
      </section>
      <WaitlistUnsubscribe />
      <section id="purchase" className="mmi-order" aria-labelledby="mmi-order-heading">
        <h2 id="mmi-order-heading">Order your <b>MMI software</b></h2>
        {offer?.open === false && <p className="mmi-note">Ordering is currently closed. <a href="#delivery">Join the waitlist</a>.</p>}
        <Packages tier={tier} setTier={setTier} />
        <Fit build={build} set={set} platinum={tier === 'platinum'} />
        <Purchase offer={offer} build={build} tier={tier} cards={cards} setCards={setCards} />
      </section>
      <Gallery comparable={originalScreensReady || testSite} />
      <section><h2>Inside the <b>MMI</b></h2>
        <div className="mmi-three">
          <div><h3>Home screen</h3><p>Quick access to Car, Media, Radio, Navigation and Telephone. See the time, what is playing, the drive mode, the trip and the oil level status at a glance. The trip is counted by GPS and may differ from your instrument cluster.</p></div>
          <div><h3>Drive Select</h3><p>See your car in profile as you go through its modes. Engine, steering, suspension and ride height depend on the car’s equipment.</p></div>
          <div><h3>Matching menus</h3><p>Setup MMI, radio, media, phone, tone, vehicle settings and servicing share one new design. The navigation map stays Audi’s.{CONFIRMED_IN_CAR.trafficPages && ' Traffic messages have their own new page.'}</p></div>
        </div>
      </section>
      <PhotoGuide />
      <GoldUpgrade />
      <section id="install"><h2>Set up your <b>SD card</b></h2>
        <p>With a prebuilt card, start at step 3. For the download, use an empty full-size <strong>4–32 GB SDHC card</strong>, formatted as <strong>FAT32</strong>. Formatting erases the card. On a Mac, use Disk Utility. On Windows, use File Explorer.</p>
        <p><a href="https://www.google.com/search?q=full+size+16GB+32GB+SDHC+SD+memory+card+near+me" target="_blank" rel="noopener noreferrer">Find the right SD card near me ↗</a></p>
        <ol>
          <li>Download the theme from <Link to="/account">your account</Link> and unzip it. The restore card file is there as well. Put it on a second card, never on the same one.</li>
          <li>In Chrome or Edge on a computer, “Put on SD card” in your account does this for you. Otherwise copy everything in it straight onto the card, not inside a folder. Eject the card safely.</li>
          <li>Park the car, turn the MMI on and wait 3 full minutes. Then insert the card.</li>
          <li>When the screen asks for it, restart the MMI with the keys below and leave the card in.</li>
          <li>Wait for <strong>“Install complete”</strong>, up to 35 minutes. Then take out the card and restart once more.</li>
        </ol>
        <table aria-label="MMI restart controls"><thead><tr><th scope="col">Your car</th><th scope="col">Press together</th></tr></thead><tbody>
          <tr><td><strong>C7</strong> · A6, S6, RS6, A7, S7, RS7</td><td>MENU, the control knob and the top-right softkey</td></tr>
          <tr><td><strong>D4</strong> · A8, A8 L, S8, S8 plus</td><td>Hold TONE, the control knob and the top-right softkey</td></tr></tbody></table>
        <Link className="mmi-secondary" to={INSTALL_PATH}>Read the full install steps</Link>
      </section>
      <section id="gauges" className="mmi-two"><div><span className="mmi-tag">In development</span><h2>Active <b>Gauges</b></h2><p>Live engine data from a Dyno Spectrum DS1 and other Wi-Fi dongles, in three looks. There is no date yet. V1 updates are free, so you get it when it is ready.</p></div>
        <ProductWaitlist product={GAUGES_WAITLIST} button="Tell me when it’s ready" consentText="Email me when Active Gauges is ready." /></section>
      <section id="support"><h2>Frequently asked <b>questions</b></h2>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        <p className="mmi-support">Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for support.</p></section>
    </div>
    <PurchaseButton />
  </main>;
}
