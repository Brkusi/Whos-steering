import { useState } from 'react';
import { deviceVideo } from '../lib/device';
import videos from '../lib/installVideos.json';
import './InstallVideos.css';

const INTRO = {
  windows: 'From your account to a finished SD card in Chrome or Edge, then the steps in the car.',
  mac: 'From your account to a finished SD card with Disk Utility and Finder, then the steps in the car.',
  iphone: 'From your account to a finished SD card with a card reader, then the steps in the car.',
  android: 'From your account to a finished SD card in your phone or a card reader, then the steps in the car.',
  card: 'For the card we shipped to you. It is ready to use, so this video starts in the car.',
};
const length = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// The visitor starts these, they are not decoration: no automatic play, and nothing loads before that.
export default function InstallVideos({ start, children }) {
  const [picked, setPicked] = useState('');
  const current = [picked, start, deviceVideo()].map(id => videos.find(video => video.id === id)).find(Boolean);
  const file = `/mmi-themes/install/${current.id}`;
  return <div className="install-videos">
    <video key={current.id} src={`${file}.mp4`} poster={`${file}.webp`} controls playsInline muted preload="none" width="720" height="1280" aria-label={`Install video: ${current.label}`} />
    <div>
      <div className="install-video-choices" role="group" aria-label="Choose a video">{videos.map(video => <button type="button" key={video.id} aria-pressed={video === current} onClick={() => setPicked(video.id)}>{video.label} <span>{length(video.seconds)}</span></button>)}</div>
      <p role="status">{INTRO[current.id]}</p>
      {children}
    </div>
  </div>;
}
