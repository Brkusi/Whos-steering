import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { INSTALL_PATH, SUPPORT_EMAIL, THEMES_PATH, THEME_OPTIONS, orderedCarName, themeCar } from '../lib/mmiThemes';
import SdCardSteps, { OneCardEach } from '../components/SdCardSteps';
import InstallVideos from '../components/InstallVideos';
import { useHashScroll } from '../lib/useHashScroll';
import './MmiThemes.css';

const RESTART = {
  press: 'Press MENU, the control knob and the top-right softkey together.',
  hold: 'Hold TONE, the control knob and the top-right softkey together, then release.',
};

export default function MmiInstall() {
  const [params] = useSearchParams();
  const [carId, setCarId] = useState('');
  useEffect(() => { if (themeCar(params.get('car'))) setCarId(params.get('car')); }, [params]);
  useHashScroll();
  const car = themeCar(carId);
  const here = hash => `${INSTALL_PATH}${car ? `?car=${carId}` : ''}${hash}`;
  const keys = <p className="theme-keys">{car ? RESTART[car.restart] : 'Choose your car above to see which keys to use.'}</p>;
  return <main className="themes-page mmi3g"><section className="theme-section theme-install">
    <h1>Install your themes</h1>
    <p>You need the download from your <Link to="/account">account</Link>, an SD card and a parked car. If we shipped you a prebuilt card, start with “In the car”. The install takes up to 35 minutes, and the MMI must stay on the whole time.</p>
    <div className="theme-form" style={{ margin: '26px 0 10px', maxWidth: 420 }}><div><label className="fl" htmlFor="install-car">Your car</label><select className="fi" id="install-car" value={carId} onChange={event => setCarId(event.target.value)}><option value="">Choose your car to see its restart keys</option>{THEME_OPTIONS.cars.map(item => <option key={item.id} value={item.id}>{orderedCarName(item)}</option>)}</select></div></div>
    <h2 id="video">Watch how it works</h2>
    <InstallVideos start={params.get('video')}><p>The videos have no sound. The same steps are written below.</p></InstallVideos>
    <h2 id="sd-card">Get the SD card ready</h2>
    <p>These steps take you from the zip you downloaded to a finished card. They are the same for the theme and the restore file.</p>
    <OneCardEach />
    <p>In Chrome or Edge on a computer, “Put on SD card” in your account does steps 3 and 4 for you. Other browsers, such as Brave, Firefox and Safari, and phones don’t have that button.</p>
    <SdCardSteps />
    <p className="theme-keys"><strong>Is your card ready?</strong> Theme card: <Link to={here('#in-the-car')}>install it in the car</Link>. Restore card: <Link to={here('#restore')}>go back to the original look</Link>.</p>
    <h2 id="in-the-car">In the car</h2>
    <ol>
      <li><strong>Park the car</strong>Park somewhere safe with enough time. The MMI must stay on for the whole install, up to 35 minutes.</li>
      <li><strong>Insert the card</strong>Turn the MMI on and wait 3 full minutes. Then put in the SD card.</li>
      <li><strong>Restart the MMI when the screen asks for it</strong>Leave the card in. {keys}</li>
      <li><strong>Wait for “Install complete”</strong>The install goes on by itself. Do not take out the card or turn off the MMI.</li>
      <li><strong>Take out the card and restart once more</strong>{car ? 'Use the same three keys again. ' : ''}Then open Setup MMI, then Themes, and pick your theme.</li>
    </ol>
    <h2>Good to know</h2>
    <p>After every start, the MMI needs about 2 minutes to initialize.</p>
    <p>If the screen says “Not made for this car”, nothing was installed. Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order number.</p>
    <p>Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for support with anything else.</p>
    <p>Set up themes while parked.</p>
    <h2 id="restore">Go back to the original look</h2>
    <p>The restore card puts Audi’s own screens back and removes everything we added, including the trip count and your saved theme choice. Download it from your <Link to="/account">account</Link> and get a card ready with the steps above, or use the restore card we shipped to you.</p>
    <ol>
      <li><strong>Park the car and take out the install card</strong>Turn the MMI on and wait 3 full minutes.</li>
      <li><strong>Insert the restore card</strong>The screen says “Restore has started”. If nothing shows within a minute, take the card out, wait 3 minutes and insert it again.</li>
      <li><strong>Restart the MMI when it says “Leave the card in”</strong>Leave the card in. {keys}</li>
      <li><strong>Wait for “Back to factory”</strong>Audi’s own screens start first. A minute or two later, “Restore in progress” shows by itself.</li>
      <li><strong>Take out the card</strong>To put the theme back later, insert your install card.</li>
    </ol>
    <p>If it says “Restore not finished”, take the card out, wait a minute and insert it again. If it stops again, contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and attach restore-log.txt from the card.</p>
    <p style={{ marginTop: 28 }}><Link to={THEMES_PATH}>See all 18 themes</Link></p>
  </section></main>;
}
