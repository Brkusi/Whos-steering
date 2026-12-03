import {INFINITI_LED_SALE_CENTS} from '../lib/infinitiAirbagConfiguration';
import './BlackFriday.css';

export function WheelDiscountTag() { return null; }
export function WheelPrice({regular}) { return <>${regular.toFixed(2)}</>; }
export function AirbagDiscountTag() { return null; }
export function AirbagSpecial() { return <div className="infiniti-sale"><strong>LED sale ${(INFINITI_LED_SALE_CENTS/100).toFixed(2)}</strong></div>; }
