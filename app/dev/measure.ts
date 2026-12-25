/**
 * Development page, not part of the site. Plays recordings into the real caption engine at normal speed and notes
 * what it wrote and when. e2e/measure.mjs drives it.
 */
import { Listener, Translator, bestEngine, maskTail, type Heard, type Lang } from 'live-captions';
import { speechModel } from '../src/speech-model.js';

export interface Step { t: number; heard?: string; settled?: number; final?: boolean; translated?: string; delayMs?: number; id: string }

async function run(clip: ArrayBuffer, tailSeconds: number): Promise<Step[]> {
  const buffer = await context.decodeAudioData(clip);
  const steps: Step[] = [];
  const started = performance.now() + 100;
  const at = () => Math.round(performance.now() - started) / 1000;
  onHeard = async (h) => {
    steps.push({ t: at(), id: h.id, heard: h.text, settled: h.settled, final: h.final });
    const source = h.final ? h.text : maskTail(h.text, h.settled);
    if (!source || from === to) return;
    const out = await translator.translate(source, from, to);
    steps.push({ t: at(), id: h.id, translated: out.text, ...(h.final && { delayMs: h.delayMs + out.ms }) });
  };
  const source = new AudioBufferSourceNode(context, { buffer });
  // A real microphone goes through the browser's automatic gain. Recordings do not, and some are almost silent.
  const peak = Math.max(...Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  source.connect(new GainNode(context, { gain: 0.5 / peak })).connect(destination);
  source.start(context.currentTime + 0.1);
  await new Promise((r) => setTimeout(r, (buffer.duration + tailSeconds) * 1000));
  return steps;
}

let from: Lang = 'en';
let to: Lang = 'es';
let onHeard: (h: Heard) => Promise<void>;
let context: AudioContext;
let destination: MediaStreamAudioDestinationNode;
const translator = new Translator(new URL('/models/', location.href).href);

async function start(f: Lang, t: Lang): Promise<string> {
  [from, to] = [f, t];
  context = new AudioContext({ sinkId: { type: 'none' } } as AudioContextOptions);
  destination = context.createMediaStreamDestination();
  // Silence between clips has to be real silence, not a stopped stream.
  const hush = new ConstantSourceNode(context, { offset: 0 });
  hush.connect(destination);
  hush.start();
  const engine = await bestEngine();
  const listener = new Listener({ heard: (h) => void onHeard(h), error: (m) => console.error(m) });
  await listener.listen(destination.stream);
  await Promise.all([listener.load(speechModel(engine, f), engine, f), translator.prepare(f, t)]);
  return engine;
}

Object.assign(window, { measure: { start, run: async (url: string, tail: number) => run(await (await fetch(url)).arrayBuffer(), tail) } });
