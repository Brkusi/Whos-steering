import {INFINITI_AIRBAG_BASE_CENTS} from '../lib/infinitiAirbagConfiguration';
import './BlackFriday.css';

export function WheelDiscountTag() { return null; }
export function WheelPrice({regular}) { return <>${regular.toFixed(2)}</>; }
export function AirbagDiscountTag() { return null; }
export function AirbagSpecial() { return <div className="infiniti-sale"><span>ON SALE</span><strong>From ${(INFINITI_AIRBAG_BASE_CENTS/100).toFixed(2)}</strong></div>; }
