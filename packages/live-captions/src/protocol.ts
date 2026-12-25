import type { Lang } from './languages.js';

export type Engine = 'webgpu' | 'wasm';

export interface SpeechModel {
  repo: string;
  dtype: { encoder_model: string; decoder_model_merged: string };
  megabytes: number;
}

export interface Heard {
  /** One id per utterance. Later messages with the same id replace earlier ones. */
  id: string;
  lang: Lang;
  text: string;
  /** Leading words that will not change again. */
  settled: number;
  final: boolean;
  /** Milliseconds between the end of the speech covered here and this text being ready. */
  delayMs: number;
}

/** What the voice detector passes on for every 32 ms of sound. */
export interface VoiceFrame {
  frame: Float32Array;
  probability: number;
}

export interface ToVoice {
  mic: MessagePort;
  speech: MessagePort;
}

export type FromVoice = { type: 'ready' } | { type: 'error'; message: string };

export type ToSpeech =
  | { type: 'load'; model: SpeechModel; engine: Engine; lang: Lang; voice: MessagePort }
  | { type: 'lang'; lang: Lang };

export type FromSpeech =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'speaking'; on: boolean }
  | { type: 'heard'; heard: Heard }
  | { type: 'dropped'; id: string }
  | { type: 'error'; message: string };

export interface TranslationFiles {
  model: ArrayBuffer;
  lex: ArrayBuffer;
  vocab: ArrayBuffer;
}

export type ToTranslate =
  | { type: 'load'; pair: string; engine: ArrayBuffer; files: TranslationFiles }
  | { type: 'translate'; id: number; text: string };

export type FromTranslate =
  | { type: 'ready' }
  | { type: 'translated'; id: number; text: string; ms: number }
  | { type: 'error'; id?: number; message: string };
