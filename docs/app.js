'use strict';
(() => {
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kg = (g, d = 3) => g == null || isNaN(g) ? '–' : num(g / 1000, d) + ' kg';
const num = (v, d = 0) => v == null || isNaN(v) ? '–' : Number(v).toLocaleString('hu-HU', { maximumFractionDigits: d, minimumFractionDigits: d });
const ROLE = { owner: 'Tulaj', manager: 'Telepvezető', worker: 'Dolgozó' };
const DAYS = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const HUM = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'], HUD = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const shortDay = d => { const x = new Date(d + 'T12:00:00Z'); return `${HUM[x.getUTCMonth()]} ${x.getUTCDate()}., ${HUD[x.getUTCDay()]}`; };
const huDate = d => { const [y, m, dd] = d.split('-'); return `${y}. ${m}. ${dd}.`; };
const hm = ts => (typeof ts === 'number' ? new Date(ts) : new Date(String(ts).replace(' ', 'T') + 'Z')).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' });
const weekday = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;
// vékony arany vonalas ábrák
const ICO = {
  vit: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M9.2 9.2l5.6 5.6"/>',
  drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
  therm: '<path d="M10 4a2 2 0 0 1 4 0v10.3a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
  flame: '<path d="M12 3c.5 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1 2.5 2 3 .3-3-.5-5.5.5-8z"/>',
  silo: '<path d="M6 9a6 4 0 0 1 12 0v11H6z"/><path d="M6 13h12M6 17h12M10 20v-3h4v3"/>',
  scale: '<path d="M12 4v16M5 20h14M5 8h14M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>',
  down: '<path d="M3 6l6 6 4-4 8 8"/><path d="M21 11v5h-5"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  move: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  vet: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
  truck: '<path d="M2 6h11v10H2zM13 10h4l4 3v3h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  clean: '<path d="M5 21l4-9h6l4 9zM12 12V3M9 6h6"/>',
  rep: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 17v-3M12 17v-6M15 17v-4"/>',
  log: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>'
};
const ic = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICO[n] || ''}</svg>`;
let S = { boot: null, view: 'ma', date: null, ai: {} };
const LOGO = 'icons/cimer.jpg', MARK = 'icons/emblema-160.png';

async function api(path, opt = {}) { return EF.api(path, opt); }
let toastT;
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' e' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, err ? 4000 : 2200); }
const isMgr = () => S.boot && S.boot.me.role !== 'worker';

// ---------- belépés, első indítás ----------
function renderGate(title, text, withLogout) {
  S.boot = null;
  $('#app').innerHTML = `<div class="login"><img src="${LOGO}" alt="Eszes Farms"><h1 class="sr">Eszes Farm</h1><p class="muted">Pulyka előnevelő telep</p>
  <div class="card" style="text-align:left;margin-top:24px"><b>${esc(title)}</b><div class="muted" style="margin-top:4px">${esc(text)}</div></div>
  ${withLogout ? '<button class="btn sec w" id="lo2" style="margin-top:12px">Kijelentkezés</button>' : ''}</div>`;
  if (withLogout) $('#lo2').onclick = () => EF.logout();
}
function renderLogin(mode) {
  const setup = mode === 'setup';
  $('#app').innerHTML = `<div class="login"><img src="${LOGO}" alt="Eszes Farms"><h1 class="sr">Eszes Farm</h1><p class="muted">${setup ? 'A telep létrehozása (csak egyszer, a tulajnak)' : 'Pulyka előnevelő telep'}</p>
  <form id="lf">${setup ? '<label class="f">A neved<input id="ln" autocomplete="name" required maxlength="80" placeholder="pl. Eszes Erik"></label>' : ''}
  <label class="f">Felhasználónév<input id="lu" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required ${setup ? 'pattern="[a-z0-9._\\-]{3,40}" placeholder="pl. erik"' : ''}></label>
  <label class="f">Jelszó<span style="position:relative;display:block"><input id="lp" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="${setup ? 'new-password' : 'current-password'}" required ${setup ? 'minlength="6"' : ''} style="padding-right:64px"><span role="button" tabindex="0" id="eye" class="eye" aria-label="Jelszó mutatása">mutat</span></span></label>
  <div class="err" id="le"></div><button class="btn w">${setup ? 'Telep létrehozása' : 'Belépés'}</button></form>
  <p class="muted" style="margin-top:18px;font-size:14px">${setup ? '<a href="#" id="sw">Vissza a belépéshez</a>' : 'A felhasználónevet és a jelszót a tulajtól kapod. Elfelejtett jelszó: szólj a tulajnak.<br><br><span style="font-size:13px">Tulaj, első indítás: <a href="#" id="sw">telep létrehozása</a></span>'}</p></div>`;
  $('#sw').onclick = e => { e.preventDefault(); renderLogin(setup ? '' : 'setup'); };
  $('#eye').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#eye').click(); } }; $('#eye').onclick = () => { const i = $('#lp'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; $('#eye').textContent = on ? 'elrejt' : 'mutat'; };
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#lf button'); b.disabled = true; $('#le').textContent = '';
    try {
      if (setup) await EF.createFarm({ name: $('#ln').value, username: $('#lu').value, password: $('#lp').value });
      else await EF.login($('#lu').value, $('#lp').value);
      location.hash = ''; location.reload();
    } catch (er) { $('#le').textContent = er.message; b.disabled = false; }
  };
}

// ---------- váz ----------
const IC = {
  ma: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>',
  rog: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  fel: '<path d="M4 6l2 2 4-4M4 14l2 2 4-4M13 7h7M13 15h7"/>',
  bea: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  ele: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  tob: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
const NAV = [['ma', 'Ma'], ['rog', 'Rögzítés'], ['fel', 'Feladatok'], ['bea', 'Beosztás'], ['ele', 'Elemzés'], ['tob', 'Több']];
function shell(inner) {
  const b = S.boot, r = b.rotation;
  const day = r ? Math.round((Date.parse(b.today) - Date.parse(r.start_date)) / 864e5) : null;
  const navKey = ['naplo', 'beall', 'vet', 'szall', 'fert', 'zaro', 'heti'].includes(S.view) ? 'tob' : S.view;
  $('#app').innerHTML = `<header class="top"><div class="in"><img src="${MARK}" alt="">
    <div><div class="t">${shortDay(b.today)}${r && day >= 0 ? ` · ${day}. nap` : ''}</div>
    <div class="s">${r ? `Rotáció: ${esc(r.name)} · betelepítés <span style="white-space:nowrap">${huDate(r.start_date).slice(6)}</span>` : 'Nincs aktív rotáció'}</div></div>
    <a class="who" href="#beall" title="${esc(b.me.name)} · ${ROLE[b.me.role]}" aria-label="${esc(b.me.name)}, ${ROLE[b.me.role]}">${esc(String(b.me.name || '?').split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase())}</a></div></header>
    <main class="wrap" id="main">${inner}</main>
    <nav class="nav"><div class="in">${NAV.map(([k, l]) => `<a href="#${k}" ${k === navKey ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24">${IC[k]}</svg>${l}</a>`).join('')}</div></nav>`;
}
function loading() { shell('<div class="empty">Betöltés…</div>'); }

async function route(keep) {
  if (!S.boot) return;
  const y = window.scrollY;
  const v = (location.hash || (S.first ? '#szia' : '#ma')).slice(1);
  if (v !== 'szia') S.first = false;
  if (S.pushOk === undefined) { try { S.pushOk = new URLSearchParams(location.search).has('emu') && !new URLSearchParams(location.search).has('gate') ? true : (await api('/push')).done; } catch { S.pushOk = true; } }
  if (!S.pushOk) { S.view = 'ert'; if (keep !== true) loading(); try { await vErt(); } catch (e) { shell(`<div class="empty">${esc(e.message)}</div>`); } return; }
  S.view = ['szia', 'ma', 'rog', 'fel', 'bea', 'ele', 'tob', 'naplo', 'beall', 'vet', 'szall', 'fert', 'zaro', 'heti'].includes(v) ? v : 'ma';
  if ((S.view === 'naplo' || S.view === 'heti') && !isMgr()) S.view = 'tob';
  if (keep !== true) loading();
  S.dirty = false;
  try { await VIEWS[S.view]();
    // csak helyi teszthez (?emu=1&t=1): minden lenyitható rész nyitva, hogy a tesztek elérjék az űrlapokat
    if (location.hostname === 'localhost' && /[?&]t=1/.test(location.search)) { document.querySelectorAll('details').forEach(x => x.open = true); document.querySelectorAll('section[data-r]').forEach(x => x.hidden = false); } }
  catch (e) { if (S.boot) shell(`<div class="empty">${esc(e.message)}</div>`); }
  window.scrollTo(0, keep === true ? y : 0);
}

// ---------- Ma ----------
async function vMa() {
  const [d, rec, moods, meds] = await Promise.all([api('/dashboard'), api('/recommendations'), isMgr() ? api('/moods') : [], api('/meds')]);
  if (!d.rotation) return shell(`<h2>Üdv, ${esc(S.boot.me.name)}!</h2><div class="card alert info"><b>Nincs aktív rotáció</b><span>${isMgr() ? 'A Több › Beállítások menüben indíts új rotációt.' : 'Szólj a telepvezetőnek.'}</span></div>`);
  const k = d.kpi;
  const al = d.alerts;
  const seen = new Set(al.map(a => a.title));
  const recs = rec.items.filter(r => !seen.has(r.title));
  const box = a => `<div class="card alert ${a.level === 'red' ? '' : esc(a.level)}"><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div>`;
  const devCls = (v, avg) => v == null || avg == null ? '' : v > avg * 1.1 ? 'up' : 'dn';
  const live = d.stalls.filter(s => s.alive > 0 || s.dead_today != null), alive = live.reduce((a, s) => a + s.alive, 0);
  shell(`
  <h2 style="margin-top:16px">Ma, ${shortDay(d.today)}</h2>
  ${(() => { if (!al.length) return '<div class="card alert ok"><b>Minden rendben</b><span>Nincs eltérés az eddigi rotációkhoz képest.</span></div>';
    const top = [...al.filter(a => a.level === 'red'), ...al.filter(a => a.level !== 'red')], first = top.slice(0, Math.max(3, al.filter(a => a.level === 'red').length)), rest = top.slice(first.length);
    return first.map(box).join('') + (rest.length ? `<details class="more"><summary>Még ${rest.length} figyelmeztetés</summary>${rest.map(box).join('')}</details>` : ''); })()}
  <h3>Istállók ma</h3>
  <div class="stc">${live.map(s => `<div class="stk tapc" data-tr="dead" data-st="${esc(s.id)}" role="button" tabindex="0"><div class="stn">${esc(s.name)}</div>
    <div class="stv"><span data-tr="dead"><b>${s.dead_today == null ? '–' : num(s.dead_today)}</b><small>elhullás</small></span><span data-tr="water"><b>${s.water_today == null ? '–' : num(s.water_today)}</b><small>víz, l</small></span><span data-tr="clim"><b>${climTxt(s.entry, s.temp_target)}</b><small>°C · pára</small></span></div>
    <div class="sts">${num(s.alive)} madár · ${s.entry ? 'beírta: ' + esc(s.entry.user_name || '') : '<span style="color:var(--red)">még nincs beírva</span>'} · <a href="#rog" class="norow">Rögzítés ›</a></div></div>`).join('')}</div>
  ${d.stalls[0] && d.stalls[0].temp_target != null ? `<p class="muted" style="margin-top:6px">Cél ma: ${d.stalls[0].temp_target} °C, páratartalom 50–70%.</p>` : ''}
  <div class="kpis">
    <div class="kpi tapc" data-tr="dead" role="button" tabindex="0"><div class="l">${ic('down')}Mai elhullás</div><div class="v">${num(k.dead_today)} db</div><div class="d ${devCls(k.dead_today, k.expected_today)}">${k.expected_today != null ? 'szokásos: ' + num(k.expected_today) + ' db' : num(alive) + ' élő madár'}</div></div>
    <div class="kpi tapc" data-tr="dead" role="button" tabindex="0"><div class="l">${ic('rep')}Összes elhullás</div><div class="v">${num(k.cum_pct, 2)}%</div><div class="d ${devCls(k.cum_pct, k.best ? k.best.cum_pct : k.avg_cum_pct)}">${k.best ? `cél: ${num(k.best.cum_pct, 2)}% (legjobb rotáció)` : k.avg_cum_pct != null ? 'átlag: ' + num(k.avg_cum_pct, 2) + '%' : 'a rotáció kezdete óta'}</div></div>
    ${k.water_today != null ? `<div class="kpi tapc" data-tr="water" role="button" tabindex="0"><div class="l">${ic('drop')}Víz ma</div><div class="v">${num(k.water_today)} l</div><div class="d">${num(k.water_today / Math.max(1, alive) * 1000)} ml/madár</div></div>` : ''}
    ${k.gas_today != null ? `<div class="kpi tapc" data-tr="gas" role="button" tabindex="0"><div class="l">${ic('flame')}Gáz ma</div><div class="v">${num(k.gas_today)} m³</div><div class="d ${devCls(k.gas_today, k.gas_avg)}">${k.gas_avg == null ? '' : 'átlag ' + num(k.gas_avg) + ' m³'}</div></div>` : ''}
  </div>
  ${k.water_today == null || k.gas_today == null ? `<p class="muted">${[k.water_today == null && 'a víz', k.gas_today == null && 'a gáz'].filter(Boolean).join(' és ')} fogyása a második napi óraállás után látszik.</p>` : ''}
  ${recs.length ? `<details class="more" open><summary>Javaslatok (${recs.length})</summary>${recs.map(box).join('')}</details>` : ''}
  ${medCard(meds, 'Ma ezt isszák')}
  ${d.farm && d.farm.medication ? `<div class="card"><b>Megjegyzés az itatásról:</b> ${esc(d.farm.medication)}<div class="ro">Beírta: ${esc(d.farm.user_name || '–')}</div></div>` : ''}
  ${d.silos.length || d.gas ? `<h3>Siló és gáz</h3><div class="tapc" data-tr="gas" role="button" tabindex="0">${siloBars(d.silos)}${d.gas ? gasBar(d.gas) : ''}</div>` : ''}
  <button class="btn sec" id="trall" style="width:100%;margin-top:14px">${ic('rep')} Összes grafikon</button>
  <div id="pht"></div>
  ${isMgr() ? moodCard(moods) : ''}`);
  photoStrip($('#pht'), d.today, 'Mai fotók');
  // koppintásra grafikon: a kártya (és azon belül az érték) dönti el, melyik
  document.querySelectorAll('.tapc[data-tr]').forEach(c => { const go = e => { if (e.target.closest('a')) return; const v = e.target.closest('[data-tr]'); openTrend(v.dataset.tr, c.dataset.st || ''); };
    c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTrend(c.dataset.tr, c.dataset.st || ''); } }; });
  const ta = $('#trall'); if (ta) ta.onclick = () => openTrend('dead');
}
// ---------- Grafikon lap (a Ma oldal kártyáira koppintva) ----------
const TR_TABS = [['dead', 'Elhullás'], ['water', 'Víz'], ['clim', 'Klíma'], ['gas', 'Gáz és táp']];
async function openTrend(tab = 'dead', stall = '') {
  let t; try { t = await api('/trend'); } catch (e) { return toast(e.message, true); }
  if (!t) return toast('Nincs aktív rotáció.', true);
  document.querySelectorAll('.sheet').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Grafikonok');
  document.body.appendChild(d); document.body.classList.add('noscroll');
  const close = () => { d.remove(); document.body.classList.remove('noscroll'); window.removeEventListener('hashchange', close); };
  window.addEventListener('hashchange', close);
  const render = () => {
    const S1 = stall ? t.stalls.find(s => s.id === stall) : null, src = S1 || t.total, who = S1 ? S1.name : 'Összes istálló';
    const day = i => `${i}. nap · ${shortDay(t.dates[i])}`;
    const xs = (xmax, W) => xmax <= 10 ? 1 : xmax <= 21 ? (W < 480 ? 3 : 2) : W < 480 ? 7 : 5;
    const nz = a => a && a.some(v => v != null);
    const tbl = (head, rows) => rows.length ? `<div class="scroll" style="margin-top:12px"><table><thead><tr>${head.map((h, k) => `<th${k ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '';
    const rowsOf = (cols) => t.dates.map((_, i) => i).reverse().filter(i => cols.some(c => c[i] != null)).map(i => `<tr><td style="white-space:nowrap">${i}. · ${esc(shortDay(t.dates[i]))}</td>${cols.map(c => `<td class="n">${c.f(c[i])}</td>`).join('')}</tr>`);
    const col = (a, f) => Object.assign(a.slice(), { f });
    const charts = []; let body = '';
    const fig = (id, h = 240) => `<div class="fig" style="height:${h}px"><svg id="${id}"></svg></div>`;
    const leg = items => `<div class="legend">${items.map(([c, l, k]) => `<span><i class="lg ${k || ''}" style="--c:${c}"></i>${l}</span>`).join('')}</div>`;
    if (tab === 'dead') {
      const tot = src.dead.reduce((a, v) => a + (v || 0), 0);
      body += `<h3>Napi elhullás, db</h3><p class="muted">${who}: eddig összesen ${num(tot)} db. A szaggatott vonal a korábbi rotációk szokásos értéke ennyi madárra, ebben a korban.</p>${fig('tc1')}
        ${leg([['var(--gold)', 'elhullás (db)'], ['var(--mute)', 'szokásos', 'dash']])}`;
      charts.push(['tc1', [{ data: src.dead, color: 'var(--gold)', bars: 1, name: 'Elhullás' }, { data: src.expected, color: 'var(--mute)', dash: 1, w: 2, name: 'Szokásos' }],
        { x0: 0, xs, ystep: m => m > 200 ? 50 : m > 80 ? 20 : m > 40 ? 10 : m > 16 ? 5 : m > 6 ? 2 : 1, yfmt: v => num(v), vfmt: v => num(v) + ' db', tip: day }]);
      if (!S1) {
        body += `<h3>Összes elhullás a betelepítés óta, %</h3><p class="muted">A mostani rotáció${t.total.best_name ? `, a legjobb (${esc(t.total.best_name)})` : ''}${nz(t.total.avg_cum) ? ' és a korábbiak átlaga' : ''} ugyanezen a napon.</p>${fig('tc2')}
          ${leg([['var(--gold)', 'most'], ...(t.total.best_name ? [['var(--night)', 'legjobb']] : []), ...(nz(t.total.avg_cum) ? [['var(--mute)', 'átlag', 'dash']] : [])])}`;
        charts.push(['tc2', [...(nz(t.total.avg_cum) ? [{ data: t.total.avg_cum, color: 'var(--mute)', dash: 1, w: 2, name: 'Átlag' }] : []), ...(t.total.best_cum ? [{ data: t.total.best_cum, color: 'var(--night)', w: 2, name: 'Legjobb' }] : []), { data: t.total.cum_pct, color: 'var(--gold)', w: 3, name: 'Most' }],
          { x0: 0, xs, ystep: m => m > 4 ? 1 : m > 2 ? .5 : m > .8 ? .25 : .1, yfmt: v => num(v, v % 1 ? 2 : 0) + '%', vfmt: v => num(v, 2) + '%', tip: day }]);
      }
      body += tbl(['Nap', 'Bak', 'Tojó', 'Össz.', 'Szokásos'], rowsOf([col(src.dead_m, num), col(src.dead_f, num), col(src.dead, v => v == null ? '–' : `<b>${num(v)}</b>`), col(src.expected, v => v == null ? '–' : num(v))]).filter(r => !/^(<tr><td[^>]*>[^<]*<\/td>)(<td class="n">–<\/td>){3}/.test(r)));
    }
    if (tab === 'water') {
      body += `<h3>Napi vízfogyás, liter</h3><p class="muted">${who}. A vízóra-állások különbségéből; a szaggatott vonal a norma (a takarmány kétszerese).</p>${fig('tc1')}
        ${leg([['var(--night)', 'víz (l)'], ['var(--mute)', 'norma', 'dash']])}`;
      charts.push(['tc1', [{ data: src.water_norm, color: 'var(--mute)', dash: 1, w: 2, name: 'Norma' }, { data: src.water, color: 'var(--night)', w: 2.5, name: 'Víz' }, { data: src.water, color: 'var(--night)', dots: 1, r: 3 }],
        { x0: 0, xs, ystep: m => m > 20000 ? 5000 : m > 8000 ? 2000 : m > 4000 ? 1000 : m > 2000 ? 500 : m > 800 ? 200 : 100, yfmt: v => num(v), vfmt: v => num(v) + ' l', tip: day }]);
      const alive = S1 ? S1.alive : t.stalls.reduce((a, s) => a.map((v, i) => v + (s.alive[i] || 0)), Array(t.dates.length).fill(0));
      body += tbl(['Nap', 'Víz, l', 'Norma, l', 'ml/madár'], rowsOf([col(src.water, v => v == null ? '–' : `<b>${num(v)}</b>`), col(src.water_norm.map((v, i) => src.water[i] == null ? null : v), v => v == null ? '–' : num(v)), col(src.water.map((v, i) => v == null || !alive[i] ? null : v / alive[i] * 1000), v => v == null ? '–' : num(v))]));
    }
    if (tab === 'clim') {
      const list = S1 ? [S1] : t.stalls, tg = t.temp_target;
      const temps = list.flatMap(s => [...s.tam, ...s.tpm, ...s.tmin]).concat(tg).filter(v => v != null);
      const lo = Math.floor((Math.min(...temps, 30) - 1) / 2) * 2, hi = Math.ceil((Math.max(...temps, 20) + 1) / 2) * 2;
      const cols = ['var(--gold)', 'var(--night)', 'var(--ok)'];
      body += `<h3>Hőmérséklet, °C</h3><p class="muted">A pontok a reggeli és a délutáni mérések, a folytonos vonal a kettő átlaga, a szaggatott vonal a cél hőmérséklet.</p>${fig('tc1')}
        ${leg([['var(--mute)', 'cél', 'dash'], ...list.map((s, k) => [cols[k % 3], esc(s.name)])])}`;
      const ser = [{ data: tg, color: 'var(--mute)', dash: 1, w: 2, name: 'Cél', fmt: v => num(v, 1) + ' °C' }];
      list.forEach((s, k) => { const avg = s.tam.map((v, i) => { const a = [v, s.tpm[i]].filter(x => x != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; });
        ser.push({ data: avg, color: cols[k % 3], w: 2 }, { data: s.tam, color: cols[k % 3], dots: 1, r: 3.5, name: s.name + ' reggel' }, { data: s.tpm, color: cols[k % 3], dots: 1, r: 3, name: s.name + ' délután' }); });
      charts.push(['tc1', ser, { x0: 0, xs, ymin: lo, ymax: hi, ystep: m => m > 12 ? 4 : 2, yfmt: v => num(v), vfmt: v => num(v, 1) + ' °C', tip: day }]);
      body += `<h3>Páratartalom, %</h3><p class="muted">A sáv az ajánlott 50–70%.</p>${fig('tc2', 200)}${leg(list.map((s, k) => [cols[k % 3], esc(s.name)]))}`;
      charts.push(['tc2', [{ band: t.hum_range, color: 'var(--ok)', data: [] }, ...list.flatMap((s, k) => [{ data: s.hum, color: cols[k % 3], w: 2, name: s.name }, { data: s.hum, color: cols[k % 3], dots: 1, r: 3 }])],
        { x0: 0, xs, ymin: 20, ymax: 100, ystep: () => 20, yfmt: v => num(v) + '%', vfmt: v => num(v) + '%', tip: day }]);
      const one = list.length === 1 ? list[0] : null;
      body += one ? tbl(['Nap', 'Reggel', 'Délután', 'Min.', 'Pára', 'Cél'], rowsOf([col(one.tam, v => v == null ? '–' : num(v, 1)), col(one.tpm, v => v == null ? '–' : num(v, 1)), col(one.tmin, v => v == null ? '–' : num(v, 1)), col(one.hum, v => v == null ? '–' : num(v) + '%'), col(tg.map((v, i) => one.tam[i] == null && one.tpm[i] == null && one.hum[i] == null ? null : v), v => v == null ? '–' : num(v, 1))]))
        : '<p class="muted">Válassz fent egy istállót a napi táblázathoz.</p>';
    }
    if (tab === 'gas') {
      body += `<h3>Napi gázfogyás, m³</h3><p class="muted">A gázóra-állások különbségéből, az egész telepre.</p>${fig('tc1', 220)}`;
      charts.push(['tc1', [{ data: t.total.gas, color: 'var(--gold)', w: 2.5, name: 'Gáz' }, { data: t.total.gas, color: 'var(--gold)', dots: 1, r: 3 }], { x0: 0, xs, ystep: m => m > 2000 ? 500 : m > 800 ? 200 : m > 400 ? 100 : m > 160 ? 50 : m > 60 ? 20 : 10, yfmt: v => num(v), vfmt: v => num(v) + ' m³', tip: day }]);
      if (nz(t.total.tank)) { body += `<h3>Gáztartály, %</h3>${fig('tc2', 200)}`;
        charts.push(['tc2', [{ data: t.total.tank, color: 'var(--gold)', w: 2.5, name: 'Tartály' }, { data: t.total.tank, color: 'var(--gold)', dots: 1, r: 3 }], { x0: 0, xs, ymax: 100, ystep: () => 25, yfmt: v => num(v) + '%', vfmt: v => num(v) + '%', tip: day }]); }
      const sl = t.silos.filter(s => nz(s.level));
      if (sl.length) { const cols = ['var(--night)', 'var(--gold)', 'var(--ok)', 'var(--mute)'];
        body += `<h3>Táp a silókban, tonna</h3><p class="muted">A silóleolvasások szerint.</p>${fig('tc3', 220)}${leg(sl.map((s, k) => [cols[k % 4], esc(s.name)]))}`;
        charts.push(['tc3', sl.flatMap((s, k) => [{ data: s.level, color: cols[k % 4], w: 2.5, name: s.name }, { data: s.level, color: cols[k % 4], dots: 1, r: 3 }]), { x0: 0, xs, ystep: m => m > 20 ? 5 : m > 8 ? 2 : 1, yfmt: v => num(v), vfmt: v => num(v, 1) + ' t', tip: day }]); }
      body += tbl(['Nap', 'Gáz, m³', 'Tartály', ...sl.map(s => esc(s.name) + ', t')], rowsOf([col(t.total.gas, v => v == null ? '–' : num(v)), col(t.total.tank, v => v == null ? '–' : num(v) + '%'), ...sl.map(s => col(s.level, v => v == null ? '–' : num(v, 1)))]));
    }
    d.innerHTML = `<div class="shd"><button class="shx" aria-label="Bezár">Kész</button><b>Grafikonok</b><span>${esc(t.rotation.name)} · ${t.rotation.day}. nap</span></div>
      <div class="shb"><div class="tabs" id="trt">${TR_TABS.map(([k, l]) => `<button data-k="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>
      ${tab !== 'gas' && t.stalls.length > 1 ? `<div class="chips" id="trs"><button data-s="" aria-pressed="${!stall}">Összes</button>${t.stalls.map(s => `<button data-s="${esc(s.id)}" aria-pressed="${s.id === stall}">${esc(s.name)}</button>`).join('')}</div>` : ''}
      ${body}<p class="muted" style="margin:14px 0 30px">Érintsd meg vagy húzd végig az ujjad a grafikonon a napi értékekért.</p></div>`;
    d.querySelector('.shx').onclick = close;
    d.querySelectorAll('#trt button').forEach(b => b.onclick = () => { tab = b.dataset.k; render(); d.querySelector('.shb').scrollTop = 0; });
    d.querySelectorAll('#trs button').forEach(b => b.onclick = () => { stall = b.dataset.s; render(); });
    requestAnimationFrame(() => charts.forEach(([id, ser, o]) => { const el = d.querySelector('#' + id); if (el) lineChart(el, ser, o); }));
  };
  render();
}

function siloBars(silos) {
  return silos.map(s => { const pct = s.level_t != null ? Math.min(100, s.level_t / s.capacity_t * 100) : 0; const low = s.days_left != null && s.days_left < 4;
    return `<div class="silo"><div class="r"><span>${esc(s.name)}: ${s.level_t == null ? 'nincs mérés' : num(s.level_t, 1) + ' t'}</span><b class="${low ? 'up' : ''}" style="${low ? 'color:var(--red)' : ''}">${s.days_left == null ? '' : 'kb. ' + num(s.days_left, 1) + ' nap'}</b></div><div class="bar"><i style="width:${pct}%;background:${low ? 'var(--red)' : 'var(--straw)'}"></i></div></div>`; }).join('');
}
function gasBar(g) { const low = g.days_left != null && g.days_left < 5;
  return `<div class="silo"><div class="r"><span>Gáztartály: ${num(g.pct)}%</span><b style="${low ? 'color:var(--red)' : ''}">${g.days_left == null ? '' : 'kb. ' + num(g.days_left, 1) + ' nap'}</b></div><div class="bar"><i style="width:${Math.min(100, g.pct)}%;background:${low ? 'var(--red)' : 'var(--straw)'}"></i></div></div>`; }

function climTxt(e, tg) { if (!e) return '–'; const t = [e.temp_am, e.temp_pm].filter(v => v != null); if (!t.length && e.hum == null) return '–';
  const bad = tg != null && t.some(v => Math.abs(v - tg) >= (S.boot.settings.temp_warn || 3));
  return `<span style="${bad ? 'color:var(--red);font-weight:600' : ''}">${t.map(v => num(v, 1)).join(' / ') || '–'}°</span>${e.hum != null ? ' · ' + num(e.hum) + '%' : ''}`; }
// fotók: kis képek, megnyitáskor teljes méret
async function photoStrip(el, date, title) { if (!el) return; let list; try { list = await api('/photos' + (date ? '?date=' + date : '')); } catch { return; }
  if (!list.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<h3>${esc(title)}</h3><div class="phs">${list.map(p => `<button type="button" class="ph" data-ph="${esc(p.id)}" aria-label="Fotó megnyitása"><span class="phi">📷</span><small>${esc(p.stall_name || '')}${p.note ? ' · ' + esc(p.note) : ''}<br>${esc(p.user_name)}, ${esc(hm(p.ts))}</small></button>`).join('')}</div>`;
  el.querySelectorAll('[data-ph]').forEach(async b => { try { const r = await api('/photo/' + b.dataset.ph); if (r.img) b.querySelector('.phi').outerHTML = `<img class="phi" src="${r.img}" alt="">`; } catch { /* nincs kép */ } b.onclick = () => openPhoto(b.dataset.ph, list.find(x => x.id === b.dataset.ph)); });
}
async function openPhoto(id, meta) { const r = await api('/photo/' + id).catch(() => ({})); if (!r.img) return toast('A kép nem tölthető be.', true);
  const d = document.createElement('div'); d.className = 'lb'; d.innerHTML = `<img src="${r.img}" alt=""><div class="muted">${esc(meta.stall_name || '')} · ${esc(meta.note || '')} · ${esc(meta.user_name)}</div>${isMgr() ? '<button class="btn small" id="phscan">Elhullás beolvasása a napokba</button>' : ''}${meta.user_id === S.boot.me.id || isMgr() ? '<button class="btn sec small" id="phdel">Törlés</button>' : ''}<button class="btn small" id="phx">Bezár</button>`;
  const scb = d.querySelector('#phscan'); if (scb) scb.onclick = () => { d.remove(); runScan(r.img, null); };
  document.body.appendChild(d); d.querySelector('#phx').onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
  const del = d.querySelector('#phdel'); if (del) del.onclick = async () => { try { await api('/photo/' + id, { method: 'DELETE' }); d.remove(); toast('Fotó törölve'); route(true); } catch (e) { toast(e.message, true); } }; }
// kép kicsinyítése, hogy beférjen az ingyenes adatbázisba (kb. 100–300 kB)
function shrink(file, m = 1280, lim = 600000) { return new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { let w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, m / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u); let q = .7, out = c.toDataURL('image/jpeg', q); while (out.length > lim && q > .3) { q -= .1; out = c.toDataURL('image/jpeg', q); } ok(out); }; im.onerror = () => no(new Error('A képet nem sikerült beolvasni.')); im.src = u; }); }

// ---------- elhullási napló beolvasása fényképről (vezetőknek) ----------
async function scanBox(el) { if (!el) return; let k; try { k = await api('/scan/key'); } catch { return; }
  const keyForm = `<form id="sck" style="margin-top:8px"><p class="muted">Egyszer kell egy ingyenes Google Gemini kulcs: nyisd meg az <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> oldalt, jelentkezz be Google-fiókkal, „Create API key”, és másold ide. Fizetni nem kell.</p>
    <div class="fields"><label class="f">Gemini kulcs<input name="key" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AQ.… vagy AIza…" required></label></div><button class="btn small" style="margin-top:8px">Kulcs mentése</button><span class="muted" style="margin-left:8px;font-size:12px">app v${esc(window.__efVer || '')}</span></form>`;
  el.innerHTML = `<details class="box" ${k.set ? '' : ''}><summary><b>${ic('cam')}Elhullási napló beolvasása fotóról</b></summary>
    <p class="muted">Fényképezd le a papír naplót (egyenesen, jó fényben, az egész táblázat látsszon). Az app kiolvassa a napokat istállónként, összeveti a már rögzítettekkel, és jóváhagyás után beírja.</p>
    ${k.set ? `<div class="acts"><label class="btn grow" style="cursor:pointer">${ic('cam')}Fotó a naplóról<input type="file" accept="image/*" id="scf" hidden></label></div>
      <p class="muted" style="margin-top:6px">Gemini kulcs: ${esc(k.hint)} · app v${esc(window.__efVer || '')} · <a href="#" id="sckc">módosítás</a></p><div id="sckw" hidden>${keyForm}</div>` : keyForm}</details>`;
  const kf = el.querySelector('#sck'); if (kf) kf.onsubmit = async e => { e.preventDefault(); try { await api('/scan/key', { method: 'PUT', body: { key: kf.elements.key.value } }); toast('Kulcs elmentve'); scanBox(el).then(() => { const dd = el.querySelector('details'); if (dd) dd.open = true; }); } catch (er) { toast(er.message, true); } };
  const kc = el.querySelector('#sckc'); if (kc) kc.onclick = e => { e.preventDefault(); el.querySelector('#sckw').hidden = false; };
  const f = el.querySelector('#scf'); if (f) f.onchange = async () => { const file = f.files[0]; f.value = ''; if (!file) return;
    try { runScan(await shrink(file, 2200, 3500000), file); } catch (e) { toast(e.message, true); } }; }
async function runScan(big, file) {
    const wait = document.createElement('div'); wait.className = 'lb'; wait.innerHTML = '<div class="card" style="max-width:320px;text-align:center"><b>Napló olvasása…</b><p class="muted">A kép feldolgozása 10–30 másodperc.</p><div class="dots"><i></i><i></i><i></i></div></div>'; document.body.appendChild(wait);
    try { const res = await api('/scan', { method: 'POST', body: { data: big } }); wait.remove(); scanResult(res, file); }
    catch (e) { wait.remove(); toast(e.message, true); } }
function scanResult(res, file) {
  const sm = res.summary, st = { 'új': 'sn', 'egyezik': 'ss', 'eltér': 'sd', 'hiányzik': 'sm', 'megvan': 'ss' };
  const cell = (r, c, i) => { const has = c.read_m != null || c.read_f != null, edit = c.status === 'új' || c.status === 'eltér' || c.status === 'hiányzik';
    const inp = (n, v) => `<input type="number" inputmode="numeric" min="0" class="sci" data-n="${n}" value="${v ?? ''}" placeholder="–">`;
    return `<td class="${st[c.status] || ''}">${edit ? `<label class="scl"><input type="checkbox" data-sc="${r.date}|${c.stall_id}" ${c.status === 'új' || c.status === 'eltér' ? 'checked' : ''}></label>${inp('m', has ? c.read_m : null)}/${inp('f', has ? c.read_f : null)}` : (c.status === 'üres' ? '<small>üres istálló</small>' : `${c.old_m ?? '–'}/${c.old_f ?? '–'}`)}
      ${c.status === 'eltér' ? `<small>eddig ${c.old_m}/${c.old_f}</small>` : ''}${c.status === 'hiányzik' ? '<small>a képen sincs</small>' : ''}</td>`; };
  const d = document.createElement('div'); d.className = 'lb scan';
  d.innerHTML = `<div class="card scw"><h3>Beolvasott napló</h3>
    <p>${res.read_days} napot olvastam ki.${res.outside && res.outside.length ? ` <span class="td">${res.outside.length} nap kívül esik a mostani rotáción (${esc(huDate(res.outside[0]))} – ${esc(huDate(res.outside[res.outside.length - 1]))}), ezeket nem írom be.</span>` : ''} <b class="tn">${sm.new} új</b> · <span class="ts">${sm.same} egyezik</span> · <b class="td">${sm.diff} eltér</b> · <span class="tm">${sm.missing} hiányzik</span></p>
    <p class="muted">Ellenőrizd a számokat, és javítsd, ha rosszul olvasta. Ami be van pipálva, az kerül be a napokhoz (az eltérőknél a fotón lévő érték felülírja a régit, ha nem kéred, vedd ki a pipát).</p>
    ${res.rows.length ? `<div class="scx"><table class="sct"><thead><tr><th>Nap</th>${res.stalls.map(s => `<th>${esc(s.name)}<br><small>bak/tojó</small></th>`).join('')}<th>Össz.</th></tr></thead><tbody>
    ${res.rows.map(r => `<tr><td><b>${r.day}.</b> <small>${huDate(r.date)}</small>${r.unsure.length ? '<br><small class="td">bizonytalan</small>' : ''}${!r.total_ok ? '<br><small class="td">összesen nem egyezik</small>' : ''}</td>${r.cells.map((c, i) => cell(r, c, i)).join('')}<td class="${r.level === 'red' ? 'lr' : r.level === 'warn' ? 'lw' : ''}">${r.sum}<br><small>${String(r.rate).replace('.', ',')}%</small></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Nem találtam napi sort a képen. Próbáld élesebb, egyenesebb fotóval.</div>'}
    <details style="margin:6px 0"><summary class="muted" style="font-size:12px">Részletek (rotáció kezdete: ${esc(huDate(res.rot_start))})</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:200px;overflow:auto">${esc(res.raw)}</pre></details>
    <p class="muted" style="font-size:12px">Piros: a korcsoportban eddigi legrosszabbnál is több; sárga: a szokásosnál (90%) több.</p>
    <div class="acts"><button class="btn grow" id="scok">Beírás</button><button class="btn sec" id="scx">Mégse</button></div></div>`;
  document.body.appendChild(d);
  const cnt = () => { const n = d.querySelectorAll('[data-sc]:checked').length; d.querySelector('#scok').textContent = n ? `Beírás (${n} mező)` : 'Csak a fotó mentése'; };
  d.querySelectorAll('[data-sc]').forEach(c => c.onchange = cnt); d.querySelectorAll('.sci').forEach(i => i.oninput = () => { const c = i.closest('td').querySelector('[data-sc]'); if (c) { c.checked = true; cnt(); } }); cnt();
  d.querySelector('#scx').onclick = () => d.remove();
  d.querySelector('#scok').onclick = async e => { const b = e.target; b.disabled = true;
    const rows = [...d.querySelectorAll('[data-sc]:checked')].map(c => { const [date, stall_id] = c.dataset.sc.split('|'), td = c.closest('td'); const v = n => Number(td.querySelector(`[data-n="${n}"]`).value || 0); return { date, stall_id, dead_male: v('m'), dead_female: v('f') }; });
    try { let n = 0; if (rows.length) n = (await api('/scan/apply', { method: 'POST', body: { rows } })).count;
      // a fotó csatolmányként is megmarad (erről a telepvezető és a tulajok értesítést kapnak)
      if (file) try { const small = await shrink(file); await api('/photos', { method: 'POST', body: { data: small, date: S.boot.today, stall: '', note: `Elhullási napló fotó${n ? ', ' + n + ' mező beírva' : ''}` } }); } catch { /* a beírás ettől még megvan */ }
      d.remove(); toast(n ? `✓ ${n} mező beírva` : 'Fotó elmentve'); route(true); }
    catch (er) { toast(er.message, true); b.disabled = false; } };
}

// ---------- Köszöntő, hangulat ----------
const MOODS = [[5, '😄', 'Remekül'], [4, '🙂', 'Jól'], [3, '😐', 'Átlagosan'], [2, '😕', 'Fáradtan'], [1, '😣', 'Rosszul']];
const moodOf = v => MOODS.find(m => m[0] === v) || [v, '·', ''];
const KIND = ['Köszönjük, hogy ma is vigyázol az állományra.', 'Minden pontos beírással az egész telep jobban működik.', 'Egy kis figyelem ma sok bajt előz meg holnap.', 'Jó, hogy itt vagy. Vigyázz magadra is, ne csak a madarakra.',
  'A jó csapat a fél munka. Szép napot a telepen!', 'Ma is számítunk rád. Ha valami furcsát látsz, szólj bátran.', 'Lépésről lépésre: nézzük, mi vár ma rád.'];
function moodCard(list) {
  if (!list.length) return '<h3>Csapat hangulata ma</h3><p class="muted">Ma még senki nem írta be, hogy érzi magát.</p>';
  const avg = list.reduce((a, m) => a + m.mood, 0) / list.length, low = list.filter(m => m.mood <= 2);
  return `<h3>Csapat hangulata ma ${moodOf(Math.round(avg))[1]}</h3><div class="card">${list.sort((a, b) => a.mood - b.mood).map(m => `<div class="row" style="gap:8px;padding:3px 0"><span style="font-size:20px">${moodOf(m.mood)[1]}</span><b>${esc(m.name)}</b><span class="muted">${esc(moodOf(m.mood)[2].toLowerCase())}${m.note ? ' · ' + esc(m.note) : ''}</span></div>`).join('')}
    ${low.length ? `<div class="ro" style="color:var(--red)">${low.length} fő rosszul vagy fáradtan érzi magát. Érdemes rákérdezni.</div>` : ''}</div>`;
}
function weighCard(w) { if (!w || !(w.due || w.missed)) return '';
  if (w.due && w.done_today) return `<div class="card alert ok"><b>${ic('scale')}A ${w.week}. heti súlymérés megvan</b><span>Köszönjük!</span></div>`;
  return `<a class="card alert warn" href="#rog" style="display:block;text-decoration:none"><b>${ic('scale')}${w.due ? `Ma súlymérés: ${w.week}. hét` : `Elmaradt a ${w.last_week}. heti súlymérés`}</b><span>Istállónként legalább 50 bak és 50 tojó. Beírás: Rögzítés › Súlymérés.</span></a>`; }
function medCard(list, title) { if (!list.length) return '';
  return `<div class="box med"><div class="medh">${ic('vit', 'big')}<span>${title}</span></div>${list.map(m => `<div class="medi"><div class="medn">${esc(m.name)}</div><div class="medd">${ic('drop')}${esc(m.dose)}</div>
    ${m.days > 1 ? `<div class="bar thin"><i style="width:${Math.min(100, m.day / m.days * 100)}%;background:var(--ink)"></i></div><div class="muted" style="font-size:13px">${m.day}. nap a ${m.days}-ból</div>` : ''}
    <div class="muted" style="font-size:13px">${esc(m.note)}${m.note ? ' · ' : ''}kiírta: ${esc(m.user_name)}</div></div>`).join('')}</div>`; }
// ---------- kötelező értesítés-beállítás ----------
const NTFY_IOS = 'https://apps.apple.com/app/ntfy/id1625396347', NTFY_AND = 'https://play.google.com/store/apps/details?id=io.heckel.ntfy';
async function vErt() {
  const me = S.boot.me, p = (EF.S.config.people || {})[me.id] || {}, topic = p.topic, farm = EF.S.config.farmTopic;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), and = /Android/.test(navigator.userAgent);
  const sub = t => `<div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><code style="flex:1 1 160px;overflow-wrap:anywhere;background:var(--bg);padding:6px 8px;border-radius:8px">${esc(t)}</code>
    ${and ? `<a class="btn small" href="ntfy://ntfy.sh/${encodeURIComponent(t)}">Hozzáadás</a>` : ''}<button class="btn sec small" data-copy="${esc(t)}">Másol</button></div>`;
  shell(`<div class="hello">
  <h2 style="margin-top:20px">Értesítések bekapcsolása</h2>
  <p class="muted" style="margin-top:0">Ez kötelező, hogy megkapd a feladatokat, az éjszakai ébresztőket és a riasztásokat. 3 perc, csak egyszer kell.</p>
  <div class="box"><h4>1. Töltsd le az ingyenes ntfy appot</h4>
    <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">
    ${and ? '' : `<a class="btn small" href="${NTFY_IOS}" target="_blank" rel="noopener">App Store (iPhone)</a>`}
    ${ios ? '' : `<a class="btn small" href="${NTFY_AND}" target="_blank" rel="noopener">Google Play (Android)</a>`}</div>
    <p class="muted" style="margin:8px 0 0">Első indításkor engedélyezd az értesítéseket.</p></div>
  <div class="box"><h4>2. Add hozzá a két csatornádat</h4>
    <p class="muted" style="margin:4px 0 0">${and ? 'Nyomd meg a Hozzáadás gombot, vagy' : 'Az ntfy appban nyomd meg a <b>+</b> gombot, és'} másold be egyenként:</p>
    ${topic ? sub(topic) + '<div class="muted" style="font-size:13px">A saját csatornád.</div>' : '<p>Nincs még csatornád, szólj a tulajnak.</p>'}
    ${farm ? sub(farm) + '<div class="muted" style="font-size:13px">A közös csatorna.</div>' : ''}
    <p class="muted" style="font-size:13px;margin:8px 0 0">Ébresztőhöz az ntfy beállításaiban kapcsold be a hangos, sürgős értesítést${and ? ' („Keep alarm sounding”)' : ''}${ios ? ', és a Fókusz módban engedélyezd az ntfy-t' : ''}.</p></div>
  <div class="box"><h4>3. Próba</h4>
    <button class="btn small" id="et1" ${topic ? '' : 'disabled'}>Próbaértesítés küldése</button>
    <p class="muted" id="et2" style="margin:8px 0 0">Nyomd meg, és várd meg, hogy a telefonod jelezzen.</p>
    <button class="btn w" id="et3" disabled style="margin-top:10px">Megjött, kész</button>
    <button class="btn sec small w" id="et4" hidden style="margin-top:8px">Nem jött meg</button></div></div>`);
  document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Kimásolva'); } catch { toast('Jelöld ki és másold ki kézzel', true); } });
  $('#et1').onclick = async () => { await EF.ntfy(topic, 'Eszes Farm', 'Szia ' + me.name + '! Működnek az értesítések. 🦃'); toast('Elküldve');
    $('#et3').disabled = false; $('#et4').hidden = false; $('#et2').textContent = 'Megjött az értesítés a telefonodra?'; };
  $('#et4').onclick = () => { $('#et2').innerHTML = 'Nézd meg, hogy az ntfy-ban pontosan ez a csatornanév szerepel-e, és hogy a telefon beállításaiban engedélyezve vannak-e az ntfy értesítései. Utána küldd el újra.'; };
  $('#et3').onclick = async () => { try { await api('/push', { method: 'PUT' }); S.pushOk = true; toast('Kész, szuper!'); location.hash = '#szia'; route(); } catch (e) { toast(e.message, true); } };
}
async function vSzia() {
  const me = S.boot.me, today = S.boot.today, h = EF.nowParts().hour;
  const first = me.name.trim().split(/\s+/).slice(-1)[0];
  const hi = h < 5 ? 'Jó éjszakát' : h < 10 ? 'Jó reggelt' : h < 18 ? 'Szép napot' : h < 22 ? 'Jó estét' : 'Jó éjszakát';
  const [mine, tasks, d, meds] = await Promise.all([api('/moods'), api('/tasks?date=' + today), api('/dashboard'), api('/meds')]);
  const my = mine.find(m => m.user_id === me.id);
  const myTasks = tasks.filter(t => !t.assignee_id || t.assignee_id === me.id);
  const open = myTasks.filter(t => !t.done).length, red = d.alerts.filter(a => a.level === 'red').length;
  const kind = KIND[(Date.parse(today) / 864e5 + me.name.length) % KIND.length];
  shell(`<div class="hello">
  <h2 style="font-size:28px;margin-top:24px">${hi}, ${esc(first)}!</h2>
  <p class="muted" style="margin:0 0 6px">${esc(kind)}</p>
  ${medCard(meds, 'Ma ezt isszák')}
  ${weighCard(d.rotation && d.rotation.weigh)}
  <h3>${myTasks.length ? `Mai feladataid · ${open ? open + ' van hátra' : 'mind kész 🎉'}` : 'Mai feladataid'}</h3>
  ${myTasks.length ? myTasks.map(t => `<div class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-id="${t.id}" ${t.done ? 'checked' : ''} aria-label="Kész"><div class="grow"><div class="t">${t.at ? `<span class="pill">${esc(t.at)}</span> ` : ''}${esc(t.title)}</div><div class="s">${t.assignee_id ? 'neked' : 'bárki elvégezheti'}${t.done ? ' · kész: ' + esc(t.done_by_name || '') : ''}</div></div></div>`).join('') : '<div class="card muted">Ma nincs kiírt feladatod. Nézd meg a Rögzítés oldalt, hogy minden be van-e írva.</div>'}
  <div id="ics"></div>
  <div class="box" id="mood"><h4>Hogy érzed magad ma? <small>nem kötelező</small></h4>
    <div class="moods">${MOODS.map(([v, e, l]) => `<button type="button" class="mood${my && my.mood === v ? ' on' : ''}" data-m="${v}" aria-pressed="${my && my.mood === v}"><span>${e}</span>${l}</button>`).join('')}</div>
    <label class="f" style="margin-top:8px">Ha szeretnéd, írd le pár szóban<input id="mn" maxlength="200" value="${esc(my ? my.note : '')}" placeholder="pl. kicsit fáj a hátam"></label>
    <div id="mt" class="muted" style="margin-top:6px">${my ? 'Köszönjük, hogy megírtad! Bármikor átírhatod.' : 'A telepvezető és a tulaj látja.'}</div></div>
  ${red ? `<div class="card alert" style="margin-top:12px"><b>${red} sürgős riasztás van ma</b><span>A Ma oldalon látod a részleteket.</span></div>` : ''}
  <a class="btn w" href="#ma" style="display:block;text-align:center;text-decoration:none;margin-top:16px">Tovább az apphoz</a></div>`);
  const saveMood = async v => { try { await api('/mood', { method: 'PUT', body: { mood: v, note: $('#mn').value } });
      document.querySelectorAll('.mood').forEach(b => { const on = Number(b.dataset.m) === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      $('#mt').textContent = v <= 2 ? 'Köszönjük, hogy megírtad. Ha valami gond van, szólj a telepvezetőnek, közösen megoldjuk.' : 'Köszönjük! Jó munkát ma!'; S.dirty = false; }
    catch (e) { toast(e.message, true); } };
  document.querySelectorAll('.mood').forEach(b => b.onclick = () => saveMood(Number(b.dataset.m)));
  icsBox($('#ics'));
  $('#mn').onchange = () => { const on = document.querySelector('.mood.on'); if (on) saveMood(Number(on.dataset.m)); };
  document.querySelectorAll('.task input[type=checkbox]').forEach(c => c.onchange = async () => {
    try { await api('/tasks/' + c.dataset.id, { method: 'PATCH', body: { done: c.checked } }); toast(c.checked ? 'Kész, szép munka!' : 'Visszavonva'); route(true); }
    catch (e) { toast(e.message, true); c.checked = !c.checked; } });
}

// ---------- Ébresztő a telefon naptárába (.ics), értesítés az asztali appban ----------
function icsText(list) {
  const clean = x => String(x).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, ' ');
  const loc = (date, at, plus) => { const d = new Date(Date.parse(date + 'T' + at + ':00Z') + plus * 6e4).toISOString(); return d.slice(0, 10).replace(/-/g, '') + 'T' + d.slice(11, 16).replace(':', '') + '00'; };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = list.map(x => ['BEGIN:VEVENT', 'UID:' + clean(x.id) + '@eszes-farm', 'DTSTAMP:' + stamp, 'DTSTART:' + loc(x.date, x.at, 0), 'DTEND:' + loc(x.date, x.at, 15), 'SUMMARY:' + clean('Eszes Farm: ' + x.title),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + clean(x.title), 'TRIGGER:-PT0M', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:AUDIO', 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eszes Farm//HU', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
async function icsBox(el) {
  if (!el) return; const list = await api('/mytasks').catch(() => []);
  if (!el.isConnected || !list.length) return;
  el.innerHTML = `<div class="card" style="margin:10px 0"><b>⏰ ${list.length} időzített feladatod van a következő napokban</b><div class="muted">Az első: ${huDate(list[0].date).slice(6)} ${esc(list[0].at)}, ${esc(list[0].title)}</div>
    <div class="muted" style="font-size:13px;margin-top:4px">Ha bekapcsoltad az értesítéseket (Több oldal), az ntfy app az időpontban csörög. Tartaléknak a naptárba is beteheted:</div><button class="btn sec small" id="icsb" style="margin-top:8px">Ébresztők a telefonom naptárába</button></div>`;
  const b = el.querySelector('#icsb'); if (b) b.onclick = async () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsText(list)], { type: 'text/calendar' })); a.download = 'eszes-farm-ebresztok.ics';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
}
// ---------- Rögzítés ----------
async function vRog() {
  const today = S.boot.today;
  const date = S.date || today;
  const [d, meds, medAll] = await Promise.all([api('/entries?date=' + date), api('/meds?date=' + date), isMgr() ? api('/meds?all=1') : []]);
  const me = S.boot.me, worker = me.role === 'worker';
  const dateOk = !worker || date === today || date === addDays(today, -1);
  const can = uid => dateOk && (!worker || !uid || uid === me.id);
  const by = (name, at) => name ? `<small>${esc(name)}${at ? ', ' + esc(hm(at)) : ''}</small>` : '<small>még nincs rögzítve</small>';
  const dis = c => c ? '' : 'disabled';
  const roNote = c => c ? '' : `<div class="ro">Csak olvasható${dateOk ? ': más rögzítette' : ': dolgozóként csak a mai és tegnapi nap írható'}.</div>`;
  const W = (sid, sex) => d.weighings.find(w => w.stall_id === sid && w.sex === sex);
  const wday = d.day >= 7 && d.day % 7 === 0, wdone = d.weighings.length > 0;
  const tabs = [['ist', 'Istállók'], ['tel', 'Gáz, siló'], ['suly', wday && !wdone ? 'Súly · ma!' : 'Súly'], ...(worker ? [] : [['kii', 'Vitamin']])];
  const tab = tabs.some(t => t[0] === S.rtab) ? S.rtab : 'ist';
  const sec = (k, html) => `<section data-r="${k}" ${k === tab ? '' : 'hidden'}>${html}</section>`;
  const live = d.stalls.filter(s => !(s.alive <= 0 && s.dead_male == null)), empty = d.stalls.filter(s => s.alive <= 0 && s.dead_male == null);
  const stallForm = s => { const c = can(s.user_id), dead = (s.dead_male || 0) + (s.dead_female || 0);
    return `<form class="box st" data-stall="${s.id}"><div class="sth"><b>${esc(s.name)}</b><span class="muted">${num(s.alive)} madár</span>${by(s.user_name, s.updated_at)}</div>
    <div class="grp"><div class="gl">${ic('down')}Elhullás</div><div class="fields">
      <label class="f">Bak (db)<input name="dead_male" type="number" inputmode="numeric" min="0" value="${s.dead_male ?? ''}" ${dis(c)}></label>
      <label class="f">Tojó (db)<input name="dead_female" type="number" inputmode="numeric" min="0" value="${s.dead_female ?? ''}" ${dis(c)}></label></div>
      <div class="cz" ${dead ? '' : 'hidden'}><div class="gl" style="margin-top:8px">Mi volt az oka? <span class="muted">(több is jelölhető)</span></div><div class="chips">${d.causes.map(([k, l]) => `<label class="chip"><input type="checkbox" name="ca" value="${k}" ${(s.causes || []).includes(k) ? 'checked' : ''} ${dis(c)}><span>${esc(l)}</span></label>`).join('')}</div></div></div>
    <div class="grp"><div class="gl">${ic('drop')}Víz</div><label class="f">Vízóra állása (l)<input name="water_meter" type="number" inputmode="decimal" min="0" step="any" value="${s.water_meter ?? ''}" ${dis(c)}></label></div>
    <div class="grp"><div class="gl">${ic('therm')}Hőmérséklet és pára ${d.temp_target != null ? `<span class="muted">· cél ${d.temp_target} °C, 50–70%</span>` : ''}</div><div class="fields">
      <label class="f">Reggel (°C)<input name="temp_am" type="number" inputmode="decimal" step="0.1" value="${s.temp_am ?? ''}" ${dis(c)}></label>
      <label class="f">Este (°C)<input name="temp_pm" type="number" inputmode="decimal" step="0.1" value="${s.temp_pm ?? ''}" ${dis(c)}></label>
      <label class="f">Éjjeli min. (°C)<input name="temp_min" type="number" inputmode="decimal" step="0.1" value="${s.temp_min ?? ''}" ${dis(c)}></label>
      <label class="f">Pára (%)<input name="hum" type="number" inputmode="decimal" min="0" max="100" value="${s.hum ?? ''}" ${dis(c)}></label></div></div>
    <label class="f" style="margin-top:10px">Megjegyzés<input name="note" maxlength="500" value="${esc(s.note || '')}" placeholder="ha valami szokatlant láttál" ${dis(c)}></label>
    ${c ? `<div class="acts"><button class="btn grow">Mentés</button><label class="btn sec" style="cursor:pointer">${ic('cam')}Fotó<input type="file" accept="image/*" capture="environment" data-phs="${esc(s.id)}" hidden></label></div>` : roNote(c)}</form>`; };
  shell(`
  <div class="row dayrow"><button type="button" class="dq" data-dq="${today}" aria-pressed="${date === today}">Ma</button><button type="button" class="dq" data-dq="${addDays(today, -1)}" aria-pressed="${date === addDays(today, -1)}">Tegnap</button>
  <label class="dq dd" aria-pressed="${date !== today && date !== addDays(today, -1)}">${date !== today && date !== addDays(today, -1) ? huDate(date) : 'Másik nap'}<input type="date" id="dt" value="${date}" max="${today}"></label></div>
  ${meds.length ? `<div class="medpill">${ic('vit')}<span>${meds.map(m => `<b>${esc(m.name)}</b> · ${esc(m.dose)}${m.days > 1 ? ` · ${m.day}/${m.days}. nap` : ''}`).join('<br>')}</span></div>` : ''}
  ${d.stalls.length ? `<div class="tabs" id="rt">${tabs.map(([k, l]) => `<button type="button" data-t="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>` : '<div class="empty">Nincs aktív rotáció.</div>'}
  ${d.stalls.length ? sec('ist', `${!worker ? '<div id="scanbox"></div>' : ''}${live.map(stallForm).join('')}
    ${empty.length ? `<div class="card muted" style="margin-top:10px">${empty.map(s => esc(s.name)).join(', ')}: még üres. Az áthordás után itt lehet rögzíteni.</div>` : ''}
        <div id="phr"></div>
    ${!worker && d.stalls.length > 1 ? `<details class="box" ${d.moves.length ? '' : 'open'}><summary><b>${ic('move')}Áthordás istállók között</b></summary>
    ${d.moves.map(m => `<div class="row log"><div class="grow">${huDate(m.date)}: <b>${esc(m.from_name)} → ${esc(m.to_name)}</b> <span class="muted">${num(m.m)} bak, ${num(m.f)} tojó · ${esc(m.user_name)}</span></div><button type="button" class="btn sec small" data-mvdel="${m.id}">Törlés</button></div>`).join('')}
    <form id="mv" style="margin-top:8px"><div class="fields">
    <label class="f">Honnan<select name="from">${d.stalls.map(s => `<option value="${s.id}">${esc(s.name)} (${num(s.alive)})</option>`).join('')}</select></label>
    <label class="f">Hová<select name="to">${d.stalls.map((s, i) => `<option value="${s.id}" ${i === 1 ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label class="f">Bak (db)<input name="m" type="number" inputmode="numeric" min="0"></label>
    <label class="f">Tojó (db)<input name="f" type="number" inputmode="numeric" min="0"></label></div>
    <p class="muted" style="margin:6px 0 0">A nap a fenti dátum (${huDate(date)}).</p>
    <div class="acts"><button class="btn grow">Áthordás mentése</button></div></form></details>` : ''}`) : ''}
  ${d.stalls.length ? sec('tel', `<form class="box" id="farm"><h4>${ic('flame')}Gáz és itatás${by(d.farm?.user_name, d.farm?.updated_at)}</h4><div class="fields">
    <label class="f">Gázóra állása (m³)<input name="gas_meter" type="number" inputmode="decimal" step="any" min="0" value="${d.farm?.gas_meter ?? ''}" ${dis(can(d.farm?.user_id))}></label>
    <label class="f">Gáztartály töltöttsége (%)<input name="gas_tank_pct" type="number" inputmode="decimal" step="any" min="0" max="100" value="${d.farm?.gas_tank_pct ?? ''}" ${dis(can(d.farm?.user_id))}></label></div>
    <label class="f" style="margin-top:10px">Ha az itatás eltért a kiírástól<input name="medication" maxlength="200" placeholder="pl. csak 10-kor került be" value="${esc(d.farm?.medication || '')}" ${dis(can(d.farm?.user_id))}></label>
    ${can(d.farm?.user_id) ? '<div class="acts"><button class="btn grow">Mentés</button></div>' : roNote(false)}</form>
    ${d.silos.map(s => { const c = can(s.user_id); return `<form class="box" data-silo="${s.id}"><h4>${ic('silo')}${esc(s.name)} <small>kapacitás ${num(s.capacity_t)} t · ${s.user_name ? esc(s.user_name) : 'ma még nincs mérve'}</small></h4><div class="fields">
    <label class="f">Készlet most (t)<input name="level_t" type="number" inputmode="decimal" step="any" min="0" value="${s.level_t ?? ''}" ${dis(c)}></label>
    <label class="f">Ma beszállítva (t)<input name="delivered_t" type="number" inputmode="decimal" step="any" min="0" value="${s.delivered_t ?? ''}" ${dis(c)}></label></div>
    ${c ? '<div class="acts"><button class="btn grow">Mentés</button></div>' : roNote(false)}</form>`; }).join('') || '<p class="muted">Nincs siló beállítva.</p>'}`) : ''}
  ${d.stalls.length ? sec('suly', `<div class="card ${wday ? 'alert warn' : ''}" id="weigh"><b>${ic('scale')}${wday ? `Ma heti mérés: ${d.day / 7}. hét` : `Következő mérés: ${d.day < 7 ? 7 : Math.ceil((d.day + 1) / 7) * 7}. nap`}</b><span class="muted" style="display:block">Hetente, a betelepítés napjával azonos napon. Istállónként legalább 50 bakot és 50 tojót mérj, az átlagot írd be kilogrammban (pl. 0,155).</span></div>
    ${live.map(s => `<div class="box st"><div class="sth"><b>${esc(s.name)}</b></div>${['M', 'F'].map(sex => { const w = W(s.id, sex); const c = can(w?.user_id); return `<form data-weigh="${s.id}" data-sex="${sex}" class="grp"><div class="gl">${sex === 'M' ? 'Bak' : 'Tojó'} ${w?.user_name ? `<span class="muted">· ${esc(w.user_name)}</span>` : ''}</div><div class="fields">
    <label class="f">Átlagsúly (kg)<input name="avg_kg" type="number" inputmode="decimal" step="0.001" min="0.001" placeholder="0,000" value="${w?.avg_g != null ? +(w.avg_g / 1000).toFixed(3) : ''}" ${dis(c)}></label>
    <label class="f">Mért darab<input name="sample_n" type="number" inputmode="numeric" min="0" value="${w?.sample_n ?? ''}" ${dis(c)}></label></div>
    ${c ? '<div class="acts"><button class="btn sec grow">Mentés</button></div>' : roNote(false)}</form>`; }).join('')}</div>`).join('')}`) : ''}
  ${d.stalls.length && !worker ? sec('kii', `<div class="box"><h4>${ic('vit')}Vitamin, gyógyszer kiírása</h4>
    ${medAll.map(m => `<div class="row log"><div class="grow"><b>${esc(m.name)}</b> · ${esc(m.dose)} <span class="muted">${huDate(m.from)}${m.to !== m.from ? ' – ' + huDate(m.to) : ''}</span></div><button type="button" class="btn sec small" data-meddel="${m.id}">Törlés</button></div>`).join('')}
    <form id="md" style="margin-top:8px"><div class="fields">
    <label class="f">Vitamin / gyógyszer<input name="name" required maxlength="80" placeholder="pl. AD3E vitamin"></label>
    <label class="f">Adag<input name="dose" required maxlength="120" placeholder="pl. 1 l / 1000 l víz"></label>
    <label class="f">Első nap<input name="from" type="date" required value="${date}"></label>
    <label class="f">Utolsó nap<input name="to" type="date" required value="${date}"></label></div>
    <label class="f" style="margin-top:10px">Megjegyzés<input name="note" maxlength="300" placeholder="pl. reggel 6-kor a tartályba, 4 órán át"></label>
    <p class="muted" style="margin:6px 0 0">Mentéskor mindenki értesítést kap.</p>
    <div class="acts"><button class="btn grow">Kiírás</button></div></form></div>
`) : ''}`);
  document.querySelectorAll('#rt button').forEach(b => b.onclick = () => { S.rtab = b.dataset.t;
    document.querySelectorAll('#rt button').forEach(x => x.setAttribute('aria-pressed', x === b));
    document.querySelectorAll('section[data-r]').forEach(s => s.hidden = s.dataset.r !== b.dataset.t); });
  document.querySelectorAll('form[data-stall]').forEach(f => { const cz = f.querySelector('.cz'), upd = () => { cz.hidden = !(Number(f.elements.dead_male.value) + Number(f.elements.dead_female.value) > 0); };
    f.elements.dead_male.oninput = upd; f.elements.dead_female.oninput = upd;
    const tw = S.boot.settings.temp_warn || 3, tr = S.boot.settings.temp_red || 5;
    const chk = (el, low) => { el.classList.remove('inok', 'inwarn', 'inbad'); if (el.value === '' || d.temp_target == null) return; const dv = Number(el.value) - d.temp_target; if (low && dv > 0) return el.classList.add('inok'); const a = Math.abs(dv); el.classList.add(a >= tr ? 'inbad' : a >= tw ? 'inwarn' : 'inok'); };
    [['temp_am'], ['temp_pm'], ['temp_min', 1]].forEach(([n, low]) => { const el = f.elements[n]; el.oninput = () => chk(el, low); chk(el, low); });
    const hu = f.elements.hum; hu.oninput = () => { hu.classList.remove('inok', 'inwarn'); if (hu.value !== '') hu.classList.add(Number(hu.value) < 40 || Number(hu.value) > 80 ? 'inwarn' : 'inok'); }; hu.oninput(); });
  $('#dt').onchange = e => { S.date = e.target.value || null; route(); };
  document.querySelectorAll('[data-dq]').forEach(b => b.onclick = () => { S.date = b.dataset.dq === today ? null : b.dataset.dq; route(); });
  const val = (f, n) => f.elements[n].value;
  const send = async (f, path, method, body) => {
    const b = f.querySelector('button'); if (b) b.disabled = true;
    try { await api(path, { method, body }); toast('✓ Elmentve, ' + new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })); route(true); }
    catch (e) { toast(e.message, true); if (b) b.disabled = false; }
  };
  document.querySelectorAll('form[data-stall]').forEach(f => f.onsubmit = e => { e.preventDefault();
    send(f, `/entries/${f.dataset.stall}/${date}`, 'PUT', { dead_male: val(f, 'dead_male') || 0, dead_female: val(f, 'dead_female') || 0, water_meter: val(f, 'water_meter'), note: val(f, 'note'),
      temp_am: val(f, 'temp_am'), temp_pm: val(f, 'temp_pm'), temp_min: val(f, 'temp_min'), hum: val(f, 'hum'), causes: [...f.querySelectorAll('[name=ca]:checked')].map(x => x.value) }); });
  photoStrip($('#phr'), date, 'Fotók ezen a napon');
  scanBox($('#scanbox'));
  document.querySelectorAll('[data-phs]').forEach(inp => inp.onchange = async () => { const file = inp.files[0]; if (!file) return;
    try { toast('Kép feltöltése…'); const data = await shrink(file); await api('/photos', { method: 'POST', body: { data, date, stall: inp.dataset.phs, note: inp.closest('form').elements.note.value } }); toast('Fotó mentve'); route(true); }
    catch (e) { toast(e.message, true); } });
  const md = $('#md'); if (md) md.onsubmit = e => { e.preventDefault(); send(md, '/meds', 'POST', { name: val(md, 'name'), dose: val(md, 'dose'), from: val(md, 'from'), to: val(md, 'to'), note: val(md, 'note') }); };
  document.querySelectorAll('[data-meddel]').forEach(b => b.onclick = async () => { try { await api('/meds/' + b.dataset.meddel, { method: 'DELETE' }); toast('Kiírás törölve'); route(); } catch (e) { toast(e.message, true); } });
  const mv = $('#mv'); if (mv) mv.onsubmit = e => { e.preventDefault(); send(mv, '/moves', 'POST', { date, from: val(mv, 'from'), to: val(mv, 'to'), m: val(mv, 'm') || 0, f: val(mv, 'f') || 0 }); };
  document.querySelectorAll('[data-mvdel]').forEach(b => b.onclick = async () => { try { await api('/moves/' + b.dataset.mvdel, { method: 'DELETE' }); toast('Áthordás törölve'); route(); } catch (e) { toast(e.message, true); } });
  const ff = $('#farm'); if (ff) ff.onsubmit = e => { e.preventDefault(); send(ff, `/farm/${date}`, 'PUT', { gas_meter: val(ff, 'gas_meter'), gas_tank_pct: val(ff, 'gas_tank_pct'), medication: val(ff, 'medication') }); };
  document.querySelectorAll('form[data-silo]').forEach(f => f.onsubmit = e => { e.preventDefault(); send(f, `/silos/${f.dataset.silo}/readings/${date}`, 'PUT', { level_t: val(f, 'level_t'), delivered_t: val(f, 'delivered_t') || 0 }); });
  document.querySelectorAll('form[data-weigh]').forEach(f => f.onsubmit = e => { e.preventDefault(); send(f, '/weighings', 'PUT', { stall_id: f.dataset.weigh, sex: f.dataset.sex, date, avg_g: val(f, 'avg_kg') === '' ? '' : Math.round(Number(val(f, 'avg_kg')) * 1000), sample_n: val(f, 'sample_n') || 0 }); });
}

// ---------- Feladatok ----------
async function vFel() {
  const date = S.tdate || S.boot.today;
  const tasks = await api('/tasks?date=' + date);
  const me = S.boot.me;
  const users = S.boot.users.filter(u => u.active);
  const done = tasks.filter(t => t.done).length;
  shell(`
  <div class="row" style="margin-top:14px"><label class="f grow">Nap<input type="date" id="td" value="${date}"></label>
  <div class="muted" style="align-self:flex-end;padding-bottom:10px">${done} / ${tasks.length} kész</div></div>
  <div id="ics"></div>
  ${tasks.length ? '' : '<div class="empty">Erre a napra nincs feladat.</div>'}
  ${tasks.map(t => { const c = me.role !== 'worker' || !t.assignee_id || t.assignee_id === me.id;
    return `<div class="task ${t.done ? 'done' : ''}"><input type="checkbox" data-id="${t.id}" ${t.done ? 'checked' : ''} ${c ? '' : 'disabled'} aria-label="Kész">
    <div class="grow"><div class="t">${t.at ? `<span class="pill">${esc(t.at)}</span> ` : ''}${esc(t.title)}</div><div class="s">${t.assignee ? esc(t.assignee) : 'bárki'}${t.done ? ` · kész: ${esc(t.done_by_name || '')}, ${new Date(t.done_at).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' })}` : ''}${c ? '' : ' · nem a te feladatod'}</div></div>
    ${isMgr() ? `<button class="x" data-del="${t.id}" aria-label="Törlés">×</button>` : ''}</div>`; }).join('')}
  ${isMgr() ? `<form class="box" id="nt" style="margin-top:16px"><h4>Új feladat</h4><div class="fields">
    <label class="f" style="grid-column:1/-1">Feladat<input name="title" maxlength="200" required placeholder="pl. Itatók tisztítása, 1–3. istálló"></label>
    <label class="f">Kinek<select name="assignee_id"><option value="">Bárki</option>${users.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label>
    <label class="f">Hány napig ismétlődjön<input name="repeat_days" type="number" min="1" max="60" value="1"></label>
    <label class="f" style="grid-column:1/-1">Időpont(ok), nem kötelező<input name="at" inputmode="numeric" placeholder="pl. 22:00, 01:00, 03:30"></label></div>
    <p class="muted" style="margin:6px 0 0">Éjjel többször is ki lehet írni: minden időpont külön feladat lesz. Az éjfél és reggel 6 közötti időpontok a kiválasztott nap utáni hajnalra kerülnek. A dolgozó a Feladatok oldalon egy gombbal beteheti a telefonja naptárába, ébresztéssel.</p>
    <button class="btn small" style="margin-top:10px">Kiírás</button></form>` : ''}`);
  $('#td').onchange = e => { S.tdate = e.target.value || null; route(); };
  icsBox($('#ics'));
  document.querySelectorAll('.task input[type=checkbox]').forEach(c => c.onchange = async () => {
    try { await api('/tasks/' + c.dataset.id, { method: 'PATCH', body: { done: c.checked } }); toast(c.checked ? 'Kész, rögzítve a neveddel' : 'Visszavonva'); route(); }
    catch (e) { toast(e.message, true); c.checked = !c.checked; } });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Törlés?'; b.style.fontSize = '14px'; return; }
    try { await api('/tasks/' + b.dataset.del, { method: 'DELETE' }); toast('Törölve'); route(); } catch (e) { toast(e.message, true); } });
  const nf = $('#nt'); if (nf) nf.onsubmit = async e => { e.preventDefault();
    try { await api('/tasks', { method: 'POST', body: { title: nf.title.value, date, assignee_id: nf.assignee_id.value || null, repeat_days: Number(nf.repeat_days.value) || 1, at: nf.at.value } }); toast('Feladat kiírva'); route(); }
    catch (er) { toast(er.message, true); } };
}

// ---------- Beosztás ----------
async function vBea() {
  const today = S.boot.today;
  const start = S.wstart || addDays(today, -weekday(today));
  const days = [...Array(7)].map((_, i) => addDays(start, i));
  const yr = (S.lyear || today.slice(0, 4));
  const [cr, lv, lv2] = await Promise.all([api('/crew'), api('/leaves?year=' + yr), start.slice(0, 4) !== days[6].slice(0, 4) || start.slice(0, 4) !== yr ? api('/leaves?year=' + days[6].slice(0, 4)) : null]);
  const wkLeaves = [...lv.list, ...(lv2 ? lv2.list : [])];
  const onLeave = (uid, d) => wkLeaves.find(l => l.user_id === uid && l.status !== 'no' && l.from <= d && l.to >= d);
  const users = S.boot.users.filter(u => u.active);
  const crew = users.filter(u => cr.ids.includes(u.id)), rest = users.filter(u => !cr.ids.includes(u.id));
  const inRot = d => cr.periods.some(p => d >= p.from && d <= p.to);
  const shipOn = d => cr.ships.filter(x => x.date === d);
  const upShips = cr.ships.filter(x => x.date >= today);
  const mg = isMgr();
  shell(`
  <h2>Beosztás</h2>
  <p class="muted" style="margin:0">Rotáció alatt minden nap <b>${esc(cr.at)}–${esc(cr.to)}</b> dolgozik: ${crew.length ? crew.map(u => esc(u.name)).join(', ') : 'még nincs kijelölve'}. Szervizperiódusban nincs beosztás.</p>
  ${upShips.length ? `<div class="card" style="margin-top:12px">${ic('truck')} <b>Elszállítás</b>${upShips.slice(0, 3).map(x => `<div>${huDate(x.date)}${x.at ? ', ' + esc(x.at) : ''}${x.note ? ' · <span class="muted">' + esc(x.note) + '</span>' : ''}</div>`).join('')}</div>` : ''}
  <div class="row" style="margin-top:14px;justify-content:space-between"><button class="btn sec small" id="pw">‹ Előző</button><b>${huDate(start).slice(6)} – ${huDate(days[6]).slice(6)}</b><button class="btn sec small" id="nw">Következő ›</button></div>
  <div class="scroll" style="margin-top:10px"><table class="sched"><thead><tr><th>Név</th>${days.map(d => `<th${d === today ? ' style="color:var(--green)"' : ''}>${DAYS[weekday(d)]}<br>${d.slice(8)}${shipOn(d).length ? '<br>' + ic('truck') : ''}</th>`).join('')}</tr></thead><tbody>
  ${crew.map(u => `<tr><td title="${esc(u.name)}">${esc(u.name.trim().split(/\s+/).slice(-1)[0])}</td>${days.map(d => { const L = onLeave(u.id, d); if (L) return `<td><span class="sh L${L.status === 'wait' ? ' q' : ''}" title="Szabadság">${L.status === 'wait' ? 'Sz?' : 'Sz'}</span></td>`;
    return inRot(d) ? `<td><span class="sh D" style="width:auto;min-width:34px;padding:0 3px;font-size:12px">${esc(cr.at.replace(/^0/, ''))}</span></td>` : '<td><span class="sh">–</span></td>'; }).join('')}</tr>`).join('')}
  </tbody></table></div>
  <div class="legend"><span><span class="sh D" style="width:auto;padding:0 6px;height:auto">${esc(cr.at.replace(/^0/, ''))}</span> munkaidő ${esc(cr.at)}–${esc(cr.to)}</span><span><span class="sh L" style="width:auto;padding:0 6px;height:auto">Sz</span> szabadság</span><span>– szervizperiódus</span><span>${ic('truck')} elszállítás</span></div>
  ${rest.length ? `<p class="muted" style="font-size:14px">Nincsenek beosztva: ${rest.map(u => esc(u.name)).join(', ')}.</p>` : ''}
  ${mg ? `<details class="sec" id="shd"><summary>${ic('truck')} Elszállítás ütemezése</summary><form id="shf"><div class="fields">
    <label class="f">Nap<input name="date" type="date" required min="${today}"></label><label class="f">Időpont<input name="at" type="time" value="06:00"></label>
    <label class="f" style="grid-column:1/-1">Megjegyzés<input name="note" maxlength="200" placeholder="pl. 2 kamion, hízlalda: …"></label></div>
    <p class="muted" style="margin:6px 0 0">Az elszállítás napjáig tart a rotáció beosztása. Előző este 18-kor és aznap reggel értesítést kap mindenki.</p>
    <div class="acts"><button class="btn grow">Ütemezés</button></div></form>
    ${cr.ships.filter(x => x.date >= addDays(today, -30)).map(x => `<div class="row log"><div class="grow"><b>${huDate(x.date)}${x.at ? ', ' + esc(x.at) : ''}</b> <span class="muted">${esc(x.note)}</span></div><button class="btn sec small" data-shdel="${x.id}">Törlés</button></div>`).join('')}</details>
  <details class="sec"><summary>Ki dolgozik minden nap?</summary><form id="crf"><div class="chips">${users.map(u => `<label class="chip"><input type="checkbox" name="ids" value="${u.id}" ${cr.ids.includes(u.id) ? 'checked' : ''}><span>${esc(u.name)}</span></label>`).join('')}</div>
    <div class="fields"><label class="f">Kezdés<input name="at" type="time" value="${esc(cr.at)}"></label><label class="f">Vége<input name="to" type="time" value="${esc(cr.to)}"></label></div>
    <div class="acts"><button class="btn grow">Mentés</button></div></form></details>` : ''}
  <h3 id="szab">Szabadság ${yr}</h3>
  <details class="sec" id="lvd"><summary>${isMgr() ? '+ Szabadság beírása' : '+ Szabadság kérése'}</summary><form id="lvf"><div class="fields">
    ${isMgr() ? `<label class="f" style="grid-column:1/-1">Kinek<select name="user_id">${users.map(u => `<option value="${u.id}" ${u.id === S.boot.me.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>` : ''}
    <label class="f">Első nap<input name="from" type="date" required min="${today}"></label><label class="f">Utolsó nap<input name="to" type="date" required min="${today}"></label>
    <label class="f" style="grid-column:1/-1">Megjegyzés<input name="note" maxlength="200" placeholder="pl. családi esemény"></label></div>
    <p class="muted" id="lvn" style="margin:6px 0 0">${isMgr() ? 'A vezető által beírt szabadság azonnal jóváhagyott.' : 'A tulaj és a telepvezető értesítést kap, és jóváhagyja.'} Minden nap számít, hétvége is, mert a telep minden nap működik.</p>
    <div class="acts"><button class="btn grow">${isMgr() ? 'Beírás' : 'Kérés elküldése'}</button></div></form></details>
  ${lv.list.filter(l => l.status === 'wait' && (isMgr() || l.user_id === S.boot.me.id)).length ? `<h4>Jóváhagyásra vár</h4>${lv.list.filter(l => l.status === 'wait' && (isMgr() || l.user_id === S.boot.me.id)).map(l => `<div class="row log"><div class="grow"><b>${esc(l.name)}</b> · ${huDate(l.from)}${l.to !== l.from ? ' – ' + huDate(l.to) : ''} <span class="muted">(${l.days} nap)${l.note ? ' · ' + esc(l.note) : ''}</span></div>
    ${isMgr() ? `<button class="btn small" data-lok="${l.id}">Jóváhagy</button> <button class="btn sec small" data-lno="${l.id}">Elutasít</button>` : `<button class="btn sec small" data-lcan="${l.id}">Visszavon</button>`}</div>`).join('')}` : ''}
  <div class="scroll" style="margin-top:10px"><table><thead><tr><th>Név</th><th class="n">Éves keret</th><th class="n">Kivett</th><th class="n">Kérve</th><th class="n">Maradt</th></tr></thead><tbody>
  ${lv.per.filter(p => isMgr() || p.user_id === S.boot.me.id).map(p => `<tr><td>${esc(p.name)}</td><td class="n">${S.boot.me.role === 'owner' ? `<input class="lvd" data-u="${p.user_id}" type="number" min="0" max="365" value="${p.total}" style="width:64px;text-align:right" aria-label="Éves keret">` : p.total}</td><td class="n">${p.used}</td><td class="n">${p.pending || ''}</td><td class="n"><b style="color:${p.left < 0 ? 'var(--red)' : 'inherit'}">${p.left}</b></td></tr>`).join('')}
  </tbody></table></div>
  ${lv.list.filter(l => l.status !== 'wait' && (isMgr() || l.user_id === S.boot.me.id)).length ? `<details style="margin-top:10px"><summary>Összes ${yr}-es szabadság</summary>${lv.list.filter(l => l.status !== 'wait' && (isMgr() || l.user_id === S.boot.me.id)).map(l => `<div class="row log"><div class="grow">${esc(l.name)} · ${huDate(l.from)}${l.to !== l.from ? ' – ' + huDate(l.to) : ''} <span class="muted">(${l.days} nap) · ${l.status === 'ok' ? 'jóváhagyva' : 'elutasítva'}</span></div>${isMgr() ? `<button class="btn sec small" data-lcan="${l.id}">Törlés</button>` : ''}</div>`).join('')}</details>` : ''}
  <div class="row" style="margin-top:10px;justify-content:space-between"><button class="btn sec small" id="lpy">‹ ${Number(yr) - 1}</button><button class="btn sec small" id="lny">${Number(yr) + 1} ›</button></div>`);
  const lf = $('#lvf'); lf.onsubmit = async e => { e.preventDefault(); const btn = lf.querySelector('button'); btn.disabled = true;
    try { await api('/leaves', { method: 'POST', body: { user_id: lf.user_id ? lf.user_id.value : undefined, from: lf.from.value, to: lf.to.value || lf.from.value, note: lf.note.value } }); toast(isMgr() ? 'Szabadság beírva' : 'Kérés elküldve'); route(true); }
    catch (er) { toast(er.message, true); btn.disabled = false; } };
  lf.from.onchange = () => { if (!lf.to.value || lf.to.value < lf.from.value) lf.to.value = lf.from.value; lf.to.min = lf.from.value; };
  const lact = (sel, body, msg) => document.querySelectorAll(sel).forEach(b => b.onclick = async () => { try { await api('/leaves/' + Object.values(b.dataset)[0], { method: 'PATCH', body }); toast(msg); route(true); } catch (e) { toast(e.message, true); } });
  lact('[data-lok]', { ok: true }, 'Jóváhagyva'); lact('[data-lno]', { ok: false }, 'Elutasítva'); lact('[data-lcan]', { cancel: true }, 'Törölve');
  document.querySelectorAll('.lvd').forEach(i => i.onchange = async () => { try { await api('/users/' + i.dataset.u, { method: 'PATCH', body: { leave_days: Number(i.value) } }); toast('Keret mentve'); route(true); } catch (e) { toast(e.message, true); } });
  $('#lpy').onclick = () => { S.lyear = String(Number(yr) - 1); route(true); }; $('#lny').onclick = () => { S.lyear = String(Number(yr) + 1); route(true); };
  $('#pw').onclick = () => { S.wstart = addDays(start, -7); route(); };
  $('#nw').onclick = () => { S.wstart = addDays(start, 7); route(); };
  if (mg) {
    const sf = $('#shf'); sf.onsubmit = async e => { e.preventDefault(); try { await api('/ships', { method: 'POST', body: { date: sf.date.value, at: sf.at.value, note: sf.note.value } }); toast('Elszállítás ütemezve'); route(true); } catch (er) { toast(er.message, true); } };
    document.querySelectorAll('[data-shdel]').forEach(x => x.onclick = async () => { try { await api('/ships/' + x.dataset.shdel, { method: 'DELETE' }); toast('Törölve'); route(true); } catch (er) { toast(er.message, true); } });
    const cf = $('#crf'); cf.onsubmit = async e => { e.preventDefault(); try { await api('/crew', { method: 'PUT', body: { ids: [...cf.querySelectorAll('[name=ids]:checked')].map(x => x.value), at: cf.at.value, to: cf.to.value } }); toast('Beosztás mentve'); route(true); } catch (er) { toast(er.message, true); } };
  }
}

// ---------- Elemzés ----------
function lineChart(svg, series, opt) {
  let geo = null;
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const L = 44, R = opt.right ?? 12, T = 10, B = 26, iw = W - L - R, ih = H - T - B;
    const xmax = Math.max(2, ...series.map(s => s.data.length)) - 1;
    const vals = series.flatMap(s => s.data.filter(v => v != null));
    const ymin = opt.ymin ?? 0;
    const ymax = opt.ymax || Math.max(ymin + 0.1, ...vals) * (ymin ? 1.03 : 1.08);
    const x = i => L + i / xmax * iw, y = v => T + ih - (v - ymin) / (ymax - ymin) * ih;
    let g = '';
    const step = opt.ystep(ymax - ymin);
    for (let v = ymin; v <= ymax + 1e-9; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${opt.yfmt(v)}</text>`;
    const xs = opt.xs ? opt.xs(xmax, W) : W < 480 && xmax > 28 ? 14 : 7;
    for (let i = 0; i <= xmax; i += xs) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${i + (opt.x0 ?? 1)}.</text>`;
    for (const s of series) {
      if (s.band) { g += `<rect x="${L}" width="${iw}" y="${y(Math.min(ymax, s.band[1]))}" height="${Math.max(0, y(Math.max(ymin, s.band[0])) - y(Math.min(ymax, s.band[1])))}" fill="${s.color}" opacity=".12"/>`; continue; }
      if (s.bars) { const bw = Math.max(2, Math.min(18, iw / (xmax + 1) - 2));
        s.data.forEach((v, i) => { if (!v) return; const h = Math.max(v > 0 ? 2 : 0, y(ymin) - y(v)), rx = Math.min(4, bw / 2, h / 2);
          g += `<path d="M${(x(i) - bw / 2).toFixed(1)} ${y(ymin)}v${-(h - rx)}q0 ${-rx} ${rx} ${-rx}h${bw - 2 * rx}q${rx} 0 ${rx} ${rx}v${h - rx}z" fill="${s.color}"/>`; }); continue; }
      if (s.dots) { s.data.forEach((v, i) => { if (v != null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="${s.r || 4.5}" fill="${s.color}" stroke="var(--card)" stroke-width="1.5"/>`; }); continue; }
      const p = s.data.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
      if (p.length === 1 && opt.tip) g += `<circle cx="${p[0][0]}" cy="${p[0][1]}" r="4" fill="${s.color}"/>`;
      if (p.length < 2) continue;
      g += `<path d="${p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="${s.w || 1.5}" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''} ${s.op ? `stroke-opacity="${s.op}"` : ''}/>`;
      if (s.label) { const q = p[p.length - 1]; g += `<text x="${Math.min(q[0] + 6, W - 4)}" y="${q[1] + 4}" style="fill:var(--ink);font-weight:600" text-anchor="${q[0] + 60 > W ? 'end' : 'start'}">${esc(s.label)}</text>`; }
    }
    g += '<g class="tipg"></g>';
    svg.innerHTML = g; geo = { x, y, L, R, T, ih, W, xmax, iw };
  };
  draw(); new ResizeObserver(draw).observe(svg);
  if (!opt.tip) return;
  // érintésre / egérrel: függőleges vonal és a nap összes értéke
  const show = ev => { if (!geo) return; const r = svg.getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
    const i = Math.max(0, Math.min(geo.xmax, Math.round((px - geo.L) / geo.iw * geo.xmax))), rows = series.filter(s => s.name && s.data[i] != null);
    const tg = svg.querySelector('.tipg'); if (!tg) return;
    const lines = [opt.tip(i), ...rows.map(s => `${s.name}: ${(s.fmt || opt.vfmt)(s.data[i])}`)];
    const bw = Math.max(...lines.map(t => t.length)) * 7.4 + 16, bh = lines.length * 18 + 10, bx = geo.x(i) + 10 + bw > geo.W - 4 ? geo.x(i) - 10 - bw : geo.x(i) + 10;
    tg.innerHTML = `<line x1="${geo.x(i)}" x2="${geo.x(i)}" y1="${geo.T}" y2="${geo.T + geo.ih}" stroke="var(--mute)" stroke-dasharray="3 3"/>` +
      rows.filter(s => !s.bars && !s.band).map(s => `<circle cx="${geo.x(i)}" cy="${geo.y(s.data[i])}" r="4.5" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`).join('') +
      `<rect x="${bx}" y="${geo.T}" width="${bw}" height="${bh}" rx="8" fill="var(--card2)" stroke="var(--line)"/>` +
      lines.map((t, k) => `<text x="${bx + 8}" y="${geo.T + 20 + k * 18}" style="fill:${k ? 'var(--ink)' : 'var(--mute)'};font-size:13px${k ? '' : ';font-weight:600'}" text-anchor="start">${esc(t)}</text>`).join(''); };
  svg.addEventListener('pointerdown', show); svg.addEventListener('pointermove', show); svg.addEventListener('touchmove', e => { show(e); }, { passive: true });
  svg.addEventListener('pointerleave', () => { const tg = svg.querySelector('.tipg'); if (tg) tg.innerHTML = ''; });
  svg.style.touchAction = 'pan-y';
}
async function vEle() {
  const a = await api('/analysis');
  const rots = a.rotations.filter(r => r.days > 0);
  const part = r => r.incomplete || r.days < 30;
  const done = rots.filter(r => !r.active && !part(r));
  const best = done.length ? done.reduce((p, c) => p.pct < c.pct ? p : c) : null;
  const worst = done.length ? done.reduce((p, c) => p.pct > c.pct ? p : c) : null;
  const act = rots.find(r => r.active);
  const f = a.feed, g = a.growth;
  shell(`
  <div class="tabs" id="et"><button data-t="het" aria-pressed="true">Heti mutatók</button><button data-t="rot" aria-pressed="false">Rotációk</button><button data-t="nov" aria-pressed="false">Növekedés</button><button data-t="tak" aria-pressed="false">Takarmány</button></div>
  <section data-s="het"><h2>Heti fajlagos mutatók</h2><p class="muted">Madaranként. A takarmány a silóleolvasásokból számolódik (ha nincs, a normából becsült); a takarmányhasznosítás a súlyméréskor látszik.</p>${a.rotation ? weekCards(a.weekly) : '<div class="empty">Nincs aktív rotáció.</div>'}</section>
  <section data-s="rot" hidden>
    <h2>${best ? `A legjobb rotáció a ${esc(best.name)}: ${num(best.pct, 2)}% elhullás` : 'Rotációk összehasonlítása'}</h2>
    <p class="muted">Göngyölt elhullás életnap szerint. ${act ? 'Zöld vastag: a mostani rotáció.' : ''}</p>
    <div class="fig"><svg id="c1"></svg></div>
    <div class="legend"><span style="color:var(--green)">━ ${act ? 'mostani' : 'legjobb'}</span><span style="color:var(--red)">━ leggyengébb</span><span>┅ átlag</span><span>━ többi</span></div>
    <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Betelepítés</th><th class="n hs">Madár</th><th class="n">Nap</th><th class="n hs">Elhullás</th><th class="n">Bak %</th><th class="n">Tojó %</th><th class="n">Össz %</th></tr></thead><tbody>
    ${[...rots].sort((p, q) => part(p) - part(q) || p.pct - q.pct).map(r => `<tr><td>${esc(r.name)}${r.active ? ' (most)' : part(r) ? ' *' : ''}</td><td class="n hs">${num(r.placed)}</td><td class="n">${r.days}</td><td class="n hs">${num(r.dead)}</td><td class="n">${num(r.pct_male, 2)}</td><td class="n">${num(r.pct_female, 2)}</td><td class="n"><b style="color:${r === best ? 'var(--green)' : r === worst ? 'var(--red)' : 'inherit'}">${num(r.pct, 2)}</b></td></tr>`).join('')}
    </tbody></table></div><p class="muted">* hiányos rotáció: nincs a diagramon és az átlagban, csak a napi riasztási határokhoz használja az app, azokra a napokra, amelyek megvannak.</p>
    ${a.norms && a.norms.bands.some(b => b.p90 != null) ? `<h3>Elhullási riasztás életkor szerint</h3>
    <p class="muted">A korábbi ${a.norms.rotations} rotáció napi elhullásából számolva, 10 000 madárra, egy napra. Sárga figyelmeztetés jön, ha egy istállóban a napi elhullás a szokásos fölött van (10 napból csak 1-en volt ennyi). Piros riasztás jön, ha több, mint amennyi eddig ebben a korban bármelyik napon volt. 3 db alatt nincs riasztás. Minden lezárt rotációval pontosodik.</p>
    <div class="scroll"><table><thead><tr><th>Kor</th><th class="n">Általában</th><th class="n">Sárga felett</th><th class="n">Piros felett</th></tr></thead><tbody>
    ${a.norms.bands.filter(b => b.p90 != null).map(b => `<tr><td>${b.to >= 999 ? b.from + '. naptól' : b.from + '–' + b.to + '. nap'}</td><td class="n">${num(b.med * 1e4, 1)}</td><td class="n">${num(b.p90 * 1e4, 1)}</td><td class="n">${num(b.max * 1e4, 1)}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
  </section>
  <section data-s="nov" hidden>
    <h2>Növekedési görbe</h2>
    ${g ? `<p class="muted">Célsúly (vonal) és mért átlagsúly (pont) életnap szerint, kg. A célgörbe a Beállításokban átírható.</p>
    <div class="fig"><svg id="c2"></svg></div>
    <div class="legend"><span style="color:var(--night)">━ bak cél</span><span style="color:var(--red)">━ tojó cél</span><span>● mért</span></div>
    <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Nap</th><th>Istálló</th><th>Nem</th><th class="n">Mért (kg)</th><th class="n">Cél (kg)</th><th class="n">Eltérés</th></tr></thead><tbody>
    ${g.measured.length ? [...g.measured].reverse().map(m => `<tr><td>${m.day}.</td><td>${esc(m.stall)}</td><td>${m.sex === 'M' ? 'bak' : 'tojó'}</td><td class="n">${num(m.avg_g / 1000, 3)}</td><td class="n">${num(m.target_kg, 3)}</td><td class="n" style="color:${m.dev_pct < -5 ? 'var(--red)' : m.dev_pct > 0 ? 'var(--green)' : 'inherit'}">${m.dev_pct > 0 ? '+' : ''}${num(m.dev_pct, 1)}%</td></tr>`).join('') : '<tr><td colspan="6" class="muted">Még nincs súlymérés. A Rögzítés › Súlymérés alatt vihető fel.</td></tr>'}
    </tbody></table></div>` : '<div class="empty">Nincs aktív rotáció.</div>'}
  </section>
  <section data-s="tak" hidden>
    <h2>Takarmány</h2>
    ${f ? `<div class="kpis">
      <div class="kpi"><div class="l">Most</div><div class="v">${f.current_phase ? esc(f.current_phase.name) : '–'}</div><div class="d">${f.day}. életnap</div></div>
      <div class="kpi"><div class="l">Következő fázis</div><div class="v">${f.next_phase ? esc(f.next_phase.name) : '–'}</div><div class="d">${f.next_phase_date ? huDate(f.next_phase_date) : ''}</div></div>
      <div class="kpi"><div class="l">Készlet a silókban</div><div class="v">${num(f.stock_t, 1)} t</div><div class="d">napi igény kb. ${num(f.model_daily_t, 2)} t</div></div>
      <div class="kpi"><div class="l">Elfogy</div><div class="v">${f.model_runout_date ? huDate(f.model_runout_date).slice(6) : 'kitart'}</div><div class="d">${f.model_runout_date ? 'a célgörbe szerinti igénnyel' : 'az előnevelés végéig'}</div></div></div>
    <h3>Hátralévő igény fázisonként</h3>
    <div class="scroll"><table><thead><tr><th>Fázis</th><th>Napok</th><th class="hs">Kezdés</th><th class="n">kg/db</th><th class="n">Össz. t</th><th class="n">Hátra t</th></tr></thead><tbody>
    ${f.per_phase.map(p => `<tr><td>${esc(p.name)}</td><td style="white-space:nowrap">${p.from_day}–${p.to_day}.</td><td class="hs">${huDate(p.start_date)}</td><td class="n">${num(p.kg_bird, 2)}</td><td class="n">${num(p.total_t, 1)}</td><td class="n">${num(p.remaining_t, 1)}</td></tr>`).join('')}
    <tr><td><b>Összesen</b></td><td></td><td class="hs"></td><td class="n"><b>${num(f.per_phase.reduce((a, p) => a + p.kg_bird, 0), 2)}</b></td><td class="n"><b>${num(f.per_phase.reduce((a, p) => a + p.total_t, 0), 1)}</b></td><td class="n"><b>${num(f.remaining_total_t, 1)}</b></td></tr></tbody></table></div>
    <p class="muted">A mostani élő létszámmal (${num(f.alive.M)} bak, ${num(f.alive.F)} tojó) számol: Indító 1 madaranként ${num(S.boot.settings.feed_w14_kg, 2)} kg, Indító 2 ${num(S.boot.settings.feed_w56_kg, 2)} kg, napokra az Aviagen B.U.T. 6 görbe szerint elosztva. A fázisok napjai és a kg-ok a Beállításokban átírhatók.</p>
    <div class="fig" style="height:220px"><svg id="c3"></svg></div>
    <p class="muted">Várható napi takarmányigény (t) életnap szerint.</p>` : '<div class="empty">Nincs aktív rotáció.</div>'}
  </section>`);
  const avg = a.avg_cum;
  const ser = rots.filter(r => r !== best && r !== worst && !r.active && !part(r)).map(r => ({ data: r.cum, color: 'var(--mute)', op: .35 }));
  ser.push({ data: avg, color: 'var(--ink)', dash: 1, w: 1.5, label: avg.length ? 'átlag' : '' });
  if (worst) ser.push({ data: worst.cum, color: 'var(--red)', w: 2.5, label: worst.name });
  if (best && (!act)) ser.push({ data: best.cum, color: 'var(--green)', w: 2.5, label: best.name });
  if (best && act) ser.push({ data: best.cum, color: 'var(--green)', w: 1.5, op: .6, dash: 0 });
  if (act) ser.push({ data: act.cum, color: 'var(--green)', w: 3.5, label: 'most' });
  const drawC1 = () => { if (!$('#c1').innerHTML) lineChart($('#c1'), ser, { right: 84, ystep: m => m > 2 ? .5 : .25, yfmt: v => num(v, v % 1 ? 1 : 0) + '%' }); };
  document.querySelectorAll('#et button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#et button').forEach(x => x.setAttribute('aria-pressed', x === b));
    document.querySelectorAll('section[data-s]').forEach(s => s.hidden = s.dataset.s !== b.dataset.t);
    if (b.dataset.t === 'rot') drawC1();
    if (b.dataset.t === 'nov' && g && !$('#c2').innerHTML) {
      const lastM = Math.max(0, ...g.measured.map(m => m.day));
      const days = Math.min(g.target.M.length, Math.max(21, (f ? f.day : 0) + 14, lastM + 14));
      const md = sx => { const arr = Array(days).fill(null); g.measured.filter(m => m.sex === sx && m.day >= 0 && m.day < days).forEach(m => arr[m.day] = m.avg_g / 1000); return arr; };
      lineChart($('#c2'), [{ data: g.target.M.slice(0, days), color: 'var(--night)', w: 2.5, label: 'bak' }, { data: g.target.F.slice(0, days), color: 'var(--red)', w: 2.5, label: 'tojó' },
        { data: md('M'), color: 'var(--night)', dots: 1 }, { data: md('F'), color: 'var(--red)', dots: 1 }], { x0: 0, right: 44, ystep: m => m > 4 ? 1 : m > 1.5 ? .5 : .25, yfmt: v => num(v, 2) });
    }
    if (b.dataset.t === 'tak' && f && !$('#c3').innerHTML && f.daily.length) {
      const arr = Array(f.daily[f.daily.length - 1].day).fill(null); f.daily.forEach(x => arr[x.day - 1] = x.t);
      lineChart($('#c3'), [{ data: arr, color: 'var(--straw)', w: 3 }], { ystep: m => m > 4 ? 1 : m > 1 ? .5 : .1, yfmt: v => num(v, 1) });
    }
  });
}

// heti fajlagos mutatók kártyákon (telefonon olvasható)
function weekCards(ws) { if (!ws || !ws.length) return '<p class="muted">Még nincs egy teljes hét sem.</p>';
  const c = (l, v, x) => `<span><small>${l}</small><b>${v}</b>${x ? `<i>${x}</i>` : ''}</span>`;
  return `<div class="wks">${[...ws].reverse().map(w => `<div class="wk"><div class="wkh"><b>${w.week}. hét</b><span class="muted">${w.from_day}–${w.to_day}. nap${w.full ? '' : ' · folyamatban'}</span></div><div class="wkg">
    ${c('Elhullás', num(w.mort_pct, 2) + '%', 'össz. ' + num(w.cum_mort_pct, 2) + '%')}
    ${c('Átlagsúly', w.w_mix_g != null ? kg(w.w_mix_g) : '–', w.w_male_g ? `B ${num(w.w_male_g / 1000, 3)} · T ${num((w.w_female_g || 0) / 1000, 3)}` : 'nincs mérés')}
    ${c('Napi gyarapodás', w.adg_g != null ? kg(w.adg_g) : '–', 'madaranként')}
    ${c('Takarmány', num(w.feed_kg_bird, 2) + ' kg', (w.feed_est ? 'becsült · ' : '') + 'eddig ' + num(w.cum_feed_kg_bird, 2))}
    ${c('Takarmányhaszn.', w.fcr != null ? num(w.fcr, 2) : '–', 'kg takarmány / kg')}
    ${c('Víz', w.water_l_bird != null ? num(w.water_l_bird, 2) + ' l' : '–', w.water_feed ? 'víz:takarmány ' + num(w.water_feed, 1) : 'madaranként')}
  </div></div>`).join('')}</div>`; }

// ---------- Több ----------
async function vTob() {
  const me = S.boot.me;
  const LI = { heti: 'rep', zaro: 'rep', naplo: 'log', vet: 'vet', szall: 'truck', fert: 'clean', beall: 'gear' };
  const lnk = ([h, t, d]) => `<a class="lnk" href="#${h}">${ic(LI[h], 'big')}<span><b>${t}</b><small>${d}</small></span><i>›</i></a>`;
  shell(`<h2>Több</h2>
  <h3>Jelentések</h3><div class="lnks">${[['zaro', 'Rotáció összesítő', 'Minden adat egy oldalon, nyomtatható'], ...(isMgr() ? [['heti', 'Heti jelentés (Excel)', 'A hét minden adata egy Excel-fájlban'], ['naplo', 'Napló', 'Ki, mit, mikor írt be']] : [])].map(lnk).join('')}</div>
  <h3>Telep</h3><div class="lnks">${[['vet', 'Állatorvosi napló', 'Kezelés, vakcina, várakozási idő'], ['szall', 'Takarmányszállítások', 'Szállítólevelek, mennyiségek'], ['fert', 'Takarítás, fertőtlenítés', 'Lista két rotáció között']].map(lnk).join('')}</div>
  <h3>Fiók</h3><div class="lnks">${lnk(['beall', isMgr() ? 'Beállítások' : 'Profilom', isMgr() ? 'Dolgozók, rotációk, silók, határok' : 'Jelszócsere, a csapat'])}</div>

  <div class="card" style="margin-top:12px"><b>${esc(me.name)}</b> · ${ROLE[me.role]}<div class="muted">Minden beírásod a neveddel és az idővel együtt kerül a naplóba.</div></div>
  <h3>Értesítések a telefonra</h3>${pushCard(me)}
  <h3>Telepítés</h3><div id="inst"></div>
  <button class="btn sec w" id="lo" style="margin-top:14px">Kijelentkezés</button>`);
  installBox($('#inst'), true);
  $('#lo').onclick = () => EF.logout();
  const tb = $('#ntest'); if (tb) tb.onclick = () => { EF.ntfy(tb.dataset.t, 'Eszes Farm', 'Szia ' + me.name + '! Működnek az értesítések. 🦃'); toast('Próbaüzenet elküldve'); };
  document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Kimásolva'); } catch { toast('Nem sikerült másolni, írd be kézzel.', true); } });
}
function pushCard(me) {
  const p = (EF.S.config.people || {})[me.id] || {}, topic = p.topic, farm = EF.S.config.farmTopic;
  if (!topic) return '<p class="muted">Nincs még értesítési csatornád. Szólj a tulajnak.</p>';
  const row = (t, l) => `<div class="row" style="gap:8px;margin-top:6px"><code style="flex:1;overflow-wrap:anywhere;background:var(--bg);padding:6px 8px;border-radius:8px">${esc(t)}</code><button class="btn sec small" data-copy="${esc(t)}">Másol</button></div><div class="muted" style="font-size:13px">${l}</div>`;
  return `<div class="card"><b>Így kapsz értesítést és ébresztőt</b>
  <ol style="margin:6px 0 0;padding-left:20px"><li>Töltsd le az ingyenes <b>ntfy</b> appot (App Store vagy Google Play).</li><li>Az appban nyomd meg a <b>+</b> gombot, és írd be ezt a csatornanevet:</li></ol>
  ${row(topic, 'A saját csatornád: új feladat, időzített ébresztő.')}
  ${row(farm, 'Közös csatorna: a „bárki” feladatok. Ezt is add hozzá.')}
  <div class="muted" style="font-size:13px;margin-top:8px">A csatorna neve olyan, mint egy jelszó: ne add tovább. Ébresztőhöz az ntfy app beállításaiban engedélyezd a hangos, sürgős értesítést.</div>
  <button class="btn small" id="ntest" data-t="${esc(topic)}" style="margin-top:10px">Próbaértesítés küldése</button></div>`;
}
// ---------- telepítés a kezdőképernyőre (PWA) ----------
let instEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; const el = $('#instm') || $('#inst'); if (el) installBox(el, !!$('#inst')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installBox(el, always) {
  if (!el) return;
  let hid = false; try { hid = !always && localStorage.getItem('ef-inst-x') === '1'; } catch { /* nincs tár */ }
  if (standalone()) { el.innerHTML = always ? '<div class="card"><b>Appként fut</b><div class="muted">Az Eszes Farm a kezdőképernyőről indul.</div></div>' : ''; return; }
  if (hid) { el.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  el.innerHTML = `<div class="card alert ok"><b>Tedd ki az Eszes Farmot a kezdőképernyőre</b><span>${instEvt ? 'Egy gombnyomás, és saját ikonnal, teljes képernyőn indul, mint egy app.' : ios ? 'Safariban nyomd meg a Megosztás gombot (négyzet felfelé nyíllal), majd: Főképernyőhöz adás.' : 'A böngésző menüjében (⋮) válaszd: Alkalmazás telepítése vagy Hozzáadás a kezdőképernyőhöz.'}</span>
    ${instEvt ? '<button class="btn small" id="instb" style="margin-top:8px;display:block">Telepítés</button>' : ''}${always ? '' : '<button class="btn sec small" id="instx" style="margin-top:6px">Most nem</button>'}</div>`;
  if ($('#instb')) $('#instb').onclick = async () => { instEvt.prompt(); const r = await instEvt.userChoice.catch(() => null); instEvt = null; if (r && r.outcome === 'accepted') toast('Telepítve, megtalálod a kezdőképernyőn'); installBox(el, always); };
  if ($('#instx')) $('#instx').onclick = () => { try { localStorage.setItem('ef-inst-x', '1'); } catch { /* nincs tár */ } el.innerHTML = ''; };
}

async function vNaplo() {
  const uid = S.auid || '';
  const rows = await api('/audit?limit=200' + (uid ? '&user_id=' + uid : ''));
  const fmtD = d => { if (!d) return ''; try { const o = JSON.parse(d); return Object.entries(o).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(' → ') : typeof v === 'object' && v ? Object.entries(v).map(([a, b]) => `${a} ${Array.isArray(b) ? b.join(' → ') : b}`).join(', ') : v}`).join(' · '); } catch { return d; } };
  shell(`<h2>Napló</h2>
  <label class="f">Szűrés személyre<select id="au"><option value="">Mindenki</option>${S.boot.users.map(u => `<option value="${u.id}" ${String(u.id) === String(uid) ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
  ${rows.length ? rows.map(r => `<div class="log"><span class="tm">${new Date(r.ts.replace(' ', 'T') + 'Z').toLocaleString('hu-HU', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' })}</span> <b>${esc(r.name || '–')}</b> ${esc(r.action)}: ${esc(r.entity)}<div class="dt">${esc(fmtD(r.detail))}</div></div>`).join('') : '<div class="empty">Még nincs bejegyzés.</div>'}`);
  $('#au').onchange = e => { S.auid = e.target.value; route(); };
}

async function vBeall() {
  const me = S.boot.me;
  const mg = isMgr();
  const [users, rots, std] = mg ? await Promise.all([api('/users'), api('/rotations'), api('/growth-standard')]) : [[], [], []];
  const st = S.boot.settings, ph = S.boot.phases;
  const own = me.role === 'owner';
  const SET = [['leave_days', 'Szabadság: éves keret (nap, alapértelmezés)', 1], ['feed_w14_kg', 'Indító 1 (1–4. hét), kg/madár', .01], ['feed_w56_kg', 'Indító 2 (5–6. hét), kg/madár', .01], ['water_per_feed', 'Víz: a takarmány hányszorosa (l/kg)', .1], ['water_dev_pct', 'Víz eltérés (%)', 1], ['gas_dev_pct', 'Gáz eltérés (%)', 1], ['growth_dev_pct', 'Célsúlytól eltérés (%)', 1], ['feed_lead_days', 'Táp szállítási idő (nap)', 1], ['gas_lead_days', 'Gáz szállítási idő (nap)', 1], ['rearing_days', 'Előnevelés hossza (nap)', 1], ['brood_whole', 'Egész ólas fűtés (1 = igen, 0 = hagyományos körös)', 1], ['temp_warn', 'Hőmérséklet eltérés, figyelmeztetés (°C)', .5], ['temp_red', 'Hőmérséklet eltérés, riasztás (°C)', .5], ...(own ? [['gas_price', 'Gáz ára (Ft/m³, csak a tulajok látják)', 1]] : [])];
  const people = mg ? users : S.boot.users;
  const owner = own;
  shell(`<h2>${mg ? 'Beállítások' : 'Profilom'}</h2>
  <div class="card"><b>${esc(me.name)}</b> · ${ROLE[me.role]}</div>
  <form class="box" id="pw"><h4>Saját jelszó</h4><div class="fields"><label class="f">Régi jelszó<input type="password" name="o" autocomplete="current-password" required></label><label class="f">Új jelszó<input type="password" name="n" autocomplete="new-password" minlength="6" required></label></div><button class="btn small" style="margin-top:10px">Csere</button></form>
  ${mg ? `<details class="sec"><summary>Dolgozók és profilok</summary>
  <div class="scroll"><table><tbody>${people.map(u => `<tr><td>${esc(u.name)}<div class="muted">${esc(u.username)}</div></td><td><span class="pill ${u.role}">${ROLE[u.role]}</span>${u.active ? '' : ' <span class="pill">letiltva</span>'}<div class="muted" style="font-size:12px">${u.push ? '🔔 értesítés kész' : '🔕 értesítés nincs beállítva'}</div></td>
    <td class="n">${owner && u.id !== EF.S.config.owner && u.id !== me.id ? `<select class="small" data-role="${esc(u.id)}" aria-label="Szerepkör">${['worker', 'manager', 'owner'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r === 'owner' ? 'Társtulaj' : ROLE[r]}</option>`).join('')}</select> <button class="btn sec small" data-act="${esc(u.id)}" data-v="${u.active ? 0 : 1}">${u.active ? 'Letilt' : 'Engedélyez'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
  ${owner ? `<form class="box" id="nu" style="margin-top:10px"><h4>Új profil</h4><div class="fields">
    <label class="f">Név<input name="name" required maxlength="80"></label><label class="f">Felhasználónév<input name="username" required pattern="[a-z0-9._\\-]{3,40}" autocapitalize="none" placeholder="pl. kovacs.peter"></label>
    <label class="f">Kezdő jelszó<input name="password" required minlength="6"></label>
    <label class="f">Szerepkör<select name="role"><option value="worker">Dolgozó</option><option value="manager">Telepvezető</option><option value="owner">Társtulaj (mindent kezelhet)</option></select></label></div>
    <button class="btn small" style="margin-top:10px">Létrehozás</button>
    <p class="muted" style="margin:8px 0 0">Add meg neki a felhasználónevet és a jelszót, meg az app linkjét. Elfelejtett jelszónál tiltsd le a régit, és hozz létre új profilt.</p></form>` : '<p class="muted">Új profilt a tulaj hozhat létre.</p>'}</details>` : ''}
  ${mg ? `
  <details class="sec"><summary>Rotációk</summary>
  ${owner ? `<div class="box"><h4>Korábbi rotációk betöltése <small>${EF.S.history.length ? EF.S.history.length + ' rotáció van bent' : 'még üres'}</small></h4><label class="f">Az Excelből készült fájl (eszes-farm-elozmenyek.json)<input type="file" id="hf" accept=".json,application/json"></label></div>` : ''}
  ${rots.map(r => `<div class="row log"><div class="grow"><b>${esc(r.name)}</b> <span class="muted">${huDate(r.start_date)} · ${r.stalls} istálló${r.historical ? ' · Excelből' : ''}</span></div>${r.active ? '<span class="pill owner">aktív</span>' : r.historical ? '' : `<button class="btn sec small" data-rot="${r.id}">Aktívvá tesz</button>`}</div>`).join('')}
  <form class="box" id="nr" style="margin-top:10px"><h4>Új rotáció indítása</h4><div class="fields">
    <label class="f">Név<input name="name" required maxlength="60" placeholder="pl. 2027.01.15"></label><label class="f">Betelepítés napja<input name="start_date" type="date" required value="${S.boot.today}"></label></div>
    <p class="muted" style="margin:6px 0 0">Ha csak egy istállóba telepítesz, a többibe írj 0-t. Az áthordást később a Rögzítés oldalon add meg.</p>
    <div id="stl"></div><button type="button" class="btn sec small" id="adds" style="margin-top:8px">+ Istálló</button>
    <button class="btn small w" style="margin-top:10px">Rotáció indítása</button></form>
</details>
  <details class="sec"><summary>Silók</summary>
  ${S.boot.silos.map(s => `<div class="row log"><div class="grow"><b>${esc(s.name)}</b> <span class="muted">${num(s.capacity_t)} t</span></div><button class="btn sec small" data-sil="${s.id}">Kivesz</button></div>`).join('') || '<p class="muted">Még nincs siló.</p>'}
  <form class="box" id="ns" style="margin-top:10px"><h4>Új siló</h4><div class="fields"><label class="f">Név<input name="name" required maxlength="40" placeholder="pl. 1. siló"></label><label class="f">Kapacitás (t)<input name="cap" type="number" step="any" min="1" required value="12"></label></div><button class="btn small" style="margin-top:10px">Hozzáadás</button></form>
</details>
  <details class="sec"><summary>Riasztási határok, gáz ár, fűtés</summary>
  <form class="box" id="sf"><div class="fields">${SET.map(([k, l, s]) => k === 'brood_whole' ? `<label class="f">Fűtés módja<select name="${k}"><option value="1" ${st[k] !== 0 ? 'selected' : ''}>Egész ólas fűtés</option><option value="0" ${st[k] === 0 ? 'selected' : ''}>Hagyományos körös (műanya)</option></select></label>` : `<label class="f">${l}<input name="${k}" type="number" step="${s}" min="0" value="${st[k] ?? ''}"></label>`).join('')}</div><button class="btn small" style="margin-top:10px">Mentés</button></form>
</details>
  <details class="sec"><summary>Takarmányfázisok</summary>
  <form class="box" id="pf"><div id="phl">${ph.map(p => phaseRow(p)).join('')}</div><button type="button" class="btn sec small" id="addp" style="margin-top:8px">+ Fázis</button> <button class="btn small" style="margin-top:8px">Mentés</button>
  <p class="muted">Igazítsd a takarmánygyártó ajánlásához.</p></form>
</details>
  <details class="sec"><summary>Célgörbe (élősúly, kg)</summary><p class="muted">A takarmány- és vízigényt az app a fenti 1–4. és 5–6. heti értékből számolja, a heti takarmány oszlop csak tájékoztató.</p>
  <form class="box" id="gf"><div class="scroll"><table><thead><tr><th>Hét</th><th>Bak súly</th><th>Bak takarmány</th><th>Tojó súly</th><th>Tojó takarmány</th></tr></thead><tbody>
  ${[...new Set(std.map(r => r.week))].map(w => { const m = std.find(r => r.week === w && r.sex === 'M') || {}, f = std.find(r => r.week === w && r.sex === 'F') || {};
    return `<tr data-w="${w}"><td>${w}.</td><td><input name="mw" type="number" step="any" value="${m.weight_kg ?? ''}"></td><td><input name="mf" type="number" step="any" value="${m.feed_week_kg ?? ''}"></td><td><input name="fw" type="number" step="any" value="${f.weight_kg ?? ''}"></td><td><input name="ff" type="number" step="any" value="${f.feed_week_kg ?? ''}"></td></tr>`; }).join('')}
  </tbody></table></div><button class="btn small" style="margin-top:10px">Mentés</button><p class="muted">Alapérték: Hybrid Converter kereskedelmi teljesítménycélok. Írd át a saját fajtádra vagy az integrátor adataira.</p></form></details>` : ''}`);

  $('#pw').onsubmit = async e => { e.preventDefault(); const f = e.target;
    try { await api('/me/password', { method: 'POST', body: { old_password: f.o.value, new_password: f.n.value } }); toast('Jelszó megváltoztatva'); f.reset(); } catch (er) { toast(er.message, true); } };
  if (!mg) return;
  const act = async (fn, msg) => { try { await fn(); toast(msg); await refreshBoot(); route(); } catch (e) { toast(e.message, true); } };
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(() => api('/users/' + b.dataset.act, { method: 'PATCH', body: { active: b.dataset.v === '1' } }), 'Mentve'));
  document.querySelectorAll('[data-role]').forEach(b => b.onchange = () => act(() => api('/users/' + b.dataset.role, { method: 'PATCH', body: { role: b.value } }), 'Szerepkör mentve'));
  const hf = $('#hf'); if (hf) hf.onchange = async () => { try { const data = JSON.parse(await hf.files[0].text()); const r = await api('/history', { method: 'PUT', body: Array.isArray(data) ? data : data.rotations }); toast(r.count + ' rotáció betöltve'); route(true); } catch (e) { toast(e.message || 'Hibás fájl', true); } };
  const nu = $('#nu'); if (nu) nu.onsubmit = e => { e.preventDefault(); const f = e.target; act(() => api('/users', { method: 'POST', body: { name: f.name.value, username: f.username.value.trim().toLowerCase(), password: f.password.value, role: f.role.value } }), 'Profil létrehozva'); };
  const stl = $('#stl');
  const addStall = () => { const i = stl.children.length + 1; stl.insertAdjacentHTML('beforeend', `<div class="fields" style="margin-top:8px"><label class="f">Istálló<input name="sn" value="${i}. istálló" maxlength="40"></label><label class="f">Bak (db)<input name="sm" type="number" min="0" required></label><label class="f">Tojó (db)<input name="sf" type="number" min="0" required></label></div>`); };
  for (let i = 0; i < 3; i++) addStall();
  $('#adds').onclick = addStall;
  $('#nr').onsubmit = e => { e.preventDefault(); const f = e.target;
    const stalls = [...stl.children].map(c => ({ name: c.querySelector('[name=sn]').value, placed_male: Number(c.querySelector('[name=sm]').value), placed_female: Number(c.querySelector('[name=sf]').value) }));
    act(() => api('/rotations', { method: 'POST', body: { name: f.name.value, start_date: f.start_date.value, stalls } }), 'Rotáció elindítva'); };
  document.querySelectorAll('[data-rot]').forEach(b => b.onclick = () => act(() => api('/rotations/' + b.dataset.rot, { method: 'PATCH', body: { active: true } }), 'Aktív rotáció átállítva'));
  document.querySelectorAll('[data-sil]').forEach(b => b.onclick = () => act(() => api('/silos/' + b.dataset.sil, { method: 'PATCH', body: { active: false } }), 'Siló kivéve'));
  $('#ns').onsubmit = e => { e.preventDefault(); const f = e.target; act(() => api('/silos', { method: 'POST', body: { name: f.name.value, capacity_t: Number(f.cap.value) } }), 'Siló hozzáadva'); };
  $('#sf').onsubmit = e => { e.preventDefault(); const body = {}; for (const [k] of SET) body[k] = Number(e.target[k].value); act(() => api('/settings', { method: 'PUT', body }), 'Beállítások mentve'); };
  $('#addp').onclick = () => $('#phl').insertAdjacentHTML('beforeend', phaseRow({ name: '', from_day: '', to_day: '' }));
  $('#pf').onsubmit = e => { e.preventDefault(); const body = [...$('#phl').children].map(c => ({ name: c.querySelector('[name=pn]').value, from_day: Number(c.querySelector('[name=pa]').value), to_day: Number(c.querySelector('[name=pb]').value) })).filter(p => p.name);
    act(() => api('/phases', { method: 'PUT', body }), 'Fázisok mentve'); };
  $('#gf').onsubmit = e => { e.preventDefault(); const body = [];
    document.querySelectorAll('#gf tr[data-w]').forEach(tr => { const w = Number(tr.dataset.w), v = n => tr.querySelector(`[name=${n}]`).value;
      if (v('mw')) body.push({ week: w, sex: 'M', weight_kg: Number(v('mw')), feed_week_kg: Number(v('mf') || 0) });
      if (v('fw')) body.push({ week: w, sex: 'F', weight_kg: Number(v('fw')), feed_week_kg: Number(v('ff') || 0) }); });
    act(() => api('/growth-standard', { method: 'PUT', body }), 'Célgörbe mentve'); };
}
const phaseRow = p => `<div class="fields" style="margin-top:6px"><label class="f">Fázis<input name="pn" value="${esc(p.name)}" maxlength="40"></label><label class="f">Első nap<input name="pa" type="number" min="1" value="${p.from_day}"></label><label class="f">Utolsó nap<input name="pb" type="number" min="1" value="${p.to_day}"></label></div>`;

// ---------- Állatorvosi napló ----------
const VETK = { kezeles: 'Kezelés', vakcina: 'Vakcina', boncolas: 'Boncolás', latogatas: 'Állatorvosi látogatás', egyeb: 'Egyéb' };
async function vVet() {
  const list = await api('/vet'), today = S.boot.today, mg = isMgr();
  shell(`<h2>Állatorvosi napló</h2>
  ${mg ? `<form class="box" id="vf"><h4>Új bejegyzés</h4><div class="fields">
    <label class="f">Típus<select name="kind">${Object.entries(VETK).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="f">Készítmény / lelet<input name="product" maxlength="120" placeholder="pl. Amoxicillin, vagy boncolási lelet"></label>
    <label class="f">Első nap<input name="date" type="date" required value="${today}"></label><label class="f">Utolsó nap<input name="to" type="date" value="${today}"></label>
    <label class="f">Adag<input name="dose" maxlength="120" placeholder="pl. 1 g / 1 l víz"></label><label class="f">Várakozási idő (nap)<input name="wd" type="number" min="0" inputmode="numeric" placeholder="0"></label>
    <label class="f">Állatorvos<input name="vet" maxlength="80"></label><label class="f" style="grid-column:1/-1">Megjegyzés<input name="note" maxlength="600" placeholder="pl. diagnózis, mit javasolt"></label></div>
    <p class="muted" style="margin:6px 0 0">A várakozási idő az utolsó kezelési naptól számít. Amíg tart, a Ma oldalon figyelmeztetés látszik.</p>
    <button class="btn small" style="margin-top:10px">Mentés</button></form>` : ''}
  ${list.length ? list.map(v => `<div class="box"><h4>${esc(VETK[v.kind] || v.kind)}${v.product ? ': ' + esc(v.product) : ''}<small>${huDate(v.date)}${v.to !== v.date ? ' – ' + huDate(v.to) : ''}</small></h4>
    <div class="muted">${[v.dose && 'Adag: ' + esc(v.dose), v.wd ? `Várakozási idő: ${v.wd} nap, ${huDate(v.end)}-ig${v.end >= today ? ' <b style="color:var(--red)">(még tart)</b>' : ''}` : '', v.vet && 'Állatorvos: ' + esc(v.vet), v.rot_name && 'Rotáció: ' + esc(v.rot_name)].filter(Boolean).join(' · ')}</div>
    ${v.note ? `<div style="margin-top:4px">${esc(v.note)}</div>` : ''}<div class="ro">Beírta: ${esc(v.user_name)}</div>${mg ? `<button class="btn sec small" data-vdel="${esc(v.id)}" style="margin-top:6px">Törlés</button>` : ''}</div>`).join('') : '<div class="empty">Még nincs bejegyzés.</div>'}`);
  const f = $('#vf'); if (f) f.onsubmit = async e => { e.preventDefault(); const b = Object.fromEntries(new FormData(f)); try { await api('/vet', { method: 'POST', body: b }); toast('Mentve'); route(); } catch (er) { toast(er.message, true); } };
  document.querySelectorAll('[data-vdel]').forEach(b => b.onclick = async () => { try { await api('/vet/' + b.dataset.vdel, { method: 'DELETE' }); toast('Törölve'); route(); } catch (e) { toast(e.message, true); } });
}
// ---------- Takarmányszállítások ----------
async function vSzall() {
  const list = await api('/feed-deliveries'), mg = isMgr(), ph = S.boot.phases, rid = S.boot.rotation && S.boot.rotation.id;
  const own = S.boot.me.role === 'owner';
  const cur = list.filter(x => x.rotation_id === rid), sumT = cur.reduce((a, x) => a + x.t, 0), sumF = cur.reduce((a, x) => a + x.t * x.price, 0);
  shell(`<h2>Takarmányszállítások</h2>
  ${rid ? `<div class="kpis"><div class="kpi"><div class="l">Ebben a rotációban</div><div class="v">${num(sumT, 1)} t</div><div class="d">${cur.length} szállítás</div></div>${own ? `<div class="kpi"><div class="l">Költség</div><div class="v">${sumF ? num(sumF / 1e6, 2) + ' M Ft' : '–'}</div><div class="d">${sumF && S.boot.rotation ? num(sumF / Math.max(1, S.boot.stalls.reduce((a, s) => a + s.placed_male + s.placed_female, 0))) + ' Ft/madár' : 'add meg az árat'}</div></div>` : ''}</div>` : ''}
  ${mg ? `<form class="box" id="ff"><h4>Új szállítás</h4><div class="fields">
    <label class="f">Nap<input name="date" type="date" required value="${S.boot.today}"></label>
    <label class="f">Fázis<select name="phase">${ph.map(p => `<option>${esc(p.name)}</option>`).join('')}<option value="">egyéb</option></select></label>
    <label class="f">Mennyiség (t)<input name="t" type="number" step="any" min="0.01" required inputmode="decimal"></label>${own ? '<label class="f">Ár (Ft/t)<input name="price" type="number" step="any" min="0" inputmode="decimal"></label>' : ''}
    <label class="f">Siló<select name="silo"><option value="">–</option>${S.boot.silos.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label><label class="f">Szállítólevél száma<input name="doc" maxlength="60"></label></div>
    <p class="muted" style="margin:6px 0 0">A silókészletet a Rögzítésnél továbbra is írjátok be, abból számolja az app a fogyást.</p>
    <button class="btn small" style="margin-top:10px">Mentés</button></form>` : ''}
  ${list.length ? `<div class="scroll"><table><thead><tr><th>Nap</th><th>Fázis</th><th class="n">t</th>${own ? '<th class="n">Ft/t</th><th class="n hs">Ft</th>' : ''}<th class="hs">Szállítólevél</th>${mg ? '<th></th>' : ''}</tr></thead><tbody>
    ${list.map(x => `<tr><td>${huDate(x.date)}</td><td>${esc(x.phase)}</td><td class="n">${num(x.t, 2)}</td>${own ? `<td class="n"><input class="small" data-fp="${esc(x.id)}" type="number" min="0" step="any" inputmode="decimal" value="${x.price || ''}" placeholder="ár" style="width:84px;text-align:right"></td><td class="n hs">${x.price ? num(x.t * x.price) : '–'}</td>` : ''}<td class="hs">${esc(x.doc)}${x.silo_name ? ' · ' + esc(x.silo_name) : ''}</td>${mg ? `<td><button class="btn sec small" data-fdel="${esc(x.id)}">×</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<div class="empty">Még nincs szállítás rögzítve.</div>'}`);
  const f = $('#ff'); if (f) f.onsubmit = async e => { e.preventDefault(); const b = Object.fromEntries(new FormData(f)); try { await api('/feed-deliveries', { method: 'POST', body: b }); toast('Mentve'); route(); } catch (er) { toast(er.message, true); } };
  document.querySelectorAll('[data-fp]').forEach(i => i.onchange = async () => { try { await api('/feed-deliveries/' + i.dataset.fp, { method: 'PATCH', body: { price: i.value } }); toast('Ár mentve'); route(true); } catch (e) { toast(e.message, true); } });
  document.querySelectorAll('[data-fdel]').forEach(b => b.onclick = async () => { try { await api('/feed-deliveries/' + b.dataset.fdel, { method: 'DELETE' }); toast('Törölve'); route(); } catch (e) { toast(e.message, true); } });
}
// ---------- Takarítás, fertőtlenítés ----------
async function vFert() {
  const c = await api('/clean'), mg = isMgr();
  shell(`<h2>Takarítás, fertőtlenítés</h2>
  <p class="muted">Két rotáció között. A lépések az Aviagen pulyka tartási útmutató szerint: a takarítás, a mosás és a fertőtlenítés három külön lépés.</p>
  ${c.cycle ? `<div class="card"><b>Takarítás ${huDate(c.cycle.start)}</b> · ${c.done}/${c.steps.length} kész${c.cycle.note ? `<div class="muted">${esc(c.cycle.note)}</div>` : ''}<div class="bar" style="margin-top:6px"><i style="width:${c.done / c.steps.length * 100}%;background:var(--straw)"></i></div></div>
    ${c.steps.map((x, i) => `<div class="task ${x.done ? 'done' : ''}"><input type="checkbox" data-ck="${x.key}" ${x.done ? 'checked' : ''} aria-label="Kész"><div class="grow"><div class="t">${i + 1}. ${esc(x.label)}</div><div class="s">${x.done ? `${esc(x.user_name)}, ${new Date(x.at).toLocaleString('hu-HU', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Budapest' })}` : ''}${x.note ? ' · ' + esc(x.note) : ''}</div>
      ${x.key === 'fert' || x.key === 'minta' ? `<input class="small" data-cn="${x.key}" placeholder="${x.key === 'fert' ? 'szer neve, töménység' : 'minta eredménye'}" value="${esc(x.note)}" maxlength="200" style="margin-top:4px;width:100%">` : ''}</div></div>`).join('')}`
  : '<div class="empty">Még nincs takarítás indítva.</div>'}
  ${mg ? `<form class="box" id="cf" style="margin-top:14px"><h4>Új takarítás indítása</h4><div class="fields"><label class="f">Kezdés<input name="start" type="date" value="${S.boot.today}"></label><label class="f">Megjegyzés<input name="note" maxlength="200" placeholder="pl. teljes alomcsere"></label></div><button class="btn small" style="margin-top:10px">Indítás</button></form>` : ''}
  ${c.history && c.history.length ? `<h3>Korábbiak</h3>${c.history.map(h => `<div class="row log"><span>${huDate(h.start)}</span><span class="muted">${h.done}/${c.steps.length} lépés</span></div>`).join('')}` : ''}`);
  const save = (k, done, note) => api(`/clean/${c.cycle.id}/${k}`, { method: 'PUT', body: { done, note } });
  document.querySelectorAll('[data-ck]').forEach(b => b.onchange = async () => { const n = $(`[data-cn="${b.dataset.ck}"]`); try { await save(b.dataset.ck, b.checked, n ? n.value : ''); toast(b.checked ? 'Kész' : 'Visszavonva'); route(true); } catch (e) { toast(e.message, true); b.checked = !b.checked; } });
  document.querySelectorAll('[data-cn]').forEach(n => n.onchange = async () => { const b = $(`[data-ck="${n.dataset.cn}"]`); try { await save(n.dataset.cn, b.checked, n.value); toast('Mentve'); } catch (e) { toast(e.message, true); } });
  const f = $('#cf'); if (f) f.onsubmit = async e => { e.preventDefault(); try { await api('/clean', { method: 'POST', body: Object.fromEntries(new FormData(f)) }); toast('Takarítás elindítva'); route(); } catch (er) { toast(er.message, true); } };
}
// ---------- Rotáció összesítő ----------
async function vZaro() {
  const rots = await api('/rotations'), sel = S.zrot || (rots.find(r => r.active) || rots[0] || {}).id;
  if (!sel) return shell('<h2>Rotáció összesítő</h2><div class="empty">Még nincs rotáció.</div>');
  const [r, wk] = await Promise.all([api('/report?rot=' + encodeURIComponent(sel)), isMgr() ? api('/week-summary').catch(() => null) : null]);
  const m = r.mortality, kv = (l, v, d) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d || ''}</div></div>`, pct = v => v == null ? '–' : num(v, 2) + '%';
  const ft = r.feed || {}, wt = r.weight || {}, gs = r.gas || {}, cl = r.climate || {};
  shell(`<h2 class="noprint">Rotáció összesítő</h2>
  <label class="f noprint">Rotáció<select id="zr">${rots.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}${x.active ? ' (most)' : ''}</option>`).join('')}</select></label>
  ${wk && r.active ? `<div class="card noprint" style="margin-top:10px"><b>${ic('rep')}Heti összesítő (vezetőknek)</b><ul class="wl">${wk.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}
  <div class="rep"><h2 style="margin-top:14px">${esc(r.name)} <small class="muted" style="font-size:15px">betelepítés ${huDate(r.start_date)} · ${m.days} nap${r.active ? ' · folyamatban' : ''}</small></h2>
  <h3>Elhullás</h3><div class="kpis">${kv('Összesen', pct(m.pct), `${num(m.dead)} db / ${num(m.placed)}`)}${kv('Bak', pct(m.pct_male), num(m.dead_male) + ' db')}${kv('Tojó', pct(m.pct_female), num(m.dead_female) + ' db')}
    ${kv('Legjobb rotáció', m.best ? pct(r.active ? m.best.at_day : m.best.pct) : '–', m.best ? esc(m.best.name) + (r.active ? ', ezen a napon' : '') : '')}</div>
  ${m.avg_final != null && !r.active ? `<p class="muted">A lezárt rotációk átlaga ${pct(m.avg_final)}.</p>` : ''}
  ${r.causes && r.causes.length ? `<h3>Elhullás oka</h3><div class="scroll"><table><tbody>${r.causes.sort((a, b) => b.n - a.n).map(c => `<tr><td>${esc(c.label)}</td><td class="n">${num(c.n)} db</td><td class="n">${num(c.n / Math.max(1, m.dead) * 100)}%</td></tr>`).join('')}${r.causes_unmarked ? `<tr><td class="muted">nincs jelölve</td><td class="n">${num(r.causes_unmarked)} db</td><td></td></tr>` : ''}</tbody></table></div>` : ''}
  ${r.feed ? `<h3>Takarmány, súly, víz, gáz</h3><div class="kpis">
    ${kv('Takarmány', ft.delivered_t ? num(ft.delivered_t, 1) + ' t' : '–', ft.kg_per_bird ? num(ft.kg_per_bird, 2) + ' kg/madár' + (ft.from_deliveries ? '' : ' (silóból)') : 'szállítás nincs rögzítve')}
    ${r.costs_visible ? kv('Takarmányköltség', ft.cost ? num(ft.cost / 1e6, 2) + ' M Ft' : '–', ft.cost && m.placed ? num(ft.cost / m.placed) + ' Ft/madár' : '') : ''}
    ${kv('Utolsó súly', wt.male_g ? `${num(wt.male_g / 1000, 3)} / ${num(wt.female_g / 1000, 3)} kg` : '–', wt.day ? `bak / tojó, ${wt.day}. nap${wt.male_dev != null ? `, ${wt.male_dev > 0 ? '+' : ''}${num(wt.male_dev, 1)}% / ${wt.female_dev > 0 ? '+' : ''}${num(wt.female_dev, 1)}%` : ''}` : '')}
    ${kv('Takarmányhasznosítás', ft.fcr ? num(ft.fcr, 2) + ' kg/kg' : '–', ft.fcr ? 'takarmány / súlygyarapodás' : 'súlymérés és takarmány kell')}
    ${kv('Víz', r.water_l != null ? num(r.water_l / 1000, 1) + ' m³' : '–', r.water_per_bird ? num(r.water_per_bird, 1) + ' l/madár' : '')}
    ${kv('Gáz', gs.m3 != null ? num(gs.m3) + ' m³' : '–', gs.cost ? num(gs.cost / 1e3) + ' e Ft · ' + num(gs.cost / m.placed, 1) + ' Ft/madár' : gs.per_bird ? num(gs.per_bird, 3) + ' m³/madár' : 'gázóra kell')}</div>
  ${r.weekly && r.weekly.length ? `<h3>Heti fajlagos mutatók</h3>${weekCards(r.weekly)}` : ''}
  <h3>Klíma</h3><p>${cl.readings ? `${cl.readings} hőmérséklet-leolvasás, átlagosan ${cl.avg_dev > 0 ? '+' : ''}${num(cl.avg_dev, 1)} °C a célhoz képest. ${cl.cold} alkalommal hideg, ${cl.hot} alkalommal meleg volt.${cl.hum_avg != null ? ` Átlagos páratartalom ${num(cl.hum_avg)}%.` : ''}` : 'Nincs rögzített hőmérséklet.'}</p>
  <h3>Állatorvosi bejegyzések</h3>${r.vet && r.vet.length ? `<div class="scroll"><table><tbody>${r.vet.map(v => `<tr><td>${huDate(v.date)}</td><td>${esc(VETK[v.kind] || v.kind)}</td><td>${esc(v.product)}</td><td>${esc(v.dose)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nincs.</p>'}`
  : `<p class="muted">${r.excel ? 'Az Excelből betöltött rotációnál csak az elhullás ismert.' : 'Ennél a rotációnál csak az elhullás maradt meg.'}</p>`}
  <p class="muted" style="margin-top:14px">Eszes Farm · készült ${huDate(S.boot.today)}</p></div>
  <button class="btn w noprint" id="zp" style="margin-top:12px">Nyomtatás / PDF mentése</button>`);
  $('#zr').onchange = e => { S.zrot = e.target.value; route(); };
  $('#zp').onclick = () => window.print();
}

// ---------- Heti jelentés Excelben (csak tulaj és telepvezető) ----------
let xlsxLib = null;
function loadXlsx() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return xlsxLib || (xlsxLib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => { xlsxLib = null; no(new Error('Az Excel-modul nem töltődött be. Van internet?')); }; document.head.appendChild(s); }));
}
async function vHeti() {
  if (!isMgr()) return shell('<h2>Heti jelentés</h2><div class="empty">Ezt csak a tulaj és a telepvezető látja.</div>');
  const rots = (await api('/rotations')).filter(r => r.stalls), rid = S.hrot && rots.some(r => r.id === S.hrot) ? S.hrot : (rots.find(r => r.active) || rots[0] || {}).id;
  if (!rid) return shell('<h2>Heti jelentés</h2><div class="empty">Még nincs rotáció.</div>');
  const info = await api('/report-info');
  let r = await api('/week-report?rot=' + encodeURIComponent(rid) + '&week=' + encodeURIComponent(S.hweek || ''));
  if (S.hweek && S.hweek !== 'all' && !r.weeks.some(w => String(w.week) === String(S.hweek))) { S.hweek = ''; r = await api('/week-report?rot=' + encodeURIComponent(rid)); }
  if (!S.hweek) { const dn = r.weeks.filter(w => w.done).slice(-1)[0]; if (dn && r.rotation.active && dn.week !== r.sel.week) r = await api('/week-report?rot=' + encodeURIComponent(rid) + '&week=' + dn.week); }
  const sm = r.summary, wk = r.all ? 'all' : String(r.sel.week), k = r.kpis[0] || {}, kv = (l, v, d) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d || ''}</div></div>`;
  shell(`<h2>Heti jelentés</h2>
  <p class="muted">A heti jelentés a telep nyomtatványa szerint készül, minden lezárt hét után értesítést kaptok róla. A részletes Excelben a hét minden adata benne van.${r.owner ? ' A költségek csak a tulaj fájljában szerepelnek.' : ''}</p>
  <label class="f">Rotáció<select id="hr">${rots.map(x => `<option value="${esc(x.id)}" ${x.id === rid ? 'selected' : ''}>${esc(x.name)}${x.active ? ' (most)' : ''}</option>`).join('')}</select></label>
  <label class="f">Hét<select id="hw">${r.weeks.map(w => `<option value="${w.week}" ${String(w.week) === wk ? 'selected' : ''}>${w.week}. hét · ${w.from_day}–${w.to_day}. nap · ${huDate(w.from).slice(6)}–${huDate(w.to).slice(6)}${w.done ? '' : ' (folyamatban)'}</option>`).join('')}<option value="all" ${wk === 'all' ? 'selected' : ''}>Az egész rotáció (minden hét)</option></select></label>
  <div class="card" style="margin-top:10px"><b>${ic('rep')}${r.all ? 'Az egész rotáció' : r.sel.week + '. hét'} · ${huDate(r.sel.from)} – ${huDate(r.sel.to)}</b>
    <div class="kpis" style="margin-top:8px">${kv('Elhullás', num(sm.dead) + ' db', `${num(sm.mort_pct, 2)}% · bak ${num(sm.dead_male)}, tojó ${num(sm.dead_female)}`)}${kv('Összesen eddig', num(sm.cum_pct, 2) + '%', num(sm.alive_end) + ' madár él')}
    ${kv('Víz', sm.water_m3 != null ? num(sm.water_m3, 1) + ' m³' : '–', k.water_l_bird != null ? num(k.water_l_bird, 2) + ' l/madár' : '')}${kv('Gáz', sm.gas_m3 != null ? num(sm.gas_m3) + ' m³' : '–', '')}
    ${!r.all && k.week ? kv('Takarmány', num(k.feed_t, 1) + ' t', num(k.feed_kg_bird, 2) + ' kg/madár' + (k.feed_est ? ' (becsült)' : '')) + kv('Átlagsúly', k.w_mix_g != null ? num(k.w_mix_g / 1000, 3) + ' kg' : '–', k.fcr != null ? 'FCR ' + num(k.fcr, 2) : '') : ''}</div>
    ${sm.missing.length ? `<p class="muted" style="margin-top:6px">Hiányzó napi adat: ${sm.missing.length} nap/istálló (az Excelben felsorolva).</p>` : ''}</div>
  <button class="btn w" id="ho" style="margin-top:12px">${ic('rep')}Heti jelentés letöltése${r.all ? ` (${(r.weeks.filter(w => w.done).slice(-1)[0] || r.weeks[r.weeks.length - 1]).week}. hét)` : ''}</button>
  <button class="btn sec w" id="hx" style="margin-top:8px">${ic('rep')}Részletes adatok Excelben</button>
  <details class="card" id="hid" style="margin-top:12px"><summary><b>A jelentés fejléce</b> <span class="muted">${esc([info.name, info.code].filter(Boolean).join(' · ') || 'még nincs kitöltve')}</span></summary>
  <form id="hi" style="margin-top:8px"><div class="fields"><label class="f">Termelő neve<input name="name" value="${esc(info.name)}" placeholder="pl. cégnév"></label><label class="f">Telephely<input name="site" value="${esc(info.site)}" placeholder="település, cím"></label>
  <label class="f">Termelő kódja<input name="code" value="${esc(info.code)}" inputmode="numeric"></label><label class="f">Aláíró neve<input name="signer" value="${esc(info.signer)}"></label></div>
  <button class="btn small" style="margin-top:8px">Mentés</button></form></details>`);
  $('#hi').onsubmit = async e => { e.preventDefault(); try { await api('/report-info', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('Elmentve'); } catch (er) { toast(er.message, true); } };
  $('#ho').onclick = async () => { const b = $('#ho'); b.disabled = true; const t = b.innerHTML; b.textContent = 'Készül a jelentés…';
    try { await saveOfficial(await api('/official-report?rot=' + encodeURIComponent(rid) + '&week=' + (wk === 'all' ? '' : wk))); } catch (e) { toast(e.message || 'Nem sikerült a jelentés.', true); } finally { b.disabled = false; b.innerHTML = t; } };
  $('#hr').onchange = e => { S.hrot = e.target.value; S.hweek = ''; route(); };
  $('#hw').onchange = e => { S.hweek = e.target.value; route(true); };
  $('#hx').onclick = async () => { const b = $('#hx'); b.disabled = true; const t = b.innerHTML; b.textContent = 'Készül az Excel…';
    try { const fresh = await api('/week-report?rot=' + encodeURIComponent(rid) + '&week=' + wk); await saveXlsx(fresh); } catch (e) { toast(e.message || 'Nem sikerült az Excel.', true); } finally { b.disabled = false; b.innerHTML = t; } };
}
// a telep saját „Heti jelentés” nyomtatványa (A4 fekvő), a papíros minta szerint
async function saveOfficial(r) {
  const X = await loadXlsx(), wb = new X.Workbook(), ws = wb.addWorksheet('Heti jelentés', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } }, views: [{ showGridLines: false }] });
  wb.creator = 'Eszes Farm';
  const W = [9, 9, 8, 8, 9, 8, 7, 7, 8, 7, 7, 8, 11, 16, 13, 9, 11, 8, 8];
  ws.columns = W.map(w => ({ width: w }));
  const FT = { name: 'Times New Roman', size: 10 }, B = { style: 'thin' }, box = { top: B, left: B, bottom: B, right: B }, center = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const set = (addr, v, o = {}) => { const c = ws.getCell(addr); c.value = v; c.font = { ...FT, ...(o.font || {}) }; if (o.al) c.alignment = o.al; if (o.fmt) c.numFmt = o.fmt; if (o.border) c.border = o.border; return c; };
  const md = d => d.replace(/-/g, '.') + '.', wk = r.sel.week, s = r.sel, i = r.info, t = r.total;
  const range = s.from.slice(0, 4) === s.to.slice(0, 4) ? `${md(s.from)}-${s.from.slice(5, 7) === s.to.slice(5, 7) ? s.to.slice(8) + '.' : s.to.slice(5).replace('-', '.') + '.'}` : `${md(s.from)}-${md(s.to)}`;
  ws.mergeCells('A1:S1'); set('A1', `${wk}.  Heti Jelentés`, { font: { bold: true, size: 14 }, al: { horizontal: 'center' } });
  ws.mergeCells('A2:S2'); set('A2', range, { font: { size: 11 }, al: { horizontal: 'center' } });
  ws.mergeCells('A3:C3'); set('A3', 'Termelő neve, telephelye:'); ws.mergeCells('D3:F3'); set('D3', i.name || '……………………', { font: { bold: !!i.name } }); ws.mergeCells('G3:L3'); set('G3', i.site || '……………………………………', { font: { bold: !!i.site } });
  ws.mergeCells('M3:N3'); set('M3', 'Termelő kódja:', { al: { horizontal: 'right' } }); ws.mergeCells('O3:Q3'); set('O3', i.code || '……………………', { font: { bold: !!i.code } });
  // fejléc (5–6. sor)
  const hdr = (rng, v) => { ws.mergeCells(rng); const c = set(rng.split(':')[0], v, { font: { bold: true }, al: center }); };
  hdr('A5:A6', 'Épület száma'); hdr('B5:B6', 'Telepítés hete'); hdr('C5:E5', 'Telepített'); hdr('F5:F6', 'Nevelés hete'); hdr('G5:I5', 'Heti elhullás'); hdr('J5:L5', 'Össz. elhullás');
  hdr('M5:N5', 'Áll. eü.-i kezelés'); hdr('O5:O6', 'Élelmezés eü. várakozási idő'); hdr('P5:P6', 'Fajlagos tak.felh.'); hdr('Q5:Q6', 'Átl.súly kg/db'); hdr('R5:S5', 'Aktuális létszám');
  [['C6', 'tojó'], ['D6', 'bak'], ['E6', 'összesen'], ['G6', 'tojó'], ['H6', 'bak'], ['I6', 'összesen'], ['J6', 'tojó'], ['K6', 'bak'], ['L6', 'összesen'], ['M6', 'ideje'], ['N6', 'gyógyszer neve'], ['R6', 'tojó'], ['S6', 'bak']].forEach(([a, v]) => set(a, v, { font: { bold: true }, al: center }));
  ws.getRow(5).height = 30; ws.getRow(6).height = 30;
  // hetek (7–20. sor, 14 sor mint a nyomtatványon)
  const iso = d => { const x = new Date(d + 'T00:00:00Z'), day = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - day + 3); const f = new Date(Date.UTC(x.getUTCFullYear(), 0, 4)); return 1 + Math.round(((x - f) / 864e5 - 3 + ((f.getUTCDay() + 6) % 7)) / 7); };
  const kg = v => v == null ? '' : num(v, 2);
  const nRows = Math.max(14, r.rows.length);
  for (let k = 0; k < nRows; k++) { const y = 7 + k, w = r.rows[k];
    const vals = k === 0 ? [r.stalls.map(n => n.replace(/\s*istálló\s*/i, '').trim() || n).join(' '), iso(r.rotation.start_date) + '. hét', r.rotation.placed_f, r.rotation.placed_m, r.rotation.placed_f + r.rotation.placed_m] : ['', '', null, null, null];
    const wv = w ? [w.week, w.dead_f, w.dead_m, w.dead_f + w.dead_m, w.cum_f, w.cum_m, w.cum_f + w.cum_m, w.treat_time, w.meds, w.wait, w.fcr != null ? w.fcr : null, w.w_m != null || w.w_f != null ? `B${kg(w.w_m)} T${kg(w.w_f)}` : '', w.alive_f, w.alive_m] : [null, null, null, null, null, null, null, '', '', '', null, '', null, null];
    [...vals, ...wv].forEach((v, ci) => { const c = ws.getCell(y, ci + 1); c.value = v === '' ? null : v; c.font = { ...FT, size: ci >= 12 && ci <= 14 ? 9 : 10 }; c.border = box;
      c.alignment = ci === 0 || (ci >= 12 && ci <= 14) ? { vertical: 'middle', wrapText: true } : { horizontal: ci === 16 ? 'center' : 'right', vertical: 'middle' };
      if (typeof v === 'number') c.numFmt = ci === 15 ? '0.00' : '#,##0'; });
    ws.getRow(y).height = (k === 0 && r.stalls.length > 2) || w && (w.meds.length > 18 || w.wait.length > 14 || w.treat_time.length > 12) ? 26 : 15; }
  // összesen sorok
  const yT = 7 + nRows, yM = yT + 1;
  ws.mergeCells(yT, 1, yT, 2); set(ws.getCell(yT, 1).address, 'Összesen:', { font: { bold: true }, al: center });
  const tv = { 7: t.dead_f, 8: t.dead_m, 9: t.dead_f + t.dead_m, 10: t.cum_f, 11: t.cum_m, 12: t.cum_f + t.cum_m, 18: t.alive_f, 19: t.alive_m };
  for (let c = 1; c <= 19; c++) { const cell = ws.getCell(yT, c); cell.border = box; if (tv[c] != null) { cell.value = tv[c]; cell.numFmt = '#,##0'; cell.font = { ...FT, bold: true }; cell.alignment = { horizontal: 'right' }; } }
  ws.mergeCells(yM, 1, yM, 2); set(ws.getCell(yM, 1).address, 'Mindösszesen:', { font: { bold: true }, al: center });
  const mm = (c1, c2, v) => { ws.mergeCells(yM, c1, yM, c2); const c = ws.getCell(yM, c1); c.value = v; c.font = { ...FT, bold: true, size: 11 }; c.alignment = { horizontal: 'center' }; if (typeof v === 'number') c.numFmt = '#,##0'; };
  mm(3, 5, r.rotation.placed_f + r.rotation.placed_m); mm(6, 6, '—'); mm(7, 9, t.dead_f + t.dead_m); mm(10, 12, t.cum_f + t.cum_m); mm(13, 13, '—'); mm(14, 14, '—'); mm(15, 15, '—'); mm(16, 16, '—'); mm(17, 17, '—'); mm(18, 19, t.alive_f + t.alive_m);
  for (let c = 1; c <= 19; c++) ws.getCell(yM, c).border = box;
  // takarmány
  let y = yM + 2; const kgv = v => v == null ? '…………………' : num(v);
  ws.mergeCells(y, 1, y, 6); set(ws.getCell(y, 1).address, `Telepi takarmány készlet: ${kgv(r.stock_kg)} kg`); y++;
  const fl = [...r.feed, ...r.feed_other.map(f => ({ ...f, label: f.label }))];
  ws.mergeCells(y, 10, y, 11); set(ws.getCell(y, 10).address, 'Egyéb megjegyzés:', { font: { bold: true } });
  fl.forEach((f, k) => { ws.mergeCells(y, 1, y, 2); if (!k) set(ws.getCell(y, 1).address, 'Felhasznált takarmány:'); ws.mergeCells(y, 3, y, 6); set(ws.getCell(y, 3).address, `${kgv(f.kg)} kg ${f.label}`, { al: { horizontal: 'right' } }); y++; });
  ws.mergeCells(y, 3, y, 6); ws.getCell(y, 3).border = { top: B };
  ws.mergeCells(y, 1, y, 2); set(ws.getCell(y, 1).address, 'Összesen:', { font: { bold: true } }); set(ws.getCell(y, 3).address, `${num(fl.reduce((a, f) => a + (f.kg || 0), 0))} kg`, { font: { bold: true }, al: { horizontal: 'right' } });
  if (r.feed_est) { ws.mergeCells(y + 1, 1, y + 1, 9); set(ws.getCell(y + 1, 1).address, '* a takarmányfogyás ott, ahol nem volt silóleolvasás, a fogyási normából becsült', { font: { italic: true, size: 8 } }); }
  for (let k = 0; k < 3; k++) { ws.mergeCells(yM + 4 + k, 10, yM + 4 + k, 19); ws.getCell(yM + 4 + k, 10).border = { bottom: { style: 'dotted' } }; }
  y += 3;
  ws.mergeCells(y, 4, y, 5); set(ws.getCell(y, 4).address, 'Dátum:', { al: { horizontal: 'right' } }); ws.mergeCells(y, 6, y, 8); const dc = set(ws.getCell(y, 6).address, new Date(s.to + 'T00:00:00Z'), { fmt: 'yyyy.mm.dd.' }); dc.alignment = { horizontal: 'left' };
  ws.mergeCells(y - 1, 11, y - 1, 15); set(ws.getCell(y - 1, 11).address, i.signer || '', { al: { horizontal: 'center' } });
  ws.mergeCells(y, 11, y, 15); const sc = set(ws.getCell(y, 11).address, 'aláírás', { al: { horizontal: 'center' } }); sc.border = { top: { style: 'dotted' } };
  y += 2; ws.mergeCells(y, 1, y, 19); set(ws.getCell(y, 1).address, 'Fajlagos takarmány felhasználás: az adott időpontig felhasznált takarmány kg és az összes ráhizlalt tömeg hányadosa.', { font: { italic: true, size: 9 } });
  ws.pageSetup.printArea = `A1:S${y}`;
  await deliverXlsx(wb, `Heti-jelentes_${wk}-het_${s.from.replace(/-/g, '')}-${s.to.replace(/-/g, '')}.xlsx`);
}
async function deliverXlsx(wb, name) {
  const buf = await wb.xlsx.writeBuffer(), blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null, mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (mobile && file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); toast('Kész az Excel'); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast('Excel letöltve: ' + name);
}
async function saveXlsx(r) {
  const X = await loadXlsx(), wb = new X.Workbook(), GOLD = 'FFB8861B', DARK = 'FF141414', LIGHT = 'FFF7F1E3';
  wb.creator = 'Eszes Farm'; wb.created = new Date();
  const D = s => s ? new Date(s + 'T00:00:00Z') : null, thin = { style: 'thin', color: { argb: 'FFD9D2C3' } }, border = { top: thin, left: thin, bottom: thin, right: thin };
  const period = `${r.rotation.name} · ${r.all ? 'egész rotáció' : r.sel.week + '. hét (' + r.sel.from_day + '–' + r.sel.to_day + '. nap)'} · ${huDate(r.sel.from)} – ${huDate(r.sel.to)}`;
  // táblázatos munkalap: oszlopok [fejléc, kulcs, szélesség, formátum]
  function sheet(name, title, cols, rows, opt = {}) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
    ws.columns = cols.map(c => ({ key: c[1], width: c[2] || 12 }));
    ws.mergeCells(1, 1, 1, Math.max(cols.length, 2)); const t = ws.getCell(1, 1); t.value = title; t.font = { bold: true, size: 14, color: { argb: GOLD } }; t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } }; ws.getRow(1).height = 24;
    ws.mergeCells(2, 1, 2, Math.max(cols.length, 2)); ws.getCell(2, 1).value = period; ws.getCell(2, 1).font = { italic: true, color: { argb: 'FF666666' } };
    const h = ws.getRow(3); cols.forEach((c, i) => { const cell = h.getCell(i + 1); cell.value = c[0]; cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } }; cell.alignment = { vertical: 'middle', wrapText: true }; cell.border = border; }); h.height = 30;
    if (!rows.length) { ws.getCell(4, 1).value = opt.empty || 'Nincs adat erre az időszakra.'; ws.getCell(4, 1).font = { italic: true, color: { argb: 'FF888888' } }; return ws; }
    rows.forEach((o, ri) => { const row = ws.addRow(cols.map(c => { const v = o[c[1]]; return c[3] === 'date' ? D(v) : v ?? null; }));
      cols.forEach((c, i) => { const cell = row.getCell(i + 1); cell.border = border; if (ri % 2) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT } };
        if (c[3] === 'date') cell.numFmt = 'yyyy.mm.dd.'; else if (c[3]) cell.numFmt = c[3]; if (c[4] === 'wrap') cell.alignment = { wrapText: true, vertical: 'top' }; }); });
    if (opt.total) { const row = ws.addRow(cols.map((c, i) => i === 0 ? 'Összesen' : opt.total.includes(c[1]) ? { formula: `SUBTOTAL(9,${ws.getColumn(i + 1).letter}4:${ws.getColumn(i + 1).letter}${rows.length + 3})`, result: rows.reduce((a, o) => a + (Number(o[c[1]]) || 0), 0) } : null));
      row.font = { bold: true }; cols.forEach((c, i) => { const cell = row.getCell(i + 1); cell.border = { top: { style: 'medium', color: { argb: GOLD } } }; if (c[3] && c[3] !== 'date') cell.numFmt = c[3]; }); }
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: rows.length + 3, column: cols.length } };
    return ws;
  }
  const I = '#,##0', F1 = '#,##0.0', F2 = '#,##0.00', F3 = '0.000', P = '0.00"%"';
  // 1. Összesítő
  const ws = wb.addWorksheet('Összesítő', { pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  ws.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];
  ws.mergeCells('A1:F1'); Object.assign(ws.getCell('A1'), { value: 'Eszes Farm · Heti jelentés' }); ws.getCell('A1').font = { bold: true, size: 18, color: { argb: GOLD } }; ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: DARK } }; ws.getRow(1).height = 30;
  ws.mergeCells('A2:F2'); ws.getCell('A2').value = period; ws.getCell('A2').font = { bold: true, size: 12 };
  ws.mergeCells('A3:F3'); ws.getCell('A3').value = `Betelepítés: ${huDate(r.rotation.start_date)} · Betelepített: ${num(r.rotation.placed)} madár · Készítette: ${r.by}, ${huDate(r.generated)}`; ws.getCell('A3').font = { color: { argb: 'FF666666' } };
  let y = 5; const sec = t => { ws.mergeCells(y, 1, y, 6); const c = ws.getCell(y, 1); c.value = t; c.font = { bold: true, size: 12, color: { argb: GOLD } }; c.border = { bottom: { style: 'medium', color: { argb: GOLD } } }; y++; };
  const kvRow = (l, v, f, note) => { ws.getCell(y, 1).value = l; ws.getCell(y, 1).font = { bold: true }; const c = ws.getCell(y, 2); c.value = v ?? '–'; if (f && v != null) c.numFmt = f; c.alignment = { horizontal: 'right' }; if (note) { ws.mergeCells(y, 3, y, 6); ws.getCell(y, 3).value = note; ws.getCell(y, 3).font = { color: { argb: 'FF666666' } }; } for (let i = 1; i <= 6; i++) ws.getCell(y, i).border = { bottom: thin }; y++; };
  const sm = r.summary, k = !r.all && r.kpis[0] || null;
  sec('Fő mutatók');
  kvRow('Élő létszám a hét elején', sm.alive_start, I, 'madár');
  kvRow('Elhullás a héten', sm.dead, I, `bak ${num(sm.dead_male)} · tojó ${num(sm.dead_female)}`);
  kvRow('Elhullás a héten, %', sm.mort_pct, P, 'a hét eleji létszámhoz');
  kvRow('Összes elhullás eddig, %', sm.cum_pct, P, 'a betelepítetthez');
  kvRow('Élő létszám a hét végén', sm.alive_end, I, 'madár');
  kvRow('Vízfogyás', sm.water_m3, F1, 'm³ (vízóra-leolvasásokból)');
  kvRow('Gázfogyás', sm.gas_m3, I, 'm³ (gázóra-leolvasásokból)');
  kvRow('Beszállított takarmány', sm.feed_del_t, F1, 't');
  if (k) { kvRow('Takarmányfogyás', k.feed_t, F1, 't' + (k.feed_est ? ' (részben becsült a normából)' : ' (silóleolvasásokból)')); kvRow('Takarmány madaranként', k.feed_kg_bird, F2, `kg/madár · eddig összesen ${num(k.cum_feed_kg_bird, 2)} kg`);
    kvRow('Víz madaranként', k.water_l_bird, F2, 'l/madár' + (k.water_feed ? ` · víz:takarmány ${num(k.water_feed, 1)}` : ''));
    kvRow('Átlagsúly (vegyes)', k.w_mix_g != null ? k.w_mix_g / 1000 : null, F3, k.w_male_g ? `kg · bak ${num(k.w_male_g / 1000, 3)}, tojó ${num((k.w_female_g || 0) / 1000, 3)} kg` : 'kg');
    kvRow('Napi súlygyarapodás', k.adg_g != null ? k.adg_g / 1000 : null, F3, 'kg/madár/nap'); kvRow('Takarmányhasznosítás (FCR)', k.fcr, F2, 'kg takarmány / kg súlygyarapodás' + (k.fcr_est ? ' (becsült)' : '')); }
  kvRow('Feladatok', `${sm.tasks_done} / ${sm.tasks}`, null, 'elvégezve / összes');
  if (r.costs) { y++; sec('Költségek (csak tulaj)'); kvRow('Takarmány a héten', r.costs.feed, I + ' "Ft"', 'a szállítólevelek ára alapján'); kvRow('Gáz a héten', r.costs.gas, I + ' "Ft"', r.costs.gas_price ? `${num(r.costs.gas_price)} Ft/m³` : 'nincs gázár megadva'); }
  y++; sec('Istállónként');
  const hdr = ['Istálló', 'Létszám elején', 'Elhullás bak', 'Elhullás tojó', 'Létszám végén', 'Víz (m³)'];
  hdr.forEach((t, i) => { const c = ws.getCell(y, i + 1); c.value = t; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GOLD } }; c.border = border; }); y++;
  for (const s of r.perStall) { [s.stall, s.alive_start, s.dead_male, s.dead_female, s.alive_end, s.water != null ? s.water / 1000 : null].forEach((v, i) => { const c = ws.getCell(y, i + 1); c.value = v ?? '–'; c.border = border; if (i && v != null) c.numFmt = i === 5 ? F1 : I; }); y++; }
  if (sm.missing.length) { y++; sec('Hiányzó napi beírások'); ws.mergeCells(y, 1, y, 6); const c = ws.getCell(y, 1); c.value = sm.missing.map(m => { const [d, ...s] = m.split(' '); return huDate(d).slice(6) + ' ' + s.join(' '); }).join(', '); c.alignment = { wrapText: true, vertical: 'top' }; ws.getRow(y).height = Math.min(400, 15 * Math.ceil(c.value.length / 90)); y++; }
  // 2–9. részletes lapok
  sheet('Napi adatok', 'Napi adatok istállónként', [['Dátum', 'date', 12, 'date'], ['Nap', 'day', 6], ['Istálló', 'stall', 14], ['Létszám a nap elején', 'alive_start', 12, I], ['Elhullás bak', 'dead_male', 9, I], ['Elhullás tojó', 'dead_female', 9, I], ['Elhullás össz.', 'dead', 9, I], ['Elhullás %', 'mort_pct', 9, '0.000"%"'],
    ['Vízóra', 'water_meter', 11, F1], ['Víz (l/nap)', 'water_use', 11, I], ['Hőm. reggel °C', 'temp_am', 9, F1], ['Hőm. délután °C', 'temp_pm', 9, F1], ['Min. hőm. °C', 'temp_min', 9, F1], ['Cél hőm. °C', 'temp_target', 9, F1], ['Pára %', 'hum', 8, I], ['Elhullás oka', 'causes', 24, null, 'wrap'], ['Megjegyzés', 'note', 30, null, 'wrap'], ['Rögzítette', 'by', 16]],
    r.daily, { total: ['dead_male', 'dead_female', 'dead', 'water_use'] });
  sheet('Telep (gáz)', 'Telepszintű adatok: gáz, tartály, gyógyszer', [['Dátum', 'date', 12, 'date'], ['Nap', 'day', 6], ['Gázóra (m³)', 'gas_meter', 12, F1], ['Gáz (m³/nap)', 'gas_use', 12, F1], ['Tartály %', 'tank', 10, I], ['Gyógyszer / vitamin', 'med', 30, null, 'wrap'], ['Rögzítette', 'by', 16]], r.farm, { total: ['gas_use'] });
  sheet('Súlymérés', 'Súlymérések', [['Dátum', 'date', 12, 'date'], ['Nap', 'day', 6], ['Istálló', 'stall', 14], ['Ivar', 'sex', 8], ['Átlagsúly (kg)', 'kg', 12, F3], ['Cél (kg)', 'target_kg', 10, F3], ['Eltérés %', 'dev_pct', 10, '+0.0"%";-0.0"%"'], ['Mért db', 'n', 8, I], ['Rögzítette', 'by', 16]], r.weigh, { empty: 'Ezen a héten nem volt súlymérés.' });
  sheet('Takarmány', 'Silóleolvasások', [['Dátum', 'date', 12, 'date'], ['Siló', 'silo', 16], ['Készlet (t)', 'level_t', 11, F2], ['Beszállítva (t)', 'delivered_t', 12, F2], ['Rögzítette', 'by', 16]], r.silo, { total: ['delivered_t'] });
  sheet('Szállítások', 'Takarmányszállítások', [['Dátum', 'date', 12, 'date'], ['Fázis', 'phase', 14], ['Mennyiség (t)', 't', 12, F2], ['Szállítólevél', 'doc', 16], ['Siló', 'silo', 14], ...(r.owner ? [['Ár (Ft/t)', 'price', 12, I], ['Érték (Ft)', 'cost', 14, I]] : []), ['Rögzítette', 'by', 16]], r.feedDel, { total: r.owner ? ['t', 'cost'] : ['t'], empty: 'Ezen a héten nem volt szállítás.' });
  sheet('Állategészségügy', 'Állatorvosi bejegyzések és vitamin/gyógyszer kiírások', [['Kezdete', 'from', 12, 'date'], ['Vége', 'to', 12, 'date'], ['Típus', 'kind', 14], ['Készítmény', 'product', 22, null, 'wrap'], ['Adag', 'dose', 16, null, 'wrap'], ['Várakozási idő (nap)', 'wd', 10, I], ['Állatorvos', 'vet', 16], ['Megjegyzés', 'note', 28, null, 'wrap'], ['Rögzítette', 'by', 16]],
    [...r.vet.map(v => ({ ...v, kind: VETK[v.kind] || v.kind })), ...r.meds.map(m => ({ from: m.from, to: m.to, kind: 'Vitamin / gyógyszer kiírás', product: m.name, dose: m.dose, note: m.note, by: m.by }))]);
  if (r.moves.length) sheet('Áthordás', 'Áthordások istállók között', [['Dátum', 'date', 12, 'date'], ['Honnan', 'from', 14], ['Hová', 'to', 14], ['Bak', 'm', 9, I], ['Tojó', 'f', 9, I], ['Rögzítette', 'by', 16]], r.moves, { total: ['m', 'f'] });
  sheet('Feladatok', 'Feladatok', [['Dátum', 'date', 12, 'date'], ['Időpont', 'at', 8], ['Feladat', 'title', 36, null, 'wrap'], ['Kinek', 'assignee', 16], ['Kész', 'done', 7], ['Elvégezte', 'done_by', 16]], r.tasks.map(t => ({ ...t, done: t.done ? 'igen' : 'nem' })));
  sheet('Heti mutatók', 'Heti fajlagos mutatók (rotáció eddig)', [['Hét', 'week', 6], ['Napok', 'days', 9], ['Élő a hét végén', 'alive', 12, I], ['Elhullás db', 'dead', 10, I], ['Elhullás %', 'mort_pct', 10, F2], ['Össz. elhullás %', 'cum_mort_pct', 11, F2], ['Bak (kg)', 'wm', 9, F3], ['Tojó (kg)', 'wf', 9, F3], ['Vegyes (kg)', 'wx', 10, F3], ['Gyarapodás (kg/nap)', 'adg', 12, F3],
    ['Takarmány (t)', 'feed_t', 11, F1], ['Takarmány (kg/madár)', 'feed_kg_bird', 12, F2], ['Össz. takarmány (kg/madár)', 'cum_feed_kg_bird', 13, F2], ['FCR', 'fcr', 8, F2], ['Víz (l/madár)', 'water_l_bird', 10, F2], ['Víz:takarmány', 'water_feed', 10, F1], ['Gáz (m³)', 'gas_m3', 10, I], ['Becsült takarmány', 'est', 10]],
    (r.kpis_all || []).map(w => ({ ...w, days: `${w.from_day}–${w.to_day}.`, wm: w.w_male_g != null ? w.w_male_g / 1000 : null, wf: w.w_female_g != null ? w.w_female_g / 1000 : null, wx: w.w_mix_g != null ? w.w_mix_g / 1000 : null, adg: w.adg_g != null ? w.adg_g / 1000 : null, est: w.feed_est ? 'igen' : '' })),
    { empty: r.rotation.historical ? 'Az Excelből betöltött rotációnál csak az elhullás ismert.' : 'Még nincs heti adat.' });
  await deliverXlsx(wb, `Eszes-Farm_reszletes_${String(r.rotation.name).replace(/[^\p{L}\p{N}]+/gu, '-')}_${r.all ? 'teljes' : r.sel.week + '-het'}.xlsx`);
}

const VIEWS = { heti: vHeti, ert: vErt, szia: vSzia, ma: vMa, rog: vRog, fel: vFel, bea: vBea, ele: vEle, tob: vTob, naplo: vNaplo, beall: vBeall, vet: vVet, szall: vSzall, fert: vFert, zaro: vZaro };
async function refreshBoot() { S.boot = await api('/bootstrap'); }
// a közös adatbázis minden változásakor újrarajzol, de nem írja felül a félig kitöltött űrlapot
let reT, routed = false;
document.addEventListener('input', e => { if (e.target.closest('#main form')) S.dirty = true; });
function onData() {
  const st = EF.S;
  if (st.err && !st.ready) return renderGate('Nem sikerült csatlakozni', st.err, true);
  if (!st.ready) return;
  const me = EF.me();
  if (!st.config) return renderGate('Még nincs telep', 'Ezzel a fiókkal nincs létrehozott telep. Jelentkezz ki, és válaszd a „telep létrehozása” lehetőséget.', true);
  if (!me.role) return renderGate('A profilod le van tiltva', 'Szólj a tulajnak, ha ez tévedés.', true);
  clearTimeout(reT);
  reT = setTimeout(async () => {
    const a = document.activeElement;
    const busy = S.dirty || (a && a.closest && a.closest('#main') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName));
    try { await refreshBoot(); } catch (e) { return renderGate('Hiba', e.message); }
    if (!routed) { routed = true; await new Promise(r => setTimeout(r, Math.max(0, T0 + 1400 - Date.now()))); return route(); }
    if (!busy) route(true);
  }, 300);
}
const T0 = Date.now();
async function start() {
  S.first = !location.hash || location.hash === '#';
  const u = await EF.authState();
  if (!u) { await new Promise(r => setTimeout(r, Math.max(0, T0 + 1200 - Date.now()))); return renderLogin(); }
  await EF.init(onData);
  onData();
}
window.addEventListener('hashchange', () => route());
start();
})();
