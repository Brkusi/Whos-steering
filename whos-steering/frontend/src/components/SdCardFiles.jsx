import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { INSTALL_PATH } from '../lib/mmiThemes';
import { canWriteCards, cardContents, cardProblem, eraseCard, readZip, writeCard } from '../lib/sdCard';

// One file of an order: write it to an SD card, or download the zip.
function CardFile({ label, link, car, disabled, setBusy }) {
  const [step, setStep] = useState(null);
  const [ask, setAsk] = useState(null);
  const getUrl = async () => (await apiFetch(link, { method: 'POST' })).url;
  async function run(work) {
    setBusy(true);
    setAsk(null);
    try { await work(); } catch (problem) { setStep({ text: cardProblem(problem), failed: true }); } finally { setBusy(false); }
  }
  const download = () => run(async () => {
    const url = await getUrl();
    setStep({ text: 'Your download has started.' });
    window.location.assign(url);
  });
  const write = (card, old = []) => run(async () => {
    setStep({ text: 'Getting your files. Leave the card in.' });
    const response = await fetch(await getUrl()).catch(() => ({}));
    if (!response.ok) throw new Error('The files could not be loaded. Check your connection and try again, or use Download zip.');
    // Read it first, so a bad download never costs the card its files.
    const files = readZip(await response.arrayBuffer());
    if (old.length) await eraseCard(card, old);
    const count = await writeCard(card, files, progress => setStep({ text: 'Copying and checking the files. Leave the card in.', progress }));
    setStep({ text: `Your card is ready. All ${count} files are on it and checked. Eject the card before you pull it out.`, done: true });
  });
  async function choose() {
    let card;
    setStep(null);
    setAsk(null);
    try { card = await window.showDirectoryPicker({ id: 'sd-card', mode: 'readwrite' }); } catch (problem) {
      // Closing the window is not a problem.
      if (problem.name !== 'AbortError') setStep({ text: cardProblem(problem), failed: true });
      return;
    }
    try {
      const { names, ours } = await cardContents(card);
      if (!names.length) { write(card); return; }
      if (ours) setAsk({ card, names });
      else setStep({ text: 'There are other files here, so nothing was changed. Choose an empty card, and pick the card itself, not a folder on it. To empty a card, save what you need and format it as FAT32.', failed: true });
    } catch (problem) { setStep({ text: cardProblem(problem), failed: true }); }
  }
  return <div className="theme-file-row">
    <strong>{label}</strong>
    <div className="theme-orders-actions">
      {canWriteCards() && <button className="btn" onClick={choose} disabled={disabled} aria-label={`Put the ${label.toLowerCase()} on an SD card`}>Put on SD card</button>}
      <div className="theme-zip"><button className={canWriteCards() ? 'btn-outline' : 'btn'} onClick={download} disabled={disabled} aria-label={`Download the ${label.toLowerCase()} zip`}>Download zip</button>
        <Link to={`${INSTALL_PATH}?car=${car}#sd-card`}>How to put this zip on your SD card</Link></div>
    </div>
    {ask && <div className="theme-card-ask" role="alertdialog" aria-label="Erase this card?"><p><strong>This card already has install files on it.</strong> Erase this and continue? {ask.names.join(', ')}</p>
      <div className="theme-orders-actions"><button className="btn" onClick={() => write(ask.card, ask.names)}>Erase and continue</button><button className="btn-outline" onClick={() => setAsk(null)}>Cancel</button></div></div>}
    {step && <p role="status" className={step.failed ? 'theme-error' : step.done ? 'theme-card-done' : undefined}>{step.text}{step.progress !== undefined && <progress max="1" value={step.progress} aria-label="Progress" />}</p>}
  </div>;
}

export default function SdCardFiles({ order }) {
  const [busy, setBusy] = useState(false);
  const file = (label, action) => <CardFile label={label} car={order.car} link={`/api/theme-orders/${order.id}/${action}`} disabled={busy} setBusy={setBusy} />;
  return <div className="theme-files">
    {!canWriteCards() && <p className="theme-card-note"><strong>Want the files put straight on your SD card?</strong> Open this page in Chrome or Edge on a computer. Brave, Firefox, Safari and phones can’t do that. You can still download the zip and copy the files yourself, also on a phone. The steps are under each button.</p>}
    {canWriteCards() && <p>Put a card formatted as FAT32 in your computer, press “Put on SD card”, and choose the card itself. We copy and check everything.</p>}
    {order.state === 'ready' && file('Theme', 'download')}
    {order.restoreFile && file('Restore card', 'restore-download')}
  </div>;
}
