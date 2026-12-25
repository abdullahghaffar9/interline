import { LANGUAGES, type Lang } from 'live-captions';
import { useState } from 'react';
import results from '../results.json';
import { go } from '../main.js';
import { LanguagePicker, saved } from '../parts/common.js';
import { Sample } from '../parts/sample.js';

const CODE = 'https://github.com/abdullahghaffar9/interline';

const newRoom = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'; // Nothing that looks like something else when read aloud.
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => letters[n % letters.length]).join('');
};

export function Home({ missing }: { missing: boolean }) {
  const [lang, setLang] = useState<Lang>(saved.lang);
  const pick = (l: Lang) => {
    setLang(l);
    saved.set(saved.name(), l);
  };
  return (
    <main className="home">
      <nav>
        <a href="/" className="brand" onClick={(e) => { e.preventDefault(); go('/'); }}>Interline</a>
        <a href="#measured">How well it works</a>
        <a href={CODE}>Code on GitHub</a>
      </nav>
      {missing && <p className="status bad">There is no page at this address. Check the link, or start a new call here.</p>}
      <section className="hero">
        <h1>You speak yours. They read theirs.</h1>
        <div>
          <p>A video call for two people who don’t share a language. Send a link, talk normally, and each of you reads the other as they speak. No account, nothing to install.</p>
          <div className="row">
            <LanguagePicker label="I speak" value={lang} onChange={pick} />
            <button className="button primary" onClick={() => go(`/c/${newRoom()}`)}>Start a call</button>
            <button className="button" onClick={() => go('/solo')}>Try it alone</button>
          </div>
        </div>
      </section>

      <Sample />

      <section className="measured-section" id="measured">
        <h2>How well it works</h2>
        <p>
          Tested on {results.clips} recordings of real people from Google’s FLEURS set, on a laptop with an {results.gpu} graphics card, in Chrome.
          They were played at normal speed and loudness. A word counts as wrong if it is missing, extra or different. The wait runs from the end of the speech to the finished translation.
        </p>
        <table>
          <thead><tr><th>Speaking</th><th>Words wrong</th><th>Wait for the translation</th></tr></thead>
          <tbody>
            {results.languages.map((r) => (
              <tr key={r.lang}>
                <th>{LANGUAGES[r.lang as Lang].name}</th>
                <td><span className="meter" style={{ inlineSize: `${r.wer}%` }} />{r.wer}%</td>
                <td>{(r.medianMs / 1000).toFixed(1)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{results.note}</p>
      </section>

      <section className="path">
        <h2>Where your voice goes</h2>
        <p>To the person you’re calling, and nowhere else. Your own device turns your speech into text, and theirs translates it. Picture and sound go straight from one browser to the other. If a network blocks that, only the captions pass through the server, and they are not stored.</p>
        <p>On first use your browser downloads the language models and keeps them. After that the speech and translation parts work without a server.</p>
        <h3>What it can’t do</h3>
        <ul>
          <li>Calls are for two people.</li>
          <li>Some office and phone networks block direct video. You still get captions there, but no picture.</li>
          <li>It works best in Chrome or Edge on a computer. Phones are slower, because most of them have to do the work without the graphics chip.</li>
          <li>It makes mistakes with names, noise and strong accents. Don’t rely on it for medical or legal conversations.</li>
        </ul>
      </section>

      <footer className="foot">
        <p>Built by <a href="https://abdullahghaffar.vercel.app">Abdullah Ghaffar</a>. Speech by OpenAI’s Whisper, translation by Mozilla’s Firefox models, both running on your device.</p>
      </footer>
    </main>
  );
}
