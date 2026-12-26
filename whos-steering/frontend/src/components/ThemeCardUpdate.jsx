import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context';
import { apiFetch } from '../lib/api';
import { THEME_OPTIONS, isUpdateItem, themeMoney } from '../lib/mmiThemes';
import { putFile } from '../lib/putFile';
import { shrinkPhoto } from '../lib/photo';

const { update } = THEME_OPTIONS;

function PhotoSlot({ orderId, photo, added, onAdded, onBusy }) {
  const [preview, setPreview] = useState('');
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  const shown = useRef('');
  useEffect(() => () => { if (shown.current) URL.revokeObjectURL(shown.current); }, []);
  async function choose(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setState('Sending…');
    onAdded(photo.id, false);
    onBusy(1);
    try {
      const small = await shrinkPhoto(file);
      const post = path => apiFetch(`/api/theme-orders/${orderId}/update/${path}`, { method: 'POST', body: JSON.stringify({ slot: photo.id }) });
      const { url } = await post('photo');
      await putFile(url, small, 'image/jpeg', part => setState(`Sending… ${Math.round(part * 100)}%`));
      await post('photo/check');
      if (shown.current) URL.revokeObjectURL(shown.current);
      shown.current = URL.createObjectURL(small);
      setPreview(shown.current);
      onAdded(photo.id, true);
    } catch (problem) { setError(problem.message); } finally { setState(''); onBusy(-1); }
  }
  return <li className={added ? 'theme-photo added' : 'theme-photo'}>
    <div className="theme-photo-view">{added && preview ? <img src={preview} alt={`Your car: ${photo.label}`} /> : <span>{state || (added ? 'Added' : 'No photo yet')}</span>}</div>
    <strong>{photo.label}</strong>
    <p>{photo.help}</p>
    <label className="btn-outline">{added ? 'Change photo' : 'Add photo'}<span className="theme-sr">: {photo.label}</span><input type="file" accept="image/jpeg,image/png,image/webp" className="theme-file" disabled={Boolean(state)} onChange={choose} /></label>
    {error && <p className="theme-error" role="alert">{error}</p>}
  </li>;
}

export default function ThemeCardUpdate({ order, onClose }) {
  const { items, addItem } = useCart();
  const nav = useNavigate();
  const [added, setAdded] = useState(order.update.photos);
  const [note, setNote] = useState(order.update.note);
  const [sending, setSending] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const missing = update.photos.length - added.length;
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api/theme-orders/${order.id}/update`, { method: 'POST', body: JSON.stringify({ note }) });
      if (!items.some(item => isUpdateItem(item) && item.config.themeOrderId === order.id)) {
        addItem({
          name: update.name, detail: `${order.detail}, for theme order ${order.orderNumber}`, price: update.priceCents / 100, quantity: 1,
          config: { productType: update.productType, themeOrderId: order.id },
        });
      }
      nav('/checkout');
    } catch (problem) { setError(problem.message); setSaving(false); }
  }
  return <form className="theme-update" onSubmit={submit}>
    <h4>Update my most recent card</h4>
    <p>Changed your car? Send the same six photos again, taken as the car looks now. We put the new look on your MMI screens and make you a new download for the same VIN, ending in {order.vinLast4}. Your current download keeps working.</p>
    <p>Take them outside in even light, with nothing in front of the car. Only the wheel photo is a close-up; the others show the whole car.</p>
    <ul className="theme-photos">{update.photos.map(photo => <PhotoSlot key={photo.id} orderId={order.id} photo={photo} added={added.includes(photo.id)}
      onAdded={(id, on) => setAdded(now => (on ? [...now.filter(other => other !== id), id] : now.filter(other => other !== id)))}
      onBusy={change => setSending(count => count + change)} />)}</ul>
    <label htmlFor={`theme-note-${order.id}`}>What did you change? (optional)</label>
    <textarea className="fi" id={`theme-note-${order.id}`} rows={3} maxLength={1500} placeholder="New wheels, lowered, black grille…" value={note} onChange={event => setNote(event.target.value)} />
    {order.update.refundText && <p className="theme-update-refund"><strong>Refunds:</strong> {order.update.refundText}</p>}
    <div className="theme-orders-actions">
      <button className="btn" disabled={saving || sending > 0 || missing > 0}>{saving ? 'Saving…' : `Continue to payment, ${themeMoney(update.priceCents)}`}</button>
      <button type="button" className="btn-outline" onClick={onClose}>Close</button>
    </div>
    <p role="status">{sending > 0 ? 'Sending your photo…' : missing > 0 ? `${missing} ${missing === 1 ? 'photo' : 'photos'} still missing.` : 'All six photos are in.'}</p>
    {error && <p className="theme-error" role="alert">{error}</p>}
  </form>;
}
