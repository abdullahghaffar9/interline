import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const isolated = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
    // The speech runtime is over Cloudflare's 25 MiB file limit. Transformers.js loads it from a CDN instead, so leave it out.
    plugins: () => [{ name: 'skip-speech-runtime', generateBundle(_: unknown, bundle: Record<string, unknown>) {
      for (const file of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(file)) delete bundle[file];
    } }],
  },
  build: { target: 'es2023' },
  server: {
    headers: isolated,
    proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true }, '/models': 'http://127.0.0.1:8787' },
  },
});
