// Indítás: Firebase betöltése, majd az adatréteg (core.js) és a felület (app.js).
import * as F from './vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('sw', e));

// Automatikus frissítés: ha új verzió került fel, minden telefon magától újratölt
// (amikor előveszik az appot, vagy félóránként), de gépelés közben nem.
let loadedVer = null, pendingReload = false;
const getVer = () => fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => j && j.v).catch(() => null);
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox'; };
const doReload = () => { if (typing()) { pendingReload = true; return; } location.reload(); };
async function checkVer() { const v = await getVer(); if (!v) return; if (loadedVer == null) { loadedVer = v; window.__efVer = v; return; } if (v !== loadedVer) { navigator.serviceWorker?.getRegistration?.().then(r => r && r.update()).catch(() => {}); doReload(); } }
checkVer();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVer(); else if (pendingReload) location.reload(); });
document.addEventListener('focusout', () => { if (pendingReload) setTimeout(() => { if (!typing()) location.reload(); }, 1500); });
setInterval(checkVer, 30 * 60e3);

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
