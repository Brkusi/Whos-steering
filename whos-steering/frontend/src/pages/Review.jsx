import { useState } from 'react';
import { apiFetch } from '../lib/api';

const styles = `
  .order-review {
    background: radial-gradient(ellipse at 50% 0, #242321, #101010 70%);
    padding: clamp(32px, 6vw, 72px) 20px 64px;
    color: #fafafa;
  }
  .order-review .review-content { max-width: 550px; margin: auto; }
  .order-review h1 {
    font: italic 900 clamp(38px, 8vw, 58px)/1 "Barlow Condensed", sans-serif;
    text-transform: uppercase;
    margin: 0 0 12px;
  }
  .order-review h1 span { color: #f4c526; }
  .order-review p { font: 500 18px/1.35 Rajdhani, sans-serif; color: #d1d1d1; }
  .order-review form { margin-top: 26px; display: grid; gap: 18px; }
  .order-review .details { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .order-review label { min-width: 0; font: 700 17px/1.3 Rajdhani, sans-serif; }
  .order-review input, .order-review textarea {
    display: block; width: 100%; padding: 13px 14px; margin-top: 6px;
    background: #151515; border: 1px solid #616161; border-radius: 5px;
    font: 16px/1.4 Arial, sans-serif; color: #fff;
  }
  .order-review textarea { resize: vertical; min-height: 125px; }
  .order-review :is(input, textarea, button):focus-visible {
    outline: 2px solid #f4c526; outline-offset: 3px;
  }
  .order-review .review-submit {
    width: 100%; background: #f4c526; color: #101010; cursor: pointer;
    min-height: 52px; border: 0; border-radius: 5px; font: 700 14px Orbitron, sans-serif;
  }
  .order-review .review-submit:hover { background: #ffda55; }
  .order-review .review-submit:disabled { opacity: .65; cursor: wait; }
  .order-review p[role="alert"] { color: #ffb8a3; }
  @media(max-width: 500px) {
    .order-review .details { grid-template-columns: 1fr; }
  }
`;

export default function Review() {
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    const fields = new FormData(event.currentTarget);
    const name = fields.get('name').trim();
    const orderNumber = fields.get('orderNumber').trim();
    const review = fields.get('review').trim();
    if (!name || !orderNumber || !review) {
      setError('Please enter your name, order number, and review.');
      return;
    }

    setError('');
    setSending(true);
    try {
      await apiFetch('/api/contact/review', {
        method: 'POST',
        body: JSON.stringify({ name, orderNumber, review }),
      });
      setSent(true);
    } catch (err) {
      setError(err.status === 429
        ? 'Too many attempts. Please try again later.'
        : 'We couldn’t send your review. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="order-review">
      <style>{styles}</style>
      <div className="review-content">
        {sent ? (
          <div role="status">
            <h1>Thanks for <span>your review!</span></h1>
            <p>Your feedback has been sent to the Who’s Steering team.</p>
          </div>
        ) : (
          <>
            <h1>How’s your <span>order?</span></h1>
            <p>You’ll find your order number in your confirmation email.</p>
            <form onSubmit={handleSubmit} onInput={() => setError('')}>
              <div className="details">
                <label>Name
                  <input name="name" autoComplete="name" required maxLength={100} readOnly={sending} />
                </label>
                <label>Order number
                  <input name="orderNumber" autoCapitalize="characters" spellCheck={false} required maxLength={80} readOnly={sending} />
                </label>
              </div>
              <label>Your review
                <textarea name="review" rows={5} required maxLength={3000} readOnly={sending} />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="review-submit" type="submit" disabled={sending}>
                {sending ? 'Sending…' : 'Send review'}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
