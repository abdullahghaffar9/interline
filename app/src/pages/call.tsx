import { CheckIcon, CopyIcon, PhoneDisconnectIcon, ShareNetworkIcon, TextAlignLeftIcon, TranslateIcon } from '@phosphor-icons/react';
import { LANGUAGES, type Lang } from 'live-captions';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Call, type Link, type Person } from '../call.js';
import { Captions } from '../captions.js';
import { go } from '../main.js';
import { Brand, LanguagePicker, Loading, MediaButtons, MicLevel, Video, openCamera, saved, type Camera } from '../parts/common.js';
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
  const [media, setMedia] = useState({ mic: true, camera: true });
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

  if (me && stream) return <Live room={room} me={me} stream={stream} media={media} />;

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    saved.set(name.trim(), lang);
    setMe({ id: myId, name: name.trim() || 'Guest', lang });
  };

  const toggle = (mic: boolean, camera: boolean) => {
    for (const t of stream?.getAudioTracks() ?? []) t.enabled = mic;
    for (const t of stream?.getVideoTracks() ?? []) t.enabled = camera;
    setMedia({ mic, camera });
  };

  return (
    <div className="lobby">
      <nav><Brand /></nav>
      <main>
        <section className="preview" aria-label="Your camera">
          {stream && <Video stream={stream} muted mirrored label="Your camera" />}
          {stream && (!media.camera || stream.getVideoTracks().length === 0) && <p className="blank">{media.camera ? 'No camera found. You can join with sound only.' : 'Your camera is off'}</p>}
          {camera.state === 'asking' && <p className="blank">Allow the camera and microphone when your browser asks</p>}
          {camera.state === 'refused' && (
            <p className="blank">
              {camera.message} <button type="button" className="button" onClick={() => { setCamera({ state: 'asking' }); void openCamera().then(setCamera); }}>Try again</button>
            </p>
          )}
          {stream && <div className="rounds"><MediaButtons mic={media.mic} video={media.camera} onChange={toggle} /></div>}
        </section>
        <form onSubmit={join}>
          <h1>Ready to join?</h1>
          <LanguagePicker label="I will speak and read" value={lang} onChange={setLang} />
          <label className="field">
            <span>Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="Shown to the other person" />
          </label>
          {stream && <MicLevel stream={stream} />}
          <button className="button primary big" disabled={!stream}>{camera.state === 'asking' ? 'Waiting for your browser' : 'Join the call'}</button>
          <p className="quiet">The other person picks their own language. Your voice is written down on this computer, not on a server.</p>
        </form>
      </main>
    </div>
  );
}

function Live({ room, me, stream, media: first }: { room: string; me: Person; stream: MediaStream; media: { mic: boolean; camera: boolean } }) {
  const [link, setLink] = useState<Link>('connecting');
  const [peer, setPeer] = useState<Person>();
  const [remote, setRemote] = useState<MediaStream>();
  const [peerMedia, setPeerMedia] = useState({ mic: true, camera: true });
  const [lang, setLang] = useState(me.lang);
  const [mic, setMic] = useState(first.mic);
  const [video, setVideo] = useState(first.camera);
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
    c.setMedia(first);
    captions.onHeard = (h) => c.heard(h);
    captions.onDropped = (id) => c.dropped(id);
    c.join();
    // A person's own words are shown to them as spoken. The other browser does the translating.
    void captions.listen(stream, me.lang, () => mine.current);
    return () => {
      c.leave();
      captions.stop();
    };
  }, [room, me, stream, captions, first]);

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
      <section className={`picture ${peer ? '' : 'alone'}`}>
        {remote && <Video stream={remote} label={peer?.name ?? 'The other person'} />}
        {peer && !peerMedia.camera && <p className="initial" aria-hidden="true">{[...peer.name][0]}</p>}
        {(link === 'waiting' || link === 'full') && <Invite full={link === 'full'} />}
        {peer && (
          <p className="nameplate">
            {peer.name}, speaking {LANGUAGES[peer.lang].name}
            {!peerMedia.mic && ', muted'}
            {!peerMedia.camera && ', camera off'}
          </p>
        )}
        <div className="inset">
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
        <LanguagePicker label="I speak" value={lang} onChange={change} />
        <div className="rounds">
          <MediaButtons mic={mic} video={video} onChange={media} />
          <button className="round" aria-pressed={open} onClick={() => setOpen(!open)}><TextAlignLeftIcon weight="bold" /><span>Transcript</span></button>
          <button className="round" aria-pressed={both} onClick={() => setBoth(!both)}><TranslateIcon weight="bold" /><span>Original</span></button>
          <button className="round leave" onClick={() => go('/')}><PhoneDisconnectIcon weight="fill" /><span>Leave</span></button>
        </div>
        <p className="measured">{last && <>Last translation took <strong>{seconds(last.delayMs!)}</strong></>}</p>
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
        <button className="button primary" onClick={() => void copy()}>{copied ? <><CheckIcon weight="bold" /> Copied</> : <><CopyIcon weight="bold" /> Copy link</>}</button>
        {'share' in navigator && <button className="button" onClick={() => void navigator.share({ title: 'Interline call', url: link }).catch(() => {})}><ShareNetworkIcon weight="bold" /> Share</button>}
      </div>
      <p>The call starts when they open it. They choose their own language.</p>
    </div>
  );
}
