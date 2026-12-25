import { LANGUAGES, type Lang } from 'live-captions';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Phase } from '../captions.js';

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
