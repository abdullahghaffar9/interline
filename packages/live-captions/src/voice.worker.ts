import { AutoModel, Tensor, env } from '@huggingface/transformers';
import { FRAME, SAMPLE_RATE } from './segmenter.js';
import type { FromVoice, ToVoice } from './protocol.js';

/**
 * Decides, 31 times a second, whether someone is speaking. It has its own worker because the speech runtime does one
 * thing at a time: sharing it would leave us deaf during every transcription.
 */
env.backends.onnx.wasm!.numThreads = 1; // A 2 MB model. More threads only add overhead.

/** Silero expects each frame to start with the end of the one before. Without it, softer voices go unnoticed. */
const CONTEXT = 64;
const input = new Float32Array(CONTEXT + FRAME);

let speech: MessagePort;
let queue: Float32Array[] = [];
let ready = false;
let busy = false;
let state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
const sampleRate = new Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), []);
let model: Awaited<ReturnType<typeof AutoModel.from_pretrained>>;

const send = (m: FromVoice) => postMessage(m);

async function drain(): Promise<void> {
  if (busy || !ready) return;
  busy = true;
  try {
    for (let frame = queue.shift(); frame; frame = queue.shift()) {
      input.copyWithin(0, FRAME);
      input.set(frame, CONTEXT);
      const { stateN, output } = await model({ input: new Tensor('float32', input.slice(), [1, input.length]), sr: sampleRate, state });
      state = stateN;
      speech.postMessage({ frame, probability: output.data[0] }, [frame.buffer]);
    }
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  } finally {
    busy = false;
  }
}

onmessage = async ({ data }: MessageEvent<ToVoice>) => {
  speech = data.speech;
  data.mic.onmessage = (e: MessageEvent<Float32Array>) => {
    queue.push(e.data);
    if (!ready) queue = queue.slice(-16); // Half a second, so a sentence that starts during loading is not clipped.
    else void drain();
  };
  try {
    model = await AutoModel.from_pretrained('onnx-community/silero-vad', { config: { model_type: 'custom' } as never, dtype: 'fp32', device: 'wasm' });
    ready = true;
    send({ type: 'ready' });
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
