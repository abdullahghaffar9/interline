import engineUrl from '../vendor/bergamot-translator.wasm?url';
import { route, type Lang } from './languages.js';
import type { FromTranslate, ToTranslate } from './protocol.js';
import { TRANSLATION_MODELS } from './translation-models.js';

export type Progress = (loaded: number, total: number) => void;

const CACHE = 'live-captions-v1';

/** Downloads a gzipped file once, then serves it from the browser's own cache. */
async function download(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => undefined); // Private windows can refuse storage.
  let response = await cache?.match(url);
  if (!response) {
    response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`Could not download a translation file (${response.status}).`);
    // A failed save only means downloading again next time.
    await cache?.put(url, response.clone()).catch(() => {});
  }
  const count = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      onBytes(chunk.byteLength);
      controller.enqueue(chunk);
    },
  });
  const unzip = new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
  return new Response(response.body!.pipeThrough(unzip).pipeThrough(count)).arrayBuffer();
}

class Direction {
  private worker = new Worker(new URL('./translate.worker.ts', import.meta.url), { type: 'module' });
  private waiting = new Map<number, { resolve: (r: { text: string; ms: number }) => void; reject: (e: Error) => void }>();
  private next = 0;
  readonly ready: Promise<void>;

  constructor(pair: string, base: string, onProgress: Progress) {
    this.ready = this.load(pair, base, onProgress);
  }

  private async load(pair: string, base: string, onProgress: Progress): Promise<void> {
    const paths = TRANSLATION_MODELS[pair];
    if (!paths) throw new Error(`No translation model for ${pair}.`);
    let loaded = 0;
    const bytes = (n: number) => onProgress((loaded += n), paths.bytes);
    const [engine, model, lex, vocab] = await Promise.all([
      fetch(engineUrl).then((r) => r.arrayBuffer()),
      download(base + paths.model, bytes),
      download(base + paths.lex, bytes),
      download(base + paths.vocab, bytes),
    ]);
    await new Promise<void>((resolve, reject) => {
      this.worker.onerror = (e) => reject(new Error(e.message || 'The translation engine stopped.'));
      this.worker.onmessage = ({ data }: MessageEvent<FromTranslate>) => {
        if (data.type === 'ready') return resolve();
        const id = data.id;
        const waiter = id === undefined ? undefined : this.waiting.get(id);
        if (id !== undefined) this.waiting.delete(id);
        if (data.type === 'translated') waiter?.resolve(data);
        else {
          waiter?.reject(new Error(data.message));
          reject(new Error(data.message));
        }
      };
      this.worker.postMessage(
        { type: 'load', pair, engine, files: { model, lex, vocab } } satisfies ToTranslate,
        [engine, model, lex, vocab],
      );
    });
  }

  async translate(text: string): Promise<{ text: string; ms: number }> {
    await this.ready;
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ type: 'translate', id, text } satisfies ToTranslate);
    });
  }

  stop(): void {
    this.worker.terminate();
  }
}

export class Translator {
  private directions = new Map<string, Direction>();

  /** `base` is where the model files are served from. It must allow requests from your page. */
  constructor(private readonly base: string) {}

  /** Loads what is needed to go from one language to another. Safe to call again. */
  async prepare(from: Lang, to: Lang, onProgress: Progress = () => {}): Promise<void> {
    const steps = route(from, to);
    const parts = new Map<string, [number, number]>(steps.map((s) => [s, [0, TRANSLATION_MODELS[s]?.bytes ?? 0]]));
    await Promise.all(
      steps.map((step) => {
        let d = this.directions.get(step);
        if (!d) {
          d = new Direction(step, this.base, (loaded, total) => {
            parts.set(step, [loaded, total]);
            const all = [...parts.values()];
            onProgress(all.reduce((s, p) => s + p[0], 0), all.reduce((s, p) => s + p[1], 0));
          });
          this.directions.set(step, d);
          d.ready.catch(() => {
            d!.stop();
            this.directions.delete(step); // So trying again really tries again.
          });
        }
        return d.ready;
      }),
    );
  }

  async translate(text: string, from: Lang, to: Lang): Promise<{ text: string; ms: number }> {
    await this.prepare(from, to);
    let ms = 0;
    for (const step of route(from, to)) {
      const out = await this.directions.get(step)!.translate(text);
      text = out.text;
      ms += out.ms;
    }
    return { text, ms };
  }

  stop(): void {
    for (const d of this.directions.values()) d.stop();
    this.directions.clear();
  }
}
