import { useEffect, useId, useState } from 'react';
import { apiFetch } from '../lib/api';

export function ProductWaitlist({ product, button, consentText }) {
  const id = useId();
  const [form, setForm] = useState({ name: '', email: '', consent: false });
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    setStatus('sending');
    setError('');
    try {
      await apiFetch('/api/waitlist/subscribe', { method: 'POST', body: JSON.stringify({ product, ...form }) });
      setStatus('done');
    } catch (problem) {
      setError(problem.message);
      setStatus('idle');
    }
  }
  if (status === 'done') return <p className="theme-waitlist-done" role="status">You’re on the list. We’ll email you when it’s ready.</p>;
  return <form className="theme-form" onSubmit={submit}>
    <div className="theme-form-row">
      <div><label className="fl" htmlFor={`${id}-name`}>Name</label><input className="fi" id={`${id}-name`} required maxLength={100} autoComplete="name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></div>
      <div><label className="fl" htmlFor={`${id}-email`}>Email</label><input className="fi" id={`${id}-email`} type="email" required maxLength={254} autoComplete="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></div>
    </div>
    <label className="theme-check"><input type="checkbox" required checked={form.consent} onChange={event => setForm({ ...form, consent: event.target.checked })} /><span>{consentText} You can unsubscribe anytime.</span></label>
    {error && <p className="theme-error" role="alert">{error}</p>}
    <button className="btn" disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : button}</button>
  </form>;
}

// The link in a waitlist email ends with #unsubscribe-<token>.
export function WaitlistUnsubscribe() {
  const [token, setToken] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  useEffect(() => setToken(window.location.hash.match(/^#unsubscribe-([a-f0-9]{64})$/)?.[1] || null), []);
  if (!token) return null;
  async function unsubscribe() {
    setStatus('sending');
    setError('');
    try {
      await apiFetch('/api/waitlist/unsubscribe', { method: 'POST', body: JSON.stringify({ id: token }) });
      setStatus('done');
    } catch (problem) {
      setError(problem.message);
      setStatus('idle');
    }
  }
  return <section className="theme-unsubscribe"><h2>Product waitlist</h2>
    <p role="status">{status === 'done' ? 'You’ve been removed from this waitlist.' : 'Stop the emails about this product.'}</p>
    {status !== 'done' && <button className="btn-outline" onClick={unsubscribe} disabled={status === 'sending'}>Unsubscribe</button>}
    {error && <p className="theme-error" role="alert">{error}</p>}
  </section>;
}
