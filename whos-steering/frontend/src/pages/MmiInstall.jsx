import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SUPPORT_EMAIL, THEMES_PATH, THEME_OPTIONS, orderedCarName, themeCar } from '../lib/mmiThemes';
import './MmiThemes.css';

const RESTART = {
  press: 'Press MENU, the control knob and the top-right softkey together.',
  hold: 'Hold TONE, the control knob and the top-right softkey together, then release.',
};

export default function MmiInstall() {
  const [params] = useSearchParams();
  const [carId, setCarId] = useState('');
  useEffect(() => { if (themeCar(params.get('car'))) setCarId(params.get('car')); }, [params]);
  const car = themeCar(carId);
  return <main className="themes-page mmi3g"><section className="theme-section theme-install">
    <h1>Install your themes</h1>
    <p>You need the download from your <Link to="/account">account</Link>, an SD card and a parked car. The install takes up to 35 minutes, and the MMI must stay on the whole time.</p>
    <div className="theme-form" style={{ margin: '26px 0 10px', maxWidth: 420 }}><div><label className="fl" htmlFor="install-car">Your car</label><select className="fi" id="install-car" value={carId} onChange={event => setCarId(event.target.value)}><option value="">Choose your car to see its restart keys</option>{THEME_OPTIONS.cars.map(item => <option key={item.id} value={item.id}>{orderedCarName(item)}</option>)}</select></div></div>
    <ol>
      <li><strong>Prepare the SD card</strong>Use an empty SD card of 32 GB or smaller, formatted as FAT32.</li>
      <li><strong>Copy the files</strong>Unzip the download. Copy everything in it straight onto the card, not inside a folder.</li>
      <li><strong>Park the car</strong>Park somewhere safe with enough time. The MMI must stay on for the whole install, up to 35 minutes.</li>
      <li><strong>Insert the card</strong>Turn the MMI on and wait 3 full minutes. Then put in the SD card.</li>
      <li><strong>Restart the MMI when the screen asks for it</strong>Leave the card in.
        {car ? <p className="theme-keys">{RESTART[car.restart]}</p> : <p className="theme-keys">Choose your car above to see which keys to use.</p>}</li>
      <li><strong>Wait for “Install complete”</strong>The install goes on by itself. Do not take out the card or turn off the MMI.</li>
      <li><strong>Take out the card and restart once more</strong>{car ? 'Use the same three keys again. ' : ''}Then open Setup MMI, then Themes, and pick your theme.</li>
    </ol>
    <h2>Good to know</h2>
    <p>After every start, the MMI needs about 2 minutes to initialize.</p>
    <p>If the screen says “Not made for this car”, nothing was installed. Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order number.</p>
    <p>Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for support with anything else.</p>
    <p>Set up themes while parked.</p>
    <p style={{ marginTop: 28 }}><Link to={THEMES_PATH}>See all 18 themes</Link></p>
  </section></main>;
}
