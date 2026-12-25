import type { Lang } from 'live-captions';
import { useCallback, useEffect, useRef, useState } from 'react';

/** One moment of a recorded run. Times are seconds into the recording. */
export interface Step { t: number; heard?: string; settled?: number; final?: boolean; translated?: string; delayMs?: number }
export type Side = 'a' | 'b';
export interface Turn { who: Side; start: number; end: number; steps: Step[] }
/** `levels` is the loudness of the sound, one digit for each twentieth of a second. */
export interface Recording { duration: number; levels: string; people: Record<Side, { name: string; lang: Lang }>; turns: Turn[] }

export const RATE = 20;
export const loudness = (r: Recording, t: number) => Number(r.levels[Math.floor(t * RATE)] ?? 0) / 9;
export const other = (side: Side): Side => (side === 'a' ? 'b' : 'a');

/** What the captions said at a moment. */
export function at(turn: Turn, t: number) {
  const past = turn.steps.filter((s) => s.t <= t);
  const heard = past.findLast((s) => s.heard !== undefined);
  const translated = past.findLast((s) => s.translated !== undefined);
  return {
    line: heard && { heard: heard.heard!, settled: heard.settled ?? 0, final: heard.final ?? false },
    translated: translated?.translated,
    delayMs: translated?.delayMs,
  };
}

/** Plays the recording silently on a loop until someone asks for the sound. */
export function usePlayer(data: Recording | undefined) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    const el = audio.current;
    if (!data || !el) return;
    // People who prefer less motion get the finished conversation, and can still press play.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setTime(data.duration);
    else el.play().catch(() => setTime(data.duration));
    let frame = 0;
    const tick = () => {
      if (!el.paused) setTime(Math.floor(el.currentTime * RATE) / RATE);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [data]);

  const toggle = useCallback(() => {
    const el = audio.current!;
    if (el.paused) void el.play();
    else el.pause();
  }, []);
  const listen = useCallback(() => {
    const el = audio.current!;
    el.muted = false;
    el.currentTime = 0;
    setSound(true);
    void el.play();
  }, []);

  return {
    time, playing, sound, toggle, listen,
    element: { ref: audio, src: '/sample/conversation.mp3', muted: !sound, loop: !sound, preload: 'auto' as const, onPlay: () => setPlaying(true), onPause: () => setPlaying(false) },
  };
}
