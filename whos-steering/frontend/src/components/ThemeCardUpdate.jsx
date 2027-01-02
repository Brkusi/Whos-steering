import MmiRule from './MmiRule';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context';
import { apiFetch } from '../lib/api';
import { PHOTO_GUIDE, THEME_OPTIONS, isUpdateItem, themeMoney } from '../lib/mmiThemes';
import { themeProduct } from '../lib/mmiThemePrice';
import { putFile } from '../lib/putFile';
import { shrinkPhoto } from '../lib/photo';

const { photos, update, upgrade, sdCard, restoreCard } = THEME_OPTIONS;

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

const TEXT = {
  [update.productType]: ['Update the look of my car', 'Send the same six photos again, taken as the car looks now. We put the new look on your MMI screens and make you a new download for the same VIN. Your current download keeps working.', 'What did you change? (optional)'],
  [upgrade.productType]: ['Upgrade to Platinum', 'Send us six photos of your car. We make your artwork from them, with your paint, wheels, fitment and engine bay, plus a startup screen with your own car. You get a new download for the same VIN.', 'Anything we should know? (optional)'],
  paid: ['Send your Platinum photos', 'We make your artwork from these six photos. It takes 12–24 business hours after they are in.', 'Anything we should know? (optional)'],
};

// Collects the six photos: for a paid Platinum order, or before paying for an
// upgrade or an update.
export default function ThemeCardUpdate({ order, onClose, onSent }) {
  const { items, addItem } = useCart();
  const nav = useNavigate();
  const { productType, refundText } = order.update;
  const [title, intro, noteLabel] = TEXT[productType || 'paid'];
  const [added, setAdded] = useState(order.update.photos);
  const [note, setNote] = useState(order.update.note);
  const [cards, setCards] = useState({ sdCard: false, restoreCard: false });
  const [sending, setSending] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const missing = photos.length - added.length;
  const config = { productType, themeOrderId: order.id, ...cards };
  const product = productType && themeProduct(config);
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api/theme-orders/${order.id}/update`, { method: 'POST', body: JSON.stringify({ note }) });
      if (!product) { onSent(); return; }
      if (!items.some(item => isUpdateItem(item) && item.config.themeOrderId === order.id)) {
        addItem({ name: product.name, detail: `${order.detail}, for order ${order.orderNumber}`, price: product.priceCents / 100, quantity: 1, config });
      }
      nav('/checkout');
    } catch (problem) { setError(problem.message); setSaving(false); }
  }
  const cardChoice = (key, text, card) => <label className="theme-check"><input type="checkbox" checked={cards[key]} onChange={event => setCards({ ...cards, [key]: event.target.checked })} /><span>{text} for {themeMoney(card.priceCents)} (optional). Free shipping within the contiguous U.S.</span></label>;
  return <form className="theme-update" onSubmit={submit}>
    <h4>{title}</h4>
    {order.photoRequest && <p className="theme-photo-request"><strong>We need a better photo:</strong> {order.photoRequest}</p>}
    <p>{intro}</p>
    <p>Shoot in open shade or soft daylight, with nothing in front of the car. Only the wheel photo is a close-up; the others show the whole car.</p>
    <div className="theme-orders-actions"><a className="btn-outline" href={PHOTO_GUIDE} target="_blank" rel="noopener">See the photo guide (PDF)</a></div>
    <ul className="theme-photos">{photos.map(photo => <PhotoSlot key={photo.id} orderId={order.id} photo={photo} added={added.includes(photo.id)}
      onAdded={(id, on) => setAdded(now => (on ? [...now.filter(other => other !== id), id] : now.filter(other => other !== id)))}
      onBusy={change => setSending(count => count + change)} />)}</ul>
    <label htmlFor={`theme-note-${order.id}`}>{noteLabel}</label>
    <textarea className="fi" id={`theme-note-${order.id}`} rows={3} maxLength={1500} placeholder="New wheels, lowered, black grille…" value={note} onChange={event => setNote(event.target.value)} />
    {product && <div className="theme-card-choices">{cardChoice('sdCard', 'Add a prebuilt SD card', sdCard)}{cardChoice('restoreCard', 'Add a restore card that brings back the original look', restoreCard)}</div>}
    {product && refundText && <details className="theme-update-refund"><summary>Refund rules</summary><MmiRule text={refundText} /></details>}
    <div className="theme-orders-actions">
      <button className="btn" disabled={saving || sending > 0 || missing > 0}>{saving ? 'Saving…' : product ? `Continue to payment, ${themeMoney(product.priceCents)}` : 'Send my photos'}</button>
      {onClose && <button type="button" className="btn-outline" onClick={onClose}>Close</button>}
    </div>
    <p role="status">{sending > 0 ? 'Sending your photo…' : missing > 0 ? `${missing} ${missing === 1 ? 'photo' : 'photos'} still missing.` : 'All six photos are in.'}</p>
    {error && <p className="theme-error" role="alert">{error}</p>}
  </form>;
}
