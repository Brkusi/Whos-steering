import SdCardSteps from './SdCardSteps';
import { COMPATIBILITY_CHECK, SUPPORT_EMAIL } from '../lib/mmiThemes';

const mail = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;

// The free SD card that reads the MMI type and software version. The words match the screens in the car.
export default function CompatibilityCheck() {
  return <div className="mmi-check-card">
    <div>
      <p>Put our free check on an SD card and insert it in your Audi. The MMI screen tells you if our themes will run on it. The check only reads: it changes nothing in the car, needs no restart and does not read your VIN.</p>
      <a className="mmi-secondary" href={COMPATIBILITY_CHECK} download>Download the free check</a>
      <ol>
        <li><strong>Get the card ready.</strong> Format an SDHC card, 4 to 32 GB, as FAT32 and copy everything inside the zip onto it. The full steps are below.</li>
        <li><strong>Park the car and turn the MMI on.</strong> Wait 3 full minutes. The MMI ignores a card that goes in too early.</li>
        <li><strong>Insert the card.</strong> The result shows within about a minute.</li>
        <li><strong>Read the result.</strong> Press any key on the MMI to close it, then take the card out.</li>
      </ol>
    </div>
    <img src="/mmi-themes/check-compatible.webp" alt="The result on the MMI screen: Compatible. Your MMI is ready." width="800" height="480" loading="lazy" />
    <details><summary>Get the SD card ready, step by step</summary><SdCardSteps check /></details>
    <details><summary>What the result means</summary>
      <ul>
        <li><strong>Compatible:</strong> your MMI can run our themes. The check can’t see which model you drive, so make sure your car is in the table above.</li>
        <li><strong>Ask first:</strong> it may work, but we need to look at it. Send us the file whossteering-check.txt from the card, with your model and year, at {mail}.</li>
        <li><strong>Not compatible:</strong> our themes do not support this MMI. Please do not order for it.</li>
        <li><strong>Try again:</strong> the MMI was not ready. Leave it on for 3 minutes and insert the card again.</li>
      </ul>
      <p>The card also saves the result and your software version in whossteering-check.txt.</p>
    </details>
    <details><summary>Nothing shows on the screen</summary>
      <p>Take the card out, wait 3 minutes with the MMI on, and insert it again. When you open the card on a computer, you must see run.sh right away, not a folder that holds it.</p>
      <p>Still nothing? Your car may have a different MMI that we do not support. Use the form below, and add a photo of the Version information screen.</p>
    </details>
  </div>;
}
