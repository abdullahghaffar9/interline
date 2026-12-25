/** Plays recordings into the real caption engine at normal speed. Needs `npm run dev` running. */
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright';

const app = process.env.APP ?? 'http://localhost:5173';

/** Returns, for each recording, every caption the engine wrote and the second it wrote it. */
export async function live(from, to, files, tailSeconds = 3) {
  const audio = createServer((req, res) => {
    const file = files[Number(req.url.slice(1))];
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' });
    createReadStream(file).pipe(res);
  });
  await new Promise((done) => audio.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--enable-unsafe-webgpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.CHROME_ARGS?.split('|') ?? [])],
  });
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: !!process.env.CHROME_ARGS });
    if (process.env.MODEL_CACHE) await (await import(process.env.MODEL_CACHE)).moz(context);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
    await page.goto(`${app}/dev/measure.html`);
    await page.waitForFunction(() => window.measure);
    const engine = await page.evaluate(([f, t]) => window.measure.start(f, t), [from, to]);
    if (engine !== 'webgpu') console.warn(`No graphics chip available. Measuring the slower path (${engine}).`);
    const out = [];
    for (let i = 0; i < files.length; i++)
      out.push(await page.evaluate(([url, tail]) => window.measure.run(url, tail), [`http://127.0.0.1:${audio.address().port}/${i}`, tailSeconds]));
    return out;
  } finally {
    await browser.close();
    audio.close();
  }
}
