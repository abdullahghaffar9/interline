# Interline

Video calls for two people who don't share a language. Each person speaks their own and reads the other in theirs, while they are still talking.

**[Open it](https://interline.abdullahghaffar.workers.dev)** or [try it alone](https://interline.abdullahghaffar.workers.dev/solo) with your own camera. No account, nothing to install.

![The front page, replaying a recorded conversation between an English and a Spanish speaker](docs/front.png)

Speech recognition and translation run in the browser, on your own graphics chip. No audio is sent to a server and no paid service is involved.

## How well it works

Measured by playing recordings of real people ([FLEURS](https://huggingface.co/datasets/google/fleurs)) into the app at normal speed and loudness (many are almost silent as recorded, and a browser turns a quiet microphone up), on a laptop with an RTX 4050, in Chrome.

| Spoken language | Words wrong | Typical delay |
|---|---|---|
| English | 12.3% | 1.0 s |
| Spanish | 16.8% | 1.0 s |
| German | 18.4% | 0.8 s |
| French | 5.6% | 2.2 s |
| Urdu | 24.7% | 3.2 s |

"Words wrong" is word error rate: missing, extra and different words divided by the words actually said. It is strict: "4" for "four" counts as wrong. "Delay" runs from the moment the person stops talking to the finished translation being ready, not counting the trip across the network. 80 recordings, 16 per language, is a small test, so treat the numbers as a guide.

## How it works

```
 your browser                                                   their browser
 ────────────                                                   ─────────────
 microphone ─► is anyone speaking? ─► speech to text ─► text ─► translation ─► captions
               Silero, own worker     Whisper, WebGPU     │     Bergamot, own worker
                                                          │
 camera, sound ───────────── WebRTC, browser to browser ──┴───► video, sound

                  Cloudflare Durable Object: introduces the two browsers,
                  carries captions if a network blocks the direct connection
```

The parts that took the most thought:

- **Captions that appear early but don't flicker.** The current sentence is transcribed again about every half second. A word is settled once two transcriptions in a row agree on it ([`stability.ts`](packages/live-captions/src/stability.ts)). The last two unsettled words are kept from the translator, because one changed word at the end can reorder a whole translated sentence.
- **Betting on silence.** Waiting to be sure someone has finished costs half a second. After 160 ms of quiet the engine starts on the final text anyway, and throws the work away if the person carries on ([`speech.worker.ts`](packages/live-captions/src/speech.worker.ts)).
- **Listening while thinking.** The speech runtime does one thing at a time, so voice detection has its own worker. Sharing one would leave the app deaf during every transcription.
- **The listener translates.** Only the speaker's own words cross the network. Each side turns them into whatever language its reader picked, and can change it mid-call.
- **Calls that recover.** Refreshing the page takes the same seat back. If video cannot connect, captions go through the room instead.

`packages/live-captions` has no dependency on the call or on React. Give it an audio stream and it reports what was said.

## What it can't do

- Two people per call. There is no relay server for video, so some office and phone networks will only get captions.
- Phones mostly fall back to a smaller, slower path. It is built for Chrome or Edge on a computer.
- French and Urdu need a larger speech model (564 MB, downloaded once) to be usable.
- Names, noise and strong accents cause mistakes.

## Run it

    npm install
    npm run build
    npx wrangler dev -c app/wrangler.jsonc --port 8787     # http://127.0.0.1:8787

    npm test                 # logic
    npm run typecheck
    npm run test:e2e         # a real call between two Chrome windows

    npm run dev & node e2e/measure.mjs en <folder>   # the numbers above

It runs on Cloudflare's free plan.

## Credits

Speech: [Whisper](https://github.com/openai/whisper) through [Transformers.js](https://github.com/huggingface/transformers.js), with [Silero VAD](https://github.com/snakers4/silero-vad). Translation: [Mozilla's Firefox models and engine](https://github.com/mozilla/translations) (MPL-2.0). Sample voices: [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). Built with help from Claude Code.

Made by [Abdullah Ghaffar](https://abdullahghaffar.vercel.app). [How I made it](https://abdullahghaffar.vercel.app/interline)

MIT licence, except the files in `packages/live-captions/vendor`, which keep Mozilla's.
