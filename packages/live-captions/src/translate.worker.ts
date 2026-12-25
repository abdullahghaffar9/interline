/// <reference lib="webworker" />
import { loadBergamot } from '../vendor/bergamot-translator.js';
import type { FromTranslate, ToTranslate } from './protocol.js';

/**
 * One worker per direction. The page downloads every file first and hands it over: when this worker did its own
 * downloading while the engine was already running, Chrome killed the tab.
 */
const send = (m: FromTranslate) => postMessage(m);

// The same settings Firefox uses.
const CONFIG = Object.entries({
  'beam-size': 1, normalize: '1.0', 'word-penalty': 0, 'max-length-break': 128, 'mini-batch-words': 1024,
  workspace: 128, 'max-length-factor': '2.0', 'skip-cost': true, 'cpu-threads': 0, quiet: true,
  'quiet-translation': true, 'gemm-precision': 'int8shiftAlphaAll', alignment: 'soft',
}).map(([k, v]) => `            ${k}: ${v}\n`).join('');

// The engine can fail inside promises nobody is waiting on. Without this, that looks like loading forever.
self.addEventListener('unhandledrejection', (e) => send({ type: 'error', message: String(e.reason) }));

let run: ((text: string) => string) | undefined;

async function start(data: Extract<ToTranslate, { type: 'load' }>): Promise<void> {
  const box = await new Promise<{ engine: any }>((resolve, reject) => {
    const engine = loadBergamot({
      INITIAL_MEMORY: 41_943_040,
      print: () => {},
      onAbort: () => reject(new Error('The translation engine could not start.')),
      onRuntimeInitialized: async () => {
        await Promise.resolve();
        resolve({ engine }); // Boxed: the engine object must not be mistaken for a promise.
      },
      wasmBinary: data.engine,
    });
  });
  const { engine } = box;
  const memory = (file: ArrayBuffer, align: number) => {
    const m = new engine.AlignedMemory(file.byteLength, align);
    m.getByteArrayView().set(new Uint8Array(file));
    return m;
  };
  const model = memory(data.files.model, 256);
  const lex = memory(data.files.lex, 64);
  const vocabs = new engine.AlignedMemoryList();
  vocabs.push_back(memory(data.files.vocab, 64));
  const [from, to] = data.pair.split('-');
  const translator = new engine.TranslationModel(from, to, `\n${CONFIG}            `, model, lex, vocabs, null);
  const service = new engine.BlockingService({ cacheSize: 0 });

  run = (text) => {
    const input = new engine.VectorString();
    const options = new engine.VectorResponseOptions();
    input.push_back(text);
    options.push_back({ qualityScores: false, alignment: false, html: false });
    const output = service.translate(translator, input, options);
    try {
      return output.get(0).getTranslatedText();
    } finally {
      input.delete();
      options.delete();
      output.delete();
    }
  };
  run('Hello.'); // First run is slow. Take the hit before anyone is talking.
}

onmessage = async ({ data }: MessageEvent<ToTranslate>) => {
  try {
    if (data.type === 'load') {
      await start(data);
      send({ type: 'ready' });
      return;
    }
    const started = performance.now();
    // An empty string crashes the engine.
    const text = data.text.trim() ? run!(data.text) : '';
    send({ type: 'translated', id: data.id, text, ms: performance.now() - started });
  } catch (e) {
    send({ type: 'error', ...(data.type === 'translate' && { id: data.id }), message: e instanceof Error ? e.message : String(e) });
  }
};
