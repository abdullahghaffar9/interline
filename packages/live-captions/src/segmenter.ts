/** Turns a stream of speech probabilities into utterances. Pure logic, so it can be tested without a microphone. */

export const SAMPLE_RATE = 16_000;
export const FRAME = 512; // Silero works on 32 ms frames at 16 kHz.
const FRAME_MS = (FRAME / SAMPLE_RATE) * 1000;

export interface SegmenterOptions {
  startAbove: number;
  stopBelow: number;
  /** Silence that ends an utterance. */
  silenceMs: number;
  /** Audio kept from before speech was detected, so first sounds are not clipped. */
  leadInMs: number;
  minSpeechMs: number;
  /** After this long, any short dip ends the utterance, so captions keep flowing for people who never pause. */
  softLimitMs: number;
  hardLimitMs: number;
}

export const DEFAULTS: SegmenterOptions = {
  startAbove: 0.5,
  stopBelow: 0.35,
  silenceMs: 480,
  leadInMs: 384,
  minSpeechMs: 250,
  softLimitMs: 9_000,
  hardLimitMs: 18_000,
};

export type SegmentEvent =
  | { type: 'none' }
  | { type: 'start' }
  /** `silenceMs` says how long ago the person actually stopped, so delay can be measured honestly. */
  | { type: 'end'; audio: Float32Array; silenceMs: number; speechFrames: number }
  /** Too short to be speech: a cough, a click, a key press. */
  | { type: 'discard' };

export class Segmenter {
  readonly options: SegmenterOptions;
  private frames: Float32Array[] = [];
  private speaking = false;
  private quietFrames = 0;
  private speechFrames = 0;

  constructor(options: Partial<SegmenterOptions> = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  get active(): boolean {
    return this.speaking;
  }

  /** How long it has been quiet, within the current utterance. */
  get quietMs(): number {
    return this.quietFrames * FRAME_MS;
  }

  /** Frames with speech so far. If this has not changed, nothing new was said. */
  get spoken(): number {
    return this.speechFrames;
  }

  get durationMs(): number {
    return this.frames.length * FRAME_MS;
  }

  push(frame: Float32Array, probability: number): SegmentEvent {
    const o = this.options;
    this.frames.push(frame);

    if (!this.speaking) {
      if (probability < o.startAbove) {
        const keep = Math.ceil(o.leadInMs / FRAME_MS);
        if (this.frames.length > keep) this.frames.splice(0, this.frames.length - keep);
        return { type: 'none' };
      }
      this.speaking = true;
      this.quietFrames = 0;
      this.speechFrames = 1;
      return { type: 'start' };
    }

    if (probability < o.stopBelow) this.quietFrames++;
    else {
      this.quietFrames = 0;
      this.speechFrames++;
    }

    const quietMs = this.quietFrames * FRAME_MS;
    const needed = this.durationMs > o.softLimitMs ? o.silenceMs / 3 : o.silenceMs;
    if (quietMs < needed && this.durationMs < o.hardLimitMs) return { type: 'none' };
    return this.finish(quietMs);
  }

  /** Everything heard so far in the current utterance. */
  audio(): Float32Array {
    const out = new Float32Array(this.frames.length * FRAME);
    this.frames.forEach((f, i) => out.set(f, i * FRAME));
    return out;
  }

  private finish(quietMs: number): SegmentEvent {
    const audio = this.audio();
    const { speechFrames } = this;
    const longEnough = speechFrames * FRAME_MS >= this.options.minSpeechMs;
    // The pause that ended this utterance leads into the next one, so its first soft word is not lost.
    this.frames = this.frames.slice(this.frames.length - Math.min(this.quietFrames, Math.ceil(this.options.leadInMs / FRAME_MS)));
    this.speaking = false;
    this.quietFrames = 0;
    this.speechFrames = 0;
    return longEnough ? { type: 'end', audio, silenceMs: quietMs, speechFrames } : { type: 'discard' };
  }
}
