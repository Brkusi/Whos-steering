import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { INSTALL_PATH, SUPPORT_EMAIL, THEMES, THEMES_PATH, THEME_OPTIONS, orderImage, themeImage, themeMoney } from '../lib/mmiThemes';
import { canWriteCards } from '../lib/sdCard';
import InstallVideos from './InstallVideos';
import SdCardFiles from './SdCardFiles';
import SdCardSteps, { OneCardEach } from './SdCardSteps';
import { GOLD_WAIT } from '../lib/mmiRules';
import ThemeCardUpdate from './ThemeCardUpdate';
import ThemeVinFields, { EMPTY_VIN, vinProblem } from './ThemeVinFields';
import './ThemeOrders.css';

const STATES = {
  waiting_payment: ['Waiting for payment', 'We start as soon as the payment is confirmed.'],
  photos: ['Waiting for your photos', 'Send us the six photos below, so we can start on your artwork.'],
  preparing: ['Paid, being prepared', 'We are locking your files to your VIN. We’ll email you when they are ready.'],
  vin_problem: ['Please check your VIN', `Something about this VIN does not look right. Send us the correct one below, or contact ${SUPPORT_EMAIL}.`],
  ready: ['Ready to download', ''],
  refunded: ['Refunded', 'This download is closed.'],
  stopped: ['Download paused', `Please contact ${SUPPORT_EMAIL} with your order number.`],
};

const { update, upgrade } = THEME_OPTIONS;
const SHIPPING = [['paid'], ['in_build', 'quality_check'], ['shipped'], ['delivered']];
const SHIPPING_LABELS = ['Order confirmed', 'Preparing your card', 'Shipped', 'Delivered'];

function CardShipping({ order }) {
  const at = SHIPPING.findIndex(states => states.includes(order.orderStatus));
  if (at < 0) return null;
  const cards = [order.sdCard && 'prebuilt SD card', order.restoreCard && 'restore card'].filter(Boolean).join(' and ');
  return <div className="theme-shipping"><p>We ship your {cards}.</p>
    <ol aria-label="Shipping progress">{SHIPPING_LABELS.map((label, index) => <li key={label} className={index < at ? 'done' : undefined} aria-current={index === at ? 'step' : undefined}><span aria-hidden="true">{index < at ? '✓' : index + 1}</span> {label}</li>)}</ol></div>;
}

function ThemeDownload({ order, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [vin, setVin] = useState(EMPTY_VIN);
  const [error, setError] = useState('');
  const [state, help] = STATES[order.needsPhotos && order.state === 'preparing' ? 'photos' : order.state] || [order.state, ''];
  const goldWait = order.state === 'preparing' && order.tier === 'gold';
  async function correct(event) {
    event.preventDefault();
    const problem = vinProblem(vin);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await apiFetch(`/api/theme-orders/${order.id}/vin-correction`, { method: 'POST', body: JSON.stringify(vin) });
      setVin(EMPTY_VIN);
      setCorrecting(false);
      setMessage('We got your new VIN. We’ll check it before we prepare your files.');
      onChanged();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const own = order.tier === 'platinum';
  return <article className="theme-download"><div className="theme-download-layout">
    {order.color && <figure className="theme-order-screen"><img src={orderImage(order)} alt={`MMI Home screen with an ${order.detail}`} width="800" height="480" onError={event => { event.target.closest('figure').hidden = true; }} />
      <figcaption>{own ? 'Example with our standard picture of your model and color. Your files show your own car.' : 'Your Home screen in the Apex theme, one of your 18.'}</figcaption></figure>}
    <div className="theme-download-main"><div className="theme-download-row">
      <div><p className="theme-label">{order.tier === 'platinum' ? 'Platinum' : 'Gold'}{order.isUpdate && ', new card'}</p><h3>{order.detail}</h3><p>Order {order.orderNumber}, VIN ending in {order.vinLast4}</p><p className="theme-state">{state}</p>
        {order.correctionRequested ? <p>We are checking the new VIN you sent.</p> : help && <p>{help}{goldWait && ` ${GOLD_WAIT}`}</p>}</div>
      <div className="theme-orders-actions">
        {order.canCorrectVin && !correcting && <button className="btn-outline" onClick={() => setCorrecting(true)}>Correct the VIN</button>}
      </div>
    </div>
    {order.version && <details className="theme-sd"><summary>What’s new in {order.version.name}</summary><ul>{order.version.changes.map(change => <li key={change}>{change}</li>)}</ul><p>Have an older version in your car? Get your theme again and install it over the old one.</p></details>}
    {(order.state === 'ready' || order.restoreFile) && <SdCardFiles order={order} />}
    </div></div>
    {!['waiting_payment', 'refunded', 'stopped'].includes(order.state) && <details className="theme-sd"><summary>Watch how to install your theme</summary>
      <InstallVideos start={order.sdCard ? 'card' : undefined}><p>The videos have no sound. You can also <Link to={`${INSTALL_PATH}?car=${order.car}`}>read all the steps</Link>.</p></InstallVideos></details>}
    {order.restoreFile && <details className="theme-sd"><summary>How to get your SD cards ready</summary>
      <p>The restore card brings back the original Audi look. It is one file for every car.</p><OneCardEach /><SdCardSteps button={canWriteCards()} /></details>}
    {(order.state === 'ready' || order.restoreFile) && <p>In the car: {order.state === 'ready' && <><Link to={`${INSTALL_PATH}?car=${order.car}`}>install the theme</Link>{order.restoreFile && ' or '}</>}{order.restoreFile && <Link to={`${INSTALL_PATH}?car=${order.car}#restore`}>go back to the original look</Link>}</p>}
    {(order.sdCard || order.restoreCard) && <CardShipping order={order} />}
    {order.update?.productType === update.productType && !updating && <div className="theme-new-look">
      <div><h3>“I changed how my car looks. I want to update the look!”</h3><p>Send the same six photos again. We put the new look on your MMI screens and you get a new download for the same VIN.</p></div>
      <button className="btn" onClick={() => setUpdating(true)}>Update the look, {themeMoney(update.priceCents)}</button></div>}
    {order.update?.productType === upgrade.productType && !updating && <div className="theme-upgrade">
      <img src={themeImage(THEMES[17], 'home', 'blue-rs6-avant')} alt="Car Tower theme with a blue RS6 Avant" width="800" height="480" loading="lazy" />
      <div><p className="theme-label">Platinum upgrade</p><h3>Put your car on the screen.</h3><p>We recreate your paint, wheels, fitment and engine bay from your photos, and put your own car on the startup screen.</p>
        <button className="btn" onClick={() => setUpdating(true)}>Upgrade to Platinum, {themeMoney(upgrade.priceCents)}</button></div></div>}
    {order.needsPhotos ? <ThemeCardUpdate order={order} onSent={() => { setMessage('We got your photos. We’ll email you when your files are ready.'); onChanged(); }} />
      : order.update && updating && <ThemeCardUpdate order={order} onClose={() => { setUpdating(false); onChanged(); }} />}
    {correcting && <form onSubmit={correct}><ThemeVinFields value={vin} onChange={setVin} error={error} /><div className="theme-orders-actions" style={{ marginTop: 16 }}><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send the new VIN'}</button><button type="button" className="btn-outline" onClick={() => { setCorrecting(false); setVin(EMPTY_VIN); setError(''); }}>Cancel</button></div></form>}
    {message && <p role="status">{message}</p>}
  </article>;
}

export default function ThemeDownloads() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(() => apiFetch('/api/theme-orders/my').then(rows => { setOrders(rows); setError(''); }, problem => {
    // A site without the theme service yet has nothing to show here.
    if (problem.status !== 404) setError('Your MMI downloads could not be loaded. Refresh the page to try again.');
  }), []);
  useEffect(() => { load(); }, [load]);
  if (!orders.length && !error) return null;
  return <section className="theme-downloads" aria-labelledby="theme-downloads-title">
    <div className="theme-downloads-head"><div><p className="theme-label">Your Audi MMI 3G+</p><h2 id="theme-downloads-title">Audi MMI downloads</h2></div><Link to={THEMES_PATH}>View software</Link></div>
    <div className="theme-release"><div><p className="theme-label">Updates</p><h3>{orders.find(order => order.version)?.version.name || 'Version 1'}</h3></div><p>All V1 updates are included. We email you when a new version of your files is ready here. Live gauges and support for select OBD setups are in development.</p></div>
    {error ? <p className="theme-error" role="alert">{error}</p> : <p>Each theme download is locked to one VIN. Read the <Link to={INSTALL_PATH}>install steps</Link> before you start. Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for support.</p>}
    {orders.map(order => <ThemeDownload key={order.id} order={order} onChanged={load} />)}
  </section>;
}
