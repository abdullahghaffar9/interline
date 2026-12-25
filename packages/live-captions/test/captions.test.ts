import { describe, expect, it } from 'vitest';
import { route } from '../src/languages.js';
import { FRAME, Segmenter } from '../src/segmenter.js';
import { agree, clean, maskTail } from '../src/stability.js';

const feed = (s: Segmenter, probability: number, ms: number) => {
  const events = [];
  for (let t = 0; t < ms; t += 32) events.push(s.push(new Float32Array(FRAME), probability));
  return events.filter((e) => e.type !== 'none');
};

describe('Segmenter', () => {
  it('cuts one utterance and keeps the moment before it', () => {
    const s = new Segmenter();
    expect(feed(s, 0.01, 3000)).toEqual([]);
    expect(feed(s, 0.9, 1024).map((e) => e.type)).toEqual(['start']);
    const [end] = feed(s, 0.01, 640);
    if (end?.type !== 'end') throw new Error('expected an end');
    // 384 ms lead-in + 1024 ms speech + 480 ms silence
    expect(end.audio.length / 16).toBeGreaterThanOrEqual(1830);
    expect(end.audio.length / 16).toBeLessThan(1980);
    expect(end.silenceMs).toBeCloseTo(480, -1);
  });

  it('does not end on a short breath', () => {
    const s = new Segmenter();
    feed(s, 0.9, 1000);
    expect(feed(s, 0.01, 300)).toEqual([]);
    expect(s.active).toBe(true);
  });

  it('ignores a click', () => {
    const s = new Segmenter();
    feed(s, 0.9, 64);
    expect(feed(s, 0.01, 640).map((e) => e.type)).toEqual(['discard']);
  });

  it('cuts someone who never pauses', () => {
    const s = new Segmenter();
    expect(feed(s, 0.9, 40_000).filter((e) => e.type === 'end')).toHaveLength(2);
  });

  it('accepts a shorter pause once an utterance is long', () => {
    const s = new Segmenter();
    feed(s, 0.9, 9_500);
    expect(feed(s, 0.01, 200).map((e) => e.type)).toEqual(['end']);
  });
});

describe('stability', () => {
  it('settles words two transcripts agree on, ignoring case and punctuation', () => {
    expect(agree('I think we should shop', 'I think, we should ship it')).toBe(4);
    expect(agree('', 'Hello')).toBe(0);
  });
  it('hides the unsettled tail, but never a settled word', () => {
    expect(maskTail('one two three four', 0)).toBe('one two');
    expect(maskTail('one two three four', 4)).toBe('one two three four');
    expect(maskTail('one', 0)).toBe('');
  });
  it('drops noise labels and loops, keeps real repetition', () => {
    expect(clean('[Music]')).toBe('');
    expect(clean('(applause) Thank you')).toBe('Thank you');
    expect(clean('you you you you you you you you you')).toBe('');
    expect(clean('no no no, that is fine')).toBe('no no no, that is fine');
    expect(clean('کیا آپ مجھے سن سکتے ہیں؟')).toBe('کیا آپ مجھے سن سکتے ہیں؟');
  });
});

describe('route', () => {
  it('goes through English when neither side is English', () => {
    expect(route('es', 'ur')).toEqual(['es-en', 'en-ur']);
    expect(route('en', 'fr')).toEqual(['en-fr']);
    expect(route('de', 'de')).toEqual([]);
  });
});

it('starts the next utterance with the pause that ended the last one', () => {
  const s = new Segmenter();
  const frame = (v: number) => new Float32Array(FRAME).fill(v);
  for (let i = 0; i < 20; i++) s.push(frame(1), 0.9);
  let ended = false;
  while (!ended) ended = s.push(frame(2), 0.1).type === 'end';
  s.push(frame(3), 0.9);
  const audio = s.audio();
  expect(audio[0]).toBe(2);
  expect(audio.at(-1)).toBe(3);
  expect(audio.length / FRAME).toBe(1 + Math.ceil(s.options.leadInMs / 32));
});
