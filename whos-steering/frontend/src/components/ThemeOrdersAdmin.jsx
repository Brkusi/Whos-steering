import { MMI_REFUND_RULE, MMI_SOFTWARE_RULE } from '../lib/mmiRules';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { putFile } from '../lib/putFile';
import { THEME_OPTIONS, themeMoney } from '../lib/mmiThemes';
import ThemeVinFields, { EMPTY_VIN, vinProblem } from './ThemeVinFields';
import './ThemeOrders.css';

const { tiers, upgrade, update, sdCard, restoreCard } = THEME_OPTIONS;
const MAX_BYTES = 100 * 1024 * 1024;
const STATES = { queued: 'Paid, waiting for the file', preparing: 'Being prepared', vin_problem: 'VIN problem, waiting for the customer', ready: 'Ready to download', refunded: 'Refunded' };
const post = (path, body = {}) => apiFetch(`/api/theme-orders/admin/${path}`, { method: 'POST', body: JSON.stringify(body) });

function ThemeSettings() {
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  // Filled in until something else was saved.
  useEffect(() => { apiFetch('/api/theme-orders/admin/settings').then(found => setSettings({ ...found, refundText: found.refundText || MMI_REFUND_RULE, softwareText: found.softwareText || MMI_SOFTWARE_RULE }), problem => setMessage(problem.message)); }, []);
  if (!settings) return <div className="theme-admin-box"><h2>Sales settings</h2><p role="status">{message || 'Loading…'}</p></div>;
  const text = (key, label, hint, rows) => <><label htmlFor={`theme-${key}`}>{label}</label><textarea className="fi" id={`theme-${key}`} rows={rows} maxLength={1500} placeholder={hint} value={settings[key] || ''} onChange={event => setSettings({ ...settings, [key]: event.target.value })} /></>;
  async function save(salesOpen) {
    setBusy(true);
    setMessage('');
    try {
      const { refundText, softwareText } = settings;
      setSettings(await apiFetch('/api/theme-orders/admin/settings', { method: 'PUT', body: JSON.stringify({ salesOpen, refundText, softwareText }) }));
      setMessage(salesOpen ? 'Saved. Customers can order now.' : 'Saved. Customers cannot order.');
    } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
  async function uploadRestore(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setMessage('Uploading…');
    try {
      const { url } = await post('restore-file');
      await putFile(url, file, 'application/zip');
      const { restoreFile, readiness } = await post('restore-file/check');
      setSettings(current => ({ ...current, restoreFile, readiness }));
      setMessage('The restore card file is ready for customers.');
    } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
  return <div className="theme-admin-box">
    <h2>{settings.salesOpen ? 'Sales are open' : 'Sales are closed'}</h2>
    {settings.testPayments && <p className="theme-admin-alert">Stripe is in test mode, so no real money is collected.</p>}
    <ul className="theme-ready">{settings.readiness.map(item => <li key={item.label} className={item.ready ? 'yes' : 'no'}>{item.ready ? 'Ready' : 'Missing'}: {item.label}</li>)}</ul>
    <p>Prices: Gold {themeMoney(tiers.gold.priceCents)}, Platinum {themeMoney(tiers.platinum.priceCents)}, Platinum upgrade {themeMoney(upgrade.priceCents)}, card update {themeMoney(update.priceCents)}, SD card {themeMoney(sdCard.priceCents)}, restore card {themeMoney(restoreCard.priceCents)}.</p>
    {text('refundText', 'Refund rule, shown before payment', 'When can a customer get the money back?', 12)}
    {text('softwareText', 'MMI software it needs, shown before payment', 'Which MMI software versions does it work with?', 4)}
    <p style={{ margin: '14px 0 8px' }}>Restore card file, the same for every customer: {settings.restoreFile ? 'uploaded. Customers see it beside each finished order.' : 'not uploaded yet. Choose WhosSteering-Restore-Card.zip.'}</p>
    <label className="btn-outline" style={{ cursor: 'pointer' }}>{settings.restoreFile ? 'Replace the restore card file' : 'Upload the restore card file'}<input type="file" accept=".zip" disabled={busy} onChange={uploadRestore} className="theme-file" /></label>
    <div className="theme-orders-actions" style={{ marginTop: 18 }}>
      <button className="btn-outline" disabled={busy} onClick={() => save(settings.salesOpen)}>Save</button>
      <button className={settings.salesOpen ? 'btn-outline' : 'btn'} disabled={busy} onClick={() => save(!settings.salesOpen)}>{settings.salesOpen ? 'Close sales' : 'Save and open sales'}</button>
    </div>
    <p role="status" style={{ marginTop: 12 }}>{message}</p>
  </div>;
}

const day = value => new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export function OrderHelper({ onChanged }) {
  const [testOrder, setTestOrder] = useState(null);
  const [access, setAccess] = useState(undefined);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { apiFetch('/api/theme-orders/admin/settings').then(({ helper, testOrder: made }) => { setAccess(helper); setTestOrder(made); }, problem => setMessage(problem.message)); }, []);
  async function run(work) {
    setBusy(true);
    setMessage('');
    try { await work(); } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
  const connect = () => run(async () => {
    const made = await post('helper');
    setCode(made.code);
    setAccess({ createdAt: new Date().toISOString(), usedAt: null });
  });
  const disconnect = () => run(async () => {
    const { helper } = await apiFetch('/api/theme-orders/admin/helper', { method: 'DELETE' });
    setCode('');
    setAccess(helper);
    setMessage('Disconnected. The old code no longer works.');
  });
  const changeTest = method => run(async () => {
    const { testOrder: made } = await apiFetch('/api/theme-orders/admin/test-order', { method });
    setTestOrder(made);
    setMessage(made ? `Test order ${made} is ready. Press Refresh in the helper on your PC.` : 'The test order and its files are gone.');
    await onChanged?.();
  });
  return <div className="theme-admin-box">
    <h2>Order helper on your PC</h2>
    <p>It locks each Gold order to the VIN on your PC, uploads the zip here and releases it when you say so.</p>
    {access && !code && <p>Connected since {day(access.createdAt)}. {access.usedAt ? `Last used ${day(access.usedAt)}.` : 'Not used yet.'}</p>}
    {code && <div className="theme-admin-alert"><label htmlFor="helper-code">Connection code, shown only once. Paste it into the helper on your PC and nowhere else.</label>
      <input className="fi" id="helper-code" readOnly value={code} onFocus={event => event.target.select()} />
      <button className="btn-outline" style={{ marginTop: 10 }} onClick={() => navigator.clipboard.writeText(code).then(() => setMessage('Code copied.'), () => setMessage('Select the code and copy it by hand.'))}>Copy code</button></div>}
    <div className="theme-orders-actions" style={{ marginTop: 14 }}>
      <button className="btn-outline" disabled={busy || access === undefined} onClick={connect}>{access ? 'Make a new code' : 'Connect the helper'}</button>
      {access && <button className="btn-outline" disabled={busy} onClick={disconnect}>Disconnect</button>}
    </div>
    {access && !code && <p style={{ marginTop: 10 }}>A new code replaces the one your PC uses now.</p>}
    <p style={{ marginTop: 18 }}>{testOrder ? `Test order ${testOrder} is in your own account. Remove it when you are done.` : 'Try the helper with a free test order in your own account. It has a made-up VIN, and customers never see it.'}</p>
    <div className="theme-orders-actions" style={{ marginTop: 10 }}>
      <button className="btn-outline" disabled={busy} onClick={() => changeTest(testOrder ? 'DELETE' : 'POST')}>{testOrder ? 'Remove the test order' : 'Make a test order'}</button>
    </div>
    <p role="status" style={{ marginTop: 12 }}>{message}</p>
  </div>;
}

// What a new version changes, in the words customers read. Saving sends nothing.
export function ThemeVersion() {
  const [view, setView] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { apiFetch('/api/theme-orders/admin/version').then(setView, problem => setMessage(problem.message)); }, []);
  const version = view?.version;
  async function run(work) {
    setBusy(true);
    setMessage('');
    try { await work(); } catch (problem) { setMessage(problem.message); } finally { setBusy(false); }
  }
  const save = event => {
    event.preventDefault();
    run(async () => {
      const { id, name, changes } = draft;
      setView(await apiFetch(`/api/theme-orders/admin/version${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify({ name, changes }) }));
      setDraft(null);
      setMessage('Saved. No customer got an email. Check it below first.');
    });
  };
  const remove = () => run(async () => { setView(await apiFetch(`/api/theme-orders/admin/version/${version.id}`, { method: 'DELETE' })); setMessage('Deleted.'); });
  const test = () => run(async () => { const { email } = await post('version-test'); setMessage(`Test email sent to ${email}.`); });
  return <div className="theme-admin-box">
    <h2>Updates for customers who already have their themes</h2>
    <p>Put the new car files on your PC first. Then write down here what is new. Each customer gets the email when you release their new file: Gold in the order helper under Updates, Platinum with “Replace the zip” on the order.</p>
    {version && !draft && <><p style={{ marginTop: 12 }}><strong>{version.name}</strong>, written {day(version.createdAt)}. Still waiting for it: {view.gold} Gold and {view.platinum} Platinum {view.gold + view.platinum === 1 ? 'order' : 'orders'}.</p>
      <details className="theme-version-email"><summary>See the email</summary><p>Subject: {view.email.subject}. This is an example order. Each customer sees their own.</p><iframe title="Update email" sandbox="" srcDoc={view.email.html} /></details></>}
    {draft ? <form onSubmit={save}>
      <label htmlFor="version-name">Name</label><input className="fi" id="version-name" required maxLength={40} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
      <label htmlFor="version-changes">What’s new, one change per line</label><textarea className="fi" id="version-changes" required rows={6} value={draft.changes} onChange={event => setDraft({ ...draft, changes: event.target.value })} />
      <div className="theme-orders-actions" style={{ marginTop: 14 }}><button className="btn" disabled={busy}>Save</button><button type="button" className="btn-outline" onClick={() => setDraft(null)}>Cancel</button></div>
    </form> : view && <div className="theme-orders-actions" style={{ marginTop: 14 }}>
      {version && <button className="btn-outline" disabled={busy} onClick={test}>Send me a test email</button>}
      {version && <button className="btn-outline" disabled={busy} onClick={() => setDraft(version)}>Edit</button>}
      {version && view.used === 0 && <button className="btn-outline" disabled={busy} onClick={remove}>Delete</button>}
      <button className={version ? 'btn-outline' : 'btn'} disabled={busy} onClick={() => setDraft({ name: '', changes: '' })}>Write a new update</button></div>}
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
  const [reason, setReason] = useState('');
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
    <h3>{order.tier === 'platinum' ? 'Platinum' : 'Gold'} order {order.orderNumber}: {order.detail}</h3>
    <p>{STATES[order.state] || order.state}{order.downloadsStopped && ', downloads stopped'}. Shop order {order.shopOrder}, {new Date(order.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}, {order.email}</p>
    <p><span className="theme-admin-vin">{order.vin}</span></p>
    {order.vinWarning && <p>The check digit of this VIN does not match. That can be normal for cars from outside North America.</p>}
    <p>MMI software: {order.mmiVersion || 'not given'}</p>
    {(order.sdCard || order.restoreCard) && <div className="theme-admin-alert"><strong>Ship: {[order.sdCard && 'prebuilt SD card', order.restoreCard && 'restore card'].filter(Boolean).join(' and ')}</strong><p>The address and tracking are under Orders, shop order {order.shopOrder}. Set it to shipped there.</p></div>}
    {order.tier === 'gold' ? <p>Theme zip to pack: {order.carZip}</p> : order.hasPhotos ? <div className="theme-admin-alert"><strong>{order.updates ? `New artwork for the owner of ${order.updates}` : 'Artwork from the customer’s photos'}</strong>
      <p>{order.note ? `The customer wrote: ${order.note}` : 'The customer left no note.'}</p>
      <p>Make the theme pictures from the six photos first, then pack the zip with this order number and VIN.</p>
      {photos ? <><ul className="theme-admin-links">{photos.map(photo => <li key={photo.label}><a href={photo.url}>{photo.label}</a></li>)}</ul><p>The links work for 10 minutes.</p></>
        : <button className="btn-outline" disabled={busy} onClick={() => run(async () => setPhotos(await apiFetch(`/api/theme-orders/admin/${order.id}/photos`)))}>Get the photos</button>}
      {!refunded && order.state !== 'ready' && <form onSubmit={event => { event.preventDefault(); run(() => post(`${order.id}/photos-again`, { reason }), 'The customer gets an email and can replace the photo.').then(done => { if (done) { setReason(''); setPhotos(null); } }); }}>
        <label htmlFor={`photos-again-${order.id}`}>Need a better photo? Write which one and why.</label><input className="fi" id={`photos-again-${order.id}`} required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /><button className="btn-outline" style={{ marginTop: 8 }} disabled={busy}>Ask the customer</button></form>}</div>
      : <div className="theme-admin-alert"><strong>Waiting for the customer’s six photos</strong><p>{order.photoRequest ? `You asked for: ${order.photoRequest}` : 'They got an email about it.'}</p></div>}
    {order.platinum && <p className="theme-platinum">You made this customer a platinum member</p>}
    {order.needsVersion && <p>Does not have the newest version yet.</p>}
    {order.downloads > 0 && <p>Downloaded {order.downloads} {order.downloads === 1 ? 'time' : 'times'}, last on {new Date(order.lastDownload).toLocaleString('en-US')}</p>}
    {request && !refunded && <div className="theme-admin-alert"><strong>The customer asks for another VIN</strong><p><span className="theme-admin-vin">{request.newVin}</span></p><div className="theme-orders-actions">
      <button className="btn" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-decision`, { changeId: request.id, approve: true }), 'VIN changed. Make the zip with the new VIN.')}>Use the new VIN</button>
      <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-decision`, { changeId: request.id, approve: false }), 'The old VIN stays.')}>Keep the old VIN</button></div></div>}
    {order.uploadWaiting && !refunded && <div className="theme-admin-alert"><strong>Release this file to the customer?</strong><p>Order {order.orderNumber}, {order.detail}, VIN ending in {order.vin.slice(-4)}{order.needsVersion && '. The customer gets the email about the update.'}</p><button className="btn" disabled={busy} onClick={() => run(() => post(`${order.id}/confirm`, { vinLast4: order.vin.slice(-4) }), 'Released. The customer gets an email.')}>Yes, release it</button></div>}
    {!refunded && <div className="theme-orders-actions">
      <button className="btn-outline" onClick={() => navigator.clipboard.writeText(order.vin).then(() => setMessage('VIN copied.'), () => setMessage('Select the VIN and copy it by hand.'))}>Copy VIN</button>
      {order.state === 'queued' && <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/start`), 'Started. The customer can no longer change the VIN or cancel.')}>Start preparing</button>}
      <label className="btn-outline" style={{ cursor: 'pointer' }}>{order.state === 'ready' || order.uploadWaiting ? 'Replace the zip' : 'Upload the zip'}<input type="file" accept=".zip" disabled={busy} onChange={upload} className="theme-file" /></label>
      {order.state !== 'vin_problem' && order.state !== 'ready' && <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/vin-problem`), 'The customer gets an email about the VIN.')}>Ask about the VIN</button>}
      <button className="btn-outline" onClick={() => setEditing(!editing)}>Change the VIN</button>
      <button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/stop-downloads`, { stopped: !order.downloadsStopped }))}>{order.downloadsStopped ? 'Allow downloads' : 'Stop downloads'}</button>
    </div>}
    {order.tier === 'gold' && <div className="theme-orders-actions"><button className="btn-outline" disabled={busy} onClick={() => run(() => post(`${order.id}/platinum`, { platinum: !order.platinum }), order.platinum ? 'No longer a platinum member.' : 'Platinum member. They can buy the card update without the Platinum upgrade.')}>{order.platinum ? 'Remove platinum' : 'Make platinum member'}</button></div>}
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
    <div className="dashboard-heading"><div><p className="eyebrow">Who's Steering / Admin</p><h1>Theme downloads</h1><p>The order helper on your PC does the Gold orders. For any other order, make the zip with the order tool, upload it here, then release it.</p></div><button className="btn-outline" onClick={load}>Refresh</button></div>
    <div className="theme-orders-actions" role="group" aria-label="Orders to show" style={{ marginBottom: 16 }}>{[['waiting', 'Waiting for a file'], ['all', 'All theme orders']].map(([id, label]) => <button key={id} className={view === id ? 'btn' : 'btn-outline'} aria-pressed={view === id} onClick={() => { setOrders(null); setView(id); }}>{label}</button>)}</div>
    {error && <p className="theme-error" role="alert">{error}</p>}
    {!orders && !error && <p role="status">Loading…</p>}
    {orders?.length === 0 && <p style={{ marginBottom: 26 }}>{view === 'waiting' ? 'Nothing is waiting. New paid orders show up here, oldest first.' : 'No theme orders yet.'}</p>}
    {orders?.map(order => <ThemeAdminOrder key={order.id} order={order} onChanged={load} />)}
    <ThemeVersion />
    <OrderHelper onChanged={load} />
    <ThemeSettings />
  </div>;
}
