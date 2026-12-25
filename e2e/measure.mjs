/**
 * Word error rate and delay of the live engine.
 * Usage: node e2e/measure.mjs <language> <folder> [clips]
 * The folder holds FLEURS audio (huggingface.co/datasets/google/fleurs) and its transcript as transcripts.tsv.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { live } from './live.mjs';

const [lang, folder, clips = '16'] = process.argv.slice(2);
if (!folder) throw new Error('Usage: node e2e/measure.mjs <language> <folder> [clips]');

const words = (s) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
/** The fewest words to add, remove or change to turn one text into the other. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, word] of a.entries()) {
    const next = [i + 1];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (word === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row.at(-1);
}

const seen = new Set(); // Several people read each sentence. One is enough.
const rows = readFileSync(join(folder, 'transcripts.tsv'), 'utf8').split('\n').map((line) => line.split('\t'))
  .filter(([id, file]) => file && !seen.has(id) && existsSync(join(folder, file)) && seen.add(id)).slice(0, Number(clips));

const runs = await live(lang, lang === 'en' ? 'es' : 'en', rows.map((r) => join(folder, r[1])), lang === 'ur' || lang === 'fr' ? 5 : 3);
let wrong = 0;
let total = 0;
const delays = [];
runs.forEach((steps, i) => {
  const said = words(rows[i][3]);
  const heard = words(steps.filter((s) => s.heard !== undefined && s.final).map((s) => s.heard).join(' '));
  wrong += distance(said, heard);
  total += said.length;
  delays.push(...steps.filter((s) => s.delayMs).map((s) => s.delayMs));
});
delays.sort((a, b) => a - b);
console.log({ lang, clips: rows.length, words: total, wer: Number(((100 * wrong) / total).toFixed(1)), medianMs: Math.round(delays[delays.length >> 1]) });
process.exit();
