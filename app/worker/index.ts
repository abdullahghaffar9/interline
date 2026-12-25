import { TRANSLATION_MODELS } from '../../packages/live-captions/src/translation-models.js';
export { Room } from './room.js';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace;
}

const MODEL_BUCKET = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/';
const MODEL_PATHS = new Set(Object.values(TRANSLATION_MODELS).flatMap((m) => [m.model, m.lex, m.vocab]));

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    const room = /^\/api\/room\/([a-z0-9]{10})$/.exec(url.pathname)?.[1];
    if (room) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      // Other sites must not be able to open rooms from their visitors' browsers.
      const origin = request.headers.get('Origin');
      if (!origin || new URL(origin).host !== url.host) return new Response('Forbidden', { status: 403 });
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
    }

    // Mozilla's bucket does not allow requests from web pages, so the files pass through here. Only listed files do.
    if (url.pathname.startsWith('/models/')) {
      const path = url.pathname.slice('/models/'.length);
      if (request.method !== 'GET' || !MODEL_PATHS.has(path)) return new Response('Not found', { status: 404 });
      const file = await fetch(MODEL_BUCKET + path, { cf: { cacheEverything: true, cacheTtl: 2_592_000 } });
      if (!file.ok) return new Response('The model store is not responding.', { status: 502 });
      return new Response(file.body, {
        headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' },
      });
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
