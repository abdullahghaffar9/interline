import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import type { Lang } from './languages.js';
import type { FromSpeech, ToSpeech, VoiceFrame } from './protocol.js';
import { SAMPLE_RATE, Segmenter } from './segmenter.js';
import { agree, clean } from './stability.js';

/** New audio needed before the current utterance is transcribed again. */
const PARTIAL_EVERY_MS = 500;
/** After this much quiet, bet that the person has finished and start on the final text early. */
const BET_AFTER_MS = 160;

const send = (m: FromSpeech) => postMessage(m);

let asr: AutomaticSpeechRecognitionPipeline | undefined;
let lang: Lang = 'en';

const segmenter = new Segmenter();

/** Finished utterances always get transcribed, in order. Partials only run when nothing else is waiting. */
const finals: { id: string; audio: Float32Array; endedAt: number; lang: Lang; spoken: number }[] = [];
let transcribing = false;
let current = '';
let previousPartial = '';
let partialAtMs = 0;
/** The last transcription that started during a pause, and how much had been said by then. */
let bet: { id: string; spoken: number; text: string } | undefined;
let count = 0;
const session = crypto.randomUUID().slice(0, 8);

async function transcribe(audio: Float32Array, language: Lang): Promise<string> {
  const seconds = audio.length / SAMPLE_RATE;
  const out = await asr!(audio, {
    language,
    task: 'transcribe',
    // Nobody speaks faster than this. The cap stops a confused model from running for seconds.
    max_new_tokens: Math.min(400, Math.ceil(seconds * (language === 'ur' ? 22 : 9)) + 12),
  });
  return clean((Array.isArray(out) ? out[0]! : out).text);
}

async function work(): Promise<void> {
  if (transcribing || !asr) return;
  transcribing = true;
  try {
    for (;;) {
      const done = finals.shift();
      if (done) {
        // The bet paid off if nothing more was said after it was placed.
        const text = bet?.id === done.id && bet.spoken === done.spoken ? bet.text : await transcribe(done.audio, done.lang);
        if (!text) send({ type: 'dropped', id: done.id });
        else send({ type: 'heard', heard: { id: done.id, lang: done.lang, text, settled: text.split(/\s+/).length, final: true, delayMs: performance.now() - done.endedAt } });
        continue;
      }
      if (!segmenter.active) break;
      const { spoken } = segmenter;
      const quiet = segmenter.quietMs >= BET_AFTER_MS;
      if (quiet ? bet?.id === current && bet.spoken === spoken : segmenter.durationMs - partialAtMs < PARTIAL_EVERY_MS) break;
      partialAtMs = segmenter.durationMs;
      const id = current;
      const startedAt = performance.now();
      const text = await transcribe(segmenter.audio(), lang);
      if (quiet) bet = { id, spoken, text };
      // The utterance may have ended while this ran. Its final text is next in line.
      if (id !== current || !text) continue;
      send({ type: 'heard', heard: { id, lang, text, settled: agree(previousPartial, text), final: false, delayMs: performance.now() - startedAt } });
      previousPartial = text;
    }
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  } finally {
    transcribing = false;
  }
}

function hear({ frame, probability }: VoiceFrame): void {
  if (!asr) return; // Nothing can be written down until the model is ready.
  const event = segmenter.push(frame, probability);
  if (event.type === 'start') {
    current = `${session}-${count++}`;
    previousPartial = '';
    partialAtMs = 0;
    send({ type: 'speaking', on: true });
  } else if (event.type === 'end' || event.type === 'discard') {
    send({ type: 'speaking', on: false });
    if (event.type === 'end') finals.push({ id: current, audio: event.audio, endedAt: performance.now() - event.silenceMs, lang, spoken: event.speechFrames });
    else send({ type: 'dropped', id: current });
    current = '';
  }
  void work();
}

onmessage = async ({ data }: MessageEvent<ToSpeech>) => {
  if (data.type === 'lang') {
    lang = data.lang;
    return;
  }
  try {
    data.voice.onmessage = (e: MessageEvent<VoiceFrame>) => hear(e.data);
    lang = data.lang;
    const files = new Map<string, [number, number]>();
    const speech = await pipeline('automatic-speech-recognition', data.model.repo, {
      device: data.engine,
      dtype: data.model.dtype as never,
      progress_callback: (p) => {
        if (p.status !== 'progress') return;
        files.set(p.file, [p.loaded, p.total]);
        let loaded = 0;
        for (const [l] of files.values()) loaded += l;
        send({ type: 'progress', loaded, total: Math.max(data.model.megabytes * 1e6, loaded) });
      },
    });
    // The first run compiles GPU programs. Do it now, not on the first sentence.
    await speech(new Float32Array(SAMPLE_RATE), { language: lang, max_new_tokens: 4 });
    asr = speech as AutomaticSpeechRecognitionPipeline;
    send({ type: 'ready' });
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
