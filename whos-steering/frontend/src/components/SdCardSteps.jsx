// How to get an SD card ready on a computer. The same for the theme and the restore card.
export default function SdCardSteps({ button }) {
  return <>{button && <p>With “Put on SD card” you only need steps 1, 2 and 5.</p>}<ol>
    <li><strong>Take an SD card of 32 GB or smaller</strong>Save anything you want to keep from it. The next step erases the card.</li>
    <li><strong>Format the card as FAT32</strong><b>Windows:</b> right-click the card in File Explorer, choose Format, pick FAT32, then Start. <b>Mac:</b> open Disk Utility, select the card, choose Erase, then MS-DOS (FAT). If it asks for a scheme, pick Master Boot Record. If FAT32 isn’t offered, the card is most likely larger than 32 GB. Use a smaller one.</li>
    <li><strong>Unzip the file on your computer</strong>The zip is in your Downloads folder. <b>Windows:</b> right-click the zip and choose Extract All. <b>Mac:</b> double-click the zip.</li>
    <li><strong>Copy everything inside the unzipped folder to the card</strong>Open the folder, select everything in it, and copy it straight onto the card. When you open the card, you must see run.sh right away, not a folder that holds it.</li>
    <li><strong>Eject the card before you pull it out</strong>Label it “Theme” or “Restore”.</li>
  </ol></>;
}

export function OneCardEach() {
  return <p><strong>The theme and the restore file can’t be on the same card.</strong> Two cards are easiest. With one card, install the theme first and keep both zips on your computer. If you ever want the original look back, erase the card and copy the restore file.</p>;
}
