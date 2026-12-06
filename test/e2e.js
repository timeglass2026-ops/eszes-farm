// Végponttól végpontig próba a Firebase emulátorral (szabályokkal együtt), több felhasználóval.
// Előtte: npx firebase emulators:start --only auth,firestore --project demo-eszes  és  node test/serve.js 3200 <projekt>
// Minden futáshoz új projektnevet adj a szervernek (pl. demo-eszes-2), így üres adatbázissal indul.
const { chromium } = require('playwright');
const PORT = process.argv[3] || '3200';
const U = `http://localhost:${PORT}/?emu=1&t=1`;
const probs = [], pushes = []; const shots = process.argv[2];
(async () => {
  const b = await chromium.launch();
  async function page(tag) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); const p = await ctx.newPage();
    p.on('pageerror', e => probs.push(tag + ' pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/ntfy|ERR_FAILED|favicon|permission|PERMISSION|Missing or insufficient/.test(m.text())) probs.push(tag + ' console: ' + m.text().slice(0, 200)); });
    await ctx.route('https://ntfy.sh/**', async r => { try { pushes.push(JSON.parse(r.request().postData())); } catch { /* nem JSON */ } await r.fulfill({ status: 200, body: '{}' }); });
    return p;
  }
  const toast = async p => { await p.waitForSelector('#toast:not([hidden])', { timeout: 8000 }); const t = await p.textContent('#toast'); await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); return t; };
  const shot = (p, n) => shots && p.screenshot({ path: shots + '/' + n + '.png' });
  const login = async (p, u, pw) => { await p.goto(U); await p.waitForSelector('#lf', { timeout: 10000 }); await p.fill('#lu', u); await p.fill('#lp', pw); await p.click('#lf button'); await p.waitForSelector('.nav', { timeout: 15000 }); };

  // 1. a tulaj létrehozza a telepet
  const erik = await page('erik'); await erik.goto(U); await erik.waitForSelector('#lf', { timeout: 10000 }); await shot(erik, 'a-belepes');
  await erik.click('#sw'); await erik.fill('#ln', 'Eszes Erik'); await erik.fill('#lu', 'erik' + PORT); await erik.fill('#lp', 'titok123'); await erik.click('#lf button');
  await erik.waitForSelector('.hello', { timeout: 15000 }); if (!/Erik!/.test(await erik.textContent('#main'))) probs.push('tulaj köszöntés');

  // 2. profilok
  await erik.goto(U + '#beall'); await erik.waitForSelector('#nu');
  for (const [n, u, r] of [['Kovács Péter', 'peter' + PORT, 'worker'], ['Nagy Zsolt', 'zsolt' + PORT, 'manager'], ['Tóth Anna', 'anna' + PORT, 'worker']]) {
    await erik.fill('#nu [name=name]', n); await erik.fill('#nu [name=username]', u); await erik.fill('#nu [name=password]', 'jelszo1'); await erik.selectOption('#nu [name=role]', r);
    await erik.click('#nu button'); const t = await toast(erik); if (!/létrehozva/.test(t)) probs.push('profil ' + u + ': ' + t); await erik.waitForSelector('#nu');
  }
  await erik.waitForTimeout(500);
  if (!/Kovács Péter/.test(await erik.textContent('#main'))) probs.push('profil nem látszik');

  // 3. rotáció és siló
  await erik.fill('#nr [name=name]', '2026.11.20'); await erik.fill('#nr [name=start_date]', '2026-11-20');
  for (const f of await erik.$$('#stl .fields')) { await (await f.$('[name=sm]')).fill('6000'); await (await f.$('[name=sf]')).fill('6300'); }
  await erik.click('#nr button.w'); if (!/elindítva/.test(await toast(erik))) probs.push('rotáció');
  await erik.waitForSelector('#ns'); await erik.fill('#ns [name=name]', '1. siló'); await erik.click('#ns button'); await toast(erik);
  // korábbi rotációk betöltése fájlból
  if (process.env.HIST) { await erik.waitForSelector('#hf'); await erik.setInputFiles('#hf', process.env.HIST); const t = await toast(erik); if (!/\d rotáció/.test(t)) probs.push('előzmények: ' + t); }

  // 4. Péter belép és rögzít
  const peter = await page('peter'); await login(peter, 'peter' + PORT, 'jelszo1');
  await peter.goto(U + '#rog'); await peter.waitForSelector('form[data-stall]', { timeout: 10000 });
  const f = (await peter.$$('form[data-stall]'))[0];
  await (await f.$('[name=dead_male]')).fill('9'); await (await f.$('[name=dead_female]')).fill('6'); await (await f.$('[name=water_meter]')).fill('31000');
  await (await f.$('button')).click(); if (!/[Mm]entve/.test(await toast(peter))) probs.push('péter mentés');
  await peter.fill('#dt', '2026-11-25'); await peter.dispatchEvent('#dt', 'change'); await peter.waitForTimeout(800);
  if (!(await peter.$$('form[data-stall] input[disabled]')).length) probs.push('péter régi napra is írhat');

  // 5. feladat: azonnali és időzített értesítés
  await erik.goto(U + '#fel'); await erik.waitForSelector('#nt'); await erik.fill('#nt [name=title]', 'Istállóbejárás');
  await erik.selectOption('#nt [name=assignee_id]', { label: 'Kovács Péter' }); await erik.fill('#nt [name=at]', '22:00, 02:30'); await erik.click('#nt button'); await toast(erik);
  await erik.waitForTimeout(2000);
  if (!pushes.some(x => /Új feladat/.test(x.title))) probs.push('nem ment értesítés az új feladatról');
  if (!pushes.some(x => x.delay && /Istállóbejárás/.test(x.title))) probs.push('nincs időzített ébresztő');

  // 6. Péter: köszöntő, hangulat, pipálás
  await peter.goto(`http://localhost:${PORT}/?emu=1&t=1`); await peter.waitForSelector('.hello', { timeout: 12000 });
  const hello = await peter.textContent('#main');
  if (!/Péter!/.test(hello) || !/Istállóbejárás/.test(hello)) probs.push('péter köszöntő/feladat: ' + hello.slice(0, 200));
  await peter.click('.mood[data-m="4"]'); await peter.waitForTimeout(800); await shot(peter, 'b-koszonto');
  await peter.check('.task input'); await toast(peter);

  // 7. a tulaj látja
  await erik.goto(U + '#ma'); await erik.waitForSelector('.kpis', { timeout: 12000 }); await erik.waitForTimeout(1000);
  const ma = await erik.textContent('#main'); if (!/Kovács Péter/.test(ma)) probs.push('tulaj nem látja Pétert'); if (!/Csapat hangulata/.test(ma)) probs.push('hangulat kártya');
  await shot(erik, 'c-ma');
  await erik.goto(U + '#naplo'); await erik.waitForSelector('.log'); const log = await erik.textContent('#main');
  if (!/rögzítette/.test(log) || !/Kovács Péter/.test(log)) probs.push('napló');

  // 8. szabályok: Péter nem írhat config-ot, és más nevében sem
  const hack = await peter.evaluate(async () => {
    const F = await import('./vendor/firebase.js'); const S = window.EF.S; const r = [];
    for (const [c, id, d] of [['config', 'main', { owner: S.myId, people: {} }], ['ev', 'c_' + S.config.owner, { author: S.config.owner, wk: 999999, r: {} }], ['ev', 'c_x_' + S.myId, { author: 'masik', wk: 1, r: {} }], ['config', 'history', { rotations: [] }]]) {
      try { await F.setDoc(F.doc(S.db, c, id), d); r.push(c + '/' + id + ' ÍRHATÓ'); } catch { r.push(c + '/' + id + ' tiltva'); }
    }
    return r;
  });
  if (hack.some(x => /ÍRHATÓ/.test(x))) probs.push('szabály rés: ' + hack.join(', '));

  // 9. Anna letiltása után nem lát adatot
  await erik.goto(U + '#beall'); await erik.waitForSelector('tr:has-text("Tóth Anna") [data-act]');
  await erik.click('tr:has-text("Tóth Anna") [data-act]'); await toast(erik);
  const anna = await page('anna'); await anna.goto(U); await anna.waitForSelector('#lf'); await anna.fill('#lu', 'anna' + PORT); await anna.fill('#lp', 'jelszo1'); await anna.click('#lf button');
  await anna.waitForSelector('.login .card', { timeout: 15000 }); const at = await anna.textContent('#app');
  if (!/letiltva|nincs engedélyezve/.test(at)) probs.push('letiltott Anna: ' + at.slice(0, 160));

  // 10. idegen regisztráció a nyilvános kulccsal nem olvas semmit
  const stranger = await anna.evaluate(async () => {
    const F = await import('./vendor/firebase.js'); const pid = window.EF.S.fbOptions.projectId;
    const a2 = F.initializeApp({ apiKey: 'demo-key', projectId: pid }, 'idegen'); const au = F.initializeAuth(a2, { persistence: F.inMemoryPersistence }); F.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
    await F.createUserWithEmailAndPassword(au, 'idegen' + Date.now() + '@x.hu', 'abcdef'); const db = F.initializeFirestore(a2, {}); F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    const r = []; for (const p of [['config', 'main'], ['config', 'history']]) { try { await F.getDoc(F.doc(db, ...p)); r.push(p.join('/') + ' OLVASHATÓ'); } catch { r.push(p.join('/') + ' tiltva'); } }
    return r;
  });
  if (stranger.some(x => /OLVASHATÓ/.test(x))) probs.push('idegen olvas: ' + stranger.join(', '));

  // 11. telefonszélesség
  for (const v of ['szia', 'ma', 'rog', 'fel', 'bea', 'ele', 'tob', 'naplo', 'beall']) {
    await erik.goto(U + '#' + v); await erik.waitForTimeout(600);
    const w = await erik.evaluate(() => document.documentElement.scrollWidth); if (w > 376) probs.push('#' + v + ' túlcsordul ' + w);
  }
  await erik.goto(U + '#tob'); await erik.waitForSelector('#ntest'); await shot(erik, 'd-tobb');

  console.log(probs.length ? 'HIBÁK:\n' + probs.join('\n') : 'FIREBASE E2E RENDBEN');
  console.log('értesítések:', pushes.length, pushes.map(x => x.title + (x.delay ? ' @' + new Date(x.delay * 1000).toISOString() : '')).join(' | '));
  await b.close(); process.exit(probs.length ? 1 : 0);
})().catch(e => { console.error('ELSZÁLLT:', e.message, probs); process.exit(2); });
