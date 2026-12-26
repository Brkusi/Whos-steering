import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { putFile } from '../lib/putFile';
import ThemeVinFields, { EMPTY_VIN, vinProblem } from './ThemeVinFields';
import './ThemeOrders.css';

const MAX_BYTES = 100 * 1024 * 1024;
const STATES = { queued: 'Paid, waiting for the file', preparing: 'Being prepared', vin_problem: 'VIN problem, waiting for the customer', ready: 'Ready to download', refunded: 'Refunded' };
const post = (path, body = {}) => apiFetch(`/api/theme-orders/admin/${path}`, { method: 'POST', body: JSON.stringify(body) });

function ThemeSettings() {
  const [settings, setSettings] = useState(null);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const show = view => { setSettings(view); setPrice(view.priceCents ? (view.priceCents / 100).toFixed(2) : ''); };
  useEffect(() => { apiFetch('/api/theme-orders/admin/settings').then(show, problem => setMessage(problem.message)); }, []);
  if (!settings) return <div className="theme-admin-box"><h2>Sales settings</h2><p role="status">{message || 'Loading…'}</p></div>;
  const text = (key, label, hint) => <><label htmlFor={`theme-${key}`}>{label}</label><textarea className="fi" id={`theme-${key}`} rows={3} maxLength={1500} placeholder={hint} value={settings[key] || ''} onChange={event => setSettings({ ...settings, [key]: event.target.value })} /></>;
  async function save(salesOpen) {
    if (price && !/^\d+(\.\d{1,2})?$/.test(price.trim())) { setMessage('Enter the price like 199 or 199.99.'); return; }
    setBusy(true);
    setMessage('');
    try {
      const { refundText, softwareText, restoreText } = settings;
      show(await apiFetch('/api/theme-orders/admin/settings', { method: 'PUT', body: JSON.stringify({ salesOpen, priceCents: price ? Math.round(Number(price) * 100) : null, refundText, softwareText, restoreText }) }));
      setMessage(salesOpen ? 'Saved. Customers can order now.' : 'Saved. Customers cannot order.');
    } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
  return <div className="theme-admin-box">
    <h2>{settings.salesOpen ? 'Sales are open' : 'Sales are closed'}</h2>
    {settings.testPayments && <p className="theme-admin-alert">Stripe is in test mode, so no real money is collected.</p>}
    <ul className="theme-ready">{settings.readiness.map(item => <li key={item.label} className={item.ready ? 'yes' : 'no'}>{item.ready ? 'Ready' : 'Missing'}: {item.label}</li>)}</ul>
    <label htmlFor="theme-price">Price in US dollars, the same for every car</label><input className="fi" id="theme-price" style={{ maxWidth: 180 }} inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} />
    {text('refundText', 'Refund rule, shown before payment', 'When can a customer get the money back?')}
    {text('softwareText', 'MMI software it needs, shown before payment', 'Which MMI software versions does it work with?')}
    {text('restoreText', 'How to go back to the original look, shown in the questions', 'What does the customer have to do?')}
    <div className="theme-orders-actions" style={{ marginTop: 18 }}>
      <button className="btn-outline" disabled={busy} onClick={() => save(settings.salesOpen)}>Save</button>
      <button className={settings.salesOpen ? 'btn-outline' : 'btn'} disabled={busy} onClick={() => save(!settings.salesOpen)}>{settings.salesOpen ? 'Close sales' : 'Save and open sales'}</button>
    </div>
    <p role="status" style={{ marginTop: 12 }}>{message}</p>
  </div>;
}

function ThemeAdminOrder({ order, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [vin, setVin] = useState(EMPTY_VIN);
  const [vinError, setVinError] = useState('');
  const [photos, setPhotos] = useState(null);
  const refunded = order.state === 'refunded';
  const request = order.vinChanges.find(change => change.status === 'requested');
  async function run(work, done) {
    setBusy(true);
    setMessage('');
    try {
      await work();
      setMessage(done || '');
      await onChanged();
      return true;
    } catch (problem) {
      setMessage(problem.message);
      return false;
    } finally { setBusy(false); setProgress(null); }
  }
  function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) { setMessage('Choose the zip that the order tool made.'); return; }
    if (file.size > MAX_BYTES) { setMessage('This zip is larger than 100 MB.'); return; }
    run(async () => {
      const { url } = await post(`${order.id}/upload`);
      setProgress(0);
      await putFile(url, file, 'application/zip', setProgress).catch(problem => {
        throw problem.status === 413 ? new Error('The storage refused the file because it is too large. The free Supabase plan allows 50 MB per file.') : problem;
      });
      setProgress(1);
      await post(`${order.id}/upload/check`);
    }, 'The zip belongs to this order. Check the details, then release it.');
  }
  async function saveVin(event) {
    event.preventDefault();
    const problem = vinProblem(vin);
    setVinError(problem);
    if (problem) return;
    if (await run(() => post(`${order.id}/vin`, vin), 'VIN changed. Make a new zip with this VIN.')) { setEditing(false); setVin(EMPTY_VIN); }
  }
  return <article className="theme-admin-order">
    <h3>{order.update ? 'Card update' : 'Order'} {order.orderNumber}: {order.detail}</h3>
    <p>{STATES[order.state] || order.state}{order.downloadsStopped && ', downloads stopped'}. Shop order {order.shopOrder}, {new Date(order.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}, {order.email}</p>
    <p><span className="theme-admin-vin">{order.vin}</span></p>
    {order.vinWarning && <p>The check digit of this VIN does not match. That can be normal for cars from outside North America.</p>}
    {order.update ? <div className="theme-admin-alert"><strong>Paid update of {order.update.orderNumber || 'an earlier card'}</strong>
      <p>{order.update.note ? `The customer changed: ${order.update.note}` : 'The customer left no note.'}</p>
      <p>Make the theme pictures from the six new photos first, then pack the zip with this order number and VIN.</p>
      {photos ? <><ul className="theme-admin-links">{photos.map(photo => <li key={photo.label}><a href={photo.url}>{photo.label}</a></li>)}</ul><p>The links work for 10 minutes.</p></>
        : <button className="btn-outline" disabled={busy} onClick={() => run(async () => setPhotos(await apiFetch(`/api/theme-orders/admin/${order.id}/photos`)))}>Get the photos</button>}</div>
      : <p>Theme zip to pack: {order.carZip}</p>}
    {order.platinum && <p className="theme-platinum">Platinum member</p>}
    {order.downloads > 0 && <p>Downloaded {order.downloads} {order.downloads === 1 ? 'time' : 'times'}, last on {new Date(order.lastDownload).toLocaleString('en-US')}</p>}
    {request && !refunded && <div className="theme-admin-alert"><strong>The customer asks for another VIN</strong><p><span className="theme-admin-vin">{request.newVin}</span></p><div className="theme-orders-actions">
      <button className="btn" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-decision`, { changeId: request.id, approve: true }), 'VIN changed. Make the zip with the new VIN.')}>Use the new VIN</button>
      <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-decision`, { changeId: request.id, approve: false }), 'The old VIN stays.')}>Keep the old VIN</button></div></div>}
    {order.uploadWaiting && !refunded && <div className="theme-admin-alert"><strong>Release this file to the customer?</strong><p>Order {order.orderNumber}, {order.detail}, VIN ending in {order.vin.slice(-4)}</p><button className="btn" disabled={busy} onClick={() => run(() => post(`${order.id}/confirm`, { vinLast4: order.vin.slice(-4) }), 'Released. The customer gets an email.')}>Yes, release it</button></div>}
    {!refunded && <div className="theme-orders-actions">
      <button className="btn-outline" onClick={() => navigator.clipboard.writeText(order.vin).then(() => setMessage('VIN copied.'), () => setMessage('Select the VIN and copy it by hand.'))}>Copy VIN</button>
      {order.state === 'queued' && <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/start`), 'Started. The customer can no longer change the VIN or cancel.')}>Start preparing</button>}
      <label className="btn-outline" style={{ cursor: 'pointer' }}>{order.state === 'ready' || order.uploadWaiting ? 'Replace the zip' : 'Upload the zip'}<input type="file" accept=".zip" disabled={busy} onChange={upload} className="theme-file" /></label>
      {order.state !== 'vin_problem' && order.state !== 'ready' && <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-problem`), 'The customer gets an email about the VIN.')}>Ask about the VIN</button>}
      <button className="btn-outline" onClick={() => setEditing(!editing)}>Change the VIN</button>
      <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/stop-downloads`, { stopped: !order.downloadsStopped }))}>{order.downloadsStopped ? 'Allow downloads' : 'Stop downloads'}</button>
    </div>}
    <div className="theme-orders-actions"><button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/platinum`, { platinum: !order.platinum }), order.platinum ? 'No longer a platinum member.' : 'Platinum member. The card update now shows in their account once a card is ready.')}>{order.platinum ? 'Remove platinum' : 'Make platinum member'}</button></div>
    {progress !== null && <p>{progress < 1 ? <><progress max="1" value={progress} aria-label="Upload progress" /> {Math.round(progress * 100)}%</> : 'Checking the zip…'}</p>}
    {editing && <form onSubmit={saveVin}><ThemeVinFields value={vin} onChange={setVin} error={vinError} /><div className="theme-orders-actions"><button className="btn" disabled={busy}>Save the new VIN</button></div></form>}
    {message && <p role="status">{message}</p>}
  </article>;
}

export default function ThemeOrdersAdmin() {
  const [view, setView] = useState('waiting');
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => apiFetch(`/api/theme-orders/admin/orders${view === 'all' ? '?view=all' : ''}`).then(rows => { setOrders(rows); setError(''); }, problem => setError(problem.message)), [view]);
  useEffect(() => { load(); }, [load]);
  return <div className="theme-admin">
    <div className="dashboard-heading"><div><p className="eyebrow">Who's Steering / Admin</p><h1>Theme downloads</h1><p>Make each zip with the order tool on your PC, upload it here, then release it.</p></div><button className="btn-outline" onClick={load}>Refresh</button></div>
    <div className="theme-orders-actions" role="group" aria-label="Orders to show" style={{ marginBottom: 16 }}>{[['waiting', 'Waiting for a file'], ['all', 'All theme orders']].map(([id, label]) => <button key={id} className={view === id ? 'btn' : 'btn-outline'} aria-pressed={view === id} onClick={() => { setOrders(null); setView(id); }}>{label}</button>)}</div>
    {error && <p className="theme-error" role="alert">{error}</p>}
    {!orders && !error && <p role="status">Loading…</p>}
    {orders?.length === 0 && <p style={{ marginBottom: 26 }}>{view === 'waiting' ? 'Nothing is waiting. New paid orders show up here, oldest first.' : 'No theme orders yet.'}</p>}
    {orders?.map(order => <ThemeAdminOrder key={order.id} order={order} onChanged={load} />)}
    <ThemeSettings />
  </div>;
}
