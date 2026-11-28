import { useState } from 'react';
import { apiFetch } from '../lib/api';
import { bmwStyleLabel } from '../lib/bmwFSeriesConfiguration';
import { VEHICLE_MAKES } from '../lib/vehicleCompatibility';
import fields from '../lib/orderEditFields.json';

function configValue(config, key) {
  const [, column, boolean] = fields.configuration[key];
  const value = config.config_json?.[key] ?? config[column];
  return boolean ? value === true ? 'yes' : value === false ? 'no' : '' : value ?? '';
}

function initialValues(order) {
  return {
    contact: Object.fromEntries(Object.keys(fields.contact).map(key => [key, (key === 'guest_email' ? order.customer_email || order.guest_email : order[key]) || ''])),
    items: (order.items || []).filter(Boolean).map(item => ({
      id: item.id,
      item_name: item.item_name,
      item_detail: item.item_detail || '',
      config: item.config && Object.fromEntries(Object.keys(fields.configuration)
        .filter(key => {
          const [, column] = fields.configuration[key];
          const snapshot = item.config.config_json;
          return Object.keys(snapshot || {}).length === 0 ? Boolean(column) : Object.hasOwn(snapshot, key) || ['vehicleYear', 'vehicleModel', 'customNotes'].includes(key);
        })
        .map(key => [key, configValue(item.config, key)])),
    })),
  };
}

function buildDescription(config, brand) {
  if (!config?.wheelStyleType || !config.topBottomMat) return null;
  const make = VEHICLE_MAKES.find(option => option.value === brand)?.label || brand;
  return `${config.vehicleYear} ${make} ${config.vehicleModel} · ${bmwStyleLabel(config.wheelStyleType)} · ${config.topBottomMat}`;
}

function diff(values, original) {
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key]));
}

export default function OrderDetailsEditor({ order, onSaved, onCancel }) {
  const [original, setOriginal] = useState(() => initialValues(order));
  const [draft, setDraft] = useState(original);
  const [revision, setRevision] = useState(order.updated_at);
  const [working, setWorking] = useState(false);
  const [emailFailed, setEmailFailed] = useState(false);
  const [error, setError] = useState('');

  const changeItem = (id, update) => {
    setDraft(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...update(item) } : item) }));
  };

  const changeConfiguration = (id, brand, key, value) => {
    changeItem(id, item => {
      const config = { ...item.config, [key]: value };
      const previousDescription = buildDescription(item.config, brand);
      return {
        config,
        item_detail: previousDescription === item.item_detail ? buildDescription(config, brand) || item.item_detail : item.item_detail,
      };
    });
  };

  async function save(event) {
    event.preventDefault();
    if (working) return;
    setWorking(true);
    setError('');
    try {
      const items = draft.items.map(({ id, config, ...item }, index) => {
        const before = original.items[index];
        const configChanges = Object.fromEntries(Object.entries(diff(config || {}, before.config || {}))
          .map(([key, value]) => [key, fields.configuration[key][2] ? value === 'yes' : value]));
        const itemChanges = diff(item, before);
        return { id, ...itemChanges, config: configChanges };
      });
      const result = await apiFetch(`/api/orders/${order.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({ revision, contact: diff(draft.contact, original.contact), items, retryEmail: emailFailed }),
      });
      if (result.email === 'failed') {
        setOriginal(draft);
        setRevision(result.revision);
        setEmailFailed(true);
        return;
      }
      onSaved(result.email);
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  }

  return <form className="admin-details-editor" onSubmit={save}>
    <h3>Edit client and build details</h3>
    <p>Saving sends a build update to the order email below.</p>
    <fieldset disabled={working || emailFailed}>
      <legend>Client and shipping</legend>
      <div className="admin-details-fields">
        {Object.entries(fields.contact).map(([key, label]) => <label key={key}>{label}
          <input className="fi" type={key === 'guest_email' ? 'email' : 'text'} required={key === 'guest_email'}
            maxLength={key === 'guest_email' ? 254 : 200} value={draft.contact[key]}
            onChange={event => setDraft({ ...draft, contact: { ...draft.contact, [key]: event.target.value } })} />
        </label>)}
      </div>
    </fieldset>
    {draft.items.map((item, index) => <fieldset key={item.id} disabled={working || emailFailed}>
      <legend>Build {index + 1}</legend>
      <div className="admin-details-fields">
        <label>Build name<input className="fi" required maxLength={180} value={item.item_name}
          onChange={event => changeItem(item.id, () => ({ item_name: event.target.value }))} /></label>
        <label>Description<textarea className="fi" maxLength={1500} value={item.item_detail}
          onChange={event => changeItem(item.id, () => ({ item_detail: event.target.value }))} /></label>
        {Object.entries(item.config || {}).map(([key, value]) => {
          const [label, , boolean] = fields.configuration[key];
          const input = {
            className: 'fi',
            value,
            onChange: event => changeConfiguration(item.id, order.items.find(row => row?.id === item.id)?.config?.brand, key, event.target.value),
          };
          return <label key={key}>{label}
            {boolean ? <select {...input}>
              <option value="" disabled>Not recorded</option><option value="yes">Yes</option><option value="no">No</option>
            </select> : key === 'customNotes' ? <textarea {...input} maxLength={1500} /> : <input {...input} maxLength={150} />}
          </label>;
        })}
      </div>
    </fieldset>)}
    {emailFailed && <p role="alert">The corrections were saved. The email could not be sent. Retry the notification below.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="admin-details-actions">
      <button className="btn" type="submit" disabled={working}>{working ? 'Working…' : emailFailed ? 'Retry email' : 'Save and notify client'}</button>
      <button className="btn-outline" type="button" disabled={working} onClick={emailFailed ? () => onSaved('failed') : onCancel}>{emailFailed ? 'Done' : 'Cancel'}</button>
    </div>
  </form>;
}


export function BuildUpdateEmailTest() {
  const [email, setEmail] = useState('');
  const [working, setWorking] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function send(event) {
    event.preventDefault();
    setWorking(true);
    setFeedback(null);
    try {
      await apiFetch('/api/orders/admin/build-update-email/test', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setFeedback({ text: `Test email sent to ${email}.` });
    } catch (err) {
      setFeedback({ error: true, text: err.message });
    } finally {
      setWorking(false);
    }
  }

  return <details className="admin-build-email-test">
    <summary>Send a build update test email</summary>
    <form onSubmit={send} className="admin-details-editor">
      <div className="admin-details-fields">
        <label>Test recipient<input className="fi" type="email" required maxLength={254}
          disabled={working} value={email} onChange={event => setEmail(event.target.value)} /></label>
      </div>
      <div><button className="btn-outline" disabled={working}>{working ? 'Sending…' : 'Send sample build'}</button></div>
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </form>
  </details>;
}
