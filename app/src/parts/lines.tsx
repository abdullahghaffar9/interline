import { LANGUAGES } from 'live-captions';
import { useEffect, useRef } from 'react';
import type { Line } from '../captions.js';
import { Said } from './common.js';

const LINGER_MS = 7000;

/** Subtitles over the picture. The large line is the one this person came to read. */
export function Subtitles({ lines, now, both }: { lines: readonly Line[]; now: number; both: boolean }) {
  const shown = lines.filter((l) => !l.final || now - l.at < LINGER_MS + l.heard.length * 60).slice(-2);
  return (
    <div className="subtitles">
      {shown.map((l) => (
        <div key={l.id} className={`subtitle ${l.mine ? 'mine' : 'theirs'}`}>
          {both && l.from !== l.to && (
            <p className="source"><Said lang={l.from}><Unsettled line={l} /></Said></p>
          )}
          {(l.translated || l.from === l.to) && <p className="target"><Said lang={l.to}>{l.translated}</Said></p>}
        </div>
      ))}
    </div>
  );
}

/** Words that may still change are drawn lighter. */
export function Unsettled({ line }: { line: Pick<Line, 'heard' | 'settled' | 'final'> }) {
  if (line.final) return line.heard;
  const words = line.heard.split(/\s+/);
  return (
    <>
      {words.slice(0, line.settled).join(' ')} <span className="unsettled">{words.slice(line.settled).join(' ')}</span>
    </>
  );
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export function Transcript({ lines, names }: { lines: readonly Line[]; names: { me: string; peer: string } }) {
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: Chrome returns a promise from scrollIntoView, which React would call as a cleanup function.
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lines.length]);

  const save = () => {
    const text = lines
      .filter((l) => l.final)
      .map((l) => `${new Date(l.at).toLocaleTimeString()}  ${l.mine ? names.me : names.peer} (${LANGUAGES[l.from].name})\n${l.heard}${l.from === l.to ? '' : `\n${l.translated}`}`)
      .join('\n\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = `interline-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <aside className="transcript" aria-label="Everything said so far">
      <header>
        <h2>Everything said</h2>
        <button className="button small" onClick={save} disabled={!lines.some((l) => l.final)}>Save as text</button>
      </header>
      <div className="scroll">
        {lines.length === 0 && <p className="quiet">Say something. Your words will be written here, and nowhere else.</p>}
        {lines.map((l) => (
          <article key={l.id} className={l.mine ? 'mine' : 'theirs'}>
            <h3>{l.mine ? names.me : names.peer}{l.delayMs !== undefined && <span> {seconds(l.delayMs)}</span>}</h3>
            <p><Said lang={l.from}><Unsettled line={l} /></Said></p>
            {l.from !== l.to && l.translated && <p className="target"><Said lang={l.to}>{l.translated}</Said></p>}
          </article>
        ))}
        <div ref={end} />
      </div>
    </aside>
  );
}
