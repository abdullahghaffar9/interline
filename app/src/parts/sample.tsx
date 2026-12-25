import { PauseIcon, PlayIcon, SpeakerHighIcon } from '@phosphor-icons/react';
import { LANGUAGES } from 'live-captions';
import { useState } from 'react';
import { Carmen, Sam } from '../art/scenes.js';
import { Said } from './common.js';
import { Unsettled, seconds } from './lines.js';
import { RATE, at, loudness, other, usePlayer, type Recording, type Side } from './recording.js';

const PICTURE = { a: Carmen, b: Sam };
const LINGER = 6;

/** Both ends of a recorded call, with the captions exactly as the app produced them, when it produced them. */
export function Sample({ data }: { data: Recording | undefined }) {
  const { element, time, playing, sound, toggle, listen } = usePlayer(data);
  return (
    <section className="sample" aria-label="A recorded call between Carmen and Sam" aria-busy={!data}>
      <audio {...element} />
      <div className="screens">
        {data && <Screen data={data} time={time} viewer="b" />}
        {data && <Screen data={data} time={time} viewer="a" />}
      </div>
      <div className="player">
        <button className="button icon" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}</button>
        {!sound && <button className="button" onClick={listen}><SpeakerHighIcon weight="bold" /> Play with sound</button>}
        <p>The voices are computer-made. The captions are a recording of what Interline really wrote, mistakes included.</p>
      </div>
    </section>
  );
}

/** One person's screen: the other person's picture, with their words in the viewer's language. */
function Screen({ data, time, viewer }: { data: Recording; time: number; viewer: Side }) {
  const speaker = other(viewer);
  const { name, lang } = data.people[speaker];
  const me = data.people[viewer];
  const Picture = PICTURE[speaker];
  const Self = PICTURE[viewer];
  const talking = (side: Side) => data.turns.some((t) => t.who === side && time >= t.start && time < t.end);
  const level = loudness(data, time);
  const turn = data.turns.findLast((t) => t.who === speaker && time >= t.start);
  const now = turn && (time < turn.end + LINGER || time >= data.duration) ? at(turn, time) : undefined;
  return (
    <figure className={`screen ${speaker}`}>
      <Picture open={talking(speaker) ? level : 0} talking={talking(speaker)} />
      <figcaption>{me.name}’s screen</figcaption>
      <div className="inset"><Self open={talking(viewer) ? level : 0} talking={talking(viewer)} /></div>
      <p className="nameplate">{name}, speaking {LANGUAGES[lang].name}</p>
      {now?.line && (
        <div className="subtitle" key={turn!.start}>
          <p className="source"><Said lang={lang}><Unsettled line={now.line} /></Said></p>
          <p className="target">{now.translated ? <Said lang={me.lang}>{now.translated}</Said> : <span className="waiting" aria-hidden="true"><i /><i /><i /></span>}</p>
        </div>
      )}
    </figure>
  );
}

/** One sentence from the same recording, opened up so its timing can be explored. */
export function Sentence({ data }: { data: Recording }) {
  const [index, setIndex] = useState(3);
  const turn = data.turns[index]!;
  const done = turn.steps.findLast((s) => s.translated !== undefined)!;
  const from = turn.start - 0.4;
  const to = done.t + 0.6;
  const [time, setTime] = useState(from + (turn.end - from) * 0.62);
  const speaker = data.people[turn.who];
  const reader = data.people[other(turn.who)];
  const now = at(turn, time);
  const share = (t: number) => `${((t - from) / (to - from)) * 100}%`;
  const bars = Array.from({ length: Math.floor((to - from) * RATE) }, (_, i) => from + i / RATE);
  const pick = (i: number) => {
    const next = data.turns[i]!;
    setIndex(i);
    setTime(next.start + (next.end - next.start) * 0.6);
  };
  return (
    <div className={`sentence ${turn.who}`}>
      <div className="tabs" role="group" aria-label="Choose a sentence">
        {data.turns.map((t, i) => (
          <button key={i} aria-pressed={i === index} className={t.who} onClick={() => pick(i)}>{data.people[t.who].name}: {t.steps.findLast((s) => s.heard)!.heard!.split(' ').slice(0, 2).join(' ').replace(/[.,?]$/, '')}…</button>
        ))}
      </div>
      <div className="wave">
        <div className="bars" aria-hidden="true">
          {bars.map((t) => <i key={t} className={t <= time ? 'past' : ''} style={{ transform: `scaleY(${0.04 + loudness(data, t) * 0.96})` }} />)}
        </div>
        <span className="wait" style={{ insetInlineStart: share(turn.end), inlineSize: `calc(${share(done.t)} - ${share(turn.end)})` }}>{seconds(done.delayMs!)}</span>
        <input type="range" min={from} max={to} step={0.02} value={time} onChange={(e) => setTime(e.target.valueAsNumber)} aria-label="Moment in the sentence" aria-valuetext={`${(time - turn.start).toFixed(1)} seconds after ${speaker.name} starts`} />
        <span className="needle" style={{ insetInlineStart: share(time) }}><b>{Math.max(0, time - turn.start).toFixed(1)} s</b></span>
      </div>
      <dl>
        <dt>{speaker.name}’s browser has heard</dt>
        <dd className="heard">{now.line ? <Said lang={speaker.lang}><Unsettled line={now.line} /></Said> : <span className="quiet">Nothing yet</span>}</dd>
        <dt>{reader.name} reads</dt>
        <dd className="reads">{now.translated ? <Said lang={reader.lang}>{now.translated}</Said> : <span className="quiet">Nothing yet</span>}</dd>
      </dl>
    </div>
  );
}
