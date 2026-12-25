import { LANGUAGES, type Lang } from 'live-captions';
import { MicrophoneIcon, MicrophoneSlashIcon, VideoCameraIcon, VideoCameraSlashIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Phase } from '../captions.js';
import { go } from '../main.js';

const ALL = Object.entries(LANGUAGES) as [Lang, (typeof LANGUAGES)[Lang]][];

export function LanguagePicker({ label, value, onChange, not }: { label: string; value: Lang; onChange: (l: Lang) => void; not?: Lang }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Lang)}>
        {ALL.filter(([code]) => code !== not).map(([code, l]) => (
          <option key={code} value={code}>
            {l.native === l.name ? l.name : `${l.native} (${l.name})`}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Two people, each with a line of text: the same mark as the tab icon. */
export function Brand() {
  return (
    <a href="/" className="brand" onClick={(e) => { e.preventDefault(); go('/'); }}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M0 7a7 7 0 0 1 7-7h8v24H7l-7 8Z" fill="#ffbf2e" /><path d="M17 0h8a7 7 0 0 1 7 7v25l-7-8h-8Z" fill="#1f45d6" /><path d="M5 9h6M5 15h6" stroke="#101c33" strokeWidth="3" /><path d="M21 9h6M21 15h6" stroke="#fff" strokeWidth="3" /></svg>
      Interline
    </a>
  );
}

/** The microphone and camera switches, the same before and during a call. */
export function MediaButtons({ mic, video, onChange }: { mic: boolean; video: boolean; onChange: (mic: boolean, video: boolean) => void }) {
  return (
    <>
      <button type="button" className="round" aria-pressed={!mic} onClick={() => onChange(!mic, video)}>{mic ? <MicrophoneIcon weight="fill" /> : <MicrophoneSlashIcon weight="fill" />}<span>{mic ? 'Mute' : 'Unmute'}</span></button>
      <button type="button" className="round" aria-pressed={!video} onClick={() => onChange(mic, !video)}>{video ? <VideoCameraIcon weight="fill" /> : <VideoCameraSlashIcon weight="fill" />}<span>{video ? 'Camera off' : 'Camera on'}</span></button>
    </>
  );
}

/** Moves with the microphone, so people can see they are being heard before they join. */
export function MicLevel({ stream }: { stream: MediaStream }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    let shown = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      const loud = Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 7);
      shown = Math.max(loud, shown * 0.9);
      if (bar.current) bar.current.style.transform = `scaleX(${shown})`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(frame); void context.close(); };
  }, [stream]);
  return <p className="level"><span><i ref={bar} /></span>Say something to test your microphone</p>;
}

/** Text in its own language, script and direction. */
export function Said({ lang, className = '', children }: { lang: Lang; className?: string; children: ReactNode }) {
  return (
    <span lang={lang} dir={LANGUAGES[lang].dir} className={className}>
      {children}
    </span>
  );
}

export function Video({ stream, muted, mirrored, label }: { stream: MediaStream | undefined; muted?: boolean; mirrored?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream ?? null;
    if (stream) video.play().then(() => setBlocked(false), (e: Error) => setBlocked(e.name === 'NotAllowedError'));
  }, [stream]);
  return (
    <>
      <video ref={ref} aria-label={label} muted={muted} playsInline autoPlay className={mirrored ? 'mirrored' : ''} />
      {blocked && (
        <button className="button unblock" onClick={() => void ref.current?.play().then(() => setBlocked(false))}>
          Turn on sound
        </button>
      )}
    </>
  );
}

export function Loading({ phase, what }: { phase: Phase; what: string }) {
  if (phase.name === 'failed') return <p className="status bad">{what} could not start. {phase.message}</p>;
  if (phase.name !== 'loading') return null;
  return (
    <p className="status">
      <span className="bar" style={{ transform: `scaleX(${phase.percent / 100})` }} />
      <span>
        {phase.percent >= 99 ? `Starting ${what.toLowerCase()}` : `Getting ${what.toLowerCase()} ready, ${phase.percent}%`}
        {phase.megabytes > 0 && phase.percent < 99 && ` of ${phase.megabytes} MB. Only the first time.`}
      </span>
    </p>
  );
}

export type Camera = { state: 'asking' } | { state: 'on'; stream: MediaStream } | { state: 'refused'; message: string };

/** Asks for camera and microphone, falls back to microphone only, and explains what to do when refused. */
export async function openCamera(): Promise<Camera> {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    try {
      return { state: 'on', stream: await navigator.mediaDevices.getUserMedia({ audio, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } }) };
    } catch (e) {
      if ((e as Error).name === 'NotAllowedError') throw e;
      return { state: 'on', stream: await navigator.mediaDevices.getUserMedia({ audio }) }; // No camera, or another app is using it.
    }
  } catch (e) {
    const name = (e as Error).name;
    return {
      state: 'refused',
      message:
        name === 'NotAllowedError'
          ? 'Your browser is blocking the microphone. Allow it from the icon next to the web address, then try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Plug one in, then try again.'
            : 'The microphone could not be opened. Close other apps that may be using it, then try again.',
    };
  }
}

const NAME = 'interline-name';
const LANG = 'interline-lang';
export const saved = {
  name: () => localStorage.getItem(NAME) ?? '',
  lang: (): Lang => {
    const l = localStorage.getItem(LANG) ?? navigator.language.slice(0, 2);
    return Object.hasOwn(LANGUAGES, l) ? (l as Lang) : 'en';
  },
  set: (name: string, lang: Lang) => {
    localStorage.setItem(NAME, name);
    localStorage.setItem(LANG, lang);
  },
};
