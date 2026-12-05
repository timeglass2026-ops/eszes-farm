// Indítás: Firebase betöltése, majd az adatréteg (core.js) és a felület (app.js).
import * as F from './vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));

const app = document.getElementById('app');
if (!firebaseConfig || !firebaseConfig.apiKey) {
  app.innerHTML = '<div class="login"><img src="icons/cimer.jpg" alt="Eszes Farms"><h1 class="sr">Eszes Farm</h1><div class="card" style="text-align:left;margin-top:24px"><b>Még nincs beállítva az adatbázis</b><div class="muted" style="margin-top:4px">A docs/firebase-config.js fájlba be kell írni a Firebase projekt adatait. Lásd: BEALLITAS.md.</div></div></div>';
} else {
  const fb = F.initializeApp(firebaseConfig);
  const p = new URLSearchParams(location.search);
  const emu = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') && p.has('emu') ? { host: '127.0.0.1', fs: 8080, auth: 'http://127.0.0.1:9099' } : null;
  if (p.has('nopush')) window.__noPush = true;
  await import('./core.js');
  window.EF.setup(F, fb, firebaseConfig, emu);
  if (window.__noPush) window.EF.S.noPush = true;
  await import('./app.js');
}
