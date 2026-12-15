import { useState } from 'react';
import { apiFetch } from '../lib/api';

const fieldStyle = {
  display: 'block', width: '100%', margin: '8px 0 20px',
  padding: '12px', background: 'var(--d)', color: 'var(--w)',
  border: '1px solid #777', borderRadius: 4, font: 'inherit',
};

export default function Review() {
  const [name, setName] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [review, setReview] = useState('');
  const [step, setStep] = useState(1);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (step === 1) {
      if (!name.trim() || !orderNumber.trim()) {
        setError('Enter your name and order number.');
        return;
      }
      setStep(2);
      return;
    }
    if (sending || !review.trim()) {
      if (!sending) setError('Write a few words about your order.');
      return;
    }
    setSending(true);
    try {
      await apiFetch('/api/contact/review', {
        method: 'POST',
        body: JSON.stringify({ name, orderNumber, review }),
      });
      setStep(3);
    } catch (err) {
      setError(err.status === 429 ? 'Too many attempts. Please try again later.' : 'We couldn’t send your review. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <main style={{ maxWidth: 620, margin: '0 auto', padding: '52px 20px 80px' }}>
      <div style={{ padding: 'clamp(22px, 5vw, 44px)', background: 'var(--p)', border: '1px solid var(--b)' }}>
        <h1 key={step} tabIndex={-1} ref={node => { if (node && step > 1) node.focus(); }} style={{ margin: '0 0 12px', fontSize: 'clamp(32px, 7vw, 52px)', lineHeight: 1 }}>
          {step === 3 ? 'Thanks for your review' : 'Review your order'}
        </h1>
        {step === 3 ? (
          <p>We received your feedback.</p>
        ) : (
          <form onSubmit={handleSubmit}>
            {step === 1 ? (
              <>
                <p style={{ marginBottom: 24 }}>Use the name and order number from your order confirmation.</p>
                <label>Name
                  <input style={fieldStyle} autoComplete="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label>Order number
                  <input style={fieldStyle} autoCapitalize="characters" spellCheck={false} required maxLength={80} value={orderNumber} onChange={event => setOrderNumber(event.target.value)} />
                </label>
              </>
            ) : (
              <label>Your review
                <textarea style={fieldStyle} rows={6} required maxLength={3000} value={review} onChange={event => setReview(event.target.value)} />
              </label>
            )}
            {error && <p role="alert" style={{ marginBottom: 16 }}>{error}</p>}
            <button className="btn" type="submit" disabled={sending}>{step === 1 ? 'Continue' : sending ? 'Sending…' : 'Send review'}</button>
            {step === 2 && <button className="btn-outline" type="button" disabled={sending} style={{ marginLeft: 8 }} onClick={() => { setError(''); setStep(1); }}>Back</button>}
          </form>
        )}
      </div>
    </main>
  );
}
