import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

const endpoint = '/api/orders/admin/purchase-notifications';

export default function PurchaseNotifications() {
  const [email, setEmail] = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [working, setWorking] = useState(true);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    apiFetch(endpoint).then(result => {
      if (!active) return;
      setEmail(result.email);
      setSavedEmail(result.email);
    }).catch(error => {
      if (active) setFeedback({ error: true, text: error.message });
    }).finally(() => {
      if (active) setWorking(false);
    });
    return () => { active = false; };
  }, []);

  async function update(test) {
    if (working) return;
    setWorking(true);
    setFeedback(null);
    try {
      if (test) {
        const result = await apiFetch(`${endpoint}/test`, { method: 'POST' });
        setFeedback({ text: `Test purchase email sent to ${result.email}.` });
      } else {
        const result = await apiFetch(endpoint, {
          method: 'PUT',
          body: JSON.stringify({ email }),
        });
        setEmail(result.email);
        setSavedEmail(result.email);
        setFeedback({ text: `Purchase notifications will be sent to ${result.email}.` });
      }
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setWorking(false);
    }
  }

  return <details className="admin-build-email-test">
    <summary>Purchase notifications</summary>
    <form className="admin-details-editor" onSubmit={event => {
      event.preventDefault();
      update(false);
    }}>
      <div className="admin-details-fields">
        <label>Purchase notification email<input className="fi" type="email" required maxLength={254}
          disabled={working} value={email} onChange={event => setEmail(event.target.value)} /></label>
      </div>
      <div className="admin-details-actions">
        <button className="btn" disabled={working || email === savedEmail}>Save recipient</button>
        <button className="btn-outline" type="button" disabled={working || !savedEmail || email !== savedEmail}
          onClick={() => update(true)}>Send test purchase email</button>
      </div>
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </form>
  </details>;
}
