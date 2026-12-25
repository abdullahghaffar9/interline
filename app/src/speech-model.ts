import type { Engine, Lang, SpeechModel } from 'live-captions';

const SMALL: SpeechModel = { repo: 'onnx-community/whisper-base', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, megabytes: 206 };
const LARGE: SpeechModel = { repo: 'onnx-community/whisper-large-v3-turbo', dtype: { encoder_model: 'q4f16', decoder_model_merged: 'q4f16' }, megabytes: 564 };
const NO_GPU: SpeechModel = { repo: 'onnx-community/whisper-base', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, megabytes: 77 };

/**
 * On whole recordings the small model gets 10 to 12% of words wrong in English, Spanish and German, but 22% in French
 * and 55% in Urdu. Those two get the large model: slower and a bigger download, but usable.
 */
export function speechModel(engine: Engine, lang: Lang): SpeechModel {
  if (engine === 'wasm') return NO_GPU;
  return lang === 'fr' || lang === 'ur' ? LARGE : SMALL;
}
