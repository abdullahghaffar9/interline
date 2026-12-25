/**
 * A real call between two browsers, each hearing recorded speech as its microphone.
 * Usage: node e2e/run.mjs [address] [english.wav] [spanish.wav]
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [base = 'http://127.0.0.1:8787', english = 'e2e/audio/english.wav', spanish = 'e2e/audio/spanish.wav'] = process.argv.slice(2);
mkdirSync('e2e/out', { recursive: true });
const extra = process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split('|') : [];
const errors = [];
const started = Date.now();
const say = (...x) => console.log(((Date.now() - started) / 1000).toFixed(1).padStart(6), ...x);

async function person(name, lang, wav) {
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--enable-unsafe-webgpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${resolve(wav)}`, ...extra],
  });
  const context = await browser.newContext({ viewport: { width: 1360, height: 800 }, ignoreHTTPSErrors: true });
  if (process.env.MODEL_CACHE) await (await import(process.env.MODEL_CACHE)).moz(context);
  await context.addInitScript(([n, l]) => { localStorage.setItem('interline-name', n); localStorage.setItem('interline-lang', l); }, [name, lang]);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  people.push({ name, page });
  return { browser, context, page, name };
}

const people = [];
process.on('uncaughtException', async (e) => {
  console.error(e.message);
  for (const { name, page } of people) console.error(`\n${name} saw:`, await page.evaluate(() => ['.statuses', '.transcript .scroll'].map((q) => document.querySelector(q)?.innerText.replace(/\n+/g, ' | ') || `(nothing in ${q})`)).catch(String));
  console.error('\nConsole errors:', errors);
  process.exit(1);
});

const sam = await person('Sam', 'en', english);
const carmen = await person('Carmen', 'es', spanish);

await sam.page.goto(base);
await sam.page.waitForTimeout(3500);
await sam.page.screenshot({ path: 'e2e/out/home.png', fullPage: true });
await sam.page.click('text=Start a call');
await sam.page.click('text=Join the call');
await sam.page.waitForSelector('.link');
const link = await sam.page.inputValue('.link');
say('ok  Sam opened a room and got a link');
await sam.page.screenshot({ path: 'e2e/out/invite.png' });

await carmen.page.goto(link);
await carmen.page.screenshot({ path: 'e2e/out/setup.png' });
await carmen.page.click('text=Join the call');
for (const p of [sam, carmen]) await p.page.waitForFunction(() => {
  const v = document.querySelector('.picture > video');
  return v && v.videoWidth > 0 && v.currentTime > 0.3;
}, undefined, { timeout: 20_000 });
say('ok  both see each other’s video');
assert.match(await sam.page.innerText('.nameplate'), /Carmen, speaking Spanish/);

for (const p of [sam, carmen]) await p.page.waitForFunction(() => !document.querySelector('.statuses .status'), undefined, { timeout: 240_000 });
say('ok  speech and translation ready on both sides');

const translated = (p) => p.page.waitForFunction(() => {
  const done = [...document.querySelectorAll('.transcript article.theirs')].filter((a) => a.querySelector('h3 span') && a.querySelector('.target'));
  return done.length >= 2 && done.map((a) => a.innerText);
}, undefined, { timeout: 150_000 }).then((h) => h.jsonValue()); // Slow machines without a graphics chip need this long.
const [forSam, forCarmen] = await Promise.all([translated(sam), translated(carmen)]);
say('ok  each reads the other in their own language');
console.log('\nSam reads:\n' + forSam.join('\n') + '\n\nCarmen reads:\n' + forCarmen.join('\n') + '\n');
await sam.page.waitForSelector('.subtitle .target', { timeout: 30_000 });
await sam.page.screenshot({ path: 'e2e/out/call-sam.png' });
await carmen.page.waitForSelector('.subtitle .target', { timeout: 30_000 });
await carmen.page.screenshot({ path: 'e2e/out/call-carmen.png' });

const late = await person('Lee', 'fr', english);
await late.page.goto(link);
await late.page.click('text=Join the call');
await late.page.waitForSelector('text=already has two people');
await late.browser.close();
say('ok  a third person is told the call is full');

await carmen.page.click('.controls >> text=Mute');
await sam.page.waitForSelector('.nameplate:has-text("muted")');
say('ok  muting shows on the other side');

await carmen.page.reload();
await carmen.page.click('text=Join the call');
await sam.page.waitForFunction(() => /Carmen/.test(document.querySelector('.nameplate')?.textContent ?? '') && document.querySelector('.picture > video')?.videoWidth > 0, undefined, { timeout: 20_000 });
say('ok  Carmen refreshed the page and got back in');

await carmen.page.click('.controls >> text=Leave');
await sam.page.waitForSelector('.link', { timeout: 10_000 });
say('ok  Sam is told when Carmen leaves');

assert.deepEqual(errors, []);
say('All passed, with no errors in the console.');
await Promise.all([sam.browser.close(), carmen.browser.close()]);
process.exit();
