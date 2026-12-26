import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { INSTALL_PATH, THEME_OPTIONS, themeMoney } from '../lib/mmiThemes';
import ThemeCardUpdate from './ThemeCardUpdate';
import ThemeVinFields, { EMPTY_VIN, vinProblem } from './ThemeVinFields';
import './ThemeOrders.css';

const STATES = {
  waiting_payment: ['Waiting for payment', 'We start as soon as the payment is confirmed.'],
  preparing: ['Paid, being prepared', 'We are locking your files to your VIN. We’ll email you when they are ready.'],
  vin_problem: ['Please check your VIN', 'Something about this VIN does not look right. Send us the correct one below, or contact us.'],
  ready: ['Ready to download', ''],
  refunded: ['Refunded', 'This download is closed.'],
  stopped: ['Download paused', 'Please contact us with your order number.'],
};

function ThemeDownload({ order, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [vin, setVin] = useState(EMPTY_VIN);
  const [error, setError] = useState('');
  const [state, help] = STATES[order.state] || [order.state, ''];
  async function download() {
    setBusy(true);
    setMessage('');
    try {
      const { url } = await apiFetch(`/api/theme-orders/${order.id}/download`, { method: 'POST' });
      setMessage('Your download has started.');
      window.location.assign(url);
    } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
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
  return <article className="theme-download">
    <div className="theme-download-row">
      <div><h3>{order.detail}</h3><p>{order.isUpdate ? 'Card update' : 'Theme order'} {order.orderNumber}, VIN ending in {order.vinLast4}</p><p className="theme-state">{state}</p>
        {order.correctionRequested ? <p>We are checking the new VIN you sent.</p> : help && <p>{help}</p>}</div>
      <div className="theme-orders-actions">
        {order.state === 'ready' && <button className="btn" onClick={download} disabled={busy}>{busy ? 'Starting…' : 'Download'}</button>}
        {order.canCorrectVin && !correcting && <button className="btn-outline" onClick={() => setCorrecting(true)}>Correct the VIN</button>}
        {order.update && !updating && <button className="btn-outline" onClick={() => setUpdating(true)}>Update my most recent card, {themeMoney(THEME_OPTIONS.update.priceCents)}</button>}
      </div>
    </div>
    {order.state === 'ready' && <p><Link to={`${INSTALL_PATH}?car=${order.car}`}>How to install it</Link></p>}
    {order.update && updating && <ThemeCardUpdate order={order} onClose={() => { setUpdating(false); onChanged(); }} />}
    {correcting && <form onSubmit={correct}><ThemeVinFields value={vin} onChange={setVin} error={error} /><div className="theme-orders-actions" style={{ marginTop: 16 }}><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send the new VIN'}</button><button type="button" className="btn-outline" onClick={() => { setCorrecting(false); setVin(EMPTY_VIN); setError(''); }}>Cancel</button></div></form>}
    {message && <p role="status">{message}</p>}
  </article>;
}

export default function ThemeDownloads() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(() => apiFetch('/api/theme-orders/my').then(rows => { setOrders(rows); setError(''); }, problem => {
    // A site without the theme service yet has nothing to show here.
    if (problem.status !== 404) setError('Your theme downloads could not be loaded. Refresh the page to try again.');
  }), []);
  useEffect(() => { load(); }, [load]);
  if (!orders.length && !error) return null;
  return <section className="theme-downloads" aria-labelledby="theme-downloads-title">
    <h2 id="theme-downloads-title">My theme downloads</h2>
    {error ? <p className="theme-error" role="alert">{error}</p> : <p>Each download is locked to one VIN. Read the <Link to={INSTALL_PATH}>install steps</Link> before you start.</p>}
    {orders.map(order => <ThemeDownload key={order.id} order={order} onChanged={load} />)}
  </section>;
}
