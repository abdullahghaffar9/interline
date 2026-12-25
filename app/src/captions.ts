import { Listener, Translator, bestEngine, maskTail, type Engine, type Heard, type Lang } from 'live-captions';
import { speechModel } from './speech-model.js';

export interface Line {
  id: string;
  mine: boolean;
  from: Lang;
  to: Lang;
  heard: string;
  settled: number;
  final: boolean;
  translated: string;
  /** From the end of speech to the translation being ready. Only set on finished lines. */
  delayMs?: number;
  at: number;
}

export type Phase = { name: 'off' } | { name: 'loading'; percent: number; megabytes: number } | { name: 'ready' } | { name: 'failed'; message: string };

export interface Snapshot {
  lines: readonly Line[];
  speech: Phase;
  translation: Phase;
  speaking: boolean;
}

const EMPTY: Snapshot = { lines: [], speech: { name: 'off' }, translation: { name: 'off' }, speaking: false };
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Holds every caption in a conversation and keeps their translations up to date. */
export class Captions {
  private state = EMPTY;
  private watchers = new Set<() => void>();
  private listener: Listener | undefined;
  /** What to restart with when the next language needs a different speech model. */
  private listening: { stream: MediaStream; target: () => Lang; engine: Engine; repo: string } | undefined;
  private translator = new Translator(new URL('/models/', location.href).href);
  private busy = new Set<string>();
  private stale = new Set<string>();

  /** Called with this person's own words, so a call can pass them on. */
  onHeard: (heard: Heard) => void = () => {};
  onDropped: (id: string) => void = () => {};

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };
  snapshot = (): Snapshot => this.state;

  async listen(stream: MediaStream, lang: Lang, target: () => Lang): Promise<void> {
    if (this.listener) return;
    const engine = await bestEngine();
    const model = speechModel(engine, lang);
    this.listening = { stream, target, engine, repo: model.repo };
    this.set({ speech: { name: 'loading', percent: 0, megabytes: model.megabytes } });
    const listener = (this.listener = new Listener({
      heard: (heard) => {
        this.show(heard, true, target());
        this.onHeard(heard);
      },
      dropped: (id) => {
        this.drop(id);
        this.onDropped(id);
      },
      speaking: (speaking) => this.set({ speaking }),
      progress: (loaded, total) => this.set({ speech: { name: 'loading', percent: Math.floor((loaded / total) * 100), megabytes: model.megabytes } }),
      error: (message) => console.error('Speech recognition:', message),
    }));
    try {
      // Connect the microphone first: this runs on the person's click, and browsers insist on that.
      await listener.listen(stream);
      await listener.load(model, engine, lang);
      if (this.listener !== listener) return;
      this.set({ speech: { name: 'ready' } });
    } catch (e) {
      if (this.listener !== listener) return; // The person left while it was loading.
      listener.stop();
      this.listener = undefined;
      this.set({ speech: { name: 'failed', message: reason(e) } });
    }
  }

  async prepare(from: Lang, to: Lang): Promise<void> {
    if (from === to) return this.set({ translation: { name: 'ready' } });
    this.set({ translation: { name: 'loading', percent: 0, megabytes: 0 } });
    try {
      await this.translator.prepare(from, to, (loaded, total) =>
        this.set({ translation: { name: 'loading', percent: Math.min(99, Math.floor((loaded / total) * 100)), megabytes: Math.round(total / 1e6) } }),
      );
      this.set({ translation: { name: 'ready' } });
    } catch (e) {
      this.set({ translation: { name: 'failed', message: reason(e) } });
    }
  }

  setLanguage(lang: Lang): void {
    const l = this.listening;
    if (!this.listener || !l || speechModel(l.engine, lang).repo === l.repo) return this.listener?.setLanguage(lang);
    this.listener.stop();
    this.listener = undefined;
    void this.listen(l.stream, lang, l.target);
  }

  show(heard: Heard, mine: boolean, to: Lang): void {
    const old = this.state.lines.find((l) => l.id === heard.id);
    if (old?.final) return; // A late guess must not overwrite the finished sentence.
    const line: Line = {
      id: heard.id, mine, from: heard.lang, to,
      heard: heard.text, settled: heard.settled, final: heard.final,
      translated: heard.lang === to ? heard.text : (old?.translated ?? ''),
      at: old?.at ?? Date.now(),
      ...(heard.final && { delayMs: heard.delayMs }),
    };
    this.set({ lines: old ? this.state.lines.map((l) => (l.id === line.id ? line : l)) : [...this.state.lines, line] });
    if (heard.lang !== to) void this.translate(line.id);
  }

  drop(id: string): void {
    this.set({ lines: this.state.lines.filter((l) => l.id !== id) });
  }

  stop(): void {
    this.listener?.stop();
    this.listener = undefined;
    this.translator.stop();
  }

  /** One translation at a time per line. If the words change meanwhile, go again with the newest ones. */
  private async translate(id: string): Promise<void> {
    if (this.busy.has(id)) return void this.stale.add(id);
    this.busy.add(id);
    try {
      do {
        this.stale.delete(id);
        const line = this.state.lines.find((l) => l.id === id);
        if (!line) return;
        const source = line.final ? line.heard : maskTail(line.heard, line.settled);
        if (!source) continue;
        const out = await this.translator.translate(source, line.from, line.to);
        this.set({
          lines: this.state.lines.map((l) =>
            l.id !== id ? l : { ...l, translated: out.text, ...(line.final && l.delayMs !== undefined && { delayMs: l.delayMs + out.ms }) },
          ),
        });
      } while (this.stale.has(id));
    } catch (e) {
      console.error('Translation:', reason(e));
    } finally {
      this.busy.delete(id);
      this.stale.delete(id);
    }
  }

  private set(change: Partial<Snapshot>): void {
    this.state = { ...this.state, ...change };
    for (const w of this.watchers) w();
  }
}
