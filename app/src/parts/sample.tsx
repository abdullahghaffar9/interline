import { LANGUAGES, type Lang } from 'live-captions';
import { useEffect, useRef, useState } from 'react';
import { Said } from './common.js';
import { Unsettled, seconds } from './lines.js';

/** One moment of a recorded run. Times are seconds into the recording. */
interface Step { t: number; heard?: string; settled?: number; final?: boolean; translated?: string; delayMs?: number }
interface Turn { who: 'a' | 'b'; start: number; end: number; steps: Step[] }
interface Recording { duration: number; people: Record<'a' | 'b', { name: string; lang: Lang }>; turns: Turn[] }

/**
 * A recorded conversation, played back with the captions exactly as the app produced them, at the moments it
 * produced them.
 */
export function Sample() {
  const audio = useRef<HTMLAudioElement>(null);
  const [data, setData] = useState<Recording>();
  const [time, setTime] = useState(0);
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    void fetch('/sample/conversation.json').then((r) => r.json()).then(setData);
  }, []);

  useEffect(() => {
    const el = audio.current;
    if (!data || !el) return;
    // People who prefer less motion get the finished conversation, and can still press play.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setTime(data.duration);
    else el.play().catch(() => setTime(data.duration));
    let frame = 0;
    const tick = () => {
      if (!el.paused) setTime(el.currentTime);
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [data]);

  if (!data) return <section className="sample" aria-busy="true" />;

  const { a, b } = data.people;
  const press = () => {
    const el = audio.current!;
    if (playing && sound) return el.pause();
    if (!sound || el.ended) el.currentTime = 0;
    el.muted = false;
    setSound(true);
    void el.play();
  };

  return (
    <section className="sample" aria-label="A recorded conversation">
      <audio ref={audio} src="/sample/conversation.mp3" muted={!sound} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setTime(data.duration); }} />
      <header>
        <h2 className="a">{a.name} reads {LANGUAGES[a.lang].name}</h2>
        <h2 className="b">{b.name} reads {LANGUAGES[b.lang].name}</h2>
      </header>
      <ol>
        {data.turns.map((turn, i) => {
          const past = turn.steps.filter((s) => s.t <= time);
          const heard = past.findLast((s) => s.heard !== undefined);
          const translated = past.findLast((s) => s.translated !== undefined);
          const speaker = data.people[turn.who];
          const reader = data.people[turn.who === 'a' ? 'b' : 'a'];
          const talking = time >= turn.start && time < turn.end;
          const spoken = (
            <p className="spoken">
              {heard && <Said lang={speaker.lang}><Unsettled line={{ heard: heard.heard!, settled: heard.settled ?? 0, final: heard.final ?? false }} /></Said>}
            </p>
          );
          const read = <p className="read">{translated && <Said lang={reader.lang}>{translated.translated}</Said>}</p>;
          return (
            <li key={i} className={`${turn.who} ${talking ? 'talking' : ''} ${time < turn.start ? 'ahead' : ''}`}>
              {turn.who === 'a' ? spoken : read}
              <span className="gap">{translated?.delayMs !== undefined && seconds(translated.delayMs)}</span>
              {turn.who === 'a' ? read : spoken}
            </li>
          );
        })}
      </ol>
      <footer>
        <button className="button primary" onClick={press}>{sound && playing ? 'Pause' : sound && time < data.duration - 0.3 ? 'Play' : 'Play with sound'}</button>
        <p>The voices are computer-made. The captions are not staged: this is a recording of what the app wrote, when it wrote it. The number in the middle is the wait between the end of the sentence and its translation.</p>
      </footer>
    </section>
  );
}
