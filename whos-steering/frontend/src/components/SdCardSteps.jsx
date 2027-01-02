import { Fragment } from 'react';
import { isMac, isMobile } from '../lib/device';

// The visitor's own system comes first.
function PerSystem({ windows, mac }) {
  const systems = [['Windows', windows], ['Mac', mac]];
  if (isMac()) systems.reverse();
  return systems.map(([name, text]) => <Fragment key={name}><b>{name}:</b> {text} </Fragment>);
}

// How to get an SD card ready on a computer. The same for the theme, the restore card and the free check.
export default function SdCardSteps({ button, check }) {
  return <>{button && <p>With “Put on SD card” you only need steps 1, 2 and 5.</p>}
    {isMobile() && <p className="theme-keys"><strong>You need a computer for these steps.</strong> A phone or tablet can’t get the card ready. {check ? 'Open this page on a computer and download the check there.' : 'Sign in to your account on a computer and download the zip there.'}</p>}<ol>
    <li><strong>Take an SD card of 32 GB or smaller</strong>Save anything you want to keep from it. The next step erases the card.</li>
    <li><strong>Format the card as FAT32</strong><PerSystem windows="right-click the card in File Explorer, choose Format, pick FAT32, then Start." mac="open Disk Utility, select the card, choose Erase, then MS-DOS (FAT). If it asks for a scheme, pick Master Boot Record." />If FAT32 isn’t offered, the card is most likely larger than 32 GB. Use a smaller one.</li>
    <li><strong>Unzip the file on your computer</strong>Open your Downloads folder. <PerSystem windows="right-click the zip and choose Extract All." mac="double-click the zip. Safari often unzips it for you. If you see a folder instead of a zip, this step is already done." /></li>
    <li><strong>Copy everything inside the unzipped folder to the card</strong>Open the folder, select everything in it, and copy it straight onto the card. When you open the card, you must see run.sh right away, not a folder that holds it. A Mac may add hidden files of its own. They do no harm.</li>
    <li><strong>Eject the card before you pull it out</strong>{check ? 'Then take it to your car.' : 'Label it “Theme” or “Restore”.'}</li>
  </ol></>;
}

export function OneCardEach() {
  return <p><strong>The theme and the restore file can’t be on the same card.</strong> Two cards are easiest. With one card, install the theme first and keep both zips on your computer. If you ever want the original look back, erase the card and copy the restore file.</p>;
}
