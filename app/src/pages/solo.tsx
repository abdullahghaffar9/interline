import { PhoneDisconnectIcon, VideoCameraIcon } from '@phosphor-icons/react';
import type { Lang } from 'live-captions';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Carmen, Sam } from '../art/scenes.js';
import { Captions } from '../captions.js';
import { go } from '../main.js';
import { Brand, LanguagePicker, Loading, Video, openCamera, saved, type Camera } from '../parts/common.js';
import { Subtitles, Transcript, seconds } from '../parts/lines.js';
import { useNow } from '../parts/now.js';

/** The whole pipeline with one person: speak, and watch your own words arrive in another language. */
export function Solo() {
  const [from, setFrom] = useState<Lang>(saved.lang);
  const [to, setTo] = useState<Lang>(() => (saved.lang() === 'en' ? 'es' : 'en'));
  const [camera, setCamera] = useState<Camera>();
  const [captions] = useState(() => new Captions());
  const target = useRef(to);
  target.current = to;
  const state = useSyncExternalStore(captions.subscribe, captions.snapshot);
  const now = useNow();
  const stream = camera?.state === 'on' ? camera.stream : undefined;

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);
  useEffect(() => () => captions.stop(), [captions]);

  const start = async () => {
    setCamera({ state: 'asking' });
    const c = await openCamera();
    setCamera(c);
    if (c.state !== 'on') return;
    void captions.prepare(from, to);
    void captions.listen(c.stream, from, () => target.current);
  };

  const change = (nextFrom: Lang, nextTo: Lang) => {
    setFrom(nextFrom);
    setTo(nextTo);
    captions.setLanguage(nextFrom);
    if (stream) void captions.prepare(nextFrom, nextTo);
  };

  const finals = state.lines.filter((l) => l.delayMs !== undefined);
  const last = finals.at(-1);
  const ready = state.speech.name === 'ready' && state.translation.name === 'ready';

  if (!stream)
    return (
      <div className="lobby">
        <nav><Brand /></nav>
        <main>
          <section className="preview twins" aria-hidden="true"><Carmen open={0.5} talking={false} /><Sam open={0} talking={false} /></section>
          <form onSubmit={(e) => { e.preventDefault(); void start(); }}>
            <h1>Watch your own words change language</h1>
            <LanguagePicker label="I will speak" value={from} not={to} onChange={(l) => change(l, to)} />
            <LanguagePicker label="Show it in" value={to} not={from} onChange={(l) => change(from, l)} />
            {camera?.state === 'refused' && <p className="status bad">{camera.message}</p>}
            <button className="button primary big" disabled={camera?.state === 'asking'}>
              {camera?.state === 'asking' ? 'Waiting for your browser' : <><VideoCameraIcon weight="fill" /> Turn on camera and start</>}
            </button>
            <p className="quiet">Your camera and voice stay on this computer. The first time, about 240 MB of language models are downloaded, which can take a few minutes.</p>
          </form>
        </main>
      </div>
    );

  return (
    <main className="stage with-transcript">
      <section className="picture">
        <Video stream={stream} muted mirrored label="Your camera" />
        <Subtitles lines={state.lines} now={now} both />
        {ready && state.lines.length === 0 && <p className="nudge">{state.speaking ? 'Listening' : 'Ready. Say a full sentence.'}</p>}
        <div className="statuses">
          <Loading phase={state.speech} what="Speech recognition" />
          <Loading phase={state.translation} what="Translation" />
        </div>
      </section>
      <Transcript lines={state.lines} names={{ me: 'You', peer: '' }} />
      <footer className="controls">
        <div className="pair">
          <LanguagePicker label="I speak" value={from} not={to} onChange={(l) => change(l, to)} />
          <LanguagePicker label="Show it in" value={to} not={from} onChange={(l) => change(from, l)} />
        </div>
        <div className="rounds"><button className="round leave" onClick={() => go('/')}><PhoneDisconnectIcon weight="fill" /><span>Leave</span></button></div>
        <p className="measured">{last && <>Last translation took <strong>{seconds(last.delayMs!)}</strong></>}</p>
      </footer>
    </main>
  );
}
