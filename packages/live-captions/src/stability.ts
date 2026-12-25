/**
 * Live transcripts change their mind. These helpers decide which words are safe to show.
 *
 * `agree` is the "local agreement" rule: a word is settled once two transcriptions in a row produce it.
 * `maskTail` hides the last few unsettled words from the translator, because one changed word at the end
 * can reorder a whole translated sentence and make it flicker.
 */

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);
const key = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

/** How many leading words of `next` were already there in `previous`. */
export function agree(previous: string, next: string): number {
  const a = words(previous);
  const b = words(next);
  let n = 0;
  while (n < a.length && n < b.length && key(a[n]!) === key(b[n]!)) n++;
  return n;
}

export function maskTail(text: string, settledWords: number, hide = 2): string {
  const w = words(text);
  return w.slice(0, Math.max(settledWords, w.length - hide)).join(' ');
}

/** Whisper loops on unclear audio ("you you you you"). Returns true when the text is one short phrase repeated. */
export function isLoop(text: string): boolean {
  const w = words(text).map(key);
  if (w.length < 8) return false;
  for (let size = 1; size <= 4; size++) {
    let repeats = 0;
    for (let i = size; i < w.length; i++) if (w[i] === w[i - size]) repeats++;
    if (repeats / (w.length - size) > 0.8) return true;
  }
  return false;
}

/** Things Whisper writes when it hears music, noise or nothing: "[Music]", "(applause)", "♪". */
export function clean(text: string): string {
  const t = text.replace(/[[(（【][^\])）】]*[\])）】]/g, ' ').replace(/[♪♫*]/g, ' ').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(t) && !isLoop(t) ? t : '';
}
