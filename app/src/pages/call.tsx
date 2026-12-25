import { LANGUAGES, type Lang } from 'live-captions';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Call, type Link, type Person } from '../call.js';
import { Captions } from '../captions.js';
import { go } from '../main.js';
import { LanguagePicker, Loading, Video, openCamera, saved, type Camera } from '../parts/common.js';
import { Subtitles, Transcript, seconds } from '../parts/lines.js';
import { useNow } from '../parts/now.js';

/** Kept for the life of the tab, so a refresh takes the same seat back. */
const myId = (() => {
  const id = sessionStorage.getItem('interline-id') ?? crypto.randomUUID();
  sessionStorage.setItem('interline-id', id);
  return id;
})();

const LINK_TEXT: Partial<Record<Link, string>> = {
  connecting: 'Opening the room',
  joining: 'Connecting you directly to each other',
  reconnecting: 'Connection lost. Trying again.',
  'captions-only': 'This network blocks direct video. Captions still work.',
};

export function CallPage({ room }: { room: string }) {
  const [name, setName] = useState(saved.name);
  const [lang, setLang] = useState<Lang>(saved.lang);
  const [camera, setCamera] = useState<Camera>({ state: 'asking' });
  const [me, setMe] = useState<Person>();
  const stream = camera.state === 'on' ? camera.stream : undefined;

  useEffect(() => {
    let gone = false;
    let opened: MediaStream | undefined;
    void openCamera().then((c) => {
      if (c.state === 'on') opened = c.stream;
      if (gone) opened?.getTracks().forEach((t) => t.stop());
      else setCamera(c);
    });
    return () => {
      gone = true;
      opened?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (me && stream) return <Live room={room} me={me} stream={stream} />;

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    saved.set(name.trim(), lang);
    setMe({ id: myId, name: name.trim() || 'Guest', lang });
  };

  return (
    <main className="stage">
      <section className="picture setup">
        {stream && <Video stream={stream} muted mirrored label="Your camera" />}
        <form className="ask" onSubmit={join}>
          <h1>Ready to join?</h1>
          <p>Pick the language you will speak. You will read the other person in the same one.</p>
          <div className="row">
            <label className="field">
              <span>Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" autoFocus />
            </label>
            <LanguagePicker label="I speak" value={lang} onChange={setLang} />
          </div>
          {camera.state === 'refused' && (
            <p className="status bad">
              {camera.message} <button type="button" className="button small" onClick={() => { setCamera({ state: 'asking' }); void openCamera().then(setCamera); }}>Try again</button>
            </p>
          )}
          <div className="row">
            <button className="button primary" disabled={!stream}>{camera.state === 'asking' ? 'Waiting for your browser' : 'Join the call'}</button>
            <button type="button" className="button" onClick={() => go('/')}>Go back</button>
          </div>
        </form>
      </section>
    </main>
  );
}

function Live({ room, me, stream }: { room: string; me: Person; stream: MediaStream }) {
  const [link, setLink] = useState<Link>('connecting');
  const [peer, setPeer] = useState<Person>();
  const [remote, setRemote] = useState<MediaStream>();
  const [peerMedia, setPeerMedia] = useState({ mic: true, camera: true });
  const [lang, setLang] = useState(me.lang);
  const [mic, setMic] = useState(true);
  const [video, setVideo] = useState(true);
  const [open, setOpen] = useState(() => innerWidth > 1100);
  const [both, setBoth] = useState(true);
  const [captions] = useState(() => new Captions());
  const call = useRef<Call>(null);
  const mine = useRef(lang);
  mine.current = lang;
  const theirs = useRef<Lang>(undefined);
  theirs.current = peer?.lang;
  const state = useSyncExternalStore(captions.subscribe, captions.snapshot);
  const now = useNow();

  useEffect(() => {
    const c = new Call(room, { ...me }, stream, {
      link: setLink,
      peer: setPeer,
      stream: setRemote,
      heard: (h) => captions.show(h, false, mine.current),
      dropped: (id) => captions.drop(id),
      media: setPeerMedia,
    });
    call.current = c;
    captions.onHeard = (h) => c.heard(h);
    captions.onDropped = (id) => c.dropped(id);
    c.join();
    // A person's own words are shown to them as spoken. The other browser does the translating.
    void captions.listen(stream, me.lang, () => mine.current);
    return () => {
      c.leave();
      captions.stop();
    };
  }, [room, me, stream, captions]);

  useEffect(() => {
    if (peer) void captions.prepare(peer.lang, lang);
  }, [peer?.lang, lang, captions, peer]);

  const change = (l: Lang) => {
    setLang(l);
    saved.set(me.name, l);
    captions.setLanguage(l);
    call.current?.setLanguage(l);
  };
  const media = (nextMic: boolean, nextVideo: boolean) => {
    setMic(nextMic);
    setVideo(nextVideo);
    call.current?.setMedia({ mic: nextMic, camera: nextVideo });
  };

  const last = state.lines.filter((l) => !l.mine && l.delayMs !== undefined).at(-1);

  return (
    <main className={`stage ${open ? 'with-transcript' : ''}`}>
      <section className="picture">
        {remote && <Video stream={remote} label={peer?.name ?? 'The other person'} />}
        {(link === 'waiting' || link === 'full') && <Invite full={link === 'full'} />}
        {peer && (
          <p className="nameplate">
            {peer.name}, speaking {LANGUAGES[peer.lang].name}
            {!peerMedia.mic && ', muted'}
            {!peerMedia.camera && ', camera off'}
          </p>
        )}
        <div className="self">
          <Video stream={stream} muted mirrored label="You" />
          {!video && <span className="off">Camera off</span>}
        </div>
        <Subtitles lines={state.lines.filter((l) => !l.mine)} now={now} both={both} />
        <div className="statuses">
          {LINK_TEXT[link] && <p className="status">{LINK_TEXT[link]}</p>}
          <Loading phase={state.speech} what="Speech recognition" />
          <Loading phase={state.translation} what="Translation" />
        </div>
      </section>
      {open && <Transcript lines={state.lines} names={{ me: me.name, peer: peer?.name ?? 'Guest' }} />}
      <footer className="controls">
        <button className="button leave" onClick={() => go('/')}>Leave</button>
        <button className="button" aria-pressed={!mic} onClick={() => media(!mic, video)}>{mic ? 'Mute' : 'Unmute'}</button>
        <button className="button" aria-pressed={!video} onClick={() => media(mic, !video)}>{video ? 'Camera off' : 'Camera on'}</button>
        <button className="button" aria-pressed={open} onClick={() => setOpen(!open)}>Transcript</button>
        <button className="button wide-only" aria-pressed={both} onClick={() => setBoth(!both)}>Show original words</button>
        <LanguagePicker label="I speak" value={lang} onChange={change} />
        {last && <p className="measured">Last translation took <strong>{seconds(last.delayMs!)}</strong></p>}
      </footer>
    </main>
  );
}

function Invite({ full }: { full: boolean }) {
  const [copied, setCopied] = useState(false);
  if (full)
    return (
      <div className="ask">
        <h1>This call already has two people</h1>
        <p>Start your own call and send them the link.</p>
        <button className="button primary" onClick={() => go('/')}>Start a new call</button>
      </div>
    );
  const link = location.href;
  const copy = () => navigator.clipboard.writeText(link).then(() => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  });
  return (
    <div className="ask">
      <h1>Send this link to the other person</h1>
      <input className="link" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link to this call" />
      <div className="row">
        <button className="button primary" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button>
        {'share' in navigator && <button className="button" onClick={() => void navigator.share({ title: 'Interline call', url: link }).catch(() => {})}>Share</button>}
      </div>
      <p>The call starts when they open it. They choose their own language.</p>
    </div>
  );
}
