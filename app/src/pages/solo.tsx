import type { Lang } from 'live-captions';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Captions } from '../captions.js';
import { go } from '../main.js';
import { LanguagePicker, Loading, Video, openCamera, saved, type Camera } from '../parts/common.js';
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

  return (
    <main className="stage with-transcript">
      <section className="picture">
        {stream && <Video stream={stream} muted mirrored label="Your camera" />}
        {!stream && (
          <div className="ask">
            <h1>Talk to yourself in another language</h1>
            <p>Your camera and voice stay on this device. Only the language models are downloaded.</p>
            <div className="row">
              <LanguagePicker label="I will speak" value={from} not={to} onChange={(l) => change(l, to)} />
              <LanguagePicker label="Show it in" value={to} not={from} onChange={(l) => change(from, l)} />
            </div>
            {camera?.state === 'refused' && <p className="status bad">{camera.message}</p>}
            <button className="button primary" onClick={() => void start()} disabled={camera?.state === 'asking'}>
              {camera?.state === 'asking' ? 'Waiting for your browser' : 'Turn on camera and start'}
            </button>
          </div>
        )}
        <Subtitles lines={state.lines} now={now} both />
        {stream && ready && state.lines.length === 0 && <p className="nudge">{state.speaking ? 'Listening' : 'Ready. Say a full sentence.'}</p>}
        <div className="statuses">
          <Loading phase={state.speech} what="Speech recognition" />
          <Loading phase={state.translation} what="Translation" />
        </div>
      </section>
      {stream && <Transcript lines={state.lines} names={{ me: 'You', peer: '' }} />}
      <footer className="controls">
        <button className="button" onClick={() => go('/')}>Leave</button>
        {stream && (
          <>
            <LanguagePicker label="I speak" value={from} not={to} onChange={(l) => change(l, to)} />
            <LanguagePicker label="Show it in" value={to} not={from} onChange={(l) => change(from, l)} />
          </>
        )}
        {last && <p className="measured">Last sentence took <strong>{seconds(last.delayMs!)}</strong> after you stopped talking</p>}
      </footer>
    </main>
  );
}
