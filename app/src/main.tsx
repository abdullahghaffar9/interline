import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/mona-sans/wdth.css';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import '@fontsource/noto-nastaliq-urdu/arabic-600.css';
import './style.css';
import { CallPage } from './pages/call.js';
import { Home } from './pages/home.js';
import { Solo } from './pages/solo.js';

export function go(path: string): void {
  history.pushState(null, '', path);
  dispatchEvent(new PopStateEvent('popstate'));
  scrollTo(0, 0);
}

function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener('popstate', update);
    return () => removeEventListener('popstate', update);
  }, []);

  const room = /^\/c\/([a-z0-9]{10})\/?$/.exec(path)?.[1];
  if (room) return <CallPage key={room} room={room} />;
  if (path === '/solo') return <Solo />;
  return <Home missing={path !== '/'} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
