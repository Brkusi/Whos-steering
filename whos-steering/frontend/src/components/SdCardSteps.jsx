import { Fragment } from 'react';
import { deviceVideo, isMobile } from '../lib/device';

const NAMES = { windows: 'Windows', mac: 'Mac', iphone: 'iPhone or iPad', android: 'Android' };

// Phones see the phone steps, computers the computer steps. The visitor's own system comes first.
function PerSystem(steps) {
  const own = deviceVideo();
  const group = isMobile() ? ['iphone', 'android'] : ['windows', 'mac'];
  if (group[1] === own) group.reverse();
  return group.map(id => <Fragment key={id}><b>{NAMES[id]}:</b> {steps[id]} </Fragment>);
}

// How to get an SD card ready. The same for the theme, the restore card and the free check.
export default function SdCardSteps({ button, check }) {
  const phone = isMobile();
  return <>{button && <p>With “Put on SD card” you only need steps 1, 2 and 5.</p>}
    {phone && <p className="theme-keys"><strong>On a phone or tablet, you need a card reader for it, or a card slot.</strong> Your phone’s menus can look a little different. A computer works, too: open this page there to see its steps.</p>}<ol>
    <li><strong>Take an SDHC card, 4 to 32 GB</strong>Look for the SDHC logo on the card. Don’t use a card marked SDXC. Save anything you want to keep from it. The next step erases the card.</li>
    <li><strong>Format the card as FAT32</strong><PerSystem windows="right-click the card in File Explorer, choose Format, pick FAT32, then Start." mac="open Disk Utility, select the card, choose Erase, then MS-DOS (FAT). If it asks for a scheme, pick Master Boot Record."
      iphone="you need iOS 18 or newer. Open Files, then Browse. Hold your finger on the card, tap Erase, pick MS-DOS (FAT), then tap Erase again. MS-DOS (FAT) is FAT32." android="open Settings, then Storage, pick the card and tap Format. An SDHC card becomes FAT32." />{!phone && 'If FAT32 isn’t offered, the card is most likely larger than 32 GB. Use an SDHC card.'}</li>
    <li><strong>Unzip the file</strong><PerSystem windows="open your Downloads folder, right-click the zip and choose Extract All." mac="open your Downloads folder and double-click the zip. Safari often unzips it for you. If you see a folder instead of a zip, this step is already done."
      iphone="open Files, then Downloads, and tap the zip once." android="open the Files app, then Downloads. Tap the zip, then Extract." /></li>
    <li><strong>Copy everything inside the unzipped folder to the card</strong>{phone
      ? <PerSystem iphone="open the folder, tap the three dots, Select, then Select All, then Copy. Go back to Browse, open the card, hold your finger on an empty spot and tap Paste." android="open the folder, tap the three dots, then Select all. Tap the three dots again, then Copy to. Pick the SD card, then Copy here." />
      : 'Open the folder, select everything in it, and copy it straight onto the card. '}When you open the card, you must see run.sh right away, not a folder that holds it.{!phone && ' A Mac may add hidden files of its own. They do no harm.'}</li>
    <li><strong>{phone ? 'Wait until the copying has finished, then take out the card' : 'Eject the card before you pull it out'}</strong>{phone && 'If your phone offers Eject, use it first. '}{check ? 'Then take it to your car.' : 'Label it “Theme” or “Restore”.'}</li>
  </ol></>;
}

export function OneCardEach() {
  return <p><strong>The theme and the restore file can’t be on the same card.</strong> Two cards are easiest. With one card, install the theme first and keep both zips. If you ever want the original look back, erase the card and copy the restore file.</p>;
}
