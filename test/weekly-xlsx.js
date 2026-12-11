// Próba: heti jelentés Excelben (tulaj: költséggel; telepvezető: költség nélkül; dolgozó: nem látja).
// Előtte: emulátor + node test/serve.js <port> <projekt>.  Futtatás: node test/weekly-xlsx.js <port> [képek mappája]
const { chromium } = require('playwright'), ExcelJS = require('exceljs'), fs = require('fs');
const PORT = process.argv[2] || '3300', shots = process.argv[3], U = `http://localhost:${PORT}/?emu=1&t=1`;
const pushes = [], probs = [], ymd = d => d.toISOString().slice(0, 10), start = ymd(new Date(Date.now() - 16 * 864e5));
(async () => {
  const b = await chromium.launch();
  const page = async () => { const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true }); await ctx.route('https://ntfy.sh/**', r => { try { pushes.push(JSON.parse(r.request().postData())); } catch { } return r.fulfill({ status: 200, body: '{}' }); }); const p = await ctx.newPage(); p.on('pageerror', e => probs.push('pageerror: ' + e.message)); return p; };
  const toast = async p => { await p.waitForSelector('#toast:not([hidden])', { timeout: 15000 }); const t = await p.textContent('#toast'); await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); return t; };
  const login = async (p, u) => { await p.goto(U); await p.waitForSelector('#lf'); await p.fill('#lu', u); await p.fill('#lp', 'jelszo1'); await p.click('#lf button'); await p.waitForSelector('.nav', { timeout: 15000 }); };
  const p = await page(); await p.goto(U); await p.waitForSelector('#lf');
  await p.click('#sw'); await p.fill('#ln', 'Eszes Erik'); await p.fill('#lu', 'erik' + PORT); await p.fill('#lp', 'titok123'); await p.click('#lf button'); await p.waitForSelector('.hello', { timeout: 15000 });
  await p.goto(U + '#beall'); await p.waitForSelector('#nu');
  for (const [n, u, r] of [['Nagy Zsolt', 'zsolt', 'manager'], ['Kis Anna', 'anna', 'worker']]) { await p.fill('#nu [name=name]', n); await p.fill('#nu [name=username]', u + PORT); await p.fill('#nu [name=password]', 'jelszo1'); await p.selectOption('#nu [name=role]', r); await p.click('#nu button'); await toast(p); }
  await p.waitForSelector('#nr'); await p.fill('#nr [name=name]', '2026.11 teszt'); await p.fill('#nr [name=start_date]', start);
  for (const f of await p.$$('#stl .fields')) { await (await f.$('[name=sm]')).fill('6000'); await (await f.$('[name=sf]')).fill('6300'); }
  await p.click('#nr button.w'); if (!/elindítva/.test(await toast(p))) probs.push('rotáció');
  // adatok 16 napra
  await p.evaluate(async start => { const A = window.EF.api, add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
    const bt = await A('/bootstrap'), st = bt.stalls;
    await A('/silos', { method: 'POST', body: { name: 'Siló 1', capacity_t: 30 } }); const silo = (await A('/bootstrap')).silos[0];
    for (let d = 1; d <= 16; d++) { const dt = add(start, d);
      for (const [i, s] of st.entries()) { if (d === 9 && i === 1) continue; await A(`/entries/${encodeURIComponent(s.id)}/${dt}`, { method: 'PUT', body: { dead_male: 20 - d + i, dead_female: 12 - Math.floor(d / 2), water_meter: 1000 + d * 1500 + i * 50000, temp_am: 33 - d * 0.3, temp_pm: 32 - d * 0.3, hum: 60, causes: d % 4 ? [] : ['gyenge', 'lab'], note: d === 10 ? 'Itató csere' : '' } }); }
      await A(`/farm/${dt}`, { method: 'PUT', body: { gas_meter: 5000 + d * 120, gas_tank_pct: 80 - d, medication: d < 5 ? 'Vitamin AD3E' : '' } });
      if (d % 2 === 0) await A(`/silos/${encodeURIComponent(silo.id)}/readings/${dt}`, { method: 'PUT', body: { level_t: 20 - d * 0.6 + (d >= 10 ? 8 : 0), delivered_t: d === 10 ? 8 : 0 } }); }
    for (const w of [7, 14]) for (const s of st) for (const sex of ['M', 'F']) await A('/weighings', { method: 'PUT', body: { date: add(start, w), stall_id: s.id, sex, avg_g: (w === 7 ? 180 : 420) * (sex === 'M' ? 1.1 : 1), sample_n: 50 } });
    await A('/feed-deliveries', { method: 'POST', body: { date: add(start, 10), phase: 'Indító 1', t: 8, price: 210000, doc: 'SZL-1234', silo: 'Siló 1' } });
    await A('/vet', { method: 'POST', body: { date: add(start, 11), to: add(start, 13), kind: 'kezeles', product: 'Amoxicillin', dose: '1 g/l', wd: 7, vet: 'Dr. Kovács' } });
    await A('/tasks', { method: 'POST', body: { title: 'Alom szórás', date: add(start, 12), at: '08:00' } });
    await A('/settings', { method: 'PUT', body: { gas_price: 320 } });
  }, start);
  // tulaj: Több › Heti jelentés
  await p.goto(U + '#tob'); await p.waitForSelector('a[href="#heti"]'); await p.click('a[href="#heti"]'); await p.waitForSelector('#hx');
  const wsel = await p.$eval('#hw', s => s.value); if (wsel !== '2') probs.push('alap hét nem a 2. (utolsó lezárt): ' + wsel);
  const prev = await p.textContent('#main'); if (!/Hiányzó napi adat/.test(prev)) probs.push('hiányzó nap nincs jelezve');
  if (shots) await p.screenshot({ path: shots + '/heti-jelentes.png' });
  const get = async (pg, name) => { const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#hx')]); const f = '/tmp/' + name; await dl.saveAs(f); return { f, name: dl.suggestedFilename() }; };
  await p.click('#hid summary'); await p.fill('#hi [name=name]', 'Teszt Kft'); await p.fill('#hi [name=site]', 'Csemő, Teszt utca 1.'); await p.fill('#hi [name=code]', '123456789'); await p.fill('#hi [name=signer]', 'Teszt Aláíró'); await p.click('#hi button'); await toast(p);
  const [odl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('#ho')]).catch(async e => { console.log('TOAST', await p.textContent('#toast'), probs); throw e; }); await odl.saveAs('/tmp/hivatalos.xlsx'); console.log('hivatalos:', odl.suggestedFilename());
  const wo = new ExcelJS.Workbook(); await wo.xlsx.readFile('/tmp/hivatalos.xlsx'); const hs = wo.worksheets[0];
  if (!/2\.\s+Heti Jelentés/.test(hs.getCell('A1').value)) probs.push('cím: ' + hs.getCell('A1').value);
  if (hs.getCell('D3').value !== 'Teszt Kft') probs.push('fejléc: ' + hs.getCell('D3').value);
  if (hs.getCell('F8').value !== 2 || typeof hs.getCell('G8').value !== 'number' || hs.getCell('F9').value != null) probs.push('hét sorok: ' + [hs.getCell('F8').value, hs.getCell('G8').value, hs.getCell('F9').value]);
  if (hs.getCell('J8').value !== hs.getCell('G7').value + hs.getCell('G8').value) probs.push('kumulált tojó');
  await p.waitForTimeout(4000); const wp = pushes.filter(x => /heti jelentés/.test(x.title || '')); console.log('értesítések:', wp.map(x => x.topic.slice(0, 6) + ' ' + x.title + ' | ' + x.message + ' | ' + x.click));
  if (wp.length < 2) probs.push('heti jelentés értesítés: ' + wp.length);
  const o = await get(p, 'tulaj.xlsx'); console.log('tulaj fájl:', o.name);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(o.f); const names = wb.worksheets.map(w => w.name); console.log('lapok:', names.join(', '));
  for (const n of ['Összesítő', 'Napi adatok', 'Telep (gáz)', 'Súlymérés', 'Takarmány', 'Szállítások', 'Állategészségügy', 'Feladatok', 'Heti mutatók']) if (!names.includes(n)) probs.push('hiányzó lap: ' + n);
  const nap = wb.getWorksheet('Napi adatok'); const nst = await p.evaluate(() => window.EF.api('/bootstrap').then(x => x.stalls.length)); if (nap.rowCount !== 3 + 7 * nst - 1 + 1) probs.push('napi sorok: ' + nap.rowCount + ' (7 nap × istállók − 1 hiányzó + összesen)');
  const sz = wb.getWorksheet('Szállítások'); if (!sz.getRow(3).values.includes('Ár (Ft/t)')) probs.push('tulajnál nincs ár');
  const os = [], osW = wb.getWorksheet('Összesítő'); osW.eachRow(r => os.push(r.values.filter(Boolean).map(v => v.result ?? v).join(' | '))); if (!os.some(l => /Költségek/.test(l))) probs.push('tulajnál nincs költség');
  console.log(os.slice(0, 22).join('\n'));
  // telepvezető: van, de költség nélkül
  const m = await page(); await login(m, 'zsolt' + PORT); await m.goto(U + '#heti'); await m.waitForSelector('#hx'); await m.selectOption('#hw', 'all'); await m.waitForFunction(() => /egész rotáció/.test(document.querySelector('#main').textContent));
  const mo = await get(m, 'vezeto.xlsx'); const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.readFile(mo.f); console.log('vezető fájl:', mo.name);
  if (wb2.getWorksheet('Szállítások').getRow(3).values.includes('Ár (Ft/t)')) probs.push('vezetőnél látszik az ár');
  const os2 = []; wb2.getWorksheet('Összesítő').eachRow(r => os2.push(r.values.filter(Boolean).join(' '))); if (os2.some(l => /Költség/.test(l))) probs.push('vezetőnél látszik a költség');
  if (wb2.getWorksheet('Napi adatok').rowCount !== 3 + 16 * nst - 1 + 1) probs.push('teljes rotáció napi sorok: ' + wb2.getWorksheet('Napi adatok').rowCount);
  // dolgozó: nincs link, a #heti visszadob
  const w = await page(); await login(w, 'anna' + PORT); await w.goto(U + '#tob'); await w.waitForSelector('.lnks');
  if (await w.$('a[href="#heti"]')) probs.push('dolgozó látja a linket'); await w.goto(U + '#heti'); await w.waitForTimeout(1500); if (await w.$('#hx')) probs.push('dolgozó eléri a jelentést');
  const err = await w.evaluate(() => window.EF.api('/week-report').then(() => 'átment', e => e.status || e.message)); if (err !== 403) probs.push('dolgozó API: ' + err);
  await b.close();
  console.log(probs.length ? 'HIBÁK:\n' + probs.join('\n') : 'MINDEN RENDBEN'); process.exit(probs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
