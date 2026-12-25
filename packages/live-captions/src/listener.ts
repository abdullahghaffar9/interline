import micUrl from './mic.worklet.js?url';
import type { Lang } from './languages.js';
import type { Engine, FromSpeech, FromVoice, Heard, SpeechModel, ToSpeech, ToVoice } from './protocol.js';

export interface ListenerEvents {
  heard(heard: Heard): void;
  speaking?(on: boolean): void;
  /** An utterance that turned out not to be speech. Remove it if it was shown. */
  dropped?(id: string): void;
  progress?(loaded: number, total: number): void;
  error?(message: string): void;
}

export async function bestEngine(): Promise<Engine> {
  const { gpu } = navigator as { gpu?: { requestAdapter(): Promise<{ info?: { isFallbackAdapter?: boolean } } | null> } };
  const adapter = await gpu?.requestAdapter().catch(() => null);
  // Without a graphics chip some browsers offer an imitation, which is far slower than running on the processor.
  return adapter && !adapter.info?.isFallbackAdapter ? 'webgpu' : 'wasm';
}

/** Listens to a microphone, or any other audio stream, and reports what was said. Audio never leaves the device. */
export class Listener {
  private speech = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' });
  private voice = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
  private frames = new MessageChannel(); // Voice detector to speech recognition.
  private voiceReady: Promise<void> | undefined;
  private context: AudioContext | undefined;
  private source: MediaStreamAudioSourceNode | undefined;
  private node: AudioWorkletNode | undefined;

  constructor(private readonly events: ListenerEvents) {}

  /** Call after `listen`. */
  async load(model: SpeechModel, engine: Engine, lang: Lang): Promise<void> {
    const speechReady = new Promise<void>((resolve, reject) => {
      this.speech.onerror = (e) => reject(new Error(e.message || 'Speech recognition stopped.'));
      this.speech.onmessage = ({ data }: MessageEvent<FromSpeech>) => {
        switch (data.type) {
          case 'ready': return resolve();
          case 'progress': return this.events.progress?.(data.loaded, data.total);
          case 'heard': return this.events.heard(data.heard);
          case 'speaking': return this.events.speaking?.(data.on);
          case 'dropped': return this.events.dropped?.(data.id);
          case 'error':
            reject(new Error(data.message));
            return this.events.error?.(data.message);
        }
      };
      this.post({ type: 'load', model, engine, lang, voice: this.frames.port2 }, [this.frames.port2]);
    });
    await Promise.all([speechReady, this.voiceReady]);
  }

  /** Call from a click: browsers only allow audio to start after one. */
  async listen(stream: MediaStream): Promise<void> {
    if (!this.context) {
      // Listening needs no speaker. Without this, Chrome stops the whole audio engine on machines that have none.
      this.context = new AudioContext({ sinkId: { type: 'none' } } as AudioContextOptions);
      await this.context.audioWorklet.addModule(micUrl);
      this.node = new AudioWorkletNode(this.context, 'interline-mic', { numberOfOutputs: 0 });
      const { port1, port2 } = new MessageChannel();
      this.voiceReady = new Promise((resolve, reject) => {
        this.voice.onerror = (e) => reject(new Error(e.message || 'Voice detection stopped.'));
        this.voice.onmessage = ({ data }: MessageEvent<FromVoice>) => {
          if (data.type === 'ready') return resolve();
          reject(new Error(data.message));
          this.events.error?.(data.message);
        };
      });
      this.voiceReady.catch(() => {}); // Reported by load().
      this.voice.postMessage({ mic: port1, speech: this.frames.port1 } satisfies ToVoice, [port1, this.frames.port1]);
      this.node.port.postMessage(port2, [port2]);
    }
    this.source?.disconnect();
    this.source = this.context.createMediaStreamSource(stream);
    this.source.connect(this.node!);
    await this.context.resume();
  }

  setLanguage(lang: Lang): void {
    this.post({ type: 'lang', lang });
  }

  stop(): void {
    this.speech.terminate();
    this.voice.terminate();
    void this.context?.close();
  }

  private post(message: ToSpeech, transfer: Transferable[] = []): void {
    this.speech.postMessage(message, transfer);
  }
}
