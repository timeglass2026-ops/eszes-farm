// ===== Eszes Farm – adatréteg a Firebase (Firestore) adatbázison =====
// Mindenki csak a saját ev/<…>_<azonosító> dokumentumaiba ír (ezt a firestore.rules kényszeríti ki),
// ezért senki nem írhatja felül más bejegyzését. A tulaj a config/main dokumentumban kezeli a profilokat és a szerepköröket.
// Az érvényes állapotot minden telefon maga számolja ki az összes bejegyzésből.
// Bejegyzések: heti dokumentum (w<hét>_<uid>) a napi adatokhoz, és egy állandó (c_<uid>) a beállítás jellegűekhez.
window.EF = (() => {
const DAY = 864e5;
const toMs = d => Date.parse(d + 'T00:00:00Z');
const addDays = (d, n) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((toMs(a) - toMs(b)) / DAY);
const hd = d => d ? d.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1. $2. $3.') : d;
const fmt = (n, d = 0) => Number(n).toLocaleString('hu-HU', { maximumFractionDigits: d, minimumFractionDigits: d });
function nowParts() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
class ApiError extends Error { constructor(status, m) { super(m); this.status = status; } }
const bad = m => new ApiError(400, m);
const forbid = m => new ApiError(403, m);

const DEFAULT_SETTINGS = { feed_lead_days: 2, gas_lead_days: 3, leave_days: 20, mortality_factor: 1.5, mortality_min: 5, feed_w14_kg: 1.6, feed_w56_kg: 2.2, water_per_feed: 2, water_dev_pct: 25, gas_dev_pct: 25, growth_dev_pct: 8, rearing_days: 42, brood_whole: 1, temp_warn: 3, temp_red: 5, gas_price: 0 };
const GROWTH = { M: [[0.16, 0.17], [0.36, 0.22], [0.73, 0.45], [1.34, 0.76], [2.06, 0.97], [2.94, 1.26], [3.99, 1.57], [5.10, 1.81]],
  F: [[0.15, 0.17], [0.38, 0.29], [0.71, 0.44], [1.16, 0.64], [1.71, 0.87], [2.49, 1.21], [3.33, 1.46], [4.27, 1.69]] };
// Aviagen B.U.T. 6 hivatalos napi takarmányfelvétele hetenként (g/madár/nap, 1–6. hét).
// A görbe alakját ebből vesszük, a mennyiséget Erik adataihoz igazítjuk: 1–4. hét 1,59 kg, 5–6. hét 2,1 kg madaranként.
const BUT6_FEED = { M: [24, 46, 75, 111, 154, 204], F: [21, 42, 66, 94, 128, 165] };
// Erik 2026-12-06: Indító 1 az 1–4. hét 1,6 kg/madár, Indító 2 az 5–6. hét 2,2 kg/madár
const PHASES = [['Indító 1', 1, 28], ['Indító 2', 29, 42]];
const OLD_PHASES = 'Indító 1,1,14|Indító 2,15,28|Nevelő 1,29,42|Nevelő 2,43,56';
const KEEP_WEEKS = 10;            // ennyi hétnyi napi bejegyzést tölt be (a lezárt rotációk archívumban maradnak)
const CFG_WK = 999999;            // az állandó dokumentum „hete”, hogy ugyanaz a lekérdezés hozza
const weekNo = (ms = Date.now()) => Math.floor(ms / DAY / 7);
const EMAIL_DOMAIN = '@eszes-farm.app';
const NTFY = 'https://ntfy.sh/';
const CONFIG_TYPES = ['rot', 'silodef', 'settings', 'phases', 'growth', 'arch', 'move', 'pushok', 'leave', 'leaveok', 'vet', 'feeddel', 'cleancyc', 'cleanck', 'crew', 'ship', 'aikey', 'repinfo'];
const MGR_TYPES = ['rot', 'silodef', 'settings', 'phases', 'growth', 'arch', 'task', 'shift', 'move', 'med', 'leaveok', 'vet', 'feeddel', 'cleancyc', 'crew', 'ship', 'aikey', 'repinfo'];
// elhullási riasztás: életkor-sávok, a határokat a korábbi rotációk adataiból számolja
const MORT_BANDS = [[1, 3], [4, 7], [8, 14], [15, 21], [22, 28], [29, 35], [36, 999]];
const MORT_MIN = 3; // ennél kevesebb elhullásra nem riaszt
// elhullás oka (a napi rögzítésnél jelölhető, több is)
const CAUSES = [['gyenge', 'Gyenge, nem evett'], ['lab', 'Láb, sántítás'], ['legz', 'Légzőszervi'], ['bel', 'Bél, hasmenés'], ['taposott', 'Eltaposott, összefulladt'], ['csip', 'Csipkedés'], ['kiszar', 'Kiszáradt'], ['egyeb', 'Egyéb, ismeretlen']];
// célhőmérséklet °C – Aviagen Turkeys kereskedelmi tartási útmutató, 2. táblázat: [hagyományos körös, egész ólas] (1. nap, majd 1–6. hét)
const CLIMATE_T = [[30, 34], [28, 31], [27, 29], [25, 28], [23, 24], [22, 22], [21, 21]];
const HUM_RANGE = [50, 70]; // relatív páratartalom, ugyanonnan
// takarítás és fertőtlenítés két rotáció között (Aviagen útmutató lépései alapján)
const CLEAN_STEPS = [['rag', 'Rágcsálóirtás: csalétek kihelyezése'], ['etet', 'Etetők, tápvezeték, silók kiürítése'], ['alom', 'Alom, por, szennyeződés kihordása'], ['seper', 'Padozat lekaparása, söprése'],
  ['szaraz', 'Száraz takarítás: ventilátorok, légbeejtők, rácsok'], ['mos', 'Nagynyomású mosás (meleg víz + tisztítószer)'], ['fert', 'Fertőtlenítés engedélyezett szerrel, száradás után'], ['eszk', 'Kiegészítő eszközök mosása, fertőtlenítése'],
  ['rovar', 'Rovarirtás (legyek, gabonafutrinka)'], ['viz', 'Itatóvezeték tisztítása, fertőtlenítése, átöblítése'], ['zar', 'Ajtók zárva, illetéktelenek kizárva'], ['szar', 'Teljes száradás után új alom (forgács)'], ['futes', 'Előfűtés, padló- és léghőmérséklet ellenőrzése'], ['minta', 'Higiéniai mintavétel, ha előírt']];

// ---------- állapot ----------
const S = { db: null, user: null, me: null, myId: null, isOwner: false, config: null, history: [], ev: new Map(), ready: false, listeners: new Set(), err: null, pendingMine: null };
const notify = () => { invalidate(); S.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
let ver = 0; const memo = new Map();
function invalidate() { ver++; memo.clear(); }
const cached = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };

function roleOf(uid) {
  if (!uid) return null;
  if (S.config && S.config.owner === uid) return 'owner';
  const p = S.config && S.config.people && S.config.people[uid];
  return p && p.active !== false ? p.role : null;
}
const nameOf = uid => (S.config && S.config.people && S.config.people[uid] && S.config.people[uid].name) || 'Ismeretlen';

// ---------- az összes bejegyzés feloldása ----------
function allRecords() {
  return cached('all', () => {
    const out = [];
    for (const [, doc] of S.ev) for (const [key, r] of Object.entries(doc.r || {})) if (r && r.ty) out.push({ ...r, _key: key, author: doc.author });
    out.sort((a, b) => a.ts - b.ts || (a._key < b._key ? -1 : 1));
    return out;
  });
}
// Eldönti, melyik bejegyzés érvényes egy adott kulcsra; a többit naplózza.
function resolve() {
  return cached('resolve', () => {
    const groups = new Map(), log = [];
    for (const r of allRecords()) {
      const role = roleOf(r.author);
      let ok = !!role, why = role ? '' : 'nincs szerepköre';
      if (ok && MGR_TYPES.includes(r.ty) && role === 'worker') { ok = false; why = 'dolgozó nem módosíthatja'; }
      const g = groups.get(r.ty + '|' + r.k);
      if (ok && ['entry', 'farm', 'siloread', 'weigh'].includes(r.ty) && role === 'worker') {
        const day = new Date(r.ts).toISOString().slice(0, 10);
        if (r.date < addDays(day, -1)) { ok = false; why = 'dolgozó csak mai/tegnapi napot írhat'; }
        else if (g && g.cur && g.cur.author !== r.author) { ok = false; why = 'más rögzítette'; }
      }
      if (ok && r.ty === 'mood' && r.k.split('@')[0] !== r.author) { ok = false; why = 'csak a saját hangulatát írhatja'; }
      if (ok && r.ty === 'done' && role === 'worker') {
        const t = groups.get('task|' + r.k);
        if (t && t.cur && t.cur.assignee && t.cur.assignee !== r.author) { ok = false; why = 'nem az ő feladata'; }
      }
      if (ok) { const prev = g && g.cur; groups.set(r.ty + '|' + r.k, { cur: r, first: g ? g.first : r }); log.push({ r, prev, ok: true }); }
      else log.push({ r, ok: false, why });
    }
    const cur = ty => [...groups.entries()].filter(([k]) => k.startsWith(ty + '|')).map(([, g]) => g.cur);
    return { cur, log };
  });
}

// ---------- táblák ----------
function tables() {
  return cached('tables', () => {
    const R = resolve();
    const rotations = [], stalls = [], entries = [];
    const addHist = (h, historical) => {
      const rid = (historical ? 'h:' : 'a:') + (h.id || h.name);
      if (rotations.some(r => r.id === rid)) return;
      rotations.push({ id: rid, name: h.name, start_date: h.start, active: false, historical: true, excel: historical, incomplete: h.complete === false, saved: h.report || null });
      const sid = rid + ':s';
      stalls.push({ id: sid, rotation_id: rid, name: 'Teljes telep', placed_male: h.placed_male, placed_female: h.placed_female });
      (h.days || []).forEach((d, i) => entries.push({ stall_id: sid, date: d.date || addDays(h.start, i + 1), dead_male: d.dead_male ?? d[0], dead_female: d.dead_female ?? d[1] }));
    };
    (S.history || []).forEach(h => addHist(h, true));
    const archived = new Set();
    for (const a of R.cur('arch')) if (!a.deleted) { addHist({ ...a.data, id: a.k }, false); archived.add(a.k); }
    const rots = R.cur('rot').filter(r => !r.deleted && !archived.has(r.k)).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
    const activeId = (R.cur('activerot')[0] || {}).rot;
    for (const r of rots) {
      rotations.push({ id: r.k, name: r.name, start_date: r.start_date, active: false, historical: false });
      r.stalls.forEach((s, i) => stalls.push({ id: r.k + ':' + i, rotation_id: r.k, name: s.name, placed_male: s.placed_male, placed_female: s.placed_female }));
    }
    const live = rotations.filter(r => !r.historical);
    const act = live.find(r => r.id === activeId) || (activeId === 'none' ? null : live[live.length - 1]);
    if (act) act.active = true;
    rotations.sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
    for (const e of R.cur('entry')) entries.push({ stall_id: e.stall, date: e.date, dead_male: e.dm, dead_female: e.df, water_meter: e.wm ?? null, note: e.note || '', temp_am: e.tam ?? null, temp_pm: e.tpm ?? null, temp_min: e.tmin ?? null, hum: e.hu ?? null, causes: e.ca || [], user_id: e.author, ts: e.ts });
    const farm = R.cur('farm').map(f => ({ rotation_id: f.rot, date: f.date, gas_meter: f.gas ?? null, gas_tank_pct: f.tank ?? null, medication: f.med || '', user_id: f.author, ts: f.ts }));
    const silos = R.cur('silodef').filter(s => !s.deleted).map(s => ({ id: s.k, name: s.name, capacity_t: s.cap, active: s.active !== false }));
    const siloReadings = R.cur('siloread').map(s => ({ silo_id: s.silo, date: s.date, level_t: s.level, delivered_t: s.del || 0, user_id: s.author, ts: s.ts }));
    const weighings = R.cur('weigh').map(w => ({ stall_id: w.stall, date: w.date, sex: w.sex, avg_g: w.g, sample_n: w.n || 0, user_id: w.author, ts: w.ts }));
    const st = R.cur('settings')[0];
    const settings = { ...DEFAULT_SETTINGS, ...(st ? st.values : {}) };
    if (settings.feed_w14_kg === 1.59) settings.feed_w14_kg = 1.6; if (settings.feed_w56_kg === 2.1) settings.feed_w56_kg = 2.2; // régi alapértékek frissítése
    const ph = R.cur('phases')[0];
    const phases = (ph && ph.list.map(p => [p.name, p.from_day, p.to_day].join(',')).join('|') !== OLD_PHASES ? ph.list : PHASES.map(([name, from_day, to_day]) => ({ name, from_day, to_day }))).map((p, i) => ({ id: i + 1, ...p }));
    const gr = R.cur('growth')[0];
    const growth = gr ? gr.rows : [...GROWTH.M.map(([w, f], i) => ({ week: i + 1, sex: 'M', weight_kg: w, feed_week_kg: f })), ...GROWTH.F.map(([w, f], i) => ({ week: i + 1, sex: 'F', weight_kg: w, feed_week_kg: f }))];
    const doneMap = new Map(R.cur('done').map(d => [d.k, d]));
    const tasks = R.cur('task').filter(t => !t.deleted).map(t => { const d = doneMap.get(t.k); const done = !!(d && d.done);
      return { id: t.k, title: t.title, date: t.date, at: t.at || '', assignee_id: t.assignee || null, created_by: t.author, done, done_by: done ? d.author : null, done_at: done ? new Date(d.ts).toISOString() : null }; });
    const shifts = R.cur('shift').filter(s => s.kind).map(s => ({ user_id: s.uid, date: s.date, kind: s.kind }));
    const moods = R.cur('mood').map(m => ({ user_id: m.author, date: m.date, mood: m.mood, note: m.note || '', ts: m.ts }));
    const moves = R.cur('move').filter(m => !m.deleted && m.from).map(m => ({ id: m.k, rotation_id: m.rot, date: m.date, from: m.from, to: m.to, m: m.m || 0, f: m.f || 0, user_id: m.author, ts: m.ts }));
    const meds = R.cur('med').filter(m => !m.deleted && m.name).map(m => ({ id: m.k, name: m.name, dose: m.dose || '', from: m.from, to: m.to, note: m.note || '', user_id: m.author, ts: m.ts }));
    const vet = R.cur('vet').filter(v => !v.deleted && v.date).map(v => ({ id: v.k, rotation_id: v.rot || null, date: v.date, to: v.to || v.date, kind: v.kind, product: v.product || '', dose: v.dose || '', wd: v.wd || 0, vet: v.vet || '', note: v.note || '', user_id: v.author, ts: v.ts }));
    const feedDel = R.cur('feeddel').filter(v => !v.deleted && v.date).map(v => ({ id: v.k, rotation_id: v.rot || null, date: v.date, phase: v.phase || '', t: v.t || 0, price: v.price || 0, doc: v.doc || '', silo: v.silo || '', user_id: v.author, ts: v.ts }));
    const photos = R.cur('photo').filter(v => !v.deleted && v.date).map(v => ({ id: v.k, date: v.date, stall_id: v.stall || '', note: v.note || '', user_id: v.author, ts: v.ts }));
    const cleanCyc = R.cur('cleancyc').filter(v => !v.deleted).map(v => ({ id: v.k, start: v.start, note: v.note || '', user_id: v.author, ts: v.ts })).sort((a, b) => a.ts - b.ts);
    const cleanCk = R.cur('cleanck').map(v => ({ k: v.k, done: !!v.done, note: v.note || '', user_id: v.author, ts: v.ts }));
    const crewR = R.cur('crew')[0];
    const crew = crewR ? { ids: crewR.ids || [], at: crewR.at || '07:30', to: crewR.to || '15:00', set: true } : { ids: null, at: '07:30', to: '15:00', set: false };
    const ships = R.cur('ship').filter(v => !v.deleted && v.date).map(v => ({ id: v.k, date: v.date, at: v.at || '', note: v.note || '', rotation_id: v.rot || null, user_id: v.author, ts: v.ts })).sort((a, b) => (a.date + a.at < b.date + b.at ? -1 : 1));
    return { crew, ships, vet, feedDel, photos, cleanCyc, cleanCk, rotations, stalls, entries, moves, meds, farm, silos, siloReadings, weighings, settings, phases, growth, tasks, shifts, moods };
  });
}

// ---------- elemzés (a szerveres változat átirata) ----------
function rotationSeries(T, rot) {
  const stalls = T.stalls.filter(s => s.rotation_id === rot.id);
  const ids = new Set(stalls.map(s => s.id));
  const placed = stalls.reduce((a, s) => a + s.placed_male + s.placed_female, 0);
  const placedMale = stalls.reduce((a, s) => a + s.placed_male, 0);
  const byDay = [];
  for (const e of T.entries) if (ids.has(e.stall_id)) { const d = diffDays(e.date, rot.start_date); if (d >= 1) { const v = byDay[d - 1] || (byDay[d - 1] = { m: 0, f: 0 }); v.m += e.dead_male; v.f += e.dead_female; } }
  let tm = 0, tf = 0; const daily = [], cum = [];
  for (let i = 0; i < byDay.length; i++) { const v = byDay[i] || { m: 0, f: 0 }; tm += v.m; tf += v.f; daily.push(v.m + v.f); cum.push(placed ? (tm + tf) / placed * 100 : 0); }
  return { id: rot.id, name: rot.name, start_date: rot.start_date, active: !!rot.active, historical: !!rot.historical, incomplete: !!rot.incomplete, placed, placed_male: placedMale, placed_female: placed - placedMale,
    stalls: stalls.length, dead: tm + tf, dead_male: tm, dead_female: tf, pct: placed ? (tm + tf) / placed * 100 : 0,
    pct_male: placedMale ? tm / placedMale * 100 : 0, pct_female: placed - placedMale ? tf / (placed - placedMale) * 100 : 0, days: byDay.length, daily, cum };
}
const allSeries = T => cached('series', () => T.rotations.map(r => rotationSeries(T, r)));
function baseline(series, excludeId) {
  const done = series.filter(s => s.id !== excludeId && !s.active && !s.incomplete && s.placed && s.days >= 30);
  const max = Math.max(0, ...done.map(s => s.days)); const rate = [], avgCum = [];
  for (let i = 0; i < max; i++) { const v = done.filter(s => i < s.days).map(s => s.daily[i] / s.placed); rate.push(v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null); }
  for (let i = 0; i < max; i++) { const v = done.filter(s => i < s.days).map(s => s.cum[i]); if (v.length < 3) break; avgCum.push(v.reduce((a, b) => a + b, 0) / v.length); }
  return { rate, avgCum };
}
const activeRot = T => T.rotations.find(r => r.active) || null;
const bandOf = day => MORT_BANDS.findIndex(([a, b]) => day >= a && day <= b);
const bandName = b => b.to >= 999 ? `${b.from}. naptól` : `${b.from}–${b.to}. nap`;
function quant(v, p) { const s = v.slice().sort((a, b) => a - b); const k = (s.length - 1) * p, f = Math.floor(k); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (k - f); }
// napi elhullás az élő létszám arányában, életkor-sávonként, a lezárt rotációkból (Excel + archivált)
function mortNorms(T) {
  return cached('norms', () => {
    const obs = MORT_BANDS.map(() => []); let rots = 0;
    for (const s of allSeries(T)) { if (s.active || !s.historical || !s.placed || !s.days) continue; rots++; let alive = s.placed;
      for (let i = 0; i < s.daily.length; i++) { const b = bandOf(i + 1); if (b >= 0 && alive > 0) obs[b].push(s.daily[i] / alive); alive -= s.daily[i]; } }
    return { rotations: rots, bands: MORT_BANDS.map(([from, to], i) => { const o = obs[i];
      return o.length >= 10 ? { from, to, n: o.length, med: quant(o, .5), p75: quant(o, .75), p90: quant(o, .9), max: Math.max(...o) } : { from, to, n: o.length, med: null, p75: null, p90: null, max: null }; }) };
  });
}
// élő létszám egy istállóban a nap elején (az aznapi áthordással együtt)
function stallCount(T, s, date) {
  let n = s.placed_male + s.placed_female;
  for (const m of T.moves || []) if (m.date <= date) { if (m.to === s.id) n += m.m + m.f; if (m.from === s.id) n -= m.m + m.f; }
  for (const e of T.entries) if (e.stall_id === s.id && e.date < date) n -= e.dead_male + e.dead_female;
  return n;
}
function meterUsage(rows, key) {
  const out = [];
  for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i]; if (a[key] == null || b[key] == null) continue; const d = diffDays(b.date, a.date); if (d <= 0) continue; const u = (b[key] - a[key]) / d; if (u >= 0) out.push({ date: b.date, use: u }); }
  return out;
}
function siloForecast(T, today) {
  return T.silos.filter(s => s.active).sort((a, b) => a.name.localeCompare(b.name, 'hu')).map(s => {
    const rows = T.siloReadings.filter(r => r.silo_id === s.id && r.date <= today).sort((a, b) => a.date < b.date ? -1 : 1).slice(-8);
    const last = rows[rows.length - 1]; let used = 0, span = 0;
    for (let i = 1; i < rows.length; i++) { const d = diffDays(rows[i].date, rows[i - 1].date), c = rows[i - 1].level_t + rows[i].delivered_t - rows[i].level_t; if (d > 0 && c >= 0) { used += c; span += d; } }
    const rate = span ? used / span : null, left = last && rate ? last.level_t / rate : null;
    return { id: s.id, name: s.name, capacity_t: s.capacity_t, level_t: last ? last.level_t : null, last_date: last ? last.date : null, rate_t_day: rate, days_left: left, empty_date: left != null ? addDays(last.date, Math.floor(left)) : null };
  });
}
function gasForecast(T, rot, today) {
  if (!rot) return null;
  const rows = T.farm.filter(f => f.rotation_id === rot.id && f.date <= today && f.gas_tank_pct != null).sort((a, b) => a.date < b.date ? -1 : 1).slice(-8);
  if (!rows.length) return null;
  const last = rows[rows.length - 1]; let drop = 0, span = 0;
  for (let i = 1; i < rows.length; i++) { const d = diffDays(rows[i].date, rows[i - 1].date), c = rows[i - 1].gas_tank_pct - rows[i].gas_tank_pct; if (d > 0 && c >= 0) { drop += c; span += d; } }
  const rate = span ? drop / span : null, left = rate ? last.gas_tank_pct / rate : null;
  return { pct: last.gas_tank_pct, date: last.date, rate_pct_day: rate, days_left: left, empty_date: left != null ? addDays(last.date, Math.floor(left)) : null };
}
function dashboard(T, today, hourNow) {
  const st = T.settings, rot = activeRot(T), silos = siloForecast(T, today), gas = gasForecast(T, rot, today), alerts = [];
  for (const s of silos) if (s.days_left != null && s.days_left <= st.feed_lead_days + 2)
    alerts.push({ level: s.days_left <= st.feed_lead_days ? 'red' : 'warn', kind: 'feed', title: `Tápot rendelni: ${s.name}`, text: `Kb. ${fmt(s.days_left, 1)} nap múlva kiürül (${hd(s.empty_date)}). Szállítás ${st.feed_lead_days} nap.` });
  if (gas && gas.days_left != null && gas.days_left <= st.gas_lead_days + 3)
    alerts.push({ level: gas.days_left <= st.gas_lead_days ? 'red' : 'warn', kind: 'gas', title: `Gáz: ${fmt(gas.pct)}% a tartályban`, text: `A mostani fogyással kb. ${fmt(gas.days_left, 1)} nap. Szállítás ${st.gas_lead_days} nap.` });
  if (!rot) return { rotation: null, today, alerts, silos, gas, stalls: [], kpi: null };
  const series = allSeries(T), cur = series.find(s => s.id === rot.id), base = baseline(series, rot.id), norms = mortNorms(T), day = diffDays(today, rot.start_date);
  const stalls = T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu'));
  const stallOut = [];
  for (const s of stalls) {
    const mine = T.entries.filter(e => e.stall_id === s.id);
    const e = mine.find(x => x.date === today);
    const alive = stallCount(T, s, today);
    const nb = day >= 1 ? norms.bands[bandOf(day)] : null, hasN = !!(nb && nb.p90 != null && alive > 0);
    const expected = hasN ? nb.med * alive : null, dead = e ? e.dead_male + e.dead_female : null;
    if (e && hasN && dead >= MORT_MIN) {
      const rate = dead / alive, src = `A korábbi ${norms.rotations} rotációban ebben a korban (${bandName(nb)})`;
      if (rate > nb.max) alerts.push({ level: 'red', kind: 'mortality', title: `${s.name}: kiugró elhullás`,
        text: `${dead} db ma (${day}. nap, ${fmt(alive)} madárból). ${src} erre a létszámra a legrosszabb nap is csak kb. ${fmt(nb.max * alive)} db volt, általában ${fmt(expected)} db.` });
      else if (rate > nb.p90) alerts.push({ level: 'warn', kind: 'mortality', title: `${s.name}: a szokásosnál több az elhullás`,
        text: `${dead} db ma (${day}. nap, ${fmt(alive)} madárból). ${src} erre a létszámra általában ${fmt(expected)} db, 10 napból 9-en legfeljebb ${fmt(nb.p90 * alive)} db.` });
    }
    if (e && day >= 0 && alive > 0) alerts.push(...climateAlerts(T, s.name, e, day));
    if (!e && hourNow >= 10 && day >= 1 && alive > 0) alerts.push({ level: 'warn', kind: 'missing', title: `${s.name}: nincs még rögzítve`, text: 'A mai elhullás és vízóra még hiányzik.' });
    const wrows = mine.filter(x => x.date <= today && x.water_meter != null).sort((a, b) => a.date < b.date ? -1 : 1).slice(-5);
    const wu = meterUsage(wrows, 'water_meter'); let waterToday = null, waterAvg = null;
    let waterNorm = null;
    if (wu.length && wu[wu.length - 1].date === today) {
      waterToday = wu[wu.length - 1].use; const prev = wu.slice(0, -1);
      waterNorm = alive > 0 && day >= 1 ? alive * targetWaterDay(T, day, cur.placed ? cur.placed_male / cur.placed : .5) : null;
      const nd = waterNorm ? (waterToday - waterNorm) / waterNorm * 100 : 0;
      if (waterNorm && (nd <= -25 || nd >= 50)) alerts.push({ level: 'warn', kind: 'water', title: `${s.name}: ${nd < 0 ? 'kevesebbet' : 'többet'} isznak a normánál`,
        text: `${fmt(waterToday)} l ma. ${day}. napon ${fmt(alive)} madárra a norma kb. ${fmt(waterNorm)} l (a takarmány kétszerese, 20–25 °C-on), az eltérés ${nd > 0 ? '+' : ''}${fmt(nd)}%.${Math.abs(nd) > 150 ? ' Ekkora eltérés valószínűleg elírás a vízóra-állásnál.' : nd < 0 ? ' Nézd meg az itatókat és a vízvezetéket.' : ''}` });
      else if (prev.length) { waterAvg = prev.reduce((a, b) => a + b.use, 0) / prev.length; const dev = waterAvg ? (waterToday - waterAvg) / waterAvg * 100 : 0;
        if (Math.abs(dev) >= st.water_dev_pct) alerts.push({ level: 'warn', kind: 'water', title: `${s.name}: ${dev > 0 ? 'sok' : 'kevés'} a víz`,
          text: `${fmt(waterToday)} l ma, az előző napok átlaga ${fmt(waterAvg)} l (${dev > 0 ? '+' : ''}${fmt(dev)}%).${Math.abs(dev) > 150 ? ' Ekkora eltérés valószínűleg elírás a vízóra-állásnál, nézd meg a rögzítést.' : ''}` }); }
    }
    stallOut.push({ id: s.id, name: s.name, placed: s.placed_male + s.placed_female, alive, dead_today: dead, expected_today: expected, water_today: waterToday, water_avg: waterAvg, water_norm: waterNorm,
      temp_target: targetTemp(T, day), entry: e ? { ...e, user_name: e.user_id ? nameOf(e.user_id) : '' } : null });
  }
  if (day >= 3 && cur && cur.daily.length >= day && !alerts.some(a => a.kind === 'mortality')) {
    let ok = true, sum = 0, exp = 0;
    for (let d = day - 2; d <= day && ok; d++) { const b = norms.bands[bandOf(d)], al = cur.placed - cur.daily.slice(0, d - 1).reduce((a, x) => a + x, 0), x = cur.daily[d - 1];
      if (!b || b.p75 == null || x < MORT_MIN || x / al <= b.p75) ok = false; else { sum += x; exp += b.med * al; } }
    if (ok) alerts.push({ level: 'warn', kind: 'mortality', title: '3 napja a szokásosnál több az elhullás',
      text: `Az utolsó 3 napban összesen ${fmt(sum)} db. A korábbi rotációkban ebben a korban ennyi idő alatt általában kb. ${fmt(exp)} db volt.` });
  }
  { const rs = silos.filter(x => x.rate_t_day != null && x.last_date && diffDays(today, x.last_date) <= 3);
    if (rs.length && day >= 7) { const real = rs.reduce((a, x) => a + x.rate_t_day, 0), aliveAll = stallOut.reduce((a, x) => a + Math.max(x.alive, 0), 0), ms = cur.placed ? cur.placed_male / cur.placed : .5;
      let exp = 0; for (let d = day - 3; d <= day; d++) exp += aliveAll * (ms * targetFeedDay(T, 'M', d) + (1 - ms) * targetFeedDay(T, 'F', d)) / 1000 / 4;
      const dv = exp ? (real - exp) / exp * 100 : 0;
      if (exp && Math.abs(dv) >= 20) alerts.push({ level: 'warn', kind: 'feeduse', title: `Tápfogyás ${dv > 0 ? 'több' : 'kevesebb'} a normánál`,
        text: `A silók szerint kb. ${fmt(real, 2)} t/nap fogy, ${day}. napon ${fmt(aliveAll)} madárra a norma kb. ${fmt(exp, 2)} t/nap (${dv > 0 ? '+' : ''}${fmt(dv)}%).${dv < 0 ? ' Kevés evés betegség vagy etetőhiba jele lehet.' : ' Nézd meg, nem szóródik-e a táp.'}` }); } }
  const frows = T.farm.filter(f => f.rotation_id === rot.id && f.date <= today).sort((a, b) => a.date < b.date ? -1 : 1);
  const gu = meterUsage(frows.filter(f => f.gas_meter != null).slice(-9), 'gas_meter'); let gasToday = null, gasAvg = null;
  if (gu.length && gu[gu.length - 1].date === today) {
    gasToday = gu[gu.length - 1].use; const prev = gu.slice(0, -1);
    if (prev.length) { gasAvg = prev.reduce((a, b) => a + b.use, 0) / prev.length; const dev = gasAvg ? (gasToday - gasAvg) / gasAvg * 100 : 0;
      if (Math.abs(dev) >= st.gas_dev_pct) alerts.push({ level: 'warn', kind: 'gasuse', title: `Gázfogyás ${dev > 0 ? 'magas' : 'alacsony'}`,
        text: `${fmt(gasToday)} m³ ma, az előző napok átlaga ${fmt(gasAvg)} m³ (${dev > 0 ? '+' : ''}${fmt(dev)}%).${Math.abs(dev) > 150 ? ' Ekkora eltérés valószínűleg elírás a gázóra-állásnál.' : ''}` }); }
  }
  const lastFarm = frows[frows.length - 1];
  const farm = lastFarm ? { ...lastFarm, user_name: nameOf(lastFarm.user_id) } : null;
  for (const v of T.vet) { const end = addDays(v.to, v.wd || 0); if (v.wd > 0 && v.date <= today && end >= today)
    alerts.push({ level: 'info', kind: 'withdrawal', title: `Várakozási idő: ${v.product || v.kind}`, text: `${hd(end)}-ig tart az élelmezés-egészségügyi várakozási idő (${v.wd} nap az utolsó kezelés után). Addig a madarakat nem szabad vágóhídra adni.` }); }
  for (const x of T.ships) { const dd = diffDays(x.date, today); if (dd >= 0 && dd <= 3)
    alerts.push({ level: 'info', kind: 'ship', title: `Elszállítás ${dd === 0 ? 'ma' : dd === 1 ? 'holnap' : hd(x.date)}${x.at ? ', ' + x.at : ''}`, text: x.note || 'Készítsd elő a rakodást: itatók, etetők felhúzása, terelőfalak, rakodóút.' }); }
  alerts.sort((a, b) => (a.level === 'red' ? 0 : 1) - (b.level === 'red' ? 0 : 1));
  const ai = day >= 1 ? base.avgCum[Math.min(day, base.avgCum.length) - 1] : null;
  return { rotation: { id: rot.id, name: rot.name, start_date: rot.start_date, day, placed: cur.placed, stalls: stalls.length, weigh: weighInfo(T, rot, today) }, today, alerts, silos, gas, stalls: stallOut, farm,
    kpi: { dead_today: stallOut.reduce((a, s) => a + (s.dead_today || 0), 0), cum_pct: cur.pct, avg_cum_pct: ai ?? null, best: (() => { const done = series.filter(s => !s.active && !s.incomplete && s.days >= 30 && s.placed); if (!done.length || day < 1) return null; const b = done.reduce((p, c) => p.pct < c.pct ? p : c); return { name: b.name, cum_pct: b.cum[Math.min(day, b.cum.length) - 1], final_pct: b.pct }; })(),
      expected_today: stallOut.reduce((a, s) => a + (s.expected_today || 0), 0) || null, gas_today: gasToday, gas_avg: gasAvg,
      water_today: stallOut.some(s => s.water_today != null) ? stallOut.reduce((a, s) => a + (s.water_today || 0), 0) : null } };
}
// napi idősorok a mostani rotációra (a Ma oldal grafikonjaihoz), index = életnap (0 = betelepítés napja)
function trend(T, today) {
  const rot = activeRot(T); if (!rot) return null;
  const D = Math.max(1, diffDays(today, rot.start_date)), norms = mortNorms(T), nul = () => Array(D + 1).fill(null);
  const dateOf = i => addDays(rot.start_date, i), idx = d => { const i = diffDays(d, rot.start_date); return i >= 0 && i <= D ? i : -1; };
  const series = allSeries(T), cur = series.find(s => s.id === rot.id), ms = cur && cur.placed ? cur.placed_male / cur.placed : .5;
  const done = series.filter(s => !s.active && !s.incomplete && s.days >= 30 && s.placed), best = done.length ? done.reduce((p, c) => p.pct < c.pct ? p : c) : null;
  const avg = baseline(series, rot.id).avgCum;
  const stalls = T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu')).map(s => {
    const o = { id: s.id, name: s.name, dead: nul(), dead_m: nul(), dead_f: nul(), expected: nul(), alive: nul(), water: nul(), water_norm: nul(), tam: nul(), tpm: nul(), tmin: nul(), hum: nul() };
    const mine = T.entries.filter(e => e.stall_id === s.id).sort((a, b) => a.date < b.date ? -1 : 1);
    for (let i = 0; i <= D; i++) { const al = stallCount(T, s, dateOf(i)); o.alive[i] = al;
      if (i >= 1 && al > 0) { const b = norms.bands[bandOf(i)]; if (b && b.med != null) o.expected[i] = b.med * al; o.water_norm[i] = al * targetWaterDay(T, i, ms); } }
    for (const e of mine) { const i = idx(e.date); if (i < 0) continue;
      o.dead_m[i] = e.dead_male; o.dead_f[i] = e.dead_female; o.dead[i] = e.dead_male + e.dead_female;
      o.tam[i] = e.temp_am; o.tpm[i] = e.temp_pm; o.tmin[i] = e.temp_min; o.hum[i] = e.hum; }
    for (const u of meterUsage(mine.filter(e => e.water_meter != null), 'water_meter')) { const i = idx(u.date); if (i >= 0) o.water[i] = u.use; }
    return o; });
  const sum = k => { const a = nul(); for (let i = 0; i <= D; i++) { const v = stalls.map(s => s[k][i]).filter(x => x != null); if (v.length) a[i] = v.reduce((p, q) => p + q, 0); } return a; };
  const dead = sum('dead'), cum = nul(); let acc = 0;
  for (let i = 1; i <= D; i++) { if (dead[i] != null) acc += dead[i]; cum[i] = cur && cur.placed ? acc / cur.placed * 100 : null; }
  const lastDead = dead.reduce((p, v, i) => v != null ? i : p, 0); for (let i = lastDead + 1; i <= D; i++) cum[i] = null;
  const frows = T.farm.filter(f => f.rotation_id === rot.id).sort((a, b) => a.date < b.date ? -1 : 1);
  const gas = nul(), tank = nul();
  for (const u of meterUsage(frows.filter(f => f.gas_meter != null), 'gas_meter')) { const i = idx(u.date); if (i >= 0) gas[i] = u.use; }
  for (const f of frows) { const i = idx(f.date); if (i >= 0 && f.gas_tank_pct != null) tank[i] = f.gas_tank_pct; }
  const silos = T.silos.filter(s => s.active).sort((a, b) => a.name.localeCompare(b.name, 'hu')).map(s => { const lv = nul();
    for (const r of T.siloReadings.filter(r => r.silo_id === s.id)) { const i = idx(r.date); if (i >= 0) lv[i] = r.level_t; } return { name: s.name, capacity_t: s.capacity_t, level: lv }; });
  const pick = arr => Array.from({ length: D + 1 }, (_, i) => i >= 1 && arr && arr[i - 1] != null ? arr[i - 1] : null);
  return { rotation: { id: rot.id, name: rot.name, start_date: rot.start_date, day: D, placed: cur ? cur.placed : 0 }, dates: Array.from({ length: D + 1 }, (_, i) => dateOf(i)),
    temp_target: Array.from({ length: D + 1 }, (_, i) => targetTemp(T, i)), hum_range: HUM_RANGE, stalls,
    total: { dead, dead_m: sum('dead_m'), dead_f: sum('dead_f'), expected: sum('expected'), water: sum('water'), water_norm: sum('water_norm'), cum_pct: cum, best_cum: best ? pick(best.cum) : null, best_name: best ? best.name : null, avg_cum: avg.length ? pick(avg) : null, gas, tank },
    silos };
}
function std(T) { const by = { M: [], F: [] }; for (const r of [...T.growth].sort((a, b) => a.week - b.week)) by[r.sex][r.week - 1] = r; by.M = by.M.filter(Boolean); by.F = by.F.filter(Boolean); return by; }
function targetWeight(s, sex, day) {
  const a = s[sex]; if (!a.length) return null; const w = day / 7;
  if (w <= 1) return 0.058 + (a[0].weight_kg - 0.058) * w;
  const i = Math.floor(w), fr = w - i, n = a.length;
  if (i >= n) return n > 1 ? a[n - 1].weight_kg + (a[n - 1].weight_kg - a[n - 2].weight_kg) * (w - n) : a[n - 1].weight_kg;
  return a[i - 1].weight_kg + (a[i].weight_kg - a[i - 1].weight_kg) * fr;
}
// várható takarmány kg/madár/nap: B.U.T. 6 görbe, a beállított 1–4. heti és 5–6. heti összesre skálázva
function feedScale(T) { return cached('fscale', () => { const st = T.settings, sum = (a, b) => [...BUT6_FEED.M.slice(a, b), ...BUT6_FEED.F.slice(a, b)].reduce((x, y) => x + y, 0) * 7 / 2 / 1000;
  return { k14: (st.feed_w14_kg || 1.59) / sum(0, 4), k56: (st.feed_w56_kg || 2.1) / sum(4, 6) }; }); }
function targetFeedDay(T, sex, day) { if (day < 1) return 0; const w = Math.min(Math.ceil(day / 7), 6), k = feedScale(T); return BUT6_FEED[sex][w - 1] / 1000 * (w <= 4 ? k.k14 : k.k56); }
// várható ivóvíz l/madár/nap (a takarmány kétszerese, 20–25 °C-on)
const targetWaterDay = (T, day, maleShare) => (maleShare * targetFeedDay(T, 'M', day) + (1 - maleShare) * targetFeedDay(T, 'F', day)) * (T.settings.water_per_feed || 2);
function targetTemp(T, day) { if (day == null || day < 0) return null; const col = T.settings.brood_whole === 0 ? 0 : 1; const w = day <= 1 ? 0 : Math.min(Math.ceil(day / 7), 6); return CLIMATE_T[w][col]; }
function climateAlerts(T, name, e, day) {
  const out = [], tg = targetTemp(T, day), st = T.settings, wl = st.temp_warn || 3, rl = st.temp_red || 5;
  const chk = (v, lbl, lowOnly) => { if (v == null || tg == null) return; const d = v - tg; if (lowOnly && d > 0) return; const a = Math.abs(d);
    if (a >= wl) out.push({ level: a >= rl ? 'red' : 'warn', kind: 'climate', title: `${name}: ${d < 0 ? 'hideg' : 'meleg'} van (${lbl})`, text: `${fmt(v, 1)} °C, a ${day}. napon a cél kb. ${tg} °C (Aviagen). ${d < 0 ? 'Nézd meg a fűtést és a huzatot; a fázó pulyka összebújik, kevesebbet eszik.' : 'Szellőztess; a melegtől lihegnek, kevesebbet esznek, többet isznak.'}` }); };
  chk(e.temp_am, 'reggel'); chk(e.temp_pm, 'este'); chk(e.temp_min, 'éjszakai minimum', true);
  if (e.hum != null && (e.hum < HUM_RANGE[0] - 10 || e.hum > HUM_RANGE[1] + 10)) out.push({ level: 'warn', kind: 'climate', title: `${name}: ${e.hum < HUM_RANGE[0] ? 'száraz' : 'párás'} a levegő (${fmt(e.hum)}%)`, text: `A cél ${HUM_RANGE[0]}–${HUM_RANGE[1]}%. ${e.hum > HUM_RANGE[1] ? 'Növeld a szellőztetést, nézd meg az itatókat, nem folynak-e; a nedves alom lábproblémát okoz.' : 'Túl száraz levegőben poros az ól, ez a légzőszervet terheli.'}` });
  return out;
}
// heti súlymérés: a betelepítés napjával azonos hétnapon (7., 14., 21. … életnap)
function weighInfo(T, rot, today) {
  if (!rot) return null; const day = diffDays(today, rot.start_date), end = T.settings.rearing_days || 42;
  const ids = new Set(T.stalls.filter(x => x.rotation_id === rot.id).map(x => x.id)), ws = T.weighings.filter(w => ids.has(w.stall_id));
  const lastDay = Math.floor(day / 7) * 7, lastDate = addDays(rot.start_date, lastDay);
  const nextDay = day % 7 === 0 ? day : lastDay + 7;
  return { due: day >= 7 && day <= end && day % 7 === 0, week: Math.floor(day / 7), done_today: ws.some(w => w.date === today),
    missed: day > 7 && day % 7 >= 1 && day % 7 <= 3 && lastDay >= 7 && lastDay <= end && !ws.some(w => w.date >= lastDate),
    last_date: lastDate, last_week: lastDay / 7, next_day: nextDay, next_date: nextDay <= end ? addDays(rot.start_date, nextDay) : null };
}
function growth(T, rot) {
  if (!rot) return null; const s = std(T), days = Math.max(T.settings.rearing_days || 42, 7), target = { M: [], F: [] };
  for (let d = 0; d <= days; d++) { target.M.push(targetWeight(s, 'M', d)); target.F.push(targetWeight(s, 'F', d)); }
  const stallName = new Map(T.stalls.filter(x => x.rotation_id === rot.id).map(x => [x.id, x.name]));
  const measured = T.weighings.filter(w => stallName.has(w.stall_id)).sort((a, b) => a.date < b.date ? -1 : 1).map(w => {
    const day = diffDays(w.date, rot.start_date), t = targetWeight(s, w.sex, day);
    return { ...w, stall: stallName.get(w.stall_id), day, target_kg: t, dev_pct: t ? (w.avg_g / 1000 - t) / t * 100 : null }; });
  return { target, measured };
}
function feedPlan(T, rot, today) {
  if (!rot) return null; const s = std(T), phases = [...T.phases].sort((a, b) => a.from_day - b.from_day), end = T.settings.rearing_days || 42, day0 = diffDays(today, rot.start_date);
  const st = T.stalls.filter(x => x.rotation_id === rot.id), ids = new Set(st.map(x => x.id));
  const dead = T.entries.filter(e => ids.has(e.stall_id) && e.date < today);
  const alive = { M: st.reduce((a, x) => a + x.placed_male, 0) - dead.reduce((a, e) => a + e.dead_male, 0), F: st.reduce((a, x) => a + x.placed_female, 0) - dead.reduce((a, e) => a + e.dead_female, 0) };
  const phaseOf = d => phases.find(p => d >= p.from_day && d <= p.to_day) || null, daily = [];
  for (let d = Math.max(day0, 1); d <= end; d++) { const p = phaseOf(d); daily.push({ day: d, date: addDays(rot.start_date, d), t: (alive.M * targetFeedDay(T, 'M', d) + alive.F * targetFeedDay(T, 'F', d)) / 1000, phase: p ? p.name : null }); }
  const perBird = (a, b) => { let m = 0, f = 0; for (let d = a; d <= b; d++) { m += targetFeedDay(T, 'M', d); f += targetFeedDay(T, 'F', d); } return { m, f }; };
  const per_phase = phases.filter(p => p.from_day <= end).map(p => { const pb = perBird(p.from_day, Math.min(p.to_day, end)); return { ...p, start_date: addDays(rot.start_date, p.from_day), kg_bird: (alive.M * pb.m + alive.F * pb.f) / Math.max(alive.M + alive.F, 1), total_t: (alive.M * pb.m + alive.F * pb.f) / 1000, remaining_t: daily.filter(x => x.phase === p.name).reduce((a, x) => a + x.t, 0) }; });
  const stock = siloForecast(T, today).reduce((a, x) => a + (x.level_t || 0), 0);
  let left = stock, runout = null; for (const x of daily) { left -= x.t; if (left < 0) { runout = x.date; break; } }
  const next = phases.find(p => p.from_day > day0) || null;
  return { day: day0, alive, stock_t: stock, model_daily_t: daily.length ? daily[0].t : 0, model_runout_date: runout, remaining_total_t: daily.reduce((a, x) => a + x.t, 0),
    current_phase: phaseOf(day0), next_phase: next, next_phase_date: next ? addDays(rot.start_date, next.from_day) : null, per_phase, daily };
}
function recommendations(T, today, hourNow) {
  const rot = activeRot(T), st = T.settings, out = [];
  if (!rot) return [{ level: 'info', title: 'Nincs aktív rotáció', text: 'A Beállításokban indíts új rotációt az istállókkal és a betelepített létszámmal.' }];
  const plan = feedPlan(T, rot, today), g = growth(T, rot), dash = dashboard(T, today, hourNow);
  { const k = dash.kpi, b = k && k.best; if (b && b.cum_pct != null && dash.rotation.day >= 3) { const diff = k.cum_pct - b.cum_pct;
    if (diff > 0.15) out.push({ level: diff > 0.5 ? 'red' : 'warn', title: `Elmaradás a legjobb rotációtól: +${fmt(diff, 2)} százalékpont`, text: `Most ${fmt(k.cum_pct, 2)}% a göngyölt elhullás, a ${b.name} rotációban ezen a napon ${fmt(b.cum_pct, 2)}% volt (a végén ${fmt(b.final_pct, 2)}%). Nézd át a hőmérsékletet, a szellőzést, az itatókat és az alomminőséget.` });
    else out.push({ level: 'ok', title: 'Tartjátok a legjobb rotáció ütemét', text: `Most ${fmt(k.cum_pct, 2)}%, a ${b.name} rotációban ezen a napon ${fmt(b.cum_pct, 2)}% volt.` }); } }
  if (plan.next_phase) { const n = diffDays(plan.next_phase_date, today);
    if (n <= 5) out.push({ level: 'warn', title: `Fázisváltás ${n} nap múlva: ${plan.next_phase.name}`, text: `${hd(plan.next_phase_date)} napjától ${plan.next_phase.name} takarmány kell. A fázis teljes igénye kb. ${fmt(plan.per_phase.find(p => p.id === plan.next_phase.id)?.remaining_t || 0, 1)} t. Rendeld meg úgy, hogy a régi takarmány addigra fogyjon el a silóból.` }); }
  if (plan.model_runout_date) { const n = diffDays(plan.model_runout_date, today);
    if (n <= st.feed_lead_days + 3) out.push({ level: n <= st.feed_lead_days ? 'red' : 'warn', title: `Tápkészlet ${n} napra elég`, text: `A silókban ${fmt(plan.stock_t, 1)} t van, a várható napi igény ${fmt(plan.model_daily_t, 2)} t. Rendelj legkésőbb ${hd(addDays(plan.model_runout_date, -st.feed_lead_days))} napig.` });
  } else if (plan.stock_t > 0) out.push({ level: 'ok', title: 'A tápkészlet kitart az előnevelés végéig', text: `${fmt(plan.stock_t, 1)} t van, a hátralévő igény kb. ${fmt(plan.remaining_total_t, 1)} t.` });
  for (const sex of ['M', 'F']) { const last = g.measured.filter(m => m.sex === sex).slice(-1)[0]; if (!last || last.dev_pct == null) continue; const nm = sex === 'M' ? 'bakok' : 'tojók';
    if (last.dev_pct <= -st.growth_dev_pct) out.push({ level: 'warn', title: `A ${nm} ${fmt(-last.dev_pct)}%-kal elmaradnak a célsúlytól`, text: `${last.stall}, ${last.day}. nap: ${fmt(last.avg_g / 1000, 3)} kg, cél ${fmt(last.target_kg, 3)} kg. Nézd meg a takarmány- és vízfelvételt, az etetők magasságát, a hőmérsékletet és a telepítési sűrűséget.` });
    else if (last.dev_pct >= st.growth_dev_pct) out.push({ level: 'ok', title: `A ${nm} ${fmt(last.dev_pct)}%-kal a célsúly fölött`, text: `${last.stall}, ${last.day}. nap: ${fmt(last.avg_g / 1000, 3)} kg, cél ${fmt(last.target_kg, 3)} kg.` }); }
  { const wi = dash.rotation.weigh;
    if (wi && wi.due && !wi.done_today) out.push({ level: 'warn', title: `Ma súlymérés: ${wi.week}. hét`, text: 'Ma van a betelepítés napja szerinti heti mérés. Istállónként mérj legalább 50 bakot és 50 tojót, és írd be a Rögzítés › Súlymérés részben.' });
    else if (wi && wi.due) out.push({ level: 'ok', title: `A ${wi.week}. heti súlymérés megvan`, text: 'Köszönjük, a mért súly bekerült a súlygörbébe.' });
    else if (wi && wi.missed) out.push({ level: 'warn', title: `Elmaradt a ${wi.last_week}. heti súlymérés`, text: `${hd(wi.last_date)} lett volna. Pótold minél előbb, a mai dátummal rögzítve is jó.` }); }
  for (const a of dash.alerts) {
    if (a.kind === 'mortality') out.push({ level: 'red', title: a.title, text: a.text + ' Boncoltass, nézd meg a vízfogyást és a hőmérsékletet az érintett istállóban.' });
    if (a.kind === 'water' && /kevés/.test(a.title)) out.push({ level: 'warn', title: a.title, text: a.text + ' A vízfelvétel csökkenése gyakran 1–2 nappal megelőzi a betegséget: ellenőrizd az itatókat és a madarakat.' });
  }
  return out;
}

// ---------- heti fajlagos mutatók ----------
// Hetente: elhullás, átlagsúly, napi súlygyarapodás, takarmány és víz madaranként, takarmányhasznosítás (FCR), gáz.
// A takarmányt a silóleolvasásokból számolja (készletcsökkenés + beszállítás); ha nincs elég leolvasás, a normából becsül.
const CHICK_KG = 0.058; // naposkori átlagsúly
function weeklyKpis(T, rot, today) {
  if (!rot) return null; const end = Math.min(diffDays(today, rot.start_date), T.settings.rearing_days || 42); if (end < 1) return { weeks: [] };
  const stalls = T.stalls.filter(x => x.rotation_id === rot.id), ids = new Set(stalls.map(x => x.id)), ents = T.entries.filter(e => ids.has(e.stall_id));
  const placedM = stalls.reduce((a, x) => a + x.placed_male, 0), placedF = stalls.reduce((a, x) => a + x.placed_female, 0), placed = placedM + placedF;
  const deadUpTo = (d, sex) => ents.filter(e => diffDays(e.date, rot.start_date) <= d).reduce((a, e) => a + (sex === 'M' ? e.dead_male : sex === 'F' ? e.dead_female : e.dead_male + e.dead_female), 0);
  const g = growth(T, rot), wAt = (sex, day) => { const m = g.measured.filter(x => x.sex === sex && Math.abs(x.day - day) <= 3); if (!m.length) return null; return m.reduce((a, x) => a + x.avg_g, 0) / m.length / 1000; };
  // napi takarmányfogyás silókból
  const feedDay = new Map(); for (const si of T.silos) { const r = T.siloReadings.filter(x => x.silo_id === si.id).sort((a, b) => a.date < b.date ? -1 : 1);
    for (let i = 1; i < r.length; i++) { const dd = diffDays(r[i].date, r[i - 1].date), c = r[i - 1].level_t + r[i].delivered_t - r[i].level_t; if (dd > 0 && c >= 0) for (let k = 0; k < dd; k++) { const dt = addDays(r[i - 1].date, k + 1); feedDay.set(dt, (feedDay.get(dt) || 0) + c / dd); } } }
  const weeks = []; let cumFeed = 0, cumEst = false, prevW = CHICK_KG;
  for (let w = 1; w <= Math.ceil(end / 7); w++) {
    const a = (w - 1) * 7 + 1, b = Math.min(w * 7, end), aliveStart = placed - deadUpTo(a - 1), aliveEnd = placed - deadUpTo(b), avgAlive = (aliveStart + aliveEnd) / 2;
    const dead = aliveStart - aliveEnd;
    let feed = 0, est = false; for (let d = a; d <= b; d++) { const dt = addDays(rot.start_date, d); if (feedDay.has(dt)) feed += feedDay.get(dt); else { est = true; const am = placedM - deadUpTo(d, 'M'), af = placedF - deadUpTo(d, 'F'); feed += (am * targetFeedDay(T, 'M', d) + af * targetFeedDay(T, 'F', d)) / 1000; } }
    cumFeed += feed; cumEst = cumEst || est;
    let water = 0, wok = false; for (const st of stalls) { const rows = ents.filter(e => e.stall_id === st.id && e.water_meter != null).sort((x, y) => x.date < y.date ? -1 : 1);
      const inW = rows.filter(e => { const d = diffDays(e.date, rot.start_date); return d >= a - 1 && d <= b; }); const u = meterSpan(inW, 'water_meter'); if (u != null) { water += u; wok = true; } }
    const wm = wAt('M', w * 7), wf = wAt('F', w * 7), am = placedM - deadUpTo(b, 'M'), af = placedF - deadUpTo(b, 'F');
    const wmix = wm != null && wf != null ? (wm * am + wf * af) / Math.max(1, am + af) : wm ?? wf;
    const adg = wmix != null && b === w * 7 ? (wmix - prevW) / 7 * 1000 : null; if (wmix != null) prevW = wmix;
    const gain = wmix != null ? aliveEnd * wmix - placed * CHICK_KG : null;
    const gas = meterSpan(T.farm.filter(f => f.rotation_id === rot.id && (d => d >= a - 1 && d <= b)(diffDays(f.date, rot.start_date))), 'gas_meter');
    weeks.push({ week: w, from_day: a, to_day: b, full: b === w * 7, alive: aliveEnd, dead, mort_pct: aliveStart ? dead / aliveStart * 100 : 0, cum_mort_pct: placed ? (placed - aliveEnd) / placed * 100 : 0,
      w_male_g: wm != null ? wm * 1000 : null, w_female_g: wf != null ? wf * 1000 : null, w_mix_g: wmix != null ? wmix * 1000 : null, adg_g: adg,
      feed_t: feed, feed_est: est, feed_kg_bird: avgAlive ? feed * 1000 / avgAlive : null, cum_feed_kg_bird: aliveEnd ? cumFeed * 1000 / ((placed + aliveEnd) / 2) : null,
      fcr: gain && gain > 0 ? cumFeed * 1000 / gain : null, fcr_est: cumEst,
      water_l_bird: wok && avgAlive ? water / avgAlive : null, water_feed: wok && feed ? water / (feed * 1000) : null, gas_m3: gas });
  }
  return { weeks, placed };
}

// ---------- rotációzáró összesítő ----------
function meterSpan(rows, key) { const r = rows.filter(x => x[key] != null).sort((a, b) => a.date < b.date ? -1 : 1); let use = 0; for (let i = 1; i < r.length; i++) { const d = r[i][key] - r[i - 1][key]; if (d >= 0) use += d; } return r.length > 1 ? use : null; }
function report(T, rotId, today) {
  const rot = T.rotations.find(r => r.id === rotId); if (!rot) throw new ApiError(404, 'Nincs ilyen rotáció.');
  const ser = allSeries(T), s = ser.find(x => x.id === rotId), base = { id: rot.id, name: rot.name, start_date: rot.start_date, active: !!rot.active, historical: !!rot.historical, incomplete: !!rot.incomplete };
  const done = ser.filter(x => !x.active && !x.incomplete && x.days >= 30 && x.placed && x.id !== rotId), best = done.length ? done.reduce((p, c) => p.pct < c.pct ? p : c) : null;
  const mort = { placed: s.placed, placed_male: s.placed_male, placed_female: s.placed_female, dead: s.dead, dead_male: s.dead_male, dead_female: s.dead_female, pct: s.pct, pct_male: s.pct_male, pct_female: s.pct_female, days: s.days,
    best: best ? { name: best.name, pct: best.pct, at_day: best.cum[Math.min(s.days, best.cum.length) - 1] ?? null } : null, avg_final: done.length ? done.reduce((a, x) => a + x.pct, 0) / done.length : null };
  if (rot.saved) return { ...base, ...rot.saved, mortality: mort, archived: true };
  if (rot.historical) return { ...base, mortality: mort, archived: true, excel: !!rot.excel };
  const stalls = T.stalls.filter(x => x.rotation_id === rotId), ids = new Set(stalls.map(x => x.id)), end = addDays(rot.start_date, (T.settings.rearing_days || 42) + 14);
  const inRot = d => d >= rot.start_date && d <= end, ents = T.entries.filter(e => ids.has(e.stall_id));
  // elhullás oka: a napi elhullást egyenlően osztja szét a jelölt okok között
  const causes = {}; let unmarked = 0;
  for (const e of ents) { const n = e.dead_male + e.dead_female; if (!n) continue; if (!e.causes.length) { unmarked += n; continue; } for (const c of e.causes) causes[c] = (causes[c] || 0) + n / e.causes.length; }
  // klíma
  let tn = 0, tdev = 0, cold = 0, hot = 0, hum = []; for (const e of ents) { const day = diffDays(e.date, rot.start_date), tg = targetTemp(T, day);
    for (const v of [e.temp_am, e.temp_pm]) if (v != null && tg != null) { tn++; tdev += v - tg; if (v - tg <= -(T.settings.temp_warn || 3)) cold++; if (v - tg >= (T.settings.temp_warn || 3)) hot++; }
    if (e.hum != null) hum.push(e.hum); }
  // víz
  let water = 0, wany = false; for (const st of stalls) { const u = meterSpan(ents.filter(e => e.stall_id === st.id), 'water_meter'); if (u != null) { water += u; wany = true; } }
  // takarmány
  const fd = T.feedDel.filter(f => f.rotation_id === rotId || (!f.rotation_id && inRot(f.date)));
  const feed_t = fd.reduce((a, f) => a + f.t, 0), feed_cost = fd.reduce((a, f) => a + f.t * (f.price || 0), 0), silo_t = T.siloReadings.filter(r => T.silos.some(x => x.id === r.silo_id) && inRot(r.date)).reduce((a, r) => a + (r.delivered_t || 0), 0);
  const alive = s.placed - s.dead, feedT = feed_t || silo_t;
  // súly
  const g = growth(T, rot); const lastW = {}; for (const m of (g ? g.measured : [])) lastW[m.sex] = m;
  const lw = lastW.M && lastW.F ? (s.placed_male - s.dead_male) * lastW.M.avg_g / 1000 + (s.placed_female - s.dead_female) * lastW.F.avg_g / 1000 : null;
  // gáz
  const gas = meterSpan(T.farm.filter(f => f.rotation_id === rotId), 'gas_meter'), gp = T.settings.gas_price || 0;
  const vet = T.vet.filter(v => v.rotation_id === rotId || (!v.rotation_id && inRot(v.date))).sort((a, b) => a.date < b.date ? -1 : 1);
  return { ...base, mortality: mort, causes: CAUSES.map(([k, l]) => ({ key: k, label: l, n: Math.round(causes[k] || 0) })).filter(c => c.n), causes_unmarked: unmarked,
    climate: { readings: tn, avg_dev: tn ? tdev / tn : null, cold, hot, hum_avg: hum.length ? hum.reduce((a, b) => a + b, 0) / hum.length : null },
    water_l: wany ? water : null, water_per_bird: wany && s.placed ? water / ((s.placed + alive) / 2) : null,
    feed: { delivered_t: feedT || null, from_deliveries: !!feed_t, cost: feed_cost || null, kg_per_bird: feedT ? feedT * 1000 / ((s.placed + alive) / 2) : null, fcr: feedT && lw ? feedT * 1000 / (lw - s.placed * 0.058) : null, deliveries: fd.length },
    weight: { male_g: lastW.M ? lastW.M.avg_g : null, female_g: lastW.F ? lastW.F.avg_g : null, day: Math.max(lastW.M ? lastW.M.day : 0, lastW.F ? lastW.F.day : 0) || null, male_dev: lastW.M ? lastW.M.dev_pct : null, female_dev: lastW.F ? lastW.F.dev_pct : null },
    gas: { m3: gas, cost: gas != null && gp ? gas * gp : null, per_bird: gas != null && s.placed ? gas / s.placed : null },
    vet: vet.map(v => ({ date: v.date, kind: v.kind, product: v.product, dose: v.dose, wd: v.wd })), weekly: (weeklyKpis(T, rot, today) || {}).weeks || [], generated: today };
}
// heti összefoglaló a vezetőknek (vasárnap este vagy hétfőn, aki először nyitja meg az appot)
function weekSummary(T, today, owner) {
  const rot = activeRot(T); if (!rot) return null; const dash = dashboard(T, today, 20), day = dash.rotation.day, from = addDays(today, -6);
  const ids = new Set(T.stalls.filter(x => x.rotation_id === rot.id).map(x => x.id)), wk = T.entries.filter(e => ids.has(e.stall_id) && e.date >= from && e.date <= today);
  const dead = wk.reduce((a, e) => a + e.dead_male + e.dead_female, 0), k = dash.kpi, L = [];
  L.push(`${rot.name}, ${day}. nap.`);
  L.push(`Elhullás a héten: ${fmt(dead)} db; összesen ${fmt(k.cum_pct, 2)}%${k.best && k.best.cum_pct != null ? ` (legjobb rotáció ezen a napon: ${fmt(k.best.cum_pct, 2)}%)` : ''}.`);
  const ca = {}; for (const e of wk) { const n = e.dead_male + e.dead_female; for (const c of e.causes) ca[c] = (ca[c] || 0) + n / e.causes.length; }
  const top = Object.entries(ca).sort((a, b) => b[1] - a[1]).slice(0, 2); if (top.length) L.push('Fő okok: ' + top.map(([c, n]) => `${(CAUSES.find(x => x[0] === c) || [, c])[1].toLowerCase()} (${fmt(n)})`).join(', ') + '.');
  const wkk = weeklyKpis(T, rot, today), lw = wkk.weeks.filter(w => w.w_mix_g != null).slice(-1)[0], cw = wkk.weeks[wkk.weeks.length - 1];
  if (lw) L.push(`Súly (${lw.week}. hét): ${fmt(lw.w_mix_g / 1000, 3)} kg${lw.w_male_g ? ` (bak ${fmt(lw.w_male_g / 1000, 3)}, tojó ${fmt((lw.w_female_g || 0) / 1000, 3)} kg)` : ''}${lw.adg_g ? `, napi gyarapodás ${fmt(lw.adg_g / 1000, 3)} kg` : ''}.`);
  else if (day >= 7) L.push('Ezen a héten nem volt súlymérés.');
  if (cw) L.push(`Takarmány a héten: ${fmt(cw.feed_t, 1)} t, ${fmt(cw.feed_kg_bird, 2)} kg/madár${cw.feed_est ? ' (részben becsült)' : ''}; eddig ${fmt(cw.cum_feed_kg_bird, 2)} kg/madár${lw && lw.fcr ? `, takarmányhasznosítás ${fmt(lw.fcr, 2)} kg/kg` : ''}.`);
  if (cw && cw.water_l_bird != null) L.push(`Víz: ${fmt(cw.water_l_bird, 2)} l/madár a héten${cw.water_feed ? `, víz:takarmány ${fmt(cw.water_feed, 1)}` : ''}.`);
  const cl = wk.filter(e => climateAlerts(T, '', e, diffDays(e.date, rot.start_date)).length).length; if (cl) L.push(`Klíma: ${cl} napon tért el a normától.`);
  const vw = T.vet.filter(v => v.wd > 0 && addDays(v.to, v.wd) >= today); if (vw.length) L.push('Várakozási idő: ' + vw.map(v => `${v.product} ${hd(addDays(v.to, v.wd)).replace(/\.$/, '')}-ig`).join(', ') + '.');
  const plan = feedPlan(T, rot, today); if (plan.model_runout_date) L.push(`Táp kb. ${hd(plan.model_runout_date).replace(/\.$/, '')}-ig elég.`); if (plan.next_phase) L.push(`Fázisváltás: ${plan.next_phase.name}, ${hd(plan.next_phase_date)}`);
  const wi = weighInfo(T, rot, today); if (wi.next_date) L.push(`Következő súlymérés: ${hd(wi.next_date)}`);
  const red = dash.alerts.filter(a => a.level === 'red').length; if (red) L.push(`${red} sürgős riasztás van nyitva.`);
  if (owner) { const r = report(T, rot.id, today); const c = []; if (r.feed && r.feed.cost) c.push(`takarmány ${fmt(r.feed.cost / 1e6, 2)} M Ft (${fmt(r.feed.cost / Math.max(1, r.mortality.placed))} Ft/madár)`); if (r.gas && r.gas.cost) c.push(`gáz ${fmt(r.gas.cost / 1e3)} e Ft`); if (c.length) L.push('Költség eddig (csak tulaj): ' + c.join(', ') + '.'); }
  return { title: `📊 Heti összesítő · ${rot.name}`, text: L.join(' '), lines: L };
}
// ---------- heti jelentés (Excel exporthoz, csak tulaj és telepvezető) ----------
// A hét a betelepítéstől számít: 1. hét = 1–7. életnap, 2. hét = 8–14. nap, …
function rotWeeks(T, rot, today) {
  const age = diffDays(today, rot.start_date), last = rot.active ? Math.max(1, age) : Math.max(1, ...T.entries.filter(e => T.stalls.some(s => s.id === e.stall_id && s.rotation_id === rot.id)).map(e => diffDays(e.date, rot.start_date)));
  const n = Math.max(1, Math.ceil(Math.min(last, (T.settings.rearing_days || 42) + 14) / 7)), out = [];
  for (let w = 1; w <= n; w++) { const a = (w - 1) * 7 + 1, b = w * 7; out.push({ week: w, from_day: a, to_day: b, from: addDays(rot.start_date, a), to: addDays(rot.start_date, b), done: !rot.active || age >= b }); }
  return out;
}
function weekReport(T, rotId, week, owner, today) {
  const rot = T.rotations.find(r => r.id === rotId); if (!rot) throw new ApiError(404, 'Nincs ilyen rotáció.');
  const weeks = rotWeeks(T, rot, today), all = week === 'all';
  const sel = all ? { week: 'all', from_day: 1, to_day: weeks[weeks.length - 1].to_day, from: weeks[0].from, to: weeks[weeks.length - 1].to } : weeks.find(w => w.week === Number(week)) || weeks[weeks.length - 1];
  const from = sel.from, to = sel.to > today && rot.active ? today : sel.to, inW = d => d >= from && d <= to, day = d => diffDays(d, rot.start_date);
  const stalls = T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu')), sName = id => (stalls.find(s => s.id === id) || {}).name || '';
  const causeL = k => (CAUSES.find(c => c[0] === k) || [, k])[1];
  // napi adatok istállónként (víz: az előző leolvasáshoz képesti fogyás)
  const daily = [];
  for (const s of stalls) { const rows = T.entries.filter(e => e.stall_id === s.id).sort((a, b) => a.date < b.date ? -1 : 1);
    rows.forEach((e, i) => { if (!inW(e.date)) return; const prev = rows.slice(0, i).reverse().find(x => x.water_meter != null), alive = stallCount(T, s, e.date), dead = e.dead_male + e.dead_female;
      const tg = targetTemp(T, day(e.date));
      daily.push({ date: e.date, day: day(e.date), stall: s.name, alive_start: alive, dead_male: e.dead_male, dead_female: e.dead_female, dead, mort_pct: alive ? dead / alive * 100 : null,
        water_meter: e.water_meter ?? null, water_use: e.water_meter != null && prev && e.water_meter >= prev.water_meter ? (e.water_meter - prev.water_meter) / Math.max(1, diffDays(e.date, prev.date)) : null,
        temp_am: e.temp_am ?? null, temp_pm: e.temp_pm ?? null, temp_min: e.temp_min ?? null, temp_target: tg, hum: e.hum ?? null, causes: (e.causes || []).map(causeL).join(', '), note: e.note || '', by: e.user_id ? nameOf(e.user_id) : '' }); }); }
  daily.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.stall.localeCompare(b.stall, 'hu'));
  const fr = T.farm.filter(f => f.rotation_id === rot.id).sort((a, b) => a.date < b.date ? -1 : 1);
  const farm = fr.map((f, i) => ({ f, i })).filter(x => inW(x.f.date)).map(({ f, i }) => { const p = fr.slice(0, i).reverse().find(x => x.gas_meter != null);
    return { date: f.date, day: day(f.date), gas_meter: f.gas_meter, gas_use: f.gas_meter != null && p && f.gas_meter >= p.gas_meter ? (f.gas_meter - p.gas_meter) / Math.max(1, diffDays(f.date, p.date)) : null, tank: f.gas_tank_pct, med: f.medication, by: f.user_id ? nameOf(f.user_id) : '' }; });
  const sIds = new Set(stalls.map(s => s.id));
  const weigh = T.weighings.filter(w => sIds.has(w.stall_id) && inW(w.date)).sort((a, b) => a.date < b.date ? -1 : 1).map(w => ({ date: w.date, day: day(w.date), stall: sName(w.stall_id), sex: w.sex === 'M' ? 'Bak' : 'Tojó', kg: w.avg_g / 1000, n: w.sample_n || null, by: nameOf(w.user_id) }));
  const g = growth(T, rot); for (const w of weigh) { const m = g && g.measured.find(x => x.date === w.date && x.stall === w.stall && (x.sex === 'M') === (w.sex === 'Bak')); w.target_kg = m ? m.target_kg : null; w.dev_pct = m ? m.dev_pct : null; }
  const silo = T.siloReadings.filter(r => inW(r.date)).sort((a, b) => a.date < b.date ? -1 : 1).map(r => ({ date: r.date, silo: (T.silos.find(x => x.id === r.silo_id) || {}).name || '', level_t: r.level_t, delivered_t: r.delivered_t || 0, by: nameOf(r.user_id) }));
  const feedDel = T.feedDel.filter(f => (f.rotation_id === rot.id || !f.rotation_id) && inW(f.date)).sort((a, b) => a.date < b.date ? -1 : 1).map(f => ({ date: f.date, phase: f.phase, t: f.t, doc: f.doc, silo: f.silo, price: owner ? f.price || null : undefined, cost: owner && f.price ? f.t * f.price : undefined, by: nameOf(f.user_id) }));
  const vet = T.vet.filter(v => v.date <= to && v.to >= from).sort((a, b) => a.date < b.date ? -1 : 1).map(v => ({ from: v.date, to: v.to, kind: v.kind, product: v.product, dose: v.dose, wd: v.wd, vet: v.vet, note: v.note, by: nameOf(v.user_id) }));
  const meds = (T.meds || []).filter(m => m.from <= to && m.to >= from).sort((a, b) => a.from < b.from ? -1 : 1).map(m => ({ from: m.from, to: m.to, name: m.name, dose: m.dose, note: m.note, by: nameOf(m.user_id) }));
  const moves = (T.moves || []).filter(m => m.rotation_id === rot.id && inW(m.date)).map(m => ({ date: m.date, from: sName(m.from), to: sName(m.to), m: m.m, f: m.f, by: nameOf(m.user_id) }));
  const tasks = T.tasks.filter(t => inW(t.date)).sort((a, b) => (a.date + a.at).localeCompare(b.date + b.at)).map(t => ({ date: t.date, at: t.at, title: t.title, assignee: t.assignee_id ? nameOf(t.assignee_id) : 'Bárki', done: t.done, done_by: t.done_by ? nameOf(t.done_by) : '', done_at: t.done_at }));
  const kp = rot.historical ? [] : (weeklyKpis(T, rot, today) || {}).weeks || [];
  const kpis = all ? kp : kp.filter(k => k.week === sel.week);
  // összegzés stallonként a hétre
  const perStall = stalls.map(s => { const r = daily.filter(d => d.stall === s.name), w = r.filter(x => x.water_use != null);
    return { stall: s.name, alive_start: stallCount(T, s, from), dead_male: r.reduce((a, x) => a + x.dead_male, 0), dead_female: r.reduce((a, x) => a + x.dead_female, 0), alive_end: stallCount(T, s, addDays(to, 1)), water: w.length ? w.reduce((a, x) => a + x.water_use, 0) : null, days: r.length }; });
  const dead = perStall.reduce((a, x) => a + x.dead_male + x.dead_female, 0), aliveStart = perStall.reduce((a, x) => a + x.alive_start, 0);
  const gasUse = farm.filter(f => f.gas_use != null).reduce((a, f) => a + f.gas_use, 0), gasN = farm.filter(f => f.gas_use != null).length;
  const placed = stalls.reduce((a, s) => a + s.placed_male + s.placed_female, 0), deadAll = T.entries.filter(e => sIds.has(e.stall_id) && e.date <= to).reduce((a, e) => a + e.dead_male + e.dead_female, 0);
  const missing = []; for (let d = from; d <= to; d = addDays(d, 1)) for (const s of stalls) if (!daily.some(x => x.date === d && x.stall === s.name)) missing.push(`${d} ${s.name}`);
  const costs = owner ? { feed: feedDel.reduce((a, f) => a + (f.cost || 0), 0) || null, gas: gasN && T.settings.gas_price ? gasUse * T.settings.gas_price : null, gas_price: T.settings.gas_price || null } : null;
  return { farm_name: 'Eszes Farm', rotation: { id: rot.id, name: rot.name, start_date: rot.start_date, active: !!rot.active, historical: !!rot.historical, placed }, weeks, sel: { ...sel, to }, all,
    summary: { alive_start: aliveStart, dead, dead_male: perStall.reduce((a, x) => a + x.dead_male, 0), dead_female: perStall.reduce((a, x) => a + x.dead_female, 0), mort_pct: aliveStart ? dead / aliveStart * 100 : null, cum_pct: placed ? deadAll / placed * 100 : null, alive_end: placed - deadAll,
      water_m3: perStall.some(x => x.water != null) ? perStall.reduce((a, x) => a + (x.water || 0), 0) / 1000 : null, gas_m3: gasN ? gasUse : null, feed_del_t: feedDel.reduce((a, f) => a + f.t, 0), tasks_done: tasks.filter(t => t.done).length, tasks: tasks.length, missing },
    perStall, kpis, kpis_all: kp, daily, farm, weigh, silo, feedDel, vet, meds, moves, tasks, costs, owner: !!owner, generated: today, by: nameOf(S.myId) };
}
// ---------- hivatalos heti jelentés (a telep papíros „Heti jelentés” formája szerint) ----------
function feedDays(T, rot, end) {
  const stalls = T.stalls.filter(x => x.rotation_id === rot.id), ids = new Set(stalls.map(x => x.id)), ents = T.entries.filter(e => ids.has(e.stall_id));
  const placedM = stalls.reduce((a, x) => a + x.placed_male, 0), placedF = stalls.reduce((a, x) => a + x.placed_female, 0);
  const deadUpTo = (d, sex) => ents.filter(e => diffDays(e.date, rot.start_date) <= d).reduce((a, e) => a + (sex === 'M' ? e.dead_male : e.dead_female), 0);
  const feedDay = new Map(); for (const si of T.silos) { const r = T.siloReadings.filter(x => x.silo_id === si.id).sort((a, b) => a.date < b.date ? -1 : 1);
    for (let i = 1; i < r.length; i++) { const dd = diffDays(r[i].date, r[i - 1].date), c = r[i - 1].level_t + r[i].delivered_t - r[i].level_t; if (dd > 0 && c >= 0) for (let k = 0; k < dd; k++) { const dt = addDays(r[i - 1].date, k + 1); feedDay.set(dt, (feedDay.get(dt) || 0) + c / dd); } } }
  const out = []; for (let d = 1; d <= end; d++) { const dt = addDays(rot.start_date, d); if (feedDay.has(dt)) out.push({ d, t: feedDay.get(dt), est: false });
    else out.push({ d, t: ((placedM - deadUpTo(d, 'M')) * targetFeedDay(T, 'M', d) + (placedF - deadUpTo(d, 'F')) * targetFeedDay(T, 'F', d)) / 1000, est: true }); }
  return out;
}
const REP_PHASES = [['indito1', 'indító I.', /indít\S*\s*(1|i)\b/i], ['indito2', 'indító II.', /indít\S*\s*(2|ii)\b/i], ['nevelo1', 'nevelő I.', /nevel\S*\s*(1|i)\b/i], ['nevelo2', 'nevelő II.', /nevel\S*\s*(2|ii)\b/i], ['befejezo', 'befejező', /befejez/i]];
function repInfo() { const r = resolve().cur('repinfo')[0] || {}; return { name: r.name || '', site: r.site || '', code: r.code || '', signer: r.signer || '' }; }
function officialReport(T, rotId, week, today) {
  const rot = T.rotations.find(r => r.id === rotId); if (!rot) throw new ApiError(404, 'Nincs ilyen rotáció.');
  const weeks = rotWeeks(T, rot, today), sel = weeks.find(w => w.week === Number(week)) || weeks.filter(w => w.done).slice(-1)[0] || weeks[weeks.length - 1];
  const stalls = T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu')), ids = new Set(stalls.map(s => s.id)), ents = T.entries.filter(e => ids.has(e.stall_id));
  const pM = stalls.reduce((a, s) => a + s.placed_male, 0), pF = stalls.reduce((a, s) => a + s.placed_female, 0);
  const sumDead = (a, b, k) => ents.reduce((s, e) => { const d = diffDays(e.date, rot.start_date); return d >= a && d <= b ? s + e[k] : s; }, 0);
  const kp = rot.historical ? [] : (weeklyKpis(T, rot, today) || {}).weeks || [], g = rot.historical ? null : growth(T, rot);
  const wAvg = (sex, a, b) => { const m = g ? g.measured.filter(x => x.sex === sex && x.day >= a - 3 && x.day <= b) : []; if (!m.length) return null; const last = Math.max(...m.map(x => x.day)), mm = m.filter(x => x.day === last); return mm.reduce((s, x) => s + x.avg_g, 0) / mm.length / 1000; };
  const vetIn = (from, to) => T.vet.filter(v => (v.rotation_id === rot.id || !v.rotation_id) && v.date <= to && v.to >= from);
  const medIn = (from, to) => (T.meds || []).filter(m => m.from <= to && m.to >= from);
  const md = d => d.slice(5).replace('-', '.') + '.';
  const rows = [];
  for (const w of weeks.filter(x => x.week <= sel.week)) {
    const a = w.from_day, b = w.to_day, to = w.to > today ? today : w.to;
    const dF = sumDead(a, b, 'dead_female'), dM = sumDead(a, b, 'dead_male'), cF = sumDead(1, b, 'dead_female'), cM = sumDead(1, b, 'dead_male');
    const vt = vetIn(w.from, to).filter(v => v.kind !== 'latogatas' && v.kind !== 'boncolas'), mds = medIn(w.from, to);
    const times = [...vt.map(v => v.date === v.to ? md(v.date) : md(v.date) + '–' + md(v.to))];
    const names = [...new Set([...mds.map(m => m.name), ...vt.map(v => v.product)].filter(Boolean))];
    const wd = vt.filter(v => v.wd > 0).map(v => `${v.wd} nap (${md(addDays(v.to, v.wd))}-ig)`);
    const k = kp.find(x => x.week === w.week) || {}, wm = wAvg('M', a, b), wf = wAvg('F', a, b);
    rows.push({ week: w.week, from: w.from, to, dead_f: dF, dead_m: dM, cum_f: cF, cum_m: cM, alive_f: pF - cF, alive_m: pM - cM, treat_time: times.join(', '), meds: names.join(', '), wait: wd.join(', '), fcr: k.fcr ?? null, fcr_est: !!k.fcr_est, w_m: wm, w_f: wf });
  }
  const end = Math.min(sel.to_day, diffDays(today, rot.start_date)), fd = rot.historical ? [] : feedDays(T, rot, Math.max(0, end));
  const phases = [...T.phases].sort((a, b) => a.from_day - b.from_day), feed = {}; let feedEst = false;
  for (const x of fd) { const ph = phases.find(p => x.d >= p.from_day && x.d <= p.to_day) || phases[phases.length - 1]; if (!ph) continue; const key = (REP_PHASES.find(r => r[2].test(ph.name)) || [ph.name])[0]; feed[key] = (feed[key] || 0) + x.t * 1000; if (x.est) feedEst = true; }
  const lastDay = sel.to > today ? today : sel.to;
  let stock = null; for (const si of T.silos) { const r = T.siloReadings.filter(x => x.silo_id === si.id && x.date <= lastDay).sort((a, b) => a.date < b.date ? -1 : 1).slice(-1)[0]; if (r) stock = (stock || 0) + r.level_t * 1000; }
  const cur = rows[rows.length - 1] || {};
  return { rotation: { id: rot.id, name: rot.name, start_date: rot.start_date, active: !!rot.active, placed_f: pF, placed_m: pM }, weeks, sel: { ...sel, to: lastDay },
    stalls: stalls.map(s => s.name), info: repInfo(), rows, total: { dead_f: cur.dead_f || 0, dead_m: cur.dead_m || 0, cum_f: cur.cum_f || 0, cum_m: cur.cum_m || 0, alive_f: cur.alive_f ?? pF, alive_m: cur.alive_m ?? pM },
    feed: REP_PHASES.map(([k, l]) => ({ key: k, label: l, kg: feed[k] != null ? Math.round(feed[k]) : null })), feed_other: Object.entries(feed).filter(([k]) => !REP_PHASES.some(r => r[0] === k)).map(([label, kg]) => ({ label, kg: Math.round(kg) })), feed_est: feedEst, stock_kg: stock, generated: today };
}
// hetente értesítés a tulajoknak és a telepvezetőknek, amikor lezárult egy nevelési hét és kész a jelentés
async function pushWeekReport() {
  if (!S.ready || !['owner', 'manager'].includes(roleOf(S.myId)) || S.noPush) return;
  try { const T = tables(), n = nowParts(), rot = activeRot(T); if (!rot || n.hour < 7) return;
    const age = diffDays(n.date, rot.start_date), w = Math.floor((age - 1) / 7), maxW = Math.ceil(((T.settings.rearing_days || 42) + 7) / 7); if (w < 1 || w > maxW) return;
    const k = 'wrep|' + rot.id + '|' + w; if (resolve().cur('alertsent').some(x => x.k === k)) return;
    await put('alertsent', k, {});
    const r = officialReport(T, rot.id, w, n.date), t = r.total, url = location.origin + location.pathname + '#heti';
    const msg = `${rot.name}, ${hd(r.sel.from).replace(/\.$/, '')} – ${hd(r.sel.to)} Elhullás a héten: tojó ${fmt(t.dead_f)}, bak ${fmt(t.dead_m)}. Élő: ${fmt(t.alive_f + t.alive_m)}. Letöltés: Több › Heti jelentés.`;
    for (const [uid, p] of Object.entries(S.config.people || {})) if (p.active !== false && ['owner', 'manager'].includes(roleOf(uid))) await ntfy(p.topic, `📄 Kész a ${w}. heti jelentés`, msg, null, ['page_facing_up'], url);
  } catch (e) { console.warn(e); }
}
async function pushWeekly() {
  if (!S.ready || !['owner', 'manager'].includes(roleOf(S.myId)) || S.noPush) return;
  try { const n = nowParts(), wd = (new Date(n.date + 'T00:00:00Z').getUTCDay() + 6) % 7; if (!(wd === 6 && n.hour >= 18) && wd !== 0) return;
    const sun = wd === 6 ? n.date : addDays(n.date, -1), k = 'week|' + sun; if (resolve().cur('alertsent').some(x => x.k === k)) return;
    const T = tables(), smM = weekSummary(T, sun, false), smO = weekSummary(T, sun, true); if (!smM) return;
    await put('alertsent', k, {});
    for (const [uid, p] of Object.entries(S.config.people || {})) if (p.active !== false && ['owner', 'manager'].includes(roleOf(uid))) { const sm = roleOf(uid) === 'owner' ? smO : smM; await ntfy(p.topic, sm.title, sm.lines.join('\n'), null, ['bar_chart']); }
  } catch (e) { console.warn(e); }
}

// ---------- írás a saját dokumentumba ----------
let writing = Promise.resolve();
function vInt(v, n, min = 0, max = 1e6) { const x = Number(v); if (!Number.isInteger(x) || x < min || x > max) throw bad(`${n}: ${min} és ${max} közötti egész szám kell.`); return x; }
function vNum(v, n, min = 0, max = 1e9, nullable = true) { if ((v === null || v === undefined || v === '') && nullable) return null; const x = Number(v); if (!Number.isFinite(x) || x < min || x > max) throw bad(`${n}: ${min} és ${max} közötti szám kell.`); return x; }
function vStr(v, n, max = 300, req = false) { const s = v == null ? '' : String(v).trim(); if (req && !s) throw bad(`${n} kötelező.`); if (s.length > max) throw bad(`${n}: legfeljebb ${max} karakter.`); return s; }
function vDate(d) { if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw bad('Hibás dátum.'); return d; }
const safeKey = s => String(s).replace(/[^A-Za-z0-9_\-]/g, '_');
let seq = 0;
async function put(ty, k, data) {
  if (!S.myId) throw forbid('Jelentkezz be.');
  const F = S.F, ts = Date.now() + (seq++ % 1000) / 1000;
  const key = safeKey(ty + '_' + k) + '_' + Math.floor(ts) + '_' + (seq % 1000);
  const rec = { ty, k: String(k), ts, ...data };
  const isCfg = CONFIG_TYPES.includes(ty);
  const id = (isCfg ? 'c' : 'w' + weekNo()) + '_' + S.myId;
  const job = writing.then(async () => {
    const mine = S.ev.get(id) || { author: S.myId, wk: isCfg ? CFG_WK : weekNo(), r: {} };
    let body;
    if (isCfg) {
      // az állandó dokumentumban kulcsonként csak a legutolsó beállítás marad meg
      const nextR = { ...(mine.r || {}), [key]: rec }, latest = new Map();
      for (const [kk, r] of Object.entries(nextR)) { const g = r.ty + '|' + r.k; const p = latest.get(g); if (!p || nextR[p].ts < r.ts) latest.set(g, kk); }
      for (const kk of Object.keys(nextR)) if (latest.get(nextR[kk].ty + '|' + nextR[kk].k) !== kk) delete nextR[kk];
      body = { author: S.myId, wk: CFG_WK, r: nextR };
      S.ev.set(id, body); notify();
      await F.setDoc(F.doc(S.db, 'ev', id), body).catch(fail);
    } else {
      body = { author: S.myId, wk: mine.wk, r: { ...(mine.r || {}), [key]: rec } };
      S.ev.set(id, body); notify();
      await F.setDoc(F.doc(S.db, 'ev', id), { author: S.myId, wk: mine.wk, r: { [key]: rec } }, { merge: true }).catch(fail);
    }
  });
  writing = job.catch(() => {});
  return job;
}
function fail(e) {
  console.error(e);
  if (e && e.code === 'permission-denied') throw new ApiError(403, 'Ehhez nincs jogosultságod (vagy le vagy tiltva).');
  if (e && e.code === 'resource-exhausted') throw new ApiError(507, 'Elérted a napi ingyenes keretet. Holnap újra megy.');
  throw new ApiError(500, 'Nem sikerült menteni, próbáld újra.');
}

// ---------- értesítés a telefonra (ntfy app, ingyenes) ----------
// Szerver nélkül működik: a böngésző közvetlenül küldi az ntfy.sh-nak, az időzítettet az ntfy tartja (legfeljebb 3 napra előre).
function budapestMs(date, at) {
  const guess = Date.parse(date + 'T' + (at || '08:00') + ':00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]));
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  return guess - (shown - guess);
}
function ntfy(topic, title, message, atMs, tags, click) {
  if (!topic || S.noPush) return Promise.resolve();
  const body = { topic, title: String(title).slice(0, 200), message: String(message || title).slice(0, 1000), tags: tags || ['turkey'], priority: atMs ? 5 : 4 };
  if (atMs) body.delay = String(Math.floor(atMs / 1000));
  if (click) body.click = click;
  // „no-cors”: nem kell a válasz, így a böngésző nem kér előzetes engedélyt az ntfy-tól
  return fetch(NTFY, { method: 'POST', mode: 'no-cors', body: JSON.stringify(body) }).catch(e => console.warn('ntfy', e));
}
const topicOf = uid => (S.config && S.config.people && S.config.people[uid] && S.config.people[uid].topic) || null;
const farmTopic = () => (S.config && S.config.farmTopic) || null;
// a következő 3 nap időzített feladatait beütemezi, ha még senki nem tette meg
let schedBusy = false;
// Ki dolgozik naponta: a kijelölt csapat, de csak rotáció alatt (betelepítéstől az elszállításig).
const CREW_DEFAULT = ['istvan', 'alexandra', 'szabina', 'erik'];
const plain = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function crewInfo(T) {
  const us = users().filter(u => u.active);
  const ids = T.crew.ids || us.filter(u => plain(u.name).split(/\s+/).some(w => CREW_DEFAULT.includes(w))).map(u => u.id);
  const periods = T.rotations.filter(r => !r.historical).map(r => {
    const sh = T.ships.filter(x => x.rotation_id === r.id || (!x.rotation_id && x.date >= r.start_date));
    const later = T.rotations.find(o => !o.historical && o.start_date > r.start_date);
    const own = sh.filter(x => !later || x.date < later.start_date);
    const to = own.length ? own[own.length - 1].date : addDays(r.start_date, T.settings.rearing_days || 42);
    return { rotation_id: r.id, name: r.name, from: r.start_date, to, planned: !own.length };
  });
  return { ids, at: T.crew.at, to: T.crew.to, set: T.crew.set, periods, ships: T.ships.map(x => ({ ...x, user_name: nameOf(x.user_id) })) };
}
async function scheduleUpcoming() {
  if (schedBusy || !S.ready || !roleOf(S.myId)) return; schedBusy = true;
  try {
    const T = tables(), now = Date.now(), done = new Set(resolve().cur('sched').map(x => x.k));
    for (const t of T.tasks) {
      if (!t.at || t.done || done.has(t.id)) continue;
      const when = budapestMs(t.date, t.at);
      if (when < now + 15e3 || when > now + 2.9 * DAY) continue;
      if (!isMgr() && t.assignee_id && t.assignee_id !== S.myId) continue;
      const topic = t.assignee_id ? topicOf(t.assignee_id) : farmTopic();
      await ntfy(topic, '⏰ ' + t.at + ' · ' + t.title, (t.assignee_id ? nameOf(t.assignee_id) + ', ' : '') + 'itt az ideje: ' + t.title, when, ['alarm_clock']);
      await put('sched', t.id, { at: when });
    }
    // heti súlymérés emlékeztető reggel 7-kor a közös csatornára
    const rot = activeRot(T), end = T.settings.rearing_days || 42;
    if (rot && farmTopic()) for (let d = 7; d <= end; d += 7) {
      const date = addDays(rot.start_date, d), k = 'weigh|' + rot.id + '|' + d, when = budapestMs(date, '07:00');
      if (done.has(k) || when < now + 15e3 || when > now + 2.9 * DAY) continue;
      await ntfy(farmTopic(), '⚖️ Ma súlymérés: ' + (d / 7) + '. hét', 'Istállónként mérj legalább 50 bakot és 50 tojót, és írd be a Rögzítés › Súlymérés részben.', when, ['scales']);
      await put('sched', k, { at: when });
    }
    // elszállítás: előző este 18-kor és aznap reggel 6-kor (vagy 2 órával előtte)
    if (farmTopic()) for (const x of T.ships) {
      if (x.date < addDays(nowParts().date, -1)) continue;
      const lbl = x.at ? ' ' + x.at + '-kor' : '';
      const evMs = budapestMs(x.date, x.at || '06:00'), early = budapestMs(x.date, '06:00');
      for (const [k, when, title] of [['ship1|' + x.id, budapestMs(addDays(x.date, -1), '18:00'), '🚚 Holnap elszállítás' + lbl], ['ship2|' + x.id, Math.min(early, evMs - 2 * 3600e3), '🚚 Ma elszállítás' + lbl]]) {
        if (done.has(k) || when < now + 15e3 || when > now + 2.9 * DAY) continue;
        await ntfy(farmTopic(), title, x.note || 'Elszállítják a madarakat. Ellenőrizd az előkészületeket.', when, ['truck']);
        await put('sched', k, { at: when });
      }
    }
  } catch (e) { console.warn(e); } finally { schedBusy = false; }
}
// sürgős riasztás a vezetőknek, naponta riasztásonként egyszer
async function pushAlerts() {
  if (!S.ready || !roleOf(S.myId)) return;
  try {
    const T = tables(), n = nowParts(), sent = new Set(resolve().cur('alertsent').map(x => x.k));
    for (const a of dashboard(T, n.date, n.hour).alerts.filter(a => a.level === 'red' || a.kind === 'mortality')) {
      const k = n.date + '|' + a.title; if (sent.has(k)) continue;
      for (const [uid, p] of Object.entries(S.config.people || {})) if (p.active !== false && ['owner', 'manager'].includes(roleOf(uid))) await ntfy(p.topic, '⚠️ ' + a.title, a.text, null, ['warning']);
      await put('alertsent', k, {});
    }
  } catch (e) { console.warn(e); }
}

// ---------- a felület „API”-ja ----------
const me = () => ({ id: S.myId, name: nameOf(S.myId), role: roleOf(S.myId) });
const isMgr = () => ['owner', 'manager'].includes(roleOf(S.myId));
// szabadságok: kérés (bárki a sajátját), jóváhagyás (vezető); a napokat naptári napként számolja, mert a telep minden nap működik
function leaves(year) {
  const R = resolve(), dec = new Map(R.cur('leaveok').map(x => [x.k, x.ok]));
  const list = R.cur('leave').filter(l => !l.deleted && l.from && (!year || l.from.slice(0, 4) === String(year)))
    .filter(l => roleOf(l.author) && (l.author === l.uid || ['owner', 'manager'].includes(roleOf(l.author))))
    .map(l => ({ id: l.k, user_id: l.uid, name: nameOf(l.uid), from: l.from, to: l.to, days: diffDays(l.to, l.from) + 1, note: l.note || '', status: dec.has(l.k) ? (dec.get(l.k) ? 'ok' : 'no') : 'wait' }))
    .sort((a, b) => a.from < b.from ? -1 : 1);
  const st = tables().settings, ppl = S.config.people || {};
  const per = users().filter(u => u.active).map(u => { const mine = list.filter(l => l.user_id === u.id), sum = s => mine.filter(l => l.status === s).reduce((a, l) => a + l.days, 0);
    const total = (ppl[u.id] && ppl[u.id].leave_days != null) ? ppl[u.id].leave_days : st.leave_days; return { user_id: u.id, name: u.name, total, used: sum('ok'), pending: sum('wait'), left: total - sum('ok') }; });
  return { year: year ? String(year) : null, list, per };
}
function users() {
  const ppl = (S.config && S.config.people) || {};
  const ok = new Set(resolve().cur('pushok').filter(x => x.k === x.author).map(x => x.author));
  return Object.entries(ppl).map(([id, p]) => ({ id, name: p.name || 'Ismeretlen', username: p.username || '', role: S.config.owner === id ? 'owner' : p.role, active: p.active !== false, push: ok.has(id), topic: id === S.myId || S.isOwner ? p.topic : undefined }))
    .sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name, 'hu'));
}
function canWrite(existing, date) {
  const r = roleOf(S.myId); if (!r) throw forbid('Még nincs szerepköröd.');
  if (r !== 'worker') return;
  const today = nowParts().date;
  if (date !== today && date !== addDays(today, -1)) throw forbid('Dolgozóként csak a mai és a tegnapi napot rögzítheted.');
  if (existing && existing.user_id && existing.user_id !== S.myId) throw forbid('Ezt a bejegyzést más rögzítette, csak olvashatod.');
}
function needMgr() { if (!isMgr()) throw forbid('Ehhez nincs jogosultságod.'); }
async function setConfig(next) {
  if (!S.isOwner) throw forbid('Ezt csak a tulaj módosíthatja.');
  S.config = next; notify();
  try { await S.F.setDoc(S.F.doc(S.db, 'config', 'main'), next); } catch (e) { fail(e); }
}

function aiKey() { const r = resolve().cur('aikey')[0]; return r && r.key ? r.key : ''; }
// az érvényes 'entry' rekord nyers mezői (vízóra, hőmérséklet stb. megtartásához)
function R0entry(stallId, date) { const r = resolve().cur('entry').find(e => e.stall === stallId && e.date === date); if (!r) return null;
  const { ty, k, ts, _key, author, ...rest } = r; return rest; }
const NI = { type: 'INTEGER', nullable: true };
const SCAN_SCHEMA = { type: 'OBJECT', properties: { rows: { type: 'ARRAY', items: { type: 'OBJECT', properties: { date: { type: 'STRING', nullable: true }, day: NI,
  stalls: { type: 'ARRAY', items: { type: 'OBJECT', properties: { male: NI, female: NI } } }, total: NI, unsure: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['stalls'] } } }, required: ['rows'] };
const GEMINI_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'];
async function geminiRead(key, dataUrl, rot, stalls, today) {
  const cols = stalls.map((s, i) => `Bak ${i + 1}, Tojó ${i + 1} (${s.name})`).join('; ');
  const prompt = `Ez egy pulyka előnevelő telep kézzel vagy géppel írt elhullási naplójának fényképe (magyar). A rotáció ${rot.start_date} napon kezdődött (0. nap), ma ${today} van.
Olvasd ki az összes napi sort. Oszlopok általában: Dátum, nap (életnap), Hét, ${cols}, összesen, létszám, %. Bak = hím, Tojó = nőstény.
Csak az elhullás darabszámokat kérem istállónként; az összesen, létszám és százalék oszlopokat hagyd ki. Üres cella = null, a 0 az nulla.
Ha a dátumból hiányzik az év, a rotáció évét használd. Ha bizonytalan vagy egy számban, tedd az unsure listába az oszlop nevét.
Csak JSON-t adj vissza: {"rows":[{"date":"YYYY-MM-DD vagy null","day":szám vagy null,"stalls":[{"male":szám vagy null,"female":szám vagy null}],"total":szám vagy null,"unsure":["..."]}]}`;
  const body = { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: dataUrl.split(',')[1] } }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0, responseSchema: SCAN_SCHEMA } };
  let last = '';
  const models = [...GEMINI_MODELS];
  for (let mi = 0; mi < models.length; mi++) { const m = models[mi];
    let res; try { res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new ApiError(503, 'Nincs internet, vagy a Google nem érhető el.'); }
    if (res.status === 404) { last = m; continue; }
    if (res.status === 400 || res.status === 401 || res.status === 403) { const t = await res.text().catch(() => '');
      if (res.status === 400 && body.generationConfig.responseSchema && /schema|generation_?config|Invalid JSON payload/i.test(t)) { delete body.generationConfig.responseSchema; mi--; continue; } throw bad(/API key|API_KEY|permission|UNAUTHENTICATED|ACCESS_TOKEN/i.test(t) || res.status === 401 ? 'A Gemini kulcs nem érvényes. Ellenőrizd a Beállításokban.' : 'A Google nem fogadta el a képet.'); }
    if (res.status === 429) throw new ApiError(429, 'Elérted a Gemini ingyenes percenkénti keretét. Várj egy percet, és próbáld újra.');
    if (!res.ok) throw new ApiError(502, 'A képfelismerés most nem sikerült, próbáld újra.');
    const j = await res.json(); const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
    try { const o = JSON.parse(txt.replace(/^```(json)?|```$/g, '').trim()); return Array.isArray(o) ? o : (o.rows || []); }
    catch { throw new ApiError(502, 'Nem sikerült kiolvasni a táblázatot. Próbáld élesebb, egyenesebb képpel.'); }
  }
  throw new ApiError(502, 'Nem található használható Gemini modell (' + last + ').');
}
// istállónkénti bak/tojó értékek kiszedése, akárhogy adta vissza a modell
function stallVals(r, n, toInt) {
  const pick = (o, keys) => { for (const k of Object.keys(o || {})) if (keys.test(k)) return o[k]; return null; };
  let arr = Array.isArray(r.stalls) ? r.stalls : r.stalls && typeof r.stalls === 'object' ? Object.values(r.stalls) : [];
  const out = arr.slice(0, n).map(x => Array.isArray(x) ? { m: toInt(x[0]), f: toInt(x[1]) } : { m: toInt(pick(x, /^(male|bak|m|him|hím)$/i)), f: toInt(pick(x, /^(female|toj[oó]|f|nostenyi|nőstény)$/i)) });
  if (!out.some(v => v.m != null || v.f != null)) for (let i = 0; i < n; i++) out[i] = { m: toInt(pick(r, new RegExp('^(bak|male|m)[ _]?' + (i + 1) + '$', 'i'))), f: toInt(pick(r, new RegExp('^(toj[oó]|female|f)[ _]?' + (i + 1) + '$', 'i'))) };
  return out;
}
// a kiolvasott sorok összevetése a már rögzített napokkal + elemzés korcsoport szerint
function scanPreview(T, rot, stalls, raw, today) {
  const outside = [], yr = rot.start_date.slice(0, 4), norms = mortNorms(T).bands, byDate = new Map();
  const toInt = v => { const x = Number(String(v ?? '').replace(/[^\d]/g, '')); return v == null || v === '' || !Number.isFinite(x) ? null : Math.round(x); };
  for (const r of raw) { if (!r || typeof r !== 'object') continue;
    let date = typeof r.date === 'string' ? r.date.trim().replace(/\./g, '-').replace(/-$/, '') : null;
    if (date && /^\d{1,2}-\d{1,2}$/.test(date)) date = yr + '-' + date;
    if (date) { const m = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); date = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null; }
    const day = toInt(r.day);
    if (!date && day != null) date = addDays(rot.start_date, day);
    if (date && day != null && diffDays(date, rot.start_date) !== day && addDays(rot.start_date, day) <= today) date = addDays(rot.start_date, day); // az életnap a megbízhatóbb
    if (!date) continue; if (date <= rot.start_date || date > today) { outside.push(date); continue; }
    byDate.set(date, { date, vals: stallVals(r, stalls.length, toInt), total: toInt(r.total), unsure: Array.isArray(r.unsure) ? r.unsure.map(String).slice(0, 6) : [] }); }
  const rows = [];
  let alive = stalls.reduce((a, s) => a + s.placed_male + s.placed_female, 0);
  const lastDay = Math.min(diffDays(today, rot.start_date), T.settings.rearing_days || 42);
  for (let d = 1; d <= lastDay; d++) { const date = addDays(rot.start_date, d), got = byDate.get(date);
    const cells = stalls.map((s, i) => { const e = T.entries.find(x => x.stall_id === s.id && x.date === date), v = got && got.vals[i];
      const m = v ? v.m : null, f = v ? v.f : null, has = m != null || f != null, ex = e ? { m: e.dead_male, f: e.dead_female } : null;
      const status = !has ? (ex ? 'megvan' : stallCount(T, s, date) <= 0 ? 'üres' : 'hiányzik') : !ex ? 'új' : (ex.m === (m ?? 0) && ex.f === (f ?? 0)) ? 'egyezik' : 'eltér';
      return { stall_id: s.id, stall: s.name, read_m: m, read_f: f, old_m: ex ? ex.m : null, old_f: ex ? ex.f : null, status }; });
    const sum = cells.reduce((a, c) => a + ((c.read_m != null || c.read_f != null) ? (c.read_m || 0) + (c.read_f || 0) : (c.old_m || 0) + (c.old_f || 0)), 0);
    const band = norms[bandOf(d)] || {}, rate = alive > 0 ? sum / alive : 0;
    const level = band.max != null && rate > band.max ? 'red' : band.p90 != null && rate > band.p90 ? 'warn' : '';
    const totalOk = !got || got.total == null || got.total === cells.reduce((a, c) => a + (c.read_m || 0) + (c.read_f || 0), 0);
    if (got || cells.some(c => c.status === 'hiányzik' || c.status === 'megvan'))
      rows.push({ date, day: d, cells, sum, rate: Math.round(rate * 10000) / 100, level, in_photo: !!got, total_ok: totalOk, unsure: got ? got.unsure : [] });
    alive -= sum; }
  const cnt = st => rows.reduce((a, r) => a + r.cells.filter(c => c.status === st).length, 0);
  return { raw: JSON.stringify(raw).slice(0, 4000), rot_start: rot.start_date, stalls: stalls.map(s => ({ id: s.id, name: s.name })), rows, read_days: byDate.size, outside: outside.sort(), summary: { new: cnt('új'), same: cnt('egyezik'), diff: cnt('eltér'), missing: cnt('hiányzik') } };
}
async function api(path, opt = {}) {
  const method = opt.method || 'GET', b = opt.body || {};
  const [p, qs] = path.split('?'); const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const seg = p.split('/').filter(Boolean);
  const T = tables(), n = nowParts();
  const R = (m, re) => method === m && re.test(p);
  if (R('GET', /^\/bootstrap$/)) { const rot = activeRot(T);
    return { me: me(), today: n.date, users: users(), rotation: rot, stalls: rot ? T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu')) : [],
      silos: T.silos.filter(s => s.active), settings: S.isOwner ? T.settings : { ...T.settings, gas_price: null }, phases: T.phases }; }
  if (R('GET', /^\/dashboard$/)) return cached('dash' + n.date + n.hour, () => dashboard(T, n.date, n.hour));
  if (R('GET', /^\/trend$/)) return cached('trend' + n.date, () => trend(T, n.date));
  if (R('GET', /^\/recommendations$/)) return { items: cached('rec' + n.date + n.hour, () => recommendations(T, n.date, n.hour)), ai: null };
  if (R('GET', /^\/analysis$/)) { const rot = activeRot(T); const series = allSeries(T); return { rotations: series, avg_cum: baseline(series, null).avgCum, norms: mortNorms(T), growth: growth(T, rot), feed: feedPlan(T, rot, n.date), weekly: rot ? weeklyKpis(T, rot, n.date).weeks : [], rotation: rot }; }
  if (R('GET', /^\/entries$/)) {
    const date = vDate(q.date || n.date), rot = activeRot(T);
    if (!rot) return { date, stalls: [], farm: null, weighings: [], silos: [] };
    const stalls = T.stalls.filter(s => s.rotation_id === rot.id).sort((a, b) => a.name.localeCompare(b.name, 'hu')).map(s => { const e = T.entries.find(x => x.stall_id === s.id && x.date === date);
      return { ...s, dead_male: e ? e.dead_male : null, dead_female: e ? e.dead_female : null, water_meter: e ? e.water_meter : null, note: e ? e.note : '', temp_am: e ? e.temp_am : null, temp_pm: e ? e.temp_pm : null, temp_min: e ? e.temp_min : null, hum: e ? e.hum : null, causes: e ? e.causes : [], user_id: e ? e.user_id : null, updated_at: e ? e.ts : null, user_name: e ? nameOf(e.user_id) : null }; });
    const f = T.farm.find(x => x.rotation_id === rot.id && x.date === date);
    const weighings = T.weighings.filter(w => w.date === date && stalls.some(s => s.id === w.stall_id)).map(w => ({ ...w, user_name: nameOf(w.user_id) }));
    const silos = T.silos.filter(s => s.active).map(s => { const r = T.siloReadings.find(x => x.silo_id === s.id && x.date === date); return { id: s.id, name: s.name, capacity_t: s.capacity_t, level_t: r ? r.level_t : null, delivered_t: r ? r.delivered_t : null, user_id: r ? r.user_id : null, user_name: r ? nameOf(r.user_id) : null }; });
    stalls.forEach(s => { s.alive = stallCount(T, s, date); });
    const moves = (T.moves || []).filter(m => m.rotation_id === rot.id).sort((a, b) => a.date < b.date ? -1 : 1).map(m => ({ ...m, from_name: (stalls.find(s => s.id === m.from) || {}).name, to_name: (stalls.find(s => s.id === m.to) || {}).name, user_name: nameOf(m.user_id) }));
    const photos = T.photos.filter(x => x.date === date).map(x => ({ ...x, user_name: nameOf(x.user_id) }));
    return { date, day: diffDays(date, rot.start_date), temp_target: targetTemp(T, diffDays(date, rot.start_date)), causes: CAUSES, photos, stalls, moves, farm: f ? { ...f, user_name: nameOf(f.user_id), updated_at: f.ts } : null, weighings, silos };
  }
  if (method === 'PUT' && seg[0] === 'entries') {
    const date = vDate(seg[2]), stall = T.stalls.find(s => s.id === decodeURIComponent(seg[1]));
    if (!stall) throw new ApiError(404, 'Nincs ilyen istálló.');
    const placed = Math.max(stall.placed_male + stall.placed_female + (T.moves || []).filter(m => m.to === stall.id).reduce((a, m) => a + m.m + m.f, 0), 1);
    const v = { dm: vInt(b.dead_male ?? 0, 'Elhullás bak', 0, placed), df: vInt(b.dead_female ?? 0, 'Elhullás tojó', 0, placed), wm: vNum(b.water_meter, 'Vízóra', 0, 1e9), note: vStr(b.note, 'Megjegyzés', 500),
      tam: vNum(b.temp_am, 'Hőmérséklet reggel', -20, 50), tpm: vNum(b.temp_pm, 'Hőmérséklet este', -20, 50), tmin: vNum(b.temp_min, 'Éjszakai minimum', -20, 50), hu: vNum(b.hum, 'Páratartalom', 0, 100),
      ca: (Array.isArray(b.causes) ? b.causes : []).filter(c => CAUSES.some(x => x[0] === c)) };
    canWrite(T.entries.find(x => x.stall_id === stall.id && x.date === date), date);
    await put('entry', stall.id + '@' + date, { stall: stall.id, date, ...v }); return { ok: true };
  }
  if (method === 'PUT' && seg[0] === 'farm') {
    const date = vDate(seg[1]), rot = activeRot(T); if (!rot) throw bad('Nincs aktív rotáció.');
    const v = { gas: vNum(b.gas_meter, 'Gázóra', 0, 1e10), tank: vNum(b.gas_tank_pct, 'Gáztartály %', 0, 100), med: vStr(b.medication, 'Gyógyszer / vitamin', 200) };
    canWrite(T.farm.find(x => x.rotation_id === rot.id && x.date === date), date);
    await put('farm', rot.id + '@' + date, { rot: rot.id, date, ...v }); return { ok: true };
  }
  if (R('PUT', /^\/weighings$/)) {
    const date = vDate(b.date); if (!['M', 'F'].includes(b.sex)) throw bad('Nem: M vagy F.');
    const stall = T.stalls.find(s => s.id === b.stall_id); if (!stall) throw new ApiError(404, 'Nincs ilyen istálló.');
    const v = { g: vNum(b.avg_g, 'Átlagsúly (g)', 1, 40000, false), n: vInt(b.sample_n ?? 0, 'Mért darab', 0, 100000) };
    canWrite(T.weighings.find(w => w.stall_id === stall.id && w.date === date && w.sex === b.sex), date);
    await put('weigh', stall.id + '@' + date + '@' + b.sex, { stall: stall.id, date, sex: b.sex, ...v }); return { ok: true };
  }
  if (method === 'PUT' && seg[0] === 'silos' && seg[2] === 'readings') {
    const date = vDate(seg[3]), silo = T.silos.find(s => s.id === decodeURIComponent(seg[1])); if (!silo) throw new ApiError(404, 'Nincs ilyen siló.');
    const v = { level: vNum(b.level_t, 'Készlet (t)', 0, silo.capacity_t * 1.2 + 1, false), del: vNum(b.delivered_t ?? 0, 'Beszállítva (t)', 0, 1000, false) };
    canWrite(T.siloReadings.find(r => r.silo_id === silo.id && r.date === date), date);
    await put('siloread', silo.id + '@' + date, { silo: silo.id, date, ...v }); return { ok: true };
  }
  if (R('GET', /^\/tasks$/)) { const date = vDate(q.date || n.date);
    return T.tasks.filter(t => t.date === date).map(t => ({ ...t, assignee: t.assignee_id ? nameOf(t.assignee_id) : null, done_by_name: t.done_by ? nameOf(t.done_by) : null })).sort((a, b) => a.done - b.done || (a.at || '99') .localeCompare(b.at || '99') || (a.id < b.id ? -1 : 1)); }
  if (R('GET', /^\/mytasks$/)) { const from = n.date, to = addDays(n.date, 14);
    return T.tasks.filter(t => t.at && !t.done && t.date >= from && t.date <= to && (!t.assignee_id || t.assignee_id === S.myId)).sort((a, b) => (a.date + a.at).localeCompare(b.date + b.at)); }
  if (R('POST', /^\/tasks$/)) { needMgr();
    const title = vStr(b.title, 'Feladat', 200, true), date = vDate(b.date || n.date), rep = vInt(b.repeat_days ?? 1, 'Ismétlés', 1, 60);
    const times = String(b.at || '').split(/[,; ]+/).filter(Boolean); for (const x of times) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) throw bad('Időpont formája: ÓÓ:PP, pl. 02:30.');
    if (times.length > 12) throw bad('Legfeljebb 12 időpont adható meg.');
    const base = 't' + Date.now().toString(36);
    for (let i = 0; i < rep; i++) for (const [j, at] of (times.length ? times : ['']).entries()) {
      // éjféltől reggel 6-ig tartó időpont a kiírt nap utáni hajnalra esik (éjszakás műszak)
      const night = at && at < '06:00' && b.night !== false;
      await put('task', base + '-' + i + '-' + j, { title, date: addDays(date, i + (night ? 1 : 0)), at, assignee: b.assignee_id || null }); }
    const topic = b.assignee_id ? topicOf(b.assignee_id) : farmTopic();
    ntfy(topic, 'Új feladat: ' + title, `${b.assignee_id ? nameOf(b.assignee_id) + ', új' : 'Új'} feladatot írt ki ${nameOf(S.myId)}: ${title}${times.length ? ' (' + times.join(', ') + ')' : ''}, ${hd(date)}${rep > 1 ? ', ' + rep + ' napig' : ''}.`, null, ['clipboard']);
    setTimeout(scheduleUpcoming, 500);
    return { ok: true }; }
  if (method === 'PATCH' && seg[0] === 'tasks') { const t = T.tasks.find(x => x.id === seg[1]); if (!t) throw new ApiError(404, 'Nincs ilyen feladat.');
    if (roleOf(S.myId) === 'worker' && t.assignee_id && t.assignee_id !== S.myId) throw forbid('Ez nem a te feladatod.');
    await put('done', t.id, { done: !!b.done, title: t.title }); return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'tasks') { needMgr(); const t = T.tasks.find(x => x.id === seg[1]); if (!t) throw new ApiError(404, 'Nincs ilyen feladat.');
    await put('task', t.id, { title: t.title, date: t.date, at: t.at, assignee: t.assignee_id, deleted: true }); return { ok: true }; }
  if (R('GET', /^\/leaves$/)) return leaves(q.year || n.date.slice(0, 4));
  if (R('POST', /^\/leaves$/)) { if (!roleOf(S.myId)) throw forbid('Még nincs szerepköröd.');
    const uid = isMgr() && b.user_id ? b.user_id : S.myId; if (!S.config.people[uid] && uid !== S.config.owner) throw bad('Nincs ilyen dolgozó.');
    const from = vDate(b.from), to = vDate(b.to || b.from); if (to < from) throw bad('Az utolsó nap nem lehet az első előtt.'); if (diffDays(to, from) > 60) throw bad('Egyszerre legfeljebb 61 nap kérhető.');
    if (from.slice(0, 4) !== to.slice(0, 4)) throw bad('Évfordulón átnyúló szabadságot két részletben add meg.');
    const L = leaves(from.slice(0, 4)).list; if (L.some(l => l.user_id === uid && l.status !== 'no' && l.from <= to && l.to >= from)) throw bad('Erre a napra már van szabadság kérve.');
    const id = 'lv' + Date.now().toString(36), note = vStr(b.note, 'Megjegyzés', 200);
    await put('leave', id, { uid, from, to, note });
    if (isMgr()) await put('leaveok', id, { ok: true });
    else for (const [pid, p] of Object.entries(S.config.people || {})) if (p.active !== false && ['owner', 'manager'].includes(roleOf(pid)))
      ntfy(p.topic, '🌴 Szabadságkérés: ' + nameOf(uid), `${hd(from)}${to !== from ? ' – ' + hd(to) : ''} (${diffDays(to, from) + 1} nap)${note ? ' · ' + note : ''}. Jóváhagyás: Beosztás oldal.`).catch(() => {});
    return { ok: true }; }
  if (method === 'PATCH' && seg[0] === 'leaves') { const l = leaves(null).list.find(x => x.id === seg[1]); if (!l) throw new ApiError(404, 'Nincs ilyen kérés.');
    if (b.cancel) { if (l.user_id !== S.myId && !isMgr()) throw forbid('Ezt nem vonhatod vissza.'); if (!isMgr() && l.status === 'ok' && l.from <= n.date) throw bad('Elkezdett szabadságot a vezető vonhat vissza.');
      await put('leave', l.id, { uid: l.user_id, from: l.from, to: l.to, note: l.note, deleted: true }); return { ok: true }; }
    needMgr(); await put('leaveok', l.id, { ok: !!b.ok });
    ntfy(topicOf(l.user_id), b.ok ? '✅ Szabadság jóváhagyva' : '❌ Szabadság elutasítva', `${hd(l.from)}${l.to !== l.from ? ' – ' + hd(l.to) : ''}`).catch(() => {});
    return { ok: true }; }
  if (R('GET', /^\/push$/)) return { done: resolve().cur('pushok').some(x => x.k === S.myId && x.author === S.myId) };
  if (R('PUT', /^\/push$/)) { if (!roleOf(S.myId)) throw forbid('Még nincs szerepköröd.'); await put('pushok', S.myId, {}); return { ok: true }; }
  if (R('GET', /^\/meds$/)) { const date = vDate(q.date || n.date);
    return (T.meds || []).filter(m => q.all ? m.to >= addDays(n.date, -14) : m.from <= date && m.to >= date).sort((a, b) => a.from < b.from ? -1 : 1)
      .map(m => ({ ...m, user_name: nameOf(m.user_id), day: diffDays(date, m.from) + 1, days: diffDays(m.to, m.from) + 1 })); }
  if (R('POST', /^\/meds$/)) { needMgr();
    const v = { name: vStr(b.name, 'Vitamin / gyógyszer neve', 80, true), dose: vStr(b.dose, 'Adag', 120, true), from: vDate(b.from), to: vDate(b.to || b.from), note: vStr(b.note, 'Megjegyzés', 300) };
    if (v.to < v.from) throw bad('Az utolsó nap nem lehet a kezdés előtt.'); if (diffDays(v.to, v.from) > 60) throw bad('Legfeljebb 60 napra írható ki egyszerre.');
    await put('med', 'md' + Date.now().toString(36), v);
    const when = v.from === v.to ? hd(v.from) : `${hd(v.from)} – ${hd(v.to)}`;
    ntfy(farmTopic(), '💧 Itatás: ' + v.name, `${v.dose} · ${when}${v.note ? ' · ' + v.note : ''}`, null, ['droplet']).catch(() => {});
    return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'meds') { needMgr(); const m = (T.meds || []).find(x => x.id === seg[1]); if (!m) throw new ApiError(404, 'Nincs ilyen kiírás.');
    await put('med', m.id, { deleted: true }); return { ok: true }; }
  if (R('GET', /^\/moods$/)) { const date = vDate(q.date || n.date);
    return T.moods.filter(m => m.date === date && (isMgr() || m.user_id === S.myId)).map(m => ({ ...m, name: nameOf(m.user_id) })); }
  if (R('PUT', /^\/mood$/)) { if (!roleOf(S.myId)) throw forbid('Még nincs szerepköröd.');
    const mood = vInt(b.mood, 'Hangulat', 1, 5), note = vStr(b.note, 'Megjegyzés', 200);
    await put('mood', S.myId + '@' + n.date, { date: n.date, mood, note }); return { ok: true }; }
  if (R('GET', /^\/shifts$/)) { const from = vDate(q.from), to = vDate(q.to); return T.shifts.filter(s => s.date >= from && s.date <= to).map(s => ({ ...s, name: nameOf(s.user_id) })); }
  if (R('PUT', /^\/shifts$/)) { needMgr(); const items = Array.isArray(b) ? b : [b];
    for (const it of items) { const date = vDate(it.date); if (!['D', 'N', '', null, undefined].includes(it.kind)) throw bad('Műszak: D, N vagy üres.'); await put('shift', it.user_id + '@' + date, { uid: it.user_id, date, kind: it.kind || '' }); }
    return { ok: true }; }
  if (R('GET', /^\/audit$/)) { needMgr();
    const L = resolve().log.slice().reverse().filter(x => !q.user_id || x.r.author === q.user_id).slice(0, Math.min(Number(q.limit) || 200, 500));
    return L.map(x => auditRow(x)); }
  if (R('GET', /^\/users$/)) { needMgr(); return users(); }
  if (R('POST', /^\/users$/)) {
    if (!S.isOwner) throw forbid('Profilt csak a tulaj hozhat létre.');
    const name = vStr(b.name, 'Név', 80, true), username = vStr(b.username, 'Felhasználónév', 40, true).toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw bad('Felhasználónév: 3–40 karakter, kisbetű, szám, pont, kötőjel.');
    if (String(b.password || '').length < 6) throw bad('A jelszó legalább 6 karakter legyen.');
    if (!['owner', 'manager', 'worker'].includes(b.role)) throw bad('Hibás szerepkör.');
    if (Object.values(S.config.people || {}).some(p => p.username === username)) throw bad('Ez a felhasználónév már foglalt.');
    const uid = await createAccount(username, String(b.password));
    const cfg = JSON.parse(JSON.stringify(S.config));
    cfg.people[uid] = { role: b.role, name, username, active: true, topic: newTopic() };
    await setConfig(cfg); return { ok: true, id: uid }; }
  if (method === 'PATCH' && seg[0] === 'users') {
    if (!S.isOwner) throw forbid('Profilokat csak a tulaj kezelhet.');
    const id = seg[1], cfg = JSON.parse(JSON.stringify(S.config)); const pp = cfg.people[id]; if (!pp) throw new ApiError(404, 'Nincs ilyen profil.');
    if (b.role) { if (!['owner', 'manager', 'worker'].includes(b.role)) throw bad('Hibás szerepkör.'); if (id === cfg.owner) throw bad('A tulaj szerepköre nem változtatható.'); pp.role = b.role; }
    if (b.name != null) pp.name = vStr(b.name, 'Név', 80, true);
    if (b.leave_days != null) pp.leave_days = vInt(b.leave_days, 'Szabadság (nap/év)', 0, 365);
    if (b.active != null) { if (id === cfg.owner) throw bad('A tulajt nem lehet letiltani.'); pp.active = !!b.active; }
    await setConfig(cfg); return { ok: true }; }
  if (R('PUT', /^\/history$/)) {
    if (!S.isOwner) throw forbid('Ezt csak a tulaj teheti meg.');
    if (!Array.isArray(b) || !b.length || b.length > 60) throw bad('A fájlban nincsenek rotációk.');
    const rots = b.map(h => ({ name: vStr(h.name, 'Rotáció neve', 60, true), start: vDate(h.start), placed_male: vInt(h.placed_male, 'Bak', 0, 500000), placed_female: vInt(h.placed_female, 'Tojó', 0, 500000),
      days: (Array.isArray(h.days) ? h.days : []).slice(0, 120).map(d => ({ date: vDate(d.date), dead_male: vInt(d.dead_male, 'Elhullás', 0, 100000), dead_female: vInt(d.dead_female, 'Elhullás', 0, 100000) })), ...(h.complete === false ? { complete: false } : {}) }));
    try { await S.F.setDoc(S.F.doc(S.db, 'config', 'history'), { rotations: rots }); } catch (e) { fail(e); }
    S.history = rots; notify(); return { ok: true, count: rots.length }; }
  if (R('POST', /^\/me\/password$/)) {
    const F = S.F, u = S.auth.currentUser; if (!u) throw forbid('Jelentkezz be.');
    if (String(b.new_password || '').length < 6) throw bad('Az új jelszó legalább 6 karakter legyen.');
    try { await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, String(b.old_password || ''))); }
    catch { throw bad('A régi jelszó nem stimmel.'); }
    await F.updatePassword(u, String(b.new_password)); return { ok: true }; }
  if (R('GET', /^\/rotations$/)) return T.rotations.slice().reverse().map(r => ({ ...r, stalls: T.stalls.filter(s => s.rotation_id === r.id).length }));
  if (R('POST', /^\/rotations$/)) { needMgr();
    const name = vStr(b.name, 'Név', 60, true), start = vDate(b.start_date);
    if (!Array.isArray(b.stalls) || !b.stalls.length || b.stalls.length > 12) throw bad('Adj meg 1–12 istállót.');
    const stalls = b.stalls.map((s, i) => ({ name: vStr(s.name || `${i + 1}. istálló`, 'Istálló neve', 40, true), placed_male: vInt(s.placed_male, 'Betelepített bak', 0, 200000), placed_female: vInt(s.placed_female, 'Betelepített tojó', 0, 200000) }));
    const prev = activeRot(T); const id = 'r' + Date.now().toString(36);
    if (prev && !prev.historical) await archive(T, prev);
    await put('rot', id, { name, start_date: start, stalls }); await put('activerot', 'x', { rot: id }); return { id }; }
  if (method === 'PATCH' && seg[0] === 'rotations') { needMgr(); const r = T.rotations.find(x => x.id === seg[1]); if (!r || r.historical) throw new ApiError(404, 'Nincs ilyen rotáció.');
    await put('activerot', 'x', { rot: b.active ? r.id : 'none' }); return { ok: true }; }
  if (R('POST', /^\/moves$/)) { needMgr(); const rot = activeRot(T); if (!rot) throw bad('Nincs aktív rotáció.');
    const date = vDate(b.date), mine = T.stalls.filter(s => s.rotation_id === rot.id), from = mine.find(s => s.id === b.from), to = mine.find(s => s.id === b.to);
    if (!from || !to || from === to) throw bad('Válassz két különböző istállót.');
    const v = { m: vInt(b.m ?? 0, 'Bak', 0, 500000), f: vInt(b.f ?? 0, 'Tojó', 0, 500000) };
    if (!(v.m + v.f)) throw bad('Add meg, hány madarat hordtatok át.');
    if (v.m + v.f > stallCount(T, from, date)) throw bad(`A(z) ${from.name} istállóban nincs ennyi madár.`);
    await put('move', 'mv' + Date.now().toString(36), { rot: rot.id, date, from: from.id, to: to.id, ...v }); return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'moves') { needMgr(); const m = (T.moves || []).find(x => x.id === seg[1]); if (!m) throw new ApiError(404, 'Nincs ilyen áthordás.');
    await put('move', m.id, { deleted: true }); return { ok: true }; }
  if (R('POST', /^\/silos$/)) { needMgr(); await put('silodef', 's' + Date.now().toString(36), { name: vStr(b.name, 'Siló neve', 40, true), cap: vNum(b.capacity_t, 'Kapacitás (t)', 1, 200, false) }); return { ok: true }; }
  if (method === 'PATCH' && seg[0] === 'silos') { needMgr(); const s = T.silos.find(x => x.id === seg[1]); if (!s) throw new ApiError(404, 'Nincs ilyen siló.');
    await put('silodef', s.id, { name: b.name != null ? vStr(b.name, 'Siló neve', 40, true) : s.name, cap: b.capacity_t != null ? vNum(b.capacity_t, 'Kapacitás', 1, 200, false) : s.capacity_t, active: b.active != null ? !!b.active : s.active }); return { ok: true }; }
  if (R('PUT', /^\/settings$/)) { needMgr(); const values = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (b[k] != null && (k !== 'gas_price' || S.isOwner)) values[k] = vNum(b[k], k, 0, 1e6, false);
    await put('settings', 'x', { values: { ...T.settings, ...values } }); return { ok: true }; }
  if (R('PUT', /^\/phases$/)) { needMgr(); if (!Array.isArray(b) || !b.length || b.length > 10) throw bad('1–10 fázis adható meg.');
    const list = b.map(x => ({ name: vStr(x.name, 'Fázis neve', 40, true), from_day: vInt(x.from_day, 'Kezdőnap', 1, 200), to_day: vInt(x.to_day, 'Utolsó nap', 1, 200) }));
    for (const x of list) if (x.to_day < x.from_day) throw bad(`${x.name}: az utolsó nap nem lehet a kezdőnap előtt.`);
    await put('phases', 'x', { list }); return { ok: true }; }
  if (R('GET', /^\/growth-standard$/)) return T.growth;
  if (R('PUT', /^\/growth-standard$/)) { needMgr(); if (!Array.isArray(b) || b.length > 60) throw bad('Hibás célgörbe.');
    const rows = b.map(r => ({ week: vInt(r.week, 'Hét', 1, 30), sex: r.sex === 'F' ? 'F' : 'M', weight_kg: vNum(r.weight_kg, 'Súly', 0.01, 40, false), feed_week_kg: vNum(r.feed_week_kg, 'Takarmány', 0, 20, false) }));
    await put('growth', 'x', { rows }); return { ok: true }; }
  // fix napi beosztás és elszállítás
  if (R('GET', /^\/crew$/)) return crewInfo(T);
  if (R('PUT', /^\/crew$/)) { needMgr(); const ok = new Set(users().map(u => u.id)); const ids = (Array.isArray(b.ids) ? b.ids : []).filter(i => ok.has(i));
    const tm = (x, d) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x || '')) ? x : d; await put('crew', 'x', { ids, at: tm(b.at, '07:30'), to: tm(b.to, '15:00') }); return { ok: true }; }
  if (R('POST', /^\/ships$/)) { needMgr(); const rot = activeRot(T);
    const v = { date: vDate(b.date), at: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.at || '')) ? b.at : '', note: vStr(b.note, 'Megjegyzés', 200), rot: rot ? rot.id : null };
    await put('ship', 'sp' + Date.now().toString(36), v); return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'ships') { needMgr(); if (!T.ships.some(x => x.id === seg[1])) throw new ApiError(404, 'Nincs ilyen elszállítás.'); await put('ship', seg[1], { deleted: true }); return { ok: true }; }
  // állatorvosi napló
  if (R('GET', /^\/vet$/)) return [...T.vet].sort((a, b) => a.date < b.date ? 1 : -1).map(v => ({ ...v, end: addDays(v.to, v.wd || 0), user_name: nameOf(v.user_id), rot_name: (T.rotations.find(r => r.id === v.rotation_id) || {}).name || '' }));
  if (R('POST', /^\/vet$/)) { needMgr(); const rot = activeRot(T);
    const v = { date: vDate(b.date), to: vDate(b.to || b.date), kind: ['kezeles', 'vakcina', 'boncolas', 'latogatas', 'egyeb'].includes(b.kind) ? b.kind : 'egyeb', product: vStr(b.product, 'Készítmény / lelet', 120, b.kind !== 'latogatas' && b.kind !== 'boncolas'),
      dose: vStr(b.dose, 'Adag', 120), wd: vInt(b.wd || 0, 'Várakozási idő (nap)', 0, 400), vet: vStr(b.vet, 'Állatorvos', 80), note: vStr(b.note, 'Megjegyzés', 600), rot: rot ? rot.id : null };
    if (v.to < v.date) throw bad('Az utolsó nap nem lehet a kezdés előtt.');
    await put('vet', 'vt' + Date.now().toString(36), v); return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'vet') { needMgr(); if (!T.vet.some(x => x.id === seg[1])) throw new ApiError(404, 'Nincs ilyen bejegyzés.'); await put('vet', seg[1], { deleted: true }); return { ok: true }; }
  // takarmányszállítások
  if (R('GET', /^\/feed-deliveries$/)) return [...T.feedDel].sort((a, b) => a.date < b.date ? 1 : -1).map(v => ({ ...v, price: S.isOwner ? v.price : null, user_name: nameOf(v.user_id), silo_name: (T.silos.find(x => x.id === v.silo) || {}).name || '', rot_name: (T.rotations.find(r => r.id === v.rotation_id) || {}).name || '' }));
  if (R('POST', /^\/feed-deliveries$/)) { needMgr(); const rot = activeRot(T);
    const v = { date: vDate(b.date), phase: vStr(b.phase, 'Fázis', 40), t: vNum(b.t, 'Mennyiség (t)', 0.01, 200, false), price: S.isOwner ? vNum(b.price, 'Ár (Ft/t)', 0, 1e7) || 0 : 0, doc: vStr(b.doc, 'Szállítólevél', 60), silo: vStr(b.silo, 'Siló', 80), rot: rot ? rot.id : null };
    await put('feeddel', 'fd' + Date.now().toString(36), v); return { ok: true }; }
  if (method === 'PATCH' && seg[0] === 'feed-deliveries') { if (!S.isOwner) throw forbid('Az árat csak a tulaj adhatja meg.'); const f = T.feedDel.find(x => x.id === seg[1]); if (!f) throw new ApiError(404, 'Nincs ilyen szállítás.');
    await put('feeddel', f.id, { date: f.date, phase: f.phase, t: f.t, price: vNum(b.price, 'Ár (Ft/t)', 0, 1e7) || 0, doc: f.doc, silo: f.silo, rot: f.rotation_id }); return { ok: true }; }
  if (method === 'DELETE' && seg[0] === 'feed-deliveries') { needMgr(); if (!T.feedDel.some(x => x.id === seg[1])) throw new ApiError(404, 'Nincs ilyen szállítás.'); await put('feeddel', seg[1], { deleted: true }); return { ok: true }; }
  // takarítás, fertőtlenítés
  if (R('GET', /^\/clean$/)) { const cyc = T.cleanCyc[T.cleanCyc.length - 1] || null; if (!cyc) return { cycle: null, steps: CLEAN_STEPS.map(([k, l]) => ({ key: k, label: l })) };
    const ck = new Map(T.cleanCk.filter(c => c.k.startsWith(cyc.id + '|')).map(c => [c.k.split('|')[1], c]));
    const steps = CLEAN_STEPS.map(([k, l]) => { const c = ck.get(k); return { key: k, label: l, done: !!(c && c.done), note: c ? c.note : '', user_name: c && c.done ? nameOf(c.user_id) : '', at: c && c.done ? c.ts : null }; });
    return { cycle: { ...cyc, user_name: nameOf(cyc.user_id) }, steps, done: steps.filter(x => x.done).length, history: T.cleanCyc.slice(0, -1).reverse().map(c => ({ id: c.id, start: c.start, done: T.cleanCk.filter(x => x.k.startsWith(c.id + '|') && x.done).length })) }; }
  if (R('POST', /^\/clean$/)) { needMgr(); await put('cleancyc', 'cc' + Date.now().toString(36), { start: vDate(b.start || n.date), note: vStr(b.note, 'Megjegyzés', 200) }); return { ok: true }; }
  if (method === 'PUT' && seg[0] === 'clean') { if (!roleOf(S.myId)) throw forbid('Még nincs szerepköröd.'); const cyc = T.cleanCyc.find(c => c.id === seg[1]); if (!cyc || !CLEAN_STEPS.some(x => x[0] === seg[2])) throw new ApiError(404, 'Nincs ilyen lépés.');
    await put('cleanck', cyc.id + '|' + seg[2], { done: !!b.done, note: vStr(b.note, 'Megjegyzés', 200) }); return { ok: true }; }
  // elhullási napló beolvasása fényképről (ingyenes Google Gemini kulccsal), előnézet, majd beírás a napokba
  if (R('GET', /^\/scan\/key$/)) { needMgr(); const k = aiKey(); return { set: !!k, hint: k ? '…' + k.slice(-4) : '' }; }
  if (R('PUT', /^\/scan\/key$/)) { needMgr(); const rawK = String(b.key || '').replace(/[\s"'`„”«»]+/g, ''), mk = rawK.match(/(AQ\.[^\s,;]+|AIza[0-9A-Za-z_\-]+)/), key = mk ? mk[1] : rawK; if (key && (key.length < 20 || key.length > 400)) throw bad('Hibás kulcs. A Google AI Studio-ban kapott kulcsot (AQ. vagy AIza kezdetű) másold be egészben, szóköz nélkül.');
    await put('aikey', 'x', { key }); return { ok: true }; }
  if (R('POST', /^\/scan$/)) { needMgr(); const rot = activeRot(T); if (!rot) throw bad('Nincs aktív rotáció.');
    const key = aiKey(); if (!key) throw bad('Előbb add meg a Gemini kulcsot (Beállítások › Napló beolvasása).');
    const img = String(b.data || ''); if (!/^data:image\/jpeg;base64,/.test(img)) throw bad('Hibás kép.');
    const stalls = T.stalls.filter(x => x.rotation_id === rot.id).sort((a, c) => a.name.localeCompare(c.name, 'hu'));
    const raw = await geminiRead(key, img, rot, stalls, n.date);
    return scanPreview(T, rot, stalls, raw, n.date); }
  if (R('POST', /^\/scan\/apply$/)) { needMgr(); const rot = activeRot(T); if (!rot) throw bad('Nincs aktív rotáció.');
    const list = Array.isArray(b.rows) ? b.rows : []; if (!list.length || list.length > 400) throw bad('Nincs beírandó sor.');
    let done = 0;
    for (const x of list) { const stall = T.stalls.find(s => s.id === x.stall_id && s.rotation_id === rot.id); if (!stall) continue;
      const date = vDate(x.date); if (date < rot.start_date || date > n.date) continue;
      const old = R0entry(x.stall_id, date), cap = Math.max(stallCount(T, stall, date), 1);
      const dm = vInt(x.dead_male ?? 0, 'Elhullás bak', 0, cap), df = vInt(x.dead_female ?? 0, 'Elhullás tojó', 0, cap);
      // a többi mező (vízóra, hőmérséklet, megjegyzés) megmarad
      await put('entry', stall.id + '@' + date, { ...(old || {}), stall: stall.id, date, dm, df, note: old && old.note ? old.note : 'Fotóról beolvasva' }); done++; }
    return { ok: true, count: done }; }
  // fotók: a kép külön dokumentumba kerül, csak megnyitáskor töltődik le
  if (R('GET', /^\/photos$/)) { const date = q.date ? vDate(q.date) : null; return T.photos.filter(x => !date || x.date === date).sort((a, b) => b.ts - a.ts).slice(0, 60).map(x => ({ ...x, user_name: nameOf(x.user_id), stall_name: (T.stalls.find(s => s.id === x.stall_id) || {}).name || '' })); }
  if (R('POST', /^\/photos$/)) { if (!roleOf(S.myId)) throw forbid('Még nincs szerepköröd.');
    const img = String(b.data || ''); if (!/^data:image\/jpeg;base64,/.test(img)) throw bad('Hibás kép.'); if (img.length > 900000) throw bad('A kép túl nagy.');
    const date = vDate(b.date || n.date); canWrite(null, date);
    const id = 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try { await S.F.setDoc(S.F.doc(S.db, 'ev', id + '_' + S.myId), { author: S.myId, wk: -1, img, date }); } catch (e) { fail(e); }
    const stall = vStr(b.stall, 'Istálló', 80), note = vStr(b.note, 'Megjegyzés', 200);
    await put('photo', id, { date, stall, note });
    // bárki csatol képet: a telepvezetők és a tulajok értesítést kapnak (a feltöltő maga nem)
    const sn = (T.stalls.find(s => s.id === stall) || {}).name || '';
    for (const [pid, p] of Object.entries(S.config.people || {})) if (pid !== S.myId && p.active !== false && ['owner', 'manager'].includes(roleOf(pid)))
      ntfy(p.topic, '📷 Új fotó: ' + nameOf(S.myId), `${hd(date)}${sn ? ' · ' + sn : ''}${note ? ' · ' + note : ''}. Megnézheted a Rögzítés oldalon, ezen a napon.`, null, ['camera']).catch(() => {});
    return { ok: true, id }; }
  if (method === 'GET' && seg[0] === 'photo') { const ph = T.photos.find(x => x.id === seg[1]); if (!ph) throw new ApiError(404, 'Nincs ilyen kép.');
    const key = 'img:' + ph.id; if (!S.imgs) S.imgs = new Map(); if (S.imgs.has(key)) return S.imgs.get(key);
    try { const d = await S.F.getDoc(S.F.doc(S.db, 'ev', ph.id + '_' + ph.user_id)); const r = { img: d.exists() ? d.data().img : null }; S.imgs.set(key, r); return r; } catch (e) { fail(e); } }
  if (method === 'DELETE' && seg[0] === 'photo') { const ph = T.photos.find(x => x.id === seg[1]); if (!ph) throw new ApiError(404, 'Nincs ilyen kép.'); if (ph.user_id !== S.myId && !isMgr()) throw forbid('Csak a saját képedet törölheted.');
    await put('photo', ph.id, { deleted: true }); return { ok: true }; }
  // összesítő
  if (R('GET', /^\/report$/)) { const rot = q.rot || (activeRot(T) || {}).id; if (!rot) throw bad('Nincs rotáció.'); const r = report(T, rot, n.date);
    if (!S.isOwner) { if (r.feed) r.feed = { ...r.feed, cost: null }; if (r.gas) r.gas = { ...r.gas, cost: null }; } r.costs_visible = S.isOwner; return r; }
  if (R('GET', /^\/week-summary$/)) { needMgr(); return weekSummary(T, n.date, S.isOwner); }
  if (R('GET', /^\/official-report$/)) { needMgr(); const rid = q.rot || (activeRot(T) || {}).id; if (!rid) throw bad('Nincs rotáció.'); return officialReport(T, rid, q.week || '', n.date); }
  if (R('GET', /^\/report-info$/)) { needMgr(); return repInfo(); }
  if (R('PUT', /^\/report-info$/)) { needMgr(); await put('repinfo', 'x', { name: vStr(b.name, 'Termelő neve', 120), site: vStr(b.site, 'Telephely', 160), code: vStr(b.code, 'Termelő kódja', 40), signer: vStr(b.signer, 'Aláíró', 80) }); return { ok: true }; }
  if (R('GET', /^\/week-report$/)) { needMgr(); const rid = q.rot || (activeRot(T) || {}).id; if (!rid) throw bad('Nincs rotáció.'); return weekReport(T, rid, q.week || '', S.isOwner, n.date); }
  throw new ApiError(404, 'Nincs ilyen művelet.');
}
// lezárt rotáció tömörítése, hogy a napi bejegyzések kitakarítása után is megmaradjon az összehasonlításhoz
async function archive(T, rot) {
  const s = rotationSeries(T, rot); const stalls = T.stalls.filter(x => x.rotation_id === rot.id);
  const ids = new Set(stalls.map(x => x.id)); const days = [];
  for (const e of T.entries) if (ids.has(e.stall_id)) { const d = diffDays(e.date, rot.start_date); if (d >= 1) { const v = days[d - 1] || (days[d - 1] = [0, 0]); v[0] += e.dead_male; v[1] += e.dead_female; } }
  for (let i = 0; i < days.length; i++) days[i] = days[i] || [0, 0];
  let rep = null; try { rep = report(T, rot.id, nowParts().date); } catch (e) { console.warn(e); }
  await put('arch', rot.id, { data: { name: rot.name, start: rot.start_date, placed_male: s.placed_male, placed_female: s.placed_female, days, report: rep } });
}
const TYN = { repinfo: 'jelentés fejléce', aikey: 'Gemini kulcs', entry: 'napi rögzítés', farm: 'telep napi adat', siloread: 'silókészlet', weigh: 'súlymérés', task: 'feladat', done: 'feladat', shift: 'beosztás', mood: 'napi hangulat', rot: 'rotáció', activerot: 'aktív rotáció', silodef: 'siló', settings: 'beállítás', phases: 'takarmányfázisok', growth: 'célgörbe', arch: 'rotáció archiválva', move: 'áthordás', med: 'vitamin / gyógyszer kiírás', vet: 'állatorvosi napló', feeddel: 'takarmányszállítás', cleancyc: 'takarítás indítása', cleanck: 'takarítási lépés', photo: 'fotó', pushok: 'értesítés beállítva', leave: 'szabadságkérés', leaveok: 'szabadság döntés' };
function auditRow(x) {
  const r = x.r, d = {};
  const stallName = id => (tables().stalls.find(s => s.id === id) || {}).name || id;
  if (r.ty === 'entry') Object.assign(d, { istálló: stallName(r.stall), nap: r.date, bak: r.dm, tojó: r.df, vízóra: r.wm, ...(r.note ? { megj: r.note } : {}), ...(r.tam != null || r.tpm != null ? { '°C': [r.tam, r.tpm].filter(v => v != null).join('/') } : {}), ...(r.hu != null ? { pára: r.hu } : {}), ...(r.ca && r.ca.length ? { ok: r.ca.map(c => (CAUSES.find(x => x[0] === c) || [, c])[1]).join(', ') } : {}) });
  else if (r.ty === 'farm') Object.assign(d, { nap: r.date, gázóra: r.gas, tartály: r.tank, gyógyszer: r.med });
  else if (r.ty === 'siloread') Object.assign(d, { siló: (tables().silos.find(s => s.id === r.silo) || {}).name, nap: r.date, készlet: r.level, beszállítva: r.del });
  else if (r.ty === 'weigh') Object.assign(d, { istálló: stallName(r.stall), nap: r.date, nem: r.sex === 'M' ? 'bak' : 'tojó', g: r.g });
  else if (r.ty === 'task' || r.ty === 'done') Object.assign(d, { feladat: r.title, ...(r.date ? { nap: r.date } : {}), ...(r.at ? { időpont: r.at } : {}) });
  else if (r.ty === 'shift') Object.assign(d, { kinek: nameOf(r.uid), nap: r.date, műszak: r.kind === 'D' ? 'nappal' : r.kind === 'N' ? 'éjszaka' : 'szabad' });
  else if (r.ty === 'mood') Object.assign(d, { nap: r.date, hangulat: ['', 'rosszul', 'fáradtan', 'átlagosan', 'jól', 'remekül'][r.mood] || r.mood, ...(r.note ? { megj: r.note } : {}) });
  else if (r.ty === 'vet') Object.assign(d, r.deleted ? {} : { nap: r.date, típus: r.kind, készítmény: r.product, várakozás: r.wd });
  else if (r.ty === 'feeddel') Object.assign(d, r.deleted ? {} : { nap: r.date, fázis: r.phase, t: r.t, 'Ft/t': r.price });
  else if (r.ty === 'rot') Object.assign(d, { név: r.name, istállók: (r.stalls || []).length });
  if (x.prev && ['entry', 'farm', 'siloread', 'weigh'].includes(r.ty)) d.előző = x.prev.ty === 'entry' ? `${x.prev.dm} bak, ${x.prev.df} tojó (${nameOf(x.prev.author)})` : `(${nameOf(x.prev.author)})`;
  if (!x.ok) d.ÉRVÉNYTELEN = x.why;
  const action = r.ty === 'done' ? (r.done ? 'kipipálta' : 'visszavonta') : r.deleted ? 'törölte' : x.prev ? 'javította' : 'rögzítette';
  return { id: r._key, ts: new Date(r.ts).toISOString().replace('T', ' ').slice(0, 19), user_id: r.author, name: nameOf(r.author), action, entity: TYN[r.ty] || r.ty, detail: JSON.stringify(d) };
}

// ---------- indulás ----------
const newTopic = () => 'eszesfarm-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
const emailOf = u => String(u).trim().toLowerCase() + EMAIL_DOMAIN;
// új dolgozói fiók létrehozása egy második Firebase példánnyal, hogy a tulaj bejelentkezve maradjon
async function createAccount(username, password) {
  const F = S.F; const app2 = F.initializeApp(S.fbOptions, 'uj-profil-' + Date.now());
  try {
    const a2 = F.initializeAuth(app2, { persistence: F.inMemoryPersistence }); if (S.emu) F.connectAuthEmulator(a2, S.emu.auth, { disableWarnings: true });
    const c = await F.createUserWithEmailAndPassword(a2, emailOf(username), password); const uid = c.user.uid; await F.signOut(a2); return uid;
  } catch (e) { if (e && e.code === 'auth/email-already-in-use') throw bad('Ez a felhasználónév már foglalt.'); if (e && e.code === 'auth/weak-password') throw bad('Túl gyenge jelszó.'); throw new ApiError(500, 'Nem sikerült a profilt létrehozni: ' + (e.code || e.message)); }
  finally { F.deleteApp(app2).catch(() => {}); }
}
// F: a Firebase függvények, app: a Firebase alkalmazás, options: a firebaseConfig
function setup(F, app, options, emu) {
  S.F = F; S.fbOptions = options; S.emu = emu || null;
  S.auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  let cache; try { cache = F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }); } catch { cache = F.memoryLocalCache(); }
  S.db = F.initializeFirestore(app, emu ? {} : { localCache: cache });
  if (emu) { F.connectAuthEmulator(S.auth, emu.auth, { disableWarnings: true }); F.connectFirestoreEmulator(S.db, emu.host, emu.fs); }
}
const authState = () => new Promise(res => { const off = S.F.onAuthStateChanged(S.auth, u => { off(); res(u); }); });
async function login(username, password) {
  const pw = String(password || ''), tp = pw.trim();
  try { try { await S.F.signInWithEmailAndPassword(S.auth, emailOf(username), pw); } catch (e1) { if (tp && tp !== pw && e1.code === 'auth/invalid-credential') await S.F.signInWithEmailAndPassword(S.auth, emailOf(username), tp); else throw e1; } }
  catch (e) { throw new ApiError(401, ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(e.code) ? 'Hibás felhasználónév vagy jelszó.' : e.code === 'auth/too-many-requests' ? 'Túl sok próbálkozás, várj pár percet.' : 'Nem sikerült belépni: ' + (e.code || e.message)); }
}
async function logout() { await S.F.signOut(S.auth); location.reload(); }
// első indítás: a tulaj létrehozza a telepet (ha még nincs config/main)
async function createFarm({ name, username, password }) {
  name = vStr(name, 'Név', 80, true); username = vStr(username, 'Felhasználónév', 40, true).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw bad('Felhasználónév: 3–40 karakter, kisbetű, szám, pont, kötőjel.');
  if (String(password || '').length < 6) throw bad('A jelszó legalább 6 karakter legyen.');
  const F = S.F;
  try { await F.createUserWithEmailAndPassword(S.auth, emailOf(username), password); }
  catch (e) { if (e.code === 'auth/email-already-in-use') { await login(username, password); } else throw new ApiError(500, 'Nem sikerült: ' + (e.code || e.message)); }
  const uid = S.auth.currentUser.uid;
  const ex = await F.getDoc(F.doc(S.db, 'config', 'main')).catch(() => null);
  if (ex && ex.exists()) throw forbid('A telep már létezik. Jelentkezz be a kapott felhasználóneveddel.');
  await F.setDoc(F.doc(S.db, 'config', 'main'), { owner: uid, farmTopic: newTopic(), people: { [uid]: { role: 'owner', name, username, active: true, topic: newTopic() } } });
}
async function init(onChange) {
  S.listeners.add(onChange);
  const F = S.F, u = S.auth.currentUser; S.myId = u.uid;
  const got = { main: false, ev: false };
  const ready = () => { if (got.main && got.ev && !S.ready) { S.ready = true; clearTimeout(timer); setTimeout(() => { scheduleUpcoming(); pushAlerts(); pushWeekly(); pushWeekReport(); }, 3000); } notify(); };
  const timer = setTimeout(() => { if (!S.ready) { S.err = 'Az adatok még nem érhetők el. Ellenőrizd a netkapcsolatot.'; notify(); } }, 15000);
  const dbErr = e => { S.err = e && e.code === 'permission-denied' ? 'A profilod nincs engedélyezve. Szólj a tulajnak.' : 'Adatbázis hiba: ' + (e && e.code); notify(); };
  F.onSnapshot(F.doc(S.db, 'config', 'main'), s => { S.config = s.exists() ? s.data() : null; S.isOwner = !!S.config && (S.config.owner === S.myId || roleOf(S.myId) === 'owner'); got.main = true; ready(); }, dbErr);
  F.getDoc(F.doc(S.db, 'config', 'history')).then(s => { S.history = s.exists() ? (s.data().rotations || []) : []; notify(); }).catch(() => {});
  F.onSnapshot(F.query(F.collection(S.db, 'ev'), F.where('wk', '>=', weekNo() - KEEP_WEEKS)), snap => {
    for (const ch of snap.docChanges()) { if (ch.type === 'removed') S.ev.delete(ch.doc.id); else S.ev.set(ch.doc.id, ch.doc.data()); }
    got.ev = true; ready();
  }, dbErr);
  // óránként újra: ütemezés és riasztások, ha az app nyitva marad
  setInterval(() => { scheduleUpcoming(); pushAlerts(); pushWeekly(); pushWeekReport(); }, 36e5);
  return S;
}
return { setup, authState, login, logout, createFarm, init, api, S, me, isMgr, nowParts, addDays, ApiError, ntfy, NTFY };
})();
