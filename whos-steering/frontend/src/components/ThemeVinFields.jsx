import { useId } from 'react';
import { isAudiVin, normalizeVin, vinNeedsSecondLook } from '../lib/vin';

export const EMPTY_VIN = { vin: '', vinRepeat: '', vinConfirmed: false };

// The VIN that was checked on the product page, kept in memory only.
export const checkedVin = { value: '' };

export function vinProblem({ vin, vinRepeat, vinConfirmed }) {
  const first = normalizeVin(vin);
  if (!isAudiVin(first)) return 'Enter the full 17-character Audi VIN. A VIN never has the letters I, O or Q.';
  if (first !== normalizeVin(vinRepeat)) return 'The two VINs are not the same.';
  if (!vinConfirmed) return 'Confirm that the VIN is correct.';
  return '';
}

// The VIN stays in the form only. Never put it in the cart, a web address or
// browser storage.
export default function ThemeVinFields({ value, onChange, error }) {
  const id = useId();
  const set = change => onChange({ ...value, ...change });
  const field = key => ({
    className: `fi${error ? ' error' : ''}`, id: `${id}-${key}`, value: value[key], maxLength: 24,
    autoComplete: 'off', autoCapitalize: 'characters', autoCorrect: 'off', spellCheck: false,
    'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : `${id}-help`,
    onChange: event => set({ [key]: event.target.value.toUpperCase() }),
  });
  return <div className="theme-vin">
    <div><label className="fl" htmlFor={`${id}-vin`}>VIN of the car (17 characters)</label><input {...field('vin')} /></div>
    {vinNeedsSecondLook(normalizeVin(value.vin)) && <p className="theme-vin-look" role="status">Please check your VIN again. If it matches your car, you can continue.</p>}
    <div><label className="fl" htmlFor={`${id}-vinRepeat`}>Repeat the VIN</label><input {...field('vinRepeat')} /></div>
    <p id={`${id}-help`}>Your download will be locked to this VIN and will not install in any other car.</p>
    <label className="theme-check"><input type="checkbox" checked={value.vinConfirmed} onChange={event => set({ vinConfirmed: event.target.checked })} /><span>This VIN is correct and belongs to the car I will install this in.</span></label>
    {error && <p className="theme-error" id={`${id}-error`} role="alert">{error}</p>}
  </div>;
}
