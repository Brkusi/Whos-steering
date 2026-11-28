import { useState } from 'react';
import { apiFetch } from '../lib/api';
import { bmwStyleLabel } from '../lib/bmwFSeriesConfiguration';
import { VEHICLE_MAKES } from '../lib/vehicleCompatibility';
import { stylesForBrand } from '../lib/wheelStyles';
import fields from '../lib/orderEditFields.json';
import { adminOrderOptions } from '../lib/adminOrderOptions';
import { savedBuildValue, orderBuildLabel, colorOverrides } from '../lib/orderBuildDisplay';

function configValue(config, key) {
  const [, , boolean] = fields.configuration[key];
  const value = savedBuildValue(config, key);
  return boolean ? [true, 'true', 'yes'].includes(value) ? 'yes' : [false, 'false', 'no'].includes(value) ? 'no' : '' : value ?? '';
}

function initialValues(order) {
  return {
    contact: Object.fromEntries(Object.keys(fields.contact).map(key => [key, (key === 'guest_email' ? order.customer_email || order.guest_email : order[key]) || ''])),
    items: (order.items || []).filter(Boolean).map(item => {
      let config = null;
      if (item.config) {
        const snapshot = item.config.config_json || {};
        const itemFamily = item.item_detail?.split(' · ')[1];
        const family = savedBuildValue(item.config, 'wheelStyleType') || (itemFamily && stylesForBrand(savedBuildValue(item.config, 'brand'))
          .find(style => style.label === itemFamily || style.style === itemFamily || bmwStyleLabel(style.style) === itemFamily)?.style);
        config = Object.fromEntries(Object.keys(fields.configuration).flatMap(key => {
          const value = key === 'wheelStyleType' && family ? family : configValue(item.config, key);
          const material = savedBuildValue(item.config, key.startsWith('topBottom') ? 'topBottomMat' : 'sideMat');
          if (!value && ['topBottomCol', 'sideCol'].includes(key) && material?.includes('Carbon')) return [];
          if (!value && ['topBottomCarbonCol', 'sideCarbonCol'].includes(key) && !material?.includes('Carbon')) return [];
          return Object.hasOwn(snapshot, key) || value !== '' || key === 'customNotes' ? [[key, value]] : [];
        }));
      }
      return { id: item.id, item_name: item.item_name, item_detail: item.item_detail || '', config };
    }),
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

function BuildField({ field, value, build, onChange }) {
  const [label, , boolean] = fields.configuration[field];
  const choices = adminOrderOptions(field, build);
  const override = colorOverrides[field];
  const canCustomize = choices && !['brand', 'triKey'].includes(field);
  const [custom, setCustom] = useState(false);
  const customValue = override ? build[override] || '' : value;
  const isCustom = Boolean(canCustomize && (custom || override && customValue ||
    !override && value && !Object.hasOwn(choices, value)));
  const input = { className: 'fi', value, onChange: event => onChange({ [field]: event.target.value }) };

  if (boolean) return <label>{label}<select {...input}>
    <option value="" disabled>Not recorded</option><option value="yes">Yes</option><option value="no">No</option>
  </select></label>;
  if (field === 'customNotes') return <label>Build notes / Custom config<textarea {...input} maxLength={1500} /></label>;
  if (!choices) return <label>{label}<input {...input} value={orderBuildLabel(field, value, build)} maxLength={150} /></label>;

  return <div className="admin-details-option">
    <label>{label}<select className="fi" value={isCustom ? '__custom__' : value} onChange={event => {
      const next = event.target.value;
      setCustom(next === '__custom__');
      if (next === '__custom__') {
        if (!override && Object.hasOwn(choices, value)) onChange({ [field]: '' });
        return;
      }
      onChange(override ? { [field]: next, [override]: '' } : { [field]: next });
    }}>
      <option value="">Not recorded</option>
      {value && !Object.hasOwn(choices, value) && !isCustom && <option value={value}>{orderBuildLabel(field, value, build)}</option>}
      {Object.entries(choices).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      {canCustomize && <option value="__custom__">Custom config</option>}
    </select></label>
    {isCustom && <label>Enter {label.toLowerCase()}<input className="fi" maxLength={150} required
      value={orderBuildLabel(override || field, customValue, build)}
      onChange={event => onChange({ [override || field]: event.target.value })} /></label>}
  </div>;
}

export default function OrderDetailsEditor({ order, onSaved, onCancel }) {
  const [original, setOriginal] = useState(() => initialValues(order));
  const [draft, setDraft] = useState(original);
  const [revision, setRevision] = useState(order.updated_at);
  const [working, setWorking] = useState(false);
  const [notificationToken, setNotificationToken] = useState('');
  const emailFailed = Boolean(notificationToken);
  const [error, setError] = useState('');

  const changeItem = (id, update) => {
    setDraft(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...update(item) } : item) }));
  };

  const changeConfiguration = (id, brand, updates) => {
    changeItem(id, item => {
      const config = { ...item.config, ...updates };
      const previousDescription = buildDescription(item.config, item.config.brand || brand);
      return {
        config,
        item_detail: previousDescription === item.item_detail ? buildDescription(config, config.brand || brand) || item.item_detail : item.item_detail,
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
        body: JSON.stringify({ revision, contact: diff(draft.contact, original.contact), items, notificationToken }),
      });
      if (result.email === 'failed') {
        setOriginal(draft);
        setRevision(result.revision);
        setNotificationToken(result.notificationToken);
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
        {Object.entries(item.config || {}).filter(([key]) => !Object.values(colorOverrides).includes(key) ||
          !Object.entries(colorOverrides).some(([option, custom]) => custom === key && Object.hasOwn(item.config, option)))
          .map(([key, value]) => <BuildField key={key} field={key} value={value} build={item.config}
            onChange={updates => changeConfiguration(item.id, order.items.find(row => row?.id === item.id)?.config?.brand, updates)} />)}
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
