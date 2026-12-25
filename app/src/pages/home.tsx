import { VideoCameraIcon } from '@phosphor-icons/react';
import { LANGUAGES, type Lang } from 'live-captions';
import { useEffect, useState } from 'react';
import { Carmen, Sam } from '../art/scenes.js';
import { go } from '../main.js';
import { Brand, Said } from '../parts/common.js';
import type { Recording } from '../parts/recording.js';
import { Sample, Sentence } from '../parts/sample.js';
import results from '../results.json';

const CODE = 'https://github.com/abdullahghaffar9/interline';

const start = () => {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'; // Nothing that looks like something else when read aloud.
  go(`/c/${Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => letters[n % letters.length]).join('')}`);
};
const Start = () => <button className="button primary big" onClick={start}><VideoCameraIcon weight="fill" /> Start a call</button>;

export function Home({ missing }: { missing: boolean }) {
  const [data, setData] = useState<Recording>();
  useEffect(() => { void fetch('/sample/conversation.json').then((r) => r.json()).then(setData); }, []);

  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <nav>
        <Brand />
        <a href="#timing">How it works</a>
        <a href="#privacy">Privacy</a>
        <a href="#accuracy">Accuracy</a>
        <a href={CODE}>GitHub</a>
      </nav>
      <main className="home" id="main">
        {missing && <p className="status bad missing">There is no page at this address. Check the link, or start a new call here.</p>}
        <section className="hero">
          <h1><span>She speaks Spanish.</span> <span>He reads English.</span></h1>
          <div>
            <p>Interline is a video call with live translated captions. You each talk in your own language and read the other in yours. Send a link and start: no account, nothing to install.</p>
            <div className="row">
              <Start />
              <button className="button big" onClick={() => go('/solo')}>Try it alone</button>
            </div>
          </div>
        </section>

        <Sample data={data} />

        <section className="timing" id="timing">
          <div className="lead">
            <h2>The captions start before the sentence ends</h2>
            <p>Drag across the sound below. Interline writes down what it hears about twice a second and keeps correcting itself. Pale words can still change. The bracket is the wait between the last word and the finished translation.</p>
          </div>
          {data && <Sentence data={data} />}
        </section>

        <section className="privacy" id="privacy">
          <div className="lead">
            <h2>Your voice never goes to a transcription service</h2>
            <p>Most live captions are made on a company’s servers. Here, your own computer turns your speech into text and theirs translates it.</p>
          </div>
          <div className="route">
            <figure className="laptop"><div><Sam open={0} talking={false} /></div><figcaption><b>Carmen’s computer</b>Writes down her Spanish. Translates his English.</figcaption></figure>
            <div className="line"><span>Picture, sound and captions</span></div>
            <figure className="laptop"><div><Carmen open={0} talking={false} /></div><figcaption><b>Sam’s computer</b>Writes down his English. Translates her Spanish.</figcaption></figure>
            <p className="server"><b>Interline’s server</b>Introduces the two browsers, then steps aside. If a network blocks direct calls, the captions pass through it and are not stored.</p>
          </div>
        </section>

        <section className="accuracy" id="accuracy">
          <div className="lead">
            <h2>Five languages, tested on real people</h2>
            <p>{results.clips} recordings from Google’s FLEURS set, played at normal speed on a laptop with an {results.gpu}. A word counts as wrong if it is missing, extra or different.</p>
          </div>
          <table>
            <thead><tr><th>Speaking</th><th>Words wrong</th><th>Wait for the translation</th></tr></thead>
            <tbody>
              {results.languages.map((r) => (
                <tr key={r.lang}>
                  <th><Said lang={r.lang as Lang}>{LANGUAGES[r.lang as Lang].native}</Said>{r.lang !== 'en' && <small>{LANGUAGES[r.lang as Lang].name}</small>}</th>
                  <td><span className="meter"><i style={{ transform: `scaleX(${r.wer / 30})` }} /></span>{r.wer}%</td>
                  <td>{(r.medianMs / 1000).toFixed(1)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">{results.note}</p>
        </section>

        <section className="limits">
          <h2>Know this before you rely on it</h2>
          <ul>
            <li>It makes mistakes with names, noise and strong accents. Don’t use it for medical or legal conversations.</li>
            <li>The first call downloads the language models, 77 to 564 MB depending on your language and computer. They stay in your browser after that.</li>
            <li>Chrome or Edge on a computer works best. Phones are slower.</li>
            <li>A call holds two people. Some office networks block direct video, and there you get captions without a picture.</li>
          </ul>
        </section>
      </main>

      <footer className="foot">
        <h2>Who would you call?</h2>
        <Start />
        <p>Made by <a href="https://abdullahghaffar.vercel.app">Abdullah Ghaffar</a>. Speech recognition by OpenAI’s Whisper and translation by Mozilla’s Firefox models, both running in your browser. <a href={CODE}>Read the code</a>.</p>
      </footer>
    </>
  );
}
