// Próba: elhullási napló beolvasása fotóról (Gemini hívás kiváltva), beírás, értesítés a vezetőknek.
// Előtte: emulátor + node test/serve.js <port> <projekt>
const { chromium } = require('playwright');
const PORT = process.argv[3] || '3300';
const U = `http://localhost:${PORT}/?emu=1&t=1`;
const probs = [], pushes = []; const shots = process.argv[2];
const ymd = d => d.toISOString().slice(0, 10);
const today = ymd(new Date()), start = ymd(new Date(Date.now() - 10 * 864e5));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
  p.on('pageerror', e => probs.push('pageerror: ' + e.stack));
  await ctx.route('https://ntfy.sh/**', async r => { try { pushes.push(JSON.parse(r.request().postData())); } catch { } await r.fulfill({ status: 200, body: '{}' }); });
  let geminiBody = null;
  await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    geminiBody = JSON.parse(r.request().postData());
    if (/gemini-flash-latest/.test(r.request().url())) return r.fulfill({ status: 404, body: '{}' }); // tartalék modellre vált
    const rows = [];
    for (let d = 1; d <= 9; d++) rows.push({ date: d === 3 ? null : null, day: d, stalls: [{ male: 10 + d, female: 5 + d }, { male: d > 5 ? 2 : null, female: d > 5 ? 1 : null }], total: 15 + 2 * d + (d > 5 ? 3 : 0), unsure: d === 4 ? ['Tojó 1'] : [] });
    rows.push({ date: today.slice(5).replace('-', '.') + '.', day: null, stalls: [{ male: 8, female: 6 }, { male: null, female: null }], total: 14 });
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ rows }) }] } }] }) });
  });
  const toast = async () => { await p.waitForSelector('#toast:not([hidden])', { timeout: 15000 }); const t = await p.textContent('#toast'); await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); return t; };
  await p.goto(U); await p.waitForSelector('#lf');
  await p.click('#sw'); await p.fill('#ln', 'Eszes Erik'); await p.fill('#lu', 'erik' + PORT); await p.fill('#lp', 'titok123'); await p.click('#lf button');
  await p.waitForSelector('.hello', { timeout: 15000 });
  await p.goto(U + '#beall'); await p.waitForSelector('#nu');
  await p.fill('#nu [name=name]', 'Nagy Zsolt'); await p.fill('#nu [name=username]', 'zsolt' + PORT); await p.fill('#nu [name=password]', 'jelszo1'); await p.selectOption('#nu [name=role]', 'manager');
  await p.click('#nu button'); await toast(); await p.waitForSelector('#nr');
  await p.fill('#nr [name=name]', 'teszt'); await p.fill('#nr [name=start_date]', start);
  for (const f of await p.$$('#stl .fields')) { await (await f.$('[name=sm]')).fill('6000'); await (await f.$('[name=sf]')).fill('6300'); }
  await p.click('#nr button.w'); if (!/elindítva/.test(await toast())) probs.push('rotáció');
  // mai nap, 1. istálló: kézzel 9/6 (a fotón 8/6 lesz → eltér); vízóra megmarad?
  await p.goto(U + '#rog'); await p.waitForSelector('form[data-stall]');
  const f = (await p.$$('form[data-stall]'))[0];
  await (await f.$('[name=dead_male]')).fill('9'); await (await f.$('[name=dead_female]')).fill('6'); await (await f.$('[name=water_meter]')).fill('31000'); await (await f.$('button')).click(); await toast();
  // kulcs + fotó
  await p.click('#scanbox summary'); await p.waitForSelector('#sck'); await p.fill('#sck [name=key]', 'AQ.Ab8RN6Ktesztkulcs-1234567890abcdef_XYZ'); await p.click('#sck button'); await toast();
  await p.waitForSelector('#scf', { state: 'attached' });
  await p.screenshot({ path: '/tmp/sc/naplo.png' });
  await p.setInputFiles('#scf', '/tmp/sc/naplo.png');
  await p.waitForSelector('.sct', { timeout: 20000 }).catch(async e => { console.log('TOAST', await p.textContent('#toast'), probs); await p.screenshot({ path: '/tmp/sc/fail.png' }); throw e; }); if (shots) await p.screenshot({ path: shots + '/scan-elonezet.png', fullPage: false });
  const txt = await p.textContent('.scw'); console.log(txt.replace(/\s+/g, ' ').slice(0, 300));
  if (!geminiBody || !geminiBody.contents[0].parts[1].inline_data.data) probs.push('nem ment kép a Geminihez');
  if (!/9 napot|10 napot/.test(txt)) probs.push('napok száma');
  if (!/1 eltér/.test(txt)) probs.push('eltérés nincs jelezve');
  if (!/bizonytalan/.test(txt)) probs.push('bizonytalan jelzés');
  await p.click('#scok'); const t = await toast(); if (!/beírva/.test(t)) probs.push('beírás: ' + t);
  // ellenőrzés: 5. nap 1. istálló = 15/10; mai 1. istálló maradt 9/6 és vízóra 31000
  const chk = async (date, i) => { await p.fill('#dt', date).catch(() => {}); await p.evaluate(dd => { const e = document.querySelector('#dt'); e.value = dd; e.dispatchEvent(new Event('change')); }, date); await p.waitForTimeout(600); const fs = await p.$$('form[data-stall]'); const g = n => fs[i].$eval(`[name=${n}]`, x => x.value); return [await g('dead_male'), await g('dead_female'), await g('water_meter')]; };
  const d5 = new Date(Date.parse(start) + 5 * 864e5).toISOString().slice(0, 10);
  const a = await chk(d5, 0); if (a[0] !== '15' || a[1] !== '10') probs.push('5. nap: ' + a);
  const b2 = await chk(d5, 1); if (b2[0] !== '0' || b2[1] !== '0') console.log('5. nap 2. istálló (üres a képen):', b2);
  const c = await chk(today, 0); if (c[0] !== '8' || c[2] !== '31000') probs.push('mai (fotó szerint 8, vízóra marad): ' + c);
  // már feltöltött fotóból is beolvasható
  await p.evaluate(dd => { const e = document.querySelector('#dt'); e.value = dd; e.dispatchEvent(new Event('change')); }, today); await p.waitForTimeout(800);
  await p.waitForSelector('[data-ph]', { timeout: 10000 }); await p.click('[data-ph]'); await p.waitForSelector('#phscan', { timeout: 10000 }); await p.click('#phscan');
  await p.waitForSelector('.sct', { timeout: 20000 }); const t2 = await p.textContent('.scw'); if (!/0 új/.test(t2.replace(/\s+/g, ' '))) probs.push('második beolvasás: ' + t2.slice(0, 120)); else console.log('ujra:', t2.replace(/\s+/g, ' ').slice(0, 90));
  await p.click('#scx');
  const ph = pushes.filter(x => /Új fotó/.test(x.title || '')); if (ph.length !== 1) probs.push('fotó értesítés: ' + ph.length + ' ' + JSON.stringify(pushes.map(x => x.title)));
  else console.log('push:', ph[0].title, '|', ph[0].message);
  await b.close();
  console.log(probs.length ? 'HIBÁK:\n' + probs.join('\n') : 'MINDEN RENDBEN');
  process.exit(probs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
