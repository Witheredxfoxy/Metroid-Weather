/* Metroid Weather: live weather for one location, your current location or a city/ZIP you pick
   (briefing, radar, stations, models, alerts).
   Sources: NOAA NWS, SPC, WPC, CPC, SWPC only. */
{
'use strict';
const App = window.App = window.App || {};

/* ---------- constants ---------- */
const NWS = 'https://api.weather.gov';
const SPC = 'https://www.spc.noaa.gov/products/';
let TZ = 'America/Chicago';
/* 2.3 home towns, kept only to carry a saved home over to the new location setting */
const OLDLOCS = { okc: ['Oklahoma City', 35.4676, -97.5164], bethany: ['Bethany', 35.5187, -97.6323], choctaw: ['Choctaw', 35.4973, -97.2692], edmond: ['Edmond', 35.6528, -97.4781], elreno: ['El Reno', 35.5323, -97.955], guthrie: ['Guthrie', 35.8789, -97.4253], mwc: ['Midwest City', 35.4495, -97.3967], moore: ['Moore', 35.3395, -97.4867], mustang: ['Mustang', 35.3842, -97.7245], newcastle: ['Newcastle', 35.2473, -97.5995], norman: ['Norman', 35.2226, -97.4395], piedmont: ['Piedmont', 35.642, -97.7464], shawnee: ['Shawnee', 35.3273, -96.9253], yukon: ['Yukon', 35.5067, -97.7625] };
const miles = (la1, lo1, la2, lo2) => Math.round(Math.hypot((lo1 - lo2) * Math.cos(la1 * Math.PI / 180), la1 - la2) * 69.1);
/* Jobs that belong to the location: cleared and re-run when it changes. NEEDPT jobs also need the NWS grid for it. */
const LOCJOBS = ['nbm', 'rtma', 'flash', 'refs', 'gml', 'ece', 'alerts', 'obs', 'obsx', 'fcst', 'hourly', 'grid', 'spc', 'fire', 'ero', 'md', 'afd', 'cli', 'hrrr', 'ps', 'spc48', 'verify', 'rec', 'wint', 'aqf', 'drought', 'nwr', 'mesh', 'bf', 'ecm', 'spctx', 'nhc', 'sty', 'stybf', 'frzc', 'qpe', 'dat', 'rivers', 'heatrisk'];
const NEEDPT = ['obs', 'obsx', 'fcst', 'hourly', 'grid', 'afd', 'cli', 'verify', 'rec', 'nwr'];
/* The one location: the phone's current location (GPS mode) or the city or ZIP you picked. Everything follows it. */
let ME = null, FOLLOW = false;
const meFresh = () => !!(FOLLOW && ME && isFinite(ME.lat) && Date.now() - ME.t < 24 * 36e5);
const meName = () => 'You' + (ME && ME.name ? ` (near ${ME.name})` : '');
const LX = () => FOLLOW ? (meFresh() ? { n: ME.name || 'Your location', st: '', lat: ME.lat, lon: ME.lon, gps: true } : null) : (PREFS.place && isFinite(PREFS.place.lat) ? PREFS.place : null);
/* NWS details for the location (office, grid links, time zone, radar, nearby stations), once looked up */
const PTI = () => { const L = LX(), P = PREFS.pt; return L && P && P.grid && miles(P.lat, P.lon, L.lat, L.lon) <= (L.gps ? 3 : 1) ? P : null; };
const PT = () => { const L = LX(); return L ? [L.lon, L.lat] : [0, 0]; };
const LN = () => { const L = LX(); return !L ? 'your location' : L.gps ? (ME.name || 'your location') : L.n; };
const LNF = () => { const L = LX(); return !L ? 'No location yet' : L.gps ? meName() : L.n + (L.st ? ', ' + L.st : ''); };
const GRID = () => { const P = PTI(); if (!P) throw new Error('waiting for your location'); return P; };
const myPlaces = () => { const L = LX(); return L ? [['here', L.gps ? meName() : L.n, L.lat, L.lon, null, (PTI() && PTI().same) || '']] : []; };
const STNS = () => (PTI() && PTI().stns) || [];
const locKey = () => { const L = LX(); return L ? L.lat.toFixed(2) + ',' + L.lon.toFixed(2) : ''; };
const OFFICE = () => (PTI() && PTI().office) || 'local';
const STNAME = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico' };
const STATE = () => (PTI() && PTI().state) || '';
const LVN = ['Green', 'Yellow', 'Orange', 'Red', 'Omega'];
const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const CATS = ['TSTM','MRGL','SLGT','ENH','MDT','HIGH'];
const CATN = {TSTM:'General thunder',MRGL:'Marginal 1/5',SLGT:'Slight 2/5',ENH:'Enhanced 3/5',MDT:'Moderate 4/5',HIGH:'High 5/5'};
const CATL = {MRGL:1,SLGT:2,ENH:2,MDT:3,HIGH:3};
const EROS = ['Marginal','Slight','Moderate','High'], EROL = {Marginal:1,Slight:2,Moderate:3,High:3};
const FIREN = {ELEV:'Elevated',CRIT:'Critical',EXTM:'Extremely critical',IDRT:'Isolated dry thunder',SDRT:'Scattered dry thunder'};
const MODELS = [['ECMWF',/\b(ECMWF|ECM|EC|ECENS|EPS|EURO|EUROPEAN|AIFS|IFS)\b/i],['GFS',/\b(GFS|GEFS)\b/],['NAM',/\bNAM(NEST)?\b/],['HRRR / CAMs',/\b(HRRR|CAMS?|RRFS|HREF)\b/],['Canadian',/\b(CMC|CMCE|GEM|CANADIAN|GDPS|RDPS)\b/i],['UKMET',/\b(UKMET|UKMO)\b/],['AI models',/\b(AI|AIFS|GRAPHCAST|PANGU)\b/]];
const ECRE = new RegExp(MODELS[0][1].source, 'gi');
const RT = ['🔴','🟠','🟡','🟢','⭐'];

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const F = o => new Intl.DateTimeFormat('en-US', Object.assign({timeZone: TZ}, o));
let fD, fMD, fHr, fY, fT, fDT, fH;
/* Units: temperature F/C, wind mph or km/h, 12- or 24-hour clock. NWS forecast text stays in its own words (°F, mph). */
const U = () => PREFS.units || {};
function mkFmt() { fD = F({ weekday: 'short' }); fMD = F({ month: 'short', day: 'numeric' }); fHr = F({ hour: 'numeric', hour12: false }); fY = F({ year: 'numeric', month: '2-digit', day: '2-digit' }); const h = U().h24 ? { hourCycle: 'h23' } : { hour12: true }; fT = F(Object.assign({ hour: 'numeric', minute: '2-digit' }, h)); fH = U().h24 ? F({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : F(Object.assign({ hour: 'numeric' }, h)); fDT = F(Object.assign({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, h)); }
const isC = () => U().t === 'C';
const tc = f => f == null || isNaN(f) ? f : isC() ? Math.round((f - 32) * 5 / 9) : Math.round(f);
const dg = f => f == null || isNaN(f) ? '—' : tc(f) + '°';
const dgU = f => f == null || isNaN(f) ? '—' : tc(f) + (isC() ? '°C' : '°F');
const dTc = d => isC() ? Math.round(d * 5 / 9) : Math.round(d);
const isK = () => U().w === 'kmh';
const isMS = () => U().w === 'ms';
const sp = m => m == null || isNaN(m) ? m : isK() ? Math.round(m * 1.609344) : isMS() ? Math.round(m * 0.44704) : Math.round(m);
const wu = () => isK() ? 'km/h' : isMS() ? 'm/s' : 'mph';
/* Rain and snow amounts (inches in, shown as in or mm/cm) and pressure (pascals in, shown as inHg or hPa). */
const isMM = () => U().r === 'mm';
const pin = (v, d = 2) => v == null || isNaN(v) ? '—' : v === 0.001 ? 'Trace' : isMM() ? (v * 25.4).toFixed(v * 25.4 >= 10 ? 0 : 1) + ' mm' : v.toFixed(d) + ' in';
const sin = v => v == null || isNaN(v) ? '—' : isMM() ? (v * 2.54).toFixed(1) + ' cm' : v.toFixed(1) + ' in';
const pdep = d => d == null || isNaN(d) ? '' : (d > 0 ? '+' : '') + (isMM() ? Math.round(d * 25.4) : d.toFixed(2));
const isHPa = () => (U().p || (isC() ? 'hPa' : 'inHg')) === 'hPa';
const prs = pa => pa == null || isNaN(pa) ? '—' : isHPa() ? Math.round(pa / 100) + ' hPa' : (pa / 3386.39).toFixed(2) + ' inHg';
const spU = m => m == null || isNaN(m) ? '—' : sp(m) + ' ' + wu();
const tm = d => d ? fT.format(new Date(d)) : '—';
const dt = d => d ? fDT.format(new Date(d)) : '—';
const md = d => d ? fMD.format(new Date(d)) : '—';
const ymd = d => { const p = fY.formatToParts(new Date(d)), g = t => p.find(x => x.type === t).value; return g('year') + '-' + g('month') + '-' + g('day'); };
const lhr = d => (+fHr.format(new Date(d))) % 24;
const c2f = c => c == null ? null : Math.round(c * 9 / 5 + 32);
const kmh = v => v == null ? null : Math.round(v * 0.621371);
const num = x => x == null ? NaN : x === 'T' ? 0.001 : parseFloat(x);
const fx = (v, d = 0, u = '') => v == null || isNaN(v) ? '—' : (+v).toFixed(d) + u;
const sgn = v => (v > 0 ? '+' : '') + v;
const minOf = a => { a = a.filter(v => v != null && !isNaN(v)); return a.length ? Math.min(...a) : null; };
const maxOf = a => { a = a.filter(v => v != null && !isNaN(v)); return a.length ? Math.max(...a) : null; };
const pillUp = lv => lv ? pill(lv) : ''; // nothing to flag, nothing to show
const pill = (lv, t) => `<span class="pill l${lv}">${esc(t ?? LVN[lv])}</span>`;
const kv = (l, v) => `<div><b>${v}</b><span>${esc(l)}</span></div>`;
/* 4.4: every card folds to its title (and a one-line summary when it has one); tap the title to open or close it, remembered.
   Long explanation lines hide behind an (i) button. sum === null: a card that never folds (maps, alerts). */
let CC = null, CO = null; const ccSet = () => CC || (CC = new Set(store.get('cc') || [])), coSet = () => CO || (CO = new Set(store.get('co') || []));
/* Folded until you open them: the deep reads, and the threat grid on a day when all 10 hazards are green. */
let D_cur = null;
const DEFOLD = { 's-p48': () => { try { return predict().top === 0; } catch (e) { return false; } }, 's-wx': () => true, 's-sun': () => true, 's-learn': () => true, 's-threat': () => !!D_cur && D_cur.peak === 0 && !D_cur.metro.length, 's-ecm': () => true };
let GAUTO = false, GIDX = 0;
const isFold = k => ccSet().has(k) || (!coSet().has(k) && ((!!DEFOLD[k] && DEFOLD[k]()) || (GAUTO && GIDX > 1)));
const EXO = new Set(); const EXON = () => PREFS.ex === 'show';
const ckey = (t, id) => id || 'c-' + String(t).replace(/<[^>]*>/g, '').replace(/&\w+;/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const exMark = b => b.replace(/<p class="(mute sm|sm mute|ent)"([^>]*)>([\s\S]*?)<\/p>/g, (m, c, a, t) => t.replace(/<[^>]*>/g, '').length > 70 ? `<p class="${c} ex"${a}>${t}</p>` : m);
let GRPN = ''; // the group being drawn: a card named like its group drops its own title and fold
const card = (title, body, extra = '', id = '', sum = '') => {
  const same = !!GRPN && String(title).replace(/<[^>]*>/g, '').toLowerCase() === GRPN.toLowerCase();
  if (GRPN) GIDX++;
  const k = ckey(title, id), fold = sum !== null && !same, col = fold && isFold(k), b = exMark(body), hx = b !== body, sh = hx && (EXON() || EXO.has(k));
  const ex = hx && !EXON() && !col ? `<button class="exb${sh ? ' on' : ''}" data-act="ex" data-k="${esc(k)}" aria-label="${sh ? 'Hide' : 'Show'} explanations" aria-pressed="${sh}">?</button>` : '';
  return `<section class="card${fold ? ' cc' : ''}${col ? ' col' : ''}${sh ? ' exs' : ''}${same ? ' same' : ''}"${id ? ` id="${id}"` : ''}><h2${fold ? ` data-act="ctog" data-k="${esc(k)}" role="button" tabindex="0" aria-expanded="${!col}"` : ''}><span class="ht">${title}</span>${extra}${ex}${fold ? ico('ui-chev', 'cch') : ''}</h2>${col ? (sum ? `<p class="csum">${sum}</p>` : '') : b}</section>`;
};
const ccTog = k => { const c = ccSet(), o = coSet(); if (isFold(k)) { c.delete(k); o.add(k); } else { c.add(k); o.delete(k); } store.set('cc', [...c]); store.set('co', [...o]); };
const ago = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
const dleft = (a, b = Date.now()) => Math.ceil((new Date(a) - b) / 864e5);
const cd = t => { const d = dleft(t); return d > 1 ? `in ${d} days` : d === 1 ? 'tomorrow' : d === 0 ? 'today' : 'active'; };
const sentences = t => t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z(])/);
const sents = t => t.split(/\n\s*\n/).flatMap(p => sentences(p)).filter(Boolean);
const wmax = s => Math.max(0, ...((s || '').match(/\d+/g) || []).map(Number));
const CARD16 = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const cardinal = d => d == null ? '' : CARD16[Math.round(d / 22.5) % 16];
const short = (s, n) => (s = String(s || '')).length > n ? s.slice(0, n - 1) + '…' : s;
const OPEN = new Set();
const det = (k, sum, body, cls = '') => `<details data-k="${esc(k)}" class="${cls}"${OPEN.has(k) ? ' open' : ''}><summary>${sum}</summary>${body}</details>`;
const nat = (m, ...a) => { try { if (window.NativeNet && NativeNet[m]) return NativeNet[m](...a); } catch (e) {} return null; };
const DESK = !!(window.NativeNet && NativeNet.desktop); // the Windows app (desktop/src-tauri/shim.js stands in for Android)

/* ---------- geometry ---------- */
function inRing(pt, r) { let x = pt[0], y = pt[1], ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
function inGeom(pt, g) { if (!g) return false; if (g.type === 'GeometryCollection') return g.geometries.some(x => inGeom(pt, x)); const ps = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; return ps.some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h))); }
const at = (gj, pt = PT()) => ((gj && gj.features) || []).filter(f => inGeom(pt, f.geometry)).map(f => f.properties || {});

/* ---------- network: native bridge in the app, fetch() elsewhere ---------- */
const pend = {}; let rq = 0;
function get(url) { return isNM(url) ? nmGet('t', url) : get0(url); }
function get0(url) {
  return new Promise((res, rej) => {
    if (window.NativeNet) {
      const id = 'q' + (++rq);
      pend[id] = { res, rej, to: setTimeout(() => { if (pend[id]) { delete pend[id]; rej(new Error('timeout')); } }, 45000) };
      NativeNet.get(id, url);
    } else fetch(url).then(r => r.text().then(t => r.ok ? res(t) : rej(new Error('HTTP ' + r.status)))).catch(rej);
  });
}
/* 5.0.1: NOAA's model server (NOMADS) allows 120 requests a minute from one network and blocks whoever goes over. All of its
   requests share this queue: at most 58 a minute, so a phone and a PC on the same Wi-Fi both fit, with the HRRR and the map's forecast hours
   first and the background feeds held to 24. The same file asked for twice is downloaded once. */
const NMQ = [], NMC = new Map(), NMAX = 58, NMBG = 24; let NMS = null, nmT = 0, nmBusy = 0;
function isNM(u) { return u.startsWith('https://nomads.ncep.noaa.gov/'); }
const nmS = () => NMS || (NMS = Object.assign({ ts: [], until: 0, n: 0, f: 0 }, store.get('nm')));
const nmMsg = () => `NOAA's model server limits how much one network can download and has paused this one; trying again at ${tm(nmS().until)}`;
const nmPaused = () => Date.now() < nmS().until;
function nmBlock() { const S = nmS(); if (!nmPaused()) { S.n = Math.min(3, S.n + 1); S.until = Date.now() + S.n * 10 * 6e4; S.f = 0; } store.set('nm', S); return new Error(nmMsg()); }
/* A web page where data should be: NOAA's block page, a "not available yet" page, or something else. Never treat it as data. */
function nmCheck(kind, url, v) {
  let s = '';
  if (kind === 't') { if (!/^\s*</.test(v) || (url.includes('/cgi-bin/') && /\.grib2/.test(v))) return null; s = v.slice(0, 8000); }
  else { const u = new Uint8Array(v, 0, Math.min(8000, v.byteLength)); let i = 0; while (i < 20 && u[i] <= 32) i++; if (u.length && u[i] !== 60) return null; for (const c of u) s += String.fromCharCode(c); }
  if (/abusive user|been blocked|rate limit|too many requests/i.test(s)) return nmBlock();
  return new Error(!s || /not (yet )?(present|available|found)|future data/i.test(s) ? 'HTTP 404' : 'NOAA sent a web page instead of data');
}
function nmPump() {
  clearTimeout(nmT); const S = nmS(), now = Date.now();
  if (nmPaused()) { const e = new Error(nmMsg()); while (NMQ.length) NMQ.shift().rej(e); return; }
  S.ts = S.ts.filter(x => now - x[0] < 62e3 && x[0] <= now);
  let sent = false;
  while (NMQ.length && nmBusy < (S.n ? 1 : 8) && S.ts.length < NMAX) { // after a pause, one request at a time until one works
    let i = NMQ.findIndex(q => !q.bg); if (i < 0) { if (S.ts.filter(x => x[1]).length >= NMBG) break; i = 0; }
    const q = NMQ.splice(i, 1)[0]; S.ts.push([now, q.bg ? 1 : 0]); nmBusy++; sent = true;
    q.go().then(v => { const e = nmCheck(q.kind, q.url, v); if (e) throw e; S.n = 0; S.f = 0; q.res(v); })
      .catch(e => { const m = String(e && e.message); if (/^HTTP (302|429)/.test(m) || (/^HTTP 403/.test(m) && ++S.f >= 3)) e = nmBlock(); q.rej(e); })
      .then(() => { nmBusy--; nmPump(); });
  }
  if (sent) store.set('nm', S);
  if (NMQ.length) nmT = setTimeout(nmPump, 1000);
}
function nmGet(kind, url, range) {
  const now = Date.now(), key = kind + url + '|' + (range || ''), c = NMC.get(key); if (c) return c.p;
  for (const [k, x] of NMC) if (x.t && now - x.t > 18e4) NMC.delete(k);
  const bg = !/hrrr|gfs_0p25/.test(url), x = { t: 0 };
  x.p = new Promise((res, rej) => { NMQ.push({ kind, url, bg, res, rej, go: () => kind === 't' ? get0(url) : kind === 'b' ? getB0(url) : getBR0(url, range) }); });
  NMC.set(key, x); x.p.then(() => { if (bg) x.t = Date.now(); else NMC.delete(key); }, () => NMC.delete(key));
  nmPump(); return x.p;
}
let OKT = 0; // last time a NOAA server answered (any 2xx), for the Live / offline label
App.net = (id, code, body) => { const p = pend[id]; if (!p) return; delete pend[id]; clearTimeout(p.to); if (code >= 200 && code < 300) OKT = Date.now(); code >= 200 && code < 300 ? p.res(body) : p.rej(new Error(code < 0 ? String(body) : 'HTTP ' + code)); };
const getJ = (u, fb) => get(u).then(JSON.parse).catch(e => { if (fb !== undefined) return fb; throw e; });

/* ---------- parsers ---------- */
const dur = s => { const m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(s || '') || []; return (+m[1] || 0) * 24 + (+m[2] || 0) + (+m[3] || 0) / 60; };
const series = (o, cv) => ((o && o.values) || []).map(v => { const [a, b] = v.validTime.split('/'); return { t: Date.parse(a), h: dur(b), v: v.value == null ? null : cv(v.value) }; });
function slimGrid(j) { const p = j.properties; return { upd: p.updateTime, gust: series(p.windGust, kmh), app: series(p.apparentTemperature, c2f), qpf: series(p.quantitativePrecipitation, v => v / 25.4), snow: series(p.snowfallAmount, v => v / 25.4), ice: series(p.iceAccumulation, v => v / 25.4), thunder: series(p.probabilityOfThunder, v => v), pg50: series(p.potentialOf50mphWindGusts, v => v), pg60: series(p.potentialOf60mphWindGusts, v => v), pop: series(p.probabilityOfPrecipitation, v => v), rh: series(p.relativeHumidity, v => v), T: series(p.temperature, c2f), wx: series(p.weather, w => (Array.isArray(w) ? w : []).filter(x => x && x.weather).map(x => `${x.weather}|${x.coverage || ''}|${(x.attributes || []).join(',')}`).join(';')) }; }
const sumWin = (s, a, b) => s.reduce((t, x) => { const e = x.t + x.h * 36e5, ov = Math.max(0, Math.min(e, b) - Math.max(x.t, a)); return t + (x.v || 0) * ov / (x.h * 36e5 || 1); }, 0);
const maxWin = (s, a, b) => s.reduce((m, x) => (x.t + x.h * 36e5 > a && x.t < b && x.v != null) ? Math.max(m, x.v) : m, 0);
const spcT = s => s ? Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)) : null;
function probAt(gj) { let p = 0, sig = null; for (const x of at(gj)) { const l = String(x.LABEL || ''), v = parseFloat(l); if (!isNaN(v)) p = Math.max(p, v < 1 ? v * 100 : v); else if (/SIGN|CIG/.test(l)) sig = l; } return { p: Math.round(p), sig }; }
function catAt(gj) { let b = -1; for (const x of at(gj)) b = Math.max(b, CATS.indexOf(String(x.LABEL))); return b < 0 ? null : CATS[b]; }
const spcMeta = gj => { const p = ((gj && gj.features) || [])[0]?.properties || {}; return { issue: spcT(p.ISSUE), valid: spcT(p.VALID), expire: spcT(p.EXPIRE) }; };
async function jSPC() {
  const ks = ['day1otlk_cat','day1otlk_torn','day1otlk_wind','day1otlk_hail','day2otlk_cat','day2otlk_torn','day2otlk_wind','day2otlk_hail','day3otlk_cat','day3otlk_prob'];
  const r = await Promise.all(ks.map(k => getJ(SPC + 'outlook/' + k + '.lyr.geojson', null)));
  if (!r[0] && !r[4]) throw new Error('SPC unreachable');
  /* One missing file would read as "0% risk": try it again, and keep the last full set if it still fails */
  for (let i = 0; i < ks.length; i++) if (!r[i]) r[i] = await getJ(SPC + 'outlook/' + ks[i] + '.lyr.geojson', null);
  if (r.some(x => !x)) throw new Error('part of the SPC outlook did not load');
  const day = (c, t, w, h) => Object.assign({ cat: catAt(c), torn: t && probAt(t), wind: w && probAt(w), hail: h && probAt(h) }, spcMeta(c));
  const out = [day(r[0], r[1], r[2], r[3]), day(r[4], r[5], r[6], r[7]), Object.assign({ cat: catAt(r[8]), any: r[9] && probAt(r[9]) }, spcMeta(r[8]))], now = Date.now(), v = out[0].valid;
  /* SPC posts the new day's outlook about 11:45 PM, but it only starts at 6 AM (12Z). Until then the storms outside belong to the
     evening outlook (01Z), which moves to SPC's archive. It is kept here as a fourth entry so tonight never reads as "no risk". */
  if (v && now < v) {
    const old = ST.spc.d || [], on = d => d && d.valid <= now && d.expire > now, d8 = new Date(v).toISOString().slice(0, 10).replace(/-/g, ''), a = `${SPC}outlook/archive/${d8.slice(0, 4)}/day1otlk_${d8}_0100_`;
    let n = on(old[3]) ? old[3] : null;
    if (!n) { const q = await Promise.all(['cat', 'torn', 'wind', 'hail'].map(k => getJ(`${a}${k}.nolyr.geojson`, null).catch(() => null))); if (q.every(x => x && x.features)) n = day(...q); }
    if (!on(n)) n = on(old[0]) ? old[0] : null;
    if (n) out[3] = Object.assign({ u: a }, n);
  }
  return out;
}
/* The SPC outlook in effect overnight, before the new day's outlook starts */
const spcNight = () => { const d = ST.spc.d && ST.spc.d[3], n = Date.now(); return d && d.valid <= n && d.expire > n ? d : null; };
async function jFire() {
  const r = await Promise.all(['day1fw_windrh','day1fw_dryt','day2fw_windrh','day2fw_dryt'].map(k => getJ(SPC + 'fire_wx/' + k + '.lyr.geojson', null)));
  if (!r[0]) throw new Error('SPC fire unreachable');
  const L = gj => at(gj).map(p => String(p.LABEL || p.LABEL2 || ''));
  return { d1: [...L(r[0]), ...L(r[1])], d2: [...L(r[2]), ...L(r[3])] };
}
const fireLv = ls => ls.includes('EXTM') ? 3 : (ls.includes('CRIT') || ls.includes('SDRT')) ? 2 : ls.length ? 1 : 0;
async function jERO() {
  const r = await Promise.all([1, 2, 3].map(d => getJ('https://www.wpc.ncep.noaa.gov/exper/eromap/geojson/Day' + d + '_Latest.geojson', null)));
  if (!r.some(Boolean)) throw new Error('WPC unreachable');
  return r.map(gj => { if (!gj) return null; let b = -1; for (const p of at(gj)) b = Math.max(b, EROS.indexOf(String(p.OUTLOOK || '').split(' ')[0])); const f = gj.features?.[0]?.properties || {}; return { cat: b < 0 ? null : EROS[b], valid: f.VALID_TIME || '', issued: f.ISSUE_TIME || '' }; });
}
function parseMD(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  return [...doc.querySelectorAll('item')].map(it => {
    const q = s => it.querySelector(s)?.textContent || '';
    const txt = q('description').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const grab = re => ((re.exec(txt) || [])[1] || '').replace(/\s+/g, ' ').trim();
    const nums = grab(/LAT\.\.\.LON\s+([\d\s]+)/).split(' ').filter(Boolean), ring = [];
    for (const n of nums) { if (n.length !== 8) continue; const la = +n.slice(0, 4) / 100; let lo = +n.slice(4) / 100; if (lo < 50) lo += 100; ring.push([-lo, la]); }
    const area = grab(/Areas affected\.\.\.([\s\S]*?)\n\s*\n/i), metro = ring.length > 2 && inRing(PT(), ring), L = LX(), near = !!L && ring.some(([lo, la]) => miles(L.lat, L.lon, la, lo) <= 150);
    return { title: q('title'), link: q('link'), area, metro, ring, ok: metro || near, conc: grab(/Concerning\.\.\.([\s\S]*?)\n\s*\n/i), prob: grab(/Probability of Watch Issuance\.\.\.(\d+)/i), sum: grab(/SUMMARY\.\.\.([\s\S]*?)\n\s*\n/i), valid: grab(/Valid\s+(\d{6}Z\s*-\s*\d{6}Z)/i), txt: txt.trim() };
  });
}
async function jSWPC() {
  const [sc, kp, f3, o27, kfj] = await Promise.all([getJ('https://services.swpc.noaa.gov/products/noaa-scales.json'), getJ('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', []), get('https://services.swpc.noaa.gov/text/3-day-forecast.txt').catch(() => ''), get('https://services.swpc.noaa.gov/text/27-day-outlook.txt').catch(() => ''), getJ('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json', []).catch(() => [])]);
  const kf = (Array.isArray(kfj) ? kfj : []).map(r => Array.isArray(r) ? { time_tag: r[0], kp: r[1], observed: r[2] } : r).filter(r => r && r.time_tag && r.time_tag !== 'time_tag').map(r => ({ t: Date.parse(String(r.time_tag).replace(' ', 'T') + (/Z$/.test(r.time_tag) ? '' : 'Z')), kp: +r.kp, pred: r.observed === 'predicted' })).filter(r => !isNaN(r.t) && !isNaN(r.kp));
  let rows = Array.isArray(kp) ? kp : []; if (Array.isArray(rows[0])) rows = rows.slice(1).map(r => ({ time_tag: r[0], Kp: +r[1] }));
  const last = rows[rows.length - 1] || {}, flat = f3.replace(/\s+/g, ' ');
  const mx = /greatest expected 3 hr Kp for (.+?) is ([\d.]+)/i.exec(flat), rat = /Rationale:\s*(.+?)(?=\s[B-C]\.\s|$)/.exec(flat);
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], k3 = {}, k27 = {}, kpObs = {};
  // "NOAA Kp index breakdown Dec 08-Dec 10 2026": the highest 3-hour Kp each day
  const kb = f3.split('NOAA Kp index breakdown')[1];
  if (kb) { const ls = kb.split('\n'), yr = +((/(\d{4})/.exec(ls[0]) || [])[1]) || new Date().getUTCFullYear(), hd = ls.find(l => /^\s+[A-Z][a-z]{2} \d\d\s+[A-Z][a-z]{2} \d\d/.test(l)); if (hd) { const ds = [...hd.matchAll(/([A-Z][a-z]{2}) (\d\d)/g)].map(m => { const mi = MO.indexOf(m[1]), y = mi < new Date().getUTCMonth() - 6 ? yr + 1 : yr; return `${y}-${p2(mi + 1)}-${m[2]}`; }); for (const l of ls.filter(l => /^\d\d-\d\dUT/.test(l))) (l.slice(7).match(/\d+\.\d+/g) || []).forEach((v, i) => { if (ds[i]) k3[ds[i]] = Math.max(k3[ds[i]] || 0, +v); }); } }
  for (const m of o27.matchAll(/^(\d{4}) ([A-Z][a-z]{2}) (\d\d)\s+\d+\s+\d+\s+(\d+)\s*$/gm)) k27[`${m[1]}-${p2(MO.indexOf(m[2]) + 1)}-${m[3]}`] = +m[4];
  for (const r of rows) { const t = Date.parse(String(r.time_tag).replace(' ', 'T') + (/Z$/.test(r.time_tag) ? '' : 'Z')); if (!isNaN(t) && r.Kp != null) { const k = new Date(t).toISOString().slice(0, 10); kpObs[k] = Math.max(kpObs[k] || 0, +r.Kp); } }
  return { sc, kp: last.Kp, kpT: last.time_tag, kpMax: mx ? +mx[2] : null, kpRange: mx ? mx[1] : '', rat: rat ? rat[1] : '', k3, k27, kpObs, kf };
}
const PC = {};
async function products(type, loc, n) {
  const l = await getJ(`${NWS}/products/types/${type}/locations/${loc}`), out = [];
  for (const x of (l['@graph'] || []).slice(0, n)) {
    if (!PC[x.id]) { try { PC[x.id] = (await getJ(`${NWS}/products/${x.id}`)).productText; } catch (e) { continue; } }
    out.push({ id: x.id, t: x.issuanceTime, text: PC[x.id] });
  }
  if (!out.length) throw new Error('no ' + type + ' products');
  return out;
}
function parseCLI(t) {
  const T = t.replace(/\r/g, ''), o = {};
  const sec = (a, b) => { const i = T.indexOf(a); if (i < 0) return ''; const j = T.indexOf(b, i + a.length); return T.slice(i, j < 0 ? undefined : j); };
  const row = (blk, lab) => { const r = blk.split('\n').find(l => new RegExp('^\\s*' + lab + '\\b').test(l)); return r ? r.replace(new RegExp('^\\s*' + lab), '').replace(/\b\d{3,4}\s+[AP]M\b/, '').trim().split(/\s+/) : null; };
  o.date = (/CLIMATE SUMMARY FOR ([A-Z]+ \d+ \d{4})/.exec(T) || [])[1] || '';
  o.label = /VALID TODAY AS OF/i.test(T) ? 'Today' : 'Yesterday';
  const tb = sec('TEMPERATURE (F)', 'PRECIPITATION'), mx = row(tb, 'MAXIMUM'), mn = row(tb, 'MINIMUM');
  if (mx) o.max = { v: num(mx[0]), n: num(mx[3]), d: num(mx[4]) };
  if (mn) o.min = { v: num(mn[0]), n: num(mn[3]), d: num(mn[4]) };
  const pb = sec('PRECIPITATION (IN)', 'SNOWFALL'), py = row(pb, '(?:YESTERDAY|TODAY)'), pm = row(pb, 'MONTH TO DATE'), pj = row(pb, 'SINCE JAN 1');
  if (py) o.py = { v: num(py[0]), n: num(py[3]), d: num(py[4]) };
  if (pm) o.pm = { v: num(pm[0]), n: num(pm[1]), d: num(pm[2]) };
  if (pj) o.pj = { v: num(pj[0]), n: num(pj[1]), d: num(pj[2]) };
  const nm = /NORMALS FOR (TODAY|TOMORROW)[\s\S]*?MAXIMUM TEMPERATURE \(F\)\s+(-?\d+)[\s\S]*?MINIMUM TEMPERATURE \(F\)\s+(-?\d+)/.exec(T);
  if (nm) { o.nfor = nm[1]; o.nmax = +nm[2]; o.nmin = +nm[3]; }
  o.sun = [...T.matchAll(/([A-Z]+\s+\d+\s+\d{4})\.+SUNRISE\s+(\d{3,4})\s+([AP]M)\s+\w+\s+SUNSET\s+(\d{3,4})\s+([AP]M)/g)].map(m => ({ d: m[1].replace(/\s+/g, ' '), rise: m[2].replace(/(\d+)(\d\d)$/, '$1:$2') + ' ' + m[3], set: m[4].replace(/(\d+)(\d\d)$/, '$1:$2') + ' ' + m[5] }));
  return o;
}
function parseCPC(h) {
  const t = h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const i = t.indexOf('Prognostic Discussion for 6'); let body = i < 0 ? t : t.slice(i);
  const stop = body.search(/The notation for the categorical|\nForecaster:/); if (stop > 0) body = body.slice(0, stop);
  const valid = [...t.matchAll(/Valid:\s*([A-Za-z]{3} \d+ - [^()]+?)\s*\((6-10|8-14) Day Outlook\)/g)].map(m => [m[2], m[1].trim()]);
  const cut = body.indexOf('8-14 Day Outlook for'), parts = cut > 0 ? [body.slice(0, cut), body.slice(cut)] : [body, ''];
  const P = s => s.split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p.length > 60 && !/^Prognostic Discussion/.test(p));
  const sect = s => { const ps = P(s), f = re => ps.find(p => re.test(p)) || ''; return { syn: ps[0] || '', temp: f(/temperature/i), prec: f(/precipitation/i), blend: f(/height blend/i), conf: f(/Forecast Confidence/i) }; };
  const d6 = sect(parts[0]), d8 = sect(parts[1]);
  return { valid, d6, d8, paras: [...P(parts[0]), ...P(parts[1])], issued: (/(\d{1,2}:\d{2} [AP]M [A-Z]{3} \w{3} \w+ \d{1,2} \d{4})/.exec(body) || [])[1] || '' };
}
/* NWS daily climate report (CLI) from the nearest station that has one */
async function jCLI() {
  const P = GRID();
  if (P.cli == null) {
    P.cli = '';
    // Daily climate reports come from the bigger airports: check the nearest ones, then farther out (once per location).
    let cand = P.stns;
    if (P.stu) { const w = await getJ(P.stu + '?limit=30', null); if (w && w.features) cand = w.features.map(f => [f.properties.stationIdentifier, f.properties.name]); }
    let tries = 0;
    for (const [id, n] of cand) { const c = id.replace(/^K/, ''); if (!/^K[A-Z0-9]{3}$/.test(id) || tries >= 12) continue; tries++; const l = await getJ(`${NWS}/products/types/CLI/locations/${c}`, null); if (l && (l['@graph'] || []).length) { P.cli = c; P.cliN = n; break; } }
    savePrefs();
  }
  if (!P.cli) throw new Error('no NWS climate report within reach of this spot');
  const a = await products('CLI', P.cli, 1);
  return Object.assign(parseCLI(a[0].text), { t: a[0].t, where: P.cliN || P.cli });
}
const cliName = () => (ST.cli.d && ST.cli.d.where) || 'nearest station';
const keyMsgs = t => { const m = /\.KEY MESSAGES\.\.\.([\s\S]*?)&&/.exec(t || ''); return m ? m[1].split(/\n\s*-\s+/).slice(1).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean) : []; };

/* ---------- SPC storm reports and watches ---------- */
function parseLSR(csv, base0) {
  const out = [], now = new Date(), base = base0 != null ? new Date(base0) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12));
  if (base0 == null && now.getUTCHours() < 12) base.setUTCDate(base.getUTCDate() - 1);
  let type = null;
  for (const line of csv.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^Time,/.test(line)) { type = /F_Scale/.test(line) ? 'Tornado' : /Speed/.test(line) ? 'Wind' : 'Hail'; continue; }
    const f = line.split(','); if (f.length < 7 || !type || !/^\d{3,4}$/.test(f[0])) continue;
    const hh = +f[0].padStart(4, '0').slice(0, 2), mm = +f[0].padStart(4, '0').slice(2), tt = new Date(base);
    tt.setUTCHours(hh, mm, 0, 0); if (hh < 12) tt.setUTCDate(tt.getUTCDate() + 1);
    out.push({ type, mag: f[1], loc: f[2], county: f[3], st: f[4], lat: +f[5], lon: +f[6], note: f.slice(7).join(',').replace(/\s*\([A-Z]{3}\)\s*$/, ''), t: +tt });
  }
  return out;
}
const lsrMag = r => r.type === 'Hail' ? (+r.mag ? (+r.mag / 100).toFixed(2) + ' in' : '') : r.mag === 'UNK' ? '' : r.type === 'Wind' ? spU(+r.mag) : r.mag;
function reportsNear() {
  const P = myPlaces();
  return (ST.lsr.d || []).map(r => { let d = 1e9, near = ''; P.forEach(l => { const m = miles(l[2], l[3], r.lat, r.lon); if (m < d) { d = m; near = l[1]; } }); return Object.assign({ d, near }, r); }).filter(r => r.d <= 75).sort((a, b) => b.t - a.t);
}
let lastWN = '';
const wnum = p => { for (const v of [].concat((p.parameters || {}).VTEC || [])) { const m = /\.KWNS\.(?:TO|SV)\.A\.(\d{4})\./.exec(v); if (m) return m[1]; } return null; };
const watchNums = () => [...new Set(alertsAll().filter(p => /Watch/.test(p.event)).map(wnum).filter(Boolean))].sort();
function parseWW(h, n) {
  const t = h.replace(/\(<(\d)/g, '(&lt;$1').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
  const flat = t.replace(/\s+/g, ' ');
  const probs = [...flat.matchAll(/Probability of (.+?) (Very Low|Low|Mod|High) \(([^)]+)\)/g)].map(m => [m[1].trim(), m[2], m[3].trim()]);
  const th = /Primary threats include\.\.\.([\s\S]*?)\n\s*\n/i.exec(t), sum = (/SUMMARY\.\.\.([\s\S]*?)\n\s*\n/.exec(t) || [])[1];
  return { n: +n, type: /Tornado Watch Number/i.test(t) ? 'Tornado Watch' : 'Severe Thunderstorm Watch', probs, threats: th ? th[1].split('\n').map(s => s.trim()).filter(Boolean) : [], sum: sum ? sum.replace(/\s+/g, ' ').trim() : '', pds: /PARTICULARLY DANGEROUS SITUATION/i.test(t) };
}
async function jWatch() { const out = {}; for (const n of watchNums()) { try { out[n] = parseWW(await get(SPC + 'watch/ww' + n + '.html'), n); } catch (e) {} } return out; }
function watchBox(p) {
  const w = ST.ww.d && ST.ww.d[wnum(p)]; if (!w) return '';
  return `<div class="wbox"><p><b>SPC ${esc(w.type)} #${w.n}</b>${w.pds ? ' <span class="pill l4">PDS</span>' : ''}</p>${w.threats.length ? `<ul class="b sm">${w.threats.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${w.probs.length ? `<div class="scroll"><table class="sm"><tr><th>SPC odds inside the watch</th><th class="r">Chance</th></tr>${w.probs.map(([d, c, pc]) => `<tr><td>${esc(d.charAt(0).toUpperCase() + d.slice(1))}</td><td class="r"><b class="c${({ 'Very Low': 0, Low: 1, Mod: 2, High: 3 })[c]}">${esc(c)} (${esc(pc)})</b></td></tr>`).join('')}</table></div>` : ''}${w.sum ? det('ws' + w.n, 'SPC summary', `<p class="sm">${esc(w.sum)}</p>`) : ''}</div>`;
}

/* ---------- warning tracker ---------- */
function motion(p) {
  const s = [].concat((p.parameters || {}).eventMotionDescription || [])[0]; if (!s) return null;
  const m = /^([^.]+)\.\.\.[^.]*\.\.\.(\d+)DEG\.\.\.(\d+)KT\.\.\.(.+)$/.exec(String(s).trim()); if (!m) return null;
  const pts = m[4].trim().split(/\s+/).map(x => x.split(',').map(Number)).filter(a => a.length === 2 && !isNaN(a[0]) && !isNaN(a[1]));
  return pts.length ? { t: Date.parse(m[1]), from: +m[2], mph: Math.round(+m[3] * 1.15078), pts } : null;
}
function track(p) {
  const m = motion(p); if (!m) return null;
  const now = Date.now(), hrs = Math.min(1, Math.max(0, (now - m.t) / 36e5)), to = ((m.from + 180) % 360) * Math.PI / 180, ux = Math.sin(to), uy = Math.cos(to);
  const res = myPlaces().map(l => {
    const k = Math.cos(l[2] * Math.PI / 180);
    const rs = m.pts.map(([la, lo]) => { const sx = (lo - l[3]) * k * 69.1 + ux * m.mph * hrs, sy = (la - l[2]) * 69.1 + uy * m.mph * hrs; return { dist: Math.hypot(sx, sy), along: -(sx * ux + sy * uy), cross: Math.abs(sx * uy - sy * ux), bearing: (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360 }; });
    const hits = rs.filter(r => r.along > 0 && r.cross <= 8).sort((a, b) => a.along - b.along), b = hits[0] || rs.sort((a, c) => a.dist - c.dist)[0];
    const ok = hits[0] && m.mph > 0;
    return { n: l[1], dist: Math.round(b.dist), dir: cardinal(b.bearing), eta: ok ? now + b.along / m.mph * 36e5 : null, etaLo: ok ? now + b.along / (m.mph * 1.2) * 36e5 : null, etaHi: ok ? now + b.along / (m.mph * 0.8) * 36e5 : null, away: !hits[0] && b.along <= 0, pass: Math.round(b.cross) };
  });
  return { m, to: cardinal((m.from + 180) % 360), res };
}
const hz = p => { const x = p.parameters || {}, a = []; if (x.tornadoDetection) a.push('Tornado ' + String(x.tornadoDetection).toLowerCase()); if (x.maxHailSize) a.push(`hail to ${x.maxHailSize} in`); if (x.maxWindGust) a.push(`wind to ${spU(parseFloat(String(x.maxWindGust)))}`); if (x.tornadoDamageThreat) a.push(`damage threat ${String(x.tornadoDamageThreat).toLowerCase()}`); return a.length ? `<p class="sm mute">${esc(a.join(' · '))}</p>` : ''; };
const etaTxt = r => r.eta ? `<b class="c3">could reach ${esc(r.n)} ~${tm(r.eta)} (in ${Math.max(0, Math.round((r.eta - Date.now()) / 60000))} min)</b> <span class="mute">likely ${tm(r.etaLo)}–${tm(r.etaHi)}</span>` : r.away ? 'moving away' : `passes about ${r.pass} mi away`;
/* Warning tracker: storm motion and arrival times for warnings here or within 60 miles */
const trackList = D => (D.al || []).filter(p => /Tornado Warning|Tornado Emergency|Severe Thunderstorm Warning|Extreme Wind Warning/i.test(p.event)).map(p => ({ p, tr: track(p) })).filter(x => x.p.cov.length || (x.tr && x.tr.res.some(r => r.dist <= 60)));
const trackEta = tr => tr ? `<p class="sm">Storm moving ${tr.to} at ${spU(tr.m.mph)}</p><ul class="b sm">${tr.res.map(r => `<li><b>${esc(r.n)}</b>: storm ${r.dist} mi ${r.dir} · ${etaTxt(r)}</li>`).join('')}</ul>` : '';
const trackLines = ({ p, tr }) => trackEta(tr) + hz(p);
const TRKNOTE = `<p class="mute sm">Arrival times extend the storm's NWS-reported motion in a straight line; the "likely" range allows 20% faster or slower. Storms turn and speed up, so act on the warning itself.</p>`;
function trackerCard(D) {
  const W = trackList(D); if (!W.length) return '';
  return `<section class="card trk"><h2>Warning tracker</h2>${W.map(x => `<div class="tw"><div class="tr">${pill(x.p.lv, x.p.event)}${x.p.cov.length ? `<span class="tag hot">Covers ${esc(x.p.cov.join(', '))}</span>` : ''}<span class="sm mute">until ${tm(x.p.ends || x.p.expires)}</span></div>${trackLines(x)}</div>`).join('')}${TRKNOTE}</section>`;
}

/* ---------- station readings ---------- */
const val = x => x && x.value != null ? x.value : null;
const OBSK = ['temperature', 'dewpoint', 'relativeHumidity', 'windDirection', 'windSpeed', 'windGust', 'barometricPressure', 'visibility', 'heatIndex', 'windChill'];
function slimObs(p) { if (!p) return null; const o = { timestamp: p.timestamp, station: p.station, textDescription: p.textDescription, rawMessage: p.rawMessage || '', clouds: (p.cloudLayers || []).map(c => [c.amount, val(c.base)]) }; OBSK.forEach(k => { o[k] = { value: val(p[k]) }; }); return o; }
const slimHourly = j => ({ properties: { updateTime: j.properties.updateTime, periods: j.properties.periods.map(p => ({ startTime: p.startTime, isDaytime: p.isDaytime, temperature: p.temperature, probabilityOfPrecipitation: p.probabilityOfPrecipitation, dewpoint: p.dewpoint, relativeHumidity: p.relativeHumidity, windSpeed: p.windSpeed, windDirection: p.windDirection, shortForecast: p.shortForecast })) } });
/* Temperature and dewpoint (deg C) from a METAR: T-group remark first, then the main group. */
function metarTD(raw) {
  const g = /\sT([01])(\d{3})([01])(\d{3})\b/.exec(raw || '');
  if (g) return [(g[1] === '1' ? -1 : 1) * g[2] / 10, (g[3] === '1' ? -1 : 1) * g[4] / 10];
  const m = /\s(M?\d{2})\/(M?\d{2})\s/.exec(' ' + (raw || '') + ' ');
  return m ? [+m[1].replace('M', '-'), +m[2].replace('M', '-')] : null;
}
async function jObsX() {
  const latest = ST.obs.d; if (!latest) throw new Error('waiting for observations');
  const L = LX(), S = STNS(), near = L && S.length ? S.reduce((a, b) => miles(L.lat, L.lon, b[2], b[3]) < miles(L.lat, L.lon, a[2], a[3]) ? b : a)[0] : null;
  const need = S.filter((s, i) => latest[i] && (s[0] === near || val(latest[i].dewpoint) == null || val(latest[i].relativeHumidity) == null || val(latest[i].temperature) == null));
  const out = {}, since = new Date(Date.now() - 3.6 * 36e5).toISOString().replace(/\.\d+Z$/, 'Z');
  // The nearest station also gets its last 3.5 hours (for the pressure trend); others only what fills gaps.
  await Promise.all(need.map(([id]) => getJ(id === near ? `${NWS}/stations/${id}/observations?start=${since}&limit=60` : `${NWS}/stations/${id}/observations?limit=14`, null).then(j => { if (j) out[id] = (j.features || []).map(f => { const p = f.properties; return { t: p.timestamp, T: val(p.temperature), dp: val(p.dewpoint), rh: val(p.relativeHumidity), p: val(p.barometricPressure), raw: p.rawMessage || '' }; }); })));
  return out;
}
/* Latest reading, with blanks filled from the station's own reports in the last 3 hours. */
function mergeObs(o, hist) {
  const m = Object.assign({}, o), fill = {}, t0 = Date.parse(o.timestamp), set = (k, v, t) => { m[k] = { value: v }; fill[k] = t; };
  const own = metarTD(o.rawMessage);
  if (own) { if (val(m.temperature) == null) set('temperature', own[0], o.timestamp); if (val(m.dewpoint) == null) set('dewpoint', own[1], o.timestamp); }
  for (const h of hist || []) {
    if (t0 - Date.parse(h.t) > 3 * 36e5) break;
    const td = h.raw ? metarTD(h.raw) : null, dp = h.dp != null ? h.dp : td && td[1];
    if (val(m.dewpoint) == null && dp != null) set('dewpoint', dp, h.t);
    if (val(m.temperature) == null && (h.T != null || td)) set('temperature', h.T != null ? h.T : td[0], h.t);
    if (val(m.relativeHumidity) == null && h.rh != null) set('relativeHumidity', h.rh, h.t);
    if (val(m.barometricPressure) == null && h.p != null) set('barometricPressure', h.p, h.t);
  }
  const T = val(m.temperature), Td = val(m.dewpoint);
  if (val(m.relativeHumidity) == null && T != null && Td != null) set('relativeHumidity', Math.min(100, 100 * Math.exp(17.625 * Td / (243.04 + Td)) / Math.exp(17.625 * T / (243.04 + T))), fill.dewpoint || o.timestamp);
  m._fill = fill; return m;
}
function stationObs() {
  const L = LX(), S = STNS(); if (!L) return [];
  return (ST.obs.d || []).map((o, i) => o && S[i] && Object.assign(mergeObs(o, ST.obsx.d && ST.obsx.d[S[i][0]]), { _id: S[i][0], _n: S[i][1], _mi: miles(L.lat, L.lon, S[i][2], S[i][3]) })).filter(Boolean).sort((a, b) => a._mi - b._mi);
}

/* Pressure trend over about 3 hours at the station shown (NWS reports): rising, steady or falling. */
function presTrend(o) {
  const h = o && ST.obsx.d && ST.obsx.d[o._id], p1 = o && val(o.barometricPressure); if (!h || !p1) return null;
  const t1 = Date.parse(o.timestamp), old = h.filter(x => x.p != null && t1 - Date.parse(x.t) >= 2.5 * 36e5 && t1 - Date.parse(x.t) <= 3.6 * 36e5).sort((a, b) => Math.abs(3 * 36e5 - (t1 - Date.parse(a.t))) - Math.abs(3 * 36e5 - (t1 - Date.parse(b.t))))[0];
  if (!old) return null;
  const d = (p1 - old.p) / 100; // hPa over ~3 h
  return d >= 2 ? { a: '⇈', w: 'rising fast', d } : d >= 0.7 ? { a: '↑', w: 'rising', d } : d <= -2 ? { a: '⇊', w: 'falling fast', d } : d <= -0.7 ? { a: '↓', w: 'falling', d } : { a: '→', w: 'steady', d };
}
/* Lowest broken or overcast layer (or vertical visibility) in feet; null means no ceiling; undefined means unknown. */
function ceilingFt(o) {
  if (!o) return undefined;
  const L = (o.clouds || []).filter(c => c[1] != null);
  if (L.length) { const c = L.filter(c => /BKN|OVC|VV/.test(c[0])).map(c => c[1] * 3.28084); return c.length ? Math.round(Math.min(...c) / 100) * 100 : null; }
  const m = [...(' ' + (o.rawMessage || '') + ' ').matchAll(/\s(BKN|OVC|VV)(\d{3})/g)].map(x => +x[2] * 100);
  if (m.length) return Math.min(...m);
  return /\s(CLR|SKC|FEW\d{3}|SCT\d{3}|NSC|NCD)\s/.test(' ' + (o.rawMessage || '') + ' ') ? null : undefined;
}

/* ---------- jobs and scheduler ---------- */
const JOBS = [
  { k: 'alerts', e: 60, n: 'NWS alerts for your location', run: () => { const L = LX(); if (!L) throw new Error('no location yet'); return getJ(`${NWS}/alerts/active?point=${L.lat.toFixed(4)},${L.lon.toFixed(4)}`); } },
  { k: 'obs', e: 300, n: 'NWS nearby observations', run: async () => { if (!STNS().length) throw new Error('no stations near here'); const r = await Promise.all(STNS().map(([id]) => getJ(`${NWS}/stations/${id}/observations/latest`, null).then(j => j && slimObs(j.properties)))); if (!r.some(Boolean)) throw new Error('no observations'); return r; } },
  { k: 'obsx', e: 900, n: 'NWS hourly station reports', run: jObsX },
  { k: 'fcst', e: 900, n: 'NWS 7-day forecast', run: () => getJ(GRID().fc) },
  { k: 'hourly', e: 900, n: 'NWS hourly forecast', run: () => getJ(GRID().hr).then(slimHourly) },
  { k: 'grid', e: 1800, n: 'NWS forecast grid', run: () => get(GRID().grid).then(t => slimGrid(JSON.parse(t))) },
  { k: 'spc', e: 900, n: 'SPC convective outlooks', run: jSPC },
  { k: 'md', e: 300, n: 'SPC mesoscale discussions', run: () => get(SPC + 'spcmdrss.xml').then(parseMD) },
  { k: 'fire', e: 1800, n: 'SPC fire outlooks', run: jFire },
  { k: 'ero', e: 1800, n: 'WPC excessive rainfall', run: jERO },
  { k: 'swpc', e: 900, n: 'NOAA SWPC', run: jSWPC },
  { k: 'afd', e: 900, n: 'NWS forecast discussions', run: () => products('AFD', GRID().office, 6) },
  { k: 'cli', e: 1800, n: 'NWS climate report', run: jCLI },
  { k: 'wpc', e: 1800, n: 'WPC discussions', run: async () => { const r = []; for (const l of ['EPD', 'SPD']) { try { r.push(...(await products('PMD', l, 1)).map(p => Object.assign(p, { src: l === 'EPD' ? 'WPC Extended' : 'WPC Short Range' }))); } catch (e) {} } if (!r.length) throw new Error('WPC unavailable'); return r; } },
  { k: 'lsr', e: 300, n: 'SPC storm reports', run: () => get('https://www.spc.noaa.gov/climo/reports/today.csv').then(parseLSR) },
  { k: 'ww', e: 600, n: 'SPC watch details', run: jWatch },
  { k: 'uv', e: 10800, n: 'NOAA/EPA UV index', run: () => get('https://www.cpc.ncep.noaa.gov/products/stratosphere/uv_index/bulletin.txt').then(parseUV) },
  { k: 'quake', e: 900, n: 'Earthquakes (USGS)', run: jQuake, skip: () => !LX() || document.visibilityState === 'hidden' },
  { k: 'cpcl', e: 21600, n: 'CPC monthly and seasonal outlooks, ENSO', run: jCPCL, skip: () => tab !== 'more' || !LX() },
  { k: 'cpc', e: 3600, n: 'CPC 6–10/8–14 day', run: () => get('https://www.cpc.ncep.noaa.gov/products/predictions/610day/fxus06.html').then(parseCPC) },
  { k: 'spc48', e: 10800, n: 'SPC day 4–8 outlook', run: jSPC48 },
  { k: 'hrrr', e: 900, n: 'NOAA HRRR model', run: jHRRR, skip: () => !(tab === 'euro' || prStormy()) || (PREFS.wifiOnly && nat('metered') === true && !(tab === 'radar' && PREFS.rmode === 'future')) },
  { k: 'ps', e: 120, n: 'NOAA ProbSevere storm odds', run: jPS, skip: () => !(tab === 'euro' || tab === 'radar') || document.visibilityState === 'hidden' || (!prStormy(0, 6) && !!ST.ps.at && Date.now() - ST.ps.at < 15 * 6e4) },
  { k: 'rot', e: 120, n: 'NOAA radar rotation (MRMS)', run: jRot, skip: () => !mapOpen() || !mlOn('rot') || !rotWanted() || (nat('metered') === true && Date.now() - (ST.rot.at || 0) < 290e3) },
  { k: 'verify', e: 3600, n: 'Storm Forecast check', run: jVerify, skip: () => !lrnTodo() },
  { k: 'lsry', e: 3600, n: 'SPC storm reports, yesterday', run: () => get('https://www.spc.noaa.gov/climo/reports/yesterday.csv').then(t => parseLSR(t).map(r => Object.assign(r, { t: r.t - 864e5 }))), skip: () => freshFor('lsry', 3600e3) },
  { k: 'rec', e: 21600, n: 'NOAA climate records (ACIS)', run: jRec, skip: () => freshFor('rec', 6 * 36e5) && ST.rec.d.day === ymd(Date.now()) },
  { k: 'wint', e: 1800, n: 'WPC winter outlooks', run: jWint },
  { k: 'aqf', e: 3600, n: 'NOAA smoke and air quality forecast', run: jAQF, skip: () => freshFor('aqf', 3600e3) },
  { k: 'drought', e: 86400, n: 'U.S. Drought Monitor', run: jDrought, skip: () => freshFor('drought', 3 * 864e5) },
  { k: 'nwr', e: 604800, n: 'NOAA Weather Radio stations', run: jNWR, skip: () => freshFor('nwr', 7 * 864e5) },
  { k: 'mesh', e: 3600, n: 'NOAA MRMS radar hail estimate', run: jMESH, skip: () => !meshWanted() },
  { k: 'ecm', e: 21600, n: 'ECMWF 15-day ensemble (European model)', run: jECM, skip: () => tab !== 'euro' && freshFor('ecm', 21600e3) },
  { k: 'pollen', e: 10800, n: 'Oklahoma Allergy & Asthma Clinic pollen count', run: jPollen, skip: () => STATE() !== 'OK' },
  { k: 'bf', e: 15, n: 'Storm Forecast history (SPC archive)', run: jBackfill, skip: () => !bfTodo() || bfWifi() || document.visibilityState === 'hidden' },
  { k: 'ncei', e: 60, n: 'Thunder history (NOAA NCEI hourly records)', run: jNCEI, skip: () => !ncTodo() || document.visibilityState === 'hidden' },
  { k: 'radtr', e: 1800, n: 'Radar hail and rotation check (NOAA MRMS)', run: jRadar, skip: () => !radTodo() },
  { k: 'spctx', e: 1800, n: 'SPC outlook wording (storm types)', run: jSpcTx },
  { k: 'nhc', e: 10800, n: 'NHC tropical storms', run: jNHC },
  { k: 'sty', e: 3600, n: 'Storm types check (NOAA station records)', run: jSty, skip: () => !styTodo() },
  { k: 'frzc', e: 21600, n: 'NOAA ACIS freeze dates', run: jFrzc, skip: () => { const F = FRZ(); return !!(ST.frzc.d && ST.frzc.d.loc === locKey() && F.sAt && Date.now() - F.sAt < 12 * 36e5); } },
  { k: 'walerts', e: 180, n: 'NWS alerts for places you watch', run: jPlaces, skip: () => !WATCH().length || document.visibilityState === 'hidden' || (tab !== 'alerts' && !!ST.walerts.at && Date.now() - ST.walerts.at < 15 * 6e4) },
  { k: 'qpe', e: 3600, n: 'NOAA MRMS radar rain totals', run: jQPE, skip: () => !qpeWanted() },
  { k: 'dat', e: 21600, n: 'NWS damage surveys', run: jDAT, skip: () => !LX() },
  { k: 'rivers', e: 1800, n: 'NOAA river and lake gauges', run: jRivers, skip: () => !LX() },
  { k: 'heatrisk', e: 10800, n: 'NWS HeatRisk', run: jHeat, skip: () => !LX() || !heatWanted() },
  { k: 'stybf', e: 15, n: 'Storm types history (NOAA archive)', run: jStyBf, skip: () => !styBfTodo() || bfTodo() || document.visibilityState === 'hidden' },
  { k: 'nbm', e: 3600, n: 'NOAA National Blend of Models', run: jNBM, skip: () => backoff('nbm', 20) },
  { k: 'rtma', e: 3600, n: 'NOAA RTMA analysis (answer key)', run: jRTMA, skip: () => backoff('rtma', 30) },
  { k: 'flash', e: 300, n: 'NOAA MRMS FLASH flash flood check', run: jFlash, skip: () => !flashWanted() || backoff('flash', 15) },
  { k: 'refs', e: 3600, n: 'NOAA REFS storm ensemble', run: jREFS, skip: () => backoff('refs', 30) || !(tab === 'euro' || prStormy(0, 48) || wintry48()) || (nat('metered') === true && (PREFS.wifiOnly || !prStormy(0, 48))) },
  { k: 'gml', e: 10800, n: 'SPC machine-learning outlook (GEFS)', run: jGML, skip: () => backoff('gml', 60) },
  { k: 'ece', e: 10800, n: 'ECMWF ensemble numbers (Wi-Fi)', run: jECE, skip: () => backoff('ece', 120) || PREFS.ecOff || nat('metered') === true || document.visibilityState === 'hidden' && !DESK },
];
/* 5.0: heavier feeds wait longer after a failure than the usual 90-second retry */
const backoff = (k, min) => !!(ST[k] && ST[k].err && ST[k].tried && Date.now() - ST[k].tried < min * 6e4);
const ST = {}; JOBS.forEach(j => ST[j.k] = {});
let busyN = 0, rT = 0;
const queue = () => { clearTimeout(rT); rT = setTimeout(render, 150); };
async function run(j) {
  const s = ST[j.k]; if (s.busy) return;
  s.busy = true; busyN++; liveUI();
  try { const d = await j.run(); if (ST[j.k] !== s) { s.busy = false; busyN--; return; } s.d = d; s.at = Date.now(); s.err = null; s.old = false; saveCache(); } catch (e) { s.err = String((e && e.message) || e); }
  s.tried = Date.now(); s.busy = false; busyN--; liveUI();
  if (j.k === 'md' && s.d) nat('scan');
  if (j.k === 'alerts' && s.d) { onAlerts(); const wn = watchNums().join(); if (wn !== lastWN) { lastWN = wn; run(JOBS.find(x => x.k === 'ww')); } }
  if (j.k === 'obs' && s.d && !ST.obsx.d && !ST.obsx.busy) run(JOBS.find(x => x.k === 'obsx'));
  queue();
}
let resT = 0;
const URGENT = ['alerts', 'md', 'ww', 'ps', 'bf'];
const SLOWER = () => POW.save && FXP().pow !== 'off';
function tick(force) { const now = Date.now(), slow = SLOWER(); if (LX() && !PTI() && now - resT > 6e4) { resT = now; resolve(true); } for (const j of JOBS) { if ((NEEDPT.includes(j.k) && !PTI()) || (LOCJOBS.includes(j.k) && !LX()) || (j.skip && j.skip())) continue; const s = ST[j.k], wait = (s.err ? Math.min(j.e, 90) : j.e * (slow && !URGENT.includes(j.k) ? 2 : 1)) * 1000; if (force || !s.tried || now - s.tried >= wait) run(j); } }
const CK = ['alerts', 'obs', 'obsx', 'fcst', 'hourly', 'grid', 'spc', 'md', 'fire', 'ero', 'swpc', 'afd', 'cli', 'wpc', 'cpc', 'lsr', 'ww', 'uv', 'spc48', 'lsry', 'rec', 'wint', 'aqf', 'drought', 'nwr', 'mesh', 'pollen', 'ecm', 'spctx', 'nhc', 'frzc', 'walerts', 'dat', 'rivers', 'heatrisk', 'qpe', 'nbm', 'flash', 'refs', 'gml', 'ece'];
let cT = 0;
function saveCache() { clearTimeout(cT); cT = setTimeout(() => { const s = {}; for (const k of CK) if (ST[k].d && ST[k].at) s[k] = { d: ST[k].d, at: ST[k].at }; store.set('cache', { loc: locKey(), t: Date.now(), s }); }, 3000); }
function loadCache() {
  const c = store.get('cache'); if (!c || !c.s || Date.now() - c.t > 864e5) return;
  for (const k in c.s) { if (!ST[k] || (c.loc !== locKey() && LOCJOBS.includes(k))) continue; Object.assign(ST[k], { d: c.s[k].d, at: c.s[k].at, old: true }); }
}
/* Look up the location with NWS (office, grid, time zone, radar, nearby stations), then reload everything for it */
let RES = false, LOCERR = '';
async function resolve(force) {
  const L = LX(); if (!L) { queue(); return; }
  const P = PREFS.pt;
  if (!force && P && P.grid && miles(P.lat, P.lon, L.lat, L.lon) <= (L.gps ? 3 : 1)) return;
  if (RES) return; RES = true;
  try {
    const p = (await getJ(`${NWS}/points/${L.lat.toFixed(4)},${L.lon.toFixed(4)}`)).properties, rel = (p.relativeLocation && p.relativeLocation.properties) || {};
    const st = await getJ(p.observationStations + '?limit=7', null);
    PREFS.pt = { lat: L.lat, lon: L.lon, stu: p.observationStations, office: p.cwa || p.gridId, fc: p.forecast, hr: p.forecastHourly, grid: p.forecastGridData, tz: p.timeZone || 'America/Chicago', radar: p.radarStation || '', same: sameOf(p.county), city: rel.city || '', state: rel.state || '',
      stns: ((st && st.features) || []).slice(0, 7).map(f => [f.properties.stationIdentifier, f.properties.name, f.geometry.coordinates[1], f.geometry.coordinates[0]]) };
    if (!L.gps && PREFS.place && PREFS.place.zip && /^ZIP /.test(PREFS.place.n) && rel.city) { PREFS.place.n = `${rel.city} ${PREFS.place.zip}`; PREFS.place.st = rel.state || ''; }
    if (!L.gps && PREFS.place && !PREFS.place.st) PREFS.place.st = rel.state || '';
    LOCERR = ''; savePrefs(); locChanged();
  } catch (e) { LOCERR = /404/.test(e.message) ? 'NWS has no forecast for that spot. Pick a place in the U.S.' : `Couldn't reach NWS to set up this location (${e.message}). Retrying.`; queue(); }
  RES = false;
}
const syncLoc = () => { const P = PREFS.place; if (FOLLOW || !P) return; const I = PTI(); nat('setLoc', JSON.stringify({ lat: P.lat, lon: P.lon, name: P.n, same: (I && I.same) || '', fc: (I && I.fc) || '' })); };
function locChanged() {
  if (PREFS.pt && PREFS.pt.tz) TZ = PREFS.pt.tz;
  mkFmt(); syncLoc();
  for (const k of LOCJOBS) ST[k] = {};
  mapSig = ''; lastSnap = ''; lastHTML = ''; HSEL = null; THSEL = null;
  JOBS.filter(j => LOCJOBS.includes(j.k) && !(NEEDPT.includes(j.k) && !PTI()) && !(j.skip && j.skip())).forEach(j => run(j));
  render();
}
const sameSpot = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lon - b.lon) < 0.005;
function setPlace(r) {
  const p = { n: r.n, st: r.st || '', lat: +r.lat, lon: +r.lon, zip: r.zip || '' };
  PREFS.place = p; PREFS.recent = [p, ...(PREFS.recent || []).filter(x => !sameSpot(x, p))].slice(0, 6);
  if (FOLLOW) { FOLLOW = false; nat('setFollow', false); }
  LOCERR = ''; savePrefs(); lastHTML = ''; resolve(true);
}
function setMode(gps) {
  LOCERR = '';
  if (gps) { FOLLOW = true; nat('setFollow', true); nat('locate'); }
  else { FOLLOW = false; nat('setFollow', false); }
  lastHTML = ''; resolve(true); render();
}
const stat = k => ST[k].err ? `<p class="empty">Source unavailable (${esc(ST[k].err)}). Retrying automatically.</p>` : '<div class="sk" role="status" aria-label="Loading"><i class="t"></i><i></i><i class="w"></i></div>';

/* ---------- alerts ---------- */
function alertLv(p) {
  const e = p.event || '', x = p.parameters || {}, d = p.description || '';
  if (/Emergency/i.test(e) || /PARTICULARLY DANGEROUS SITUATION/i.test(d) || [].concat(x.tornadoDamageThreat || []).some(v => /CONSIDERABLE|CATASTROPHIC/.test(v)) || [].concat(x.flashFloodDamageThreat || []).some(v => /CATASTROPHIC/.test(v))) return 4;
  return /Warning/i.test(e) ? 3 : /Watch/i.test(e) ? 2 : 1;
}
function alertsAll() {
  const now = Date.now(), here = LX() ? (FOLLOW ? meName() : LNF()) : '';
  return ((ST.alerts.d && ST.alerts.d.features) || []).filter(f => f && f.properties).map(f => Object.assign(f.properties, { geom: f.geometry }))
    .filter(p => p.status === 'Actual' && p.messageType !== 'Cancel' && !(Date.parse(p.ends || p.expires) < now))
    .map(p => Object.assign(p, { metro: true, lv: alertLv(p), cov: here ? [here] : [], covHome: here ? [here] : [], here: true, mine: FOLLOW }))
    .sort((a, b) => b.lv - a.lv || Date.parse(b.sent) - Date.parse(a.sent));
}
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const FIRST = !store.get('prefs');
/* 5.2: parts of the app that can be switched on or off in Settings, What shows. d: 1 = on unless switched off. Whole cards on Now and
   More are kept in PREFS.hide (see SECS); map layers in PREFS.mo (see MLAY). NWS warnings have no switch. */
const XT = {
  m_wind: { g: 'cur', n: 'Wind', d: 1 }, m_hum: { g: 'cur', n: 'Humidity', d: 1 }, m_dew: { g: 'cur', n: 'Dewpoint', d: 1 }, m_prs: { g: 'cur', n: 'Pressure', d: 1 }, m_vis: { g: 'cur', n: 'Visibility', d: 1 }, m_ceil: { g: 'cur', n: 'Cloud ceiling', d: 1 },
  words: { g: 'cur', n: 'Forecast in words', x: 'When off, only the next high and low show', d: 1 }, stn: { g: 'cur', n: 'Weather station and time', d: 1 },
  motif: { g: 'cur', n: 'Season picture', x: 'A faint mitten, leaf, pumpkin and so on, to match the color theme', d: 1 }, ready: { g: 'cur', n: 'Readiness score and alert level' }, jbtn: { g: 'cur', n: 'Journal button' },
  chips: { g: 'now', n: 'Short notices', x: 'Lightning countdown, freeze, heat, a quake or aurora', d: 1 }, chg: { g: 'now', n: 'What changed since you last looked', d: 1 }, jump: { g: 'now', n: 'Shortcut buttons' },
  rain0: { g: 'now', n: 'Next hour card on dry days too' }, thgrid: { g: 'now', n: 'All 10 hazards as tiles' },
  live: { g: 'euro', n: 'Live storms near you', x: 'Shows only when storms are within 100 miles', d: 1 }, p48: { g: 'euro', n: 'Storm odds, next 48 hours', d: 1 }, md: { g: 'euro', n: 'Metroid discussions', x: 'Shows only when there is an area to watch', d: 1 }, analog: { g: 'euro', n: 'Days like today', d: 1 },
  five: { g: 'euro', n: 'Storm odds, days 3–5', x: 'Shows only when storms are possible', d: 1 }, sty: { g: 'euro', n: 'Storm types, today to day 8', d: 1 }, reps: { g: 'euro', n: 'Storm reports near you', x: 'Shows only when there are reports', d: 1 }, learn: { g: 'euro', n: 'Track record', d: 1 }, ecm: { g: 'euro', n: 'European model', d: 1 },
  places: { g: 'alerts', n: 'Places you watch', d: 1 }, aset: { g: 'alerts', n: 'Storm mode and snooze buttons', d: 1 },
};
const PREFS = Object.assign({ hide: [], start: 'weather', radar: 'local', loop: true, alarm: true, rmode: 'map', ml: {}, safe: '', units: { t: 'F', w: 'mph', h24: false }, theme: 'dark', place: null, recent: [] }, store.get('prefs') || {});
/* 2.3 to 2.4: the saved home town becomes the picked place; other cities become recent searches */
if (PREFS.loc && !PREFS.place) {
  const o = OLDLOCS[PREFS.loc] || OLDLOCS.okc;
  PREFS.place = { n: o[0], st: 'OK', lat: o[1], lon: o[2], zip: '' };
  PREFS.recent = [PREFS.place, ...(PREFS.cities || []).map(c => ({ n: c.n, st: c.st || '', lat: c.lat, lon: c.lon, zip: c.zip || '' }))].slice(0, 6);
}
if (PREFS.radar !== 'CONUS') PREFS.radar = 'local';
['loc', 'places', 'pins', 'cities', 'csel', 'homeSet'].forEach(k => { delete PREFS[k]; });
if (PREFS.pt && PREFS.pt.tz) TZ = PREFS.pt.tz;
mkFmt();
const SHOWN = store.get('shown') || [];
if (PREFS.start === 'meso') PREFS.start = 'more';
const savePrefs = () => store.set('prefs', PREFS);
const xOn = k => PREFS.show && PREFS.show[k] != null ? !!PREFS.show[k] : !!XT[k].d;
const AUTO_TOR = /Tornado (Watch|Warning|Emergency)/i, AUTO_SVR = /Severe Thunderstorm (Watch|Warning)|Extreme Wind Warning|Flash Flood (Warning|Emergency)/i;
function autoCheck() {
  const hp = jparse(nat('hazardPrefs')); if (!hp || hp.autoStorm === undefined) return;
  const k = hp.autoKinds || 'svr', now = Date.now();
  const hit = p => AUTO_TOR.test(p.event) || (k !== 'tor' && AUTO_SVR.test(p.event)) || (k === 'all' && /Watch|Warning/.test(p.event));
  const T = alertsAll().filter(p => p.cov.length && hit(p) && p.messageType !== 'Cancel' && p.status !== 'Test');
  let end = 0, why = '', tor = false;
  T.forEach(p => { const e = Date.parse(p.ends || p.expires) || now + 36e5; if (e <= now) return; const tw = /Tornado (Warning|Emergency)/i.test(p.event); if (tw ? !tor : !tor && (!why || e > end)) why = `${p.event} for ${p.cov.join(', ')}`; end = Math.max(end, e); tor = tor || tw; });
  nat('autoStorm', end, why, tor);
}
function onAlerts() {
  const feats = ((ST.alerts.d && ST.alerts.d.features) || []).filter(f => f && f.properties);
  // In the app: the native side decides (one notification per event, shared with background checks and Storm mode).
  if (window.NativeNet && NativeNet.alertFeed) { nat('alertFeed', JSON.stringify(feats.map(slimAlert))); return; }
  showBanner(jsEvents(alertsAll().filter(p => p.metro || p.cov.length)));
}

/* ---------- derived intelligence ---------- */
const HP = () => ((ST.hourly.d && ST.hourly.d.properties.periods) || []).map(p => ({ t: Date.parse(p.startTime), T: p.temperature, day: p.isDaytime, dp: c2f(p.dewpoint && p.dewpoint.value), rh: p.relativeHumidity && p.relativeHumidity.value != null ? Math.round(p.relativeHumidity.value) : null, pop: (p.probabilityOfPrecipitation && p.probabilityOfPrecipitation.value) || 0, w: wmax(p.windSpeed), wd: p.windDirection || '', sf: p.shortForecast || '' }));
const fHM = t => fH.format(t).replace(' ', ' ');
const winTxt = w => { const same = ymd(w.a) === ymd(w.b - 1); return `${fD.format(w.a)} ${fHM(w.a)}–${same ? '' : fD.format(w.b) + ' '}${fHM(w.b)}`; };
const dayName = (d, i) => d && d.valid ? fD.format(d.valid) : ['Today', 'Tomorrow', 'Day 3'][i];
const lbl = s => s >= 90 ? 'Excellent' : s >= 75 ? 'Good' : s >= 60 ? 'Reduced' : s >= 40 ? 'Limited' : 'Critical';
function obsRows() { return stationObs().map(o => ({ id: o._id, n: o._n, mi: o._mi, T: c2f(val(o.temperature)), dp: c2f(val(o.dewpoint)), rh: val(o.relativeHumidity) != null ? Math.round(val(o.relativeHumidity)) : null, wd: val(o.windDirection), ws: kmh(val(o.windSpeed)), wg: kmh(val(o.windGust)), p: val(o.barometricPressure), t: o.timestamp, x: o.textDescription, f: o._fill })); }
function travel(hp, now, D) {
  const G = {}, order = [];
  for (const h of hp) {
    if (h.t < now - 36e5 || h.t > now + 40 * 36e5) continue;
    const l = lhr(h.t), n = l >= 6 && l < 9 ? 'Morning commute' : l >= 16 && l < 19 ? 'Evening commute' : (l >= 22 || l < 5) ? 'Overnight travel' : null;
    if (!n) continue;
    const key = n + ymd(l < 5 ? h.t - 6 * 36e5 : h.t);
    if (!G[key]) { G[key] = { n, hs: [] }; order.push(key); }
    G[key].hs.push(h);
  }
  const out = order.slice(0, 5).map(k => G[k]);
  const warn = D.metro.filter(p => p.lv >= 3);
  return out.map(({ n, hs }) => {
    const f = [], pop = Math.max(...hs.map(h => h.pop)), wind = Math.max(...hs.map(h => h.w)); let lv = 0;
    if (pop >= 30) { lv = 1; f.push(`rain ${pop}%`); }
    if (hs.some(h => /thunder/i.test(h.sf) && h.pop >= 30)) { lv = Math.max(lv, pop >= 60 ? 2 : 1); f.push('storms'); }
    if (hs.some(h => /fog/i.test(h.sf))) { lv = Math.max(lv, 1); f.push('fog'); }
    if (hs.some(h => /snow|sleet|freezing|ice/i.test(h.sf) || (h.T <= 32 && h.pop >= 30))) { lv = Math.max(lv, 2); f.push('ice/snow'); }
    if (wind >= 25) { lv = Math.max(lv, 1); f.push(`wind ${spU(wind)}`); }
    const a = hs[0].t, b = hs[hs.length - 1].t + 36e5;
    if (warn.some(p => Date.parse(p.ends || p.expires) > a && Date.parse(p.onset || p.effective) < b)) { lv = 3; f.push('warning in effect'); }
    return { n, a, b, lv, f: f.length ? f : ['dry, no hazards'] };
  }).sort((x, y) => x.a - y.a);
}
function derive() {
  const now = Date.now(), D = { now, T: [] }, add = (n, a, b, why) => D.T.push({ n, now: a, peak: Math.max(a, b), why });
  const al = alertsAll(); D.al = al; D.metro = al.filter(p => p.metro); D.other = []; D.state = [];
  const am = re => D.metro.filter(p => re.test(p.event)), amLv = re => Math.max(0, ...am(re).map(p => p.lv));
  const hp = D.hp = HP(), g = ST.grid.d, spc = ST.spc.d, ero = ST.ero.d || [], fire = ST.fire.d, sw = ST.swpc.d;
  const th = hp.filter(h => h.t >= now - 36e5 && h.t < now + 48 * 36e5 && /thunder/i.test(h.sf) && h.pop >= 30);
  D.win = th.length ? { a: th[0].t, b: th[th.length - 1].t + 36e5, pop: Math.max(...th.map(h => h.pop)) } : null;
  const nights = ((ST.fcst.d && ST.fcst.d.properties.periods) || []).filter(p => !p.isDaytime).slice(0, 4).map(p => p.temperature);
  D.minLow = nights.length ? Math.min(...nights) : null;
  D.q48 = g ? sumWin(g.qpf, now, now + 48 * 36e5) : null;
  const cl = c => CATL[c] || 0;
  const nt = spcNight(), s1 = spc ? Math.max(cl(spc[0].cat), nt ? cl(nt.cat) : 0) : 0, s2 = spc ? Math.max(cl(spc[1].cat), cl(spc[2] && spc[2].cat)) : 0, svA = amLv(/Severe Thunderstorm|Tornado/i);
  add('Severe Weather', Math.max(s1, svA), Math.max(s2, svA), spc ? `SPC at ${LN()}: ${nt ? `tonight ${nt.cat ? CATN[nt.cat] : 'no risk'}, ` : ''}today ${spc[0].cat ? CATN[spc[0].cat] : 'no risk'}, ${dayName(spc[1], 1)} ${spc[1].cat ? CATN[spc[1].cat] : 'no risk'}${svA ? ' · ' + am(/Severe Thunderstorm|Tornado/i)[0].event + ' active' : ''}` : 'SPC outlook loading');
  const tl = d => { if (!d || !d.torn) return 0; const p = d.torn.p, sg = !!d.torn.sig; return p >= 15 || (p >= 10 && sg) ? 3 : (p >= 5 || sg) ? 2 : p >= 2 ? 1 : 0; };
  const tA = amLv(/Tornado/i);
  add('Tornado', Math.max(tl(spc && spc[0]), tl(nt), tA), Math.max(tl(spc && spc[1]), tA), spc ? `Tornado odds near ${LN()}: ${nt ? `tonight ${(nt.torn && nt.torn.p) || 0}%, ` : ''}today ${(spc[0].torn && spc[0].torn.p) || 0}%, ${dayName(spc[1], 1)} ${(spc[1].torn && spc[1].torn.p) || 0}%${spc[1].torn && spc[1].torn.sig ? ' with strong-tornado signal' : ''}` : '—');
  const el = x => (x && EROL[x.cat]) || 0, fA = amLv(/Flood/i);
  add('Flood', Math.max(el(ero[0]), fA), Math.max(el(ero[1]), fA), `WPC rain risk: today ${(ero[0] && ero[0].cat) || 'none'}, tomorrow ${(ero[1] && ero[1].cat) || 'none'}${D.q48 != null ? ` · ${pin(D.q48)} next 48 h` : ''}`);
  const rows = obsRows(); D.rhMin = minOf(rows.map(r => r.rh)); D.gNow = maxOf(rows.map(r => r.wg || r.ws));
  const frA = amLv(/Red Flag|Fire Weather|Fire Warning/i), f1 = fireLv((fire && fire.d1) || []), f2 = fireLv((fire && fire.d2) || []);
  add('Wildfire', Math.max(f1, frA), Math.max(f2, frA), `SPC fire today: ${fire && fire.d1.length ? fire.d1.map(x => FIREN[x] || x).join(', ') : 'none'}${D.rhMin != null ? ` · lowest nearby RH ${D.rhMin}%` : ''}`);
  const g24 = g ? maxWin(g.gust, now, now + 24 * 36e5) : 0, g48 = g ? maxWin(g.gust, now, now + 48 * 36e5) : 0, gl = v => v >= 58 ? 3 : v >= 45 ? 2 : v >= 35 ? 1 : 0, wA = amLv(/High Wind|Wind Advisory|Extreme Wind/i);
  D.g48 = g48;
  add('Wind', Math.max(gl(g24), wA), Math.max(gl(g48), wA), g ? `Peak forecast gust ${spU(g48)} in 48 h` : 'Forecast grid loading');
  const l3 = amLv(/Severe Thunderstorm Warning|Tornado Warning/i) >= 3, near = hp.some(h => h.t >= now - 36e5 && h.t < now + 3 * 36e5 && /thunder/i.test(h.sf) && h.pop >= 50);
  const LT = ltgNow(), lnear = LT && LT.near.length ? LT.near[0] : null;
  const ll = l3 ? 3 : (near || lnear) ? 2 : D.win && D.win.a < now + 24 * 36e5 ? 1 : 0;
  D.light = ll;
  add('Lightning', ll, Math.max(ll, D.win ? 1 : 0), l3 ? 'Warned storm over your location: shelter now' : lnear ? `NOAA lightning about ${lnear[1]} mi from ${lnear[0]} in the last 15 min` : near ? 'Storms likely within 3 h' : D.win ? `Storms forecast ${winTxt(D.win)}` : 'No thunder in the 48 h forecast');
  const aq = am(/Air Quality|Smoke|Dust/i);
  add('Air Quality', aq.length ? 2 : 0, 0, aq.length ? aq[0].event : 'No NWS air quality, smoke or dust alerts');
  const wiRe = /Winter|Ice|Snow|Freeze|Frost|Wind Chill|Cold|Blizzard|Sleet/i, wiA = amLv(wiRe);
  const snow = g ? sumWin(g.snow, now, now + 48 * 36e5) : 0, ice = g ? sumWin(g.ice, now, now + 48 * 36e5) : 0, wint = hp.some(h => h.t < now + 48 * 36e5 && /snow|sleet|freezing|ice/i.test(h.sf)) || wintry48();
  const wl = Math.max(wiA, ice >= 0.01 || snow >= 1 ? 2 : wint ? 1 : 0);
  add('Winter Weather', wl, D.minLow != null && D.minLow <= 20 ? 1 : 0, wiA ? am(wiRe)[0].event : wint ? 'Wintry precipitation in the 48 h forecast' : D.minLow != null ? `No wintry precipitation · coldest low ${dgU(D.minLow)}` : '—');
  D.trav = travel(hp, now, D);
  add('Travel', (D.trav[0] && D.trav[0].lv) || 0, Math.max(0, ...D.trav.map(w => w.lv)), D.trav.length ? (D.trav.some(w => w.lv) ? D.trav.filter(w => w.lv).map(w => `${fD.format(w.a)} ${w.n.split(' ')[0].toLowerCase()} ${LVN[w.lv].toLowerCase()}`).join(' · ') : 'All commute windows clear') : 'Hourly forecast loading');
  const sc = sw && sw.sc, G = i => +((sc && sc[i] && sc[i].G && sc[i].G.Scale) || 0), R0 = +((sc && sc['0'] && sc['0'].R.Scale) || 0), S0 = +((sc && sc['0'] && sc['0'].S.Scale) || 0);
  const spNow = Math.max(Math.min(4, G('0')), R0 >= 3 ? 2 : R0 ? 1 : 0, S0 >= 2 ? 2 : S0 ? 1 : 0), gF = Math.max(G('1'), G('2'), G('3'));
  add('Space Weather', spNow, Math.min(4, gF), sw ? `Now G${G('0')} R${R0} S${S0} · forecast up to G${gF}${sw.kp != null ? ` · Kp ${sw.kp}` : ''}` : 'SWPC loading');
  const pen = [0, 6, 15, 30, 50], sc2 = k => Math.max(0, Math.round(100 - D.T.reduce((s, t) => s + pen[t[k]] * (t.n === 'Space Weather' ? 0.5 : 1), 0)));
  D.now = Math.max(...D.T.map(t => t.now)); D.peak = Math.max(...D.T.map(t => t.peak)); D.score = sc2('now'); D.scorePeak = sc2('peak');
  const top = D.T.filter(t => t.n !== 'Space Weather' && t.peak >= 2).sort((a, b) => b.peak - a.peak).slice(0, 2).map(t => t.n.toLowerCase());
  D.head = D.metro.length ? `${D.metro[0].event} in effect for ${LN()}` : top.length ? `${top.join(' + ')} threat${D.win ? ' ' + winTxt(D.win) : ' in the next 48 h'}` : D.peak >= 1 ? 'Minor hazards on the board. Monitoring.' : 'Quiet. No significant hazards in the next 48 hours.';
  D.head = D.head[0].toUpperCase() + D.head.slice(1);
  const cli = ST.cli.d, dep = cli && cli.pm ? cli.pm.d : null, fl = FLD(), soil = fl && fl.soil != null && fl.st && Date.now() - fl.st < 18 * 36e5 ? fl.soil : null;
  const gs0 = soil != null ? (soil >= 85 ? 3 : soil >= 65 ? 2 : soil >= 40 ? 1 : 0) : dep == null || isNaN(dep) ? 1 : dep <= -1 ? 0 : dep >= 1 ? 2 : 1;
  D.ground = { now: gs0, after: Math.min(3, gs0 + ((D.q48 || 0) >= 2.5 ? 2 : (D.q48 || 0) >= 1 ? 1 : 0)), soil };
  return D;
}

/* ---------- sky ---------- */
function moonNow() {
  const now = Date.now(), A = { 'New Moon': 0, 'First Quarter': 90, 'Full Moon': 180, 'Last Quarter': 270 }, ph = (window.SKY && SKY.phases || []).map(([n, t]) => [A[n], Date.parse(t)]);
  let ang = null;
  for (let i = 0; i + 1 < ph.length; i++) if (ph[i][1] <= now && ph[i + 1][1] > now) { const b = ph[i + 1][0] === 0 ? 360 : ph[i + 1][0]; ang = ph[i][0] + (b - ph[i][0]) * (now - ph[i][1]) / (ph[i + 1][1] - ph[i][1]); }
  if (ang == null) ang = (((now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588853) / 29.530588853 * 360;
  const a = ang / 360;
  return { ill: Math.round((1 - Math.cos(ang * Math.PI / 180)) / 2 * 100), name: a < 0.03 || a > 0.97 ? 'New Moon' : a < 0.22 ? 'Waxing Crescent' : a < 0.28 ? 'First Quarter' : a < 0.47 ? 'Waxing Gibbous' : a < 0.53 ? 'Full Moon' : a < 0.72 ? 'Waning Gibbous' : a < 0.78 ? 'Last Quarter' : 'Waning Crescent' };
}
const S = window.SKY || { retro: [], ingress: {}, moonSign: { start: '2026-12-01', s: '' }, phases: [], seasons: [], opp: [], conj: [], showers: [], eclipses: [], vis: [] };
const rxActive = n => S.retro.some(r => r[0] === n && Date.parse(r[1]) <= Date.now() && (!r[2] || Date.parse(r[2]) > Date.now()));
function signOf(n) { const today = ymd(Date.now()); let s = null; for (const [d, x] of (S.ingress[n] || [])) { if (d <= today) s = x; else break; } return s; }
/* ---------- 4.8: Almanac. Almanac-style pages built from NOAA data (CPC outlooks, ENSO, frost dates), astronomy (sun,
   moon, seasons) and traditional folklore, clearly labeled as folklore. Nothing is copied from any published almanac. ---------- */
const CPCO = () => MS + 'vector/rest/services/outlooks/';
async function jCPCL() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const q = u => getJ(`${CPCO()}${u}/query?geometry=${L.lon.toFixed(3)},${L.lat.toFixed(3)}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=valid_seas,prob,cat&returnGeometry=false&f=json`)
    .then(j => { const a = ((j.features || [])[0] || {}).attributes; return a ? { s: a.valid_seas, p: a.prob, c: a.cat } : null; }).catch(() => null);
  const [mt, mp, st, sp, st2, sp2] = await Promise.all(['cpc_mthly_temp_outlk/MapServer/0', 'cpc_mthly_precip_outlk/MapServer/0', 'cpc_sea_temp_outlk/MapServer/0', 'cpc_sea_precip_outlk/MapServer/0', 'cpc_sea_temp_outlk/MapServer/1', 'cpc_sea_precip_outlk/MapServer/1'].map(q));
  let enso = null;
  try {
    const t = (await get('https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml')).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&ntilde;/g, 'ñ').replace(/&#37;/g, '%').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
    const m = /ENSO Alert System Status:\s*(.*?)\s*Synopsis:\s*(.*?\.)\s/.exec(t); if (m) enso = { st: m[1].trim(), syn: m[2].trim() };
  } catch (e) {}
  if (!mt && !st && !enso) throw new Error('NOAA CPC outlooks unavailable');
  return { loc: locKey(), mt, mp, st, sp, st2, sp2, enso };
}
const almLean = (o, w) => !o ? 'not available' : o.c === 'EC' ? 'no lean either way (equal chances)' : o.c === 'Above' ? `leans ${w[0]} than normal (${o.p}% chance of above normal)` : o.c === 'Below' ? `leans ${w[1]} than normal (${o.p}% chance of below normal)` : `leans near normal (${o.p}%)`;
const ENSOHERE = s => /El Ni/i.test(s) ? 'El Niño winters tend to run cooler and wetter than normal across Oklahoma and the southern Plains, with more storm systems along the southern U.S.' : /La Ni/i.test(s) ? 'La Niña winters tend to run warmer and drier than normal across Oklahoma and the southern Plains, which raises drought and grass-fire risk.' : 'With neither El Niño nor La Niña in charge, the season has no strong tilt from the Pacific.';
function secAlmOut() {
  const c = ST.cpcl.d && ST.cpcl.d.loc === locKey() ? ST.cpcl.d : null;
  if (!c) return card('Long-range outlook', stat('cpcl'), '', 's-almout');
  const st = s => s ? esc(s.replace(/\b(DJF|JFM|FMA|MAM|AMJ|MJJ|JJA|JAS|ASO|SON|OND|NDJ)\b/, x => ({ DJF: 'Dec–Feb', JFM: 'Jan–Mar', FMA: 'Feb–Apr', MAM: 'Mar–May', AMJ: 'Apr–Jun', MJJ: 'May–Jul', JJA: 'Jun–Aug', JAS: 'Jul–Sep', ASO: 'Aug–Oct', SON: 'Sep–Nov', OND: 'Oct–Dec', NDJ: 'Nov–Jan' })[x])) : '';
  const row = (n, t, p) => t || p ? `<p class="sm"><b>${n}${t && t.s ? ` (${st(t.s)})` : ''}:</b> temperature ${esc(almLean(t, ['warmer', 'colder']))}; rain and snow ${esc(almLean(p, ['wetter', 'drier']))}.</p>` : '';
  const e = c.enso;
  return card('Long-range outlook', `${row('Next month', c.mt, c.mp)}${row('Next 3 months', c.st, c.sp)}${row('The 3 months after', c.st2, c.sp2)}
    ${e ? `<p class="sm"><b>Pacific pattern:</b> ${esc(e.st)}. ${esc(e.syn)}</p><p class="sm">${esc(ENSOHERE(e.st))}</p>` : ''}
    <p class="mute sm">From NOAA's Climate Prediction Center: odds that the period ends up above, near or below the 1991–2020 normal for this spot. These are leanings, not day-by-day forecasts.</p>
    <div class="btns"><button class="btn" data-act="jumpto" data-tab="more" data-g="g-cond" data-id="sec-cpc">CPC 6–10 and 8–14 day outlook ›</button></div>`, '', 's-almout', c.mt ? `${esc(st(c.mt.s))}: ${esc(almLean(c.mt, ['warmer', 'colder']).split(' (')[0])}` : '');
}
/* Moon age from the phase list (days since the last new moon) */
function moonAge(t) { let nm = null; for (const [n, p] of S.phases) { const x = Date.parse(p); if (n === 'New Moon' && x <= t) nm = x; if (x > t) break; } return nm == null ? null : (t - nm) / 864e5; }
const moonIcon = a => a == null ? '' : ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘', '🌑'][Math.round(a / 29.53 * 8) % 9];
/* Traditional full moon names; the full moon nearest the September equinox is the Harvest Moon, the next the Hunter's Moon */
const MOONNM = ['Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Strawberry', 'Buck', 'Sturgeon', 'Corn', "Hunter's", 'Beaver', 'Cold'];
function fullMoons() {
  const fm = S.phases.filter(p => p[0] === 'Full Moon').map(p => Date.parse(p[1])), out = [];
  const eq = S.seasons.filter(s => /September/.test(s[0])).map(s => Date.parse(s[1]));
  fm.forEach((t, i) => {
    const m = +ymd(t).slice(5, 7) - 1; let n = MOONNM[m] + ' Moon';
    for (const e of eq) { const near = fm.reduce((a, b) => Math.abs(b - e) < Math.abs(a - e) ? b : a); if (t === near) n = 'Harvest Moon'; else if (fm[i - 1] === near) n = "Hunter's Moon"; }
    if (i && ymd(fm[i - 1]).slice(0, 7) === ymd(t).slice(0, 7)) n += ' (a blue moon, the second full moon this month)';
    out.push({ t, n });
  });
  return out;
}
/* Holidays and weather-related observances for a year (dates are local calendar days) */
function holidays(y) {
  const nth = (m, wd, n) => { const d = new Date(Date.UTC(y, m, 1)), o = (wd - d.getUTCDay() + 7) % 7; return `${y}-${p2(m + 1)}-${p2(1 + o + (n - 1) * 7)}`; };
  const last = (m, wd) => { const d = new Date(Date.UTC(y, m + 1, 0)), o = (d.getUTCDay() - wd + 7) % 7; return `${y}-${p2(m + 1)}-${p2(d.getUTCDate() - o)}`; };
  return [[`${y}-01-01`, "New Year's Day"], [nth(0, 1, 3), 'Martin Luther King Jr. Day'], [`${y}-02-02`, 'Groundhog Day'], [`${y}-02-14`, "Valentine's Day"], [nth(1, 1, 3), "Presidents' Day"], [nth(2, 0, 2), 'Daylight saving time starts (clocks forward)'], [`${y}-03-17`, "St. Patrick's Day"], [`${y}-04-22`, 'Earth Day'],
    [nth(4, 0, 2), "Mother's Day"], [last(4, 1), 'Memorial Day'], [nth(5, 0, 3), "Father's Day"], [`${y}-06-19`, 'Juneteenth'], [`${y}-07-04`, 'Independence Day'], [nth(8, 1, 1), 'Labor Day'], [nth(9, 1, 2), "Columbus Day / Indigenous Peoples' Day"], [`${y}-10-31`, 'Halloween'],
    [nth(10, 0, 1), 'Daylight saving time ends (clocks back)'], [`${y}-11-11`, 'Veterans Day'], [nth(10, 4, 4), 'Thanksgiving'], [`${y}-12-24`, 'Christmas Eve'], [`${y}-12-25`, 'Christmas Day'], [`${y}-12-31`, "New Year's Eve"]];
}
/* Moonrise, moonset and the moon's highest and lowest points in one local day */
function moonDay(t0, lat, lon) {
  const f = x => moonAlt(x, lat, lon), cr = crossings(f, t0, t0 + 864e5, 0.125, 6e5);
  let hi = t0, lo = t0, fh = -99, fl = 99; for (let x = t0; x < t0 + 864e5; x += 6e5) { const a = f(x); if (a > fh) { fh = a; hi = x; } if (a < fl) { fl = a; lo = x; } }
  return { rise: (cr.find(c => c.up) || {}).t, set: (cr.find(c => !c.up) || {}).t, hi: fh > -90 && hi > t0 + 6e5 && hi < t0 + 864e5 - 6e5 ? hi : null, lo: lo > t0 + 6e5 && lo < t0 + 864e5 - 6e5 ? lo : null };
}
const almDur = ms => `${Math.floor(ms / 36e5)}h ${p2(Math.round(ms % 36e5 / 6e4))}m`;
function secAlmCal() {
  const L = LX(); if (!L) return '';
  const now = Date.now(), fm = fullMoons(), ev = skyEvents(), ys = [+ymd(now).slice(0, 4), +ymd(now).slice(0, 4) + 1], hol = Object.fromEntries(ys.flatMap(holidays));
  let prev = null; const rows = [];
  for (let i = 0; i < 31; i++) {
    const t = midIn(now + i * 864e5, TZ), k = ymd(t + 12 * 36e5), [y, m, d] = k.split('-').map(Number), st = sunTimes(y, m, d, L.lat, L.lon);
    const len = st ? st.set - st.rise : null, ch = len != null && prev != null ? Math.round((len - prev) / 6e4) : null; prev = len;
    const a = moonAge(t + 12 * 36e5), tags = [];
    for (const x of fm) if (ymd(x.t) === k) tags.push(`🌕 ${x.n}`);
    for (const e of ev) if (!e.moon && ymd(e.p) === k) tags.push(/meteor/.test(e.n) ? `🌠 ${e.n} peaks` : /Solstice|Equinox/.test(e.n) ? `🌞 ${e.n}` : /clipse/.test(e.n) ? `🌘 ${e.n}` : e.n);
    for (const [n, p] of S.phases) if (n !== 'Full Moon' && ymd(Date.parse(p)) === k) tags.push(`${moonIcon(n === 'New Moon' ? 0 : n === 'First Quarter' ? 7.4 : 22.1)} ${n}`);
    if (hol[k]) tags.push(hol[k]);
    rows.push(`<tr${tags.length ? ' class="almhi"' : ''}><td><b>${esc(fD.format(t + 12 * 36e5))}</b> ${esc(fMD.format(t + 12 * 36e5))}</td><td>${st ? `${tm(st.rise)}<br>${tm(st.set)}` : '—'}</td><td>${len ? almDur(len) : '—'}${ch ? `<br><span class="mute">${ch > 0 ? '+' : ''}${ch}m</span>` : ''}</td><td class="almm">${moonIcon(a)}</td><td>${tags.map(esc).join('<br>')}</td></tr>`);
  }
  const nx = fm.find(x => x.t > now);
  return card('Almanac calendar, next 31 days', `<table class="ltab almc"><tr><th>Day</th><th>Sunrise<br>sunset</th><th>Daylight</th><th>Moon</th><th>Notes</th></tr>${rows.join('')}</table>
    <p class="mute sm">Sun and moon worked out for ${esc(LNF())}; seasons, meteor showers, eclipses and moon phases from the app's sky calendar. Full moon names are the traditional ones.</p>
    <div class="btns"><button class="btn" data-act="jumpto" data-tab="more" data-g="g-sky" data-id="sec-sky">Sky calendar ›</button><button class="btn" data-act="jumpto" data-tab="more" data-g="g-sky" data-id="sec-planets">Planets ›</button><button class="btn" data-act="jumpto" data-tab="more" data-g="g-zod" data-id="sec-zoo">Horoscopes ›</button></div>`,
    '', 's-almcal', nx ? `Next full moon: ${esc(nx.n.split(' (')[0])} ${esc(fMD.format(nx.t))}` : '');
}
/* Planting calendar from this spot's average freeze dates (general Oklahoma garden timing; weeks from the average date) */
const GARDEN = [
  ['Onion sets, potatoes, peas, spinach', 'L', -6, -3], ['Lettuce, radishes, carrots, beets, turnips', 'L', -4, -1], ['Broccoli, cabbage, cauliflower (transplants)', 'L', -4, -2],
  ['Sweet corn, green beans', 'L', 0, 4], ['Tomatoes, peppers, eggplant (transplants)', 'L', 1, 5], ['Squash, cucumbers, melons, okra, southern peas', 'L', 2, 7],
  ['Pumpkins for fall', 'F', -17, -13], ['Fall broccoli, cabbage, cauliflower (transplants)', 'F', -12, -8], ['Fall lettuce, spinach, turnips, radishes', 'F', -8, -4], ['Garlic for next summer', 'F', 0, 6],
];
function secAlmGarden() {
  const fi = frzInfo(), now = Date.now();
  let body = '';
  if (!fi || fi.avgL == null || fi.avgF == null) body = `<p class="mute sm">Waiting for this spot's average freeze dates from NOAA (Winter and freeze).</p>`;
  else {
    const Y = 365.25 * 864e5, W = 7 * 864e5, nx = t => { while (t + 2 * W < now) t += Y; return t; }, Ls = nx(fi.avgL), Fs = nx(fi.avgF);
    const rows = GARDEN.map(([n, r, a, b]) => { let s = (r === 'L' ? fi.avgL : fi.avgF) + a * W, e = (r === 'L' ? fi.avgL : fi.avgF) + b * W; while (e < now) { s += Y; e += Y; } return { n, s, e, now: now >= s && now <= e }; }).sort((x, y) => x.s - y.s);
    const cur = rows.filter(r => r.now), up = rows.filter(r => !r.now && r.s > now).slice(0, 3);
    body = `<p class="sm">Average last spring freeze <b>${esc(fMD.format(Ls))}</b> · first fall freeze <b>${esc(fMD.format(Fs))}</b> · about <b>${Math.round(((fi.avgF + 365.25 * 864e5) - fi.avgL) / 864e5) % 366}</b> growing days in between.</p>
      ${cur.length ? `<p class="sm"><b class="c1">Plant now:</b> ${cur.map(r => `${esc(r.n)} (through ${esc(fMD.format(r.e))})`).join('; ')}.</p>` : '<p class="sm">Nothing in the garden calendar is due right now.</p>'}
      <table class="ltab"><tr><th>Crop</th><th>Window</th></tr>${rows.map(r => `<tr${r.now ? ' class="almhi"' : ''}><td>${esc(r.n)}</td><td>${esc(fMD.format(r.s))} – ${esc(fMD.format(r.e))}</td></tr>`).join('')}</table>
      ${up.length ? `<p class="mute sm">Coming up: ${up.map(r => `${esc(r.n.toLowerCase())} from ${esc(fMD.format(r.s))}`).join('; ')}.</p>` : ''}`;
  }
  /* Planting by the moon (folklore): above-ground crops while the moon grows, root crops while it shrinks */
  const a = moonAge(now), wax = a != null && a < 14.77, nf = S.phases.map(p => [p[0], Date.parse(p[1])]).find(p => p[1] > now && (p[0] === 'New Moon' || p[0] === 'Full Moon'));
  body += `<p class="sgh">Planting by the moon (folklore)</p><p class="sm">The moon is <b>${wax ? 'waxing' : 'waning'}</b> ${moonIcon(a)}. Tradition says to sow crops that bear above ground (beans, corn, squash, tomatoes, lettuce) while the moon grows, and root crops (potatoes, onions, carrots, beets) while it shrinks.${nf ? ` The ${wax ? 'root-crop' : 'above-ground'} window opens with the ${esc(nf[0].toLowerCase())} on ${esc(fMD.format(nf[1]))}.` : ''}</p>
    <p class="mute sm">Freeze dates are NOAA's averages for this spot (half the years freeze later in spring or earlier in fall), and crop timing is general guidance for Oklahoma gardens; check soil temperature before warm-season planting. Moon planting is folklore, kept for tradition; science hasn't found an effect.</p>
    <div class="btns"><button class="btn" data-act="jumpto" data-tab="weather" data-g="g-frz" data-id="sec-frz">Freeze report ›</button></div>`;
  return card('Garden calendar', body, '', 's-almgdn', fi && fi.avgL != null ? `Last spring freeze about ${esc(fMD.format(fi.avgL))}` : '');
}
/* Best fishing and hunting times (folklore, the solunar idea): major periods when the moon is overhead or underfoot,
   minor periods at moonrise and moonset; days near the new and full moon rate best. */
function secAlmFish() {
  const L = LX(); if (!L) return '';
  const now = Date.now(), rows = [];
  let best = null;
  for (let i = 0; i < 7; i++) {
    const t0 = midIn(now + i * 864e5, TZ), k = ymd(t0 + 12 * 36e5), [y, m, d] = k.split('-').map(Number), md = moonDay(t0, L.lat, L.lon), st = sunTimes(y, m, d, L.lat, L.lon), a = moonAge(t0 + 12 * 36e5);
    const ph = a == null ? 0 : Math.min(Math.abs(a), Math.abs(a - 14.77), Math.abs(a - 29.53));
    const maj = [md.hi, md.lo].filter(Boolean).sort((p, q) => p - q), min = [md.rise, md.set].filter(Boolean).sort((p, q) => p - q);
    let sc = ph <= 1.5 ? 4 : ph <= 3.5 ? 3 : ph <= 5.5 ? 2 : 1;
    if (st && maj.some(x => Math.abs(x - st.rise) < 90 * 6e4 || Math.abs(x - st.set) < 90 * 6e4)) sc = Math.min(4, sc + 1);
    if (!best || sc > best.sc) best = { sc, t: t0 + 12 * 36e5 };
    rows.push(`<tr${sc >= 4 ? ' class="almhi"' : ''}><td><b>${esc(i ? fD.format(t0 + 12 * 36e5) : 'Today')}</b> ${moonIcon(a)}</td><td>${maj.map(x => `${tm(x - 36e5)}–${tm(x + 36e5)}`).join('<br>') || '—'}</td><td>${min.map(x => `${tm(x - 18e5)}–${tm(x + 18e5)}`).join('<br>') || '—'}</td><td class="hud">${'★'.repeat(sc)}${'☆'.repeat(4 - sc)}</td></tr>`);
  }
  return card('Best fishing and hunting times', `<table class="ltab"><tr><th>Day</th><th>Major</th><th>Minor</th><th>Rating</th></tr>${rows.join('')}</table>
    <p class="mute sm">Folklore (the solunar idea): fish and game are said to move most when the moon is overhead or underfoot (major, about 2 hours) and at moonrise and moonset (minor, about 1 hour), and most of all near the new and full moon, especially when a major period lines up with sunrise or sunset. Worked out from the moon's position here. Weather often matters more: a falling barometer before a front is the old fishermen's favorite.</p>`,
    '', 's-almfish', best ? `Best day this week: ${esc(fD.format(best.t))} ${'★'.repeat(best.sc)}` : '');
}
/* Traditional weather sayings with what science says about them (sayings are traditional; the notes are ours) */
const LORE = [
  [0, 'Red sky at night, sailor\'s delight; red sky in morning, sailors take warning.', 'Often right here: weather moves west to east, so a red sunset means clear air to the west, while a red sunrise can mean clouds and moisture moving in.'],
  [0, 'Ring around the moon, rain soon.', 'Fair: the halo comes from high, thin ice clouds that often run 12 to 24 hours ahead of a storm system.'],
  [0, 'Clear moon, frost soon.', 'True: clear, calm nights let the ground lose heat fast, so frost forms more easily.'],
  [0, 'Mackerel sky and mares\' tails make tall ships carry low sails.', 'Fair: rippled and wispy high clouds often come ahead of a front and stronger wind.'],
  [0, 'When the leaves show their backs, it\'s going to rain.', 'Some truth: gusty, humid winds ahead of storms flip leaves over.'],
  [0, 'Rain before seven, clear by eleven.', 'Sometimes: many rain bands pass in a few hours, but not all.'],
  [0, 'Cows lying down means rain is coming.', 'No good evidence; cows lie down for many reasons.'],
  [12, 'If the ice will bear a goose before Christmas, it won\'t bear a duck after.', 'Folklore: an early freeze doesn\'t predict a mild late winter.'],
  [1, 'A January spring is worth nothing.', 'Fair as a warning: early warm spells in winter are often followed by cold snaps.'],
  [2, 'If Groundhog Day is bright and clear, there\'ll be two winters in the year.', 'No skill: the famous groundhog\'s calls match the weather only about 4 times in 10.'],
  [3, 'March comes in like a lion and goes out like a lamb.', 'A pattern, not a forecast: March often swings between stormy and mild here.'],
  [4, 'April showers bring May flowers.', 'Mostly true for plants; in Oklahoma, May is also the peak of tornado season.'],
  [5, 'Mist in May, heat in June, makes the harvest come right soon.', 'Folklore; warm, humid late spring does favor fast crop growth.'],
  [6, 'When the dew is on the grass, rain will never come to pass.', 'Fair for the next few hours: heavy dew means a clear, calm night.'],
  [7, 'Count a cricket\'s chirps in 14 seconds and add 40 to get the temperature.', 'Close: field crickets chirp faster when warm, and this gets within a few degrees.'],
  [8, 'Dog days bright and clear indicate a happy year.', 'Folklore; no link between August weather and the year ahead.'],
  [9, 'September dries up wells or breaks down bridges.', 'A fair picture: early fall can bring drought or tropical-moisture floods.'],
  [10, 'Thick husks on the corn, a cold winter will be born.', 'No skill: husk thickness reflects the growing season, not the coming winter.'],
  [11, 'Onion skins very thin, mild winter coming in.', 'Folklore; onion skins tell you about the summer they grew in.'],
];
function secAlmLore() {
  const m = +ymd(Date.now()).slice(5, 7), mine = LORE.filter(x => x[0] === m), gen = LORE.filter(x => !x[0]), pick = [...mine, ...[0, 1].map(i => gen[(m * 2 + i) % gen.length])];
  return card('Weather lore for the month', pick.map(([, s, n]) => `<p class="sm"><b>"${esc(s)}"</b><br><span class="mute">${esc(n)}</span></p>`).join('') + '<p class="mute sm">Traditional sayings; the notes are what weather science says about them.</p>', '', 's-almlore', '');
}
/* Due dates from a breeding date, using average gestation and incubation lengths */
const GEST = [['Cow', 283], ['Horse', 340], ['Donkey', 365], ['Goat', 150], ['Sheep', 147], ['Pig', 114], ['Llama or alpaca', 345], ['Dog', 63], ['Cat', 65], ['Rabbit', 31], ['Chicken eggs (incubation)', 21], ['Duck and turkey eggs (incubation)', 28]];
let ALMBRED = '';
function secAlmLive() {
  const k = ALMBRED || ymd(Date.now()), t = Date.parse(k + 'T12:00:00Z');
  return card('Livestock due dates', `<p class="sm"><label>Bred or set on <input type="date" data-alm="bred" value="${esc(k)}"></label></p><table class="ltab"><tr><th>Animal</th><th>Days</th><th>Due about</th></tr>${GEST.map(([n, d]) => `<tr><td>${esc(n)}</td><td>${d}</td><td>${esc(new Date(t + d * 864e5).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</td></tr>`).join('')}</table><p class="mute sm">Average lengths; individual animals and breeds vary by a week or more (horses by several weeks). Ask your vet for the real plan.</p>`, '', 's-almlive', '');
}
/* ---------- 4.8.1: earthquakes from the USGS (added by request; the app's one non-NOAA government source) ---------- */
const USGSQ = 'https://earthquake.usgs.gov/fdsnws/event/1/';
const qf = f => { const p = f.properties || {}, c = (f.geometry || {}).coordinates || []; if (p.mag == null || c.length < 2) return null; return { id: f.id, m: +p.mag, t: p.time, place: p.place || '', lon: +c[0], lat: +c[1], dep: c[2], url: p.url || '', felt: p.felt || 0, mmi: p.mmi, ts: p.tsunami, type: p.type || 'earthquake' }; };
/* The last 7 days within about 300 miles every 15 minutes; 30-day totals ride along (two tiny requests) */
async function jQuake() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const ll = `latitude=${L.lat.toFixed(3)}&longitude=${L.lon.toFixed(3)}`, d7 = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 19), d30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 19);
  const j = await getJ(`${USGSQ}query?format=geojson&${ll}&maxradiuskm=500&minmagnitude=1.5&starttime=${d7}&orderby=time&limit=300`);
  const [n30, top30, big] = await Promise.all([
    get(`${USGSQ}count?format=text&${ll}&maxradiuskm=161&minmagnitude=1.5&starttime=${d30}`).then(x => +String(x).trim()).catch(() => null),
    getJ(`${USGSQ}query?format=geojson&${ll}&maxradiuskm=161&minmagnitude=1.5&starttime=${d30}&orderby=magnitude&limit=1`).then(x => qf((x.features || [])[0] || {})).catch(() => null),
    getJ('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson').then(x => (x.features || []).map(qf).filter(Boolean)).catch(() => []),
  ]);
  return { loc: locKey(), q: (j.features || []).map(qf).filter(Boolean), n30, top30, big };
}
/* Hours for the last two days, then days */
const qAgo = t => (Date.now() - t) < 48 * 36e5 ? ago(t) : `${Math.round((Date.now() - t) / 864e5)} days ago`;
const QD = () => ST.quake.d && ST.quake.d.loc === locKey() ? ST.quake.d : null;
/* Distance (mi) and direction from your spot */
function qRel(e) { const L = LX(), cl = Math.cos(L.lat * Math.PI / 180), dx = (e.lon - L.lon) * cl, dy = e.lat - L.lat; return { mi: Math.round(Math.hypot(dx, dy) * 69.1), dir: cardinal((Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360) }; }
const qCl = m => m >= 5 ? 'c3' : m >= 4 ? 'c2' : m >= 2.5 ? 'c1' : 'c0';
const qWhat = m => m >= 6 ? 'strong: damage over a wide area near the epicenter' : m >= 5 ? 'moderate: can damage buildings near the epicenter' : m >= 4 ? 'light: rattles windows and shelves; widely felt' : m >= 3 ? 'minor: often felt nearby, like a passing truck' : m >= 2.5 ? 'small: sometimes felt close by' : 'tiny: picked up by instruments, rarely felt';
/* The quake worth a heads-up: 2.5+ within 50 miles or 4+ within 150 miles in the last day */
function quakeNear(h = 24) {
  const d = QD(); if (!d || !LX()) return null;
  const c = d.q.filter(e => Date.now() - e.t < h * 36e5).map(e => Object.assign({}, e, qRel(e))).filter(e => (e.m >= 2.5 && e.mi <= 50) || (e.m >= 4 && e.mi <= 150));
  return c.sort((a, b) => b.m - a.m)[0] || null;
}
function secQuake() {
  const d = QD(); if (!LX()) return '';
  if (!d) return card('Earthquakes', stat('quake'), '', 's-quake');
  const now = Date.now(), Q = d.q.map(e => Object.assign({}, e, qRel(e))), near = Q.filter(e => e.mi <= 100), day = near.filter(e => now - e.t < 864e5), big = day.reduce((a, b) => !a || b.m > a.m ? b : a, null);
  const row = e => `<tr><td><b class="hud ${qCl(e.m)}">M${e.m.toFixed(1)}</b></td><td>${esc(e.place)}<br><span class="mute">${e.mi} mi ${e.dir} of you · ${esc(qAgo(e.t))} · ${Math.round((e.dep || 0) * 0.621)} mi deep${e.felt ? ` · felt by ${e.felt}` : ''}${e.type !== 'earthquake' ? ` · ${esc(e.type)}` : ''}</span></td><td>${e.url ? `<a href="${esc(e.url)}">USGS ↗</a>` : ''}</td></tr>`;
  const list = near.slice(0, 12), wk = Q.filter(e => e.m >= 4 && e.mi > 100).slice(0, 3);
  const body = `<p class="sm">${day.length ? `<b>${day.length}</b> quake${day.length === 1 ? '' : 's'} within 100 miles in the last day; largest <b class="${qCl(big.m)}">M${big.m.toFixed(1)}</b>, ${esc(big.place)} (${big.mi} mi ${big.dir}, ${esc(qAgo(big.t))}).` : 'No quakes of magnitude 1.5 or more within 100 miles in the last day.'}
    ${d.n30 != null ? ` Last 30 days within 100 miles: <b>${d.n30}</b>${d.top30 ? `, largest M${d.top30.m.toFixed(1)} on ${esc(fMD.format(d.top30.t))} (${esc(d.top30.place)})` : ''}.` : ''}</p>
    ${list.length ? `<table class="ltab"><tr><th>Size</th><th>Where and when (last 7 days, within 100 mi)</th><th></th></tr>${list.map(row).join('')}</table>` : ''}
    ${wk.length ? `<p class="sgh">Farther away (up to 300 mi), magnitude 4+</p><table class="ltab">${wk.map(row).join('')}</table>` : ''}
    ${d.big.length ? `<p class="sgh">Significant worldwide this week</p><ul class="b sm">${d.big.slice(0, 4).map(e => `<li><b class="${qCl(e.m)}">M${e.m.toFixed(1)}</b> ${esc(e.place)}, ${esc(qAgo(e.t))}${e.ts ? ' · tsunami flag' : ''}${e.url ? ` <a href="${esc(e.url)}">USGS ↗</a>` : ''}</li>`).join('')}</ul>` : ''}
    <p class="mute sm">Sizes: ${['M2.5: ' + qWhat(2.5), 'M3: ' + qWhat(3), 'M4: ' + qWhat(4), 'M5: ' + qWhat(5)].map(esc).join(' · ')}. Felt counts are "Did You Feel It?" reports to the USGS.${STATE() === 'OK' ? ' Most of Oklahoma\'s quakes since 2009 have been linked by the USGS and the Oklahoma Geological Survey to deep wastewater disposal from oil and gas production; they dropped after disposal limits starting in 2015.' : ''} Data: U.S. Geological Survey, refreshed every 15 minutes while the app is open.</p>
    <div class="btns"><button class="btn" data-act="qkmap">Show on the radar map</button><a class="btn" href="https://earthquake.usgs.gov/earthquakes/eventpage/tellus">Felt one? Tell the USGS ↗</a></div>`;
  return card('Earthquakes', body, '', 's-quake', day.length ? `${day.length} in the last day · largest M${big.m.toFixed(1)} ${big.mi} mi ${big.dir}` : `Quiet within 100 miles today${d.n30 != null ? ` · ${d.n30} in 30 days` : ''}`);
}
/* Epicenters on the radar map: size by magnitude, color by age (red today, orange 1-3 days, yellow 3-7 days) */
function quakeMarks(layer) {
  const d = QD(); if (!mlOn('qk') || !d || !window.L) return;
  const now = Date.now();
  for (const e of d.q) {
    const age = (now - e.t) / 864e5, col = age < 1 ? '#ff3b3b' : age < 3 ? '#ff8a1f' : '#ffd23f', r = qRel(e);
    L.circleMarker([e.lat, e.lon], { radius: Math.max(3, 2 + e.m * 2.2), color: '#050b10', weight: 1, fillColor: col, fillOpacity: 0.85, pane: 'pqk' })
      .bindPopup(`<b>M${e.m.toFixed(1)} ${esc(e.type)}</b><br>${esc(e.place)}<br><span class="mute">${esc(qAgo(e.t))} · ${Math.round((e.dep || 0) * 0.621)} mi deep · ${r.mi} mi ${r.dir} of you${e.felt ? ` · felt by ${e.felt}` : ''}</span><br><span class="sm">${esc(qWhat(e.m))}</span>${e.url ? `<br><a href="${esc(e.url)}">USGS details ↗</a>` : ''}`).addTo(layer);
  }
}
function skyEvents() {
  const now = Date.now(), ev = [];
  S.showers.forEach(([n, a, p, b, note]) => ev.push({ n: n + ' meteor shower', a: Date.parse(a + 'T12:00:00Z'), p: Date.parse(p), b: Date.parse(b + 'T12:00:00Z'), note }));
  S.eclipses.forEach(([n, p, note]) => ev.push({ n, p: Date.parse(p), note }));
  S.seasons.forEach(([n, p]) => ev.push({ n, p: Date.parse(p) }));
  S.opp.forEach(([n, p]) => ev.push({ n: n + ' at opposition', p: Date.parse(p + 'T12:00:00Z'), note: 'Best all-night viewing' }));
  S.phases.forEach(([n, p]) => ev.push({ n, p: Date.parse(p), moon: 1 }));
  S.conj.forEach(([n, p, sep]) => ev.push({ n: n + ' conjunction', p: Date.parse(p), note: sep + '° apart' }));
  return ev.filter(e => (e.b || e.p) >= now - 864e5).sort((x, y) => x.p - y.p);
}
function zod(si) {
  const today = ymd(Date.now()), idx = Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(S.moonSign.start + 'T12:00:00Z')) / 864e5);
  const ms = parseInt(S.moonSign.s[idx] || '0', 16), r = { Career: 2, Finance: 2, Relationships: 2, Energy: 2, Stress: 2 }, why = [], a = (ms - si + 12) % 12;
  if (a === 0) { r.Energy += 2; r.Relationships++; why.push('Moon in ' + SIGNS[ms]); }
  else if (a === 4 || a === 8) { r.Energy++; r.Relationships++; r.Career++; why.push('Moon trine from ' + SIGNS[ms]); }
  else if (a === 2 || a === 10) { r.Relationships++; r.Finance++; why.push('Moon sextile from ' + SIGNS[ms]); }
  else if (a === 3 || a === 9) { r.Stress--; r.Energy--; why.push('Moon square from ' + SIGNS[ms]); }
  else if (a === 6) { r.Relationships--; r.Stress--; why.push('Moon opposite in ' + SIGNS[ms]); }
  else why.push('Moon in ' + SIGNS[ms]);
  if (rxActive('Mercury')) { r.Career--; r.Finance--; why.push('Mercury retrograde'); }
  const rl = ['Mars','Venus','Mercury',null,null,'Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'][si];
  if (rl && rxActive(rl)) { r.Energy--; why.push('ruler ' + rl + ' retrograde'); }
  const ju = signOf('Jupiter'), sa = signOf('Saturn'), su = signOf('Sun');
  if (ju === si) { r.Career++; r.Finance++; why.push('Jupiter in ' + SIGNS[si]); } else if (ju != null && (ju - si + 12) % 4 === 0) { r.Finance++; why.push('Jupiter trine from ' + SIGNS[ju]); }
  if (rxActive('Jupiter') && (ju === si)) { r.Career--; why.push('Jupiter retrograde'); }
  if (sa === si) { r.Stress--; why.push('Saturn in ' + SIGNS[si]); } else if (sa != null && [3, 9].includes((sa - si + 12) % 12)) { r.Stress--; why.push('Saturn square from ' + SIGNS[sa]); }
  if (su != null && (su - si + 12) % 4 === 0) { r.Energy++; why.push('Sun in ' + SIGNS[su] + ' (same element)'); }
  for (const k in r) r[k] = Math.max(0, Math.min(4, r[k]));
  const avg = Object.values(r).reduce((x, y) => x + y, 0) / 5;
  return { r, score: Math.round(avg / 4 * 20) / 2, why };
}

/* Daily horoscopes for all 12 signs, written from the real sky (Moon sign and phase, Sun, Mercury, Venus, Mars,
   Jupiter and Saturn signs, retrogrades) in sky.js. Same text all day, new text each day. Entertainment only. */
const GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(g => g + '︎');
const SDATES = ['Mar 21 – Apr 19', 'Apr 20 – May 20', 'May 21 – Jun 20', 'Jun 21 – Jul 22', 'Jul 23 – Aug 22', 'Aug 23 – Sep 22', 'Sep 23 – Oct 22', 'Oct 23 – Nov 21', 'Nov 22 – Dec 21', 'Dec 22 – Jan 19', 'Jan 20 – Feb 18', 'Feb 19 – Mar 20'];
const ELEM = ['fire', 'earth', 'air', 'water'];
const LUCKC = { fire: ['red', 'orange', 'gold', 'crimson'], earth: ['green', 'brown', 'olive', 'sand'], air: ['sky blue', 'silver', 'lavender', 'white'], water: ['sea green', 'navy', 'violet', 'teal'] };
const ASP = a => ['conj', 'semi', 'sext', 'sq', 'tri', 'quin', 'opp', 'quin', 'tri', 'sq', 'sext', 'semi'][a];
function seeded(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const HT = {
  moon: {
    conj: ['The Moon is in {S} today, so your feelings run close to the surface and people notice you.', 'With the Moon in your sign, you set the mood wherever you go. Lead with what you want.', 'The Moon in {S} puts you in the spotlight emotionally; trust your gut on quick calls.'],
    tri: ['The Moon in {M}, a fellow {E} sign, keeps the day flowing; things you try tend to land.', 'An easy Moon in {M} gives you a lift: good timing, good company and fewer snags.', 'The Moon in {M} works with you today, so lean into plans you have been putting off.'],
    sext: ['The Moon in {M} opens small doors: a message, an invitation or a useful tip.', 'Friendly energy from the Moon in {M} helps conversations go your way.', 'The Moon in {M} favors teamwork; one good conversation can change your week.'],
    sq: ['The Moon in {M} rubs against your plans, so expect a little friction and build in extra time.', 'A tense Moon in {M} can make small things feel big; pause before you react.', 'The Moon in {M} tests your patience today. Pick one priority and let the rest wait.'],
    opp: ['The Moon sits opposite you in {M}, so other people\'s needs come first today.', 'With the Moon across the sky in {M}, partners and close friends hold the key. Meet them halfway.', 'The Moon in {M} mirrors you back; a disagreement may show you what you really want.'],
    semi: ['The Moon in {M} asks for small adjustments rather than big moves.', 'A low-key Moon in {M} rewards tidying up details and finishing small tasks.'],
    quin: ['The Moon in {M} sits at an awkward angle, so plans may need a rework halfway through.', 'The Moon in {M} nudges you to be flexible; the first plan is not always the best one.'],
  },
  phase: { 'New Moon': 'A new Moon means a fresh start, so it\'s a good day to begin something.', 'Waxing Crescent': 'The Moon is growing; small first steps add up fast now.', 'First Quarter': 'First-quarter Moon: push through the first obstacle instead of starting over.', 'Waxing Gibbous': 'The Moon is nearly full, so refine and polish what you have been building.', 'Full Moon': 'Full Moon energy can bring things to a head; finish what\'s almost done.', 'Waning Gibbous': 'Past the full Moon: share what you have learned and say thank you.', 'Last Quarter': 'Last-quarter Moon: let go of a plan that is not working.', 'Waning Crescent': 'The Moon is waning, so rest, clear out and tie up loose ends.' },
  love: {
    conj: ['Venus in your sign makes you magnetic; say yes to plans and let people come to you.', 'With Venus in {S}, charm comes easily. A compliment goes a long way.'],
    good: ['Venus in {V} smooths things over in love and friendship.', 'Venus in {V} favors warm talks and small surprises for someone you care about.'],
    hard: ['Venus in {V} can make you want more than you are getting; talk it through instead of keeping score.', 'Venus in {V} asks for patience. Don\'t read too much into a short reply.'],
    plain: ['Small gestures count for more than big ones today.', 'Relationships run steady; a quick check-in with someone close keeps it that way.', 'Single or not, it\'s a good day to be direct about what you want.'],
  },
  work: {
    rx: ['Mercury is retrograde, so reread messages and back up files before you send or sign anything.', 'With Mercury retrograde, expect delays and mixed signals; confirm times and details twice.'],
    marsIn: ['Mars in your sign gives you drive; aim it at one big task instead of five small ones.'],
    marsGood: ['Mars in {R} backs your effort, so physical work and workouts go well.'],
    marsHard: ['Mars in {R} can make you impatient at work; pick your battles.'],
    jup: ['Jupiter in {J} favors growth: pitch the idea or ask about the opportunity.', 'Luck is on your side with Jupiter in {J}; aim a little higher than usual.'],
    jupRx: ['Jupiter is retrograde, so review long-range plans before you launch new ones.'],
    sat: ['Saturn in {T} asks for patience and paperwork; slow and careful wins today.', 'Saturn in {T} adds weight to responsibilities. Do the boring task first.'],
    plain: ['Things move at their usual pace; steady effort wins.', 'A good day to clear your to-do list before taking on anything new.', 'Money matters are calm; stick to the budget and you\'ll be glad you did.'],
  },
  sun: { in: 'It\'s your season: the Sun in {S} puts you front and center, so make the most of it.', opp: 'The Sun across the zodiac in {U} highlights partnerships and teamwork.' },
  tip: { Career: 'Tip: finish before you start something new.', Finance: 'Tip: hold off on impulse buys for a day.', Relationships: 'Tip: listen first, then answer.', Energy: 'Tip: get to bed early and keep the evening light.', Stress: 'Tip: build a quiet half hour into your day.', none: 'Tip: say yes to something new.' },
};
function horo(si) {
  const day = ymd(Date.now()), rnd = seeded(day + ':' + si), pick = a => a[Math.floor(rnd() * a.length)];
  const z = zod(si), r = Object.assign({}, z.r), why = z.why.slice();
  const idx = Math.round((Date.parse(day + 'T12:00:00Z') - Date.parse(S.moonSign.start + 'T12:00:00Z')) / 864e5), ms = parseInt(S.moonSign.s[idx] || '0', 16);
  const sg = n => signOf(n), asp = p => p == null ? null : ASP((p - si + 12) % 12), fill = t => t.replace(/\{S\}/g, SIGNS[si]).replace(/\{M\}/g, SIGNS[ms]).replace(/\{E\}/g, ELEM[si % 4]).replace(/\{V\}/g, SIGNS[sg('Venus')] || '').replace(/\{R\}/g, SIGNS[sg('Mars')] || '').replace(/\{J\}/g, SIGNS[sg('Jupiter')] || '').replace(/\{T\}/g, SIGNS[sg('Saturn')] || '').replace(/\{U\}/g, SIGNS[sg('Sun')] || '');
  const ve = asp(sg('Venus')), ma = asp(sg('Mars')), ju = asp(sg('Jupiter')), sa = asp(sg('Saturn')), su = asp(sg('Sun'));
  if (ve === 'conj') { r.Relationships++; why.push('Venus in ' + SIGNS[si]); } else if (ve === 'tri' || ve === 'sext') { r.Relationships++; why.push('Venus ' + (ve === 'tri' ? 'trine' : 'sextile') + ' from ' + SIGNS[sg('Venus')]); } else if (ve === 'sq' || ve === 'opp') { r.Relationships--; why.push('Venus ' + (ve === 'sq' ? 'square' : 'opposite') + ' from ' + SIGNS[sg('Venus')]); }
  if (ma === 'conj') { r.Energy++; why.push('Mars in ' + SIGNS[si]); } else if (ma === 'tri' || ma === 'sext') { r.Energy++; why.push('Mars supportive from ' + SIGNS[sg('Mars')]); } else if (ma === 'sq' || ma === 'opp') { r.Stress--; why.push('Mars tense from ' + SIGNS[sg('Mars')]); }
  for (const k in r) r[k] = Math.max(0, Math.min(4, r[k]));
  const score = Math.round(Object.values(r).reduce((x, y) => x + y, 0) / 5 / 4 * 20) / 2;
  const mood = score >= 8 ? 'A standout day' : score >= 6.5 ? 'A good day' : score >= 5 ? 'A steady day' : score >= 3.5 ? 'A mixed day' : 'A day to take it slow';
  const ma0 = ASP((ms - si + 12) % 12), m = moonNow(), lines = [fill(pick(HT.moon[ma0])), HT.phase[m.name] || ''];
  if (su === 'conj') lines.push(fill(HT.sun.in)); else if (su === 'opp') lines.push(fill(HT.sun.opp));
  const love = fill(ve === 'conj' ? pick(HT.love.conj) : ve === 'tri' || ve === 'sext' ? pick(HT.love.good) : ve === 'sq' || ve === 'opp' ? pick(HT.love.hard) : pick(HT.love.plain));
  const W = HT.work, work = fill(rxActive('Mercury') ? pick(W.rx) : ma === 'conj' ? pick(W.marsIn) : (ju === 'conj' || ju === 'tri') ? pick(rxActive('Jupiter') ? W.jupRx : W.jup) : (sa === 'conj' || sa === 'sq') ? pick(W.sat) : ma === 'tri' || ma === 'sext' ? pick(W.marsGood) : ma === 'sq' || ma === 'opp' ? pick(W.marsHard) : pick(W.plain));
  const low = Object.entries(r).filter(([k]) => k !== 'Stress').concat([['Stress', r.Stress]]).sort((a, b) => a[1] - b[1])[0];
  const tip = low[1] <= 1 ? HT.tip[low[0]] : HT.tip.none;
  return { si, r, score, mood, why, text: lines.filter(Boolean).join(' '), love, work, tip, num: 1 + Math.floor(rnd() * 99), color: pick(LUCKC[ELEM[si % 4]]), moon: SIGNS[ms] };
}

/* ---------- Briefing ---------- */
const safe = (f, D) => { try { return f(D); } catch (e) { return card('Section offline', `<p class="empty">${esc(e.message)}</p>`); } };
/* icons: symbols live in index.html */
const ico = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
function wx(sf, day) {
  const s = String(sf || '');
  if (/thunder|t-storm|tstm/i.test(s)) return 'i-storm';
  if (/snow|flurr|blizzard/i.test(s)) return 'i-snow';
  if (/sleet|freezing|ice pellet|wintry/i.test(s)) return 'i-sleet';
  if (/rain|shower|drizzle/i.test(s)) return 'i-rain';
  if (/fog|haze|smoke|mist|dust/i.test(s)) return 'i-fog';
  if (/partly|few clouds|scattered clouds/i.test(s)) return day ? 'i-pcday' : 'i-pcnight';
  if (/cloudy|overcast|clouds/i.test(s)) return 'i-cloud';
  if (/sunny|clear|fair/i.test(s)) return day ? 'i-sun' : 'i-moon';
  if (/wind|breezy|blustery/i.test(s)) return 'i-wind';
  return day ? 'i-pcday' : 'i-pcnight';
}
const ready = () => !!(ST.alerts.d && (ST.spc.d || ST.hourly.d));
const curHour = D => { const n = Date.now(); return D.hp.find(h => h.t <= n && h.t + 36e5 > n) || D.hp[0]; };
function hiLoTxt() {
  const ps = (ST.fcst.d && ST.fcst.d.properties.periods) || []; if (!ps.length) return '';
  const d = ps.find(p => p.isDaytime), n = ps.find(p => !p.isDaytime);
  if (!ps[0].isDaytime) return `Low ${dg(n.temperature)} tonight${d ? ` · High ${dg(d.temperature)} ${fD.format(new Date(d.startTime))}` : ''}`;
  return `High ${dg(d.temperature)}${n ? ` · Low ${dg(n.temperature)} tonight` : ''}`;
}
const msx = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
function secHero(D) {
  const o = stationObs().find(x => val(x.temperature) != null), ch = curHour(D), day = ch ? ch.day : true;
  const C = 2 * Math.PI * 52, on = C * D.score / 100;
  let now;
  if (!o) now = `<div class="hnow">${stat('obs')}</div>`;
  else {
    const T = c2f(val(o.temperature)), fl = c2f(val(o.windChill) ?? val(o.heatIndex)), ws = kmh(val(o.windSpeed)), wg = kmh(val(o.windGust)), f = o._fill, star = k => f[k] ? '<sup class="c1">*</sup>' : '';
    const sky = o.textDescription || (ch && ch.sf) || '', hl = xOn('words') ? '' : hiLoTxt(), vis = val(o.visibility) != null ? val(o.visibility) / 1609.34 : null, pt = presTrend(o), cg = ceilingFt(o);
    const tiles = [
      ['m_wind', () => msx('Wind, ' + wu(), ws == null ? '—' : ws === 0 ? 'Calm' : `${cardinal(val(o.windDirection))} ${sp(ws)}${wg ? ' G' + sp(wg) : ''}`)],
      ['m_hum', () => msx('Humidity', fx(val(o.relativeHumidity), 0, '%') + star('relativeHumidity'))],
      ['m_dew', () => msx('Dewpoint', dg(c2f(val(o.dewpoint))) + star('dewpoint'))],
      ['m_prs', () => msx('Pressure' + (pt ? ', ' + pt.w : ''), val(o.barometricPressure) ? prs(val(o.barometricPressure)).replace(/ (inHg|hPa)$/, '<small> $1</small>') + (pt ? ` <span class="ptr" aria-hidden="true">${pt.a}</span>` : '') + star('barometricPressure') : '—')],
      ['m_vis', () => msx('Visibility', vis == null ? '—' : vis >= 9.95 ? '10+ mi' : fx(vis, vis < 3 ? 1 : 0, ' mi'))],
      ['m_ceil', () => msx('Cloud ceiling', cg === undefined ? '—' : cg === null ? 'None' : cg.toLocaleString('en-US') + ' ft')]
    ].filter(([k]) => xOn(k)).map(([, h]) => h()).join('');
    now = `<div class="hnow">${ico(wx(sky, day), 'wxi')}<b class="htemp hud">${dg(T)}</b><div class="hdesc"><b>${esc(sky || '—')}</b><span>Feels like ${dg(fl ?? T)}</span>${hl ? `<span>${hl}</span>` : ''}</div></div>
    ${tiles ? `<div class="hms">${tiles}</div>` : ''}${xOn('stn') ? `<p class="hsrc">${esc(o._n)} (${esc(o._id)}), ${o._mi} mi away, ${tm(o.timestamp)}${tiles.includes('<sup') ? '. <span class="c1">*</span> From its hourly report' : ''}</p>` : ''}`;
  }
  return `<section class="card hero2" id="s-hero">${xOn('motif') && PREFS.theme !== 'hc' && MOTIF[thmNow()] ? `<svg class="motif" viewBox="0 0 64 64" aria-hidden="true">${MOTIF[thmNow()]}</svg>` : ''}<div class="hbar"><button class="locb" data-act="go" data-t="loc" aria-label="Location: ${esc(LNF())}. Change">${ico(FOLLOW ? 'ui-target' : 'ui-pin')}${esc(FOLLOW ? (ME && ME.name ? 'You · ' + ME.name : 'Your location') : LNF())}</button>${xOn('jbtn') ? `<button class="icb" data-act="jnote" aria-label="Write a weather journal note">${ico('ui-note')}</button>` : ''}${shareBtn('now', 'Share the forecast')}<button class="icb" data-act="sset" data-t="brief" aria-label="Choose what shows">${ico('ui-sliders')}</button></div>${now}${(() => { const g = glance(D); SHR.now = () => { const o = stationObs().find(x => val(x.temperature) != null); return [`Weather for ${LNF()}`, `${LNF()}: ${o ? dg(c2f(val(o.temperature))) + (o.textDescription ? ' and ' + lc1(o.textDescription) : '') + ' now. ' : ''}${g} (NOAA data, via Metroid Weather)`]; }; return g && xOn('words') ? `<p class="glance">${esc(g)}</p>` : ''; })()}
  ${!xOn('ready') || !ready() ? '</section>' : `<div class="hstat s${D.now}"><svg viewBox="0 0 120 120" class="ring" role="img" aria-label="Readiness ${D.score} of 100"><circle cx="60" cy="60" r="52" fill="none" style="stroke:var(--track)" stroke-width="11"/><circle cx="60" cy="60" r="52" fill="none" stroke="var(--l${D.now})" stroke-width="11" stroke-linecap="round" stroke-dasharray="${on.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/><text x="60" y="73" text-anchor="middle" class="rn">${D.score}</text></svg>
  <div class="hx"><div class="lvr"><span>Now</span>${pill(D.now)}<span>Next 48 hours</span>${pill(D.peak)}</div><p class="hd">${esc(D.head)}</p><p class="mute sm">Readiness ${D.score} ${lbl(D.score)}${D.scorePeak < D.score ? ` → ${D.scorePeak} ${lbl(D.scorePeak)} at peak` : ''}</p></div></div></section>`}`;
}
function jumps() {
  const on = id => !PREFS.hide.includes(id);
  const J = [['s-hours', 'Hours', on('hours')], ['s-days', '7-day', on('days')], ['s-plan', 'Plan', on('adv')], ['s-sun', 'Sun & moon', on('sun')], ...NOWG.map(g => [g.id, g.j, g.ids.some(on)])];
  return `<div class="jump">${J.filter(x => x[2]).map(([id, n]) => `<button data-act="jump" data-id="${id}">${n}</button>`).join('')}</div>`;
}
const TZN = { 'Severe Weather': ['Severe', 'hz-severe'], Tornado: ['Tornado', 'hz-tornado'], Flood: ['Flood', 'hz-flood'], Wildfire: ['Fire', 'hz-fire'], Wind: ['Wind', 'hz-wind'], Lightning: ['Lightning', 'hz-bolt'], 'Air Quality': ['Air', 'hz-air'], 'Winter Weather': ['Winter', 'hz-snow'], Travel: ['Travel', 'hz-car'], 'Space Weather': ['Space', 'hz-space'] };
let THSEL = null;
function secThreatGrid(D) {
  const NM = 'Hazards, next 48 hours'; if (!ready()) return card(NM, stat('spc'), '', 's-threat');
  const T = D.T.map((t, i) => [t, i]), tiles = xOn('thgrid');
  const grid = !tiles ? '' : `<div class="tg5">${T.map(([t, i]) => { const z = TZN[t.n] || [t.n, 'hz-severe'], fut = t.peak > t.now; return `<button class="tc v${t.peak}${fut ? ' fut' : ''}${THSEL === i ? ' sel' : ''}" data-act="thr" data-t="${i}" aria-label="${esc(t.n)}: now ${LVN[t.now]}, next 48 hours ${LVN[t.peak]}">${ico(z[1])}<span>${z[0]}</span>${fut ? `<i class="up c${t.peak}" aria-hidden="true">▲</i>` : ''}</button>`; }).join('')}</div>`;
  const up = T.filter(([t, i]) => t.peak >= 1 || (tiles && i === THSEL)).sort((a, b) => (b[1] === THSEL) - (a[1] === THSEL) || b[0].peak - a[0].peak || b[0].now - a[0].now), rest = T.filter(([t]) => t.peak < 1);
  const li = ([t, i]) => `<li class="${tiles && i === THSEL ? 'sel' : ''}"><div class="tr"><b>${esc(t.n)}</b>${t.peak > t.now ? `${t.now ? pill(t.now) + '<span class="mute sm">then</span>' : ''}${pill(t.peak)}<span class="mute sm">later</span>` : pill(t.peak)}</div><p>${esc(t.why)}</p></li>`;
  const none = 'Nothing to watch for in the next 48 hours';
  return card(NM, `${grid}${up.length ? `<ul class="tl">${up.map(li).join('')}</ul>` : `<p>${none}.</p>`}${rest.length && !tiles ? det('thr-rest', `${up.length ? `${rest.length} others are green` : 'See all 10'}`, `<ul class="tl">${rest.map(li).join('')}</ul>`) : ''}<p class="mute sm">Levels run Green, Yellow, Orange, Red, Omega. Each shows the highest level in the next 48 hours; "later" means it hasn't arrived yet.${tiles ? ' A dashed outline and ▲ mean the same on the tiles. Tap a tile for its reasoning.' : ''}</p>`, '', 's-threat', up.length ? up.slice(0, 3).map(([t]) => `${t.n} ${LVN[t.peak].toLowerCase()}`).join(' · ') + (up.length > 3 ? ` · +${up.length - 3} more` : '') : none);
}

/* 72-hour chart with a scrubber and a wind row */
let HSEL = null, HC = null;
const gAt = (sr, t) => { const x = (sr || []).find(x => x.t <= t && t < x.t + x.h * 36e5); return x ? x.v : null; };
function hrdTxt(h) {
  const n = Date.now(), isNow = h.t <= n && h.t + 36e5 > n, G = ST.grid.d, fl = G ? gAt(G.app, h.t) : null, gu = G ? gAt(G.gust, h.t) : null;
  const ex = [fl != null ? `Feels <b>${dg(fl)}</b>` : null, gu != null && gu >= 10 ? `Gusts <b>${spU(gu)}</b>` : null, h.rh != null ? `Humidity <b>${h.rh}%</b>` : null, h.dp != null ? `Dew <b>${dg(h.dp)}</b>` : null].filter(Boolean);
  return `${ico(wx(h.sf, h.day))}<b class="ht hud">${dg(h.T)}</b><div class="hm"><b>${isNow ? 'Now' : fD.format(h.t) + ' ' + fHM(h.t)}</b><span>${esc(h.sf)}</span></div><div class="hx2">Rain ${h.pop}%<br>Wind ${h.w ? esc(h.wd || '') + ' ' + spU(h.w) : 'calm'}</div>${ex.length ? `<div class="hx3">${ex.map(x => `<span>${x}</span>`).join('')}</div>` : ''}`;
}
function secHours(D) {
  const now = Date.now(), H = D.hp.filter(h => h.t + 36e5 > now).slice(0, 72), n = H.length;
  if (n < 2) { HC = null; return card('Next 72 hours', stat('hourly'), '', 's-hours'); }
  const mw = ($('#main') && $('#main').clientWidth) || 380, W = Math.round(Math.max(260, Math.min(700, mw - 54))), Hh = 200;
  const L = 6, R = 6, st = (W - L - R) / n, X = i => L + (i + .5) * st;
  const Ts = H.map(h => h.T), lo = Math.min(...Ts), hi = Math.max(...Ts), span = Math.max(8, hi - lo), top = (hi + lo) / 2 + span / 2;
  const yT = v => 42 + (top - v) / span * 56, base = 150, ph = 30;
  let si = H.findIndex(h => h.t === HSEL); if (si < 0) { si = Math.min(1, n - 1); HSEL = null; }
  HC = { H, X, yT, W, L, st, n, i: si };
  const f1 = v => v.toFixed(1), line = H.map((h, i) => `${i ? 'L' : 'M'}${f1(X(i))} ${f1(yT(h.T))}`).join(' ');
  const k = st * 3 >= 20 ? 3 : st * 4 >= 20 ? 4 : 6;
  let s = `<defs><linearGradient id="hgr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--cy)" stop-opacity=".3"/><stop offset="1" style="stop-color:var(--cy)" stop-opacity="0"/></linearGradient></defs>`;
  H.forEach((h, i) => { const lh = lhr(h.t); if (lh === 0 && i) s += `<line class="dv" x1="${f1(L + i * st)}" x2="${f1(L + i * st)}" y1="26" y2="${base}"/>`; });
  s += `<path d="${line} L${f1(X(n - 1))} ${base} L${f1(X(0))} ${base}Z" fill="url(#hgr)"/><path d="${line}" class="tln"/>`;
  H.forEach((h, i) => { if (h.pop > 0) { const bh = Math.max(1.5, h.pop / 100 * ph); s += `<rect class="pb${/thunder/i.test(h.sf) ? ' ts' : /freezing|sleet|ice/i.test(h.sf) ? ' ic' : /snow|flurr/i.test(h.sf) ? ' sn' : ''}" x="${f1(X(i) - st * .36)}" y="${f1(base - bh)}" width="${f1(st * .72)}" height="${f1(bh)}" rx="1"/>`; } });
  H.forEach((h, i) => { if (lhr(h.t) % k === 0 || i === 0 && lhr(h.t) % k > k - 2) s += `<use href="#${wx(h.sf, h.day)}" x="${f1(Math.min(W - 18, Math.max(0, X(i) - 9)))}" y="3" width="18" height="18"/>`; });
  const days = {}; H.forEach((h, i) => { (days[ymd(h.t)] = days[ymd(h.t)] || []).push(i); });
  const cx = x => Math.min(W - 12, Math.max(12, x));
  Object.values(days).forEach(ix => {
    if (ix.length < 4) return;
    const hiI = ix.reduce((a, b) => H[b].T > H[a].T ? b : a), loI = ix.reduce((a, b) => H[b].T < H[a].T ? b : a), pI = ix.reduce((a, b) => H[b].pop > H[a].pop ? b : a);
    s += `<text class="tv hi" x="${f1(cx(X(hiI)))}" y="${f1(yT(H[hiI].T) - 7)}" text-anchor="middle">${dg(H[hiI].T)}</text>`;
    if (H[loI].T < H[hiI].T) s += `<text class="tv lo" x="${f1(cx(X(loI)))}" y="${f1(yT(H[loI].T) + 16)}" text-anchor="middle">${dg(H[loI].T)}</text>`;
    if (H[pI].pop >= 20) s += `<text class="pl" x="${f1(cx(X(pI)))}" y="${f1(base - H[pI].pop / 100 * ph - 3)}" text-anchor="middle">${H[pI].pop}%</text>`;
  });
  H.forEach((h, i) => { const lh = lhr(h.t); if (lh % 6) return; const x = X(i), a = x < 16 ? 'start' : x > W - 16 ? 'end' : 'middle'; s += `<text class="${lh ? 'ax' : 'ad'}" x="${f1(x)}" y="${base + 17}" text-anchor="${a}">${lh === 0 ? esc(fD.format(h.t)) : U().h24 ? String(lh).padStart(2, '0') : lh === 6 ? '6a' : lh === 12 ? '12p' : '6p'}</text>`; });
  // Wind row: an arrow pointing where the wind blows, and its speed, every few hours
  const wk = st * 6 >= 26 ? 6 : 12;
  H.forEach((h, i) => { if (lhr(h.t) % wk !== 3 % wk) return; const x = X(i), dg0 = CARD16.indexOf((h.wd || '').toUpperCase()); if (h.w == null) return; const rot = dg0 < 0 ? null : (dg0 * 22.5 + 180) % 360;
    s += `<g class="wnd${h.w >= 25 ? ' hi' : ''}" transform="translate(${f1(Math.min(W - 10, Math.max(10, x)))} ${Hh - 16})">${rot == null || !h.w ? '' : `<path d="M0 -6 L3.5 1 L0 -1 L-3.5 1Z" transform="rotate(${rot})"/>`}<text y="14" text-anchor="middle">${h.w ? sp(h.w) : 'calm'}</text></g>`; });
  s += `<g class="cur" id="hcur" transform="translate(${f1(X(si))} 0)"><line x1="0" x2="0" y1="24" y2="${base}"/><circle cx="0" cy="${f1(yT(H[si].T))}" r="4.5"/></g>`;
  const tH = H.reduce((a, h) => h.T > a.T ? h : a), tL = H.reduce((a, h) => h.T < a.T ? h : a);
  return card('Next 72 hours', `<div class="hrd" id="hrd">${hrdTxt(H[si])}</div><svg id="hchart" class="hc" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="Hourly forecast chart for the next 72 hours: high ${dg(tH.T)} ${esc(fD.format(tH.t))}, low ${dg(tL.T)} ${esc(fD.format(tL.t))}, highest rain chance ${Math.max(...H.map(h => h.pop))}%. Drag to read any hour.">${s}</svg><p class="mute sm">Drag across the chart to see any hour. Bars show rain chance (orange means thunder); the bottom row is wind in ${wu()}, arrows pointing where it blows. NWS hourly forecast for ${esc(LNF())}. Rain and snow totals are in the flood and winter cards.</p>`, '', 's-hours', `High ${dg(tH.T)} ${esc(fD.format(tH.t))} · low ${dg(tL.T)} ${esc(fD.format(tL.t))} · rain chance up to ${Math.max(...H.map(h => h.pop))}%`);
}
/* 7-day rows with temperature range bars */
const TCS = [[0, [180, 140, 255]], [20, [127, 168, 255]], [38, [92, 200, 255]], [55, [79, 214, 166]], [68, [255, 210, 63]], [82, [255, 138, 31]], [100, [255, 70, 70]]];
function tcol(t) {
  let i = 1; while (i < TCS.length - 1 && t > TCS[i][0]) i++;
  const [a, ca] = TCS[i - 1], [b, cb] = TCS[i], f = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * f)).join(',')})`;
}
const popOf = p => (p && p.probabilityOfPrecipitation && p.probabilityOfPrecipitation.value) || 0;
function secDays() {
  const pr = ST.fcst.d && ST.fcst.d.properties; if (!pr) return card('7-day forecast', stat('fcst'), '', 's-days');
  const ps = pr.periods.slice(0, 14), rows = [];
  for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (p.isDaytime) { const nx = ps[i + 1] && !ps[i + 1].isDaytime ? ps[i + 1] : null; rows.push({ d: p, n: nx }); if (nx) i++; } else rows.push({ d: null, n: p }); }
  const all = ps.map(p => p.temperature), mn = Math.min(...all), mx = Math.max(...all), sp = Math.max(1, mx - mn), pc = v => Math.max(0, Math.min(100, (v - mn) / sp * 100));
  const o = stationObs().find(x => val(x.temperature) != null), cur = o ? c2f(val(o.temperature)) : null;
  const body = rows.map((r, i) => {
    const a = r.d || r.n, hiT = r.d ? r.d.temperature : null, loT = r.n ? r.n.temperature : null, l = loT ?? hiT, h = hiT ?? loT, pp = Math.max(popOf(r.d), popOf(r.n));
    const name = i === 0 ? (r.d ? 'Today' : 'Tonight') : fD.format(new Date(a.startTime));
    const w = Math.max(3, pc(h) - pc(l)), dot = i === 0 && cur != null ? `<b style="left:${pc(cur).toFixed(1)}%" title="Now ${dg(cur)}"></b>` : '';
    const sum = `<span class="dn">${name}</span>${ico(wx(a.shortForecast, !!r.d), 'wi')}<span class="dp">${pp >= 10 ? ico('ui-drop') + pp + '%' : ''}</span><span class="dl hud">${loT != null ? dg(loT) : ''}</span><span class="rb"><i style="left:${pc(l).toFixed(1)}%;width:${w.toFixed(1)}%;background:linear-gradient(90deg,${tcol(l)},${tcol(h)})"></i>${dot}</span><span class="dh hud">${hiT != null ? dg(hiT) : ''}</span>`;
    const G = ST.grid.d, a0 = Date.parse(a.startTime), b0 = Date.parse((r.n || r.d).endTime || '') || a0 + 24 * 36e5, amt = G ? [['rain', sumWin(G.qpf, a0, b0)], ['snow', sumWin(G.snow, a0, b0)], ['ice', sumWin(G.ice, a0, b0)]].filter(x => x[1] >= 0.01) : [];
    return det('d7' + a.startTime, sum, `<div class="dyb">${[r.d, r.n].filter(Boolean).map(p => `<p><b>${esc(p.name)}:</b> ${esc(p.detailedForecast)}</p>`).join('')}${amt.length ? `<p class="sm mute">Expected: ${amt.map(([n, v]) => `${n === 'snow' ? sin(v) : pin(v)} ${n}`).join(', ')} (NWS forecast grid)</p>` : ''}</div>`, 'dy');
  }).join('');
  SHR.days = () => [`7-day forecast, ${LNF()}`, `${LNF()}, NWS forecast:\n` + ps.map(p => `${p.name}: ${p.shortForecast}, ${p.isDaytime ? 'high' : 'low'} ${dg(p.temperature)}${popOf(p) >= 20 ? `, ${popOf(p)}% rain` : ''}`).join('\n') + '\n(via Metroid Weather)'];
  return card('7-day forecast', body + `<p class="mute sm">NWS ${esc(OFFICE())} for ${esc(LNF())} · updated ${dt(pr.updateTime || pr.generatedAt)}. Lows are the night after each day. Tap a day for the full forecast.</p>`, shareBtn('days', 'Share the 7-day forecast'), 's-days', (() => { const a = rows[0], b = rows[1]; const f = r => r ? `${i0(r)} ${r.d ? dg(r.d.temperature) : ''}${r.n ? '/' + dg(r.n.temperature) : ''}` : ''; function i0(r) { return r === rows[0] ? (r.d ? 'Today' : 'Tonight') : fD.format(new Date((r.d || r.n).startTime)); } return [f(a), f(b), f(rows[2])].filter(Boolean).join(' · '); })());
}
const windTx = r => r.ws == null ? '—' : r.ws === 0 ? 'Calm' : cardinal(r.wd) + ' ' + sp(r.ws) + (r.wg ? ' G' + sp(r.wg) : '') + ' ' + wu();
const stCards = (rows, full) => `<div class="stg">${rows.map(r => `<div class="stc"><div class="stn"><b>${esc(r.n)}</b><span>${esc(r.id)} · ${r.mi} mi · ${tm(r.t)}</span></div><b class="stt hud">${dg(r.T)}</b><div class="stx"><span>Dew <b>${dg(r.dp)}</b>${r.f.dewpoint ? '<sup class="c1">*</sup>' : ''}</span><span>RH <b>${fx(r.rh, 0, '%')}</b>${r.f.relativeHumidity ? '<sup class="c1">*</sup>' : ''}</span><span>Wind <b>${windTx(r)}</b></span>${full && r.p ? `<span>Pressure <b>${prs(r.p)}</b></span>` : ''}${full && r.x ? `<span>${esc(r.x)}</span>` : ''}</div></div>`).join('')}</div>${rows.some(r => r.f.dewpoint || r.f.relativeHumidity) ? '<p class="mute sm"><span class="c1">*</span> From the station\'s last hourly report (NOAA\'s 5-minute feed leaves dewpoint out at some airports); humidity worked out from dewpoint.</p>' : ''}`;
/* 4.4: warnings get one line each on Now and Radar (where the storm is, when it could reach you); the full details live on Alerts. */
function warnRow(p, x) {
  const tr = x && x.tr, r = tr && (tr.res.find(q => q.eta) || tr.res.slice().sort((a, b) => a.dist - b.dist)[0]);
  const where = r ? ` · storm ${r.dist} mi ${r.dir}${r.eta ? ` → ${esc(r.n)} ~${tm(r.eta)}` : r.away ? ', moving away' : ''}` : '';
  return `<button class="wrow" data-act="go" data-t="alerts" style="border-color:var(--l${p.lv})">${pill(p.lv, p.event)}<span class="sm">${p.cov.length ? '' : 'nearby · '}until ${tm(p.ends || p.expires)}${where}</span>${ico('ui-chev', 'chev')}</button>`;
}
/* all = false (switched off in What shows) still shows warnings: only watches and advisories can be hidden from Now */
function warnBrief(D, all = true) {
  const see = p => all || p.lv >= 3, m = D.metro.filter(see), tw = trackList(D), extra = tw.filter(x => !D.metro.includes(x.p) && see(x.p)); if (!m.length && !extra.length) return '';
  const u = nat('stormUntil'), sm = u !== null && u <= Date.now() && m.some(p => p.lv >= 2) ? `<button class="chip" data-act="storm" data-t="6">Storm mode for 6 h</button>` : '';
  return `<section class="card wbr"><h2>${m.length ? 'Active here' : 'Warnings nearby'}</h2>${m.slice(0, 4).map(p => wr(p, tw.find(y => y.p === p))).join('')}${extra.slice(0, 3).map(x => wr(x.p, x)).join('')}${m.length > 4 ? `<p class="mute sm">+${m.length - 4} more on Alerts</p>` : ''}${sm ? `<div class="btns">${sm}</div>` : ''}</section>`;
  function wr(p, x) { return warnRow(p, x); }
}
function secSevere(D) {
  const s = ST.spc.d, afd = ST.afd.d && ST.afd.d[0], km = afd ? keyMsgs(afd.text) : [], mds = (ST.md.d || []).filter(x => x.ok);
  const pc = p => p ? `${p.p}%${p.sig ? ' ⚑' : ''}` : '—';
  const nt = spcNight(), R = (s ? [nt && ['Tonight', nt], ...s.slice(0, 2).map((d, i) => [dayName(d, i), d])] : []).filter(Boolean).filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i), risk = R.some(([, d]) => d.cat || ['torn', 'wind', 'hail'].some(k => d[k] && d[k].p));
  const tab = !s ? stat('spc') : (risk ? `<div class="scroll"><table><tr><th>Day</th><th>Risk at ${esc(LN())}</th><th class="r">Tornado</th><th class="r">Wind</th><th class="r">Hail</th></tr>${R.map(([n, d]) => `<tr><td>${esc(n)}</td><td>${d.cat ? pill(CATL[d.cat] || 0, CATN[d.cat]) : '<span class="mute">None</span>'}</td><td class="r">${pc(d.torn)}</td><td class="r">${pc(d.wind)}</td><td class="r">${pc(d.hail)}</td></tr>`).join('')}</table></div>` : `<p>No storm risk from SPC ${R.map(([n, d]) => n === 'Tonight' ? 'tonight' : d.valid ? new Date(d.valid).toLocaleDateString('en-US', { weekday: 'long', timeZone: TZ }) : n.toLowerCase()).join(' or ')}.</p>`) + `<p class="mute sm">SPC probabilities within 25 miles of ${esc(LN())}. ⚑ marks a significant/strong-intensity signal. Days 3 to 8 are on the Storms tab.</p>`;
  return card('Severe weather outlook', tab + (km.length ? `<h3>From NWS forecasters</h3><ul class="b">${km.map(k => `<li>${esc(k)}</li>`).join('')}</ul><p class="mute sm">Discussion issued ${dt(afd.t)}</p>` : '') + watchLines(D) + (mds.length ? `<p class="sm"><b>SPC mesoscale discussions near you:</b> ${mds.length} <button class="lnk" data-act="go" data-t="meso">Read</button></p>` : ''), '', 's-severe');
}
const rain = v => pin(v);
const depv = d => d == null || isNaN(d) ? '' : ` <small class="${d < 0 ? 'c2' : 'c0'}">${pdep(d)}</small>`;
function secFlood(D) {
  const e = ST.ero.d, g = ST.grid.d, c = ST.cli.d, now = Date.now(), fl = D.metro.filter(p => /Flood/i.test(p.event));
  let h = e ? `<div class="kv">${e.map((x, i) => kv(['Today', 'Tomorrow', 'Day 3'][i] + ' · WPC', x && x.cat ? `<span class="c${EROL[x.cat]}">${x.cat}</span>` : 'None')).join('')}</div>` : stat('ero');
  if (g) h += `<h3>Rainfall forecast</h3><div class="kv">${kv('Next 24 h', pin(sumWin(g.qpf, now, now + 864e5)))}${kv('Next 48 h', pin(D.q48))}${kv('Next 7 days', pin(sumWin(g.qpf, now, now + 7 * 864e5)))}</div>`;
  if (c) h += `<h3>Rainfall totals, ${esc(cliName())}</h3><div class="kv">${kv(c.label, rain(c.py && c.py.v))}${kv('Month to date', rain(c.pm && c.pm.v) + depv(c.pm && c.pm.d))}${kv('Year to date', rain(c.pj && c.pj.v) + depv(c.pj && c.pj.d))}</div>`;
  const GL = ['Dry', 'Normal', 'Wet', 'Saturated'], g0 = D.ground;
  if (g0) h += `<h3>Ground saturation</h3><p>Now ${pill(g0.now, GL[g0.now])}${g0.soil != null ? ` <span class="mute sm">(${g0.soil}% of saturation)</span>` : ''}${g0.after !== g0.now ? ` → after the next 48 h of rain ${pill(g0.after, GL[g0.after])}` : ''}</p><p class="mute sm">${g0.soil != null ? "From NOAA's FLASH soil model (CREST) at your spot, plus the 48-hour NWS rain forecast." : `Estimated from ${esc(cliName())} month-to-date rain vs normal plus the 48-hour NWS rain forecast; not a soil-moisture measurement.`}</p>`;
  h += `<p class="sm">${fl.length ? fl.map(p => pill(p.lv, p.event)).join(' ') : 'No flood watches or warnings here. River flood warnings would also appear here.'}</p>`;
  return card('Flood outlook', h + qpeRows() + flashRows(), pillUp(D.T.find(t => t.n === 'Flood').peak), 's-flood');
}
function secFire(D) {
  const f = ST.fire.d, rf = D.metro.filter(p => /Red Flag|Fire/i.test(p.event)), sp = D.rhMin != null && D.gNow != null ? (D.rhMin < 20 && D.gNow >= 25 ? 'High' : D.rhMin < 30 && D.gNow >= 15 ? 'Elevated' : 'Low') : '—';
  return card('Fire weather', `<div class="kv">${kv('Lowest nearby RH', fx(D.rhMin, 0, '%'))}${kv('Strongest wind now', spU(D.gNow))}${kv('Spread potential', sp)}${kv('SPC fire today', f ? (f.d1.map(x => FIREN[x] || x).join(', ') || 'None') : '—')}${kv('SPC fire tomorrow', f ? (f.d2.map(x => FIREN[x] || x).join(', ') || 'None') : '—')}${kv('Red flag', rf.length ? rf[0].event : 'None')}</div>`, pillUp(D.T.find(t => t.n === 'Wildfire').now), 's-fire');
}
function secCPC() {
  const c = ST.cpc.d; if (!c) return card('6 to 14 day outlook', stat('cpc'));
  const pick = p => { if (!p) return ''; const ss = sentences(p); return [ss[0], ...ss.slice(1).filter(s => STNAME[STATE()] && new RegExp(STNAME[STATE()], 'i').test(s)).slice(0, 1)].join(' '); };
  const blk = (n, d, v) => d.temp || d.prec ? `<h3>${n}${v ? ` · ${esc(v)}` : ''}</h3>${[pick(d.temp), pick(d.prec)].filter(Boolean).map(s => `<p class="sm">${esc(s)}</p>`).join('')}${d.conf ? `<p class="mute sm">${esc(sentences(d.conf)[0])}</p>` : ''}` : '';
  const v = k => (c.valid.find(x => x[0] === k) || [])[1];
  return card('6 to 14 day outlook', blk('6–10 day', c.d6, v('6-10')) + blk('8–14 day', c.d8, v('8-14')) + `<p class="mute sm">NOAA CPC${c.issued ? ' · ' + esc(c.issued) : ''}</p>`);
}
const ltgNow = () => { try { const j = JSON.parse(nat('lightning') || 'null'); return j && Date.now() - j.t < 25 * 6e4 ? j : null; } catch (e) { return null; } };
const LMAPS = '<a class="btn" href="https://www.lightningmaps.org/">LightningMaps live strikes ↗</a>';
function secLight(D) {
  const L = ['Clear', 'Monitor', 'Nearby', 'Very close'][D.light];
  return card('Lightning nearby', `<p><b class="c${D.light} lg">${L}</b></p>${ltgBlock()}<p class="sm">${esc(D.T.find(t => t.n === 'Lightning').why)}</p><ul class="b sm"><li>Lightning within 10 miles: suspend outdoor activities.</li><li>Resume only after 30 minutes with no nearby strikes.</li></ul>${(() => { const j = (() => { try { return JSON.parse(nat('lightning') || 'null'); } catch (e) { return null; } })(); return j ? `<p class="sm">${j.near.length ? `<b class="c2">NOAA lightning data: strikes about ${j.near.map(n => `${n[1]} mi from ${esc(n[0])}`).join(', ')}</b>` : 'NOAA lightning data: no strikes within 10 miles of your location'} · checked ${ago(j.t)}</p>` : ''; })()}<p class="mute sm">Uses NWS thunder forecasts and warnings, plus NOAA's lightning strike density (15-minute blocks, about 5-mile squares, from ground detection networks), checked every 5 minutes. LightningMaps shows individual strikes from a volunteer network (Blitzortung); it is not NOAA data and opens in your browser.</p><div class="btns"><button class="btn" data-act="showltg">Lightning on radar</button>${LMAPS}</div>`, pillUp(D.light), 's-light', (() => { const c = ltgClock(); return c && c.left > 0 ? `Wait ${c.left} min: lightning ${c.mi} mi away at ${tm(c.at)}` : L; })());
}
/* Ground surface estimate (deg F) from the 2 m air temperature: clear, calm nights radiate the ground colder; sunny days warm it. */
function groundEst(h) {
  const clear = /clear|sunny/i.test(h.sf) && !/partly/i.test(h.sf), part = /partly|mostly cloudy/i.test(h.sf);
  if (!h.day) return h.T - (clear ? (h.w <= 5 ? 5 : h.w <= 10 ? 3 : 1) : part && h.w <= 8 ? 2 : 1);
  return h.T + (clear && h.w <= 12 ? 3 : 0);
}
function secFreeze(D) {
  const now = Date.now(), hp = D.hp.filter(h => h.t >= now - 36e5);
  if (!hp.length) return card('Freeze outlook', stat('hourly') + frzRows(D), '', 's-frz');
  const G = hp.map(h => Object.assign({ g: groundEst(h) }, h)), wet = h => h.pop >= 30 || /rain|drizzle|snow|sleet|freezing|ice|shower|storm/i.test(h.sf);
  const per = []; let cur = null;
  G.forEach((h, i) => { if (h.T <= 32) { if (!cur) cur = { i, hs: [] }; cur.hs.push(h); } else if (cur) { per.push(cur); cur = null; } });
  if (cur) per.push(cur);
  const ni = G.findIndex(h => !h.day), night = [];
  for (let i = ni; i >= 0 && i < G.length && !G[i].day; i++) night.push(G[i]);
  const gmin = night.length ? Math.min(...night.map(h => h.g)) : null, amin = night.length ? Math.min(...night.map(h => h.T)) : null;
  const calm = night.some(h => /clear/i.test(h.sf) && !/partly/i.test(h.sf) && h.w <= 5), dpn = night.length ? Math.min(...night.map(h => h.dp ?? 99)) : 99;
  const frost = gmin == null ? 0 : gmin <= 32 && (calm || amin <= 34) ? 2 : gmin <= 34 ? 1 : 0;
  const coldest = G.reduce((a, b) => b.T < a.T ? b : a), hard = G.filter(h => h.T <= 28).length, pipes = G.filter(h => h.T <= 20).length;
  const ice = G.filter(h => h.T <= 33 && wet(h)), icy = per.filter(p => G.slice(Math.max(0, p.i - 12), p.i).some(wet));
  const fa = D.metro.filter(p => /Freeze|Frost/i.test(p.event));
  const soon = h => h.t < now + 48 * 36e5;
  const lv = Math.max(fa.length ? Math.max(...fa.map(p => p.lv)) : 0, ice.some(soon) ? 2 : ice.length ? 1 : 0, G.some(h => h.T <= 28 && soon(h)) ? 2 : per.length ? 1 : 0);
  const C = G.slice(0, 48), W = 340, H = 160, L = 30, R = 6, T0 = 10, B = 22;
  const all = C.flatMap(h => [h.T, h.g]).concat(32), lo = Math.floor(Math.min(...all) - 2), hi = Math.ceil(Math.max(...all) + 2);
  const x = i => (L + i * (W - L - R) / Math.max(1, C.length - 1)).toFixed(1), y = v => (T0 + (hi - v) / (hi - lo) * (H - T0 - B)).toFixed(1);
  const line = k => C.map((h, i) => `${i ? 'L' : 'M'}${x(i)} ${y(h[k])}`).join(' ');
  const ticks = C.map((h, i) => i % 12 === 0 ? `<text x="${x(i)}" y="${H - 6}" class="ax" text-anchor="${i ? 'middle' : 'start'}">${esc(fD.format(h.t) + ' ' + fH.format(h.t).replace(' ', ''))}</text>` : '').join('');
  const chart = `<svg viewBox="0 0 ${W} ${H}" class="fz" role="img" aria-label="Air and estimated ground temperature, next 48 hours">
    <line x1="${L}" x2="${W - R}" y1="${y(32)}" y2="${y(32)}" class="f32"/><text x="${L - 4}" y="${+y(32) + 4}" class="ax" text-anchor="end">${dg(32)}</text>
    ${Math.abs(+y(hi) - +y(32)) > 14 ? `<text x="${L - 4}" y="${T0 + 4}" class="ax" text-anchor="end">${dg(hi)}</text>` : ''}${Math.abs(+y(lo) - +y(32)) > 14 ? `<text x="${L - 4}" y="${H - B}" class="ax" text-anchor="end">${dg(lo)}</text>` : ''}
    <path d="${line('T')}" class="fa"/><path d="${line('g')}" class="fg"/>${ticks}</svg>`;
  const acts = [];
  if (pipes) acts.push(`Protect exposed pipes: ${pipes} hours at or below ${dgU(20)}. Drip faucets on outside walls.`);
  if (hard) acts.push(`Hard freeze (${dgU(28)} or colder) for ${hard} hours: disconnect hoses, cover outdoor faucets, bring in potted plants.`);
  if (per.length) acts.push('Bring pets inside and give outdoor animals unfrozen water and shelter.');
  if (frost) acts.push('Cover tender plants before sunset and leave time to scrape windshields in the morning.');
  if (ice.length) acts.push(`Icing risk on bridges and overpasses ${dt(ice[0].t)}: rain or snow with temperatures near freezing.`);
  else if (icy.length) acts.push(`Wet roads could freeze in spots on bridges and overpasses after ${dt(G[icy[0].i].t)}.`);
  if (!acts.length) acts.push('No freeze in the forecast. Nothing to protect yet.');
  return card('Freeze outlook', `<div class="kv">${kv('Next freeze', per.length ? `${fD.format(G[per[0].i].t)} ${fHM(G[per[0].i].t)}` : 'None in 7 days')}${kv('Coldest air', `${dgU(coldest.T)} ${fD.format(coldest.t)} ${fHM(coldest.t)}`)}${kv('Ground tonight ≈', gmin == null ? '—' : dgU(gmin))}${kv('Frost risk tonight', ['Low', 'Possible', 'Likely'][frost])}</div>
  ${per.length ? `<h3>Freeze periods (air at or below ${dgU(32)})</h3><ul class="b">${per.slice(0, 3).map(p => { const a = p.hs[0].t, b = p.hs[p.hs.length - 1].t + 36e5, m = Math.min(...p.hs.map(h => h.T)), hh = p.hs.filter(h => h.T <= 28).length; return `<li>${dt(a)} to ${fD.format(b)} ${fHM(b)} · ${p.hs.length} h · low ${dgU(m)}${hh ? ` · <b class="c2">${hh} h hard freeze</b>` : ''}</li>`; }).join('')}</ul>` : ''}
  ${frzRows(D)}<h3>Next 48 hours</h3>${chart}<div class="lg2"><span><i class="la"></i>Air</span><span><i class="lgd"></i>Ground surface ≈</span><span><i class="l32"></i>Freezing</span></div>
  ${fa.length ? `<p>${fa.map(p => pill(p.lv, p.event)).join(' ')}</p>` : ''}<h3>What to do</h3><ul class="b">${acts.map(a => `<li>${a}</li>`).join('')}</ul>
  <p class="mute sm">Ground temperatures are estimates for bare ground and grass from the NWS hourly forecast for ${esc(LNF())}: clear, calm nights run several degrees colder than the air. ${dpn < (gmin ?? 0) - 10 ? 'Dry air tonight limits frost, but not the freeze. ' : ''}${STATE() === 'OK' ? 'Measured soil temperatures come from the Oklahoma Mesonet and would need their permission.' : ''}</p>`, pill(lv), 's-frz');
}
function secSpace(D) {
  const s = ST.swpc.d; if (!s) return card('Space weather', stat('swpc'), '', 's-space');
  const sc = s.sc, lv = D.T.find(t => t.n === 'Space Weather'), kmx = Math.max(s.kp || 0, s.kpMax || 0);
  const rows = ['0', '1', '2', '3'].filter(k => sc[k]).map(k => { const x = sc[k]; return `<tr><td>${k === '0' ? 'Now' : esc(md(x.DateStamp + 'T12:00:00Z'))}</td><td class="r">${k === '0' ? 'R' + x.R.Scale : `${x.R.MinorProb || 0}% / ${x.R.MajorProb || 0}%`}</td><td class="r">${k === '0' ? 'S' + x.S.Scale : (x.S.Prob || 0) + '%'}</td><td class="r">G${x.G.Scale || 0}${x.G.Text && x.G.Text !== 'none' ? ' ' + esc(x.G.Text) : ''}</td></tr>`; }).join('');
  return card('Space weather', `<div class="scroll"><table class="swt"><tr><th>Day</th><th class="r">Radio blackout (R1–2 / R3+)</th><th class="r">Radiation</th><th class="r">Geomagnetic</th></tr>${rows}</table></div>
  <div class="kv">${kv('Latest Kp', fx(s.kp, 2))}${kv('Max Kp expected', fx(s.kpMax, 2))}${kv('Aurora tonight', (() => { const a = auroraTonight(); if (a) return a.lv >= 2 ? `<span class="c2">Possible, low north</span>` : a.lv ? '<span class="c1">Maybe on camera</span>' : `Unlikely <small class="mute">Kp ${fx(a.kp, 1)}, ${a.need} needed</small>`; const need = auNeed((LX() || { lat: 35 }).lat); return kmx >= need ? 'Possible, low north' : kmx >= need - 1 ? 'Unlikely' : 'None'; })())}</div>${s.rat ? `<p class="sm">${esc(short(s.rat, 300))}</p>` : ''}`, pill(lv.now, ['QUIET', 'ELEVATED', 'ACTIVE', 'SIGNIFICANT', 'EXTREME'][lv.now]), 's-space');
}
function secPlanets() {
  const now = Date.now(), IMP = { Mercury: 8, Venus: 6, Mars: 7, Jupiter: 6, Saturn: 7, Uranus: 4, Neptune: 5, Pluto: 3 };
  const act = S.retro.filter(r => Date.parse(r[1]) <= now && (!r[2] || Date.parse(r[2]) > now)), up = S.retro.filter(r => Date.parse(r[1]) > now).slice(0, 4);
  const row = (r, a) => `<tr><td>${esc(r[0])} ℞</td><td>${SIGNS[r[3]]}</td><td>${md(r[1])}</td><td>${r[2] ? md(r[2]) : '—'}</td><td class="r">${a ? (r[2] ? dleft(r[2]) + ' d left' : '—') : 'starts ' + cd(r[1])}</td><td class="r">${IMP[r[0]]}/10</td></tr>`;
  const vis = (S.vis || []).filter(v => v[0] <= ymd(now)).pop();
  return card('Planets', `<div class="scroll"><table><tr><th>Body</th><th>Sign</th><th>Start</th><th>End</th><th class="r">Status</th><th class="r">Impact</th></tr>${act.map(r => row(r, 1)).join('')}${up.map(r => row(r, 0)).join('')}</table></div>
  ${vis ? `<p class="sm"><b>Evening sky:</b> ${vis[1].join(', ') || 'no bright planets'} · <b>Pre-dawn:</b> ${vis[2].join(', ') || 'no bright planets'}</p>` : ''}<p class="ent">Positions computed with PyEphem. Impact scores are symbolic. Conjunctions, oppositions and solstices are in the sky calendar.</p>`);
}
function secSky() {
  const ev = skyEvents().filter(e => !e.moon).slice(0, 10);
  return card('Sky calendar', `<div class="scroll"><table><tr><th>Event</th><th>Start</th><th>Peak</th><th>End</th><th class="r">Countdown</th></tr>${ev.map(e => `<tr><td>${esc(e.n)}${e.note ? `<div class="mute sm">${esc(e.note)}</div>` : ''}</td><td>${e.a ? md(e.a) : '—'}</td><td>${md(e.p)}</td><td>${e.b ? md(e.b) : '—'}</td><td class="r">${e.a && e.a <= Date.now() && e.b >= Date.now() ? '<b class="c0">active</b>, peak ' + cd(e.p) : cd(e.p)}</td></tr>`).join('')}</table></div><p class="mute sm">Meteor peaks marked ≈ are typical dates. Moon phases are in the sun and moon card, retrogrades in planetary intelligence, aurora potential in the space weather panel.</p>`, '', 's-sky');
}
/* Plan your day: what to wear, umbrella, best hours outside, yard and garden, commute and hazard to-dos.
   One place for advice; the detail cards (freeze, flood, severe) keep their own numbers. */
function secAdvisor(D) {
  const now = Date.now(), G = ST.grid.d, H = D.hp.filter(h => h.t + 36e5 > now);
  if (!H.length) return card('Plan your day', stat('hourly'), '', 's-plan');
  try { lrnAlerts(D); } catch (e) {}
  const tom = lhr(now) >= 19, dk = ymd(tom ? now + 864e5 : now), lab = tom ? 'tomorrow' : 'today';
  const day = H.filter(h => { const l = lhr(h.t); return ymd(h.t) === dk && l >= 7 && l <= 21; });
  const feel = h => { const a = G ? gAt(G.app, h.t) : null; return a != null ? a : h.T; };
  const rows = [];
  if (day.length) {
    const fs = day.map(feel), lo = Math.min(...fs), hi = Math.max(...fs), wet = day.filter(h => h.pop >= 40), wmax = Math.max(0, ...day.map(h => h.w || 0)), gmax = G ? Math.max(0, ...day.map(h => gAt(G.gust, h.t) || 0)) : 0;
    const base = hi < 32 ? 'Heavy coat, hat and gloves' : hi < 45 ? 'Warm coat' : hi < 55 ? 'Jacket' : hi < 65 ? 'Light jacket or sweater' : hi < 75 ? 'Long sleeves or a T-shirt' : hi < 85 ? 'T-shirt and shorts' : 'Light, loose clothes and extra water';
    const extra = [wet.length ? 'a rain jacket' : null, gmax >= 25 || wmax >= 20 ? 'a wind-proof layer' : null].filter(Boolean);
    rows.push(['Wear', `${base}${hi - lo >= 18 ? ', in layers' : ''}${extra.length ? ', plus ' + extra.join(' and ') : ''}. Feels like ${dg(lo)} to ${dg(hi)} ${lab}.`]);
    if (wet.length) { const pk = wet.reduce((a, h) => h.pop > a.pop ? h : a); rows.push(['Umbrella', `Yes: rain likely ${fHM(wet[0].t)}–${fHM(wet[wet.length - 1].t + 36e5)} (up to ${pk.pop}%${/thunder/i.test(pk.sf) ? ', with thunder' : ''}).`]); }
    else rows.push(['Umbrella', `Not needed ${lab}.`]);
    const ok = h => h.pop < 20 && !/thunder/i.test(h.sf) && feel(h) >= 50 && feel(h) <= 85 && (h.w || 0) < 15;
    let best = null, cur = null;
    day.forEach(h => { if (ok(h)) { cur = cur ? Object.assign(cur, { b: h.t, n: cur.n + 1, T: Math.max(cur.T, h.T) }) : { a: h.t, b: h.t, n: 1, T: h.T }; if (!best || cur.n > best.n) best = Object.assign({}, cur); } else cur = null; });
    rows.push(['Outside', best ? `Best ${fHM(best.a)}–${fHM(best.b + 36e5)}: dry, up to ${dg(best.T)}, light wind.` : `No ideal stretch ${lab} (${wet.length ? 'rain' : hi < 50 ? 'chilly' : hi > 85 ? 'hot' : 'breezy'}).`]);
    const gs = D.ground ? D.ground.now : 1, y = [];
    y.push(gs >= 2 ? 'Ground is wet: hold off mowing' : wet.length ? 'Mow before the rain' : 'Dry enough to mow');
    y.push(wmax < 10 && !wet.length ? 'calm enough to spray or spread fertilizer' : 'too windy or wet to spray');
    if (gs <= 1 && !wet.length && hi >= 70 && (G ? sumWin(G.qpf, now, now + 2 * 864e5) : 0) < 0.1) y.push('water early or late');
    rows.push(['Yard', y.join('; ') + '.']);
  }
  // Commute windows (rated by rain, snow, ice, fog, wind and warnings in the hourly forecast)
  const tvw = D.trav.length ? D.trav.reduce((a, w) => w.lv > a.lv ? w : a) : null;
  const tv = tvw && tvw.lv ? det('cmt', `Commute <span class="mute sm">worst in 24 hours: ${esc(tvw.n.replace(' commute', '').replace(' travel', '').toLowerCase())}</span> ${pill(tvw.lv)}`, `<div class="scroll"><table class="ctab"><tr><th>Commute</th><th>Level</th><th>Why</th></tr>${D.trav.map(w => `<tr><td>${esc(w.n.replace(' commute', '').replace(' travel', ''))}<div class="mute sm">${fD.format(w.a)} ${fHM(w.a)}</div></td><td>${pill(w.lv)}</td><td class="sm">${esc(w.f.join(', '))}</td></tr>`).join('')}</table></div>`) : '';
  // Hazard to-dos, one line each, with a link to the card that has the details
  const t = n => D.T.find(x => x.n === n), b = [], more = id => ` <button class="lnk" data-act="jump" data-id="sec-${id}">Details ›</button>`;
  let P = null; try { P = LX() && ST.grid.d ? predict() : null; } catch (e) {}
  if (P && P.top >= 2) b.push(`<b class="c${P.top}">${esc(PLVN[P.top])}</b> ${esc(prWin(P))}: charge phones and know your shelter. <button class="lnk" data-act="go" data-t="euro">Storms ›</button>`);
  else if (D.win) b.push(`Storms ${winTxt(D.win)}: charge phones and know your shelter.${more('severe')}`);
  if (D.g48 >= 35 || t('Wind').peak >= 1) b.push(`Gusts to ${spU(D.g48)}: secure trash bins, decorations and trampolines.`);
  if (t('Flood').peak >= 2) b.push(`Low-water crossings flood fast. Turn around, don’t drown.${more('flood')}`);
  if (t('Wildfire').peak >= 2) b.push(`Avoid outdoor burning; sparks spread fast.${more('fire')}`);
  if (t('Air Quality').now >= 2) b.push(`Limit long outdoor exertion, especially sensitive groups.${more('aqf')}`);
  if (t('Space Weather').peak >= 2) b.push(`Geomagnetic storming: GPS and HF radio may be degraded.${more('space')}`);
  return card('Plan your day', `${rows.length ? `<div class="plan">${rows.map(([k, v]) => `<div><span>${k}</span><p>${v}</p></div>`).join('')}</div>` : ''}${b.length ? `<h3>Heads-up</h3><ul class="b">${b.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${tv}<p class="mute sm">Worked out by the app from the NWS hourly forecast for ${esc(LNF())}. ${tom ? 'After 7 PM it plans tomorrow.' : 'From 7 PM on it plans tomorrow.'}</p>`, '', 's-plan', rows[0] ? `${rows[0][0]}: ${rows[0][1]}`.replace(/<[^>]+>/g, '') : '');
}
function secTimes() {
  const iss = { alerts: () => ST.alerts.d.updated, cpc: () => null, fcst: () => ST.fcst.d.properties.updateTime, hourly: () => ST.hourly.d.properties.updateTime, grid: () => ST.grid.d.upd, spc: () => ST.spc.d[0].issue || ST.spc.d[1].issue, ero: () => ST.ero.d.find(Boolean).issued.replace(' ', 'T') + 'Z', swpc: () => ST.swpc.d.sc['0'].DateStamp + 'T' + ST.swpc.d.sc['0'].TimeStamp + 'Z', afd: () => ST.afd.d[0].t, cli: () => ST.cli.d.t, wpc: () => ST.wpc.d[0].t, obs: () => (ST.obs.d.find(Boolean) || {}).timestamp };
  const isd = k => { try { const v = iss[k] && iss[k](); return v ? dt(v) : '—'; } catch (e) { return '—'; } };
  return card('Source timestamps', `<div class="scroll"><table class="stack"><tr><th>Source</th><th>Product time</th><th>Last pulled</th><th>Refresh</th></tr>${JOBS.map(j => { const s = ST[j.k]; return `<tr><td>${esc(j.n)}${s.err ? `<div class="c2 sm">${esc(short(s.err, 60))}</div>` : ''}</td><td class="sm">${isd(j.k)}</td><td class="sm">${s.at ? tm(s.at) : s.busy ? 'pulling…' : '—'}</td><td class="sm">every ${j.e >= 3600 ? j.e / 3600 + ' h' : j.e >= 60 ? j.e / 60 + ' min' : j.e + ' s'}</td></tr>`; }).join('')}</table></div>`, '', 's-src');
}
function secConf() {
  const ok = k => !!ST[k].d, q = (n, lvl, why) => `<tr><td>${n}</td><td><b class="c${{ High: 0, Medium: 1, Low: 2, Offline: 3 }[lvl]}">${lvl}</b></td><td class="sm">${why}</td></tr>`;
  return card('Data confidence', `<div class="scroll"><table><tr><th>Area</th><th>Confidence</th><th>Why</th></tr>
  ${q('Current conditions', ok('obs') ? 'High' : 'Offline', 'Direct NWS airport observations')}
  ${q('Forecast', ok('fcst') && ok('hourly') ? 'High' : 'Offline', 'Official NWS forecast for this spot')}
  ${q('Severe timing and placement', ok('spc') ? 'Medium' : 'Offline', 'Outlooks are probabilistic; storms form along shifting boundaries')}
  ${q('Rainfall and flood', ok('ero') && ok('grid') ? 'Medium' : 'Offline', 'Heavy rain totals vary storm to storm')}
  ${q('Space weather', ok('swpc') ? 'High' : 'Offline', 'NOAA SWPC observed scales')}
  ${q('Lightning', 'Medium', 'NOAA strike density (15-minute blocks, about 5-mile squares) plus NWS thunder forecasts')}
  ${q('Air quality', ok('aqf') ? 'Medium' : 'Low', ok('aqf') ? 'AQI worked out from NOAA PM2.5, ozone and smoke forecast guidance; not monitor readings' : 'NWS alerts only until the NOAA forecast loads')}
  ${STATE() === 'OK' ? q('Pollen', ok('pollen') ? 'Medium' : 'Offline', 'One daily count in Oklahoma City (Oklahoma Allergy & Asthma Clinic), weekdays only') : ''}
  ${q('UV and sun times', ok('uv') ? 'Medium' : 'Low', 'NOAA/EPA noon UV for the nearest bulletin city; sun and moon times computed in the app')}
  ${q('Ground saturation', ok('cli') ? 'Low' : 'Offline', 'Estimated from rainfall, not measured soil moisture')}</table></div>`);
}
function secZoo() {
  const H = SIGNS.map((n, i) => horo(i)), best = H.slice().sort((a, b) => b.score - a.score)[0], m = moonNow();
  const chips = [`Moon in ${H[0].moon}`, `${m.name}`, rxActive('Mercury') ? 'Mercury retrograde' : null, signOf('Sun') != null ? `Sun in ${SIGNS[signOf('Sun')]}` : null].filter(Boolean);
  const row = h => det('z' + h.si, `<span class="zg">${GLYPH[h.si]}</span><span class="zn">${SIGNS[h.si]}<small>${SDATES[h.si]}</small></span><span class="zr">${Object.values(h.r).map(v => RT[v]).join('')}</span><b class="hud zsc2">${h.score}</b>`,
    `<p class="zmood"><b>${esc(h.mood)}</b></p><p class="sm">${esc(h.text)}</p><p class="sm"><b>Love:</b> ${esc(h.love)}</p><p class="sm"><b>Work and money:</b> ${esc(h.work)}</p><p class="sm">${esc(h.tip)}</p>
    <div class="zs">${Object.entries(h.r).map(([k, v]) => `<div><span>${RT[v]}</span><b>${k === 'Relationships' ? 'Love' : k}</b></div>`).join('')}</div>
    <p class="sm zluck">Lucky number <b class="hud">${h.num}</b> · lucky color <b>${esc(h.color)}</b></p><p class="mute sm">Why: ${esc(h.why.join(' · '))}</p>`, 'zo');
  return card('Daily horoscopes', `<p class="sm">${esc(fD.format(Date.now()))}, ${esc(md(Date.now()))} · ${chips.map(c => `<span class="tag">${esc(c)}</span>`).join(' ')}</p>
    <p class="mute sm">Best today: <b>${GLYPH[best.si]} ${SIGNS[best.si]} ${best.score}/10</b>. Tap a sign to read its horoscope.</p>
    ${H.map(row).join('')}<p class="ent">Written each day from where the Moon, Sun and planets really are. Ratings run career, finance, love, energy, stress (red is rough, star is great). Entertainment only; astrology never changes weather threat levels.</p>`);
}
const SECS = [
  ['wx', 'Weatherman report', secWx],
  ['threat', 'Hazards, next 48 hours', secThreatGrid], ['hours', 'Next 72 hours', secHours], ['days', '7-day forecast', secDays], ['adv', 'Plan your day', secAdvisor], ['sun', 'Sun, moon and UV', secSun], ['al', 'Watches and advisories at the top', warnBrief],
  ['rain', 'Next hour', secRain], ['severe', 'Severe weather outlook', secSevere], ['hail', 'Did my house get hail?', secHail], ['nwr', 'NOAA Weather Radio', secNWR], ['wint', 'Winter storm center', secWinter], ['rec', 'Today vs normal and records', secRec], ['aqf', 'Air quality and pollen', secAQF], ['drought', 'Drought', secDrought], ['flood', 'Flood outlook and ground saturation', secFlood], ['light', 'Lightning nearby', secLight],
  ['frz', 'Freeze outlook', secFreeze],
  ['cpc', '6 to 14 day outlook', secCPC],
  ['fire', 'Fire weather', secFire],
  ['space', 'Space weather', secSpace], ['planets', 'Planets', secPlanets], ['sky', 'Sky calendar', secSky],
  ['zoo', 'Daily horoscopes', secZoo],
  ['quake', 'Earthquakes (USGS)', secQuake],
  ['almout', 'Almanac: long-range outlook', secAlmOut], ['almcal', 'Almanac: calendar', secAlmCal], ['almgdn', 'Almanac: garden calendar', secAlmGarden], ['almfish', 'Almanac: fishing and hunting times', secAlmFish], ['almlore', 'Almanac: weather lore', secAlmLore], ['almlive', 'Almanac: livestock due dates', secAlmLive],
  ['src', 'Source timestamps', secTimes], ['conf', 'Data confidence', secConf],
  ['stn', 'Nearby stations and Mesonet', secStations], ['mds', 'SPC mesoscale discussions', secMDs], ['disc', 'Forecaster model discussions', secDisc],
  ['hist', 'Storm history', secHist], ['jour', 'Weather journal', secJour], ['river', 'Rivers and lakes near you', secRivers],
];
const SEC = {}; SECS.forEach(s => { SEC[s[0]] = s; });
/* 5.2 clean-up, once: horoscopes and the confidence table start switched off, and so do the hanging decorations.
   5.3, once: the moving weather comes back, set to Subtle, unless it was off before 5.2 too. Widgets keep the look they had. */
const HIDE0 = ['zoo', 'conf'];
if (!(PREFS.tidy >= 53)) {
  if (!PREFS.tidy) { const o = Object.assign({ on: true, deco: true, str: 'full' }, PREFS.fx || {}); PREFS.hide = [...new Set([...PREFS.hide, ...HIDE0])]; PREFS.fx = Object.assign({}, o, { on: false, deco: false, wid: o.on !== false, wdeco: o.deco !== false }); }
  const o = PREFS.fx || {}; PREFS.fx = Object.assign({}, o, { wstr: o.str || 'full' }, o.on || o.wid === false ? {} : { on: true, str: 'subtle' }); PREFS.tidy = 53; savePrefs();
}
if (PREFS.hide.some(id => !SEC[id])) { PREFS.hide = PREFS.hide.filter(id => SEC[id]); savePrefs(); }
const TOPS = ['rain', 'threat', 'hours', 'days', 'adv', 'sun', 'wx'];
const lvOf = (D, ns) => Math.max(0, ...D.T.filter(t => ns.includes(t.n)).map(t => t.peak));
const GROUPS = [
  { id: 'g-svr', n: 'Severe and flood', j: 'Severe', ic: 'hz-severe', ids: ['severe', 'hail', 'flood', 'river', 'light', 'nwr'], lv: D => lvOf(D, ['Severe Weather', 'Tornado', 'Flood']),
    tz: D => { const s = ST.spc.d, e = ST.ero.d; return [D.win ? 'Storms ' + winTxt(D.win) : null, s ? 'SPC today: ' + (s[0].cat ? CATN[s[0].cat] : 'no risk') : null, e && e[0] ? 'WPC rain: ' + (e[0].cat || 'none') : null].filter(Boolean).join(' · ') || 'Loading outlooks'; } },
  { id: 'g-frz', n: 'Winter and freeze', j: 'Winter', ic: 'hz-snow', ids: ['wint', 'frz'], lv: D => { const n = Date.now(), H = D.hp.filter(h => h.t > n - 36e5); return Math.max(lvOf(D, ['Winter Weather']), H.some(h => h.T <= 28 && h.t < n + 48 * 36e5) ? 2 : H.some(h => h.T <= 32) ? 1 : 0); },
    tz: D => { const f = D.hp.find(h => h.t > Date.now() - 36e5 && h.T <= 32); return f ? `Next freeze ${fD.format(f.t)} ${fHM(f.t)}${D.minLow != null ? ' · coldest low ' + dg(D.minLow) : ''}` : D.hp.length ? `No freeze in the hourly forecast${D.minLow != null ? ' · coldest low ' + dg(D.minLow) : ''}` : 'Loading'; } },
  { id: 'g-cond', w: 'more', n: 'Climate',  j: 'Climate', ic: 'hz-therm', ids: ['rec', 'cpc', 'drought'],
    tz: () => { const d = ST.rec.d, dr = ST.drought.d, a = []; if (d && d.nhi) a.push(`normal ${dg(+d.nhi)} / ${dg(+d.nlo)}`); if (d && d.hi && !isNaN(parseFloat(d.hi[0]))) a.push(`record ${dg(+d.hi[0])} (${d.hi[1]})`); if (dr && dr.dm != null && dr.loc === locKey()) a.push(dr.dm >= 0 ? `drought D${dr.dm}` : 'no drought'); return a.join(' · ') || 'Loading'; } },
  { id: 'g-fire', n: 'Fire, air and pollen', j: 'Fire & air', ic: 'hz-fire', ids: ['fire', 'aqf'], lv: D => Math.max(lvOf(D, ['Wildfire']), D.T.find(t => t.n === 'Air Quality').now),
    tz: D => { const f = ST.fire.d; return [D.rhMin != null ? `Lowest RH ${D.rhMin}%` : null, f ? 'SPC fire: ' + (f.d1.map(x => FIREN[x] || x).join(', ') || 'none') : null].filter(Boolean).join(' · ') || 'Loading'; } },
  { id: 'g-sky', w: 'more', n: 'Space and sky', j: 'Sky', ic: 'hz-space', ids: ['space', 'planets', 'sky'], lv: D => lvOf(D, ['Space Weather']),
    tz: () => { const e = skyEvents().find(x => !x.moon && x.p > Date.now()), s = ST.swpc.d; return [e ? `${e.n} ${cd(e.p)}` : null, s && s.kp != null ? 'Kp ' + fx(s.kp, 1) : null].filter(Boolean).join(' · ') || 'Loading'; } },
  { id: 'g-alm', w: 'more', n: 'Almanac', j: 'Almanac', ic: 'ui-clock', ids: ['almout', 'almcal', 'almgdn', 'almfish', 'almlore', 'almlive'],
    tz: () => { const c = ST.cpcl.d, fm = fullMoons().find(x => x.t > Date.now()), e = c && c.enso; return [e ? e.st : null, fm ? `${fm.n.split(' (')[0]} ${fMD.format(fm.t)}` : null, 'garden, fishing, lore'].filter(Boolean).join(' · '); } },
  { id: 'g-quake', w: 'more', n: 'Earthquakes', j: 'Quakes', ic: 'hz-wind', ids: ['quake'],
    tz: () => { const d = QD(); if (!d) return 'USGS'; const e = d.q.filter(x => Date.now() - x.t < 864e5 && qRel(x).mi <= 100); return e.length ? `${e.length} within 100 mi today · largest M${Math.max(...e.map(x => x.m)).toFixed(1)}` : 'Quiet nearby today'; } },
  { id: 'g-zod', w: 'more', n: 'Horoscopes', j: 'Horoscopes', ic: 'hz-star', ids: ['zoo'],
    tz: () => { const b = SIGNS.map((n, i) => horo(i)).sort((x, y) => y.score - x.score)[0]; return `All 12 signs · best today ${SIGNS[b.si]} ${b.score}/10 · entertainment only`; } },
  { id: 'g-src', w: 'more', n: 'Sources and confidence', j: 'Sources', ic: 'hz-list', ids: ['src', 'conf'],
    tz: () => { const e = JOBS.filter(j => ST[j.k].err).length; return `${JOBS.length} data feeds · ${e ? e + ' retrying' : 'all live'}`; } },
  { id: 'g-stn', w: 'more', n: 'Nearby stations', j: 'Stations', ic: 'ui-stn', ids: ['stn'],
    tz: () => { const r = obsRows().filter(x => x.T != null); if (!r.length) return 'Loading'; const w = r.reduce((a, b) => b.T > a.T ? b : a), c = r.reduce((a, b) => b.T < a.T ? b : a); return `${r.length} stations · warmest ${w.n} ${dg(w.T)} · coolest ${c.n} ${dg(c.T)}`; } },
  { id: 'g-disc', w: 'more', n: 'Forecast discussions', j: 'Discussions', ic: 'hz-list', ids: ['mds', 'disc'],
    tz: () => { const m = ST.md.d || [], n = m.filter(x => x.ok).length; return `${m.length ? `${m.length} SPC mesoscale discussion${m.length > 1 ? 's' : ''}${n ? `, ${n} near you` : ''}` : 'No SPC mesoscale discussions'} · NWS, WPC and CPC forecasters`; } },
  { id: 'g-hist', w: 'more', n: 'Storm history', j: 'History', ic: 'hz-tornado', ids: ['hist'], tz: () => histTz() },
  { id: 'g-jour', w: 'more', n: 'Weather journal', j: 'Journal', ic: 'ui-note', ids: ['jour'], tz: () => jourTz() },
];
const topOrder = () => { const r = (PREFS.order || []).filter(id => TOPS.includes(id)); TOPS.forEach((id, i) => { if (!r.includes(id)) r.splice(Math.min(i, r.length), 0, id); }); return r; };
const NOWG = GROUPS.filter(g => g.w !== 'more'), MOREO = ['g-alm', 'g-stn', 'g-disc', 'g-hist', 'g-jour', 'g-cond', 'g-quake', 'g-sky', 'g-zod', 'g-src'], MOREG = MOREO.map(id => GROUPS.find(g => g.id === id));
const GOPEN = store.get('grp') || {};
function grpHTML(g, D) {
  const ids = g.ids.filter(id => !PREFS.hide.includes(id)); if (!ids.length) return '';
  const lv = g.lv ? g.lv(D) : 0, open = GOPEN[g.id] === undefined ? lv >= 2 : GOPEN[g.id];
  let tz = ''; try { tz = g.tz(D); } catch (e) {}
  return `<details class="grp" id="${g.id}" data-g="${g.id}"${open ? ' open' : ''}><summary>${ico(g.ic, 'gi' + (lv ? ' c' + lv : ''))}<span class="gt"><b>${g.n}</b><span>${esc(tz)}</span></span>${lv ? pill(lv) : '<span></span>'}${ico('ui-chev', 'gch')}</summary><div class="gb">${!open ? '' : (() => { GRPN = g.n; GAUTO = GOPEN[g.id] === undefined; GIDX = 0; try { return ids.map(id => `<div id="sec-${id}">${safe(SEC[id][2], D)}</div>`).join(''); } finally { GRPN = ''; GAUTO = false; } })()}</div></details>`;
}
function vWeather(D) {
  const on = id => !PREFS.hide.includes(id);
  return safe(() => warnBrief(D, on('al')), D) + setupNudge() + safe(secHero, D) + (xOn('chg') ? safe(chgStrip, D) : '') + (xOn('chips') ? safe(cdChips, D) : '') + (xOn('jump') ? jumps() : '') + safe(headsUpCard, D)
    + topOrder().filter(on).map(id => `<div id="sec-${id}">${safe(SEC[id][2], D)}</div>`).join('')
    + NOWG.map(g => grpHTML(g, D)).join('');
}
/* 4.4: the More tab, everything you read now and then: stations, discussions, storm history, your journal, climate, sky, horoscopes, sources. */
function vMore(D) {
  return `<h1 class="stitle home">More</h1>` + MOREG.map(g => grpHTML(g, D)).join('') + `<p class="endln"><button class="lnk" data-act="sset" data-t="brief">Choose what shows</button></p>`;
}
const RSITE = () => (PTI() && PTI().radar) || (LX() ? nearRadar(LX().lat, LX().lon) : 'KTLX');
const RADARS = () => [['local', 'Local', `NWS radar ${RSITE()}`, `https://radar.weather.gov/station/${RSITE().toLowerCase()}/standard`], ['CONUS', 'U.S.', 'U.S. radar', 'https://radar.weather.gov/']];
let radT = Date.now();
const RIMG = new Image();
RIMG.alt = 'NWS radar';
RIMG.onerror = () => { if (RIMG.parentNode) RIMG.parentNode.classList.add('err'); };
RIMG.onload = () => { if (RIMG.parentNode) RIMG.parentNode.classList.remove('err'); };
const radSrc = () => `https://radar.weather.gov/ridge/standard/${PREFS.radar === 'CONUS' ? 'CONUS' : RSITE()}${PREFS.loop ? '_loop' : '_0'}.gif?t=${Math.floor(radT / 60000)}`;
function watchLines(D) {
  return D.metro.filter(p => /Watch/.test(p.event) && wnum(p) && ST.ww.d && ST.ww.d[wnum(p)]).map(p => { const w = ST.ww.d[wnum(p)], tp = w.probs[0]; return `<p class="sm"><b>${esc(p.event)} #${w.n}</b> until ${tm(p.ends || p.expires)}${w.pds ? ' · <b class="c4">PDS</b>' : ''}${tp ? ` · ${esc(tp[0])}: ${esc(tp[1])} (${esc(tp[2])})` : ''}</p>`; }).join('');
}
function reportsCard() {
  const R = ST.lsr.d ? reportsNear() : []; if (!R.length) return '';
  const ok = (ST.lsr.d || []).filter(r => r.st === STATE()).length;
  return card('Storm reports near you', (R.length ? R.slice(0, 15).map((r, i) => det('r' + r.t + i, `<span class="rt">${tm(r.t)}</span><span><b>${r.type}${lsrMag(r) ? ' ' + esc(lsrMag(r)) : ''}</b> · ${esc(r.loc)}</span><span class="mute sm">${r.d} mi from ${esc(r.near)}</span>`, `<p class="sm">${esc(r.county)} County, ${esc(r.st)}. ${esc(r.note)}</p>`, 'rp')).join('') : `<p>No tornado, wind or hail reports within 75 miles of your location since 6 AM.</p>`)
    + `<p class="mute sm">SPC preliminary reports, refreshed every 5 minutes. ${ok} in ${esc(STNAME[STATE()] || 'your state')} today. Times are when each report happened; reports arrive with some delay.</p>`, R.length ? `<span class="n">${R.length}</span>` : '');
}
/* ---------- 5.1: the map. One screen-filling map with layers to pick from, one time bar (past hour, now, next 48 hours), town
   names with values, moving wind lines and circles on rotating storms. All of it is NOAA data drawn in the app's own colors. ---------- */
const MS = 'https://mapservices.weather.noaa.gov/';
const TILE = '?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true';
const REFM = MS + 'static/rest/services/nws_reference_maps/nws_reference_map/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=512,512&dpi=192&format=png32&transparent=true&dynamicLayers=';
/* County and state lines from the NWS reference map, light on the radar and dark on the full-color layers */
const refUrl = (dark, cty) => { const c = dark ? [12, 20, 28] : [255, 255, 255], ln = (id, a, w) => ({ id, source: { type: 'mapLayer', mapLayerId: id }, drawingInfo: { showLabels: false, renderer: { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSNull', outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [...c, a], width: w } } } } }); return REFM + encodeURIComponent(JSON.stringify([...(cty ? [ln(2, dark ? 120 : 95, 0.6)] : []), ln(3, dark ? 235 : 230, 1.6)])) + '&f=image'; };
const LAKE_URL = MS + 'static/rest/services/nws_reference_maps/NWM_Lakes_and_Reservoirs/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&dpi=96&format=png32&transparent=true&f=image';
/* County names as one picture for the whole view. Map tiles each named a county once per tile, so a county
   spanning two tiles showed its name twice. */
const LBL_DL = encodeURIComponent(JSON.stringify([{ id: 2, source: { type: 'mapLayer', mapLayerId: 2 }, drawingInfo: { showLabels: true, renderer: { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSNull', outline: { type: 'esriSLS', style: 'esriSLSNull' } } } } }]));
function refLabels() {
  clearTimeout(MAP._lblT); MAP._lblT = setTimeout(() => {
    const drop = () => { if (MAP._lbl) { MAP.removeLayer(MAP._lbl); MAP._lbl = null; } MAP._lblU = ''; }, sz = MAP.getSize(); if (!sz.x || !sz.y) return;
    if (!mlOn('cty') || MAP.getZoom() < 6) { MAP._lblN = (MAP._lblN || 0) + 1; drop(); return; }
    const b = MAP.getBounds(), p0 = L.CRS.EPSG3857.project(b.getSouthWest()), p1 = L.CRS.EPSG3857.project(b.getNorthEast());
    const u = MS + `static/rest/services/nws_reference_maps/nws_reference_map/MapServer/export?bbox=${[p0.x, p0.y, p1.x, p1.y].map(v => v.toFixed(0)).join(',')}&bboxSR=3857&imageSR=3857&size=${Math.round(sz.x * 2)},${Math.round(sz.y * 2)}&dpi=192&format=png32&transparent=true&dynamicLayers=${LBL_DL}&f=image`;
    if (MAP._lblU === u) return; MAP._lblU = u;
    const n = MAP._lblN = (MAP._lblN || 0) + 1, o = L.imageOverlay(u, b, { pane: 'ref', interactive: false });
    o.once('load', () => { if (n !== MAP._lblN) { MAP.removeLayer(o); return; } if (MAP._lbl) MAP.removeLayer(MAP._lbl); MAP._lbl = o; });
    o.once('error', () => { MAP.removeLayer(o); if (n === MAP._lblN) MAP._lblU = ''; });
    o.addTo(MAP);
  }, 300);
}
/* Things that can be switched on over any layer; d: 1 = on unless switched off */
const MLAY = {
  rot: { n: 'Rotation circles', own: 1, d: 1 },
  stm: { n: 'Storm paths and odds', own: 1, d: 1 },
  rep: { n: 'Storm reports', own: 1, d: 1 },
  md: { n: 'Metroid discussions', own: 1, d: 1 },
  ltg: { n: 'Lightning', own: 1, d: 1 },
  vel: { n: 'Velocity', vel: true, z: 215, op: 0.85 },
  spc: { n: 'SPC risk', own: 1 },
  haz: { n: 'Watches and advisories', url: MS + 'eventdriven/rest/services/WWA/watch_warn_adv/MapServer/export' + TILE + '&layers=show:1&layerDefs=' + encodeURIComponent(JSON.stringify({ 1: "sig IN ('W','A','Y')" })) + '&f=image', z: 206, op: 0.32 },
  sat: { n: 'Clouds under the radar', wms: 'https://nowcoast.noaa.gov/geoserver/satellite/wms', layer: () => satDay() ? 'goes_visible_imagery' : 'goes_longwave_imagery', z: 205, op: 0.8 },
  tmp: { n: 'Temperatures at stations', obs: 1, z: 240 },
  wnd: { n: 'Wind at stations', obs: 1, z: 241 },
  flow: { n: 'Moving wind lines', own: 1, d: 1 },
  lbl: { n: 'Town names', own: 1, d: 1 },
  cty: { n: 'County names', own: 1 },
  lak: { n: 'Lakes', own: 1, d: 1 },
  scl: { n: 'Color scale', own: 1, d: 1 },
  pl: { n: 'My places', mine: 1, z: 245, d: 1 },
  qk: { n: 'Quakes', mine: 1, z: 244 },
};
/* Kept under a new name in 5.1, so the map starts clean instead of with every layer that had been switched on before */
const mlOn = k => PREFS.mo && PREFS.mo[k] != null ? !!PREFS.mo[k] : !!MLAY[k].d;
/* The layers to pick from. s: color stops [value, r, g, b, opacity]; tk: values marked on the color bar */
const WSTOPS = [[0, 38, 58, 76, 205], [6, 45, 98, 126, 205], [13, 48, 146, 142, 210], [21, 98, 182, 92, 215], [30, 226, 206, 76, 220], [40, 240, 146, 50, 225], [58, 214, 50, 52, 230], [75, 170, 38, 150, 235], [100, 244, 190, 250, 240]];
const MF = {
  radar: { n: 'Radar', ic: 'ui-m-radar', s: [[8, 66, 120, 170, 0], [15, 82, 148, 196, 140], [21, 60, 168, 190, 205], [26, 44, 176, 96, 235], [34, 14, 116, 44, 245], [38, 236, 222, 66, 250], [44, 250, 172, 34, 255], [50, 240, 92, 26, 255], [55, 208, 22, 28, 255], [60, 132, 8, 40, 255], [65, 232, 110, 222, 255], [74, 255, 255, 255, 255]], tk: [[20, 'Light'], [32, 'Steady'], [43, 'Heavy'], [54, 'Intense'], [65, 'Hail']], at: v => v < 12 ? 'No rain on radar here' : `${v < 25 ? 'Light rain' : v < 38 ? 'Steady rain' : v < 48 ? 'Heavy rain' : v < 58 ? 'Intense, hail possible' : 'Extreme, hail likely'} (${Math.round(v)} dBZ)` },
  tmp: { n: 'Temperature', ic: 'ui-m-temp', field: 1, uv: 1, s: [[-30, 118, 60, 150, 215], [-10, 92, 74, 190, 215], [10, 58, 108, 212, 215], [24, 64, 160, 226, 215], [32, 132, 216, 236, 215], [33, 84, 190, 172, 215], [46, 84, 180, 108, 215], [60, 190, 206, 88, 215], [70, 244, 206, 78, 215], [80, 242, 158, 56, 220], [90, 226, 94, 46, 225], [100, 184, 38, 52, 230], [115, 108, 14, 60, 235]], tk: [-10, 10, 32, 50, 70, 90, 110], f: v => tc(v) + '°', at: v => dgU(v) },
  wnd: { n: 'Wind', ic: 'ui-m-wind', field: 1, uv: 1, s: WSTOPS, tk: [10, 20, 30, 40, 58, 75], f: v => String(sp(v)), at: v => 'Wind ' + spU(v) },
  gst: { n: 'Wind gusts', ic: 'ui-m-gust', field: 1, uv: 1, s: WSTOPS, tk: [10, 20, 30, 40, 58, 75], f: v => String(sp(v)), at: v => 'Gusts ' + spU(v) },
  rain: { n: 'Rain total', ic: 'ui-m-rain', field: 1, s: [[0, 60, 110, 150, 0], [0.01, 96, 150, 186, 120], [0.1, 66, 140, 200, 195], [0.25, 48, 108, 204, 215], [0.5, 36, 160, 112, 220], [1, 232, 212, 70, 225], [2, 242, 142, 48, 230], [3, 212, 48, 50, 235], [5, 168, 46, 156, 240]], tk: [0.1, 0.5, 1, 2, 3, 5], pw: 0.45, f: v => pin(v), at: v => v < 0.005 ? 'No rain by then' : pin(v) + ' of rain or melted snow by then' },
  feel: { n: 'Feels like', ic: 'ui-m-feel', field: 1, uv: 1, tk: [-10, 10, 32, 50, 70, 90, 110], f: v => tc(v) + '°', at: v => 'Feels like ' + dgU(v) },
  cld: { n: 'Clouds', ic: 'ui-m-cloud', field: 1, s: [[0, 60, 90, 120, 0], [10, 120, 142, 160, 50], [50, 160, 178, 192, 150], [100, 226, 234, 240, 225]], tk: [25, 50, 75, 100], f: v => Math.round(v) + '%', at: v => `Clouds cover ${Math.round(v)}% of the sky` },
  sat: { n: 'Satellite', ic: 'ui-m-sat', tile: 1 },
  hum: { n: 'Humidity', ic: 'ui-m-hum', field: 1, s: [[0, 122, 66, 32, 215], [20, 186, 120, 56, 215], [40, 222, 194, 108, 215], [60, 120, 184, 112, 215], [80, 52, 150, 160, 215], [100, 38, 84, 176, 220]], tk: [20, 40, 60, 80, 100], f: v => Math.round(v) + '%', at: v => `Humidity ${Math.round(v)}%` },
  prs: { n: 'Air pressure', ic: 'ui-m-prs', field: 1, iso: 1, s: [[29.1, 92, 50, 150, 215], [29.5, 60, 96, 200, 215], [29.75, 62, 160, 196, 215], [29.92, 92, 180, 128, 215], [30.1, 200, 206, 96, 215], [30.35, 236, 162, 66, 215], [30.8, 190, 70, 50, 225]], tk: [29.3, 29.6, 29.9, 30.2, 30.5], f: v => isHPa() ? String(Math.round(v * 33.8639)) : v.toFixed(1), at: v => `Pressure ${isHPa() ? Math.round(v * 33.8639) + ' hPa' : v.toFixed(2) + ' inHg'}` },
  snow: { n: 'Snow depth', ic: 'ui-m-snow', field: 1, s: [[0, 130, 160, 190, 0], [0.2, 150, 186, 214, 130], [1, 120, 176, 226, 200], [4, 84, 122, 214, 220], [10, 110, 78, 190, 230], [24, 206, 110, 200, 235], [48, 255, 220, 250, 240]], tk: [1, 4, 10, 24, 48], pw: 0.45, f: v => pin(v, v < 1 ? 1 : 0), at: v => v < 0.1 ? 'No snow on the ground' : pin(v, 1) + ' of snow on the ground' },
  smk: { n: 'Smoke', ic: 'ui-m-smk', field: 1, near: 1, s: [[0, 90, 110, 120, 0], [5, 120, 140, 130, 70], [9, 150, 170, 110, 160], [35, 236, 206, 80, 210], [55, 240, 140, 50, 225], [125, 210, 50, 50, 235], [225, 130, 40, 130, 240], [400, 90, 10, 50, 245]], tk: [9, 35, 55, 125, 225], pw: 0.5, f: v => String(Math.round(v)), at: v => `Smoke near the ground: ${v < 5 ? 'little or none' : Math.round(v) + ' µg/m³, ' + (v < 9 ? 'light' : v < 35 ? 'hazy' : v < 55 ? 'unhealthy for sensitive people' : 'unhealthy')}` },
  fuel: { n: 'Storm fuel', ic: 'ui-m-fuel', field: 1, s: [[0, 60, 90, 110, 0], [100, 64, 104, 128, 90], [500, 66, 150, 124, 195], [1000, 186, 200, 80, 215], [2000, 242, 162, 50, 225], [3000, 222, 70, 48, 230], [4500, 168, 40, 150, 240]], tk: [500, 1000, 2000, 3000, 4000], f: v => v >= 1000 ? v / 1000 + 'k' : String(v), at: v => `Storm fuel (CAPE) ${Math.round(v).toLocaleString()} J/kg: ${v < 250 ? 'little' : v < 1000 ? 'some' : v < 2500 ? 'plenty' : 'extreme'}` },
};
MF.feel.s = MF.tmp.s; ['tmp', 'feel', 'wnd', 'gst', 'hum', 'prs', 'cld'].forEach(k => { MF[k].dk = 1; });
const MORD = ['radar', 'tmp', 'feel', 'rain', 'cld', 'sat', 'wnd', 'gst', 'fuel', 'hum', 'prs', 'snow', 'smk'], mLay = () => MF[PREFS.mf] ? PREFS.mf : 'radar';
/* 1,024-step color table for a layer */
function mTab(k) {
  const F = MF[k]; if (F.tab) return F.tab;
  const s = F.s, lo = s[0][0], hi = s[s.length - 1][0], n = 1024, t = new Uint32Array(n), u = new Uint8ClampedArray(t.buffer);
  for (let i = 0, j = 0; i < n; i++) { const v = lo + (hi - lo) * i / (n - 1); while (j < s.length - 2 && v > s[j + 1][0]) j++; const a = s[j], b = s[j + 1], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); for (let c = 0; c < 4; c++) u[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; }
  return (F.tab = { t, lo, k: (n - 1) / (hi - lo) });
}
/* NOAA's radar picture is a color for every half dBZ; this turns the colors back into radar strength so the app can draw it
   smoothly. The list runs from 5 to 34.5 dBZ; stronger values follow straight lines between the colors in RHI. */
const RLO = '6376a86074a75d71a6596fa5566ca4536aa45068a34d65a24963a14660a0435e9f4666a4486ea94b76ad4e7eb25186b7538dbc5695c15aa0c75ca8cc5eadcf5cb2c95bb7c55abbc059bfbc58c3b756c7b355cbae54cfaa53d3a550d69d49d68f42d6813bd67335d6642bd65225d64320d63a19d62c13d61d0ed3140dc9130dc1130dbc120db4120cac110ca5110c9d100c95100b8d0f0b870f0b810e0b7e0e0a7a0d0a760c0a720c0a6d0b0a690b09640a09620a';
const RHI = [[34.5, 9, 98, 10], [39.5, 255, 226, 0], [44.5, 255, 177, 0], [45, 255, 159, 0], [50, 255, 0, 0], [55, 177, 0, 0], [60, 255, 255, 255]];
let RDB = null;
function dbzOf(c) {
  if (!RDB) { RDB = { m: new Map(), l: [] }; for (let i = 0; i < RLO.length / 6; i++) { const x = parseInt(RLO.substr(i * 6, 6), 16); RDB.l.push([x >> 16, (x >> 8) & 255, x & 255, 5 + i / 2]); } for (let v = 34.75; v <= 60; v += 0.25) { let j = 0; while (j < RHI.length - 2 && v > RHI[j + 1][0]) j++; const a = RHI[j], b = RHI[j + 1], f = (v - a[0]) / (b[0] - a[0]); RDB.l.push([1, 2, 3].map(q => a[q] + (b[q] - a[q]) * f).concat(v)); } }
  let v = RDB.m.get(c); if (v !== undefined) return v;
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255; let bd = Infinity;
  for (const x of RDB.l) { const d = (x[0] - r) * (x[0] - r) + (x[1] - g) * (x[1] - g) + (x[2] - b) * (x[2] - b); if (d < bd) { bd = d; v = x[3]; } }
  if (bd > 2500) v = r > 150 && b > 120 ? 63 : 0; // the pale colors under 5 dBZ, and the purples past 60
  RDB.m.set(c, v); return v;
}
/* Grid position of a spot on any of the grids the map draws */
const gIJ = (G, la, lo) => G.lcc ? lccIJ(G.m, la, lo) : [((((lo - G.m.lo1) % 360) + 360) % 360) / G.m.di, (G.m.scan & 64 ? la - G.m.la1 : G.m.la1 - la) / G.m.dj];
function mAt(G, la, lo, a = G.v) {
  const [x, y] = gIJ(G, la, lo), i = Math.floor(x), j = Math.floor(y); if (!(i >= 0 && j >= 0 && i < G.nx - 1 && j < G.ny - 1)) return null;
  const k = j * G.nx + i, f = x - i, g = y - j; return ((a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + G.nx] * (1 - f) + a[k + G.nx + 1] * f) * g) * G.sc;
}
/* Colors a grid onto a canvas covering `cv.b` (map bounds). Positions are worked out every 16 pixels and filled in between. */
function mPaint(cv, G, lay) {
  const T = mTab(lay), W = cv.width, H = cv.height, S = 16, cx = Math.ceil(W / S) + 1, cy = Math.ceil(H / S) + 1, X = new Float32Array(cx * cy), Y = new Float32Array(cx * cy), z = cv._z, o = cv._o, q = cv._q;
  for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) { const ll = MAP.unproject([o.x + a * S / q, o.y + b * S / q], z), p = gIJ(G, ll.lat, ll.lng); X[b * cx + a] = p[0]; Y[b * cx + a] = p[1]; }
  const c = cv.getContext('2d'), im = cv._im && cv._im.width === W && cv._im.height === H ? cv._im : (cv._im = c.createImageData(W, H)), out = new Uint32Array(im.data.buffer), v = G.v, nx = G.nx, mx = nx - 1.001, my = G.ny - 1.001, sc = G.sc * T.k, lo = T.lo * T.k, t = T.t; out.fill(0);
  for (let b = 0; b < cy - 1; b++) for (let a = 0; a < cx - 1; a++) {
    const n = b * cx + a, x0 = X[n], x1 = X[n + 1], x2 = X[n + cx], x3 = X[n + cx + 1], y0 = Y[n], y1 = Y[n + 1], y2 = Y[n + cx], y3 = Y[n + cx + 1];
    if (Math.max(x0, x1, x2, x3) < 0 || Math.min(x0, x1, x2, x3) > mx || Math.max(y0, y1, y2, y3) < 0 || Math.min(y0, y1, y2, y3) > my) continue;
    const ye = Math.min(S, H - b * S), xe = Math.min(S, W - a * S);
    for (let r = 0; r < ye; r++) {
      const f = r / S; let px = x0 + (x2 - x0) * f, py = y0 + (y2 - y0) * f; const dx = (x1 + (x3 - x1) * f - px) / S, dy = (y1 + (y3 - y1) * f - py) / S; let w = (b * S + r) * W + a * S;
      for (let s = 0; s < xe; s++, px += dx, py += dy, w++) {
        if (px < 0 || py < 0 || px > mx || py > my) continue;
        const i = px | 0, j = py | 0, k = j * nx + i, u = px - i, g = py - j, val = (v[k] + (v[k + 1] - v[k]) * u) * (1 - g) + (v[k + nx] + (v[k + nx + 1] - v[k + nx]) * u) * g, e = (val * sc - lo) | 0;
        out[w] = t[e < 0 ? 0 : e > 1023 ? 1023 : e];
      }
    }
  }
  c.putImageData(im, 0, 0);
}
let D_last = {};
let MAP = null, MWRAP = null, MAPDIV = null, OVL = null, SVL = null, RVL = null, ZVL = null, REFL = null, LAKL = null, mapSig = '', mapHome = '', EXP = null, MCV = null, LCV = null, FCV = null, BCV = null;
const LAYS = {};
/* A canvas that covers the view plus a margin and follows the map while it is dragged and zoomed */
const mCanvas = (pane, pad) => {
  const cv = L.DomUtil.create('canvas', 'mcv leaflet-zoom-animated'); MAP.getPane(pane).appendChild(cv);
  cv.place = (q, z = MAP.getZoom()) => {
    const s = MAP.getSize(), px = Math.round(s.x * pad), py = Math.round(s.y * pad), o = MAP.getPixelBounds().min.subtract([px, py]), w = s.x + 2 * px, h = s.y + 2 * py;
    cv._z = z; cv._o = o; cv._q = q; cv._nw = MAP.unproject(o, z); const W = Math.round(w * q), H = Math.round(h * q); if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    L.DomUtil.setTransform(cv, MAP.latLngToLayerPoint(cv._nw), 1);
  };
  MAP.on('zoomanim', e => { if (cv._nw) L.DomUtil.setTransform(cv, MAP._latLngToNewLayerPoint(cv._nw, e.zoom, e.center), MAP.getZoomScale(e.zoom, cv._z)); });
  MAP.on('zoom viewreset', () => { if (cv._nw) L.DomUtil.setTransform(cv, MAP.latLngToLayerPoint(cv._nw), MAP.getZoomScale(MAP.getZoom(), cv._z)); });
  return cv;
};
function mapMake(slot) {
  MWRAP = document.createElement('div'); MWRAP.className = 'rwrap';
  const fine = !!(window.matchMedia && matchMedia('(pointer:fine)').matches);
  MWRAP.innerHTML = `<div class="mapc"></div>
    <button class="rstrip" id="mstrip" data-act="go" data-t="alerts" hidden></button>
    <div class="rside"><button class="rbtn rq" data-act="mhelp" aria-label="How to read the map">?</button><button class="rbtn rfs" data-act="mfull" aria-label="Full screen">${ico('ui-m-full')}</button><button class="rbtn" data-act="mhome" aria-label="Center on your location">${ico('ui-target')}</button>${fine ? `<button class="rbtn" data-act="mzoom" data-t="1" aria-label="Zoom in">${ico('ui-m-plus')}</button><button class="rbtn" data-act="mzoom" data-t="-1" aria-label="Zoom out">${ico('ui-m-minus')}</button>` : ''}</div>
    <div class="rscale" id="mscale" aria-hidden="true"></div>
    <div class="rmsg" id="mmsg" hidden role="status"></div>
    <div class="rfoot"><button class="rpill" data-act="mpanel" aria-label="Choose what the map shows"><i id="mfi"></i><span><b id="mfn"></b><small id="fsub"></small></span></button><span class="rplays"><button class="rspd" id="mspd" data-act="mspd" aria-label="Play speed" hidden>1×</button><button class="rplay" id="fplay" data-act="fplay" aria-label="Play">${ico('ui-m-play')}</button></span></div>
    <div class="rtime"><input type="range" id="fslide" min="0" max="10" step="1" value="0" aria-label="Map time"><b id="flbl" class="vh"></b><div class="rdays" id="mdays"></div><div class="rhw"><i class="rsel" aria-hidden="true"></i><div class="rhrs" id="mhrs" aria-hidden="true"></div></div></div>
    <div class="rscrim" data-act="mshut" hidden></div><div class="rpanel" id="mpanel" hidden></div><div class="rhelp" id="mhelp" role="dialog" aria-label="How to read the map" hidden></div>`;
  slot.appendChild(MWRAP); MAPDIV = MWRAP.querySelector('.mapc');
  MAP = L.map(MAPDIV, { center: [PT()[1], PT()[0]], zoom: 8, minZoom: 4, maxZoom: 12, zoomSnap: 0.5, worldCopyJump: false, zoomControl: false });
  MAP.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>'); MAP.attributionControl.addAttribution('Data: NOAA');
  EXP = L.TileLayer.extend({ getTileUrl(c) { const R = 20037508.342789244, s = 2 * R / Math.pow(2, c.z), x0 = -R + c.x * s, y1 = R - c.y * s; return this._url.replace('{bbox}', [x0, y1 - s, x0 + s, y1].map(v => v.toFixed(1)).join(',')); } });
  const pane = (n, z) => { MAP.createPane(n); MAP.getPane(n).style.zIndex = z; MAP.getPane(n).style.pointerEvents = 'none'; };
  pane('lake', 201); pane('spcl', 208); pane('fld', 210); pane('bolt', 235); pane('flow', 220); pane('ref', 250); pane('town', 395); Object.keys(MLAY).forEach(k => { if (MLAY[k].z) pane('p' + k, MLAY[k].z); });
  MCV = mCanvas('fld', 0.2); FCV = mCanvas('flow', 0); LCV = mCanvas('town', 0.12); BCV = mCanvas('bolt', 0.15); ZVL = L.layerGroup().addTo(MAP);
  FMD = L.layerGroup().addTo(MAP); OVL = L.layerGroup().addTo(MAP); SVL = L.layerGroup().addTo(MAP); RVL = L.layerGroup().addTo(MAP);
  const hs = document.getElementById('mhrs'); hs.addEventListener('scroll', tlScroll, { passive: true }); ['pointerdown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click'].forEach(e => hs.addEventListener(e, () => { TLS.hand = Date.now(); if (TL.play) tlPlay(false); }, { passive: true })); hs.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) hs.scrollTo({ left: +b.dataset.i * HRW, behavior: 'smooth' }); });
  hs.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); hs.scrollBy({ left: Math.sign(e.deltaY) * HRW }); } }, { passive: false });
  MAP.on('popupopen', popActs);
  MAP.on('click', e => { if (mPanelShut()) return; mapInspect(e.latlng); });
  MAP.on('movestart zoomstart', () => { FCV.style.opacity = 0; });
  MAP.on('moveend', () => { clearTimeout(OBSL.to); OBSL.to = setTimeout(obsLayer, 500); clearTimeout(MAP._mvT); MAP._mvT = setTimeout(() => { mBox(); mSync(); refLabels(); mRef(); }, 60); });
  mapHome = locKey();
}
/* Border lines: dark on the bright layers, light on the others; counties only once they are big enough to tell apart */
function mRef() { const dk = !!MF[mLay()].dk, ct = MAP.getZoom() >= 6.5, u = refUrl(dk, ct); if (!REFL) REFL = new EXP(u, { pane: 'ref' }).addTo(MAP); else if (REFL._url !== u) REFL.setUrl(u); }
/* Optional layers follow PREFS.mo */
function mapLayers() {
  if (LAYS.sat && LAYS.sat._ln !== MLAY.sat.layer()) { MAP.removeLayer(LAYS.sat); delete LAYS.sat; }
  Object.keys(MLAY).forEach(k => {
    const m = MLAY[k], on = k === 'sat' ? mLay() === 'sat' || (mlOn('sat') && mLay() === 'radar') : mlOn(k);
    if (m.obs || m.mine || m.own) return;
    if (on && !LAYS[k]) { const ln = typeof m.layer === 'function' ? m.layer() : m.layer; LAYS[k] = (m.vel ? velLayer() : m.wms ? L.tileLayer.wms(m.wms, { layers: ln, format: 'image/png', transparent: true, version: '1.3.0', pane: 'p' + k, opacity: m.op }) : new EXP(k === 'haz' ? hazUrl(HAZQ) : m.url, { pane: 'p' + k, opacity: k === 'haz' && tlStops()[tlCur()].k === 'f' ? 0 : m.op })).addTo(MAP); LAYS[k]._ln = ln; }
    else if (!on && LAYS[k]) { MAP.removeLayer(LAYS[k]); delete LAYS[k]; }
  });
  if (mlOn('lak') && !LAKL) LAKL = new EXP(LAKE_URL, { pane: 'lake', opacity: 0.5, minZoom: 6 }).addTo(MAP); else if (!mlOn('lak') && LAKL) { MAP.removeLayer(LAKL); LAKL = null; }
  mRef();
  obsLayer(); refLabels();
  if (LAYS.vel && LAYS.vel.wmsParams._t !== Math.floor(radT / 6e4)) LAYS.vel.setParams({ _t: Math.floor(radT / 6e4) });
  mLive(); if (LAYS.haz) hazSync(tlStops()[tlCur()]);
}
/* ---------- the time bar ---------- */
/* t: 0 is now, otherwise a time. The bar's stops are the past hour (radar), now, the next 18 hours and then every 3 hours. */
const TL = { t: 0, play: 0, spd: 1, times: [], at: 0, src: '', max: 0, msg: '' };
function tlStops() {
  const H = 36e5, now = Date.now(), out = []; if (MF[mLay()].tile) return [{ t: 0, k: 'n' }];
  if (mLay() === 'radar') { const p = TL.times.filter(t => t > now - 64 * 6e4); if (p.length > 3) { const st = Math.max(1, Math.round((p.length - 1) / 10)); for (let i = p.length - 1 - st; i >= 0; i -= st) out.unshift({ t: p[i], k: 'p' }); } else for (let m = 60; m >= 6; m -= 6) out.push({ t: Math.floor((now - m * 6e4) / 12e4) * 12e4, k: 'p' }); }
  out.push({ t: 0, k: 'n' });
  const h0 = Math.floor(now / H) * H + H, end = TL.max > now ? TL.max : now + 42 * H; for (let i = 0; i < 18; i++) out.push({ t: h0 + i * H, k: 'f' });
  for (let t = Math.ceil((h0 + 18 * H) / (3 * H)) * 3 * H; t <= end; t += 3 * H) out.push({ t, k: 'f' });
  return out;
}
function tlCur(S = tlStops()) { if (!TL.t) return S.findIndex(s => s.k === 'n'); let b = 0, d = Infinity; S.forEach((s, i) => { const x = Math.abs((s.t || Date.now()) - TL.t); if (x < d) { d = x; b = i; } }); return b; }
const futOpen = () => tab === 'radar' && PREFS.rmode !== 'loop' && TL.t > Date.now();
const mapOpen = () => tab === 'radar' && PREFS.rmode !== 'loop' && !!window.L && document.visibilityState !== 'hidden';
/* ---------- what the map draws from ---------- */
let MB = null;          // the area loaded, a bit larger than the view
const MFC = new Map();  // loaded grids, newest last
const mKeep = (k, g) => { g.key = k; MFC.delete(k); MFC.set(k, g); let b = 0; for (const x of MFC.values()) b += mBytes(x); for (const [q, x] of MFC) { if (b <= 20e6 || q === k) break; b -= mBytes(x); MFC.delete(q); } return g; };
/* About 20 MB of maps at most, so Android has no reason to stop the app's display while the map is open */
const mBytes = g => (g.v.BYTES_PER_ELEMENT + (g.U ? 8 : 0) + (g.T2 ? 4 : 0) + (g.uh ? 4 : 0)) * g.nx * g.ny;
function mBox() {
  const b = MAP.getBounds(), w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth(), W = e - w, H = n - s;
  if (MB && w >= MB.w && e <= MB.e && s >= MB.s && n <= MB.n && MB.e - MB.w < W * 2.6) return MB;
  const r = v => Math.round(v * 10) / 10, p = 0.22; MB = { w: r(Math.max(-179, w - W * p)), e: r(Math.min(179, e + W * p)), s: r(Math.max(-60, s - H * p)), n: r(Math.min(75, n + H * p)) };
  MB.k = [MB.w, MB.s, MB.e, MB.n].join(); return MB;
}
/* Live radar: NOAA's quality-controlled 1 km mosaic, every 2 minutes */
const radReg = () => { const c = MB ? { lat: (MB.s + MB.n) / 2, lng: (MB.w + MB.e) / 2 } : { lat: PT()[1], lng: PT()[0] }; return c.lng > 120 ? 'guam' : c.lat > 50 && c.lng < -125 ? 'alaska' : c.lat < 30 && c.lng < -145 ? 'hawaii' : c.lat < 21 && c.lng > -72 ? 'carib' : 'conus'; };
const radOws = r => `https://opengeo.ncep.noaa.gov/geoserver/${r}/${r}_bref_qcd/ows?service=WMS&version=1.3.0`;
async function radTimes() {
  const r = radReg(); if (TL.src === r && Date.now() - TL.at < 9e4) return TL.times;
  const x = await get(radOws(r) + '&request=GetCapabilities'), m = /<Dimension name="time"[^>]*>([^<]+)/.exec(x); if (!m) throw new Error('NOAA has no radar times right now');
  TL.times = m[1].split(',').map(t => Date.parse(t.trim())).filter(isFinite).sort((a, b) => a - b); TL.at = Date.now(); TL.src = r; return TL.times;
}
async function radGrid(st, B) {
  const T = await radTimes(), t = st.t ? T.reduce((a, b) => Math.abs(b - st.t) < Math.abs(a - st.t) ? b : a, T[0]) : T[T.length - 1], k = `o|${t}|${B.k}`; if (MFC.has(k)) return mKeep(k, MFC.get(k));
  const step = Math.max(0.01, Math.ceil((B.e - B.w) / 11) / 100), nx = Math.round((B.e - B.w) / step), ny = Math.round((B.n - B.s) / step), r = radReg();
  const u8 = await getB(`${radOws(r)}&request=GetMap&layers=${r}_bref_qcd&styles=&format=image/png&transparent=true&crs=CRS:84&bbox=${B.w},${B.s},${B.e},${B.n}&width=${nx}&height=${ny}&time=${new Date(t).toISOString()}`);
  if (new Uint8Array(u8, 0, 1)[0] !== 0x89) throw new Error('NOAA sent no radar picture');
  const im = await createImageBitmap(new Blob([u8], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = nx; c.height = ny;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); if (im.close) im.close();
  const px = new Uint32Array(x.getImageData(0, 0, nx, ny).data.buffer), v = new Int16Array(nx * ny); let lc = 0, lv = -20;
  for (let i = 0; i < v.length; i++) { const p = px[i]; if (p >>> 24 < 128) { v[i] = -20; continue; } if (p !== lc) { lc = p; lv = Math.round(dbzOf(p & 0xffffff) * 2); } v[i] = lv; }
  return mKeep(k, { nx, ny, v, sc: 0.5, t, src: 'radar', m: { lo1: B.w + step / 2, la1: B.n - step / 2, di: step, dj: step, scan: 0 } });
}
/* Forecast hours: the HRRR model for the area in view, or the GFS when zoomed far out. Only the hours looked at are downloaded. */
const MFV = { radar: '&var_REFC=on&var_MXUPHL=on&lev_entire_atmosphere=on&lev_5000-2000_m_above_ground=on', tmp: '&var_TMP=on&lev_2_m_above_ground=on', wnd: '', gst: '&var_GUST=on&lev_surface=on', rain: '&var_APCP=on&lev_surface=on', fuel: '&var_CAPE=on&lev_surface=on', feel: '&var_TMP=on&var_RH=on&lev_2_m_above_ground=on', hum: '&var_RH=on&lev_2_m_above_ground=on', cld: '&var_TCDC=on&lev_entire_atmosphere=on', prs: '&var_MSLMA=on&lev_mean_sea_level=on', snow: '&var_SNOD=on&lev_surface=on', smk: '&var_MASSDEN=on&lev_8_m_above_ground=on' }, MFUV = '&var_UGRD=on&var_VGRD=on&lev_10_m_above_ground=on';
const MRUN = { at: 0, p: null, gfs: 0 };
function mRuns() { if (!MRUN.p || Date.now() - MRUN.at > 8 * 6e4) { MRUN.at = Date.now(); MRUN.p = hrrrRuns().then(r => { if (!r.hr && !r.ext) throw new Error('no HRRR run yet'); if (r.ext) TL.max = r.ext.ref + 48 * 36e5; return r; }).catch(e => { MRUN.p = null; throw e; }); } return MRUN.p; }
const mWide = B => B.e - B.w > 13 || B.n - B.s > 12 || B.w < -130 || B.e > -62 || B.s < 21 || B.n > 53;
async function mFile(lay, t, B) {
  if (mWide(B)) { const ref = Math.floor((Date.now() - 5 * 36e5) / 216e5) * 216e5 - MRUN.gfs * 216e5, d = utcDay(ref), h = p2(new Date(ref).getUTCHours()), f = Math.max(1, Math.round((t - ref) / 36e5)); return { id: `gfs${ref}:${f}`, src: 'GFS', ref, f, u: `https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?dir=%2Fgfs.${d}%2F${h}%2Fatmos&file=gfs.t${h}z.pgrb2.0p25.f${String(f).padStart(3, '0')}` }; }
  const R = await mRuns(), h = r => Math.round((t - r.ref) / 36e5), r = lay !== 'rain' && R.hr && h(R.hr) <= 18 ? R.hr : R.ext && h(R.ext) <= 48 ? R.ext : R.hr, f = Math.max(lay === 'rain' ? 1 : 0, h(r)); if (f > 48) throw new Error('that hour is not out yet');
  return { id: `h${r.ref}:${f}`, src: 'HRRR', ref: r.ref, f, u: `${NOMADS}?dir=%2Fhrrr.${r.day}%2Fconus&file=hrrr.t${p2(r.h)}z.wrfsfcf${p2(f)}.grib2` };
}
const mUV = (lay, st) => lay === 'wnd' || lay === 'feel' || (!!MF[lay].uv && mlOn('flow') && !mStill()) || (!!st && st.k === 'f' && mlOn('wnd'));
/* 5.2.1: with station temperatures on, a forecast hour also brings the 2 m temperature, in the same download (about 0.1 MB in all) */
const mT2 = (lay, st) => st.k === 'f' && mlOn('tmp') && lay !== 'tmp';
const mXt = (lay, st) => (mUV(lay, st) ? 1 : 0) + (mT2(lay, st) ? 2 : 0);
async function mGrid(lay, st, B) {
  if (lay === 'radar' && st.k !== 'f') return radGrid(st, B);
  if (PREFS.wifiOnly && nat('metered') === true) throw new Error('Forecast maps wait for Wi-Fi (Settings → Look and units → Data use)');
  if (MF[lay].near && mWide(B)) throw new Error('Zoom in to see smoke');
  const t = st.t || Date.now(), F = await mFile(lay, t, B), uv = mUV(lay, st), t2 = mT2(lay, st), xt = mXt(lay, st), k = `m|${lay}|${F.id}|${B.k}|${xt}`, hit = [xt, 1, 2, 3].filter(x => (x & xt) === xt).map(x => MFC.get(`m|${lay}|${F.id}|${B.k}|${x}`)).find(Boolean); if (hit) return hit;
  let ms; try { ms = grib2(await getB(`${F.u}${F.src === 'GFS' ? MFV[lay].replace('MSLMA', 'PRMSL') : MFV[lay]}${uv ? MFUV : ''}${t2 && lay !== 'feel' ? MFV.tmp : ''}&subregion=&toplat=${B.n}&leftlon=${B.w}&rightlon=${B.e}&bottomlat=${B.s}`)); } catch (e) { if (F.src === 'GFS' && /404/.test(e.message) && !MRUN.gfs) { MRUN.gfs = 1; return mGrid(lay, st, B); } throw e; }
  const pick = (c, n, l) => ms.filter(m => m.disc === 0 && m.cat === c && m.num === n && (l == null || m.surf === l)).sort((a, b) => a.ft - b.ft)[0], U = pick(2, 2), V = pick(2, 3);
  const A = lay === 'radar' ? pick(16, 196) : lay === 'tmp' ? pick(0, 0) : lay === 'gst' ? pick(2, 22) : lay === 'rain' ? pick(1, 8) : lay === 'fuel' ? pick(7, 6) : lay === 'feel' ? pick(0, 0) : lay === 'hum' ? pick(1, 1) : lay === 'cld' ? pick(6, 1) : lay === 'prs' ? pick(3, 198) || pick(3, 1) : lay === 'snow' ? pick(1, 11) : lay === 'smk' ? pick(20, 0) : U, Hm = lay === 'feel' ? pick(1, 1) : null; if (!A) throw new Error('that hour is not out yet');
  const n = A.nx * A.ny, v = new Float32Array(n), cv = lay === 'tmp' ? k2f : lay === 'gst' ? ms2mph : lay === 'rain' ? x => x / 25.4 : lay === 'prs' ? x => x / 3386.39 : lay === 'snow' ? x => x * 39.37 : lay === 'smk' ? x => x * 1e9 : x => x, lo = MF[lay].s[0][0];
  for (let i = 0; i < n; i++) { const x = lay === 'wnd' ? ms2mph(Math.hypot(U.v[i], V.v[i])) : lay === 'feel' ? feelF(k2f(A.v[i]), Hm ? Hm.v[i] : 50, ms2mph(Math.hypot(U.v[i], V.v[i]))) : cv(A.v[i]); v[i] = isFinite(x) ? x : lo; }
  const g = { nx: A.nx, ny: A.ny, v, sc: 1, t: F.ref + F.f * 36e5, ref: F.ref, src: F.src, lcc: A.tmpl3 === 30, m: Object.assign({}, A, { v: null }) }; if (U && V) { g.U = U.v; g.V = V.v; } const T2 = t2 && pick(0, 0, 103); if (T2 && T2.nx === A.nx) { g.T2 = new Float32Array(n); for (let i = 0; i < n; i++) g.T2[i] = k2f(T2.v[i]); } const uh = lay === 'radar' && pick(7, 199); if (uh) g.uh = uh.v;
  return mKeep(k, g);
}
/* NWS wind chill at 50° and below, heat index at 80° and above, the air temperature between */
const feelF = (T, h, w) => T <= 50 && w >= 3 ? Math.min(T, 35.74 + 0.6215 * T - 35.75 * Math.pow(w, 0.16) + 0.4275 * T * Math.pow(w, 0.16)) : T >= 80 && h >= 40 ? Math.max(T, -42.379 + 2.04901523 * T + 10.14333127 * h - 0.22475541 * T * h - 0.00683783 * T * T - 0.05481717 * h * h + 0.00122874 * T * T * h + 0.00085282 * T * h * h - 0.00000199 * T * T * h * h) : T;
const MLD = new Map(), MGOT = new Map(); // downloads under way, and which loaded grid each stop uses
function mLoad(lay, st, B = MB) { const k = `${lay}|${st.t || 'now'}|${B.k}|${mXt(lay, st)}`; let p = MLD.get(k); if (!p) { p = mGrid(lay, st, B).then(g => { MGOT.set(k, [g.key, Date.now()]); if (MGOT.size > 300) MGOT.clear(); return g; }).finally(() => MLD.delete(k)); MLD.set(k, p); } return p; }
/* The grid for a stop if it is already here */
function mPeek(lay, st, B = MB) { const x = B && MGOT.get(`${lay}|${st.t || 'now'}|${B.k}|${mXt(lay, st)}`); return x && (st.t || Date.now() - x[1] < 12e4) ? MFC.get(x[0]) || null : null; }
let MCUR = null, MSEQ = 0; // the grid on screen
const mMsg = (t, hold) => { const e = document.getElementById('mmsg'); clearTimeout(TL.mt); if (!e) return; e.hidden = !t; e.textContent = t || ''; if (t && !hold) TL.mt = setTimeout(() => { e.hidden = true; }, 6000); };
/* An empty map says it is empty, so it can't be mistaken for one that didn't load */
const MNONE = { radar: [15, 'No rain or storms in view'], rain: [0.01, 'No rain in view by then'], snow: [0.2, 'No snow on the ground in view'], smk: [5, 'Little or no smoke in view'], fuel: [100, 'No storm fuel in view'] };
function mNone(g, lay, B, st) { const q = MNONE[lay]; if (!q || TL.play) return ''; if (g.top == null) { let m = -Infinity; for (let i = 0; i < g.v.length; i++) if (g.v[i] > m) m = g.v[i]; g.top = m * g.sc; } return g.top >= q[0] ? '' : q[1] + (lay === 'radar' && st.k === 'f' ? ' at this hour' : ''); }
/* Shows the chosen time: draws at once if it is loaded, otherwise says so and draws when it arrives */
async function mSync() {
  if (!MAP || !MAP.getSize().x) return; if (!MB) mBox();
  const S = tlStops(), i = tlCur(S), st = S[i], lay = mLay(), n = ++MSEQ, B = MB; clearTimeout(TL.rt); tlUI(S, i);
  mOver(st); boltDraw(st); mLive(st); hazSync(st); if (st.k !== 'f') obsDraw(st);
  if (MF[lay].tile) { mBlank(); mMsg(st.k === 'n' ? '' : 'Satellite pictures are live only. This is the latest one.', 1); townDraw(); flowStart(); obsDraw(st); return true; }
  const slow = setTimeout(() => { if (n === MSEQ) { mMsg(st.k === 'f' ? `Loading ${fHM(st.t)}…` : 'Loading…', 1); obsDraw(st); } }, 350);
  try {
    const g = await mLoad(lay, st, B); clearTimeout(slow); if (n !== MSEQ || B !== MB) return;
    MCUR = { st, lay, g }; MCV.place(1); mPaint(MCV, g, lay); mMsg(mNone(g, lay, B, st)); tlUI(S, i); townDraw(); flowStart(); rotDraw(st); obsDraw(st);
    if (!TL.play && st.k === 'f') { const nx = S[i + 1]; if (nx) mLoad(lay, nx, B).catch(() => {}); } // the next hour is ready when the finger gets there
    return true;
  } catch (e) {
    clearTimeout(slow); if (n !== MSEQ) return false; if (MCUR && MCUR.st.t !== st.t) { mBlank(); RVL.clearLayers(); townDraw(); flowStart(); } obsDraw(st); // never leave another hour's map under this hour's label
    const own = /Wi-Fi|not out|^Zoom/.test(e.message), off = /^HTTP (0|-1)$|timeout|fetch|network|resolve host|unreachable/i.test(e.message);
    mMsg(nmPaused() && st.k === 'f' ? nmMsg() + '.' : own ? e.message + '.' : off ? 'No connection to NOAA. Trying again every 15 seconds.' : `This map didn't load (${e.message}). Trying again every 15 seconds.`, 1);
    if (!own) TL.rt = setTimeout(() => { if (mapOpen() && !TL.play) mSync(); }, 15e3); return false; }
}
const mBlank = () => { MCUR = null; MCV.getContext('2d').clearRect(0, 0, MCV.width, MCV.height); };
/* Velocity and the clouds under the radar are live pictures: they show at Now only */
function mLive(st = tlStops()[tlCur()]) {
  const on = st.k === 'n' && !TL.play, rad = mLay() === 'radar', vel = on && mlOn('vel'), sat = on && mlOn('sat');
  if (LAYS.vel) LAYS.vel.setOpacity(vel ? MLAY.vel.op : 0); if (LAYS.sat) LAYS.sat.setOpacity(!rad ? 1 : sat ? MLAY.sat.op : 0);
  MCV.style.opacity = rad && vel ? 0.3 : rad && sat ? 0.85 : 1;
}
/* Watches and advisories: at Now everything NWS has issued, at a later hour only what is in effect then. NOAA's map service keeps the
   times as text, so the list of start and end times in the area is read first (1 to 25 KB, every 5 minutes) and the wrong ones left out.
   Anything not on the list still shows. */
const HAZT = { k: '', at: 0, L: null, p: null }, HAZQ = "sig IN ('W','A','Y')";
const hazUrl = w => MLAY.haz.url.replace(/layerDefs=[^&]*/, 'layerDefs=' + encodeURIComponent(JSON.stringify({ 1: w }))) + '&_=' + Math.floor(Date.now() / 3e5);
function hazTimes(B) {
  if (HAZT.k === B.k && HAZT.L && Date.now() - HAZT.at < 3e5) return Promise.resolve(HAZT.L);
  if (!HAZT.p || HAZT.pk !== B.k) { HAZT.pk = B.k; HAZT.p = getJ(`${MS}eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query?where=${encodeURIComponent(HAZQ)}&geometry=${B.w},${B.s},${B.e},${B.n}&geometryType=esriGeometryEnvelope&inSR=4326&outFields=onset,ends&returnDistinctValues=true&returnGeometry=false&f=json`).then(j => { if (!j || !j.features) throw new Error('no list'); HAZT.k = B.k; HAZT.at = Date.now(); return (HAZT.L = j.features.map(f => f.attributes)); }).finally(() => { HAZT.p = null; }); }
  return HAZT.p;
}
async function hazSync(st) {
  const y = LAYS.haz; if (!y || !MB) return; let w = HAZQ;
  if (st.k === 'f') {
    let L; try { L = await hazTimes(MB); } catch (e) { L = null; }
    if (LAYS.haz !== y || tlStops()[tlCur()].t !== st.t) return; // moved on while it loaded
    if (!L) { y.setOpacity(0); return; }
    const q = a => [...new Set(a)].map(x => `'${String(x).replace(/'/g, '')}'`).join(','), late = q(L.filter(a => Date.parse(a.onset) > st.t).map(a => a.onset)), over = q(L.filter(a => Date.parse(a.ends) <= st.t).map(a => a.ends));
    w += (late ? ` AND onset NOT IN (${late})` : '') + (over ? ` AND ends NOT IN (${over})` : '');
    if (w.length > 1500) { mMsg('Zoom in to see watches and advisories for this hour.'); y.setOpacity(0); return; }
  }
  y.setOpacity(MLAY.haz.op); const u = hazUrl(w); if (y._url !== u) y.setUrl(u);
}
/* ---------- the day and hour strip: swipe it, the time in the middle is the one on the map ---------- */
const HRW = 64, TLS = { k: '', S: [], want: 0, user: 0, hand: 0, to: 0 };
function tlUI(S, i) {
  const $e = id => document.getElementById(id), sl = $e('fslide'), hs = $e('mhrs'); if (!sl || !hs) return;
  const st = S[i], now = Date.now(), lay = mLay(), F = MF[lay], g = MCUR && MCUR.st.t === st.t && MCUR.lay === lay ? MCUR.g : null, rt = g && g.src === 'radar' ? g.t : 0, hrs = Math.round((st.t - now) / 36e5);
  sl.max = S.length - 1; sl.value = i; MWRAP.classList.toggle('fut', st.k === 'f');
  const lb = st.k === 'n' ? 'Now' : st.k === 'p' ? tm(rt || st.t) : `${dayKey(st.t) === dayKey(now) ? 'Today' : fD.format(st.t)} ${fHM(st.t)}`, src = g ? g.src : '';
  const sb = F.tile ? 'NOAA GOES, latest' : st.k === 'n' ? (lay === 'radar' ? (rt ? (now - rt > 12 * 6e4 ? `Not live: ${Math.round((now - rt) / 6e4)} min old` : `Live, ${tm(rt)}`) : 'Loading radar') : `Now, ${src || 'HRRR'} model`) : st.k === 'p' ? `${Math.max(1, Math.round((now - (rt || st.t)) / 6e4))} min ago` : `Forecast, ${hrs < 1 ? 'under 1 h' : `${hrs} h ahead`}${src ? ', ' + src : ''}`;
  MWRAP.classList.toggle('stale', st.k === 'n' && !!rt && now - rt > 12 * 6e4); // a picture that stopped updating must not look live
  $e('flbl').textContent = lb; $e('fsub').textContent = sb; sl.setAttribute('aria-valuetext', lb + ', ' + sb); if ($e('mfn').textContent !== F.n) { $e('mfn').textContent = F.n; $e('mfi').innerHTML = ico(F.ic); }
  const k = [S.length, S[0].t, S[S.length - 1].t, lay, U().h24, dayKey(now)].join(), dk = s => dayKey(s.t || now);
  if (TLS.k !== k) {
    TLS.k = k; const ap = t => { const h = fHM(t).split(' '); return `<b>${esc(h[0].replace(/:00$/, U().h24 ? ':00' : ''))}</b>${h[1] ? `<small>${esc(h[1])}</small>` : ''}`; };
    hs.innerHTML = '<i class="pad"></i>' + S.map((s, j) => `<span class="rh ${s.k}${j && dk(s) !== dk(S[j - 1]) ? ' nd' : ''}" data-i="${j}">${s.k === 'n' ? '<b>Now</b>' : s.k === 'p' ? `<b class="s">${esc(tm(s.t).replace(/ [AP]M/, ''))}</b>` : ap(s.t)}</span>`).join('') + '<i class="pad"></i>';
    const D = [...new Set(S.map(dk))]; $e('mdays').innerHTML = D.map(d => { const j = S.findIndex(s => dk(s) === d), t = S[j].t || now; return `<button data-act="mday" data-t="${d === dayKey(now) ? S.findIndex(s => s.k === 'n') : j}" data-d="${d}">${esc(fD.format(t))} <small>${+d.slice(8)}</small></button>`; }).join('');
  }
  TLS.S = S; const c = hs.querySelector('.rh.on'), n = hs.children[i + 1]; if (c !== n) { if (c) c.classList.remove('on'); if (n) n.classList.add('on'); }
  $e('mdays').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.d === dk(st)));
  if (!TLS.user && Math.abs(hs.scrollLeft - i * HRW) > 2) { TLS.want = i * HRW; hs.scrollLeft = i * HRW; }
}
/* A swipe: labels follow the finger; hours already loaded draw at once, the others load when the strip settles */
function tlScroll() {
  const hs = document.getElementById('mhrs'); if (TL.play || (!TLS.user && (Date.now() - TLS.hand > 1200 || Math.abs(hs.scrollLeft - TLS.want) < 3))) return; // the app moved it, not a finger
  const pick = () => TLS.S[Math.max(0, Math.min(TLS.S.length - 1, Math.round(hs.scrollLeft / HRW)))];
  TLS.user = 1; clearTimeout(TLS.end); TLS.end = setTimeout(() => { const s = pick(); TLS.user = 0; TLS.want = hs.scrollLeft; clearTimeout(TLS.to); if (s) { TL.t = s.t; mSync(); } }, 180);
  const s = pick(); if (!s || s.t === TL.t) return; TL.t = s.t; tlUI(TLS.S, TLS.S.indexOf(s)); clearTimeout(TLS.to); if (mPeek(mLay(), s)) TLS.to = setTimeout(mSync, 0);
}
/* Play: the past hour of radar over and over, or from here through the forecast */
function tlPlay(on) {
  clearTimeout(TL.play); TL.play = 0; const b = document.getElementById('fplay');
  if (on) {
    const S0 = tlStops(), past = tlCur(S0) <= S0.findIndex(s => s.k === 'n') && mLay() === 'radar';
    if (past) S0.filter(s => s.k !== 'f').forEach(s => { if (MB) mLoad('radar', s).catch(() => {}); });
    const step = async () => {
      if (!mapOpen()) { tlPlay(false); return; } const S = tlStops(), ni = S.findIndex(s => s.k === 'n'); let i = tlCur(S) + 1; if (past ? i > ni : i >= S.length) i = past ? 0 : ni;
      TL.t = S[i].t; if (!past) S.slice(i + 1, i + 3).forEach(s => mLoad(mLay(), s).catch(() => {}));
      const id = TL.play, t0 = Date.now(), ok = await mSync(); if (TL.play !== id || !TL.play) return;
      const end = past ? i === ni : i === S.length - 1; TL.play = setTimeout(step, Math.max(40, (end ? 1500 : ok === false ? 900 : past ? 330 : 620) / TL.spd - (Date.now() - t0)));
    };
    TL.play = setTimeout(step, 30);
  }
  const sp1 = document.getElementById('mspd'); if (sp1) sp1.hidden = !TL.play;
  if (b) { b.innerHTML = ico(TL.play ? 'ui-m-pause' : 'ui-m-play'); b.setAttribute('aria-label', TL.play ? 'Pause' : 'Play'); }
}
/* ---------- town and state names, and numbers across the full-color layers ---------- */
const TOWN = { k: '', L: [], B: [] };
const STC = 'AL32.8-86.8AR34.8-92.4AZ34.3-111.6CA37.2-119.3CO39-105.5CT41.6-72.7DE39-75.5FL28.5-81.7GA32.6-83.4IA42-93.5ID44.2-114.6IL40-89.2IN39.9-86.3KS38.5-98.4KY37.5-85.3LA31-92MA42.3-71.8MD39-76.8ME45.3-69.2MI44.2-84.8MN46.3-94.3MO38.4-92.5MS32.7-89.7MT47-109.6NC35.5-79.4ND47.4-100.5NE41.5-99.8NH43.7-71.6NJ40.2-74.7NM34.4-106.1NV39.3-116.6NY42.9-75.5OH40.3-82.8OK35.6-97.5OR43.9-120.6PA40.9-77.8RI41.6-71.5SC33.9-80.9SD44.4-100.2TN35.8-86.3TX31.4-99.3UT39.3-111.7VA37.5-78.8VT44-72.7WA47.4-120.4WI44.6-89.9WV38.6-80.6WY43-107.5'.match(/[A-Z]{2}[\d.]+-[\d.]+/g).map(x => { const m = /^(..)([\d.]+)-([\d.]+)$/.exec(x); return [m[1], +m[2], -m[3]]; });
const townN = s => s.replace(/ (city|town|village|municipality|urban|metro|metropolitan|consolidated|unified)\b.*$| \(balance\)$|-[A-Z].* County.*$| County$/, '');
function townDraw() {
  if (!MAP || !LCV) return; const lay = mLay(), x = LCV.getContext('2d'), on = mlOn('lbl'), F = MF[lay], G = F.field && MCUR && MCUR.lay === lay ? MCUR.g : null;
  if (on && !GZ) { gazLoad().then(() => townDraw()).catch(() => {}); return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1); LCV.place(dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, LCV.width, LCV.height);
  const o = LCV._o, w = LCV.width / dpr, h = LCV.height / dpr, b = MAP.getBounds().pad(0.12), z = MAP.getZoom(), k = [o.x, o.y, z, !!F.field, on, locKey(), placeSig()].join();
  if (TOWN.k !== k) {
    TOWN.k = k; TOWN.L = []; TOWN.B = []; const s = b.getSouth(), n = b.getNorth(), e = b.getEast(), we = b.getWest(), A = [], box = TOWN.B, pt = (la, lo) => MAP.project([la, lo], z).subtract(o), Lx = LX();
    const mine = [...(Lx ? [[Lx.lat, Lx.lon, FOLLOW ? 'You' : String(Lx.n)]] : []), ...(mlOn('pl') ? WATCH().map(q => [+q.lat, +q.lon, String(q.n).split(',')[0]]) : [])];
    for (const q of mine) { const p = pt(q[0], q[1]); box.push([p.x - 12, p.y - 14, p.x + 20 + q[2].length * 8, p.y + 12]); }
    if (on) {
      if (z <= 7) for (const [c, la, lo] of STC) { if (la < s || la > n || lo < we || lo > e) continue; const p = pt(la, lo), t = STNAME[c] || c; x.font = '600 12.5px system-ui, sans-serif'; const tw = x.measureText(t).width / 2 + 8; TOWN.L.push({ x: p.x, y: p.y, n: t, st: 1 }); box.push([p.x - tw, p.y - 9, p.x + tw, p.y + 9]); }
      for (const r of GZ.p) { const la = +r[2], lo = +r[3]; if (la > s && la < n && lo > we && lo < e) A.push([+r[4], la, lo, townN(r[0])]); }
      A.sort((p, q) => q[0] - p[0]); x.font = '600 13px system-ui, sans-serif'; const have = new Set(mine.map(q => q[2])), gx = F.field ? 34 : 26, gy = F.field ? 30 : 22;
      for (const t of A.slice(0, 700)) { if (TOWN.L.length > 60 || have.has(t[3])) continue; const p = pt(t[1], t[2]), tw = x.measureText(t[3]).width / 2, r = [p.x - tw - gx, p.y - 18 - gy, p.x + tw + gx, p.y + 4 + gy]; if (box.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; box.push([p.x - tw - 2, p.y - 18, p.x + tw + 2, p.y + 4]); TOWN.L.push({ x: p.x, y: p.y, n: t[3], big: t[0] > 60 }); have.add(t[3]); }
    }
  }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (G && F.iso) isoDraw(x, G, w, h, o, z);
  if (G) { // values on a staggered grid, dark on bright colors and light on dark ones, skipping names
    const T = mTab(lay), px = new Uint8Array(T.t.buffer); x.font = '600 13px system-ui, sans-serif'; const cx = 66, cy = 34;
    const ox = -(((o.x % (2 * cx)) + 2 * cx) % (2 * cx)), oy = -(((o.y % (2 * cy)) + 2 * cy) % (2 * cy)); // the numbers stay put on the map while it is dragged
    for (let r = 0; oy + r * cy < h + cy; r++) for (let c = 0; ox + c * cx < w + cx; c++) {
      const X = ox + c * cx + (r % 2 ? cx / 2 : 0), Y = oy + r * cy; if (TOWN.B.some(q => X + 13 > q[0] && X - 13 < q[2] && Y + 8 > q[1] && Y - 8 < q[3])) continue;
      const ll = MAP.unproject([o.x + X, o.y + Y], z), v = mAt(G, ll.lat, ll.lng); if (v == null || (lay === 'rain' && v < 0.01) || (lay === 'fuel' && v < 100) || (lay === 'snow' && v < 0.2) || (lay === 'smk' && v < 5) || (lay === 'cld' && v < 5)) continue;
      const q = Math.max(0, Math.min(1023, (v - T.lo) * T.k | 0)) * 4, lum = (px[q] * 0.3 + px[q + 1] * 0.59 + px[q + 2] * 0.11) * px[q + 3] / 255 + 26 * (1 - px[q + 3] / 255);
      x.fillStyle = lum > 112 ? 'rgba(8,18,26,.8)' : 'rgba(238,245,249,.86)'; x.fillText(lay === 'fuel' ? String(Math.round(v / 50) * 50) : lay === 'rain' ? (isMM() ? String(Math.round(v * 25.4)) : v.toFixed(v < 1 ? 2 : 1)) : lay === 'snow' ? (isMM() ? String(Math.round(v * 2.54)) : v.toFixed(v < 1 ? 1 : 0)) : lay === 'cld' || lay === 'hum' ? String(Math.round(v)) : F.f(v).replace('°', ''), X, Y);
    }
  }
  const txt = (s, X, Y, font, fill, hl) => { x.font = font; x.lineWidth = hl; x.strokeStyle = 'rgba(6,14,20,.72)'; x.strokeText(s, X, Y); x.fillStyle = fill; x.fillText(s, X, Y); };
  for (const t of TOWN.L) {
    if (t.st) { txt(t.n, t.x, t.y, '600 12.5px system-ui, sans-serif', 'rgba(226,238,245,.82)', 2.5); continue; }
    x.beginPath(); x.arc(t.x, t.y, 2.4, 0, 7); x.fillStyle = 'rgba(6,14,20,.6)'; x.fill(); x.lineWidth = 1.4; x.strokeStyle = '#fff'; x.stroke();
    txt(t.n, t.x, t.y - 11, `${t.big ? 600 : 500} ${t.big ? 13.5 : 12.5}px system-ui, sans-serif`, '#fff', 3);
  }
}
/* Lines of equal pressure every 0.1 inHg (or 4 mb) */
function isoDraw(x, G, w, h, o, z) {
  const S = 14, cx = Math.ceil(w / S) + 1, cy = Math.ceil(h / S) + 1, V = new Float32Array(cx * cy), mb = isHPa(), k = mb ? 33.8639 / 4 : 10; let lo = Infinity, hi = -Infinity;
  for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) { const ll = MAP.unproject([o.x + a * S, o.y + b * S], z), v = mAt(G, ll.lat, ll.lng); V[b * cx + a] = v == null ? NaN : v * k; if (v != null) { lo = Math.min(lo, v * k); hi = Math.max(hi, v * k); } }
  x.beginPath();
  for (let q = Math.ceil(lo); q <= hi && q - lo < 40; q++) for (let b = 0; b < cy - 1; b++) for (let a = 0; a < cx - 1; a++) {
    const c = [V[b * cx + a], V[b * cx + a + 1], V[(b + 1) * cx + a + 1], V[(b + 1) * cx + a]]; if (c.some(isNaN)) continue; const P = [], X = [a, a + 1, a + 1, a], Y = [b, b, b + 1, b + 1];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, u = c[e], v = c[f]; if ((u < q) !== (v < q)) { const t = (q - u) / (v - u); P.push([(X[e] + (X[f] - X[e]) * t) * S, (Y[e] + (Y[f] - Y[e]) * t) * S]); } }
    for (let e = 0; e + 1 < P.length; e += 2) { x.moveTo(P[e][0], P[e][1]); x.lineTo(P[e + 1][0], P[e + 1][1]); }
  }
  x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 1.2; x.stroke();
}
/* ---------- moving wind lines ---------- */
const FLW = { id: 0, P: [], g: null, k: '' };
const mStill = () => LOWB() || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
function flowStart() {
  const G = MCUR && MCUR.g, on = G && G.U && mlOn('flow') && MF[MCUR.lay].uv && !mStill(); cancelAnimationFrame(FLW.id); FLW.id = 0;
  if (!on || !MAP) { if (FCV) { FCV.style.opacity = 0; } return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1), nk = MAP.getZoom() + '|' + MAP.getCenter().toString() + MAP.getSize().toString(); FCV.place(dpr); FCV.style.opacity = 1; const w = FCV.width / dpr, h = FCV.height / dpr, S = 24, cx = Math.ceil(w / S) + 2, cy = Math.ceil(h / S) + 2, A = new Float32Array(cx * cy), B = new Float32Array(cx * cy), o = FCV._o, z = FCV._z;
  const n = G.lcc ? Math.sin((G.m.latin1 || 38.5) * Math.PI / 180) : 0, lov = G.lcc ? (G.m.lov > 180 ? G.m.lov - 360 : G.m.lov) : 0, k = 0.085 * Math.pow(1.18, z - 7);
  for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) { const ll = MAP.unproject([o.x + a * S, o.y + b * S], z), u = mAt(G, ll.lat, ll.lng, G.U), v = mAt(G, ll.lat, ll.lng, G.V); if (u == null) { A[b * cx + a] = NaN; continue; } const t = n * (ll.lng - lov) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); A[b * cx + a] = (c * u + s * v) * k; B[b * cx + a] = (s * u - c * v) * k; }
  const N = Math.round(Math.min(1100, w * h / 330)), x = FCV.getContext('2d'); if (FLW.P.length !== N || FLW.k !== nk) { FLW.P = Array.from({ length: N }, () => ({ x: Math.random() * w, y: Math.random() * h, a: Math.random() * 90 })); FLW.k = nk; }
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); x.lineCap = 'round'; let lt = 0;
  const run = now => {
    if (!mapOpen()) { FLW.id = 0; return; } FLW.id = requestAnimationFrame(run); if (now - lt < 30) return; lt = now;
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = 'rgba(0,0,0,.955)'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(255,255,255,.62)'; x.lineWidth = 1.25; x.beginPath();
    for (const p of FLW.P) {
      if (p.a++ > 90 || p.x < 0 || p.y < 0 || p.x > w || p.y > h) { p.x = Math.random() * w; p.y = Math.random() * h; p.a = Math.random() * 40; continue; }
      const a = p.x / S | 0, b = p.y / S | 0, f = p.x / S - a, g = p.y / S - b, q = b * cx + a, m = M => (M[q] * (1 - f) + M[q + 1] * f) * (1 - g) + (M[q + cx] * (1 - f) + M[q + cx + 1] * f) * g, u = m(A), v = m(B); if (!isFinite(u) || !isFinite(v)) { p.a = 99; continue; }
      x.moveTo(p.x, p.y); p.x += u; p.y += v; x.lineTo(p.x, p.y);
    }
    x.stroke();
  };
  FLW.id = requestAnimationFrame(run);
}
/* Latitude and longitude of one grid point, the reverse of gIJ */
function mLL(G, k) {
  const m = G.m, i = k % G.nx, j = (k / G.nx) | 0; if (!G.lcc) return [m.la1 + (m.scan & 64 ? j : -j) * m.dj, ((m.lo1 + i * m.di + 540) % 360) - 180];
  const x = lccPoints({ ...m, nx: 1, ny: 1 }); let la = x.lat[0], lo = x.lon[0]; // a few corrections from the first corner land within a few yards
  for (let q = 0; q < 6; q++) { const [a, b] = lccIJ(m, la, lo), di = (i - a) * (m.scan & 128 ? -1 : 1) * m.dx, dj = (j - b) * (m.scan & 64 ? 1 : -1) * m.dy, t = Math.sin(m.latin1 * Math.PI / 180) * (lo - (m.lov > 180 ? m.lov - 360 : m.lov)) * Math.PI / 180, e = di * Math.cos(t) + dj * Math.sin(t), n = -di * Math.sin(t) + dj * Math.cos(t); la += n / 111195; lo += e / (111195 * Math.cos(la * Math.PI / 180)); }
  return [la, lo];
}
/* ---------- rotation: circles on the spinning part of a storm ---------- */
/* NOAA MRMS low-level azimuthal shear (0-2 km, in 0.001/s, every 2 minutes), blended from all nearby radars. A circle needs a peak
   of 8 or more over about a mile and a half, enough spin around it, and one of NOAA's tracked storms at that spot, so clutter and
   gust fronts away from storms don't get one. Strong also needs NOAA's odds for that storm to be up. On December 22, 2026 it put the circle where the NWS placed the tornado-warned storm. */
const ROTU = 'https://mrms.ncep.noaa.gov/2D/MergedAzShear_0-2kmAGL/MRMS_MergedAzShear_0-2kmAGL.latest.grib2.gz', ROTN = ['', 'Weak rotation', 'Rotation', 'Strong rotation'];
const rotWanted = () => ((ST.ps.d && ST.ps.d.loc === locKey() && ST.ps.d.storms) || []).some(s => s.ref >= 35 && s.d <= 150);
async function jRot() {
  const Lx = LX(); if (!Lx) throw new Error('no location yet'); const R = 150, D = 0.005, cl = Math.cos(Lx.lat * Math.PI / 180); let G = null, w = null, W = 0, H = 0, j0 = 0, i0 = 0;
  const g = await mrmsRows(await getB(ROTU), Lx.lat, Lx.lon, R, (row, i, v, b) => { if (!w) { G = b; j0 = b.j0; i0 = b.i0; W = b.i1 - b.i0 + 1; H = b.j1 - b.j0 + 1; w = new Int8Array(W * H); } if (v > -900) w[(row - j0) * W + i - i0] = Math.max(-99, Math.min(120, v)); }, true);
  return { loc: locKey(), t: g.ref, c: w ? rotFind(w, W, H, (j, i) => [g.la1 - (j + j0) * g.dj, G.lo1 + (i + i0) * g.di], psStorms(), Lx, cl) : [] };
}
function rotFind(w, W, H, at, storms, Lx, cl) {
  const P = [], out = [];
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i; if (w[k] < 7) continue; let s = 0; for (let b = -W; b <= W; b += W) s += Math.max(0, w[k + b - 1]) + Math.max(0, w[k + b]) + Math.max(0, w[k + b + 1]); if (s >= 72) P.push([s / 9, j, i]);
  }
  P.sort((a, b) => b[0] - a[0]);
  for (const [m, j, i] of P) {
    if (out.length >= 14) break; const [la, lo] = at(j, i); if (out.some(o => Math.hypot((o.lo - lo) * cl, o.la - la) * 69.1 < 9)) continue;
    let n = 0; for (let b = Math.max(0, j - 6); b <= Math.min(H - 1, j + 6); b++) for (let a = Math.max(0, i - 6); a <= Math.min(W - 1, i + 6); a++) if (w[b * W + a] >= 6) n++; if (n < 25) continue;
    const e = (lo - Lx.lon) * cl * 69.1, q = (la - Lx.lat) * 69.1; let s = null, bd = 3.01; for (const x of storms) { const d = psEdge(x.poly, -e, -q); if (d < bd || (d === bd && s && x.ps > s.ps)) { bd = d; s = x; } }
    if (!s || (m < 10 && s.ps < 10 && s.pt < 5)) continue;
    out.push({ la, lo, m: +m.toFixed(1), n, lv: m >= 14 && (s.ps >= 20 || s.pt >= 10) ? 3 : m >= 10 ? 2 : 1, id: s.id, d: Math.hypot(e, q), de: e, dn: q });
  }
  return out;
}
/* The circle: two curved arrows turning the way the storm does (counter-clockwise) */
const RCLR = ['', '#ffffff', '#ffe14d', '#ff3df0'];
function rotIcon(lv, fc) {
  const r = [0, 15, 20, 26][lv], s = r * 2 + 16, c = s / 2, w = [0, 2.6, 3.4, 4.4][lv], P = (a, q = r) => `${(c + q * Math.cos(a)).toFixed(1)} ${(c - q * Math.sin(a)).toFixed(1)}`;
  const arc = a0 => { const a1 = a0 + 2.45; return `M${P(a0)}A${r} ${r} 0 0 0 ${P(a1)}`; }, hd = a0 => { const a = a0 + 2.45, b = a + 7 / r + 0.12, k = w + 2.6; return `M${P(a - 0.02, r - k)}L${P(b)}L${P(a - 0.02, r + k)}Z`; };
  const p = arc(0.35) + arc(0.35 + Math.PI), h = hd(0.35) + hd(0.35 + Math.PI), col = RCLR[lv], da = fc ? ` stroke-dasharray="${w * 1.5} ${w * 1.4}"` : '';
  return L.divIcon({ className: `rot r${lv}${fc ? ' fc' : ''}`, iconSize: [s, s], iconAnchor: [c, c], html: `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><path d="${p}" fill="none" stroke="#04090d" stroke-width="${w + 4}" stroke-linecap="round"/><path d="${h}" fill="#04090d" stroke="#04090d" stroke-width="4" stroke-linejoin="round"/><path d="${p}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="${fc ? 'butt' : 'round'}"${da}/><path d="${h}" fill="${col}"/></svg>` });
}
const ROTNOTE = 'Radar shows this part of the storm spinning. Most rotating storms never make a tornado, and this is not a warning: act on NWS warnings.';
function rotDraw(st = tlStops()[tlCur()]) {
  if (!RVL) return; RVL.clearLayers(); if (!mlOn('rot') || mLay() !== 'radar') return; const Lx = LX();
  const tag = (la, lo, lv, t) => L.marker([la, lo], { icon: L.divIcon({ className: 'rotl r' + lv, html: `<span>${t}</span>`, iconSize: null, iconAnchor: [0, -[0, 22, 27, 33][lv]] }), interactive: false, keyboard: false }).addTo(RVL);
  if (st.k === 'n') {
    const R = ST.rot.d; if (!R || R.loc !== locKey() || Date.now() - R.t > 12 * 6e4) return; const S = psStorms();
    R.c.slice().reverse().forEach(c => {
      const s = S.find(x => x.id === c.id), away = Lx ? `${Math.round(c.d)} mi ${cardinal(brg(c))} of ${esc(LN())}` : '';
      L.marker([c.la, c.lo], { icon: rotIcon(c.lv), keyboard: false, zIndexOffset: 600 + c.lv * 50 }).bindPopup(`<b>${ROTN[c.lv]}</b><br>${away}, ${tm(R.t)} radar${s && s.path.mph >= 3 ? `<br>Moving ${cardinal(s.path.dir)} at ${spU(s.path.mph)}` : ''}${s && s.path.eta != null ? `<br><b>${s.path.over ? 'This storm is over you now' : 'Headed your way: front edge ' + psEta(s.path.eta)}</b>` : ''}${s ? `<br>Tornado odds in the next hour (NOAA): <b>${s.pt}%</b>` : ''}<br><span class="mute">${ROTNOTE}</span>`).addTo(RVL);
      if (c.lv >= 2) tag(c.la, c.lo, c.lv, ROTN[c.lv] + (s && s.pt >= 5 ? `, tornado ${s.pt}%` : ''));
    });
    return;
  }
  /* Forecast hours: places where the HRRR model makes a storm rotate (updraft helicity 25 or more) */
  if (st.k !== 'f' || !MCUR || MCUR.lay !== 'radar' || !MCUR.g.uh) return; const G = MCUR.g, u = G.uh, P = [], out = [];
  for (let k = 0; k < u.length; k++) if (u[k] >= 25) P.push([u[k], k]); P.sort((a, b) => b[0] - a[0]);
  for (const [v, k] of P) { if (out.length >= 8) break; const [la, lo] = mLL(G, k); if (out.some(o => Math.hypot((o.lo - lo) * Math.cos(la * Math.PI / 180), o.la - la) * 69.1 < 16)) continue; out.push({ la, lo, v }); }
  out.reverse().forEach(o => { const lv = o.v >= 150 ? 3 : o.v >= 75 ? 2 : 1; L.marker([o.la, o.lo], { icon: rotIcon(lv, 1), keyboard: false, zIndexOffset: 500 + lv * 50 }).bindPopup(`<b>Rotating storm possible</b> around ${fHM(st.t)}<br>The HRRR model makes a storm near here rotate (updraft helicity ${Math.round(o.v)}). Real storms often form 20 to 50 miles away or an hour or two off.`).addTo(RVL); if (lv >= 2) tag(o.la, o.lo, lv, 'Rotation possible'); });
}
/* ---------- live storms: outline, path for the next hour and its biggest threat in words ---------- */
const PSCOL = s => s.pt >= 20 ? '#ff3df0' : s.ps >= 50 ? '#ff4b3b' : s.ps >= 30 ? '#ff9a2e' : s.ps >= 10 ? '#ffe14d' : '#a9bcc8';
const psTop = s => { const a = [['Tornado', s.pt], ['Hail', s.ph], ['Wind', s.pw]]; return s.pt >= 10 ? a[0] : a.slice(1).sort((x, y) => y[1] - x[1])[0]; };
function psDraw() {
  if (!SVL) return; SVL.clearLayers(); if (!mlOn('stm')) return;
  const S = psStorms().filter(s => s.ps >= 10 || s.pt >= 5 || (s.path.eta != null && s.ps >= 3)).sort((a, b) => a.ps - b.ps), ring = new Set(mlOn('rot') && ST.rot.d && ST.rot.d.loc === locKey() && Date.now() - ST.rot.d.t < 12 * 6e4 ? ST.rot.d.c.filter(c => c.lv >= 2).map(c => c.id) : []), lab = new Set(S.filter(s => !ring.has(s.id)).slice(-8).map(s => s.id)); // a storm with a labeled circle has its odds there
  for (const s of S) {
    const col = PSCOL(s), rad = s.path.dir * Math.PI / 180, mv = m => { const mi = s.path.mph * (m + s.path.age) / 60; return [s.la + mi * Math.cos(rad) / 69.1, s.lo + mi * Math.sin(rad) / (69.1 * Math.cos(s.la * Math.PI / 180))]; }, [tn, tp] = psTop(s);
    const pop = `<b>Storm ${s.path.over ? 'over you' : `${Math.round(s.path.edge)} mi ${cardinal(brg(s.path))}`}</b><br>NOAA's odds for the next hour:<br>Tornado <b>${s.pt}%</b>, 1 in hail <b>${s.ph}%</b>, 58 mph wind <b>${s.pw}%</b>${s.mesh >= 0.5 ? `<br>Radar hail estimate up to ${s.mesh.toFixed(2)} in` : ''}<br>Moving ${cardinal(s.path.dir)} at ${spU(s.path.mph)}${s.path.eta != null && !s.path.over ? `<br><b>Front edge reaches you ${psEta(s.path.eta)}</b>` : ''}`;
    if (s.geom) { L.geoJSON(s.geom, { interactive: false, style: { color: '#04090d', weight: 4.5, opacity: 0.55, fill: false } }).addTo(SVL); L.geoJSON(s.geom, { bubblingMouseEvents: false, style: { color: col, weight: 2, opacity: 0.95, fillColor: col, fillOpacity: 0.04 } }).bindPopup(pop).addTo(SVL); }
    if (s.path.mph >= 5 && s.ps >= 10) {
      const ln = [mv(0), mv(60)]; L.polyline(ln, { color: '#04090d', weight: 5, opacity: 0.6, interactive: false }).addTo(SVL); L.polyline(ln, { color: '#fff', weight: 2, opacity: 0.95, interactive: false }).addTo(SVL);
      [15, 30, 45].forEach(m => L.circleMarker(mv(m), { radius: m === 30 ? 3.6 : 2.4, color: '#04090d', weight: 1.3, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(SVL));
      L.marker(ln[1], { icon: L.divIcon({ className: 'marr', html: `<i style="transform:rotate(${s.path.dir}deg)"></i>`, iconSize: null }), interactive: false, keyboard: false }).addTo(SVL);
    }
    if (lab.has(s.id) && tp >= 10) L.marker(psRing(s.geom).reduce((a, q) => !a || q[1] < a[0] ? [q[1], q[0]] : a, null) || [s.la, s.lo], { icon: L.divIcon({ className: 'pslab', html: `<span style="--c:${col}">${tn} ${tp}%</span>`, iconSize: null }), keyboard: false, zIndexOffset: 700 }).bindPopup(pop).addTo(SVL);
  }
}
/* ---------- lightning as small bolts, sized by how many strikes ---------- */
/* NOAA's strike density for the last 15 minutes comes as colored 5-mile squares; painted as they come they hide the storm under them */
const LTGC = { ffa400: 1, ff7800: 1, ff4500: 2, ff0000: 2, bc0025: 3, cc0066: 3, ff00ff: 3, '800080': 3, '4000c0': 3, '0000ff': 3, '00c7ff': 3, '00a264': 3 }, BOLT = { k: '', P: [], at: 0 };
async function boltDraw(st) {
  if (!BCV) return; const on = mlOn('ltg') && st.k === 'n' && mLay() === 'radar', x = BCV.getContext('2d'); if (!on) { if (BCV.width > 1) BCV.width = BCV.height = 1; return; }
  const B = MB, k = B.k + '|' + Math.floor(Date.now() / 3e5), S = 0.08;
  if (BOLT.k !== k && !BOLT.busy) {
    BOLT.busy = 1;
    try {
      const nx = Math.round((B.e - B.w) / S), ny = Math.round((B.n - B.s) / S), im = await createImageBitmap(new Blob([await getB(`https://nowcoast.noaa.gov/geoserver/lightning_detection/wms?service=WMS&version=1.3.0&request=GetMap&layers=ldn_lightning_strike_density&styles=&format=image/png&transparent=true&crs=CRS:84&bbox=${B.w},${B.s},${B.e},${B.n}&width=${nx}&height=${ny}`)], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const c = document.createElement('canvas'); c.width = nx; c.height = ny; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); if (im.close) im.close(); const d = g.getImageData(0, 0, nx, ny).data; BOLT.P = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = (j * nx + i) * 4; if (d[q + 3] < 128) continue; const z = LTGC[((1 << 24) | (d[q] << 16) | (d[q + 1] << 8) | d[q + 2]).toString(16).slice(1)]; if (z) BOLT.P.push([B.n - (j + 0.5) * S, B.w + (i + 0.5) * S, z]); }
      BOLT.k = k;
    } catch (e) { BOLT.k = k; BOLT.P = []; } finally { BOLT.busy = 0; }
    if (!MAP || B !== MB || TL.t) return;
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1); if (!BOLT.P.length) { BCV.width = BCV.height = 1; return; } BCV.place(dpr); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, BCV.width, BCV.height); x.lineJoin = 'round';
  const thin = MAP.getZoom() < 7 ? 2 : 1;
  for (const [la, lo, z] of BOLT.P) { if (z < thin) continue; const p = MAP.project([la, lo], BCV._z).subtract(BCV._o), s = 3.6 + z * 1.5; x.beginPath(); [[0.25, -1], [-0.55, 0.15], [-0.05, 0.15], [-0.25, 1], [0.55, -0.2], [0.05, -0.2]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](p.x + a * s, p.y + b * s)); x.closePath(); x.lineWidth = 2.4; x.strokeStyle = 'rgba(4,9,13,.85)'; x.stroke(); x.fillStyle = '#fff6a8'; x.fill(); }
}
/* ---------- SPC risk as labeled outlines ---------- */
const SPCO = { k: '', d: null };
const SPCC = { TSTM: '#9fd8a4', MRGL: '#4fae57', SLGT: '#ffe066', ENH: '#ffa03c', MDT: '#ff5a5a', HIGH: '#ff6bf5' };
async function spcDraw(st) {
  if (!ZVL) return; ZVL.clearLayers(); if (!mlOn('spc') || st.k === 'p') return;
  const x = spcFor(st.t || Date.now()), day = x && x.day <= 3 ? x.day : 1, k = (x && x.u || day) + '|' + ST.spc.at; if (SPCO.k !== k) { const d = await getJ(x && x.u ? x.u + 'cat.nolyr.geojson' : `${SPC}outlook/day${day}otlk_cat.lyr.geojson`, null); if (!d) return; SPCO.k = k; SPCO.d = d; }
  ZVL.clearLayers(); (SPCO.d.features || []).forEach(f => {
    const c = String((f.properties || {}).LABEL), col = SPCC[c]; if (!col || !f.geometry || !(f.geometry.coordinates || []).length) return;
    L.geoJSON(f, { pane: 'spcl', interactive: false, style: { color: col, weight: 2.5, opacity: 0.95, dashArray: c === 'TSTM' ? '3 7' : null, fillColor: col, fillOpacity: c === 'TSTM' ? 0 : 0.07 } }).addTo(ZVL);
  });
}
/* What goes with the chosen time. NWS warnings stay up for as long as they are in effect at that time. */
let MOV = '';
function mOver(st) {
  if (!OVL) return; const D = D_last, t = st.t || Date.now(), live = st.k === 'n', rad = mLay() === 'radar';
  const sig = [live, mLay(), st.k === 'f' ? st.t : '', (D.al || []).filter(p => p.geom).map(p => p.id + p.sent + (Date.parse(p.ends || p.expires) > t)).join(), ST.lsr.at, ST.ps.at, ST.rot.at, locKey(), MAP.getZoom(), FOLLOW, meFresh() ? ME.lat + ',' + ME.lon + ',' + ME.t : '', placeSig(), mlOn('qk') ? ST.quake.at : '', JSON.stringify(PREFS.mo || 0), ST.spc.at, mdAll().map(m => m.id + ':' + m.lv).join(), Math.floor(Date.now() / 6e4)].join('|');
  if (sig === MOV) return; MOV = sig; mapDraw(D, st);
  if (live && rad) psDraw(); else SVL.clearLayers(); if (st.k !== 'f' && rad) rotDraw(st); else RVL.clearLayers(); mdDraw(st); spcDraw(st);
}
/* NOAA surface observations (METAR and other stations) as map markers: temperatures and wind arrows */
const OBSQ = 'https://mapservices.weather.noaa.gov/vector/rest/services/obs/surface_obs/MapServer/';
const OBSL = { g: null, key: '', at: 0, n: 0, to: 0, busy: false, msg: '', rt: 0 };
const obsMsg = m => { OBSL.msg = m; const e = document.getElementById('obsst'); if (e) e.textContent = m; };
const satDay = () => { try { const c = MAP ? MAP.getCenter() : { lat: PT()[1], lng: PT()[0] }; return sunAlt(Date.now(), c.lat, c.lng) > 3; } catch (e) { return true; } };
const obsCol = f => f <= 10 ? '#8a5cff' : f <= 25 ? '#3d7bff' : f <= 35 ? '#3fb6ff' : f <= 45 ? '#3fe0ff' : f <= 55 ? '#2fd4a0' : f <= 65 ? '#8fd42f' : f <= 75 ? '#ffd23f' : f <= 85 ? '#ff8a1f' : f <= 95 ? '#ff4646' : '#ff3bd0';
async function obsLayer() {
  if (!MAP) return;
  const want = mlOn('tmp') || mlOn('wnd');
  if (!want) { if (OBSL.g) { MAP.removeLayer(OBSL.g); OBSL.g = null; } OBSL.key = OBSL.dk = ''; OBSL.fs = null; OBSL.n = 0; OBSL.msg = ''; clearTimeout(OBSL.rt); return; }
  const z = MAP.getZoom(), lyr = z >= 9 ? 60 : z >= 8 ? 50 : z >= 7 ? 40 : 30, b = MAP.getBounds().pad(0.1), r = v => v.toFixed(1);
  const key = [lyr, r(b.getWest()), r(b.getSouth()), r(b.getEast()), r(b.getNorth()), mlOn('tmp'), mlOn('wnd'), Math.floor(Date.now() / 6e5), U().t, U().w].join(',');
  if (key === OBSL.key || OBSL.busy) return;
  OBSL.busy = true;
  try {
    const j = await getJ(`${OBSQ}${lyr}/query?where=1%3D1&geometry=${r(b.getWest())},${r(b.getSouth())},${r(b.getEast())},${r(b.getNorth())}&geometryType=esriGeometryEnvelope&inSR=4326&outFields=stationname,temperature,winddir,windspeed,windgust,timeobs&returnGeometry=true&outSR=4326&f=json`);
    const fs = ((j && j.features) || []).filter(f => f.geometry && Date.now() - f.attributes.timeobs < 3 * 36e5).slice(0, 400);
    if (!MAP || !(mlOn('tmp') || mlOn('wnd'))) return;
    OBSL.fs = fs.map(f => { const a = f.attributes; return { la: f.geometry.y, lo: f.geometry.x, T: a.temperature, w: a.windspeed != null ? a.windspeed * 1.15078 : null, g: a.windgust ? a.windgust * 1.15078 : 0, to: a.winddir != null ? (a.winddir + 180) % 360 : 0 }; });
    OBSL.key = key; OBSL.at = Date.now(); obsDraw();
  } catch (e) { OBSL.key = ''; obsMsg(`Station reports didn't load (${e.message}). Trying again shortly.`); clearTimeout(OBSL.rt); OBSL.rt = setTimeout(obsLayer, 20000); } finally { OBSL.busy = false; }
}
/* The readings themselves. At Now, and in the past hour, they are the latest reports. In a forecast hour they are the model's numbers for
   that hour at the same places, taken from the map on screen; until that map is here there are none, never the current ones. */
function obsDraw(st = tlStops()[tlCur()]) {
  if (!MAP || !OBSL.fs || !(mlOn('tmp') || mlOn('wnd'))) return;
  const f = st.k === 'f', G = f && MCUR && MCUR.st.t === st.t ? MCUR.g : null, TT = G && (G.T2 || (MCUR.lay === 'tmp' ? G.v : null)), dk = [OBSL.key, OBSL.at, f ? (G ? G.key : '-') : 'now'].join('|');
  if (dk === OBSL.dk) return; OBSL.dk = dk; if (OBSL.g) { MAP.removeLayer(OBSL.g); OBSL.g = null; } OBSL.n = 0; if (f && !G) return;
  const g = L.layerGroup(), taken = [...(LX() ? [[LX().lat, LX().lon]] : []), ...(mlOn('pl') ? WATCH().map(w => [+w.lat, +w.lon]) : [])].map(q => MAP.latLngToContainerPoint(q));
  const cone = G && G.lcc ? Math.sin((G.m.latin1 || 38.5) * Math.PI / 180) : 0, lov = G && G.lcc ? (G.m.lov > 180 ? G.m.lov - 360 : G.m.lov) : 0;
  OBSL.fs.forEach(o => {
    let { T, w, g: gu, to } = o;
    if (f) { T = TT ? mAt(G, o.la, o.lo, TT) : null; const u = G.U ? mAt(G, o.la, o.lo, G.U) : null, v = u == null ? null : mAt(G, o.la, o.lo, G.V), a = cone * (o.lo - lov) * Math.PI / 180; w = v == null ? null : ms2mph(Math.hypot(u, v)); gu = 0; if (v != null) to = (Math.atan2(Math.cos(a) * u + Math.sin(a) * v, Math.cos(a) * v - Math.sin(a) * u) * 180 / Math.PI + 360) % 360; }
    const tH = mlOn('tmp') && T != null ? `<b style="background:${obsCol(T)}">${tc(T)}</b>` : '', wH = mlOn('wnd') && w != null ? (w < 2 ? '<em>calm</em>' : `<svg viewBox="-8 -8 16 16" aria-hidden="true" style="transform:rotate(${Math.round(to)}deg)"><path d="M0 -7 L4.5 2 L0 0 L-4.5 2Z"/></svg><em>${sp(w)}${gu ? 'g' + sp(gu) : ''}</em>`) : '';
    if (!tH && !wH) return; const pp = MAP.latLngToContainerPoint([o.la, o.lo]); if (taken.some(q => Math.abs(q.x - pp.x) < 92 && Math.abs(q.y - pp.y) < 30)) return; taken.push(pp); OBSL.n++;
    L.marker([o.la, o.lo], { icon: L.divIcon({ className: 'obsm' + (f ? ' fc' : ''), html: tH + wH, iconSize: null }), interactive: false, keyboard: false }).addTo(g);
  });
  OBSL.g = g.addTo(MAP); obsMsg(OBSL.n ? '' : 'No station reports in view right now; zoom out to see more.');
}
/* Tap the map: the nearest station report and the NWS forecast for that spot */
async function mapInspect(ll) {
  if (!MAP) return;
  const la = +ll.lat.toFixed(4), lo = +ll.lng.toFixed(4), pop = L.popup({ maxWidth: 270, className: 'insp' }).setLatLng(ll).setContent('<p class="sm">Checking this spot…</p>').openOn(MAP);
  try {
    const [so, pt] = await Promise.all([getJ(`${OBSQ}60/query?where=1%3D1&geometry=${(lo - 0.7).toFixed(2)},${(la - 0.55).toFixed(2)},${(lo + 0.7).toFixed(2)},${(la + 0.55).toFixed(2)}&geometryType=esriGeometryEnvelope&inSR=4326&outFields=stationname,temperature,dewpoint,winddir,windspeed,windgust,visibility,timeobs&returnGeometry=true&outSR=4326&f=json`, null), getJ(`${NWS}/points/${la},${lo}`, null)]);
    let st = null; ((so && so.features) || []).forEach(f => { if (!f.geometry || Date.now() - f.attributes.timeobs > 3 * 36e5) return; const d = miles(la, lo, f.geometry.y, f.geometry.x); if (!st || d < st.d) st = { d, a: f.attributes }; });
    const pp = pt && pt.properties, rel = pp && pp.relativeLocation && pp.relativeLocation.properties;
    const fc = pp && pp.forecast ? await getJ(pp.forecast, null) : null, per = (fc && fc.properties && fc.properties.periods) || [];
    const me = LX(), away = me ? miles(me.lat, me.lon, la, lo) : null;
    const w = st && st.a.windspeed != null ? (st.a.windspeed < 2 ? 'calm' : `${cardinal(st.a.winddir)} ${spU(st.a.windspeed * 1.15078)}${st.a.windgust ? ', gusts ' + spU(st.a.windgust * 1.15078) : ''}`) : '';
    const mv = MCUR && MCUR.lay === mLay() ? mAt(MCUR.g, la, lo) : null, mt = document.getElementById('flbl');
    const html = `<b>${rel ? esc(rel.city + ', ' + rel.state) : `${la}, ${lo}`}</b>${away != null ? `<br><span class="mute">${away} mi from ${esc(LN())}</span>` : ''}${mv != null ? `<p class="sm"><b>${esc(MF[mLay()].at(mv))}</b><br><span class="mute">${esc((mt || {}).textContent || '')}</span></p>` : ''}
      ${st ? `<p class="sm"><b>${esc(st.a.stationname)}</b> (${Math.round(st.d)} mi) at ${tm(st.a.timeobs)}: <b>${dg(st.a.temperature)}</b>${st.a.dewpoint != null ? `, dew ${dg(st.a.dewpoint)}` : ''}${w ? `, wind ${w}` : ''}</p>` : '<p class="sm mute">No station report nearby.</p>'}
      ${per.slice(0, 2).map(p => `<p class="sm"><b>${esc(p.name)}:</b> ${dg(p.temperature)} · ${esc(p.shortForecast)}${p.probabilityOfPrecipitation && p.probabilityOfPrecipitation.value ? ` · ${p.probabilityOfPrecipitation.value}%` : ''}</p>`).join('') || `<p class="sm mute">No NWS forecast for this spot right now (NWS covers the U.S. only).</p>`}`;
    if (MAP.hasLayer(pop)) pop.setContent(html);
  } catch (e) { if (MAP && MAP.hasLayer(pop)) pop.setContent(`<p class="sm">Couldn't check this spot (${esc(e.message)}).</p>`); }
}
const WCOL = ev => /Tornado/i.test(ev) ? '#ff3b3b' : /Severe Thunderstorm|Extreme Wind/i.test(ev) ? '#ffd23f' : /Flood/i.test(ev) ? '#2fd47a' : '#ff8a1f';
const RCOL = { Tornado: '#ff3b3b', Wind: '#3fb6ff', Hail: '#2fd47a' };
function mapDraw(D, st = { k: 'n', t: 0 }) {
  OVL.clearLayers(); const T0 = st.t || Date.now();
  const div = (cls, html) => L.divIcon({ className: cls, html, iconSize: null });
  (D.al || []).filter(p => p.geom && (p.lv >= 2 || /Warning/i.test(p.event)) && Date.parse(p.ends || p.expires) > T0 && (st.k !== 'p' || !(Date.parse(p.onset || p.sent) > T0))).forEach(p => {
    const c = WCOL(p.event), warn = /Warning|Emergency/i.test(p.event);
    if (warn) L.geoJSON(p.geom, { interactive: false, style: { color: '#04090d', weight: 7.5, opacity: 0.7, fill: false } }).addTo(OVL);
    L.geoJSON(p.geom, { bubblingMouseEvents: false, style: { color: c, weight: warn ? 3.6 : 2, opacity: 1, fillColor: c, fillOpacity: warn ? 0.06 : 0.04, dashArray: warn ? null : '6 5' } })
      .bindPopup(`<b>${esc(p.event)}</b><br>Until ${tm(p.ends || p.expires)}${p.cov.length ? `<br>Covers ${esc(p.cov.join(', '))}` : ''}<br><button class="lnk" data-act="go" data-t="alerts">Alert details</button>`).addTo(OVL);
    const m = st.k === 'n' && !(mlOn('stm') && psStorms().some(s => s.ps >= 10 && s.d < 120)) ? motion(p) : null; if (!m) return; // NOAA's tracked storms already show their paths
    const to = (m.from + 180) % 360, rad = to * Math.PI / 180, hrs = Math.min(1, Math.max(0, (Date.now() - m.t) / 36e5));
    const mv = (la, lo, mi) => [la + mi * Math.cos(rad) / 69.1, lo + mi * Math.sin(rad) / (69.1 * Math.cos(la * Math.PI / 180))];
    m.pts.forEach(([la, lo]) => {
      const a = mv(la, lo, m.mph * hrs), b = mv(a[0], a[1], m.mph * 0.5);
      L.polyline([a, b], { color: '#ffffff', weight: 2.5, opacity: 0.9, dashArray: '2 7', lineCap: 'round', interactive: false }).addTo(OVL);
      L.circleMarker(a, { radius: 5, color: '#050b10', weight: 2, fillColor: '#ffffff', fillOpacity: 1 }).bindPopup(`<b>Storm</b> moving ${cardinal(to)} at ${spU(m.mph)}<br>Arrow shows about 30 minutes ahead.`).addTo(OVL);
      L.marker(b, { icon: div('marr', `<i style="transform:rotate(${to}deg)"></i>`), interactive: false, keyboard: false }).addTo(OVL);
    });
  });
  if (mlOn('rep') && st.k !== 'f' && mLay() === 'radar') (ST.lsr.d || []).forEach(r => {
    if (isNaN(r.lat) || isNaN(r.lon) || r.t > T0) return;
    L.circleMarker([r.lat, r.lon], { bubblingMouseEvents: false, radius: r.type === 'Tornado' ? 6.5 : 5, color: '#050b10', weight: 1.5, fillColor: RCOL[r.type], fillOpacity: 0.95 })
      .bindPopup(`<b>${r.type}${lsrMag(r) ? ' ' + esc(lsrMag(r)) : ''}</b> · ${tm(r.t)}<br>${esc(r.loc)}, ${esc(r.county)} Co., ${esc(r.st)}${r.note ? `<br><span class="mute">${esc(short(r.note, 160))}</span>` : ''}`).addTo(OVL);
  });
  placeMarks(OVL); quakeMarks(OVL);
  if (!FOLLOW && LX()) L.marker([LX().lat, LX().lon], { icon: div('mpl home', `<i></i><span>${esc(LX().n)}</span>`), keyboard: false, zIndexOffset: 1000 }).bindPopup(`<b>${esc(LNF())}</b><br>Your location`).addTo(OVL);
  if (meFresh()) {
    if (ME.acc > 150) L.circle([ME.lat, ME.lon], { radius: Math.min(ME.acc, 5000), color: '#4da3ff', weight: 1, opacity: 0.6, fillColor: '#4da3ff', fillOpacity: 0.12, interactive: false }).addTo(OVL);
    L.marker([ME.lat, ME.lon], { icon: div('mme', '<i></i><span>You</span>'), keyboard: false, zIndexOffset: 2000 }).bindPopup(`<b>${esc(meName())}</b><br>Located ${ago(ME.t)}`).addTo(OVL);
  }
}
/* 4.7.3: the places you watch, on the radar map. The dot turns amber under a watch or advisory and red (pulsing)
   under a warning; tap it for the alerts there and how far away it is. */
const mplf = p => { const a = MAP.latLngToContainerPoint(p), Lx = LX(); return [...(Lx ? [[Lx.lat, Lx.lon]] : []), ...(meFresh() ? [[ME.lat, ME.lon]] : []), ...WATCH().map(w => [+w.lat, +w.lon])].some(q => { const b = MAP.latLngToContainerPoint(q); return b.x - a.x > 4 && b.x - a.x < 78 && Math.abs(b.y - a.y) < 17; }) ? ' lf' : ''; };
function placeMarks(layer) {
  if (!mlOn('pl') || !window.L) return;
  const Lx = LX(), d = ST.walerts.d || {};
  WATCH().forEach(w => {
    if (Lx && sameSpot(w, { lat: Lx.lat, lon: Lx.lon })) return;
    const a = d[wkey(w)] || [], top = a.length ? Math.max(...a.map(x => x.lv)) : 0, col = top >= 3 ? '#ff3b3b' : top >= 1 ? '#ffb020' : '';
    const mi = Lx ? Math.round(Math.hypot((w.lon - Lx.lon) * Math.cos(Lx.lat * Math.PI / 180), w.lat - Lx.lat) * 69.1) : null;
    L.marker([+w.lat, +w.lon], { icon: L.divIcon({ className: 'mpl wp' + (top >= 3 ? ' hot' : '') + mplf([+w.lat, +w.lon]), html: `<i${col ? ` style="background:${col}"` : ''}></i><span>${esc(String(w.n).split(',')[0])}</span>`, iconSize: null }), keyboard: false, zIndexOffset: 900 })
      .bindPopup(`<b>${esc(w.n)}</b>${a.length ? a.slice(0, 3).map(x => `<br>${pill(x.lv, x.ev)} <span class="mute">until ${dt(x.ends)}</span>`).join('') : '<br>No watches or warnings'}${mi != null ? `<br><span class="mute">${mi} mi from ${esc(LN())}</span>` : ''}<br><button class="lnk" data-act="sset" data-t="loc">Edit places</button>`).addTo(layer);
  });
}
const placeSig = () => mlOn('pl') ? WATCH().map(wkey).join(';') + '@' + (ST.walerts.at || 0) : '';
function mapAttach(D) {
  const slot = $('#mapslot'); if (!slot || !window.L) return;
  try {
    if (!MAP) mapMake(slot); else if (MWRAP.parentNode !== slot) slot.appendChild(MWRAP);
    mFit(slot); MAP.invalidateSize(false); requestAnimationFrame(() => { if (MAP) { mFit(slot); MAP.invalidateSize(false); } });
    if (mapHome !== locKey()) { mapHome = locKey(); MB = null; MAP.setView([PT()[1], PT()[0]], 8); if (LAYS.vel) { MAP.removeLayer(LAYS.vel); delete LAYS.vel; } }
    mapLayers(); mStrip(D); mScale();
    if (MDFOCUS) { const m = mdAll().find(x => x.id === MDFOCUS); MDFOCUS = 0; if (m) { TL.t = Math.max(m.t0, Date.now() + 36e5); MAP.fitBounds(L.latLng(m.lat, m.lon).toBounds(m.r * 2 * 1609.34 * 1.3)); } }
    mBox(); if (!TL.play) mSync(); else mOver(tlStops()[tlCur()]);
  } catch (e) { slot.innerHTML = `<p class="empty" style="padding:12px">Map unavailable (${esc(e.message)}).</p><div class="btns" style="padding:0 12px"><button class="btn" data-act="rmode" data-t="loop">Open the NWS loop</button></div>`; }
}
/* 5.2: the map is a page of its own, from the top of the screen (or the alert banner) down to the buttons */
function mFit(slot) { const nav = document.querySelector('nav.cmd'), top = slot.getBoundingClientRect().top + scrollY; slot.style.height = Math.max(200, Math.round(innerHeight - top - (nav ? nav.offsetHeight : 0))) + 'px'; }
/* The strongest NWS alert in effect here, always on top of the map */
function mStrip(D) {
  const e = document.getElementById('mstrip'); if (!e) return; const a = (D.metro || []).filter(p => p.lv >= 2 && /Warning|Watch|Emergency/.test(p.event)).sort((x, y) => y.lv - x.lv || /Tornado/.test(y.event) - /Tornado/.test(x.event))[0];
  const bn = document.querySelector('.banner.on'); e.hidden = !a || (!!bn && !MWRAP.classList.contains('full') && bn.textContent.includes(a.event)); // a banner about something lesser never hides the warning if (!a) return; e.textContent = `${a.event} until ${tm(a.ends || a.expires)}`; e.style.setProperty('--c', /Tornado|Emergency/.test(a.event) && a.lv >= 3 ? '#d81f2a' : a.lv >= 3 ? '#c25a00' : '#8a6a00');
}
function mScale() {
  const F = MF[mLay()], e = document.getElementById('mscale'), k = mLay() + JSON.stringify(U()); if (!e) return; e.hidden = !F.s || !mlOn('scl'); if (!F.s || e._k === k) return; e._k = k;
  const s = F.s, v = F.tk.map(t => Array.isArray(t) ? t[0] : t), lo = Math.min(v[0], s[0][0] < 0 ? v[0] : s[0][0]), hi = s[s.length - 1][0], pw = F.pw || 1, y = x => Math.pow(Math.max(0, Math.min(1, (x - lo) / (hi - lo))), pw) * 100;
  const g = []; for (let i = 0; i <= 24; i++) { const x = lo + (hi - lo) * Math.pow(i / 24, 1 / pw); let j = 0; while (j < s.length - 2 && x > s[j + 1][0]) j++; const a = s[j], b = s[j + 1], f = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); g.push(`rgba(${[1, 2, 3].map(c => Math.round(a[c] + (b[c] - a[c]) * f)).join()},${Math.max(0.25, (a[4] + (b[4] - a[4]) * f) / 255).toFixed(2)}) ${(i / 24 * 100).toFixed(1)}%`); }
  e.style.width = Array.isArray(F.tk[0]) ? '' : '54px'; e.innerHTML = `<i style="background:linear-gradient(to top,${g.join(',')})"></i>${F.tk.map(t => { const w = Array.isArray(t); return `<b style="bottom:calc(11px + (100% - 22px) * ${(y(w ? t[0] : t) / 100).toFixed(3)})">${esc(w ? t[1] : F.f(t))}</b>`; }).join('')}`;
}
/* The slide-out layer list */
function mPanel(open) {
  const p = document.getElementById('mpanel'), sc = MWRAP && MWRAP.querySelector('.rscrim'); if (!p) return; const top = p.hidden ? 0 : p.scrollTop; p.hidden = sc.hidden = !open; if (!open) return;
  const grp = (t, ks) => `<h4>${t}</h4>${ks.filter(k => k !== 'pl' || WATCH().length).map(k => `<button class="rtg${mlOn(k) ? ' on' : ''}" data-act="ml" data-t="${k}" role="switch" aria-checked="${mlOn(k)}"><span>${MLAY[k].n}</span><i></i></button>`).join('')}`;
  p.innerHTML = `<div class="rlist">${MORD.map(k => `<button class="${mLay() === k ? 'on' : ''}" data-act="mfl" data-t="${k}" aria-pressed="${mLay() === k}"><i>${ico(MF[k].ic)}</i><span>${MF[k].n}</span></button>`).join('')}</div>${grp('Storms', ['rot', 'stm', 'ltg', 'rep', 'vel', 'md'])}${grp('NWS and SPC areas', ['haz', 'spc'])}${grp('Map details', ['lbl', 'cty', 'pl', 'flow', 'lak', 'scl', 'sat', 'tmp', 'wnd', 'qk'])}<p class="mute sm">Everything follows the hour you pick, except lightning, storm paths, velocity and clouds: those are live, so they show only at Now. Forecast hours use about 0.1 MB each.</p>`; p.scrollTop = top;
}
/* The ? sheet: what the symbols mean. The map itself stays clear of explanations. */
function mHelp(open) { const h = document.getElementById('mhelp'), sc = MWRAP && MWRAP.querySelector('.rscrim'); if (!h) return; if (open) { mPanel(false); h.innerHTML = legend(); h.scrollTop = 0; } h.hidden = sc.hidden = !open; }
const mPanelShut = () => { const p = document.getElementById('mpanel'), h = document.getElementById('mhelp'); if ((!p || p.hidden) && (!h || h.hidden)) return false; mPanel(false); mHelp(false); return true; };
function mFull(on) { if (!MWRAP) return; MWRAP.classList.toggle('full', on); document.documentElement.classList.toggle('mapfull', on); const b = MWRAP.querySelector('[data-act="mfull"]'); b.innerHTML = ico(on ? 'ui-m-x' : 'ui-m-full'); b.setAttribute('aria-label', on ? 'Close full screen' : 'Full screen'); setTimeout(() => { if (MAP) { mStrip(D_last); MAP.invalidateSize(false); mBox(); mSync(); } }, 60); }
/* Buttons on the map */
function mapAct(a, b) {
  if (a === 'mpanel') { const p = document.getElementById('mpanel'); mPanel(!!p && p.hidden); }
  else if (a === 'mhelp') mHelp(document.getElementById('mhelp').hidden);
  else if (a === 'mshut') mPanelShut();
  else if (a === 'mfull') mFull(!MWRAP.classList.contains('full'));
  else if (a === 'mhome') MAP.setView([PT()[1], PT()[0]], 8);
  else if (a === 'mzoom') MAP.setZoom(MAP.getZoom() + +b.dataset.t);
  else if (a === 'mspd') { TL.spd = TL.spd === 1 ? 2 : TL.spd === 2 ? 0.5 : 1; b.textContent = (TL.spd === 0.5 ? '½' : TL.spd) + '×'; }
  else if (a === 'mday') { if (TL.play) tlPlay(false); const S = tlStops(), s = S[+b.dataset.t]; if (s) { TL.t = s.t; mSync(); } }
  else if (a === 'fplay') tlPlay(!TL.play);
  else if (a === 'mfl') { const was = MF[mLay()].field, S = tlStops(), st = S[tlCur(S)]; PREFS.mf = b.dataset.t; savePrefs(); if (st.k === 'p' || MF[mLay()].tile) TL.t = 0; if (TL.play) tlPlay(false); if (was !== MF[mLay()].field) MCV.getContext('2d').clearRect(0, 0, MCV.width, MCV.height); mPanel(false); mapLayers(); mScale(); mSync(); }
  else return false;
  return true;
}
function legend() {
  const row = (sym, t) => `<div class="hk"><i>${sym}</i><p>${t}</p></div>`, sw = (c, k = '') => `<b class="${k}" style="background:${c}"></b>`, svg = b => `<svg viewBox="0 0 28 28" aria-hidden="true">${b}</svg>`;
  const ring = (c, w, d) => svg(`<circle cx="14" cy="14" r="10" fill="none" stroke="${c}" stroke-width="${w}"${d ? ' stroke-dasharray="4 3"' : ''}/>`);
  let h = `<div class="hh"><h3>How to read the map</h3><button class="rbtn" data-act="mshut" aria-label="Close">${ico('ui-m-x')}</button></div>
    <p>Swipe the times at the bottom, tap a day, or press play. Tap anywhere on the map for the value there and the NWS forecast.</p>
    <h4>Past and forecast</h4>
    ${row(sw('var(--cy)', 'sq'), '<b>Blue</b> is real: radar for the past hour, up to now.')}${row(sw('var(--or)', 'sq'), "<b>Orange</b> is a forecast from NOAA's HRRR model, or the GFS when you zoom far out. It can be an hour or two and 20 to 50 miles off, so read the pattern, not the exact spot.")}
    <h4>NWS warnings</h4>
    ${row(sw('#ff3b3b'), 'Tornado warning')}${row(sw('#ffd23f'), 'Severe thunderstorm warning')}${row(sw('#2fd47a'), 'Flash flood warning')}`;
  h += '<h4>Storms</h4>';
  if (mlOn('rot')) h += row(ring('#fff', 2) , '<b>Circle:</b> a storm that is spinning. White is weak, yellow moderate, magenta strong. Dashed circles are places the forecast makes a storm spin. Most spinning storms never make a tornado, and a circle is not a warning: act on NWS warnings.');
  if (mlOn('stm')) h += row(svg('<path d="M3 24 24 6" stroke="#fff" stroke-width="2.5"/><circle cx="10" cy="18" r="2.6" fill="#fff"/><circle cx="16.5" cy="12.4" r="2.6" fill="#fff"/><path d="m18 5 8-1-2 8z" fill="#fff"/>'), "<b>Line and label:</b> the storm's path, with dots at 15, 30 and 45 minutes and an arrow at 60. The label is its biggest threat and NOAA's odds of it in the next hour.");
  if (mlOn('ltg')) h += row(svg('<path d="M16 2 6 16h7l-2 10 11-15h-7z" fill="#ffe14d"/>'), '<b>Bolt:</b> lightning in the last 15 minutes, within a 5-mile square. Bigger means more strikes.');
  if (mlOn('rep')) h += row(sw('#ff3b3b', 'd') + sw('#3fb6ff', 'd') + sw('#2fd47a', 'd'), '<b>Dots:</b> storm reports today. Red tornado, blue wind, green hail.');
  if (mlOn('vel')) h += row(sw('#2fd47a', 'sq') + sw('#ff3b3b', 'sq'), `<b>Velocity</b> from NWS radar ${esc(VSITE)}: green moves toward the radar, red away. Bright green and red side by side can mean rotation. Purple has no data.`);
  const x = [];
  if (mlOn('md')) x.push(row(sw(MDCOL(5)), `<b>Metroid discussion:</b> an area this app is watching, rated 1 to 10. Not an NWS product. ${[[1, 'storms'], [3, 'strong'], [5, 'severe possible'], [7, 'severe likely'], [9, 'dangerous']].map(([l, t]) => `<span class="nb"><b class="d" style="background:${MDCOL(l)}"></b> ${l}–${l + 1} ${t}</span>`).join(' ')}`));
  if (mlOn('spc')) x.push(row(sw(SPCC.SLGT || '#f6f67b'), `<b>SPC risk outline:</b> ${Object.keys(SPCC).map(c => `<span class="nb"><b class="d" style="background:${SPCC[c]}"></b> ${CATN[c] || c}</span>`).join(' ')}`));
  if (mlOn('qk')) x.push(row(sw('#ff3b3b', 'd') + sw('#ff8a1f', 'd') + sw('#ffd23f', 'd'), '<b>Quakes:</b> red today, orange 1 to 3 days ago, yellow 3 to 7 days ago.'));
  if (mlOn('sat') || mLay() === 'sat') x.push(row(sw('#cfd9e0', 'sq'), satDay() ? '<b>Satellite:</b> GOES visible clouds, latest picture. It switches to infrared after dark.' : '<b>Satellite:</b> GOES infrared, latest picture. Brighter means colder, taller cloud tops. It switches to visible in daylight.'));
  if (mlOn('tmp') || mlOn('wnd')) x.push(row(sw('#ffd23f', 'sq'), `<b>Stations:</b> the latest reports, or in an orange hour the forecast temperature and wind for that hour at the same places. Arrows point where the wind blows. ${OBSL.n ? `${OBSL.n} stations, ${OBSL.at ? tm(OBSL.at) : ''}.` : ''} <span id="obsst" class="c2">${esc(OBSL.msg)}</span>`));
  if (x.length) h += '<h4>Also switched on</h4>' + x.join('');
  return h + `<p class="hn">Pick layers, and switch any of these off, from the ${esc(MF[mLay()].n)} button at the bottom left.</p><h4>Other radar views</h4><div class="btns"><button class="btn" data-act="rmode" data-t="loop">NWS radar loop</button>${LMAPS}</div>`;
}
const MSLOT = '<div class="rmap map" id="mapslot"></div>';
function vRadar(D) {
  D_last = D; if (PREFS.rmode !== 'loop' && window.L) return MSLOT;
  const r = RADARS().find(x => x[0] === PREFS.radar) || RADARS()[0];
  return safe(warnBrief, D) + card('NWS radar loop', `<div class="segs"><div class="seg">${RADARS().map(x => `<button class="${x[0] === r[0] ? 'on' : ''}" data-act="radar" data-t="${x[0]}">${x[1]}</button>`).join('')}</div><div class="seg"><button class="${PREFS.loop ? 'on' : ''}" data-act="loop" data-t="1">Animate</button><button class="${PREFS.loop ? '' : 'on'}" data-act="loop" data-t="0">Latest</button></div></div>
    <div class="radar" id="radslot"><span>Radar image unavailable. Retrying…</span></div>
    <p class="mute sm">${esc(r[2])}, reloaded every 2 minutes while this tab is open (last ${tm(radT)}). Outlines are active warnings: red tornado, yellow severe thunderstorm, green flash flood.</p><div class="btns">${window.L ? '<button class="btn" data-act="rmode" data-t="map">Back to the map</button>' : ''}<a class="btn" href="${r[3]}">Open full NWS radar ↗</a></div>`, '', 's-radar', null);
}

/* ---------- shelter ---------- */
const SHEL = /Tornado Warning|Tornado Emergency|Severe Thunderstorm Warning|Extreme Wind Warning|Flash Flood Warning|Flash Flood Emergency/i;
const shelterTarget = D => (D.al || []).filter(p => p.lv >= 3 && SHEL.test(p.event) && p.covHome.length).sort((a, b) => b.lv - a.lv || /Tornado/.test(b.event) - /Tornado/.test(a.event))[0];
function vShelter(D) {
  const p = shelterTarget(D);
  if (!p) return card('Shelter', `<p>No warnings cover your location right now.</p><div class="btns"><button class="btn" data-act="silence">Silence alarm</button><button class="btn" data-act="go" data-t="weather">Back to Now</button></div>`);
  const tor = /Tornado/i.test(p.event) || p.lv >= 4, ff = /Flash Flood/i.test(p.event), end = p.ends || p.expires, left = Math.max(0, Math.round((Date.parse(end) - Date.now()) / 60000)), tr = track(p);
  const steps = tor ? ['Go to a basement, storm shelter or an interior room on the lowest floor, away from windows.', 'Put as many walls as you can between you and the outside. Get under something sturdy.', 'Cover your head and neck. Wear shoes, and put helmets on kids if you have them.', 'Leave mobile homes and vehicles for a sturdy building or shelter if there is time.', 'Keep your phone with you and stay sheltered until the warning ends.']
    : ff ? ['Move to higher ground now if you are in a low spot or near a creek.', 'Never drive or walk into flood water. Turn around, don\'t drown.', 'Just 6 inches of fast-moving water can knock you down; about a foot can carry away most cars.', 'Stay away from drainage ditches, underpasses and low-water crossings.']
    : ['Get inside a sturdy building and stay away from windows.', 'Bring pets in and put off outdoor plans.', 'If driving, pull over away from trees and power lines; never drive into flooded roads.', 'Lightning can strike miles from the storm. Stay in until 30 minutes after the last thunder.'];
  return `<section class="shel s${p.lv}"><h1 class="hud">${tor ? 'TAKE SHELTER NOW' : ff ? 'MOVE TO HIGHER GROUND' : 'GO INDOORS NOW'}</h1><p class="sev">${esc(p.event)}</p><p>Covers <b>${esc(p.covHome.join(', '))}</b> until ${tm(end)}${left ? ` · ${left} min left` : ''}</p>${tr ? `<p>Storm moving ${tr.to} at ${spU(tr.m.mph)}</p>` : ''}</section>
    <div class="btns sbt"><button class="btn" data-act="silence">Silence alarm</button><button class="btn" data-act="go" data-t="radar">Radar</button><button class="btn" data-act="safe" data-t="${esc(p.id)}">I'm safe, close</button></div>`
    + (PREFS.safe ? card('Your safe spot', `<p class="safe">${esc(PREFS.safe)}</p>`) : card('Your safe spot', '<p class="sm mute">Add where you go and what to grab in Settings, under Tornado alarm and shelter.</p>'))
    + card('Do this now', `<ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>`)
    + (tr ? card('Where the storm is', `<ul class="b">${tr.res.map(r => `<li><b>${esc(r.n)}</b>: storm ${r.dist} mi ${r.dir} · ${etaTxt(r)}</li>`).join('')}</ul>${hz(p)}`) : '')
    + card('Full warning', `<p><b>${esc(p.headline || '')}</b></p>${det('sh' + p.id, 'Warning text', alertBody(p))}`);
}

/* ---------- settings ---------- */
/* ---------- Settings: a home list of sections, each opening its own page ---------- */
let SSEC = null, KEEPSSEC = false;
const tg2 = (attr, on, title, desc = '') => `<label class="tg2"><span><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span><input type="checkbox" ${attr}${on ? ' checked' : ''}><i aria-hidden="true"></i></label>`;
const spanel = (title, body, foot = '') => `<section class="spanel">${title ? `<h3>${title}</h3>` : ''}${body}${foot ? `<p class="sfoot">${foot}</p>` : ''}</section>`;
const sbody = h => `<div class="pbody">${h}</div>`;
const sgo = (title, desc, act, t) => `<button class="srow2" data-act="${act}" data-t="${t}"><span><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span>${ico('ui-chev', 'chev')}</button>`;
const sseg = (k, cur, opts, act = 'hz') => `<div class="seg wide sseg">${opts.map(([v, n]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-k="${k}" data-t="${v}">${n}</button>`).join('')}</div>`;
const ALV = [['lv_warn', 'Warnings and emergencies', 'Severe storms, floods, winter storms, high wind, extreme heat or cold'], ['lv_watch', 'Watches', 'Conditions are right for it to happen: tornado, severe storm, flood, winter storm'], ['lv_adv', 'Advisories', 'Less serious: dense fog, wind, frost, light snow, heat'], ['lv_other', 'Statements and outlooks', 'Special weather statements, hydrologic outlooks and similar']];
const ACAT = [['cat_severe', 'Tornado and severe storms', 'Tornado and severe thunderstorm watches and warnings'], ['cat_flood', 'Flooding', 'Flood and flash flood watches, warnings and advisories'], ['cat_winter', 'Winter storms and ice', 'Winter storm, blizzard, ice and snow'], ['cat_temp', 'Heat, cold and freeze', 'Heat, extreme cold, wind chill, freeze and frost'], ['cat_wind', 'High wind', 'High wind warnings and wind advisories'], ['cat_fire', 'Fire weather', 'Red flag warnings and fire weather watches'], ['cat_air', 'Fog, smoke, dust and air quality', 'Dense fog, blowing dust, smoke and air quality alerts'], ['cat_tropical', 'Tropical and coastal', 'Hurricanes, tropical storms, coastal flooding, rip currents'], ['cat_other', 'Everything else', 'Any other NWS alert type']];
const HZP = () => jparse(nat('hazardPrefs')) || {};
const SPEAKN = { off: 'Off', warn: 'Warnings', watch: 'Warnings and watches', all: 'Everything' };
const SETS = [
  { g: 'Your location', id: 'loc', n: 'Location', ic: 'ui-pin', sub: () => FOLLOW ? (ME && ME.name ? 'Current location · near ' + ME.name : 'Current location') : LX() ? LNF() : 'Not set', body: () => spanel('', sbody(`<p class="sm">The forecast, radar, stations, the widget and the tornado alarm follow this one spot.</p>${locPicker()}`)) + watchPanel() },
  { g: 'Alerts', id: 'notif', n: 'Alert notifications', ic: 'ui-bell', sub: () => { const h = HZP(), sn = nat('snoozeUntil'); if (h.lv_warn === undefined) return 'Android app only'; const lv = ALV.filter(([k]) => h[k] !== false).length, ct = ACAT.filter(([k]) => h[k] !== false).length; return (sn > Date.now() ? `Snoozed until ${tm(sn)} · ` : '') + `${lv} of 4 levels · ${ct} of 9 types`; }, body: setNotif },
  { g: 'Alerts', id: 'heads', n: 'Heads-ups', ic: 'hz-bolt', sub: () => { const h = HZP(); const a = [h.hailOn && 'hail', h.windOn && 'wind', h.mdOn && 'SPC watch likely', h.ltgOn && 'lightning', h.auroraOn && 'aurora', h.rainAlerts && 'rain', h.frzOn && 'freeze', h.gustOn && 'gusts', h.heatOn && 'heat', h.swingOn && 'swings'].filter(Boolean), t = a.join(', '); return h.hailOn === undefined ? 'Android app only' : a.length ? t.charAt(0).toUpperCase() + t.slice(1) : 'All off'; }, body: setHeads },
  { g: 'Alerts', id: 'alarm', n: 'Tornado alarm and shelter', ic: 'hz-tornado', sub: () => (PREFS.alarm !== false ? 'Alarm on' : 'Alarm off') + (PREFS.safe ? ' · safe spot saved' : ''), body: setAlarm },
  { g: 'Alerts', id: 'storm', n: 'Storm mode', ic: 'hz-severe', sub: () => { const u = nat('stormUntil'), h = HZP(); if (u === null) return 'Android app only'; return (u > Date.now() ? `On until ${tm(u)}` : 'Off') + (h.autoStorm ? ' · starts by itself' : ''); }, body: setStorm },
  { g: 'Alerts', id: 'speak', n: 'Spoken alerts', ic: 'ui-speak', sub: () => { const h = HZP(); return h.speak === undefined ? 'Android app only' : SPEAKN[h.speak] || 'Warnings'; }, body: setSpeak },
  { g: 'App', id: 'look', n: 'Look and units', ic: 'ui-pal', sub: () => `${THM[thmNow()].n} colors · ${({ dark: 'Dark', light: 'Light', system: DESK ? 'Match Windows' : 'Match phone', hc: 'High contrast' })[PREFS.theme || 'dark']} · ${isC() ? '°C' : '°F'} · ${wu()} · ${isMM() ? 'mm' : 'in'} · ${U().h24 ? '24-hour' : '12-hour'}`, body: () => lookPanel() },
  { g: 'App', id: 'brief', n: 'What shows', ic: 'ui-grid', sub: () => { const n = PREFS.hide.length + Object.keys(XT).filter(k => !xOn(k)).length; return n ? `${n} item${n > 1 ? 's' : ''} switched off` : 'Everything is on'; }, body: setBrief },
  { g: 'App', id: 'morning', n: 'Morning briefing and widget', ic: 'ui-clock', sub: () => { const m = nat('morning'); return m === null ? 'Android app only' : m < 0 ? 'Morning briefing off' : `Every day at ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} AM`; }, body: setMorning },
  { g: 'Help', id: 'update', n: 'App updates', ic: 'ui-dl', dot: () => newsUnseen(), sub: () => { const u = jparse(nat('updateInfo')); if (!u) return 'Android app only'; const r = UPDR || u.last; return `Version ${u.have}${r && r.state === 'new' ? ' · update ready' : u.auto ? ' · tells you about updates' : ''}`; }, bad: () => { const u = jparse(nat('updateInfo')), r = UPDR || (u && u.last); return !!r && ['new', 'waiting', 'permission'].includes(r.state); }, body: setUpdate },
  { g: 'Help', id: 'health', n: 'System health', ic: 'ui-shield', sub: () => { const n = healthIssues(); return healthRows() ? (n ? `${n} thing${n > 1 ? 's' : ''} need attention` : 'Everything is set') : 'Android app only'; }, bad: () => healthIssues() > 0, body: setHealth },
  { hid: 1, g: 'Help', id: 'setup', n: 'Setup checklist', ic: 'ui-list', sub: () => 'Walk through the important settings again', go: 'setup' },
  { hid: 1, g: 'Help', id: 'news', n: "What's new", ic: 'ui-star', sub: () => `Version ${CHANGES[0].v}: ${CHANGES[0].t}`, body: setNews },
  { g: 'App', id: 'backup', n: 'Back up and restore', ic: 'ui-dl', sub: () => { const a = store.get('bkAt'); return a ? `Last saved ${fMD.format(a)}` : 'Save everything to a file'; }, body: setBackup },
  { g: 'Help', id: 'about', n: 'About and data sources', ic: 'ui-info', sub: () => 'NOAA, ECMWF, USGS and pollen data', body: setAbout },
];
if (DESK) {
  ['heads', 'storm', 'speak', 'morning', 'health'].forEach(id => { const i = SETS.findIndex(x => x.id === id); if (i >= 0) SETS.splice(i, 1); });
  SETS.splice(SETS.findIndex(x => x.id === 'brief') + 1, 0, { g: 'App', id: 'desk', n: 'Windows app', ic: 'ui-sliders', sub: () => (nat('deskGet', 'autostart') ? 'Starts with Windows' : 'Starts when you open it') + (nat('deskGet', 'tray') !== false ? ' · stays in the tray' : ' · closes fully'), body: setDesk });
}
function setDesk() {
  const g = k => nat('deskGet', k), pl = jparse(nat('deskPoll'));
  const last = !pl ? 'Checks NWS alerts for your location every 1½ minutes, even with the window closed.' : pl.off ? 'Background checks are off, or no location is set yet.' : pl.err ? `<b class="c2">The last check failed:</b> ${esc(pl.err)}` : `Last check ${ago(pl.at)}: ${pl.n ? `${pl.n} alert${pl.n > 1 ? 's' : ''} for your location` : 'no alerts for your location'}.`;
  return spanel('Running', tg2('data-desk="autostart"', !!g('autostart'), 'Start with Windows', 'Opens quietly in the system tray when you sign in, so alerts reach you without opening the app.')
      + tg2('data-desk="tray"', g('tray') !== false, 'Keep running in the tray', 'Closing the window hides it next to the clock instead of quitting, so alerts and the tornado alarm keep working. Right-click the tray icon to quit.'))
    + spanel('Alert pop-ups', sbody(`<p class="sm">${last}</p><div class="btns"><button class="btn" data-act="desktest">Send a test pop-up</button><button class="btn" data-act="checknow">Check now</button></div>`)
      + sgo('Which alerts pop up', 'Levels, types and snooze', 'sset', 'notif') + sgo('Windows notification settings', 'Sound, banners and Do not disturb', 'oset', 'notifications'), 'No pop-ups? Windows hides them during Do not disturb or Focus, or when Metroid Weather is switched off in its notification settings.')
    + spanel('Phone and PC', sgo('Backup and restore', 'Move places, settings and everything the app learned between your phone and this PC', 'sset', 'backup'));
}
function setNotif() {
  const h = HZP(), bg = nat('bgEnabled'), sn = nat('snoozeUntil');
  if (bg === null || h.lv_warn === undefined) return spanel('', sbody('<p class="sm mute">Notifications work in the Android app.</p>'));
  const on = k => h[k] !== false;
  return spanel('Checking', tg2('data-pref="bg"', !!bg, 'Background checks', DESK ? 'Every 1½ minutes while Metroid Weather is open or in the system tray.' : 'About every 15 minutes with the app closed. Storm mode checks every 1 to 3 minutes.'))
    + (h.qOn === undefined ? '' : spanel('Quiet hours', tg2('data-hz="qOn"', h.qOn, 'Quiet at night', 'Watches, advisories and heads-ups arrive silently during these hours. Warnings and the tornado alarm always sound.') + sbody(`<p class="sgh">From</p>${sseg('qFrom', Number(h.qFrom), [21, 22, 23].map(x => [x * 60, hrTxt(x)]))}<p class="sgh">Until</p>${sseg('qTo', Number(h.qTo), [6, 7, 8].map(x => [x * 60, hrTxt(x)]))}`)))
    + spanel('Snooze', sbody(sn > Date.now() ? `<p class="sm"><b class="c1">Snoozed until ${tm(sn)}.</b> ${DESK ? 'Watches and advisories don\'t pop up. Warnings and the alarm still do.' : 'Watches, advisories and heads-ups arrive silently. Warnings and the alarm still sound.'}</p><div class="btns"><button class="btn" data-act="snooze" data-t="0">Resume now</button></div>` : `<p class="sm">Quiet watches, advisories and heads-ups for a while. Warnings and the alarm always come through.</p><div class="btns">${[[60, '1 hour'], [180, '3 hours'], [480, '8 hours']].map(([m, n]) => `<button class="btn" data-act="snooze" data-t="${m}">${n}</button>`).join('')}</div>`))
    + spanel('Notify me for', `<div class="tg2 lockd"><span><b>Tornado warnings and emergencies</b><small>Also extreme wind warnings and flash flood emergencies. Always on, so the most dangerous alerts can't be switched off by accident.</small></span>${ico('ui-lock', 'lk')}</div>` + ALV.map(([k, n, d]) => tg2(`data-hz="${k}"`, on(k), n, d)).join(''))
    + (h.endOn === undefined ? '' : spanel('When it ends', tg2('data-hz="endOn"', on('endOn'), 'Say when a watch or warning ends', `${DESK ? 'A pop-up, like when it started,' : 'Same sound as when it started, and read out loud if spoken alerts are on,'} with what is still in effect. Also when NWS ends one early or it no longer covers you.`) + sbody('<div class="btns"><button class="btn" data-act="testend">Test it</button></div>'), 'The app asks NWS a second time before it says a warning is over. It is not an all clear: check the radar too.'))
    + spanel('Alert types', ACAT.map(([k, n, d]) => tg2(`data-hz="${k}"`, on(k), n, d)).join(''), 'An alert notifies you only when both its level and its type are on. Switching these off never hides anything in the app: every alert for your location still shows on the Alerts tab.')
    + (DESK ? spanel('More', sgo('Windows notification settings', 'Sound, banners and Do not disturb', 'oset', 'notifications') + sbody('<p class="sm">One pop-up per alert: NWS updates to an alert you already saw stay quiet. Tornado warnings and emergencies, extreme wind warnings and flash flood emergencies also sound the alarm (Settings → Tornado alarm and shelter).</p><div class="btns"><button class="btn" data-act="test">Send a test alert</button></div>'))
      : spanel('More', sgo('Sound and vibration', 'Android settings for each kind of notification', 'oset', 'notifications') + sbody('<p class="sm">One notification per warning: NWS updates refresh it quietly, and you are alerted again only if it gets worse. Flood advisories, flood warnings and other advisories that NWS issues one after another share one notification: a new one within 2 hours replaces the last silently. Flash flood, tornado and severe storm warnings always sound. Each notification has Radar, Snooze 1 h and Share buttons.</p><div class="btns"><button class="btn" data-act="test">Send a test alert</button></div>')));
}
function setHeads() {
  const h = HZP(); if (h.hailOn === undefined) return spanel('', sbody('<p class="sm mute">Heads-ups work in the Android app.</p>'));
  return spanel('Hail and wind', tg2('data-hz="hailOn"', h.hailOn, 'Large hail', 'When a warning for your location lists hail at least this big, so you can move the car.') + sbody(sseg('hailMin', Number(h.hailMin), [[1, '1 in, quarter'], [1.75, '1¾ in, golf ball'], [2.5, '2½ in']]))
    + tg2('data-hz="windOn"', h.windOn, 'Damaging wind', 'When a warning lists gusts at least this strong.') + sbody(sseg('windMin', Number(h.windMin), [[60, spU(60)], [70, spU(70)], [80, spU(80)]])))
    + spanel('Early warning', tg2('data-hz="mdOn"', h.mdOn, 'SPC: a watch is likely', 'When an SPC mesoscale discussion covering your location says a watch is likely, often 30 to 60 minutes ahead.') + tg2('data-hz="ltgOn"', h.ltgOn, 'Lightning nearby', 'NOAA strike data shows lightning within about 10 miles. At most once every 30 minutes.') + (h.ltgClear === undefined ? '' : tg2('data-hz="ltgClear"', h.ltgClear, 'Lightning all clear', '30 minutes after the last strike within 10 miles, so you know when it is safe to go back out.')) + (h.auroraOn === undefined ? '' : tg2('data-hz="auroraOn"', h.auroraOn, 'Aurora tonight', 'In the afternoon or evening when NOAA expects the northern lights could reach your sky tonight, on camera or to the eye.')) + (h.rainAlerts === undefined ? '' : tg2('data-hz="rainAlerts"', h.rainAlerts, 'Rain arriving', 'NOAA radar shows rain or snow reaching your location in 5 to 45 minutes. Once per shower, checked about every 15 minutes (every 5 in Storm mode).')), 'Heads-ups use the same snooze and quiet hours as alerts: lightning, SPC and forecast heads-ups go silent then; hail and wind from a warning always sound.')
    + (h.frzOn === undefined ? '' : spanel('From the forecast', tg2('data-hz="frzOn"', h.frzOn, 'Freeze tonight', 'In the afternoon or evening when tonight\'s low reaches this.') + sbody(sseg('frzMin', Number(h.frzMin), [[36, dg(36)], [32, dg(32)], [28, dg(28)]]))
      + tg2('data-hz="gustOn"', h.gustOn, 'Strong gusts', 'When the NWS forecast names gusts at least this strong in the next day.') + sbody(sseg('gustMin', Number(h.gustMin), [[35, spU(35)], [45, spU(45)], [55, spU(55)]]))
      + tg2('data-hz="heatOn"', h.heatOn, 'Dangerous heat', 'In the morning when today\'s heat index reaches this.') + sbody(sseg('heatMin', Number(h.heatMin), [[100, dg(100)], [105, dg(105)], [110, dg(110)]]))
      + tg2('data-hz="swingOn"', h.swingOn, 'Big temperature swing', 'When temperatures rise or fall at least this much within 24 hours, like a strong cold front.') + sbody(sseg('swingMin', Number(h.swingMin), [[15, dTc(15) + '°'], [20, dTc(20) + '°'], [25, dTc(25) + '°']])), 'Checked about every 15 minutes in the background from the NWS forecast for your location. Each one notifies once.'));
}
function setAlarm() {
  const fs = nat('canFullScreen'), h = jparse(nat('health')) || {};
  const alarm = fs === null ? spanel('', sbody('<p class="sm mute">The alarm works in the Android app.</p>'))
    : spanel('Alarm', tg2('data-pref="alarm"', PREFS.alarm !== false, 'Tornado alarm', (DESK ? 'Brings Metroid Weather to the front, even from the tray, with a loud siren and the shelter screen.' : 'Plays your alarm sound, even on silent, until you open it, then shows the shelter screen.') + ' For tornado warnings and emergencies, extreme wind warnings and flash flood emergencies at your location.')
      + (DESK ? '' : sgo('Sound through Do Not Disturb', h.dnd ? 'Allowed' : 'Not allowed yet: turn on Override Do Not Disturb', 'oset', 'tornado')) + (fs ? '' : sgo('Full-screen alarm', 'Not allowed yet', 'oset', 'fullscreen')) + sbody(`<div class="btns"><button class="btn" data-act="testalarm">Test the alarm</button></div><p class="mute sm">${DESK ? 'The test plays the siren until you press Silence alarm (turn your speakers up).' : 'The test plays a loud alarm until you tap it.'}</p>`));
  return alarm + spanel('My safe spot', sbody(`<p class="sm">Shown at the top of the shelter screen when a warning hits. Write where you go and what to grab.</p><textarea id="safe" rows="3" maxlength="400" placeholder="Basement, northwest corner. Grab shoes, helmets, dog leash, phone charger.">${esc(PREFS.safe || '')}</textarea>`));
}
function setStorm() {
  const u = nat('stormUntil'), h = HZP(), cd = nat('countdownOn');
  if (u === null) return spanel('', sbody('<p class="sm mute">Storm mode works in the Android app.</p>'));
  const on = u > Date.now(), k = h.autoKinds || 'svr';
  return spanel('Storm mode', sbody(on ? `<p class="sm"><b class="c2">On${h.stormAuto ? ' (started by itself)' : ''}</b> until ${tm(u)}. Checks NWS every minute during a storm or flood watch or warning here, every 3 minutes otherwise, even with the app closed.</p><div class="btns"><button class="btn" data-act="storm" data-t="0">Turn off</button><button class="btn" data-act="storm" data-t="12">Extend to 12 h</button></div>` : `<p class="sm">Faster checks with the app closed (every 1 to 3 minutes instead of about 15). Uses extra battery while on.</p><div class="btns"><button class="btn" data-act="storm" data-t="6">Turn on for 6 h</button><button class="btn" data-act="storm" data-t="12">12 h</button></div>`))
    + spanel('Start by itself', tg2('data-hz="autoStorm"', !!h.autoStorm, 'Auto Storm mode', 'Turns Storm mode on when a watch or warning covers your location, until it ends plus 30 minutes.') + sbody(sseg('autoKinds', k, [['tor', 'Tornado only'], ['svr', '+ Severe and flood'], ['all', 'Any watch or warning']])), 'With the app closed, Android allows this only when battery is Unrestricted (System health). Otherwise you get a one-tap "Start Storm mode?" notification.')
    + (cd === null ? '' : spanel('Lock-screen countdown', tg2('data-pref="countdown"', cd !== false, 'Storm countdown', 'A live timer on the lock screen to the storm\'s estimated arrival, or to the end of the warning.') + sbody('<div class="btns"><button class="btn" data-act="testcd">Show a test countdown</button></div>')));
}
function setSpeak() {
  const h = HZP(); if (h.speak === undefined) return spanel('', sbody('<p class="sm mute">Spoken alerts work in the Android app.</p>'));
  return spanel('Read alerts out loud', sbody(`<p class="sm">Lowers music like driving directions do. For example: "Severe thunderstorm warning for ${esc(LN())}, until 5:15 PM. Hail up to 1.75 inches."</p>` + sseg('speak', h.speak, [['off', 'Off'], ['warn', 'Warnings'], ['watch', '+ Watches'], ['all', 'Everything']]))
    + tg2('data-hz="speakCarOnly"', !!h.speakCarOnly, 'Only through car or headphones', 'Stay quiet unless Bluetooth audio or headphones are connected.') + tg2('data-hz="speakSilent"', !!h.speakSilent, 'Speak on silent', 'Tornado warnings are always spoken, even on silent.') + sbody('<div class="btns"><button class="btn" data-act="speaktest">Test the voice</button></div>'));
}
function fxPanel() {
  const p = FXP(), seg = (k, cur, opts) => sseg(k, cur, opts, 'fx'), any = p.on || p.wid;
  return spanel('Weather effects', tg2('data-fx="on"', !!p.on, 'Moving weather behind the cards', 'Rain, snow, fog, wind, stars and more, matching the weather here. Edges glow during a warning.')
      + (p.on ? tg2('data-fx="deco"', !!p.deco, 'Seasonal decorations', 'Holiday lights in December, icicles, flowers, falling leaves and other holidays.') : '')
      + (DESK ? '' : tg2('data-fx="wid"', !!p.wid, 'Weather picture on home-screen widgets', 'A still picture that matches the weather.') + (p.wid ? tg2('data-fx="wdeco"', !!p.wdeco, 'Decorations on widgets') : ''))
      + (any ? sbody(`${p.on ? `<p class="sgh">Strength</p>${seg('str', p.str, [['subtle', 'Subtle'], ['full', 'Full']])}` : ''}${det('fxprev', 'Preview', `${seg('prev', p.prev, [['live', 'Live'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow'], ['ice', 'Ice'], ['hail', 'Hail'], ['fog', 'Fog'], ['smoke', 'Smoke'], ['wind', 'Wind'], ['heat', 'Heat'], ['frost', 'Frost'], ['clear', 'Sunny'], ['cloudy', 'Cloudy'], ['night', 'Night']])}${p.deco || p.wdeco ? `<p class="sgh">Decorations</p>${seg('dprev', p.dprev, [['live', 'Today'], ['xmas', 'Holiday lights'], ['newyear', 'New Year'], ['ice', 'Icicles'], ['valentine', 'Valentine'], ['spring', 'Spring'], ['stpat', 'St. Patrick'], ['summer', 'Summer'], ['july4', 'July 4'], ['autumn', 'Autumn'], ['halloween', 'Halloween']])}` : ''}<p class="sm mute">Previews go back to the live weather after 3 minutes.</p>`)}`) : ''),
    PREFS.theme === 'hc' ? 'Turned off while the high-contrast theme is on.' : '');
}
function powPanel() {
  if (!FXP().on) return '';
  const p = FXP(), lv = POW.level, st = fxStill();
  const now = lv >= 0 ? `Battery ${lv}%${POW.plug ? ', charging' : ''}${POW.save ? ', battery saver on' : ''}. ${!p.on || PREFS.theme === 'hc' ? 'Weather effects are off.' : st ? 'Effects are holding still right now.' : 'Effects are moving.'}` : '';
  return spanel('Battery saving', sbody(`${sseg('pow', p.pow === 'off' ? 'off' : 'auto', [['auto', 'Auto'], ['off', 'Always animate']], 'fx')}<p class="sm mute">Auto: weather effects hold still (decorations too) when your phone's battery saver is on, when the battery is at 20% or less and not charging, and after 2 minutes without a touch. Touch the screen to start them again. With battery saver on, the open app also refreshes non-urgent data half as often; alerts, storm discussions and watch details keep their normal pace.</p>${now ? `<p class="sm">${esc(now)}</p>` : ''}`),
    'Effects never run in the background, on the radar map or in high contrast. Widgets are still pictures and only redraw with each background check.');
}
function colorPanel() {
  if (PREFS.theme === 'hc') return '';
  const cur = THM[PREFS.color] ? PREFS.color : 'auto', light = document.documentElement.classList.contains('light'), nx = thmNext();
  const sw = (k, t, n) => { const v = thmVars(k, light); return `<button class="thm${cur === t ? ' on' : ''}" data-act="look" data-k="col" data-t="${t}" aria-pressed="${cur === t}"><i style="background:${v.bg};border-color:${v.line}"><u style="background:${v.rib === 'none' ? v.cy : v.rib}"></u><svg viewBox="0 0 64 64" style="color:${v.cy};--hero:${v.bg}" aria-hidden="true">${MOTIF[k] || '<circle cx="32" cy="32" r="15" fill="currentColor"/>'}</svg></i><span>${esc(n)}</span></button>`; };
  return spanel('Color theme', sbody(`<div class="thms">${sw(thmDay(), 'auto', 'Auto')}${Object.keys(THM).map(k => sw(k, k, THM[k].n)).join('')}</div>`), `Auto follows the seasons and holidays: ${THM[thmDay()].n} now${nx ? `, then ${THM[nx.k].n} on ${fMD.format(nx.t)}` : ''}. ${DESK ? '' : 'Home-screen widgets use the same theme. '}Warning colors and the radar map stay the same in every theme.`);
}
function lookPanel() {
  const u = U(), seg = (k, cur, opts) => sseg(k, cur, opts, 'look');
  const ts = nat('textScale');
  return spanel('Theme', sbody(seg('theme', PREFS.theme || 'dark', [['dark', 'Dark'], ['light', 'Light'], ['hc', 'High contrast'], ['system', DESK ? 'Match Windows' : 'Match phone']])), 'High contrast uses pure black, white text and brighter colors, without color themes or weather effects.')
    + colorPanel()
    + spanel('Cards', sbody(`<p class="sgh">Explanations</p>${seg('ex', PREFS.ex === 'show' ? 'show' : 'tap', [['tap', 'Behind the ? button'], ['show', 'Always show']])}<p class="sm mute">Tap a card's title to fold it to one line; the app remembers. Notes on how things work sit behind the ? on each card.</p><div class="btns"><button class="btn" data-act="ccall">Unfold every card</button></div>`))
    + fxPanel() + powPanel()
    + (ts === null ? '' : spanel('Text size', sbody(seg('ts', ts, [[85, 'Smaller'], [100, DESK ? 'Normal' : 'Phone default'], [115, 'Larger'], [130, 'Largest']])), (DESK ? 'Zooms the whole app.' : 'On top of your phone\'s own font size setting.')))
    + spanel('Units', sbody(`<p class="sgh">Temperature</p>${seg('t', u.t || 'F', [['F', '°F'], ['C', '°C']])}<p class="sgh">Wind</p>${seg('w', u.w || 'mph', [['mph', 'mph'], ['kmh', 'km/h'], ['ms', 'm/s']])}<p class="sgh">Rain and snow</p>${seg('r', u.r || 'in', [['in', 'inches'], ['mm', 'mm / cm']])}<p class="sgh">Pressure</p>${seg('p', isHPa() ? 'hPa' : 'inHg', [['inHg', 'inHg'], ['hPa', 'hPa (mb)']])}<p class="sgh">Clock</p>${seg('h24', !!u.h24, [[false, '12-hour'], [true, '24-hour']])}`), 'Readings, charts, the widget and notification times follow these. NWS forecast text and alert wording stay as NWS writes them.')
    + spanel('Data use', tg2('data-pref="wifiOnly"', !!PREFS.wifiOnly, 'Forecast maps and storm models on Wi-Fi only', 'The forecast hours on the Radar map (about 0.1 MB each, only the ones you look at), the HRRR model behind the storm odds (about 5 MB each time it loads, on stormy days) and the storm ensemble (about 10 MB per run, on stormy days) download only on Wi-Fi. Live radar always works. Rotation circles use up to 0.7 MB every 2 minutes (5 on cell data), only while the map is open and storms are near.'));
}
function setBrief() {
  const tabs = [['weather', 'Now'], ['radar', 'Radar'], ['euro', 'Storms'], ['alerts', 'Alerts'], ['more', 'More']], ord = topOrder();
  const xt = g => Object.keys(XT).filter(k => XT[k].g === g).map(k => [`data-show="${k}"`, xOn(k), XT[k].n, XT[k].x]), sec = ids => ids.map(id => [`data-sec="${id}"`, !PREFS.hide.includes(id), SEC[id][1]]);
  const sub = G => G.flatMap(g => g.ids.length > 1 ? [g.n, ...sec(g.ids)] : sec(g.ids));
  const grp = (k, n, A, foot = '') => { const L = A.filter(Array.isArray), on = L.filter(x => x[1]).length; return `${det('ws-' + k, `<span><b>${esc(n)}</b><small>${on === L.length ? `All ${L.length} on` : `${on} of ${L.length} on`}</small></span>`, A.map(x => Array.isArray(x) ? tg2(x[0], x[1], esc(x[2]), x[3] ? esc(x[3]) : '') : `<p class="sgh">${esc(x)}</p>`).join('') + (foot ? `<p class="sfoot">${foot}</p>` : ''))}`; };
  return spanel('Open the app on', sbody(sseg('start', PREFS.start, tabs, 'start')))
    + `<section class="spanel fold"><h3>Switch on or off</h3>${grp('cur', 'Current conditions', xt('cur'))}${grp('now', 'Cards on Now', [...sec(ord), ...xt('now'), ...sec(['al'])], 'Warnings always show at the top of Now, and every alert is always on the Alerts tab.')}${grp('grp', 'Folding sections on Now', sub(NOWG))}${grp('euro', 'Storms tab', xt('euro'))}${grp('alerts', 'Alerts tab', xt('alerts'), "NWS alerts can't be switched off here.")}${grp('more', 'More tab', sub(MOREG))}</section>`
    + spanel('', sbody('<div class="btns"><button class="btn" data-act="simple">Simple layout</button><button class="btn" data-act="showall">Show everything</button></div>'), 'Simple layout is how a new install starts.')
    + spanel('', sgo('Radar layers and symbols', 'Storm paths, rotation circles, lightning, town names and more', 'maplay', '') + sgo('Weather effects and decorations', 'Moving rain, snow and holiday lights', 'sset', 'look'))
    + spanel('Order on Now', ord.map((id, i) => `<div class="ordrow"><span>${esc(SEC[id][1])}</span><button class="chip" data-act="ordmv" data-t="${id}" data-k="-1"${i ? '' : ' disabled'} aria-label="Move ${esc(SEC[id][1])} up">▲</button><button class="chip" data-act="ordmv" data-t="${id}" data-k="1"${i < ord.length - 1 ? '' : ' disabled'} aria-label="Move ${esc(SEC[id][1])} down">▼</button></div>`).join(''));
}
function setMorning() {
  const m = nat('morning');
  return (m === null ? '' : spanel('Morning briefing', sbody(`<p class="sm">A notification each morning with today's NWS forecast for ${esc(LNF())} and any alerts there. Android may deliver it a few minutes late.</p>` + sseg('m', m, [[-1, 'Off'], [330, '5:30'], [360, '6:00'], [390, '6:30'], [420, '7:00'], [450, '7:30'], [480, '8:00']], 'morning') + '<div class="btns"><button class="btn" data-act="mnow">Send one now</button></div>')))
    + (HZP().tempBar === undefined ? '' : spanel('Status bar', tg2('data-hz="tempBar"', !!HZP().tempBar, 'Temperature in the status bar', 'Shows the current temperature as an icon at the top of your screen, with today\'s high and low in a quiet notification. Updates about every 15 minutes.')))
    + spanel('Home-screen widgets', sbody('<p class="sm">Long-press an empty spot on your home screen, tap <b>Widgets</b> and find <b>Metroid Weather</b>. Four starting sizes:</p><ul class="b sm"><li><b>Metroid Weather mini</b> (2 × 2): temperature, sky, high and low, rain soon and alerts.</li><li><b>Metroid Weather strip</b> (4 × 1): one line with the temperature, rain in the next hour and the alert level.</li><li><b>Metroid Weather</b> (4 × 2): conditions, feels-like and wind, and an hourly temperature and rain-chance chart.</li><li><b>Metroid Weather forecast</b> (4 × 3): all of that plus the radar rain bar for the next hour and 5 days.</li></ul><p class="sm">Resize any of them (long-press, then drag the edges) and it switches layout to fit. Tap the widget for Now, the chart for Storms, the rain line for Radar, the alert line or level for Alerts, and the round arrow to refresh now.</p><p class="mute sm">They refresh with every background check (about every 15 minutes) and right away when you open the app.</p>'));
}
function setHealth() {
  const R = healthRows(); if (!R) return spanel('', sbody('<p class="sm mute">System health works in the Android app.</p>'));
  const bad = R.filter(r => !r[0]).length;
  return spanel('', sbody(`<p class="sm"><b class="${bad ? 'c2' : 'c0'}">${bad ? `${bad} thing${bad > 1 ? 's' : ''} could delay or block alerts` : 'Everything is set for alerts to reach you'}</b></p>`) + `<div class="hlist sh">${R.map(([ok, n, d, a]) => `<div class="hrow"><i class="${ok ? 'ok' : 'bad'}" aria-label="${ok ? 'OK' : 'Needs attention'}"></i><div><b>${n}</b><span>${d}</span></div>${a}</div>`).join('')}</div>` + sbody('<div class="btns"><button class="btn" data-act="checknow">Run a check now</button><button class="btn" data-act="oset" data-t="app">App settings</button></div>')) + spanel('', sgo('Setup checklist', 'Walk through the important settings again', 'go', 'setup')) + battGuide();
}
/* 4.6: phone makers add their own battery savers on top of Android's; these steps keep alerts coming. */
const BATT = {
  samsung: ['Settings → Apps → Metroid Weather → Battery → Unrestricted.', 'Settings → Battery → Background usage limits → Never auto sleeping apps → add Metroid Weather.', 'In the same place, turn off "Put unused apps to sleep".'],
  google: ['Settings → Apps → Metroid Weather → App battery usage → Unrestricted.', 'Turn off Adaptive Battery only if alerts still arrive late (Settings → Battery → Battery Saver → Adaptive Battery).'],
  motorola: ['Settings → Apps → Metroid Weather → App battery usage → Unrestricted.', 'Settings → Battery → turn off Adaptive Battery if alerts arrive late.'],
  oneplus: ['Settings → Apps → Metroid Weather → Battery usage → Allow background activity.', 'Settings → Battery → Battery optimization → Metroid Weather → Don\'t optimize.', 'Recent apps: pull down on Metroid Weather\'s card and tap the lock.'],
  oppo: ['Settings → Apps → Metroid Weather → Battery usage → Allow background activity and Allow auto launch.', 'Recent apps: tap the menu on Metroid Weather\'s card → Lock.'],
  xiaomi: ['Settings → Apps → Manage apps → Metroid Weather → Autostart: on.', 'Same page → Battery saver → No restrictions.', 'Recent apps: hold Metroid Weather\'s card → tap the lock.'],
  other: ['Settings → Apps → Metroid Weather → Battery → Unrestricted (or "Don\'t optimize").', 'Look for a separate "auto launch", "background activity" or "sleeping apps" list from your phone maker and allow Metroid Weather there.'],
};
function battGuide() {
  const m = String(nat('maker') || '').toLowerCase(); if (!m) return '';
  const k = /samsung/.test(m) ? 'samsung' : /google/.test(m) ? 'google' : /motorola|lenovo/.test(m) ? 'motorola' : /oneplus/.test(m) ? 'oneplus' : /oppo|realme|vivo/.test(m) ? 'oppo' : /xiaomi|redmi|poco/.test(m) ? 'xiaomi' : 'other';
  return spanel(`Battery steps for this ${k === 'other' ? 'phone' : esc(m.charAt(0).toUpperCase() + m.slice(1))}`, sbody(`<ol class="wnl">${BATT[k].map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="btns"><button class="btn" data-act="oset" data-t="app">Open app settings</button></div>`), 'Menu names differ a little between models and Android versions.');
}
/* App updates from the GitHub release: never the same or an older build */
let UPDR = null, UPDBUSY = false;
App.upd = r => { UPDBUSY = false; if (r) UPDR = r; lastHTML = ''; render(); };
function setUpdate() {
  const u = jparse(nat('updateInfo')); if (!u) return spanel('', sbody('<p class="sm mute">Updates work in the Android app.</p>'));
  const r = UPDR || u.last, st = r ? r.state : '', col = st === 'error' ? 'c2' : st === 'new' ? 'c1' : 'c0';
  return spanel(DESK ? 'This computer' : 'This phone', sbody(`<p class="sm">Installed: <b>version ${esc(u.have)}</b></p>${r ? `<p class="sm"><b class="${col}">${esc(r.msg)}</b></p><p class="mute sm">Last check ${ago(r.at)}</p>` : '<p class="mute sm">Not checked yet.</p>'}<div class="btns"><button class="btn" data-act="updcheck"${UPDBUSY ? ' disabled' : ''}>${UPDBUSY ? 'Checking GitHub…' : 'Check for update now'}</button>${st === 'new' ? '<button class="btn" data-act="oset" data-t="download">Download the update</button>' : ''}</div>`))
    + (DESK ? spanel('How updates install', sbody('<p class="sm">Click <b>Download the update</b>. Your browser downloads MetroidWeather-Windows-Setup.exe; run it and it updates the app in place. Settings, places and everything the app learned stay.</p><p class="sm mute">Windows may say "Windows protected your PC" because the installer isn\'t signed with a paid certificate: click <b>More info</b>, then <b>Run anyway</b>.</p>')) : spanel('How updates install', sbody('<p class="sm">Tap <b>Download the update</b> (or the "ready" notification). Your browser downloads MetroidWeather.apk; open it and tap <b>Update</b>. Settings, places, your journal and everything the app learned stay.</p><p class="sm mute">Since 4.6 the app never downloads or installs anything by itself. Google Play Protect treats apps from outside the Play Store that install their own updates as harmful, and blocked them.</p>')))
    + spanel('Notify me', tg2('data-hz="autoUpdate"', !!u.auto, 'Tell me when an update is ready', 'Checks GitHub every few hours and when you open the app, then sends one notification per new version.'))
    + spanel('', sgo("What's new", `Version ${CHANGES[0].v}: ${CHANGES[0].t}`, 'sset', 'news'));
}
/* ---------- 4.5: What's new, every version in short (newest first) ---------- */
const CHANGES = [
  { v: '5.4', d: 'Dec 2026', t: 'Know when a warning ends', i: [
    'Safety: when a watch or warning ends, the app now says so the same way it was announced, with sound and out loud if spoken alerts are on. Before, the notification just disappeared.',
    'It says if NWS ended it early or it no longer covers you, and lists what is still in effect.',
    'It asks NWS a second time first, and stays quiet when a new warning took over or a tornado warning is on. It is not an all clear.',
    'Works for places you watch too, and as a pop-up on Windows. Switch and test button: Settings, Alert notifications, When it ends.',
  ] },
  { v: '5.3', d: 'Dec 2026', t: 'Colors for every season', i: [
    'Color themes that follow the seasons and holidays by themselves, or pick one of 14 in Settings, Look and units. The bars at the top and bottom of the phone match.',
    'Warning colors and the radar map stay the same in every theme.',
    'New icon: a radar bolt, with a one-color version for phones with themed icons.',
    'Home-screen widgets use the app\'s theme, in dark and light, and change with the season even when the app is closed.',
    'Weather effects are back on, kept subtle. If you had them off before 5.2, they stay off. A faint season picture on the top card has its own switch in What shows.',
  ] },
  { v: '5.2.1', d: 'Dec 2026', t: 'The map follows the hour', i: [
    'Fixed: temperatures and wind at stations stayed on the current readings when you moved ahead on the radar. They now show the forecast for the hour you pick, with an orange edge.',
    'Fixed: watches and advisories showed at hours when they are not in effect. At Now you see everything NWS has issued; at a later hour, only what is in effect then.',
    'Velocity and the clouds under the radar are live pictures, so they show at Now only. The Satellite layer says it is live only.',
    'If an hour does not load, the map goes blank and says so instead of keeping another hour on screen.',
  ] },
  { v: '5.2', d: 'Dec 2026', t: 'A cleaner app', i: [
    'Safety: active NWS warnings are now the first thing on Now, and nothing can switch them off.',
    'Safety: from about 11:45 PM to 6 AM the app had no SPC outlook for storms that same night. It now keeps tonight\'s outlook until 6 AM.',
    'The radar is a page of its own. Tap ? in the corner for what the symbols mean, and for the NWS radar loop.',
    'Nothing shown twice. Next hour, live storms, storm reports, Metroid discussions and days 3 to 5 appear only when there is something to show.',
    'New: Settings, What shows. A switch for every card, each reading on Now and each part of the Storms and Alerts tabs, plus Simple layout and Show everything.',
    'A plainer look: one typeface, flat cards, and strong color mostly for warnings. Explanations open from the ? on each card.',
    'Off until you switch them on: horoscopes, the confidence table, the readiness score, shortcut buttons, moving weather effects and decorations. Widgets keep the look they had.',
  ] },
  { v: '5.1', d: 'Dec 2026', t: 'A whole new radar', i: [
    'One big map replaces Live, Next 48 h and Last hour. It fills the screen, with a full-screen button. Swipe the day and hour strip to go back an hour or ahead 48 hours, or press play.',
    'Tap the round button at the bottom left for 13 layers: radar, temperature, feels like, rain total, clouds, satellite, wind, gusts, storm fuel, humidity, air pressure, snow depth and smoke. All of it is NOAA data.',
    'Rotation circles sit on the spinning part of a storm and get bolder as it gets stronger, with NOAA\'s tornado odds. Forecast hours show dashed circles where the model makes storms rotate. A circle is not a warning: act on NWS warnings.',
    'Storms are easier to read: smoother radar, sharper borders, town names, odds in plain words, lightning as small bolts, and SPC risk as outlines instead of colors over the radar.',
    'The map starts clean, so layers you had switched on before are off. Turn any back on in the layer list.',
    'If the radar stops updating, the map says how old the picture is instead of calling it live, and tries again every 15 seconds.',
    'NWS warnings stay on top of every layer. The NWS radar loop is still there, in the How to read the map card.',
  ] },
  { v: '5.0.2', d: 'Dec 2026', t: 'Safer storm times and odds', i: [
    'Storm arrival times are fixed. "Headed your way" timed the middle of a storm and ran about 13 minutes late; it now times the front edge, uses how far the storm really moved, and shows a range. Checked against four Oklahoma outbreaks, including December 22.',
    'Severe odds for today and tomorrow are fixed. They ran too low: days rated about 30% really turned severe about 45% of the time. They now include how often each SPC risk level brought severe storms to your spot, and never go below SPC\'s own number.',
    'Missing data no longer looks like low risk. If the NWS thunder numbers don\'t load, the odds are not cut, and if part of an SPC outlook doesn\'t load, the app keeps the last full one and tries again.',
    'The Storms tab says which models are still loading and when storm data is getting old.',
    'Learning is fairer: a short visit no longer saves a day\'s forecast without the models, a warning with nothing severe confirmed nearby counts as half, one storm day can\'t swing the trust scores, and storm timing is learned from when thunder starts.',
    'These odds and times are still estimates. NWS warnings always come first.',
  ] },
  { v: '5.0.1', d: 'Dec 2026', t: 'Future radar fix', i: [
    'Fixed Radar → Next 48 h stopping early or not loading. The new 5.0 data feeds asked NOAA\'s model server for more than its limit of 120 requests a minute, so NOAA paused the connection. The app now stays well under the limit, never downloads the same file twice, and loads the future radar first.',
    'The future radar shows hours as they arrive, always loads the full 48 hours when you open it, retries any missing hours, and says so if NOAA pauses downloads.',
    'The NOAA blend and SPC machine-learning feeds no longer save an empty answer as if it were a forecast.',
    'Settings → Look: corrected data-use sizes, and the Wi-Fi only switch now also covers the storm ensemble.',
  ] },
  { v: '5.0', d: 'Dec 2026', t: 'A smarter prediction center', i: [
    'New NOAA data in the storm forecast: the National Blend of Models (hourly thunder, rain and precipitation-type odds), the REFS storm ensemble (how many model runs make lightning or rotating storms near you) and SPC\'s machine-learning outlook from the GEFS ensemble for days 2 to 8.',
    'The HRRR now brings the cap (storms held down), cloud-base height, lightning, hail size at the ground and precipitation type. The supercell and tornado indexes follow SPC\'s formulas with the cap and cloud base, so capped days stop over-warning.',
    'Metroid discussions are tagged Environment only (the air could support severe storms, none forecast yet), Forecast (with REFS agreement) or Happening now (ProbSevere storms, reports or a warning inside the area).',
    'Learning: the app keeps its own day odds at each lead time, scores them (Track record → Accuracy by lead time) and corrects its 5-day odds once there is enough history. A temperature check grades the NWS and NOAA-blend highs, lows and gusts against NOAA\'s RTMA analysis at your spot.',
    'Days like today: past days here with a similar setup and what they brought. The Weatherman mentions them, along with ice odds from the NOAA blend and any lean in the NWS highs.',
    'Flood intelligence adds NOAA\'s FLASH products (rain vs flash flood guidance, runoff) and uses its soil model for ground saturation. The winter center shows precipitation-type odds from the blend, HRRR and REFS.',
    'The European model card adds the ECMWF ensemble\'s own numbers for days 2 to 10: odds of rain or snow and of warm or cold spells (Wi-Fi only, about 20 MB a day; can be turned off there).',
  ] },
  { v: '4.9', d: 'Dec 2026', t: 'Metroid Weather for Windows', i: [
    'Metroid Weather now runs on Windows 10 and 11: the same screens and data in a desktop window. The installer (MetroidWeather-Windows-Setup.exe) is on the same GitHub release as the phone app.',
    'Windows pop-ups for NWS alerts at your location, checked every 1½ minutes even with the window closed (it waits in the system tray), with the same levels, types and snooze as the phone.',
    'Tornado alarm on the PC: tornado warnings and emergencies bring the app to the front with a loud siren and the shelter screen.',
    'Settings → Windows app: start with Windows, keep running in the tray, test pop-ups. Phone-only settings stay hidden on the PC.',
    'Backups move between phone and PC: save one on either and restore it on the other to carry your places, settings and everything the app learned.',
  ] },
  { v: '4.8.1', d: 'Dec 2026', t: 'Earthquakes', i: [
    'New Earthquakes section in More (from the U.S. Geological Survey): quakes within 100 miles over the last 7 days with size, distance, depth and "felt" reports, 30-day totals, bigger ones farther away, and significant quakes worldwide.',
    'A Quakes chip on the radar map shows epicenters (bigger dots for bigger quakes; red today, orange 1–3 days, yellow 3–7 days); tap one for details.',
    'A chip on Now when a quake you might have felt happens nearby (2.5+ within 50 miles or 4+ within 150 miles), and the Weatherman mentions it.',
  ] },
  { v: '4.8', d: 'Dec 2026', t: 'Smarter storm brain, Metroid discussions, Almanac', i: [
    'Six years of history: the Storm Forecast now learns from NOAA\'s SPC archive back to 2020 (the older years load on Wi-Fi), and learns separately by risk level and by time of year.',
    'Real thunder history from NOAA NCEI\'s hourly airport records, so the thunder side learns from years of days, not only since you installed the app.',
    'Radar scoring: NOAA MRMS radar hail size and rotation tracks within 25 miles check each stormy day; radar hail of 1 inch or more counts as severe even without a report.',
    'Storm ingredients: the HRRR model\'s instability, low-level spin and wind shear now feed severe and tornado odds, and show in the hour details.',
    'Timing check: once storms have kept arriving earlier or later than forecast here, the storm window shifts to match.',
    'Days 3–5: a learned storm outlook for each day (Storms tab, and the Weatherman\'s storm brain).',
    'Metroid discussions: the app draws its own areas of concern on the future radar, rates them 1 to 10 and writes a discussion for each (Storms tab), ready to share or text. Not an official NWS or SPC product.',
    'Almanac (top of More): NOAA\'s monthly and seasonal outlooks with El Niño or La Niña status, a 31-day sun and moon calendar with full moon names and holidays, a garden calendar from your freeze dates, fishing and hunting times, weather lore with what science says, and livestock due dates. Folklore is labeled as folklore.',
    'Fixed: buttons inside map popups (like Edit places) now work.',
  ] },
  { v: '4.7.4', d: 'Dec 2026', t: 'Radar layer fixes', i: [
    'SPC risk and Watches & advisories now draw over the radar, so a day of steady rain no longer hides them. With Satellite on, the radar turns a bit see-through so the clouds show.',
    'County names show once: the map used to name a county in every map tile it touched, so names doubled.',
    'Each layer says when it has nothing to draw (no SPC risk near you, no watches in view, no lightning), and Temperatures and Wind say if station reports fail to load and retry on their own.',
  ] },
  { v: '4.7.3', d: 'Dec 2026', t: 'Your places on the radar', i: [
    'Places you watch now show on the Live and Next 48 h radar maps as labeled dots with a cyan ring. The dot turns amber under a watch or advisory and pulses red under a warning; tap it for the alerts there and how far away it is.',
    'Turn them on or off with the My places chip under the radar (shown once you watch a place). The Loop view is a picture, so it has no dots.',
  ] },
  { v: '4.7.2', d: 'Dec 2026', t: 'Quieter recovery', i: [
    'Fixed: a "Problem report" (WebView renderer stopped) when Android closed the app\'s display engine in the background to free memory. That is normal Android behavior; the app now rebuilds quietly when you come back, and a notification tap during the rebuild still opens the right screen.',
    'Real crashes, or any while the app is open, are still reported, now with whether it crashed or Android freed memory, and which screen was open.',
  ] },
  { v: '4.7.1', d: 'Dec 2026', t: 'Weatherman report, ops center edition', i: [
    'The report now reads like a TV weatherman briefing: a themed title (holidays and seasons), a Weather Man Summary, mission status, two fun scores worked out from the forecast, a 5-day ops board, good weather windows, a watch list and a recommendation.',
    'Fixed: the report missed small rain chances and rain-or-snow showers that the Threats and 72-hour cards showed. It now reads the same hourly forecast, counts each night with the day before it (like the 7-day forecast) and calls a day windy from 35 mph, like the Threats card.',
  ] },
  { v: '4.7', d: 'Dec 2026', t: 'Weatherman report', i: [
    'New Weatherman report at the top of Now: the next 5 days in plain (and silly) words, built from every source the app reads, including SPC storm risk, flood and winter outlooks, HeatRisk, air quality, pollen, rivers, the sky calendar and the app\'s own storm learning.',
    'Text it sends the whole report to your texting app, ready to send; Share sends it anywhere else. New jokes reshuffles the jokes without changing the forecast.',
    'Folded, it shows one line (what to watch and the best day). Hide it with Hide this card or in Settings › Customize.',
  ] },
  { v: '4.6', d: 'Dec 2026', t: 'Safer alerts and more NOAA data', i: [
    'Updates no longer install by themselves: the app tells you when a new version is ready and opens the download; you tap Install. Play Protect blocks apps from outside the Play Store that install their own updates ("Harmful app blocked"), so the app no longer has that permission, and builds are now release builds.',
    'Backup warning source: if NOAA\'s main alert service stops answering, warnings (and the tornado alarm) still come from NOAA\'s warning map.',
    'A backup timer re-checks every 10 minutes while a watch or warning covers you or a place you watch, in case Android delays the regular check.',
    'Places you watch: a Text button on their warnings (and on the Alerts tab) to message whoever is there.',
    'A Storm mode tile for the pull-down quick settings.',
    'System health shows battery steps for your phone maker.',
    'Rain totals at your spot (last hour, 24 hours, 3 days), NWS tornado damage surveys in Storm history, rivers and lakes near you, NWS HeatRisk, and frostbite or heat danger chips.',
    'Snow and ice show in their own colors in the 72-hour chart; key points from the NWS forecast discussion on More.',
    'A group that opens by itself during bad weather shows its first card and folds the rest; reorder the cards on Now in Settings → Layout; folding titles work with TalkBack and keyboards; Wi-Fi-only option for future radar data.'] },
  { v: '4.5', d: 'Dec 2026', t: 'Ready for Android 17', i: [
    'Built for Android 16, so Play Protect no longer blocks it as "built for an older version of Android" (the "Unsafe app" warning on Android 17).',
    'The page stays clear of the status bar, the navigation bar and the keyboard on newer phones.',
    'What\'s new: this page, with a dot on Settings after each update.',
    'Back up and restore: save everything (settings, places, journal, storm history, what the app has learned) to a file, and load it on this phone or a new one.',
    'Updates come straight from the renamed Metroid-Weather repo.'] },
  { v: '4.4.1', d: 'Dec 11, 2026', t: 'Bug check', i: [
    'Average last-freeze dates no longer shift a day in leap years.',
    'Small phones: the top bar fits, and long settings subtitles end with "…".',
    '"First freeze this season" wording in winter; unused old code removed.'] },
  { v: '4.4', d: 'Dec 11, 2026', t: 'A cleaner app', i: [
    'Tabs are Now, Radar, Storms, Alerts and More; the long reads moved to More.',
    'Every card folds to one line (remembered); explanations sit behind ⓘ.',
    'Nothing shown twice: warning details on Alerts, future radar on Radar, one Track record.',
    'A one-sentence summary and "Since you last looked" on Now; share buttons.',
    'Places you watch (up to 5) get watch and warning notifications.',
    'Storm history, weather journal, lightning all-clear countdown, aurora tonight and freeze dates.'] },
  { v: '4.3', d: 'Dec 8, 2026', t: 'Every storm type', i: [
    'Storm types card: today-to-day-8 odds for 22 storm types that can reach Oklahoma, from NOAA forecasts.',
    'Each type keeps its own track record and learns from the past year of NOAA records here.'] },
  { v: '4.2', d: 'Dec 7, 2026', t: 'Battery saving and themed widgets', i: [
    'Effects hold still on battery saver, low battery or after 2 idle minutes; fewer background wake-ups.',
    'Widgets show the same weather theme and seasonal garland as the app.'] },
  { v: '4.1', d: 'Dec 7, 2026', t: 'Reactive weather theme', i: [
    'The screen shows the weather here: rain, storms, snow, ice, fog, smoke, wind, heat, frost, sun, clouds and stars.',
    'Seasonal and holiday decorations; Subtle or Full, with previews.'] },
  { v: '4.0', t: 'The big streamline', i: [
    'Visibility, cloud ceiling and pressure trend; a 72-hour chart with wind.',
    'Sun, moon and UV card; Plan your day; air quality and pollen; the ECMWF 15-day chart.',
    'Map layers (temperature, wind, satellite), forecast heads-ups with your thresholds, quiet hours, more units, high contrast and text size.'] },
  { v: '3.1', t: 'The storm forecast learns', i: ['The first time at a location it replays the past year of SPC outlooks and storm reports, so it is tuned on day one.'] },
  { v: '3.0', t: 'New widgets', i: ['Four resizable widgets (2 × 2, 4 × 1, 4 × 2, 4 × 3) with icons, an hourly line, the next hour of rain, 5 days and the alert level.'] },
  { v: '2.9', t: 'Rain, hail, records and winter', i: [
    'Next-hour rain card and a notification before rain or snow arrives.',
    'Did my house get hail? (NOAA radar hail size here and within 10 miles.)',
    'Temperature in the status bar; today in history; winter storm center; smoke forecast; drought; NOAA Weather Radio.'] },
  { v: '2.8', t: 'Horoscopes', i: ['Daily horoscopes for all 12 signs, written from where the planets are. Entertainment only.'] },
  { v: '2.7.1', t: 'Updates on more phones', i: ['In-app updates use Android\'s one-tap Update prompt on phones that block silent installs.'] },
  { v: '2.7', t: 'Storm forecast', i: ['48-hour storm level and timing, future radar from the HRRR model, and ProbSevere odds for live storms; learns your location.'] },
  { v: '2.6', t: 'In-app updates', i: ['Checks the GitHub release and installs only newer builds, waiting until no watch or warning covers you.'] },
  { v: '2.5.1', t: 'Calmer flood notices', i: ['Back-to-back flood advisories and statements share one quiet notification.'] },
  { v: '2.5', t: 'Settings', i: ['A Settings page with switches for every alert level and type, snooze, and fixes from a full check against live NWS alerts.'] },
  { v: '2.4', t: 'One location', i: ['Everything follows one spot: your current location or the city or ZIP you pick.'] },
  { v: '2.3', t: 'One alert per warning', i: ['Updates replace the notification quietly; notification buttons (Radar, Snooze, Share); any U.S. city or ZIP; light theme and units; setup checklist.'] },
  { v: '2.2', t: 'Spoken alerts', i: ['New warnings read out loud, lowering music like driving directions.'] },
  { v: '2.1', t: 'Auto Storm mode', i: ['Storm mode starts by itself when a watch or warning covers you.'] },
  { v: '2.0', t: 'Storm tools', i: ['SPC heads-up, hail and wind alerts, NOAA lightning, arrival-time ranges, rain and snow totals, radar replay, safe spot note, System health.'] },
  { v: '1.x', t: 'The beginning', i: ['NWS alerts, the warning tracker and tornado alarm, shelter screen, Storm mode, Follow me, lock-screen countdown, morning briefing, the widget and background checks every 15 minutes.'] },
];
const newsSeen = () => store.get('seenVer');
const newsUnseen = () => newsSeen() !== CHANGES[0].v;
function setNews() {
  if (!setNews.done) { OPEN.add('wn' + CHANGES[0].v); setNews.done = true; }
  store.set('seenVer', CHANGES[0].v); gearDot();
  return spanel('', sbody(CHANGES.map((c, n) => det('wn' + c.v, `<b>Version ${esc(c.v)}</b> <span class="mute sm">${esc(c.t)}${c.d ? ' · ' + esc(c.d) : ''}</span>`, `<ul class="wnl">${c.i.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, n === 0 ? 'wnow' : '')).join('')), 'The newest version is on top. Tap a version for what changed.');
}

/* ---------- 4.5: back up and restore everything you'd miss on a new phone ---------- */
const BKEYS = ['prefs', 'jour', 'grp', 'cc', 'co'];
let BKST = '', BKPEND = null;
function backupText() {
  const ls = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (BKEYS.includes(k) || /^learn:/.test(k))) ls[k] = localStorage.getItem(k); }
  return JSON.stringify({ app: 'metroid-weather-backup', ver: VER || nat('version') || '', t: Date.now(), ls, nat: jparse(nat('exportPrefs')) || null });
}
function backupSave() {
  const txt = backupText(), name = `Metroid Weather backup ${ymd(Date.now())}.json`;
  if (window.NativeNet && NativeNet.saveFile) { BKST = 'Choose where to save it…'; NativeNet.saveFile(name, txt); }
  else { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); App.fileDone(true); } catch (e) { App.fileDone(false); } }
}
function backupOpen() {
  if (window.NativeNet && NativeNet.openFile) { NativeNet.openFile(); return; }
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.style.display = 'none';
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => App.restoreFile(String(r.result)); r.readAsText(f); };
  document.body.appendChild(i); i.click(); setTimeout(() => i.remove(), 60000);
}
App.fileDone = ok => { BKST = ok ? `Backup saved ${tm(Date.now())}.` : 'The backup was not saved.'; if (ok) store.set('bkAt', Date.now()); lastHTML = ''; render(); };
App.restoreFile = txt => {
  BKPEND = null;
  if (txt == null) { BKST = ''; lastHTML = ''; render(); return; }
  let o = null; try { o = JSON.parse(txt); } catch (e) {}
  if (!o || o.app !== 'metroid-weather-backup' || !o.ls) BKST = 'That file is not a Metroid Weather backup.';
  else { BKPEND = o; BKST = ''; }
  if (tab !== 'settings' || SSEC !== 'backup') { SSEC = 'backup'; KEEPSSEC = true; go('settings'); KEEPSSEC = false; } else { lastHTML = ''; render(); }
};
function backupApply() {
  const o = BKPEND; if (!o) return;
  for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && (BKEYS.includes(k) || /^learn:/.test(k))) localStorage.removeItem(k); }
  for (const [k, v] of Object.entries(o.ls)) if (BKEYS.includes(k) || /^learn:/.test(k)) { try { localStorage.setItem(k, v); } catch (e) {} }
  localStorage.removeItem('cache'); localStorage.removeItem('seen');
  if (o.nat) nat('importPrefs', JSON.stringify(o.nat));
  BKPEND = null;
  if (window.NativeNet && NativeNet.restart) NativeNet.restart(); else location.reload();
}
function setBackup() {
  const at = store.get('bkAt'), o = BKPEND;
  const what = o ? (() => { let j = []; try { j = JSON.parse(o.ls.jour || '[]') || []; } catch (e) {} const n = Object.keys(o.ls).filter(k => /^learn:/.test(k)).length; let p = {}; try { p = JSON.parse(o.ls.prefs || '{}') || {}; } catch (e) {} return `${p.place ? esc(p.place.n) + ' · ' : ''}${j.length} journal note${j.length === 1 ? '' : 's'} · learning for ${n} location${n === 1 ? '' : 's'}${(p.watch || []).length ? ` · ${p.watch.length} watched place${p.watch.length > 1 ? 's' : ''}` : ''}`; })() : '';
  return spanel('', sbody(`<p class="sm">One file with your settings, location, places you watch, weather journal, storm history and everything the app has learned. Keep it in Google Drive or Downloads, then restore it on this phone or a new one.</p>
    ${o ? `<div class="bkc"><p class="sm"><b>Backup from ${esc(fMD.format(o.t))}, ${esc(tm(o.t))}${o.ver ? ` (version ${esc(o.ver)})` : ''}</b><br>${what}</p><p class="sm c2">Restoring replaces the settings, journal and learning on this phone with the backup's.</p><div class="btns"><button class="btn" data-act="bkgo">Restore now</button><button class="btn" data-act="bkno">Cancel</button></div></div>`
      : `<div class="btns"><button class="btn" data-act="bksave">Save a backup</button><button class="btn" data-act="bkload">Restore from a file</button></div>`}
    ${BKST ? `<p class="sm c1">${esc(BKST)}</p>` : ''}`), at ? `Last backup saved ${fMD.format(at)}, ${tm(at)}.` : 'No backup saved from this phone yet.');
}
function backupAct(a) {
  if (a === 'bksave') { backupSave(); lastHTML = ''; render(); return true; }
  if (a === 'bkload') { backupOpen(); return true; }
  if (a === 'bkgo') { backupApply(); return true; }
  if (a === 'bkno') { BKPEND = null; BKST = ''; lastHTML = ''; render(); return true; }
  return false;
}

function setAbout() {
  return spanel('Metroid Weather', sbody(`<p class="sm">Version ${esc(VER || nat('version') || '—')}. Built from the Blake Command Pack.</p>`) + (DESK ? sgo('Setup checklist', 'Walk through the important settings again', 'go', 'setup') : ''))
    + spanel('Data sources', sbody('<ul class="b sm"><li>U.S. Geological Survey: earthquakes (added by request)</li><li>NOAA National Weather Service: alerts, forecasts, observations, discussions, climate reports</li><li>NOAA Storm Prediction Center: outlooks, mesoscale discussions, watches, storm reports</li><li>NOAA WPC, CPC and SWPC: rainfall, long-range and space weather</li><li>NOAA radar, satellite and lightning (nowCOAST, NCEP)</li><li>NOAA/EPA UV index</li><li>NOAA MRMS radar hail estimates, rain totals, FLASH flash flood products and ProbSevere storm odds; NOAA HRRR model (with lightning, hail size, the cap and precipitation type)</li><li>NOAA National Blend of Models, REFS storm ensemble and RTMA analysis (the answer key the app checks temperatures against); SPC machine-learning guidance from the GEFS ensemble</li><li>NOAA Regional Climate Centers (ACIS): records and normals</li><li>U.S. Drought Monitor via NOAA NCEI/NIDIS; CPC drought outlooks</li><li>NOAA air quality, ozone and smoke forecast guidance (the app works out the AQI with the EPA formula); NOAA Weather Radio station list</li><li>NOAA surface station reports for the temperature and wind map layers</li><li>ECMWF (European model) 15-day ensemble chart and ensemble odds (open data, Wi-Fi only), CC BY 4.0</li><li>Oklahoma Allergy &amp; Asthma Clinic daily pollen and mold count (Oklahoma only)</li><li>U.S. Census Bureau place list for the city and ZIP search (on the phone)</li></ul><p class="sm mute">The Oklahoma Mesonet blocks automated downloads, so it is linked rather than shown until access is granted.</p>'), 'Your location is sent as coordinates to NOAA for forecasts and alerts, and to ECMWF for its chart (the ECMWF ensemble numbers are cut out of whole-globe files on the phone, so your location is not sent for those). Nothing else about you leaves the phone. Astrology is for entertainment and never changes a threat level.');
}
function vSettings() {
  const S = SETS.find(x => x.id === SSEC && x.body);
  if (S) return `<div class="shead"><button class="sback" data-act="sset" data-t="">${ico('ui-chev', 'bk')}Settings</button></div><h1 class="stitle"><i class="sic">${ico(S.ic)}</i>${esc(S.n)}</h1>` + S.body();
  const L = LX();
  const top = `<button class="sloc" data-act="sset" data-t="loc"><i class="sic big">${ico(FOLLOW ? 'ui-target' : 'ui-pin')}</i><span class="stx"><small>${FOLLOW ? 'Current location' : 'City or ZIP'}</small><b>${esc(L ? LNF() : FOLLOW ? 'Finding you…' : 'Pick a location')}</b><small>${PTI() ? `NWS ${esc(PTI().office)} · radar ${esc(PTI().radar || '—')}` : 'Everything follows this one spot'}</small></span>${ico('ui-chev', 'chev')}</button>`;
  const LS = SETS.filter(x => !x.hid), groups = [...new Set(LS.map(x => x.g))].filter(g => g !== 'Your location');
  const row = x => { let sub = ''; try { sub = x.sub(); } catch (e) {} const bad = x.bad && x.bad(); return `<button class="srow" data-act="${x.go ? 'go' : 'sset'}" data-t="${x.go || x.id}"><i class="sic">${ico(x.ic)}</i><span class="stx"><b>${esc(x.n)}</b><small class="${bad ? 'c2' : ''}">${esc(sub)}</small></span>${bad ? '<em class="sdot"></em>' : x.dot && x.dot() ? '<em class="sdot new" aria-label="New"></em>' : ''}${ico('ui-chev', 'chev')}</button>`; };
  return `<h1 class="stitle home">Settings</h1>${top}` + groups.map(g => `<div class="sgrp"><p>${g}</p><div class="slist">${LS.filter(x => x.g === g).map(row).join('')}</div></div>`).join('')  + (VER ? `<p class="ver">Metroid Weather ${esc(VER)}</p>` : '');
}
const jparse = s => { try { return JSON.parse(s || 'null'); } catch (e) { return null; } };
function healthRows() {
  const h = jparse(nat('health')); if (!h) return null;
  const now = Date.now(), stale = h.bg && h.lastCheck && now - h.lastCheck > 50 * 6e4;
  return [
    [h.notif, 'Notifications', h.notif ? 'Allowed' : 'Off: alerts cannot reach you', h.notif ? '' : '<button class="lnk" data-act="oset" data-t="notifications">Turn on</button>'],
    [h.battery, 'Battery', h.battery ? 'Unrestricted: background checks run on time' : 'Optimized: Android may delay background checks', h.battery ? '' : '<button class="lnk" data-act="askbat">Allow unrestricted</button>'],
    [!h.restricted, 'Background use', h.restricted ? 'Restricted by Android: background checks are blocked' : 'Allowed', h.restricted ? '<button class="lnk" data-act="oset" data-t="app">App settings</button>' : ''],
    [h.bg && h.job && !stale, 'Background checks', !h.bg ? 'Off' : !h.job ? 'On, but not scheduled yet' : `About every 15 min · last ${h.lastCheck ? ago(h.lastCheck) : 'not yet'}${stale ? ' (late)' : ''}`, !h.bg ? '<button class="lnk" data-act="bg">Turn on</button>' : ''],
    [h.dnd, 'Tornado alarm through Do Not Disturb', h.dnd ? 'Allowed' : 'Not allowed', h.dnd ? '' : '<button class="lnk" data-act="oset" data-t="tornado">Fix</button>'],
    [h.fullscreen, 'Full-screen alarm', h.fullscreen ? 'Allowed' : 'Not allowed', h.fullscreen ? '' : '<button class="lnk" data-act="oset" data-t="fullscreen">Fix</button>'],
    [!!LX() && (!h.follow || h.loc === 'bg'), 'Location', !LX() ? (h.follow ? 'Current location: not found yet' : 'Not set') : !h.follow ? `City or ZIP: ${esc(LNF())}` : h.loc === 'bg' ? 'Current location, all the time' : h.loc === 'fore' ? 'Current location (closed: where the app last saw you)' : 'Current location: no permission', !LX() ? '<button class="lnk" data-act="go" data-t="loc">Set</button>' : h.follow && h.loc !== 'bg' ? '<button class="lnk" data-act="bgloc">Allow all the time</button>' : ''],
    [true, 'Storm mode', h.storm ? 'On: checking every 1–3 minutes' : 'Off', ''],
    ...(h.snooze ? [[false, 'Alerts snoozed', `Until ${tm(h.snooze)}: watches and advisories are silent`, '<button class="lnk" data-act="snooze" data-t="0">Resume</button>']] : []),
    [true, 'Widget last updated', h.lastWidget ? ago(h.lastWidget) : 'No widget yet', ''],
    [true, 'Lightning and SPC checks', `lightning ${h.ltgAt ? ago(h.ltgAt) : 'not yet'} · SPC ${h.mdAt ? ago(h.mdAt) : 'not yet'}`, ''],
  ];
}
const healthIssues = () => (healthRows() || []).filter(r => !r[0]).length;
function mdHeads() {
  return (ST.md.d || []).filter(m => m.ring && m.ring.length > 2 && (+m.prob >= 40 || /watch likely/i.test(m.conc))).map(m => ({ m, cov: myPlaces().filter(l => inRing([l[3], l[2]], m.ring)).map(l => l[1]) })).filter(x => x.cov.length);
}
function headsUpCard(D) {
  /* Once the watch is out, the notice that it was likely has done its job */
  const w = (D.metro || []).map(p => p.event), H = mdHeads().filter(({ m }) => !(w.includes('Tornado Watch') || (w.includes('Severe Thunderstorm Watch') && !/tornado/i.test(m.conc)))); if (!H.length) return '';
  return `<section class="card heads"><h2>SPC heads-up</h2>${H.map(({ m, cov }) => `<div class="tw"><div class="tr">${pill(2, /tornado/i.test(m.conc) ? 'Tornado watch likely' : 'Watch likely')}${m.prob ? `<span class="hud c2">${esc(m.prob)}%</span>` : ''}<span class="tag">${esc(cov.join(', '))}</span></div><p class="sm">${esc(m.title)}${m.sum ? ': ' + esc(short(m.sum, 220)) : ''}</p>${m.link ? `<a class="lnk" href="${esc(m.link)}">Read the discussion ↗</a>` : ''}</div>`).join('')}<p class="mute sm">SPC posts these before issuing a watch. Get your plan ready now.</p></section>`;
}

/* ---------- Stations and discussions (More) ---------- */
function secStations(D) {
  const rows = obsRows();
  let h = '';
  if (rows.length) {
    const warm = rows.reduce((a, b) => (b.T > a.T ? b : a)), cool = rows.reduce((a, b) => (b.T < a.T ? b : a));
    h += card('Nearby stations', `<p class="mute sm">NWS/FAA stations nearest ${esc(LNF())}, closest first. Refreshes every 5 minutes.</p><div class="kv">${kv('Spread', dTc(warm.T - cool.T) + (isC() ? '°C' : '°F'))}${kv('Warmest', esc(warm.n) + ' ' + dg(warm.T))}${kv('Coolest', esc(cool.n) + ' ' + dg(cool.T))}${kv('Peak wind', spU(D.gNow))}${kv('Lowest RH', fx(D.rhMin, 0, '%'))}</div>${stCards(rows, true)}`, '', 's-stn');
  } else h += card('Nearby stations', stat('obs'), '', 's-stn');
  if (STATE() === 'OK') h += card('Oklahoma Mesonet', `<p class="sm">The Mesonet's 120 stations update every 5 minutes on its official site.</p><p class="sm mute">Mesonet data are copyrighted, and its servers block automated downloads. This app links to the Mesonet instead of copying its data. To add Mesonet readings here, request access at datarequest@mesonet.org (data fees are waived for individuals in Oklahoma).</p><a class="btn" href="https://www.mesonet.org/">Open Oklahoma Mesonet ↗</a>`, '', 's-mesonet');
  return h;
}
function secMDs() {
  const mds = ST.md.d || [];
  return card('SPC mesoscale discussions', ST.md.d ? (mds.length ? mds.map(x => det('md' + x.title, `${x.ok ? pill(x.metro ? 3 : 2, x.metro ? 'HERE' : 'NEAR') : pill(0, 'US')} ${esc(x.title)}`, `<p class="sm"><b>Areas:</b> ${esc(x.area)}</p><p class="sm"><b>Concerning:</b> ${esc(x.conc)}${x.prob ? ` · watch odds ${esc(x.prob)}%` : ''}</p><p class="sm">${esc(x.sum)}</p><a class="btn" href="${esc(x.link)}">Open on SPC ↗</a>`)).join('') : '<p>No active mesoscale discussions.</p>') : stat('md'), mds.length ? `<span class="n">${mds.length}</span>` : '', 's-mds');
}
function secDisc(D) {
  const afd = ST.afd.d && ST.afd.d[0], km = afd ? keyMsgs(afd.text) : [];
  const first = !km.length && afd ? ((/\.(?:SHORT TERM|DISCUSSION|SYNOPSIS)[^.]*\.\.\.([\s\S]*?)(?:&&|\n\.[A-Z])/.exec(afd.text) || [])[1] || '').replace(/\s+/g, ' ').trim().split(/(?<=\.)\s+/).slice(0, 2).join(' ') : '';
  const kp = km.length || first ? card('Key points from NWS ' + esc(OFFICE()), km.length ? `<ul class="b sm">${km.slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="sm">${esc(first)}</p>`, '', 's-keyp') : '';
  return kp + `<div class="mdisc">${vEuro(D)}</div>`;
}

/* ---------- Models ---------- */
function vEuro() {
  const AFDN = `NWS ${OFFICE()} discussion`, prods = [...(ST.afd.d || []).map(p => Object.assign({ src: AFDN }, p)), ...(ST.wpc.d || []), ...(ST.cpc.d ? [{ src: 'CPC 6–10/8–14 day', t: null, id: 'cpc', text: ST.cpc.d.paras.join('\n\n') }] : [])];
  if (!prods.length) return card('European model watch', stat('afd'));
  const seen = new Set(), SS = [];
  prods.forEach((p, pi) => sents(p.text.replace(/&&|\$\$/g, ' ')).forEach(s => { const k = s.toLowerCase(); if (s.length < 25 || seen.has(k)) return; seen.add(k); SS.push({ s, src: p.src, t: p.t, latest: p.src !== AFDN || pi === 0 }); }));
  const counts = MODELS.map(([n, re]) => [n, SS.filter(x => re.test(x.s)).length]), mx = Math.max(1, ...counts.map(c => c[1]));
  // Each sentence shows once: Euro-vs-GFS lines in their own card, other Euro lines above, CPC blend lines only if not already shown
  const both = SS.filter(x => MODELS[0][1].test(x.s) && /\b(GFS|GEFS)\b/.test(x.s)), ec = SS.filter(x => MODELS[0][1].test(x.s) && !both.includes(x)), shown = new Set([...ec.slice(0, 12), ...both.slice(0, 6)].map(x => x.s.toLowerCase().trim()));
  const mk = s => esc(s).replace(ECRE, m => `<mark>${m}</mark>`);
  const q = x => `<div class="q"><p>${mk(x.s)}</p><span class="mute sm">${esc(x.src)}${x.t ? ' · ' + dt(x.t) : ''}</span></div>`;
  const epd = (ST.wpc.d || []).find(p => p.src === 'WPC Extended'), ga = epd && /\.\.\.Pattern Overview and Guidance\/Predictability Assessment\.\.\.([\s\S]*?)\n\s*\.\.\./.exec(epd.text);
  const cpc = ST.cpc.d, blend = cpc ? [...new Set([cpc.d6.blend, cpc.d8.blend, sentences(cpc.d6.syn)[0], sentences(cpc.d8.syn)[0]].filter(Boolean))].filter(x => !shown.has(x.toLowerCase().trim())) : [];
  const afdN = (ST.afd.d || []).length;
  let h = `<section class="card"><h2>European model watch</h2><p class="sm">What NOAA forecasters say about the ECMWF (European) model and how it compares with other guidance. Scanned ${prods.length} discussions: ${afdN} from NWS ${esc(OFFICE())}, plus WPC and CPC.</p>
  <div class="bars">${counts.map(([n, c]) => `<div class="bar${n === 'ECMWF' ? ' ec' : ''}"><span>${n}</span><span class="bt"><i style="width:${(c / mx * 100).toFixed(0)}%"></i></span><b class="hud">${c}</b></div>`).join('')}</div><p class="mute sm">Count of sentences that mention each model family.</p></section>`;
  h += card('ECMWF lines', ec.length ? ec.slice(0, 12).map(q).join('') : `<p class="empty">${both.length ? 'Every ECMWF mention compares it with the GFS; see below.' : `No ECMWF references in the latest ${prods.length} NOAA discussions. Forecasters usually name the Euro when it diverges from other guidance.`}</p>`, `<span class="n">${ec.length + both.length}</span>`);
  if (both.length) h += card('Euro vs GFS', both.slice(0, 6).map(q).join(''));
  if (ga) h += card('WPC guidance & predictability', `<p class="sm">${mk(ga[1].replace(/\s+/g, ' ').trim())}</p><p class="mute sm">WPC Extended Forecast Discussion · ${dt(epd.t)}</p>`);
  if (blend.length) h += card('CPC ensemble blend', blend.map(s => `<p class="sm">${mk(s)}</p>`).join('') + `<p class="mute sm">CPC 6–10/8–14 day discussion${cpc.issued ? ' · ' + esc(cpc.issued) : ''}</p>`);
  h += card('Full discussions', prods.map((p, i) => det('p' + (p.id || i), `${esc(p.src)} <span class="mute sm">${p.t ? dt(p.t) : ''}</span>`, `<pre>${mk(p.text)}</pre>`)).join(''));
  return h;
}

/* ---------- 4.4: alert settings at a glance (the full controls are in Settings) ---------- */
function alertSetCard() {
  const bg = nat('bgEnabled'); if (bg === null) return '';
  const u = nat('stormUntil'), on = u > Date.now(), hp = HZP(), sn = nat('snoozeUntil');
  const row = (t, x, b) => `<div class="asrow"><span><b>${t}</b><small>${x}</small></span>${b}</div>`;
  return card('Quick controls', (DESK ? '' : row('Storm mode', on ? `On until ${tm(u)}${hp.stormAuto ? ' (started by itself)' : ''}` : hp.autoStorm ? 'Off · starts by itself for watches and warnings here' : 'Off', on ? '<button class="chip" data-act="storm" data-t="0">Turn off</button>' : '<button class="chip" data-act="storm" data-t="6">On for 6 h</button>'))
    + row('Notifications', !bg ? 'Background checks are off' : sn > Date.now() ? `Snoozed until ${tm(sn)}` : DESK ? 'On · checks every 1½ min' : 'On · checks about every 15 min', sn > Date.now() ? '<button class="chip" data-act="snooze" data-t="0">Resume</button>' : bg ? '<button class="chip" data-act="snooze" data-t="60">Snooze 1 h</button>' : '<button class="chip" data-act="bg">Turn on</button>')
    , `<button class="icb" data-act="go" data-t="settings" aria-label="All alert settings">${ico('ui-gear')}</button>`, 's-aset', null);
}
let lastSnap = '';
function pushWidget(D) {
  if (!window.NativeNet || !ready()) return;
  const o = stationObs().find(x => val(x.temperature) != null), fp = ((ST.fcst.d && ST.fcst.d.properties.periods) || [])[0];
  const ps = (ST.fcst.d && ST.fcst.d.properties.periods) || [], days = [];
  for (const p of ps) { if (days.length >= 6) break; if (p.isDaytime) days.push({ n: /Today|This/.test(p.name) ? 'Today' : p.name.slice(0, 3), hi: p.temperature, sf: p.shortForecast }); else if (days.length && days[days.length - 1].lo == null && days[days.length - 1].hi != null) days[days.length - 1].lo = p.temperature; else days.push({ n: 'Tonight', lo: p.temperature, sf: p.shortForecast }); }
  const hp = ((ST.hourly.d && ST.hourly.d.properties.periods) || []).filter(p => Date.parse(p.startTime) >= Date.now() - 36e5).slice(0, 24).map(p => ({ t: Date.parse(p.startTime), T: p.temperature, pop: (p.probabilityOfPrecipitation && p.probabilityOfPrecipitation.value) || 0, sf: p.shortForecast, d: p.isDaytime }));
  const fl = o ? (val(o.heatIndex) != null ? val(o.heatIndex) : val(o.windChill) != null ? val(o.windChill) : null) : null, ws = o && val(o.windSpeed) != null ? kmh(val(o.windSpeed)) : null;
  const snap = { loc: LNF(), T: o ? dg(c2f(val(o.temperature))) : '--°', Tf: o ? c2f(val(o.temperature)) : undefined, feels: fl != null ? c2f(fl) : undefined, wind: ws != null ? ws : undefined, wdir: o && val(o.windDirection) != null ? Math.round(val(o.windDirection)) : undefined, gust: o && val(o.windGust) != null ? kmh(val(o.windGust)) : undefined, hours: hp, days, sky: (o && o.textDescription) || '', fc: fp ? `${fp.name}: ${fp.isDaytime ? 'high' : 'low'} ${dg(fp.temperature)}, ${fp.shortForecast}` : '', lv: D.now, head: D.head, alerts: D.metro.slice(0, 3).map(p => p.event) };
  const s = JSON.stringify(snap); if (s === lastSnap) return; lastSnap = s;
  nat('setWidget', JSON.stringify(Object.assign(snap, { at: Date.now() })));
}

/* ---------- Alerts ---------- */
function alertBody(p) { return `${p.headline ? `<p class="sm"><b>${esc(p.headline)}</b></p>` : ''}<div class="kv">${kv('Onset', dt(p.onset || p.effective))}${kv('Ends', dt(p.ends || p.expires))}${kv('Severity', esc(p.severity))}${kv('Certainty', esc(p.certainty))}</div><p class="sm mute">${esc(p.areaDesc)} · ${esc(p.senderName)}</p><pre>${esc(p.description || '')}</pre>${p.instruction ? `<h3>What to do</h3><pre>${esc(p.instruction)}</pre>` : ''}`; }
const leftTx = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.round(m % 1440 / 60)} h` : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const oneLine = t => sents(String(t || '').replace(/([^\n])\n(?!\n)/g, '$1 '))[0] || '';
function alertWhat(p) {
  const d = p.description || '', g = re => ((re.exec(d) || [])[1] || '').replace(/\s+/g, ' ').trim();
  return g(/\*\s*WHAT\.\.\.([\s\S]*?)(?=\n\s*\n|\n\s*\*|$)/) || g(/HAZARD\.\.\.([\s\S]*?)(?=\n\s*\n|\n\s*[A-Z]+\.\.\.|$)/);
}
function alertCard(p, x) {
  const now = Date.now(), st = Date.parse(p.onset || p.effective || p.sent), en = Date.parse(p.ends || p.expires), rem = en > st ? Math.min(1, Math.max(0, (en - now) / (en - Math.min(st, now)))) : 1;
  const what = alertWhat(p), ins = oneLine(p.instruction);
  return `<section class="card al acard" style="border-color:var(--l${p.lv})"><div class="ah">${pill(p.lv, LVN[p.lv])}<div class="ev">${esc(p.event)}${p.messageType === 'Update' ? `<small>Updated ${tm(p.sent)}</small>` : ''}</div>${(SHR['a' + p.id] = () => [p.event, `${p.event} for ${p.cov.length ? p.cov.join(', ') : LNF()} until ${dt(en)}. ${p.headline || ''}${what ? ' ' + short(what, 300) : ''} (NWS, via Metroid Weather)`], shareBtn('a' + p.id, 'Share this alert'))}</div>
  <dl class="aw">${what ? `<dt>What</dt><dd>${esc(short(what, 220))}</dd>` : ''}<dt>Where</dt><dd>${p.cov.length ? `<span class="tag${p.lv >= 3 ? ' hot' : ''}">${esc(p.cov.join(', '))}</span> ` : ''}<span class="sm mute">${esc(short(p.areaDesc, 140))}</span></dd>
  <dt>Until</dt><dd><b>${dt(en)}</b> · ${st > now ? `starts ${dt(st)}` : `${leftTx(en - now)} left`}<div class="tbar" role="img" aria-label="${Math.round(rem * 100)}% of the time remaining"><i style="width:${(rem * 100).toFixed(1)}%;background:var(--l${p.lv})"></i></div></dd></dl>
  ${x ? trackEta(x.tr) : ''}${hz(p)}${x && x.tr ? TRKNOTE : ''}${ins ? `<p class="ains">${esc(short(ins, 260))}</p>` : ''}${watchBox(p)}${det('d' + p.id, 'Full NWS text', alertBody(p))}</section>`;
}
function vAlerts(D) {
  const m = D.metro, top = m.length ? Math.max(...m.map(p => p.lv)) : 0;
  const hi = healthIssues();
  const tw = trackList(D), far = tw.filter(x => !m.includes(x.p));
  let h = (hi ? `<section class="card nudge"><p class="sm"><b class="c2">${hi} setting${hi > 1 ? 's' : ''} could delay or block alerts.</b></p><button class="btn" data-act="health">Check system health</button></section>` : '') + card(`Alerts for ${esc(LNF())}`, `${m.length ? `<p class="alsum"><b>${m.length} active</b>, highest level ${pill(top)}</p>` : ST.alerts.d ? '<p class="alsum"><b>No active NWS alerts</b></p>' : ''}<p class="sm mute">${ST.alerts.at ? `Checked ${tm(ST.alerts.at)}.` : 'Not checked yet.'}</p><p class="mute sm">Only alerts that cover this exact spot (${FOLLOW ? 'your current location' : 'your city or ZIP'}). Checks NWS every 60 seconds while open. <button class="lnk" data-act="go" data-t="loc">Change location</button></p>${ST.alerts.err || !ST.alerts.d ? stat('alerts') : ''}`, '', 's-alsum', null);
  h += m.map(p => alertCard(p, tw.find(x => x.p === p))).join('');
  if (far.length) h += trackerCard(Object.assign({}, D, { al: far.map(x => x.p) }));
  h += (xOn('places') ? safe(placesCard, D) : '') + (xOn('aset') ? alertSetCard() : '');
  return h;
}

/* ---------- 2.3: one alert per event (native), sun and UV, velocity, look and units, cities, setup ---------- */
/* Alerts go to the app's native side, which keeps one notification per NWS event (shared with the background job). */
const SLIMP = ['VTEC', 'eventMotionDescription', 'maxHailSize', 'maxWindGust', 'tornadoDetection', 'tornadoDamageThreat', 'thunderstormDamageThreat', 'flashFloodDamageThreat'];
function slimAlert(f) {
  const p = f.properties || {}, x = p.parameters || {}, par = {};
  SLIMP.forEach(k => { if (x[k]) par[k] = x[k]; });
  return { geometry: f.geometry || null, properties: { id: p.id, event: p.event, status: p.status, messageType: p.messageType, sent: p.sent, ends: p.ends, expires: p.expires, headline: p.headline || '', areaDesc: short(p.areaDesc, 300), geocode: { SAME: (p.geocode || {}).SAME || [] }, references: (p.references || []).map(r => ({ identifier: r.identifier, sent: r.sent })), description: /PARTICULARLY DANGEROUS SITUATION/i.test(p.description || '') ? 'PARTICULARLY DANGEROUS SITUATION' : '', parameters: par } };
}
function evKey(p) {
  let fb = null;
  for (const v of [].concat((p.parameters || {}).VTEC || [])) { const m = /\/[OTEX]\.([A-Z]{3})\.([A-Z]{4})\.([A-Z]{2})\.([A-Z])\.(\d{4})\./.exec(v); if (!m) continue; const k = [m[2], m[3], m[4], m[5]].join('.'); if (!/UPG|CAN|EXP/.test(m[1])) return k; fb = fb || k; }
  if (fb) return fb;
  const r = (p.references || []).slice().sort((a, b) => String(a.sent).localeCompare(String(b.sent)))[0];
  return r && r.identifier ? r.identifier : p.id;
}
function showBanner(list) {
  if (!list || !list.length) return;
  const top = list.slice().sort((a, b) => b.lv - a.lv)[0], b = $('#banner');
  const what = top.why === 'up' ? `Upgraded: ${top.event}` : top.why === 'me' ? `${top.event} now covers you` : top.why === 'more' ? `${top.event} now covers more of your places` : top.event;
  b.textContent = `⚠ ${what}${list.length > 1 ? ` (+${list.length - 1} more)` : ''}: tap for details`;
  b.style.background = `var(--l${top.lv})`; b.classList.add('on'); fxDecoPos(); { const sl = $('#mapslot'); if (sl && MAP) { mFit(sl); mStrip(D_last); MAP.invalidateSize(false); } }
}
App.notified = list => { try { showBanner(list); } catch (e) {} };
/* Browser preview only (no Android side): same one-per-event rule, banner only. */
const EVS = store.get('evs');
function jsEvents(m) {
  const first = !EVS, S = EVS || {}, out = [], now = Date.now();
  m.forEach(p => {
    const k = evKey(p), s = S[k], cov = p.cov.filter(n => !/^You/.test(n)); let why = null;
    if (!s) why = 'new'; else if (p.lv > s.lv) why = 'up'; else if (p.mine && !s.me) why = 'me'; else if (cov.some(n => !s.cov.includes(n))) why = 'more';
    S[k] = { lv: Math.max(p.lv, s ? s.lv : 0), cov: [...new Set([...(s ? s.cov : []), ...cov])], me: !!((s && s.me) || p.mine), t: now };
    if (why && !first && p.cov.length) out.push({ key: k, event: p.event, lv: p.lv, why });
  });
  Object.keys(S).forEach(k => { if (now - S[k].t > 3 * 36e5) delete S[k]; });
  store.set('evs', S); return out;
}

/* Sunrise and sunset (standard solar equations, about a minute accurate) */
function sunTimes(y, mo, d, lat, lon) {
  const r = Math.PI / 180, n = Math.ceil(Date.UTC(y, mo - 1, d, 0) / 864e5 + 2440587.5 - 2451545 + 0.0008), Js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Js) % 360, C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const lam = (M + C + 180 + 102.9372) % 360, Jt = 2451545 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * lam * r);
  const dec = Math.asin(Math.sin(lam * r) * Math.sin(23.4397 * r)), cw = (Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(dec)) / (Math.cos(lat * r) * Math.cos(dec));
  if (cw < -1 || cw > 1) return null;
  const w = Math.acos(cw) / r / 360, ms = J => (J - 2440587.5) * 864e5;
  return { rise: ms(Jt - w), set: ms(Jt + w), noon: ms(Jt) };
}
const ymdIn = (t, tz) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t)), g = k => +p.find(x => x.type === k).value; return [g('year'), g('month'), g('day')]; };
const hrTxt = h => U().h24 ? String(h).padStart(2, '0') + ':00' : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const tmIn = (t, tz) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz, hour: 'numeric', minute: '2-digit' }, U().h24 ? { hourCycle: 'h23' } : { hour12: true })).format(new Date(t));
/* NOAA/EPA UV index forecast (CPC bulletin): 58 cities, valid at solar noon */
const UVC = { 'ALBUQUERQUE|NM': [35.08, -106.65], 'ANCHORAGE|AK': [61.22, -149.9], 'ATLANTIC CITY|NJ': [39.36, -74.42], 'ATLANTA|GA': [33.75, -84.39], 'BALTIMORE|MD': [39.29, -76.61], 'BILLINGS|MT': [45.78, -108.5], 'BISMARCK|ND': [46.81, -100.78], 'BOISE|ID': [43.62, -116.2], 'BOSTON|MA': [42.36, -71.06], 'BUFFALO|NY': [42.89, -78.88], 'BURLINGTON|VT': [44.48, -73.21], 'CHARLESTON|WV': [38.35, -81.63], 'CHARLESTON|SC': [32.78, -79.93], 'CHEYENNE|WY': [41.14, -104.82], 'CHICAGO|IL': [41.88, -87.63], 'CLEVELAND|OH': [41.5, -81.69], 'CONCORD|NH': [43.21, -71.54], 'DALLAS|TX': [32.78, -96.8], 'DENVER|CO': [39.74, -104.99], 'DES MOINES|IA': [41.59, -93.62], 'DETROIT|MI': [42.33, -83.05], 'DOVER|DE': [39.16, -75.52], 'HARTFORD|CT': [41.76, -72.67], 'HONOLULU|HI': [21.31, -157.86], 'HOUSTON|TX': [29.76, -95.37], 'INDIANAPOLIS|IN': [39.77, -86.16], 'JACKSON|MS': [32.3, -90.18], 'JACKSONVILLE|FL': [30.33, -81.66], 'LAS VEGAS|NV': [36.17, -115.14], 'LITTLE ROCK|AR': [34.75, -92.29], 'LOS ANGELES|CA': [34.05, -118.24], 'LOUISVILLE|KY': [38.25, -85.76], 'MEMPHIS|TN': [35.15, -90.05], 'MIAMI|FL': [25.76, -80.19], 'MILWAUKEE|WI': [43.04, -87.91], 'MINNEAPOLIS|MN': [44.98, -93.27], 'MOBILE|AL': [30.69, -88.04], 'NEW ORLEANS|LA': [29.95, -90.07], 'NEW YORK|NY': [40.71, -74.01], 'NORFOLK|VA': [36.85, -76.29], 'OKLAHOMA CITY|OK': [35.47, -97.52], 'OMAHA|NE': [41.26, -95.93], 'PHILADELPHIA|PA': [39.95, -75.17], 'PHOENIX|AZ': [33.45, -112.07], 'PITTSBURGH|PA': [40.44, -79.99], 'PORTLAND|ME': [43.66, -70.26], 'PORTLAND|OR': [45.52, -122.68], 'PROVIDENCE|RI': [41.82, -71.41], 'RALEIGH|NC': [35.78, -78.64], 'SALT LAKE CITY|UT': [40.76, -111.89], 'SAN FRANCISCO|CA': [37.77, -122.42], 'SAN JUAN|PR': [18.47, -66.11], 'SEATTLE|WA': [47.61, -122.33], 'SIOUX FALLS|SD': [43.54, -96.73], 'ST. LOUIS|MO': [38.63, -90.2], 'TAMPA|FL': [27.95, -82.46], 'WASHINGTON|DC': [38.9, -77.04], 'WICHITA|KS': [37.69, -97.34] };
const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
function parseUV(t) {
  const v = /VALID ([A-Z]{3}) (\d+) (\d{4})/.exec(t); if (!v) throw new Error('UV bulletin format changed');
  const i = t.indexOf('\n', t.indexOf('CITY ')), rows = [];
  for (const m of t.slice(i).matchAll(/([A-Z][A-Z. ]*?[A-Z.])\s{2,}([A-Z]{2})\s+(\d{1,2})\b/g)) { const c = UVC[m[1] + '|' + m[2]]; if (c) rows.push({ c: m[1], st: m[2], uv: +m[3], lat: c[0], lon: c[1] }); }
  if (!rows.length) throw new Error('UV bulletin empty');
  return { valid: [+v[3], MON[v[1]], +v[2]], rows };
}
function uvAt(lat, lon) {
  const u = ST.uv && ST.uv.d; if (!u) return null;
  let b = null, bd = 1e9; u.rows.forEach(r => { const d = miles(lat, lon, r.lat, r.lon); if (d < bd) { bd = d; b = r; } });
  return b && bd <= 300 ? Object.assign({ d: bd, valid: u.valid }, b) : null;
}
const uvCat = v => v >= 11 ? ['Extreme', 4] : v >= 8 ? ['Very high', 3] : v >= 6 ? ['High', 2] : v >= 3 ? ['Moderate', 1] : ['Low', 0];
const cap1 = s => String(s).toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
/* ---------- sun and moon positions (low precision, after SunCalc) for golden/blue hour, moonrise and the UV curve ---------- */
const AR = Math.PI / 180, AOB = AR * 23.4397, jd2k = t => t / 864e5 - 0.5 + 2440588 - 2451545;
const raOf = (l, b) => Math.atan2(Math.sin(l) * Math.cos(AOB) - Math.tan(b) * Math.sin(AOB), Math.cos(l));
const decOf = (l, b) => Math.asin(Math.sin(b) * Math.cos(AOB) + Math.cos(b) * Math.sin(AOB) * Math.sin(l));
const altOf = (H, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const sidT = (d, lw) => AR * (280.16 + 360.9856235 * d) - lw;
function sunAlt(t, lat, lon) { const d = jd2k(t), M = AR * (357.5291 + 0.98560028 * d), C = AR * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)), Lg = M + C + AR * 102.9372 + Math.PI; return altOf(sidT(d, -lon * AR) - raOf(Lg, 0), lat * AR, decOf(Lg, 0)) / AR; }
function moonAlt(t, lat, lon) { const d = jd2k(t), Lm = AR * (218.316 + 13.176396 * d), M = AR * (134.963 + 13.064993 * d), F = AR * (93.272 + 13.22935 * d), l = Lm + AR * 6.289 * Math.sin(M), b = AR * 5.128 * Math.sin(F); return altOf(sidT(d, -lon * AR) - raOf(l, b), lat * AR, decOf(l, b)) / AR; }
/* Times in [t0, t1] where f crosses v, refined by bisection: [{t, up}] */
function crossings(f, t0, t1, v, step = 6e5) {
  const out = []; let a = t0, fa = f(a) - v;
  for (let b = t0 + step; b <= t1; b += step) {
    const fb = f(b) - v;
    if ((fa < 0) !== (fb < 0)) { let lo = a, hi = b, fl = fa; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2, fm = f(m) - v; if ((fm < 0) === (fl < 0)) { lo = m; fl = fm; } else hi = m; } out.push({ t: Math.round((lo + hi) / 2), up: fb > fa }); }
    a = b; fa = fb;
  }
  return out;
}
/* Midnight at the location (in its own time zone) for the day that contains t */
const tzOff = (t, tz) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(t)), g = k => +p.find(x => x.type === k).value; return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')) - Math.floor(t / 6e4) * 6e4; };
const midIn = (t, tz) => { const [y, m, d] = ymdIn(t, tz), u = Date.UTC(y, m - 1, d); return u - tzOff(u, tz); };
/* Everything the sun card needs for one local day */
function sunDay(t, lat, lon, tz) {
  const t0 = midIn(t, tz), t1 = t0 + 864e5, f = x => sunAlt(x, lat, lon), [y, m, d] = ymdIn(t0 + 12 * 36e5, tz), st = sunTimes(y, m, d, lat, lon);
  const at = (v, up) => (crossings(f, t0, t1, v).find(c => c.up === up) || {}).t;
  const noon = st ? (st.rise + st.set) / 2 : t0 + 12 * 36e5;
  return { t0, st, noon, top: f(noon), gm: [at(-4, true), at(6, true)], ge: [at(6, false), at(-4, false)], bm: [at(-6, true), at(-4, true)], be: [at(-4, false), at(-6, false)] };
}
/* UV through the day from the CPC noon forecast: clear-sky UV scales with the sun's height (about sin(elevation)^2.4). */
const uvCurve = (peak, top, lat, lon) => t => { const a = sunAlt(t, lat, lon); return a <= 0 || top <= 0 ? 0 : peak * Math.pow(Math.sin(a * AR) / Math.sin(top * AR), 2.4); };
function secSun() {
  const L = LX(); if (!L) return card('Sun, moon and UV', stat('fcst'), '', 's-sun');
  const tz = TZ, now = Date.now(), D0 = sunDay(now, L.lat, L.lon, tz), past = D0.st && now > D0.st.set, D1 = sunDay(now + 864e5, L.lat, L.lon, tz), Dy = sunDay(now - 864e5, L.lat, L.lon, tz);
  const t = x => x ? tmIn(x, tz) : '—', rng = (a, b) => a && b ? `${t(a)}–${t(b)}` : '—', len = d => d.st ? d.st.set - d.st.rise : null;
  const ln = len(D0), dl = ln != null && len(Dy) != null ? Math.round((ln - len(Dy)) / 6e4) : null;
  const rows = [];
  if (D0.st) {
    rows.push(kv('Sunrise', past ? `${t(D1.st && D1.st.rise)} <small>tomorrow</small>` : t(D0.st.rise)), kv('Sunset', t(D0.st.set)));
    rows.push(kv('Daylight', `${Math.floor(ln / 36e5)} h ${Math.round(ln % 36e5 / 6e4)} min${dl ? ` <small>${dl > 0 ? '+' : '−'}${Math.abs(dl)} min</small>` : ''}`));
    const G = past ? D1 : D0;
    rows.push(kv('Golden hour', `${rng(...G.gm)} · ${rng(...G.ge)}`), kv('Blue hour', `${rng(...G.bm)} · ${rng(...G.be)}`));
  } else rows.push(kv('Sun', D0.top > 0 ? 'Up all day' : 'Down all day'));
  // UV: CPC peak for the nearest bulletin city, spread over the day by sun height
  const u = uvAt(L.lat, L.lon); let uvh = '';
  if (u) {
    const [Y, M, Dd] = u.valid, td = ymdIn(now, tz), tm1 = ymdIn(now + 864e5, tz), forDay = td[0] === Y && td[1] === M && td[2] === Dd ? D0 : tm1[0] === Y && tm1[1] === M && tm1[2] === Dd ? D1 : null;
    if (forDay) {
      const f = uvCurve(u.uv, forDay.top, L.lat, L.lon), [nm, lv] = uvCat(u.uv), w3 = crossings(f, forDay.t0, forDay.t0 + 864e5, 2.5), w6 = crossings(f, forDay.t0, forDay.t0 + 864e5, 5.5);
      const win = w => w.length >= 2 ? `${t(w[0].t)}–${t(w[w.length - 1].t)}` : '';
      rows.push(kv(forDay === D0 ? 'UV peak today' : 'UV peak tomorrow', `<span class="c${Math.min(3, lv)}">${u.uv} ${nm}</span>`));
      if (forDay === D0 && D0.st && now > D0.st.rise && now < D0.st.set) rows.push(kv('UV now (est.)', String(Math.round(f(now)))));
      rows.push(kv('Sunscreen', u.uv < 3 ? 'Not needed' : `${win(w3)}${u.uv >= 6 && w6.length >= 2 ? ` <small>UV 6+ ${win(w6)}</small>` : ''}`));
      uvh = `<p class="mute sm">UV is NOAA/EPA's forecast for solar noon at ${esc(cap1(u.c))}${u.d > 25 ? ` (${u.d} mi away)` : ''}; times on either side follow the sun's height for a clear sky, so clouds lower them.</p>`;
    }
  }
  // Moon: phase, rise and set today, next phases
  const m = moonNow(), fm = x => moonAlt(x, L.lat, L.lon), mc = crossings(fm, D0.t0, D0.t0 + 864e5, 0.125), mr = mc.find(c => c.up), ms = mc.find(c => !c.up);
  const ph = skyEvents().filter(e => e.moon).slice(0, 3);
  rows.push(kv('Moon', `${esc(m.name)}, ${m.ill}% lit`), kv('Moonrise / set', `${mr ? t(mr.t) : 'none'} / ${ms ? t(ms.t) : 'none'}`), kv('Next phases', ph.map(p => `${p.n.replace(' Moon', '')} ${md(p.p)}`).join(' · ') || '—'));
  return card('Sun, moon and UV', `<div class="kv">${rows.join('')}</div>${uvh}<p class="mute sm">Times for ${esc(LNF())}. Golden hour runs from 4° below to 6° above the horizon, blue hour from 6° to 4° below.</p>`, '', 's-sun', rows.slice(0, 2).map(r => r.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).concat(rows.filter(r => /UV peak/.test(r)).map(r => r.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())).join(' · '));
}

/* Radial velocity from the nearest NWS radar (NCEP RIDGE II GeoServer) */
const NEXRAD = [['KTLX', 35.333, -97.278], ['KVNX', 36.741, -98.128], ['KINX', 36.175, -95.564], ['KFDR', 34.362, -98.977], ['KSRX', 35.29, -94.362], ['KAMA', 35.233, -101.709], ['KDYX', 32.538, -99.254], ['KFWS', 32.573, -97.303], ['KICT', 37.654, -97.443]];
let VSITE = 'KTLX';
const nearRadar = (la, lo) => NEXRAD.reduce((b, r) => miles(la, lo, r[1], r[2]) < miles(la, lo, b[1], b[2]) ? r : b)[0];
function velLayer() {
  VSITE = RSITE(); const s = VSITE.toLowerCase();
  return L.tileLayer.wms(`https://opengeo.ncep.noaa.gov/geoserver/${s}/ows`, { layers: s + '_sr_bvel', format: 'image/png', transparent: true, version: '1.3.0', pane: 'pvel', opacity: 0.85, _t: Math.floor(radT / 6e4) });
}

/* Look and units */
/* 5.3: color themes for the seasons and holidays. d and l: a tint for the page and an accent for things you can tap, in dark and light.
   r: the ribbon under the top bar. Warning colors never change, and tests/phone.py checks that every theme stays readable and that no
   accent can be mistaken for a warning color. The map keeps its own colors, where blue means real and orange means forecast. */
const THM = {
  classic: { n: 'Classic', d: ['#1d6f8f', '#5cc9ea'], l: ['#00799a', '#006a86'] },
  winter: { n: 'Winter', d: ['#3a62b0', '#9cc4ff'], l: ['#3b6fc0', '#2459a6'], r: ['#cfe4ff', '#7fb0f5', '#3b6fc0'] },
  spring: { n: 'Spring', d: ['#4c8a45', '#b3dd95'], l: ['#5a9a3c', '#356c20'], r: ['#f4a6c8', '#ffe08a', '#8fcf7a'] },
  summer: { n: 'Summer', d: ['#0c7f8c', '#5ddcd2'], l: ['#0a93a0', '#006c73'], r: ['#ffd45e', '#ff9e5e', '#35c2c9'] },
  autumn: { n: 'Autumn', d: ['#96501f', '#ecbf9c'], l: ['#b0652a', '#6e4634'], r: ['#f0b34a', '#d9742f', '#8f3b24'] },
  newyear: { n: 'New Year', d: ['#3d43a8', '#e9d9ac'], l: ['#4a4fae', '#38488c'], r: ['#ecd08a', '#b8c0ff', '#ecd08a'] },
  valentine: { n: "Valentine's", d: ['#a8326a', '#ffb3cd'], l: ['#cc3f7c', '#a3285f'], r: ['#ffb3cd', '#e0447f', '#ffb3cd'] },
  stpat: { n: "St. Patrick's", d: ['#0c8240', '#74e3a0'], l: ['#128f45', '#0b6b32'], r: ['#12a150', '#f5d67a', '#12a150'] },
  easter: { n: 'Easter', d: ['#6d5cb8', '#cdbdff'], l: ['#8f7cd8', '#2d6d68'], r: ['#c9b6ff', '#ffe9a8', '#a8e6cf', '#ffc2dc'] },
  usa: { n: 'Stars and Stripes', d: ['#1f4fa6', '#a9c7ff'], l: ['#2a5cb4', '#1f4a94'], r: ['#c8323c', '#ffffff', '#2a5cb4'] },
  halloween: { n: 'Halloween', d: ['#5b318f', '#c4bbe6'], l: ['#6d47a0', '#4c4270'], r: ['#ff8a1f', '#2a1838', '#8a4fd0'] },
  thanks: { n: 'Thanksgiving', d: ['#8a4630', '#e8cda4'], l: ['#a4602e', '#5f3d33'], r: ['#b5482c', '#e3a63c', '#6f7a2c'] },
  xmas: { n: 'Christmas', d: ['#1c7a48', '#93dfb2'], l: ['#1f8650', '#12663c'], r: ['#c8323c', '#f7ead0', '#1f8650'] },
  gray: { n: 'Graphite', d: ['#5b6670', '#c5d0d8'], l: ['#6b7680', '#3d5468'] },
};
/* Easter Sunday (Gregorian calendar, Meeus) */
const easter = y => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1); };
/* The theme for a day: a holiday when one is near, otherwise the season */
function thmDay(t = Date.now()) {
  const [y, m, d] = ymdIn(t, TZ), now = Date.UTC(y, m - 1, d), H = holidays(y), on = n => Date.parse(H.find(x => x[1] === n)[0]), days = (a, b, c) => now >= a - b * 864e5 && now <= a + c * 864e5, md = m * 100 + d;
  if (md >= 1230 || md <= 102) return 'newyear';
  if (md >= 207 && md <= 214) return 'valentine';
  if (md >= 311 && md <= 317) return 'stpat';
  if (days(easter(y), 7, 0)) return 'easter';
  if (days(on('Memorial Day'), 3, 0) || (md >= 628 && md <= 705) || (md >= 1110 && md <= 1111)) return 'usa';
  if (md >= 1015 && md <= 1031) return 'halloween';
  if (days(on('Thanksgiving'), 7, 1)) return 'thanks';
  if (md >= 1201 && md <= 1226) return 'xmas';
  return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
}
const thmNext = () => { const a = thmDay(); for (let i = 1; i < 130; i++) { const t = Date.now() + i * 864e5, k = thmDay(t); if (k !== a) return { k, t }; } return null; };
const thmNow = () => THM[PREFS.color] ? PREFS.color : thmDay();
const cMix = (a, b, f) => '#' + [1, 3, 5].map(i => { const x = parseInt(a.substr(i, 2), 16); return Math.round(x + (parseInt(b.substr(i, 2), 16) - x) * f).toString(16).padStart(2, '0'); }).join('');
/* Every color a theme sets, worked out from its tint */
function thmVars(k, light) {
  const [t, c] = light ? THM[k].l : THM[k].d, r = THM[k].r;
  return Object.assign(light ? { bg: cMix('#f7f8f9', t, 0.09), p: '#ffffff', p2: '#ffffff', line: cMix('#d8dfe4', t, 0.24), track: cMix('#dfe6ea', t, 0.2), bar: cMix('#ffffff', t, 0.08), hero: cMix('#ffffff', t, 0.17), mute: '#475a66', ink: '#0d2230' }
    : { bg: cMix('#0a0e12', t, 0.13), p: cMix('#121820', t, 0.17), p2: cMix('#121820', t, 0.17), line: cMix('#2a343d', t, 0.34), track: cMix('#1c2730', t, 0.36), bar: cMix('#0f151b', t, 0.22), hero: cMix('#121820', t, 0.42), mute: '#a3b1bb', ink: '#eef3f6' }, { cy: c, rib: r ? `linear-gradient(90deg,${r.join(',')})` : 'none' });
}
let THMK = '', BARK = '';
function applyTheme() {
  const t = PREFS.theme || 'dark', sd = nat('systemDark'), root = document.documentElement;
  const light = t === 'light' || (t === 'system' && (sd === false || (sd === null && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches)));
  root.classList.toggle('light', !!light); root.classList.toggle('hicon', t === 'hc');
  const k = thmNow(), V = thmVars(k, light); THMK = k; Object.keys(V).forEach(x => t === 'hc' ? root.style.removeProperty('--' + x) : root.style.setProperty('--' + x, V[x]));
  nat('setTheme', !!light); BARK = ''; barSync();
}
/* The phone's status and navigation bars take the colors of the page next to them */
function barSync() {
  const hc = PREFS.theme === 'hc', light = document.documentElement.classList.contains('light'), bar = hc ? '#000000' : thmVars(thmNow(), light).bar, map = document.documentElement.classList.contains('onmap');
  const top = map ? '#16212b' : bar, a = [top, light && !map, bar, light], key = a.join(); if (key !== BARK) { BARK = key; nat('setBars', ...a); }
}
/* A small drawing for the season behind the current conditions, all drawn for this app. None is a sun, cloud, raindrop or snowflake: next
   to the current conditions those could be taken for the weather. */
const MOTIF = (() => {
  const rot = (n, b, o = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${o + i * 360 / n} 32 32)">${b}</g>`).join(''), ln = (d, w = 3) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, f = d => `<path d="${d}" fill="currentColor"/>`;
  const heart = 'M32 56C10 40 6 28 10 19c4-9 17-9 22 2 5-11 18-11 22-2 4 9 0 21-22 37Z', star = (x, y, r) => f('M' + Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? r * 0.4 : r; return `${(x + q * Math.sin(a)).toFixed(1)} ${(y - q * Math.cos(a)).toFixed(1)}`; }).join('L') + 'Z');
  return {
    winter: f('M19 46V23a12.5 12.5 0 0 1 25 0v7c2-4 6-7 10-5 4 1.6 5 6 3 10l-8 11Z') + f('M18 50h32a3.5 3.5 0 0 1 3.5 3.5v4A3.5 3.5 0 0 1 50 61H18a3.5 3.5 0 0 1-3.5-3.5v-4A3.5 3.5 0 0 1 18 50Z') + '<path d="M25 33l6.5-6 6.5 6M25 41l6.5-6 6.5 6" fill="none" stroke="var(--hero)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    spring: rot(5, '<ellipse cx="32" cy="16" rx="8.5" ry="12.5" fill="currentColor" opacity=".8"/>') + '<circle cx="32" cy="32" r="6" fill="currentColor"/>',
    summer: '<g transform="rotate(-14 32 32)">' + f('M10 22h44a22 22 0 0 1-44 0Z') + ln('M4.5 22a27.5 27.5 0 0 0 55 0', 3.4) + '<path d="M22 27v4M32 27v4M42 27v4M27 35v3.5M37 35v3.5" stroke="var(--hero)" stroke-width="3" stroke-linecap="round"/></g>',
    autumn: f('M12 54C8 30 22 10 54 8 56 40 38 56 18 50Z') + '<path d="M9 58C18 44 30 32 44 20M24 41l-1-13M33 31l12 1" fill="none" stroke="var(--hero)" stroke-width="2.6" stroke-linecap="round"/>',
    newyear: rot(12, ln('M32 22V12', 2.6) + '<circle cx="32" cy="5.5" r="2.4" fill="currentColor"/>') + '<circle cx="32" cy="32" r="3.4" fill="currentColor"/>',
    valentine: f(heart),
    stpat: rot(3, '<g transform="translate(17.6 5) scale(.45)">' + f(heart) + '</g>') + ln('M32 31c0 12 3 20 9 28', 3.6),
    easter: f('M32 5C46 5 53 27 53 39a21 21 0 0 1-42 0C11 27 18 5 32 5Z') + '<path d="M13 30l6-5 6 5 7-5 7 5 6-5 6 5M12 43l7-5 6 5 7-5 7 5 6-5 7 5" fill="none" stroke="var(--hero)" stroke-width="3" stroke-linejoin="round"/>',
    usa: star(26, 34, 24) + star(54, 14, 8) + star(56, 52, 6),
    halloween: f('M29 14c0-5 2-8 7-9l1 4c-2 0-3 2-3 5Z') + '<ellipse cx="32" cy="36" rx="12" ry="21" fill="currentColor"/><ellipse cx="20" cy="37" rx="14" ry="19" fill="currentColor"/><ellipse cx="44" cy="37" rx="14" ry="19" fill="currentColor"/><path d="M17 32l6-7 5 8ZM47 32l-6-7-5 8ZM16 42l6 3 5-3 5 4 5-4 5 3 6-3c-3 9-9 12-16 12s-13-3-16-12Z" fill="var(--hero)"/>',
    thanks: ln('M32 62V20', 2.8) + [0, 1, 2, 3].map(i => `<g transform="translate(0 ${i * 9})"><ellipse cx="24.5" cy="18" rx="4.4" ry="8" transform="rotate(-32 24.5 18)" fill="currentColor"/><ellipse cx="39.5" cy="18" rx="4.4" ry="8" transform="rotate(32 39.5 18)" fill="currentColor"/></g>`).join('') + '<ellipse cx="32" cy="9" rx="4.4" ry="8.5" fill="currentColor"/>',
    xmas: f('M32 12 45 27H39L51 41H44L56 55H36V62H28V55H8L20 41H13L25 27H19Z') + star(32, 8, 7.5),
  };
})();
App.sysTheme = () => { applyTheme(); };

/* Any U.S. city or ZIP: offline Census gazetteer search, then NWS for the forecast */
const STF = { AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', CT: '09', DE: '10', DC: '11', FL: '12', GA: '13', HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21', LA: '22', ME: '23', MD: '24', MA: '25', MI: '26', MN: '27', MS: '28', MO: '29', MT: '30', NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36', NC: '37', ND: '38', OH: '39', OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48', UT: '49', VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56', AS: '60', GU: '66', MP: '69', PR: '72', VI: '78' };
const sameOf = county => { const z = String(county || '').split('/').pop(); return z.length === 6 && STF[z.slice(0, 2)] ? '0' + STF[z.slice(0, 2)] + z.slice(3) : ''; };
let GZ = null, GZP = null, CRES = [];
function gazLoad() {
  if (GZ) return Promise.resolve(GZ);
  if (GZP) return GZP;
  GZP = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'lib/places.js';
    sc.onload = () => { try { const p = window.GAZ_P.split('\n').map(l => l.split('|')); GZ = { p, pl: p.map(r => r[0].toLowerCase()), zs: window.GAZ_Z, get z() { if (this.zs) { this._z = this.zs.split('\n').map(l => l.split('|')); this.zs = null; } return this._z; } }; window.GAZ_P = window.GAZ_Z = null; res(GZ); } catch (e) { rej(e); } };
    sc.onerror = () => { GZP = null; rej(new Error('city list missing')); };
    document.head.appendChild(sc);
  });
  return GZP;
}
function gazFind(q) {
  q = q.trim().replace(/\s+/g, ' '); if (!GZ || q.length < 2) return [];
  if (/^\d{5}$/.test(q)) { const z = GZ.z.find(r => r[0] === q); return z ? [{ n: 'ZIP ' + q, st: '', lat: +z[1], lon: +z[2], zip: q }] : []; }
  const m = /^(.*?)(?:,\s*|\s+)([A-Za-z]{2})$/.exec(q), run = (name, st) => {
    const ex = [], pre = [];
    for (let i = 0; i < GZ.p.length && ex.length < 8; i++) { const n = GZ.pl[i]; if ((!st || GZ.p[i][1] === st) && n.startsWith(name)) (n === name ? ex : pre).push(i); }
    return [...ex, ...pre].slice(0, 8).map(i => { const r = GZ.p[i]; return { n: r[0], st: r[1], lat: +r[2], lon: +r[3] }; });
  };
  let out = m && STF[m[2].toUpperCase()] && m[1] ? run(m[1].toLowerCase().replace(/,$/, ''), m[2].toUpperCase()) : [];
  if (!out.length) out = run(q.toLowerCase().replace(/,$/, ''), null);
  return out;
}
function cresHTML(q) {
  if (!GZ) return '<p class="mute sm">Loading the city list…</p>';
  if (q.trim().length < 2) return '<p class="mute sm">Type at least 2 letters, or a 5-digit ZIP code.</p>';
  CRES = gazFind(q);
  return CRES.length ? `<div class="cres">${CRES.map((r, i) => `<button data-act="cadd" data-t="${i}">${ico('ui-pin')}<span><b>${esc(r.n)}</b>${r.st ? ', ' + esc(r.st) : ''}</span></button>`).join('')}</div>` : '<p class="mute sm">No U.S. place by that name. Try the city and state, like "Tulsa, OK", or a 5-digit ZIP code.</p>';
}
/* Location picker: Current location or a city/ZIP, plus recent searches (shortcuts only; only the active location gets alerts) */
function locPicker() {
  const lp = nat('locPerm'), P = PTI();
  const seg = `<div class="seg wide lseg"><button class="${FOLLOW ? 'on' : ''}" data-act="lmode" data-t="gps">${ico('ui-target')}Current location</button><button class="${FOLLOW ? '' : 'on'}" data-act="lmode" data-t="place">${ico('ui-pin')}City or ZIP</button></div>`;
  let body;
  if (FOLLOW) {
    body = lp === null ? '<p class="sm c2">Current location works in the Android app. Pick a city or ZIP here instead.</p>'
      : lp === 'none' ? '<p class="sm c2">Location permission is off, so the app can\'t find you.</p><div class="btns"><button class="btn" data-act="lmode" data-t="gps">Ask again</button><button class="btn" data-act="oset" data-t="app">App settings</button></div>'
      : `<p class="sm">${ME && ME.t ? `<b>${esc(meName())}</b> · located ${ago(ME.t)}${ME.acc ? ` · within ${ME.acc < 1000 ? ME.acc + ' m' : (ME.acc / 1609).toFixed(1) + ' mi'}` : ''}${meFresh() ? '' : ' <span class="c2">(too old, finding you again)</span>'}` : 'Finding you…'}</p>
        ${lp === 'bg' ? '<p class="mute sm">Allowed all the time: background checks use where you are now.</p>' : '<p class="mute sm">With the app closed, checks use where the app last saw you. Storm mode follows you live. To follow you all the time, allow location <b>All the time</b>.</p><div class="btns"><button class="btn" data-act="bgloc">Allow all the time</button></div>'}`;
  } else {
    const R = (PREFS.recent || []).map((r, i) => [r, i]).filter(([r]) => !sameSpot(r, PREFS.place));
    body = `${PREFS.place ? `<p class="sm">Using <b>${esc(LNF())}</b>${P ? ` · NWS ${esc(P.office)}` : RES ? ' · setting up…' : ''}</p>` : '<p class="sm"><b>Search for your city or ZIP code.</b></p>'}
      <input id="csearch" type="search" autocomplete="off" placeholder="City, state or ZIP: Tulsa, OK · 73099"><div id="cres">${GZ ? '' : '<p class="mute sm">Loading the city list…</p>'}</div>
      ${R.length ? `<p class="sgh">Recent</p><div class="recent">${R.map(([r, i]) => `<button class="chip" data-act="recent" data-t="${i}">${esc(r.n)}${r.st ? ', ' + esc(r.st) : ''}</button>`).join('')}</div>` : ''}`;
    if (!GZ) gazLoad().then(() => { const r = $('#cres'), q = $('#csearch'); if (r) r.innerHTML = q && q.value ? cresHTML(q.value) : ''; }).catch(e => { const r = $('#cres'); if (r) r.innerHTML = `<p class="c2 sm">${esc(e.message)}</p>`; });
  }
  return `${seg}${body}${LOCERR ? `<p class="sm c2">${esc(LOCERR)}</p>` : ''}`;
}
const locCard = () => card('Location', `<p class="sm">Alerts, the forecast, radar, stations, the widget and the tornado alarm all follow this one spot, nowhere else.</p>${locPicker()}`, '', 's-loc');
function vLoc() {
  return locCard() + `<p class="mute sm" style="margin:0 14px">Recent places are shortcuts only. Alerts come from the active location alone.</p><div class="btns" style="margin:0 12px"><button class="btn" data-act="go" data-t="weather">Done</button></div>`;
}
function vNoLoc() {
  return `<section class="card nudge"><p><b>${FOLLOW ? 'Finding your location…' : 'Pick your location to start.'}</b></p><p class="sm">Metroid Weather follows one spot: where you are right now, or a city or ZIP code you choose.</p></section>` + locCard();
}

/* First-run setup checklist */
function vSetup() {
  const h = jparse(nat('health')), hp = jparse(nat('hazardPrefs')), app = '<p class="mute sm">Works in the Android app.</p>';
  let n = 0;
  const step = (ok, title, body) => `<div class="stp${ok ? ' ok' : ''}"><i>${ok ? '✓' : ++n}</i><div><b>${title}</b>${body}</div></div>`;
  const s = DESK ? [
    step(!!LX(), 'Your location', `<p class="sm">Alerts and the forecast follow this one spot.</p>${locPicker()}`),
    step(nat('bgEnabled') !== false, 'Alert pop-ups', '<p class="sm">Windows pops up NWS alerts for your location, even with the window closed.</p><div class="btns"><button class="btn" data-act="desktest">Send a test pop-up</button></div>'),
    step(PREFS.alarm !== false, 'Tornado alarm', '<p class="sm">A loud siren and the shelter screen when a tornado warning covers your location.</p><div class="btns"><button class="btn" data-act="sset" data-t="alarm">Alarm settings</button></div>'),
    step(!!(PREFS.safe || '').trim(), 'Your safe spot', `<p class="sm">Shown on the shelter screen during a tornado warning.</p><textarea id="safe" rows="2" maxlength="400" placeholder="Basement, northwest corner. Grab shoes and the dog leash.">${esc(PREFS.safe || '')}</textarea>`),
    step(!!nat('deskGet', 'autostart'), 'Start with Windows', tg2('data-desk="autostart"', !!nat('deskGet', 'autostart'), 'Start with Windows', 'Waits in the system tray so alerts reach you without opening the app.'))
  ] : [
    step(!!LX(), 'Your location', `<p class="sm">Alerts and the forecast follow this one spot.</p>${locPicker()}`),
    step(h ? h.notif : false, 'Notifications', h ? (h.notif ? '<p class="sm">Allowed.</p>' : '<p class="sm">Needed for warnings, the tornado alarm and the countdown.</p><div class="btns"><button class="btn" data-act="asknotif">Allow notifications</button></div>') : app),
    step(h ? h.battery : false, 'Battery: unrestricted', h ? (h.battery ? '<p class="sm">Background checks run on time.</p>' : '<p class="sm">Android delays background checks for apps that are "optimized". Unrestricted keeps alerts on time and lets Auto Storm mode start by itself.</p><div class="btns"><button class="btn" data-act="askbat">Allow unrestricted</button></div>') : app),
    step(h ? h.dnd && h.fullscreen : false, 'Tornado alarm', h ? `<p class="sm">Plays your alarm sound when a tornado warning covers your location.</p><div class="btns">${h.dnd ? '' : '<button class="btn" data-act="oset" data-t="tornado">Sound through Do Not Disturb</button>'}${h.fullscreen ? '' : '<button class="btn" data-act="oset" data-t="fullscreen">Allow full-screen alarm</button>'}<button class="btn" data-act="testalarm">Test it</button></div>` : app),
    step(!!(PREFS.safe || '').trim(), 'Your safe spot', `<p class="sm">Shown on the shelter screen during a tornado warning.</p><textarea id="safe" rows="2" maxlength="400" placeholder="Basement, northwest corner. Grab shoes and the dog leash.">${esc(PREFS.safe || '')}</textarea>`),
    step(!!hp, 'Spoken alerts and Auto Storm mode', hp ? `<div class="seg">${[['off', 'Off'], ['warn', 'Warnings'], ['watch', '+ Watches'], ['all', 'Everything']].map(([v, t]) => `<button class="${hp.speak === v ? 'on' : ''}" data-act="hz" data-k="speak" data-t="${v}">${t}</button>`).join('')}</div><label class="sw"><span>Start Storm mode by itself during warnings</span><input type="checkbox" data-hz="autoStorm"${hp.autoStorm ? ' checked' : ''}><i aria-hidden="true"></i></label>` : app),
  ];
  const left = s.filter(x => !x.includes('stp ok')).length;
  return card('Set up Metroid Weather', `<p class="sm">${left ? `${left} of ${s.length} left. Everything can be changed later in Settings.` : 'All set. Alerts can reach you.'}</p><div class="stps">${s.join('')}</div><div class="btns"><button class="btn" data-act="setupdone">${left ? 'Done for now' : 'Finish'}</button></div>`, '', 's-setup');
}
function setupNudge() {
  if (FIRST || PREFS.setupDone || PREFS.setupNudge === false) return '';
  return `<section class="card nudge"><p class="sm"><b>Finish setting up:</b> a short checklist makes sure alerts and the alarm can reach you.</p><div class="btns"><button class="btn" data-act="go" data-t="setup">Open checklist</button><button class="btn" data-act="nonudge">Dismiss</button></div></section>`;
}

/* Metroid Weather: Storm Forecast (the Predict tab).
   Builds one storm estimate for the chosen location from NOAA prediction data:
   - HRRR model (NOAA NCEP): forecast radar, map layers and rotating storms (updraft helicity)
   - NOAA/CIMSS ProbSevere v3 (NCEP MRMS): machine-learning odds of tornado, hail and wind for live storms
   - SPC convective outlooks, days 1 to 8
   - NWS gridded chances of thunder and strong gusts
   It also keeps score of how each source did at this location and adjusts how much it trusts each one.
*/

const NOMADS = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_hrrr_2d.pl';
const PSDIR = 'https://mrms.ncep.noaa.gov/ProbSevere/PROBSEVERE/';
const HBOX = { dlat: 2, dlon: 2.5 };
const PLVN = ['Quiet', 'Storms possible', 'Strong storms possible', 'Severe storms possible', 'Dangerous storms possible'];

/* ---------- GRIB2 (NOMADS subregion files: simple packing on a Lambert conformal grid) ---------- */
/* GRIB2 reader: simple packing (5.0), complex packing with spatial differencing (5.2/5.3, NOAA REFS)
   and CCSDS/AEC (5.42, ECMWF open data). Grids: Lambert conformal (3.30) and lat/lon (3.0).
   keep(m) may return false to skip decoding a message's values. */
function grib2(buf, keep) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [];
  const U = (o, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + u8[o + i]; return v; };
  const S = (o, n) => { const v = U(o, n), top = Math.pow(2, 8 * n - 1); return v >= top ? -(v - top) : v; };
  const S1 = o => (u8[o] & 128 ? -(u8[o] & 127) : u8[o]);
  let p = 0;
  while (p + 16 <= u8.length) {
    if (u8[p] !== 71 || u8[p + 1] !== 82 || u8[p + 2] !== 73 || u8[p + 3] !== 66) { p++; continue; }
    const len = U(p + 8, 8), end = Math.min(u8.length, p + len), m = { disc: u8[p + 6] };
    let q = p + 16, bm = null, d1 = 0;
    while (q + 5 <= end) {
      if (u8[q] === 55 && u8[q + 1] === 55 && u8[q + 2] === 55 && u8[q + 3] === 55) break;
      const sl = U(q, 4), sn = u8[q + 4]; if (!sl) break;
      if (sn === 1) m.ref = Date.UTC(U(q + 12, 2), u8[q + 14] - 1, u8[q + 15], u8[q + 16], u8[q + 17], u8[q + 18]);
      else if (sn === 3) {
        m.tmpl3 = U(q + 12, 2); m.np = U(q + 6, 4);
        if (m.tmpl3 === 30) {
          const r = u8[q + 14] === 1 ? U(q + 16, 4) / Math.pow(10, u8[q + 15]) : u8[q + 14] === 0 ? 6367470 : 6371229;
          Object.assign(m, { R: r, nx: U(q + 30, 4), ny: U(q + 34, 4), la1: S(q + 38, 4) / 1e6, lo1: U(q + 42, 4) / 1e6, lad: S(q + 47, 4) / 1e6, lov: U(q + 51, 4) / 1e6,
            dx: U(q + 55, 4) / 1e3, dy: U(q + 59, 4) / 1e3, scan: u8[q + 64], latin1: S(q + 65, 4) / 1e6, latin2: S(q + 69, 4) / 1e6 });
        } else if (m.tmpl3 === 0) {
          Object.assign(m, { nx: U(q + 30, 4), ny: U(q + 34, 4), la1: S(q + 46, 4) / 1e6, lo1: U(q + 50, 4) / 1e6, la2: S(q + 55, 4) / 1e6, lo2: U(q + 59, 4) / 1e6, di: U(q + 63, 4) / 1e6, dj: U(q + 67, 4) / 1e6, scan: u8[q + 71] });
        }
      } else if (sn === 4) {
        m.tmpl4 = U(q + 7, 2); m.cat = u8[q + 9]; m.num = u8[q + 10]; m.ft = U(q + 18, 4); m.surf = u8[q + 22]; m.lv1 = U(q + 24, 4);
        const t = m.tmpl4;
        if (t === 5 || t === 9) { // probability forecasts: type 0 below lower, 1 above upper, 2 between, 3 above lower, 4 below upper
          m.pt = u8[q + 36];
          const lo = S(q + 38, 4), hi = S(q + 43, 4);
          m.plo = lo === -2147483647 ? null : lo / Math.pow(10, S1(q + 37)); m.phi = hi === -2147483647 ? null : hi / Math.pow(10, S1(q + 42));
        } else if (t === 2 || t === 12) m.der = u8[q + 34]; // 0 mean, 2 standard deviation
        else if (t === 6 || t === 10) m.pct = u8[q + 34];
        if (t === 8 || t === 9 || t === 12 || t === 10) {
          const o = t === 8 ? 34 : t === 9 ? 47 : t === 12 ? 36 : 35; // statistical: end of the period
          m.te = Date.UTC(U(q + o, 2), u8[q + o + 2] - 1, u8[q + o + 3], u8[q + o + 4], u8[q + o + 5], u8[q + o + 6]);
        }
      } else if (sn === 5) {
        const t = m.tmpl5 = U(q + 9, 2);
        if (t === 0 || t === 2 || t === 3 || t === 42) { m.Rf = dv.getFloat32(q + 11, false); m.E = S(q + 15, 2); m.D = S(q + 17, 2); m.nb = u8[q + 19]; m.nv = U(q + 5, 4); }
        if (t === 2 || t === 3) Object.assign(m, { mm: u8[q + 22], ng: U(q + 31, 4), rw: u8[q + 35], bw: u8[q + 36], rl: U(q + 37, 4), il: u8[q + 41], ll: U(q + 42, 4), bl: u8[q + 46], so: t === 3 ? u8[q + 47] : 0, no: t === 3 ? u8[q + 48] : 0 });
        if (t === 42) Object.assign(m, { cf: u8[q + 21], bs: u8[q + 22], rsi: U(q + 23, 2) });
      }
      else if (sn === 6) { if (u8[q + 5] === 0) bm = q + 6; }
      else if (sn === 7) { m.d0 = q + 5; d1 = q + sl; }
      q += sl;
    }
    const okGrid = m.tmpl3 === 30 || m.tmpl3 === 0, okPack = m.tmpl5 === 0 || m.tmpl5 === 2 || m.tmpl5 === 3 || m.tmpl5 === 42;
    const kk = okGrid && okPack && m.d0 ? (keep ? keep(m) : true) : false;
    if (kk) {
      const n = m.nx * m.ny, bE = Math.pow(2, m.E), dD = Math.pow(10, -m.D);
      let ints = null, miss = null;
      if (m.tmpl5 === 0) {
        const k = bm === null ? n : m.nv; ints = new Float64Array(k);
        let bit = m.d0 * 8;
        if (m.nb) for (let i = 0; i < k; i++) { let x = 0; for (let b = 0; b < m.nb; b++, bit++) x = x * 2 + ((u8[bit >> 3] >> (7 - (bit & 7))) & 1); ints[i] = x; }
      } else if (m.tmpl5 === 42) ints = g2aec(u8, m.d0, d1, m.nv, m.nb, m.bs, m.rsi, m.cf);
      else { const r = g2cpx(u8, m.d0, m); ints = r.v; miss = r.miss; }
      const val = j => miss && miss[j] ? NaN : (m.Rf + ints[j] * bE) * dD;
      if (Array.isArray(kk)) { // only these grid points (sorted), e.g. one spot of a global field
        const v = new Float32Array(kk.length); let j = 0, w = 0;
        for (let i = 0; i < n && w < kk.length; i++) { const on = bm === null || (u8[bm + (i >> 3)] & (128 >> (i & 7))); while (w < kk.length && kk[w] === i) v[w++] = on ? val(j) : NaN; if (on) j++; }
        m.v = v; m.ix = kk;
      } else {
        const v = new Float32Array(n);
        let j = 0;
        for (let i = 0; i < n; i++) {
          if (bm !== null && !(u8[bm + (i >> 3)] & (128 >> (i & 7)))) { v[i] = NaN; continue; }
          v[i] = val(j); j++;
        }
        m.v = v;
      }
      delete m.d0; out.push(m);
    }
    p = end;
  }
  return out;
}

/* GRIB2 template 5.2/5.3: groups of packed integers, optionally after 1st/2nd-order spatial differencing. */
function g2cpx(u8, d0, m) {
  let bit = d0 * 8;
  const rd = w => { let x = 0; for (let b = 0; b < w; b++, bit++) x = x * 2 + ((u8[bit >> 3] >> (7 - (bit & 7))) & 1); return x; };
  const sgn = w => { const s = rd(1), x = rd(w - 1); return s ? -x : x; };
  const align = () => { bit = (bit + 7) & ~7; };
  const ng = m.ng, nb = m.nb;
  let iv1 = 0, iv2 = 0, mins = 0;
  if (m.so > 0 && m.no > 0) { const w = m.no * 8; iv1 = sgn(w); if (m.so === 2) iv2 = sgn(w); mins = sgn(w); }
  const ref = new Float64Array(ng), wid = new Uint8Array(ng), glen = new Uint32Array(ng);
  for (let g = 0; g < ng; g++) ref[g] = rd(nb); align();
  for (let g = 0; g < ng; g++) wid[g] = m.rw + rd(m.bw); align();
  for (let g = 0; g < ng; g++) glen[g] = m.rl + m.il * rd(m.bl); align();
  if (ng) glen[ng - 1] = m.ll;
  const total = m.nv, v = new Float64Array(total), miss = m.mm ? new Uint8Array(total) : null;
  const allOnes = w => Math.pow(2, w) - 1;
  let k = 0;
  for (let g = 0; g < ng && k < total; g++) {
    const w = wid[g], L = glen[g], r = ref[g];
    if (w === 0) {
      const gm = m.mm && nb > 0 && r === allOnes(nb);
      for (let i = 0; i < L && k < total; i++, k++) { if (gm) miss[k] = 1; else v[k] = r; }
    } else {
      const mv1 = allOnes(w), mv2 = mv1 - 1;
      for (let i = 0; i < L && k < total; i++, k++) {
        const x = rd(w);
        if (m.mm === 1 && x === mv1) miss[k] = 1; else if (m.mm === 2 && (x === mv1 || x === mv2)) miss[k] = 1; else v[k] = r + x;
      }
    }
  }
  if (m.so === 1 || m.so === 2) {
    let a = -1, b = -1, c = 0; // indices of the last two non-missing values
    for (let i = 0; i < total; i++) {
      if (miss && miss[i]) continue;
      if (c === 0) v[i] = iv1;
      else if (c === 1 && m.so === 2) v[i] = iv2;
      else v[i] = m.so === 1 ? v[i] + mins + v[a] : v[i] + mins + 2 * v[a] - v[b];
      b = a; a = i; c++;
    }
  }
  return { v, miss };
}

/* CCSDS 121.0-B lossless (libaec, GRIB2 template 5.42), unsigned samples with the unit-delay predictor. */
function g2aec(u8, d0, d1, total, nbits, bs, rsi, flags) {
  const out = new Float64Array(total);
  if (!nbits) return out;
  let bit = d0 * 8;
  const lim = d1 * 8;
  const rd = w => { let x = 0; for (let b = 0; b < w; b++, bit++) x = x * 2 + ((u8[bit >> 3] >> (7 - (bit & 7))) & 1); return x; };
  const fs = () => { let z = 0; while (bit < lim && !((u8[bit >> 3] >> (7 - (bit & 7))) & 1)) { z++; bit++; } bit++; return z; };
  const pp = !!(flags & 8), padRsi = !!(flags & 32), restricted = !!(flags & 16);
  const idLen = nbits > 16 ? 5 : nbits > 8 ? 4 : restricted && nbits <= 2 ? 1 : restricted && nbits <= 4 ? 2 : 3;
  const idMax = (1 << idLen) - 1, xmax = Math.pow(2, nbits) - 1, med = Math.floor(xmax / 2) + 1;
  let k = 0, last = 0;
  const put = (d, isRef) => {
    if (k >= total) return;
    if (!pp || isRef) { out[k++] = d; last = d; return; }
    const th = last < med ? last : xmax - last;
    let x;
    if (d <= 2 * th) x = d & 1 ? last - ((d + 1) >> 1) : last + (d >> 1);
    else x = last < med ? d : xmax - d;
    out[k++] = x; last = x;
  };
  const blocksPerRsi = rsi;
  while (k < total && bit < lim) {
    for (let blk = 0; blk < blocksPerRsi && k < total && bit < lim; blk++) {
      const ref = pp && blk === 0;
      const id = rd(idLen);
      if (id === 0) {
        const se = rd(1);
        if (ref) put(rd(nbits), true);
        if (se === 1) { // second extension: pairs
          let i = ref ? 1 : 0;
          while (i < bs) {
            const mm = fs();
            const beta = Math.floor((Math.sqrt(8 * mm + 1) - 1) / 2), ms = beta * (beta + 1) / 2, dd1 = mm - ms;
            if ((i & 1) === 0) { put(beta - dd1); i++; }
            put(dd1); i++;
          }
        } else { // zero blocks
          let zb = fs() + 1;
          if (zb === 5) { const b = blk; zb = Math.min(blocksPerRsi - b, 64 - (b % 64)); } else if (zb > 5) zb--;
          let n = zb * bs - (ref ? 1 : 0);
          while (n-- > 0) put(0);
          blk += zb - 1;
        }
      } else if (id === idMax) { // uncompressed
        for (let i = 0; i < bs; i++) put(rd(nbits), ref && i === 0);
      } else { // split sample: k low bits after the fundamental sequences
        const kk = id - 1, n = bs - (ref ? 1 : 0);
        if (ref) put(rd(nbits), true);
        const hi = new Array(n);
        for (let i = 0; i < n; i++) hi[i] = fs();
        for (let i = 0; i < n; i++) put(kk ? hi[i] * Math.pow(2, kk) + rd(kk) : hi[i]);
      }
    }
    if (padRsi) bit = (bit + 7) & ~7;
  }
  return out;
}
/* Latitude and longitude of every grid point, in storage order. */
function lccPoints(m) {
  const rad = Math.PI / 180, R = m.R, f1 = m.latin1 * rad, f2 = m.latin2 * rad;
  const n = Math.abs(f1 - f2) < 1e-9 ? Math.sin(f1) : Math.log(Math.cos(f1) / Math.cos(f2)) / Math.log(Math.tan(Math.PI / 4 + f2 / 2) / Math.tan(Math.PI / 4 + f1 / 2));
  const Fv = Math.cos(f1) * Math.pow(Math.tan(Math.PI / 4 + f1 / 2), n) / n, rho = f => R * Fv / Math.pow(Math.tan(Math.PI / 4 + f * rad / 2), n);
  const lov = m.lov > 180 ? m.lov - 360 : m.lov, lo1 = m.lo1 > 180 ? m.lo1 - 360 : m.lo1, r0 = rho(m.lad);
  const fwd = (la, lo) => { const r = rho(la), t = n * (lo - lov) * rad; return [r * Math.sin(t), r0 - r * Math.cos(t)]; };
  const [x0, y0] = fwd(m.la1, lo1), sx = m.scan & 128 ? -1 : 1, sy = m.scan & 64 ? 1 : -1, sg = Math.sign(n);
  const lat = new Float32Array(m.nx * m.ny), lon = new Float32Array(m.nx * m.ny);
  for (let j = 0; j < m.ny; j++) for (let i = 0; i < m.nx; i++) {
    const x = x0 + sx * i * m.dx, y = y0 + sy * j * m.dy, k = j * m.nx + i;
    const r = sg * Math.hypot(x, r0 - y), th = Math.atan2(sg * x, sg * (r0 - y));
    lon[k] = lov + th / n / rad; lat[k] = (2 * Math.atan(Math.pow(R * Fv / r, 1 / n)) - Math.PI / 2) / rad;
  }
  return { lat, lon };
}

/* ---------- binary download: native bridge in the app, fetch() elsewhere ---------- */
function getB(url) { return isNM(url) ? nmGet('b', url) : getB0(url); }
function getB0(url) {
  if (window.NativeNet && NativeNet.getBin) return new Promise((res, rej) => {
    const id = 'b' + (++rq);
    const done = b => { try { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); res(u.buffer); } catch (e) { rej(e); } };
    pend[id] = { res: done, rej, to: setTimeout(() => { if (pend[id]) { delete pend[id]; rej(new Error('timeout')); } }, 75000) };
    NativeNet.getBin(id, url);
  });
  return fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
}

/* ---------- HRRR: the next 18 hours every hour, then out to 48 hours every 3 hours ---------- */
const HR = { key: '', grid: null, frames: [], run: null, ext: null, prog: null, miss: 0, tries: 0, extT: 0 };
const utcDay = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const p2 = n => String(n).padStart(2, '0');
async function hrrrCycles(t) {
  const html = await get(`${NOMADS}?dir=%2Fhrrr.${utcDay(t)}%2Fconus`), c = {};
  for (const m of html.matchAll(/hrrr\.t(\d\d)z\.wrfsfcf(\d\d)\.grib2/g)) c[+m[1]] = Math.max(c[+m[1]] ?? -1, +m[2]);
  return c;
}
async function hrrrRuns() {
  const now = Date.now(), out = { hr: null, ext: null };
  for (const back of [0, 1]) {
    const t = now - back * 864e5, day = utcDay(t);
    let c; try { c = await hrrrCycles(t); } catch (e) { if (back) throw e; continue; }
    const hs = Object.keys(c).map(Number).sort((a, b) => b - a), mk = h => ({ day, h, ref: Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), h) });
    if (!out.hr) { const h = hs.find(x => c[x] >= 18); if (h != null) out.hr = mk(h); }
    if (!out.ext) { const h = hs.find(x => x % 6 === 0 && c[x] >= 48); if (h != null) out.ext = mk(h); }
    if (out.hr && out.ext) break;
  }
  return out;
}
const hrrrBox = L => ({ s: +(L.lat - HBOX.dlat).toFixed(1), n: +(L.lat + HBOX.dlat).toFixed(1), w: +(L.lon - HBOX.dlon).toFixed(1), e: +(L.lon + HBOX.dlon).toFixed(1) });
/* 4.8: storm ingredients (0-1 km helicity and 0-6 km shear) every third hour; the atmosphere changes slowly and they quadruple the download. */
const HENV = '&var_HLCY=on&var_VUCSH=on&var_VVCSH=on&lev_1000-0_m_above_ground=on&lev_0-6000_m_above_ground=on&var_CIN=on&var_HGT=on&lev_level_of_adiabatic_condensation_from_sfc=on';
const hrrrUrl = (r, f, B, env) => `${NOMADS}?dir=%2Fhrrr.${r.day}%2Fconus&file=hrrr.t${p2(r.h)}z.wrfsfcf${p2(f)}.grib2&var_REFC=on&var_MXUPHL=on&var_CAPE=on&var_LTNG=on&var_HAIL=on&var_CSNOW=on&var_CICEP=on&var_CFRZR=on&var_CRAIN=on${env ? HENV : ''}&lev_entire_atmosphere=on&lev_5000-2000_m_above_ground=on&lev_surface=on&subregion=&toplat=${B.n}&leftlon=${B.w}&rightlon=${B.e}&bottomlat=${B.s}`;
function hrrrGrid(g) {
  const sig = [g.nx, g.ny, g.la1, g.lo1, locKey()].join();
  if (HR.grid && HR.grid.sig === sig) return HR.grid;
  const P = lccPoints(g), L = LX(), n = g.nx * g.ny, d = new Float32Array(n), cl = Math.cos(L.lat * Math.PI / 180);
  for (let k = 0; k < n; k++) d[k] = Math.hypot((P.lon[k] - L.lon) * cl, P.lat[k] - L.lat) * 69.1;
  return (HR.grid = { sig, nx: g.nx, ny: g.ny, lat: P.lat, lon: P.lon, d });
}
function hrrrFrame(buf, run, f) {
  const ms = grib2(buf), pick = (c, n, sf) => ms.find(m => m.disc === 0 && m.cat === c && m.num === n && (sf == null || m.surf === sf));
  const R = pick(16, 196), Uh = pick(7, 199), C = pick(7, 6), Hs = ms.find(m => m.disc === 0 && m.cat === 7 && m.num === 8 && m.lv1 === 1000) || null, Us = pick(2, 15), Vs = pick(2, 16);
  /* 5.0: the cap (CIN), cloud base (lifted condensation level), lightning threat, hail size at the ground and precipitation type */
  const Cn = pick(7, 7, 1), Zl = pick(3, 5, 5), Z0 = pick(3, 5, 1), Lt = pick(17, 192), Hl = pick(1, 31, 1) || pick(1, 31), Pz = pick(1, 34, 1), Ps = pick(1, 36, 1), Pi = pick(1, 35, 1), Pr = pick(1, 33, 1);
  if (!R) throw new Error('no reflectivity in the HRRR file');
  const G = hrrrGrid(R), n = G.nx * G.ny, ref = new Int8Array(n), uh = new Uint8Array(n);
  let r25 = -10, r10 = -10, u25 = 0, u10 = 0, cape = 0, dR = 999, dU = 999;
  /* SCP and STP follow SPC's supercell and tornado parameters: instability x low-level spin x deep shear, and (5.0) the cap
     and, for tornadoes, cloud-base height. A strong cap or high cloud base pulls them toward zero. */
  const env = Hs && Us && Vs ? { cape: 0, srh: 0, shr: 0, scp: 0, stp: 0 } : null, scg = env ? new Uint8Array(n) : null, stg = env ? new Uint8Array(n) : null, cpg = env ? new Uint8Array(n) : null, srg = env ? new Uint8Array(n) : null, shg = env ? new Uint8Array(n) : null, cig = env && Cn ? new Uint8Array(n) : null;
  let lt10 = 0, lt25 = 0, hl10 = 0, hl25 = 0, dn = Infinity, kn = -1; const pf = { sn: 0, ip: 0, zr: 0, ra: 0, n: 0 };
  for (let k = 0; k < n; k++) {
    const rv = R.v[k], uv = Uh ? Uh.v[k] : 0, r = ref[k] = isNaN(rv) ? -10 : Math.max(-10, Math.min(90, Math.round(rv))), u = uh[k] = isNaN(uv) ? 0 : Math.min(255, Math.round(uv)), d = G.d[k];
    if (env) {
      const cp = Math.max(0, (C ? C.v[k] : 0) || 0), sr = Math.max(0, Hs.v[k] || 0), sh = Math.hypot(Us.v[k] || 0, Vs.v[k] || 0);
      const cin = Cn ? Cn.v[k] : NaN, lcl = Zl && Z0 ? Zl.v[k] - Z0.v[k] : NaN;
      const tL = !isFinite(lcl) || lcl < 1000 ? 1 : lcl > 2000 ? 0 : (2000 - lcl) / 1000, tCt = !isFinite(cin) || cin > -50 ? 1 : cin < -200 ? 0 : (200 + cin) / 150, tCs = !isFinite(cin) || cin > -40 ? 1 : -40 / cin;
      const scp = cp / 1000 * sr / 50 * (sh < 10 ? 0 : Math.min(1.5, sh / 20)) * tCs, stp = cp / 1500 * sr / 150 * (sh < 12.5 ? 0 : Math.min(1.5, sh / 20)) * tL * tCt;
      if (cig) cig[k] = Math.min(255, Math.round(Math.max(0, -(cin || 0)) / 2));
      scg[k] = Math.min(255, Math.round(scp * 10)); stg[k] = Math.min(255, Math.round(stp * 20)); cpg[k] = Math.min(255, Math.round(cp / 25)); srg[k] = Math.min(255, Math.round(sr / 2)); shg[k] = Math.min(255, Math.round(sh * 1.944));
      if (d <= 25) { if (cp > env.cape) env.cape = cp; if (sr > env.srh) env.srh = sr; if (sh > env.shr) env.shr = sh; if (scp > env.scp) env.scp = scp; if (stp > env.stp) env.stp = stp; }
    }
    if (d < dn) { dn = d; kn = k; }
    if (d <= 25) {
      const lv = Lt ? Lt.v[k] : 0, hv = Hl ? Hl.v[k] * 39.37 : 0;
      if (lv > lt25) lt25 = lv; if (hv > hl25) hl25 = hv; if (d <= 10) { if (lv > lt10) lt10 = lv; if (hv > hl10) hl10 = hv; }
      if (d <= 10 && Ps) { pf.n++; if (Ps.v[k] >= 0.5) pf.sn++; if (Pi && Pi.v[k] >= 0.5) pf.ip++; if (Pz && Pz.v[k] >= 0.5) pf.zr++; if (Pr && Pr.v[k] >= 0.5) pf.ra++; }
    }
    if (d > 60) continue;
    if (d <= 25) { if (r > r25) r25 = r; if (u > u25) u25 = u; }
    if (d <= 10) { if (r > r10) r10 = r; if (u > u10) u10 = u; if (C && C.v[k] > cape) cape = C.v[k]; }
    if (r >= 50 && d < dR) dR = d;
    if (u >= 75 && d < dU) dU = d;
  }
  const at = (M, x) => M && kn >= 0 && isFinite(M.v[kn]) ? x(M.v[kn]) : null, frac = x => pf.n ? Math.round(100 * pf[x] / pf.n) : 0;
  const pt = Ps && kn >= 0 ? { sn: frac('sn'), ip: frac('ip'), zr: frac('zr'), ra: frac('ra'), here: Pz && Pz.v[kn] >= 0.5 ? 'zr' : Pi && Pi.v[kn] >= 0.5 ? 'ip' : Ps.v[kn] >= 0.5 ? 'sn' : Pr && Pr.v[kn] >= 0.5 ? 'ra' : '' } : null;
  return { id: `${run.day}${p2(run.h)}:${f}`, t: run.ref + f * 36e5, f, rref: run.ref, ref, uh, scg, stg, cpg, srg, shg, cig, s: { r25, r10, u25, u10, cape: Math.round(cape), dR: Math.round(dR), dU: Math.round(dU), lt10: +lt10.toFixed(2), lt25: +lt25.toFixed(2), hl10: +hl10.toFixed(2), hl25: +hl25.toFixed(2), pt,
    env: env && { cape: Math.round(env.cape), srh: Math.round(env.srh), shr: Math.round(env.shr * 1.944), scp: +env.scp.toFixed(1), stp: +env.stp.toFixed(2), cin: at(Cn, Math.round), lcl: at(Zl, v => Z0 ? Math.max(0, Math.round(v - Z0.v[kn])) : null), cape0: at(C, Math.round) } } };
}
async function jHRRR() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const B = hrrrBox(L), key = locKey() + '|' + [B.s, B.n, B.w, B.e].join();
  const runs = await hrrrRuns(); if (!runs.hr) throw new Error('no finished HRRR run yet');
  const want = [], stormy = prStormy(18, 48), hid = (r, f, env) => `${r.day}${p2(r.h)}:${f}${env ? '' : 'n'}`;
  for (let f = 1; f <= 18; f++) want.push([runs.hr, f, f % 3 === 0]);
  const end18 = runs.hr.ref + 18 * 36e5;
  if (runs.ext && stormy) for (let f = 3; f <= 48; f += 3) if (runs.ext.ref + f * 36e5 > end18 + 36e5) want.push([runs.ext, f, stormy]);
  if (key !== HR.key) { HR.key = key; HR.frames = []; HR.grid = null; HR.ext = null; }
  const ext = want.length > 18 ? runs.ext : null, lastT = Math.max(...want.map(([r, f]) => r.ref + f * 36e5));
  const old = HR.frames.slice(), have = new Map(old.map(x => [x.id, x])), got = [], errs = [];
  /* Hours not in yet keep the previous run's frame; the slider stays on the hour being looked at. */
  const publish = () => {
    if (HR.key !== key) throw new Error('location changed');
    const keep = old.filter(o => o.t <= lastT && o.t > Date.now() - 36e5 && !got.some(g => Math.abs(g.t - o.t) < 18e5));
    HR.frames = got.concat(keep).sort((a, b) => a.t - b.t); HR.run = runs.hr; HR.ext = ext;
  };
  for (const [r, f, env] of want) { const x = have.get(hid(r, f, true)) || (env ? null : have.get(hid(r, f, false))); if (x) got.push(x); }
  const todo = want.filter(([r, f, env]) => !got.some(x => x.id === hid(r, f, true) || (!env && x.id === hid(r, f, false)))), prog = HR.prog = { done: got.length, of: want.length };
  let i = 0, fresh = 0;
  const worker = async () => {
    while (i < todo.length) {
      const [r, f, env] = todo[i++];
      try { const fr = hrrrFrame(await getB(hrrrUrl(r, f, B, env)), r, f); fr.id = hid(r, f, env); got.push(fr); prog.done = got.length; if (++fresh % 6 === 3) publish(); } catch (e) { errs.push(e.message); if (nmPaused()) i = todo.length; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (HR.prog === prog) HR.prog = null;
  if (!got.length) throw new Error(errs[0] || 'HRRR download failed');
  publish(); HR.miss = want.length - got.length;
  /* Missing hours: try again in 90 seconds (or when NOAA's pause ends) instead of waiting for the next run */
  if (HR.tref !== runs.hr.ref) { HR.tref = runs.hr.ref; HR.tries = 0; }
  if (HR.miss && HR.tries < 5) { HR.tries++; setTimeout(() => { ST.hrrr.tried = 1; tick(); }, Math.max(9e4, nmS().until - Date.now() + 5e3)); } else if (!HR.miss) HR.tries = 0;
  return { run: runs.hr.ref, ext: ext ? ext.ref : null, n: got.length, miss: HR.miss, last: HR.frames[HR.frames.length - 1].t };
}
/* The storm-ingredient frame nearest a time (they come every third hour). */
const envFrame = t => { let b = null, bd = Infinity; for (const fr of HR.frames) if (fr.s.env) { const d = Math.abs(fr.t - t); if (d < bd) { bd = d; b = fr; } } return b && bd <= 2 * 36e5 ? b : null; };
const envAt = t => { const f = envFrame(t); return f ? f.s.env : null; };
const frameAt = t => { let b = null, bd = Infinity; for (const fr of HR.frames) { const d = Math.abs(fr.t - t); if (d < bd) { bd = d; b = fr; } } return b && bd <= (b.f > 18 ? 1.6 : 0.6) * 36e5 ? b : null; };

/* ---------- 5.0: more NOAA and ECMWF data for the prediction engine ---------- */
/* Byte ranges of one big file (several ranges come back as one multipart answer; grib2() finds each message by its header). */
function getBR(url, range) { return isNM(url) ? nmGet('r', url, range) : getBR0(url, range); }
function getBR0(url, range) {
  if (window.NativeNet && NativeNet.getBinRange) return new Promise((res, rej) => {
    const id = 'b' + (++rq);
    const done = b => { try { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); res(u.buffer); } catch (e) { rej(e); } };
    pend[id] = { res: done, rej, to: setTimeout(() => { if (pend[id]) { delete pend[id]; rej(new Error('timeout')); } }, 120000) };
    NativeNet.getBinRange(id, url, range);
  });
  if (window.NativeNet) return Promise.reject(new Error('this needs the 5.0 app'));
  return fetch(url, { headers: { Range: 'bytes=' + range } }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
}
/* Ranges for the messages of a NOAA .idx inventory whose line matches one of the patterns */
function idxRanges(idx, pats) {
  const ls = String(idx).trim().split('\n').map(l => l.split(':')), out = [];
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i].join(':'), k = pats.findIndex(p => p.test(l)); if (k < 0) continue;
    const a = +ls[i][1], b = i + 1 < ls.length ? +ls[i + 1][1] - 1 : '';
    out.push(`${a}-${b}`);
  }
  return out;
}
/* Nearest point of a regular lat/lon grid (GRIB2 template 3.0) */
function llIdx(m, la, lo) {
  const x = (((lo - m.lo1) % 360) + 360) % 360, i = Math.round(x / m.di), j = Math.round((m.scan & 64 ? la - m.la1 : m.la1 - la) / m.dj);
  return i < 0 || j < 0 || i >= m.nx || j >= m.ny ? -1 : j * m.nx + i;
}
/* Grid position of a lat/lon on a Lambert conformal grid (GRIB2 template 3.30), as in lccPoints */
function lccIJ(m, la, lo) {
  const rad = Math.PI / 180, R = m.R, f1 = m.latin1 * rad, f2 = m.latin2 * rad;
  const n = Math.abs(f1 - f2) < 1e-9 ? Math.sin(f1) : Math.log(Math.cos(f1) / Math.cos(f2)) / Math.log(Math.tan(Math.PI / 4 + f2 / 2) / Math.tan(Math.PI / 4 + f1 / 2));
  const Fv = Math.cos(f1) * Math.pow(Math.tan(Math.PI / 4 + f1 / 2), n) / n, rho = f => R * Fv / Math.pow(Math.tan(Math.PI / 4 + f * rad / 2), n);
  const lov = m.lov > 180 ? m.lov - 360 : m.lov, lo1 = m.lo1 > 180 ? m.lo1 - 360 : m.lo1, r0 = rho(m.lad);
  const fwd = (a, o) => { const r = rho(a), t = n * (o - lov) * rad; return [r * Math.sin(t), r0 - r * Math.cos(t)]; };
  const [x0, y0] = fwd(m.la1, lo1), [x, y] = fwd(la, lo > 180 ? lo - 360 : lo), sx = m.scan & 128 ? -1 : 1, sy = m.scan & 64 ? 1 : -1;
  return [sx * (x - x0) / m.dx, sy * (y - y0) / m.dy];
}
/* Value at the grid point nearest the location (small NOMADS subregions) */
function g2near(m, L) {
  if (m.tmpl3 === 0) { const k = llIdx(m, L.lat, L.lon); return k < 0 ? NaN : m.v[k]; }
  const [i, j] = lccIJ(m, L.lat, L.lon), ii = Math.max(0, Math.min(m.nx - 1, Math.round(i))), jj = Math.max(0, Math.min(m.ny - 1, Math.round(j)));
  return m.v[jj * m.nx + ii];
}
const k2f = k => (k - 273.15) * 1.8 + 32, ms2mph = v => v * 2.23694;

/* National Blend of Models (NOAA/NWS): the hourly blend for this spot, 72 hours. A few kilobytes per hour from NOAA's filter. */
const NBMF = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_blend.pl', NBMP = 'https://nomads.ncep.noaa.gov/pub/data/nccf/com/blend/prod/';
const NBMH = [...Array.from({ length: 24 }, (_, i) => i + 1), ...Array.from({ length: 16 }, (_, i) => 27 + i * 3)];
async function nbmRun() {
  const now = Date.now();
  for (let back = 1; back <= 14; back++) {
    const t = now - back * 36e5, h = new Date(t).getUTCHours(); if (h % 6 !== 1) continue; // 01, 07, 13, 19 UTC reach 264 h
    const day = utcDay(t), hh = p2(h);
    try { await get(`${NBMP}blend.${day}/${hh}/core/blend.t${hh}z.core.f072.co.grib2.idx`); return { day, hh, ref: Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), h) }; } catch (e) { if (!/HTTP 404/.test(e.message)) throw e; }
  }
  throw new Error('no finished NBM run yet');
}
function nbmParse(buf, L) {
  const r = {};
  for (const m of grib2(buf)) {
    const v = g2near(m, L); if (!isFinite(v)) continue;
    const c = m.cat, n = m.num, t4 = m.tmpl4;
    if (c === 0 && n === 0 && m.surf === 103 && t4 === 0) r.T = Math.round(k2f(v));
    else if (c === 0 && n === 6 && t4 === 0) r.Td = Math.round(k2f(v));
    else if (c === 2 && n === 22 && t4 === 0) r.G = Math.round(ms2mph(v));
    else if (c === 1 && n === 8 && t4 === 8) { r.q = v / 25.4; r.qh = m.te ? Math.round((m.te - m.ref) / 36e5 - m.ft) || 1 : 1; }
    else if (c === 1 && n === 8 && t4 === 9 && m.pt === 1) r.pop = Math.round(v);
    else if (c === 1 && n === 19 && t4 === 5 && m.pt === 2) { const lo = m.plo; if (lo === 1) r.pr = Math.round(v); else if (lo === 3) r.pz = Math.round(v); else if (lo === 5) r.ps = Math.round(v); else if (lo === 8) r.pp = Math.round(v); }
    else if (c === 19 && n === 2 && t4 === 8) r.ts = Math.round(v);
    else if (c === 1 && n === 29 && t4 === 8) r.sn = v * 39.37;
    else if (c === 1 && n === 228 && t4 === 8) r.ic = v / 25.4;
  }
  return r;
}
const NBP = { key: '', h: {} };
async function jNBM() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const run = await nbmRun(), prev = ST.nbm.d && ST.nbm.d.loc === locKey() && ST.nbm.d.run === run.ref && !ST.nbm.d.part && ST.nbm.d.h.filter(x => x.T != null).length >= 12 ? ST.nbm.d : null;
  if (prev) return prev;
  const pk = locKey() + '|' + run.ref; if (NBP.key !== pk) { NBP.key = pk; NBP.h = {}; }
  const B = `&subregion=&toplat=${(L.lat + 0.05).toFixed(3)}&leftlon=${(L.lon - 0.05).toFixed(3)}&rightlon=${(L.lon + 0.05).toFixed(3)}&bottomlat=${(L.lat - 0.05).toFixed(3)}`;
  const V = 'var_TMP=on&var_DPT=on&var_GUST=on&var_APCP=on&var_PTYPE=on&var_TSTM=on&var_ASNOW=on&var_FICEAC=on&lev_2_m_above_ground=on&lev_10_m_above_ground=on&lev_surface=on';
  const errs = []; let i = 0;
  const worker = async () => { while (i < NBMH.length && !nmPaused()) { const f = NBMH[i++]; if (NBP.key !== pk) return; if (NBP.h[f]) continue; const ff = String(f).padStart(3, '0'); try { const r = nbmParse(await getB(`${NBMF}?dir=%2Fblend.${run.day}%2F${run.hh}%2Fcore&file=blend.t${run.hh}z.core.f${ff}.co.grib2&${V}${B}`), L); if (r.T == null) throw new Error('empty NBM answer'); r.t = run.ref + f * 36e5; NBP.h[f] = r; } catch (e) { errs.push(e.message); } } };
  await Promise.all([worker(), worker(), worker()]);
  if (NBP.key !== pk) throw new Error('location changed');
  const h = Object.values(NBP.h); if (h.length < 12) throw new Error(errs[0] || (nmPaused() ? nmMsg() : 'NBM download failed'));
  return { loc: locKey(), run: run.ref, part: h.length < NBMH.length - 3, h: h.sort((a, b) => a.t - b.t) };
}
const NBD = () => ST.nbm.d && ST.nbm.d.loc === locKey() ? ST.nbm.d : null;
/* Winter precipitation possible in the next 48 hours (NOAA blend odds or NWS snow and ice totals) */
function wintry48() {
  const now = Date.now(), e = now + 48 * 36e5, nb = nbmWin(now, e), g = ST.grid.d;
  if (nb && nb.pop >= 15 && (nb.pz >= 20 || nb.pp >= 20 || nb.ps >= 30)) return true;
  return !!(g && ((g.snow && sumWin(g.snow, now, e) >= 0.1) || (g.ice && sumWin(g.ice, now, e) >= 0.01)));
}
/* NBM over a time window: max thunder, max chance of precipitation, conditional precipitation-type odds, totals */
function nbmWin(a, b) {
  const d = NBD(); if (!d) return null;
  const H = d.h.filter(x => x.t > a && x.t - (x.qh || 1) * 36e5 < b); if (!H.length) return null;
  const mx = k => Math.max(0, ...H.map(x => x[k] || 0)), wet = H.filter(x => (x.pop || 0) >= 15);
  const mw = k => Math.max(0, ...wet.map(x => x[k] || 0));
  return { ts: mx('ts'), pop: mx('pop'), pz: mw('pz'), pp: mw('pp'), ps: mw('ps'), pr: mw('pr'), q: H.reduce((s, x) => s + (x.q || 0), 0), sn: H.reduce((s, x) => s + (x.sn || 0), 0), ic: H.reduce((s, x) => s + (x.ic || 0), 0),
    hi: Math.max(...H.map(x => x.T ?? -99)), lo: Math.min(...H.map(x => x.T ?? 199)), G: H.some(x => x.G != null) ? mx('G') : null };
}

/* RTMA (NOAA/NWS Real-Time Mesoscale Analysis): the hourly 2.5 km analysis at this spot, the answer key for temperature and wind.
   (URMA is the same analysis rerun 6 hours later; NOAA's filter only serves RTMA for a single spot.) */
const RTMAF = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_rtma2p5.pl';
async function jRTMA() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const Lr = lrn(), rt = Lr.rt || (Lr.rt = {}), H0 = Math.floor(Date.now() / 36e5);
  const B = `&subregion=&toplat=${(L.lat + 0.03).toFixed(3)}&leftlon=${(L.lon - 0.03).toFixed(3)}&rightlon=${(L.lon + 0.03).toFixed(3)}&bottomlat=${(L.lat - 0.03).toFixed(3)}`;
  const want = []; for (let i = 1; i <= 36; i++) if (!rt[H0 - i]) want.push(H0 - i);
  let got = 0, miss = 0, bad = null;
  const list = want.slice(0, Object.keys(rt).length < 6 ? 24 : 8);
  const one = async hk => {
    const t = hk * 36e5, day = utcDay(t), hh = p2(new Date(t).getUTCHours());
    try {
      const ms = grib2(await getB(`${RTMAF}?dir=%2Frtma2p5.${day}&file=rtma2p5.t${hh}z.2dvaranl_ndfd.grb2_wexp&var_TMP=on&var_DPT=on&var_WIND=on&var_GUST=on&lev_2_m_above_ground=on&lev_10_m_above_ground=on${B}`));
      const f = (c, n) => { const m = ms.find(x => x.cat === c && x.num === n); return m ? g2near(m, L) : NaN; };
      const T = f(0, 0), Td = f(0, 6), W = f(2, 1), G = f(2, 22);
      if (!isFinite(T)) { miss++; return; }
      rt[hk] = [Math.round(k2f(T) * 10) / 10, isFinite(Td) ? Math.round(k2f(Td)) : null, isFinite(W) ? Math.round(ms2mph(W)) : null, isFinite(G) ? Math.round(ms2mph(G)) : null]; got++;
    } catch (e) { miss++; if (!/HTTP 404|not present/.test(e.message)) bad = e; }
  };
  let qi = 0; const worker = async () => { while (qi < list.length) await one(list[qi++]); };
  await Promise.all([worker(), worker(), worker()]);
  if (!got && bad) throw bad;
  for (const k of Object.keys(rt)) if (+k < H0 - 96) delete rt[k];
  rtDays(Lr); lrnSave(); LWM.k = '';
  return { loc: locKey(), got, miss, n: Object.keys(rt).length, at: Date.now() };
}
/* Daily highs, lows and peak gust from the hourly analyses (same windows the NWS uses: day 7 AM to 7 PM, night 7 PM to 8 AM) */
function rtDays(Lr) {
  const rt = Lr.rt || {}, hrs = Object.keys(rt).map(Number), today = dayKey(Date.now());
  const keys = [...new Set(hrs.map(h => dayKey(h * 36e5)))].filter(k => k < today);
  for (const k of keys) {
    const d = Lr.days[k] || (Lr.days[k] = {}); if (d.ob && d.ob.n >= 22) continue;
    const a = dayStart(k), H = h => rt[Math.round(h / 36e5)], span = (x, y) => { const o = []; for (let t = a + x * 36e5; t <= a + y * 36e5; t += 36e5) { const r = H(t); if (r) o.push(r); } return o; };
    const day = span(7, 19), nite = span(19, 32), all = span(0, 23);
    if (all.length < 18 || day.length < 10) continue;
    d.ob = { hi: Math.max(...day.map(r => r[0])), lo: nite.length >= 10 ? Math.min(...nite.map(r => r[0])) : null, gx: Math.max(0, ...all.map(r => r[3] || 0)), n: all.length };
  }
}

/* MRMS FLASH (NOAA/NSSL): radar rain against flash flood guidance, a runoff model and how soaked the soil is */
const FLASHD = 'https://mrms.ncep.noaa.gov/2D/FLASH/';
const flashFile = p => `${FLASHD}${p}/MRMS_FLASH_${p}.latest.grib2.gz`;
function flashWanted() {
  if (!LX()) return false;
  const q = ST.qpe.d && ST.qpe.d.loc === locKey() ? ST.qpe.d : null, e = ST.ero.d, g = ST.grid.d, now = Date.now();
  if ((D_last.metro || []).some(p => /Flood/.test(p.event))) return !freshFor('flash', 10 * 6e4);
  const wet = (q && ((q.h1 || 0) >= 0.1 || (q.h24 || 0) >= 0.75)) || (e && e[0] && e[0].cat) || (g && g.qpf && sumWin(g.qpf, now, now + 6 * 36e5) >= 0.25);
  return wet ? !freshFor('flash', 20 * 6e4) : !freshFor('flash', 6 * 36e5);
}
async function jFlash() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const prev = ST.flash.d && ST.flash.d.loc === locKey() ? ST.flash.d : {}, out = { loc: locKey(), at: Date.now() };
  const r = await meshAt(await getB(flashFile('QPE_FFGMAX')), L.lat, L.lon, 10, 1);
  out.rr = r.here; out.rrB = r.best; out.rt = r.ref;
  const wet = r.best && r.best.in >= 25;
  if (wet || (D_last.metro || []).some(p => /Flood/.test(p.event))) { const u = await meshAt(await getB(flashFile('CREST_MAXUNITSTREAMFLOW')), L.lat, L.lon, 10, 1); out.us = u.here; out.usB = u.best; }
  if (nat('metered') !== true && (!prev.st || Date.now() - prev.st > 6 * 36e5)) { const s = await meshAt(await getB(flashFile('CREST_MAXSOILSAT')), L.lat, L.lon, 2, 1); out.soil = s.best ? Math.round(s.best.in) : 0; out.st = Date.now(); }
  else if (prev.st) { out.soil = prev.soil; out.st = prev.st; }
  return out;
}
const FLD = () => ST.flash.d && ST.flash.d.loc === locKey() ? ST.flash.d : null;

/* REFS (NOAA's Rapid Refresh Forecast System ensemble, which replaced HREF): chances from many model runs, every 3 hours to 48 hours.
   Only the needed fields are downloaded (byte ranges), kept for a box about 180 miles across around this spot. */
const REFSD = 'https://nomads.ncep.noaa.gov/pub/data/nccf/com/refs/prod/';
const RFW = [['u25', /:MXUPHL:5000-2000 m above ground:[^:]*:prob >25:/], ['u75', /:MXUPHL:5000-2000 m above ground:[^:]*:prob >75:/], ['lt', /:LTNG:entire atmosphere:[^:]*:prob >/], ['r40', /:REFC:[^:]*:[^:]*:prob >40:/], ['zr', /:CFRZR:surface:/], ['sn', /:CSNOW:surface:/], ['ip', /:CICEP:surface:/]];
const RF = { key: '', run: null, box: null, steps: [] };
async function refsRun() {
  const now = Date.now();
  for (let back = 0; back < 6; back++) {
    const t = now - 3 * 36e5 - back * 6 * 36e5, h = Math.floor(new Date(t).getUTCHours() / 6) * 6, day = utcDay(t), hh = p2(h);
    try { await get(`${REFSD}refs.${day}/${hh}/ensprod/refs.t${hh}z.prob.f48.conus.grib2.idx`); return { day, hh, ref: Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), h) }; } catch (e) { if (!/HTTP 404/.test(e.message)) throw e; }
  }
  throw new Error('no finished REFS run yet');
}
function refsBox(m, L) {
  const [ic, jc] = lccIJ(m, L.lat, L.lon), i0 = Math.max(0, Math.round(ic) - 30), j0 = Math.max(0, Math.round(jc) - 30), i1 = Math.min(m.nx - 1, Math.round(ic) + 30), j1 = Math.min(m.ny - 1, Math.round(jc) + 30);
  const w = i1 - i0 + 1, h = j1 - j0 + 1, ix = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ix.push((j0 + j) * m.nx + i0 + i);
  return { m: { R: m.R, nx: m.nx, ny: m.ny, la1: m.la1, lo1: m.lo1, lad: m.lad, lov: m.lov, dx: m.dx, dy: m.dy, scan: m.scan, latin1: m.latin1, latin2: m.latin2 }, i0, j0, w, h, ix };
}
async function jREFS() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const run = await refsRun(), key = locKey() + '|' + run.ref;
  if (RF.key === key && RF.steps.length >= 12) return ST.refs.d;
  const steps = RF.key === key ? RF.steps.slice() : [], errs = [];
  for (let f = 3; f <= 48 && !nmPaused(); f += 3) {
    if (steps.some(x => x.t === run.ref + f * 36e5)) continue;
    const u = `${REFSD}refs.${run.day}/${run.hh}/ensprod/refs.t${run.hh}z.prob.f${p2(f)}.conus.grib2`;
    try {
      const rg = idxRanges(await get(u + '.idx'), RFW.map(x => x[1])); if (!rg.length) continue;
      const ms = grib2(await getBR(u, rg.join(',')), m => { if (m.tmpl3 !== 30) return false; const B = RF.box && RF.box.m.nx === m.nx && RF.box.key === key ? RF.box : (RF.box = Object.assign(refsBox(m, L), { key })); return B.ix; }), st = { t: run.ref + f * 36e5, f: {} };
      for (const m of ms) {
        const k = m.cat === 7 && m.num === 199 ? (m.phi >= 75 ? 'u75' : m.phi >= 25 ? 'u25' : null) : m.cat === 17 && m.num === 192 ? 'lt' : m.cat === 16 && m.num === 5 ? (m.phi === 40 ? 'r40' : null) : m.cat === 1 && m.num === 34 ? 'zr' : m.cat === 1 && m.num === 36 ? 'sn' : m.cat === 1 && m.num === 35 ? 'ip' : null;
        if (!k || !m.ix) continue;
        const a = new Uint8Array(m.v.length);
        for (let q = 0; q < a.length; q++) { const v = m.v[q]; a[q] = isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0; }
        st.f[k] = a;
      }
      steps.push(st);
    } catch (e) { errs.push(e.message); }
  }
  if (!steps.length) throw new Error(errs[0] || 'REFS download failed');
  steps.sort((a, b) => a.t - b.t); RF.key = key; RF.run = run.ref; RF.steps = steps;
  if (steps.length < 12 && errs.length) throw new Error(errs[0]);
  const pt = steps.map(s => { const o = { t: s.t }; for (const [k] of RFW) o[k] = refsVal(s, k, L.lat, L.lon, 1); return o; });
  return { loc: locKey(), run: run.ref, pt };
}
/* Chance (%) in the REFS box near a point; r = grid cells around it (3 km each) */
function refsVal(s, k, la, lo, r = 1) {
  const B = RF.box, a = s.f[k]; if (!B || !a) return null;
  const [i, j] = lccIJ(B.m, la, lo), ic = Math.round(i) - B.i0, jc = Math.round(j) - B.j0; let v = null;
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const ii = ic + di, jj = jc + dj; if (ii < 0 || jj < 0 || ii >= B.w || jj >= B.h) continue; v = Math.max(v ?? 0, a[jj * B.w + ii]); }
  return v;
}
const RFD = () => ST.refs.d && ST.refs.d.loc === locKey() ? ST.refs.d : null;
function refsAt(t) { const d = RFD(); if (!d) return null; let b = null, bd = Infinity; for (const x of d.pt) { const dd = Math.abs(x.t - t); if (dd < bd) { bd = dd; b = x; } } return b && bd <= 1.6 * 36e5 ? b : null; }
/* Largest REFS chance near a place over a time span (for the Metroid discussions) */
function refsNear(la, lo, t0, t1, k) { let v = null; for (const s of RF.steps) if (s.t >= t0 - 36e5 && s.t <= t1 + 36e5) { const x = refsVal(s, k, la, lo, 3); if (x != null) v = Math.max(v ?? 0, x); } return v; }

/* ECMWF ensemble (open data, CC BY 4.0): each day's odds of rain or snow and of a warm or cold spell, days 2 to 10.
   The files cover the whole globe (about 20 MB a day), so this runs once a day and only on Wi-Fi. */
const ECD = 'https://data.ecmwf.int/forecasts/';
const ECP = ['tpg1', 'tpg10', 'ptsa_gt_1stdev', 'ptsa_lt_1stdev'];
async function jECE() {
  const L = LX(); if (!L) throw new Error('no location yet');
  let base = null, idx = null, ref = 0;
  for (let back = 0; back < 3 && !idx; back++) {
    const t = Date.now() - 8 * 36e5 - back * 12 * 36e5, h = new Date(t).getUTCHours() >= 12 ? 12 : 0, day = utcDay(t);
    base = `${ECD}${day}/${p2(h)}z/ifs/0p25/enfo/${day}${p2(h)}0000-240h-enfo-ep`; ref = Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), h);
    if (ST.ece.d && ST.ece.d.loc === locKey() && ST.ece.d.base === base) return ST.ece.d;
    try { idx = await get(base + '.index'); } catch (e) { if (!/HTTP 404/.test(e.message)) throw e; }
  }
  if (!idx) throw new Error('no finished ECMWF ensemble yet');
  const rows = idx.trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(r => r && ECP.includes(r.param) && (r.param.startsWith('tp') ? /^\d+-\d+$/.test(r.step) && +r.step.split('-')[0] % 24 === 0 && +r.step.split('-')[0] >= 24 : +r.step % 24 === 0 && +r.step >= 48));
  const days = {}, keep = m => { const k = llIdx(m, L.lat, L.lon); return k < 0 ? false : [k]; };
  for (const p of ECP) {
    const rs = rows.filter(r => r.param === p); if (!rs.length) continue;
    const ms = grib2(await getBR(base + '.grib2', rs.map(r => `${r._offset}-${r._offset + r._length - 1}`).join(',')), keep);
    for (const m of ms) {
      const v = m.v[0]; if (!isFinite(v) || !m.te) continue;
      const mid = p.startsWith('tp') ? m.te - 12 * 36e5 : m.te - 6 * 36e5, k = dayKey(mid), d = days[k] || (days[k] = { k });
      d[p === 'tpg1' ? 'p1' : p === 'tpg10' ? 'p10' : p === 'ptsa_gt_1stdev' ? 'warm' : 'cold'] = Math.round(v);
    }
  }
  const out = Object.values(days).sort((a, b) => a.k < b.k ? -1 : 1);
  if (!out.length) throw new Error('ECMWF ensemble data unreadable');
  return { loc: locKey(), base, run: ref, days: out };
}
const ECED = () => ST.ece.d && ST.ece.d.loc === locKey() ? ST.ece.d : null;

/* SPC's machine-learning guidance from the GEFS ensemble: odds of severe storms, tornadoes, hail and wind within 25 miles, days 2 to 8 */
const GMLD = 'https://nomads.ncep.noaa.gov/pub/data/nccf/com/spc_post/prod/';
async function jGML() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const now = Date.now();
  for (let back = 0; back < 4; back++) {
    const t = now - 6 * 36e5 - back * 12 * 36e5, h = new Date(t).getUTCHours() >= 12 ? 12 : 0, day = utcDay(t), hh = p2(h);
    const dir = `${GMLD}spc_post.${day}/gefs_mlp/spc_post.t${hh}z.gefsmlp_`, ref = Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8), h);
    if (ST.gml.d && ST.gml.d.loc === locKey() && ST.gml.d.run === ref && Object.keys(ST.gml.d.d).length) return ST.gml.d;
    const files = h ? [['tor', [48, 72]], ['hail', [48, 72]], ['wind', [48, 72]], ['severe', [72, 96, 120, 144, 168, 192]]] : [['tor', [36, 60, 84]], ['hail', [36, 60, 84]], ['wind', [36, 60, 84]], ['severe', [84, 108, 132, 156, 180, 204]]];
    try { await getB(`${dir}tor_std.f0${h ? 48 : 36}.grib2`); } catch (e) { if (/HTTP 404/.test(e.message)) continue; throw e; }
    const d = {}, todo = files.flatMap(([kind, fs]) => fs.map(f => [kind, f]));
    let qi = 0; const worker = async () => { while (qi < todo.length) { const [kind, f] = todo[qi++];
      try {
        const m = grib2(await getB(`${dir}${kind}_std.f${String(f).padStart(3, '0')}.grib2`))[0]; if (!m || !m.te) continue;
        let v = 0; const k0 = llIdx(m, L.lat, L.lon); if (k0 < 0) continue;
        for (const dj of [-1, 0, 1]) for (const di of [-1, 0, 1]) { const k = k0 + dj * m.nx + di; if (k >= 0 && k < m.v.length && isFinite(m.v[k])) v = Math.max(v, m.v[k]); }
        const k = dayKey(m.te - 18 * 36e5), x = d[k] || (d[k] = {}); x[kind === 'severe' ? 'sev' : kind] = Math.round(v * 10) / 10;
      } catch (e) {}
    } };
    await Promise.all([worker(), worker(), worker()]);
    if (!Object.keys(d).length) throw new Error(nmPaused() ? nmMsg() : 'SPC machine-learning files unreadable');
    for (const x of Object.values(d)) if (x.sev == null && (x.tor != null || x.hail != null || x.wind != null)) x.sev = Math.round(100 * (1 - (1 - (x.tor || 0) / 100) * (1 - (x.hail || 0) / 100) * (1 - (x.wind || 0) / 100)) * 10) / 10;
    return { loc: locKey(), run: ref, d };
  }
  throw new Error('no SPC machine-learning run yet');
}
const gmlFor = k => { const g = ST.gml.d; return g && g.loc === locKey() ? g.d[k] || null : null; };

/* ---------- ProbSevere v3: NOAA's machine-learning odds for each live storm, next 60 minutes ---------- */
const PS = { file: '', hist: {}, loc: '', old: '' };
const psTime = v => Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(8, 10), +v.slice(10, 12), +v.slice(12, 14));
/* 5.0.2: where each storm was over the last 25 minutes, in miles east and north of you, with NOAA's motion for it */
function psNote(j, t, L) {
  const cl = Math.cos(L.lat * Math.PI / 180);
  for (const f of j.features || []) {
    const p = f.properties || {}, c = psCenter(f.geometry); if (!c) continue;
    const de = (c[0] - L.lon) * cl * 69.1, dn = (c[1] - L.lat) * 69.1, id = String(p.ID); if (Math.hypot(de, dn) > 200) continue;
    const h = PS.hist[id] || (PS.hist[id] = []); if (h.some(x => x.t === t)) continue;
    h.push({ t, de, dn, ve: +p.MOTION_EAST || 0, vn: -(+p.MOTION_SOUTH || 0) }); h.sort((a, b) => b.t - a.t);
  }
}
/* A storm's motion: NOAA's own motion averaged with how far the storm really moved over the last 8 to 20 minutes. Checked on
   four Oklahoma outbreaks, that lands about a quarter closer an hour out. A big disagreement means storms merged or split. */
function psMotion(h) {
  const l = h.slice(0, 4), ve = l.reduce((s, x) => s + x.ve, 0) / l.length, vn = l.reduce((s, x) => s + x.vn, 0) / l.length;
  const old = h.filter(x => h[0].t - x.t >= 8 * 6e4 && h[0].t - x.t <= 20 * 6e4).pop(); if (!old) return [ve, vn];
  const k = 1609.34 / ((h[0].t - old.t) / 1000), me = (h[0].de - old.de) * k, mn = (h[0].dn - old.dn) * k;
  return Math.hypot(me - ve, mn - vn) > 0.6 * Math.max(8, Math.hypot(ve, vn)) ? [ve, vn] : [(me + ve) / 2, (mn + vn) / 2];
}
async function jPS() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const ls = [...(await get(PSDIR + '?C=M;O=D')).matchAll(/MRMS_PROBSEVERE_(\d{8})_(\d{6})\.json/g)], m = ls[0];
  if (!m) throw new Error('no ProbSevere file listed');
  if (m[0] === PS.file && ST.ps.d && ST.ps.d.loc === locKey()) return ST.ps.d;
  if (PS.loc !== locKey()) { PS.loc = locKey(); PS.hist = {}; PS.old = ''; }
  const j = await getJ(PSDIR + m[0]), cl = Math.cos(L.lat * Math.PI / 180), out = [], seen = {}, valid = psTime(m[1] + m[2]);
  psNote(j, valid, L);
  /* Just opened with storms around: one earlier file shows how far they have really moved */
  const near = Object.values(PS.hist).some(h => Math.hypot(h[0].de, h[0].dn) <= 120), span = Math.max(0, ...Object.values(PS.hist).map(h => h[0].t - h[h.length - 1].t));
  if (near && span < 8 * 6e4 && PS.old !== m[1] + m[2].slice(0, 3)) {
    PS.old = m[1] + m[2].slice(0, 3);
    const o = ls.find(x => { const a = valid - psTime(x[1] + x[2]); return a >= 11 * 6e4 && a <= 19 * 6e4; });
    if (o) try { psNote(await getJ(PSDIR + o[0]), psTime(o[1] + o[2]), L); } catch (e) {}
  }
  for (const f of j.features || []) {
    const p = f.properties || {}, c = psCenter(f.geometry), la = c ? c[1] : +p.MLAT, lo = c ? c[0] : +p.MLON; if (!isFinite(la) || !isFinite(lo)) continue;
    const de = (lo - L.lon) * cl * 69.1, dn = (la - L.lat) * 69.1, d = Math.hypot(de, dn); if (d > 160) continue;
    const id = String(p.ID), h = PS.hist[id] = (PS.hist[id] || [{ t: valid, de, dn, ve: +p.MOTION_EAST || 0, vn: -(+p.MOTION_SOUTH || 0) }]).filter(x => valid - x.t <= 25 * 6e4); seen[id] = 1;
    const [ve, vn] = psMotion(h), poly = psRing(f.geometry).map(q => [(q[0] - L.lon) * cl * 69.1, (q[1] - L.lat) * 69.1]);
    out.push({ id, la, lo, d, de, dn, ve, vn, poly, valid, ps: +p.ProbSevere || 0, ph: +p.ProbHail || 0, pw: +p.ProbWind || 0, pt: +p.ProbTor || 0, mesh: +p.MESH || 0, ref: +p.COMPREF || 0, cape: +p.MLCAPE || 0, shear: +p.EBSHEAR || 0, srh: +p.SRH01KM || 0, geom: f.geometry });
  }
  for (const k in PS.hist) if (!seen[k]) delete PS.hist[k];
  PS.file = m[0]; setTimeout(() => { if (mapOpen() && mlOn('rot') && rotWanted() && !ST.rot.busy) { ST.rot.tried = 1; tick(); } }, 300); // rotation as soon as the storms are known
  return { loc: locKey(), valid, storms: out };
}
/* Storm center from its outline: the live files round MLON to whole degrees, so average the ring's corners instead. */
function psRing(g) {
  let r = (g && g.coordinates) || [];
  while (Array.isArray(r[0]) && Array.isArray(r[0][0])) r = r[0];
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r = r.slice(0, -1);
  return r;
}
function psCenter(g) {
  const r = psRing(g); let x = 0, y = 0, n = 0;
  for (const q of r) if (isFinite(q[0]) && isFinite(q[1])) { x += +q[0]; y += +q[1]; n++; }
  return n ? [x / n, y / n] : null;
}
/* Distance in miles from you to a storm's outline moved by (x, y); 0 when you are inside it */
function psEdge(P, x, y) {
  let best = Infinity, ins = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[j][0] + x, ay = P[j][1] + y, bx = P[i][0] + x, by = P[i][1] + y, dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    const t = l > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0; best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    if ((ay > 0) !== (by > 0) && -ay * dx / dy + ax > 0) ins = !ins;
  }
  return ins ? 0 : best;
}
/* Where a storm goes in the next hour relative to you (storm motion in m/s; distances in miles; times from now, not from when
   the radar saw it). `eta` is when its front edge reaches you, with room for error that grows with the distance it still has to
   travel. The storm's middle, used before 5.0.2, gave times about 13 minutes too late. */
function psPath(s) {
  const mpm = 2.23694 / 60, ve = s.ve * mpm, vn = s.vn * mpm, vv = ve * ve + vn * vn, sp1 = Math.sqrt(vv), age = Math.max(0, Math.min(20, (Date.now() - (s.valid || Date.now())) / 6e4));
  const de = s.de + ve * age, dn = s.dn + vn * age, tmin = vv > 1e-6 ? Math.max(0, Math.min(60, -(de * ve + dn * vn) / vv)) : 0;
  const P = s.poly && s.poly.length >= 3 ? s.poly : [[s.de - 2, s.dn - 2], [s.de + 2, s.dn - 2], [s.de + 2, s.dn + 2], [s.de - 2, s.dn + 2]];
  let eta = null; for (let t = 0; t <= 60; t++) if (psEdge(P, ve * (age + t), vn * (age + t)) <= 3 + 0.14 * sp1 * (age + t)) { eta = t; break; }
  return { mph: sp1 * 60, dir: (Math.atan2(ve, vn) * 180 / Math.PI + 360) % 360, tmin, dmin: Math.hypot(de + ve * tmin, dn + vn * tmin), eta, edge: psEdge(P, ve * age, vn * age), over: psEdge(P, ve * age, vn * age) <= 3, d: Math.hypot(de, dn), de, dn, age };
}
/* The spread that held 80% of real arrivals in the same check */
const ETALO = [[0, 0], [5, 3], [15, 6], [25, 10], [37, 18], [53, 26]], ETAHI = [[0, 5], [15, 8], [25, 10], [40, 10], [60, 6]];
const psEta = e => { if (e <= 5) return 'any minute now'; const a = Math.max(0, Math.round(e - lerpT(ETALO, e))), b = Math.round(e + lerpT(ETAHI, e)); return `in about ${e} min (${a} to ${b})`; };
const psOld = () => ST.ps.d ? Math.round((Date.now() - ST.ps.d.valid) / 6e4) : 0;
const psStorms = () => ((ST.ps.d && ST.ps.d.loc === locKey() && ST.ps.d.storms) || []).map(s => Object.assign({ path: psPath(s) }, s));
function psNow() {
  const r = { p: 0, t: 0, h: 0, w: 0, s: null };
  if (!ST.ps.d || Date.now() - ST.ps.d.valid > 20 * 6e4) return r;
  for (const s of psStorms()) if (s.path.eta != null) { if (s.ps / 100 > r.p) { r.p = s.ps / 100; r.s = s; } r.t = Math.max(r.t, s.pt / 100); r.h = Math.max(r.h, s.ph / 100); r.w = Math.max(r.w, s.pw / 100); }
  return r;
}

/* ---------- SPC days 4 to 8 ---------- */
async function jSPC48() {
  const r = await Promise.all([4, 5, 6, 7, 8].map(d => getJ(`${SPC}exper/day4-8/day${d}prob.lyr.geojson`, null)));
  if (!r.some(Boolean)) throw new Error('SPC day 4–8 outlook unreachable');
  const d1 = ST.spc.d && ST.spc.d[0] && ST.spc.d[0].valid, base = d1 || (() => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - (n.getUTCHours() < 12 ? 1 : 0), 12); })();
  return r.map((gj, i) => { const m = gj ? spcMeta(gj) : {}, v = m.valid || base + (i + 3) * 864e5; return { day: i + 4, p: gj ? probAt(gj).p : 0, valid: v, expire: m.expire || v + 864e5 }; });
}
function spcFor(t) {
  const s = ST.spc.d || [];
  for (const i of [3, 0, 1, 2]) {
    const d = s[i]; if (!d || !d.valid || t < d.valid || t >= d.expire) continue;
    const P = k => (d[k] && d[k].p) || 0;
    return { u: d.u, day: i === 3 ? 1 : i + 1, cat: d.cat, t: P('torn'), w: P('wind'), h: P('hail'), any: i === 2 ? P('any') : Math.max(P('torn'), P('wind'), P('hail')), sig: !!['torn', 'wind', 'hail', 'any'].some(k => d[k] && d[k].sig) };
  }
  for (const d of ST.spc48.d || []) if (d.valid && t >= d.valid && t < d.expire) return { day: d.day, cat: null, t: 0, w: 0, h: 0, any: d.p, sig: false };
  return null;
}
/* Is there any sign of storms between a and b hours from now? Decides whether model data is worth downloading. */
function prStormy(a = 0, b = 48) {
  const now = Date.now(), g = ST.grid.d, t0 = now + a * 36e5, t1 = now + b * 36e5;
  if (g && g.thunder && maxWin(g.thunder, t0, t1) >= 15) return true;
  for (let t = t0; t < t1; t += 3 * 36e5) { const s = spcFor(t); if (s && (s.cat || s.any)) return true; }
  return a === 0 && (D_last.metro || []).some(p => /Tornado|Severe Thunderstorm|Flash Flood/.test(p.event));
}

/* ---------- the blend ---------- */
const lerpT = (tb, x) => { if (x <= tb[0][0]) return tb[0][1]; for (let i = 1; i < tb.length; i++) if (x <= tb[i][0]) { const [a, va] = tb[i - 1], [b, vb] = tb[i]; return va + (vb - va) * (x - a) / (b - a); } return tb[tb.length - 1][1]; };
const REFP = [[35, 0], [40, 0.3], [45, 0.5], [50, 0.7], [55, 0.85], [60, 0.9]];
const UHP = [[0, 0], [25, 0.03], [75, 0.12], [150, 0.25], [300, 0.4]];
const SCPP = [[0, 0], [1, 0.04], [2, 0.08], [4, 0.15], [8, 0.25]], STPP = [[0, 0], [0.5, 0.01], [1, 0.03], [2, 0.06], [4, 0.12]];
/* 5.0: HRRR lightning threat (flashes per km² per 5 min within 10 mi) and hail size at the ground (inches, within 25 mi) */
const LTP = [[0, 0], [0.02, 0.15], [0.1, 0.4], [0.5, 0.65], [2, 0.8]], HLP = [[0, 0], [0.5, 0.02], [0.75, 0.05], [1, 0.1], [1.5, 0.2], [2, 0.3]];
const nbmAt = t => { const d = NBD(); if (!d) return null; const x = d.h.find(r => Math.abs(r.t - t) < 18e5 && (r.qh || 1) === 1); return x || null; };
/* Sources overlap (SPC already weighs the same models), so the strongest signal leads and the others add a little. */
const smax = a => { const m = Math.max(0, ...a), t = a.reduce((x, y) => x + y, 0); return Math.min(1, m + 0.25 * (t - m)); };
function plevel(Pt, Sv, tor, sig) {
  if (Sv >= 0.5 || tor >= 0.1 || (sig && Sv >= 0.1)) return 4;
  if (Sv >= 0.15) return 3;
  if (Sv >= 0.05) return 2;
  if (Pt >= 0.15 || Sv >= 0.02) return 1;
  return 0;
}
/* 5.0.2: the wording level. The model and SPC numbers keep their old cutoffs, so nothing is ever rated lower than before; the
   odds corrected by local history run higher (they match what really happened), so they have cutoffs of their own. */
const lvAll = (Pt, raw, cal, tor, sig) => Math.max(plevel(Pt, raw, tor, sig), cal >= 0.62 ? 4 : cal >= 0.28 ? 3 : cal >= 0.1 ? 2 : cal >= 0.02 ? 1 : 0);
const dayKey = t => { const s = fY.format(new Date(t)); return `${s.slice(6, 10)}-${s.slice(0, 2)}-${s.slice(3, 5)}`; };
function dayStart(k) { let t = Date.parse(k + 'T00:00:00Z') - 15 * 36e5; for (let i = 0; i < 40 && dayKey(t) < k; i++) t += 36e5; return t; }
let PMEMO = { k: '', v: null };
function predict() {
  const k = [ST.grid.at, ST.spc.at, ST.spc48.at, ST.hrrr.at, ST.ps.at, ST.nbm.at, ST.refs.at, Math.floor(Date.now() / 6e4), locKey(), (D_last.metro || []).length, LRNK].join('|');
  if (PMEMO.k === k) return PMEMO.v;
  const g = ST.grid.d || {}, now = Date.now(), H0 = Math.floor(now / 36e5) * 36e5, W = learnW(), pn = psNow(), hrs = [];
  for (let i = 0; i < 48; i++) {
    const t = H0 + i * 36e5, e = t + 36e5;
    const nb = nbmAt(e);
    hrs.push({ t, T: g.thunder ? maxWin(g.thunder, t, e) : null, g50: g.pg50 ? maxWin(g.pg50, t, e) : 0, g60: g.pg60 ? maxWin(g.pg60, t, e) : 0, fr: frameAt(e), s: spcFor(t + 18e5), nb: nb && nb.ts != null ? nb.ts : null, rf: refsAt(e) });
  }
  const dmax = {}; hrs.forEach(h => { const d = h.s ? h.s.day : 0; dmax[d] = Math.max(dmax[d] || 0, h.T || 0); });
  hrs.forEach((h, i) => {
    const mt = dmax[h.s ? h.s.day : 0] || 0, shape = mt > 0 ? Math.max(0.3, Math.min(1, (h.T || 0) / mt)) : h.T == null ? 1 : 0.5;
    const cHr = h.fr ? lerpT(REFP, h.fr.s.r10) : 0, cHu = h.fr ? lerpT(UHP, h.fr.s.u25) : 0, cG = Math.max(h.g50 / 100 * 0.4, h.g60 / 100 * 0.8), live = i === 0 ? pn : { p: 0, t: 0, h: 0, w: 0 };
    const S = h.s ? h.s.any / 100 * shape : 0, bin = h.s ? catBin(CATS.indexOf(h.s.cat)) : null, wS = bin != null && bin >= 1 && W.Sc && W.Sc[bin] != null ? W.Sc[bin] : W.S;
    /* Storm ingredients only matter where the model actually makes storms */
    const ev = h.fr ? envAt(h.fr.t) : null, storm = h.fr ? Math.max(cHr, lerpT(REFP, h.fr.s.r25) * 0.6) : 0, cE = ev ? storm * lerpT(SCPP, ev.scp) : 0, cEt = ev ? storm * lerpT(STPP, ev.stp) : 0;
    const cl = W.CL && bin != null && h.s.day <= 3 ? W.CL.ts[bin] : null, cT = cl && cl.n >= 5 ? cl.p * shape : 0;
    /* 5.0.2: SPC's severe odds, never below SPC's own number, and at least how often this risk level brought severe storms here.
       Graded over 2020 to 2026, "30%" days without the history part really happened about 45% of the time. */
    const cv = W.CL && bin != null && bin >= 0 && h.s.day <= 3 ? W.CL.sev[bin] : null, cS = Math.max(S, Math.min(1, S * wS), cv && cv.n >= 5 ? cv.p * shape : 0);
    /* 5.0: HRRR lightning and hail size, the NOAA blend's thunder chance and the REFS ensemble (lightning, rotating storms) */
    const cLt = h.fr && h.fr.s.lt10 != null ? lerpT(LTP, h.fr.s.lt10) : 0, cHl = h.fr && h.fr.s.hl25 != null ? lerpT(HLP, h.fr.s.hl25) : 0, cNb = h.nb != null ? h.nb / 100 : 0;
    const cRt = h.rf ? (h.rf.lt || 0) / 100 : 0, cRf = h.rf ? Math.max((h.rf.u25 || 0) / 200, (h.rf.u75 || 0) / 100) : 0;
    h.comp = { S, Hu: cHu, G: cG, P: live.p, E: cE, Lt: cLt, Hl: cHl, Nb: cNb, Rt: cRt, Rf: cRf };
    h.cHr = cHr; h.env = ev;
    h.Pt = smax([Math.min(1, (h.T || 0) / 100 * W.T), Math.min(1, cHr * W.Hr), live.p, cT, Math.min(1, cLt * W.Lt), Math.min(1, cNb * W.Nb), Math.min(1, cRt * W.Rt)]);
    const oth = [Math.min(1, cHu * W.Hu), Math.min(1, cG * W.G), Math.min(1, cE * W.E), live.p, Math.min(1, cHl * W.Hl), Math.min(1, cRf * W.Rf)];
    h.Sv = smax([cS, ...oth]); h.SvR = smax([Math.max(S, Math.min(1, S * wS)), ...oth]);
    h.tor = Math.max(h.s ? h.s.t / 100 * shape : 0, cHu * 0.4, cEt * W.E, live.t, h.rf ? (h.rf.u75 || 0) / 100 * 0.3 : 0);
    h.hail = Math.max(h.s ? h.s.h / 100 * shape : 0, live.h, cHl);
    h.wind = Math.max(h.s ? h.s.w / 100 * shape : 0, cG, live.w);
    h.lv = lvAll(h.Pt, h.SvR, h.Sv, Math.max(h.s ? h.s.t / 100 * shape : 0, cHu * 0.4, cEt * W.E * 0.8, live.t * 0.5), h.s && h.s.sig && shape >= 0.6);
  });
  /* The peak and its window */
  let pk = 0; hrs.forEach((h, i) => { if (h.lv > hrs[pk].lv) pk = i; });
  const top = hrs[pk].lv; let a = pk, b = pk;
  if (top > 0) { while (a > 0 && hrs[a - 1].lv >= top) a--; while (b < 47 && (hrs[b + 1].lv >= top || (b < 46 && hrs[b + 2].lv >= top))) b++; }
  /* Timing learned here: shift the window when storms have kept arriving earlier or later than forecast */
  const v = { hrs, pk, a, b, top, W, pn, sh: W.tn >= 5 && Math.abs(W.toff) >= 1 ? W.toff * 36e5 : 0 };
  v.why = prWhy(v);
  PMEMO = { k, v };
  try { lrnCapture(v); } catch (e) {}
  return v;
}
const pct = x => Math.round(x * 100) + '%';
/* 4.8: thunder and severe odds within 25 miles for each of the next 5 days: the 48-hour blend for today and tomorrow,
   then SPC's day 3-8 outlooks and the NWS thunder chance, tuned by what each SPC risk level brought here at this time of year. */
let O5M = { k: '', v: null };
/* SPC's highest severe odds for this spot on a day. Learning never takes the app's odds below them. */
const spcAny = k => { const a = dayStart(k), now = Date.now(); let m = 0; for (let h = 0; h < 24; h += 3) { const t = a + h * 36e5; if (t < now - 3 * 36e5) continue; const s = spcFor(t); if (s) m = Math.max(m, s.any / 100); } return m; };
function outlook5() {
  const P = predict(), k0 = PMEMO.k + '|' + ST.grid.at + '|' + ST.gml.at; if (O5M.k === k0) return O5M.v;
  const W = P.W, g = ST.grid.d || {}, now = Date.now(), a0 = dayStart(dayKey(now)), out = [], cl = W.CL || CLDEF;
  for (let i = 0; i < 5; i++) {
    const k = dayKey(a0 + i * 864e5 + 12 * 36e5), a = dayStart(k), b = dayStart(dayKey(a + 36 * 36e5));
    const hh = P.hrs.filter(h => h.t >= Math.max(a, now - 36e5) && h.t < b);
    const gm = i >= 1 ? gmlFor(k) : null, gS = gm && gm.sev != null ? Math.min(1, gm.sev / 100 * W.Gm) : 0;
    if (hh.length >= 6 && (i < 2 || hh.length >= 18)) { const Sv = smax([Math.max(...hh.map(h => h.Sv)), gS]); out.push({ k, i, lv: Math.max(Math.max(...hh.map(h => h.lv)), lvAll(0, smax([Math.max(...hh.map(h => h.SvR)), gS]), Sv, 0, false)), Pt: Math.max(...hh.map(h => h.Pt)), Sv, gm, src: '48-hour blend' }); continue; }
    let s = null; for (const t of [15, 18, 21, 24]) { const x = spcFor(a + t * 36e5); if (x && (!s || x.any > s.any || (x.cat && !s.cat))) s = x; }
    const bin = s && s.cat ? catBin(CATS.indexOf(s.cat)) : s && s.any >= 30 ? 3 : s && s.any >= 15 ? 2 : -1;
    const T = g.thunder ? maxWin(g.thunder, a, b) / 100 : 0, wS = bin >= 1 && W.Sc && W.Sc[bin] != null ? W.Sc[bin] : W.S;
    const Pt = smax([Math.min(1, T * W.T), cl.ts[bin].p]), Sv = smax([Math.max(s ? Math.min(1, s.any / 100 * Math.max(1, wS)) : 0, cl.sev[bin].p), gS]);
    out.push({ k, i, lv: lvAll(Pt, smax([s ? Math.min(1, s.any / 100 * Math.max(1, wS)) : 0, gS]), Sv, Math.max(s && s.t ? s.t / 100 : 0, gm && gm.tor ? gm.tor / 100 : 0), false), Pt, Sv, bin, gm, src: s ? `SPC day ${s.day}` + (gm ? ' and SPC machine learning' : '') : gm ? 'SPC machine learning and history' : 'NWS and history' });
  }
  /* 5.0: keep the raw odds for learning, then correct them by what similar odds brought here at the same lead time */
  for (const o of out) { o.Pt0 = o.Pt; o.Sv0 = o.Sv; o.Pt = calApply(o.Pt, 'ts', o.i, W); o.Sv = Math.max(calApply(o.Sv, 'sev', o.i, W), Math.min(o.Sv, spcAny(o.k))); }
  try { lrnLead(out); } catch (e) {}
  O5M = { k: k0, v: out };
  return out;
}
function prWin(P) {
  const h = P.hrs, ta = h[P.a].t + (P.sh || 0), tb = h[P.b].t + 36e5 + (P.sh || 0), d0 = dayKey(Date.now()), dk = dayKey(ta), dn = dk === d0 ? (lhr(ta) >= 17 ? 'Tonight' : 'Today') : dk === dayKey(Date.now() + 864e5) ? (lhr(ta) >= 18 ? 'Tomorrow night' : 'Tomorrow') : fD.format(ta);
  return P.a === 0 && Date.now() - ta < 36e5 && P.b - P.a < 1 ? 'Right now' : `${dn} ${fHM(ta)} – ${tb - ta >= 18 * 36e5 ? fD.format(tb) + ' ' : ''}${fHM(tb)}`;
}
function prWhy(P) {
  const W = [], h = P.hrs.slice(P.a, P.b + 1), pk = P.hrs[P.pk];
  const s = h.map(x => x.s).filter(Boolean).sort((x, y) => y.any - x.any)[0];
  if (s && s.day <= 2 && (s.cat || s.any)) { const parts = [['tornado', s.t], ['hail', s.h], ['wind', s.w]].filter(x => x[1] > 0).map(x => `${x[1]}% ${x[0]}`); W.push(`SPC Day ${s.day}: ${CATN[s.cat] || 'No'} risk${parts.length ? ' · ' + parts.join(', ') + ' within 25 mi' : ''}${s.sig ? ' · hatched for significant storms' : ''}`); }
  else if (s && s.any) W.push(`SPC Day ${s.day}: ${s.any}% chance of severe storms within 25 mi${s.sig ? ', with significant storms possible' : ''}`);
  if (s && s.day <= 2 && s.cat && s.cat !== 'TSTM') { const r = lrnTrack()[Math.min(3, CATS.indexOf(s.cat))]; if (r && r.n >= 5) W.push(`History here: ${r.hit} of ${r.n} ${TRKN[Math.min(3, CATS.indexOf(s.cat))].toLowerCase()} days brought severe storms within 25 mi (${Math.round(100 * r.hit / r.n)}%)`); }
  const T = Math.max(0, ...h.map(x => x.T || 0)); if (T > 0) W.push(`NWS: ${Math.round(T)}% chance of thunderstorms`);
  const fr = h.map(x => x.fr).filter(Boolean);
  if (fr.length) {
    const u = fr.slice().sort((x, y) => y.s.u25 - x.s.u25)[0], r = fr.slice().sort((x, y) => y.s.r10 - x.s.r10)[0];
    if (u.s.u25 >= 25) W.push(`HRRR model: rotating storms within ${u.s.dU < 999 ? u.s.dU : 25} mi around ${fHM(u.t)} (updraft helicity ${u.s.u25})`);
    else if (r.s.r10 >= 40) W.push(`HRRR model: storms over or near you around ${fHM(r.t)} (${r.s.r10} dBZ)`);
    else if (P.top > 0 && !(P.a === 0 && P.pn.s)) W.push('HRRR model: no strong storms forecast right at your location then');
  }
  const ev = h.map(x => x.env).filter(Boolean).sort((x, y) => y.scp - x.scp)[0];
  if (ev && (ev.scp >= 1 || ev.stp >= 0.5)) W.push(`HRRR storm ingredients: instability ${ev.cape.toLocaleString()} J/kg, low-level spin ${ev.srh} m²/s², wind shear ${ev.shr} kt${ev.lcl != null ? `, cloud base ${ev.lcl.toLocaleString()} m` : ''}${ev.stp >= 1 ? ' (tornado-favorable)' : ev.scp >= 2 ? ' (supports rotating storms)' : ''}`);
  /* 5.0: the cap, the REFS ensemble, HRRR lightning and hail size */
  const capd = h.map(x => x.env).filter(e => e && e.cin != null && e.cape0 >= 500 && e.cin <= -100).sort((x, y) => x.cin - y.cin)[0];
  if (capd && P.top >= 1) W.push(`Capped: the air near the ground is held down (CIN ${capd.cin} J/kg), so storms struggle to form unless a front, dryline or outflow breaks the cap`);
  const rf = h.map(x => x.rf).filter(Boolean).sort((x, y) => Math.max(y.u25 || 0, y.lt || 0) - Math.max(x.u25 || 0, x.lt || 0))[0];
  if (rf && ((rf.u25 || 0) >= 10 || (rf.lt || 0) >= 30)) W.push(`REFS ensemble: ${rf.lt || 0}% of runs put lightning nearby${(rf.u25 || 0) >= 10 ? ` and ${rf.u25}% a rotating storm` : ''} around ${fHM(rf.t)}`);
  else if (rf && P.top >= 2) W.push(`REFS ensemble: few of its runs make storms here (${Math.max(rf.lt || 0, rf.r40 || 0)}%), so confidence is lower`);
  const hl = fr.length ? fr.slice().sort((x, y) => (y.s.hl25 || 0) - (x.s.hl25 || 0))[0] : null;
  if (hl && hl.s.hl25 >= 0.75) W.push(`HRRR hail: stones near ${hl.s.hl25.toFixed(1)} in (${hailObj(hl.s.hl25)}) within 25 mi around ${fHM(hl.t)}`);
  const nb = Math.max(0, ...h.map(x => x.nb || 0)); if (nb >= 20) W.push(`NOAA National Blend: ${Math.round(nb)}% chance of thunder in an hour`);
  if (s && s.day <= 3 && P.W.CL) { const b = catBin(CATS.indexOf(s.cat)), c = P.W.CL.ts[b]; if (c.n >= 8) W.push(`This time of year here: thunder on ${pct(c.p)} of ${b < 0 ? 'no-risk' : TRKN[b] ? TRKN[b].toLowerCase() : CATN[s.cat]} days (${c.n} days of history)`); }
  if (P.sh) W.push(`Timing learned here: storms have arrived about ${Math.abs(P.W.toff)} h ${P.W.toff > 0 ? 'later' : 'earlier'} than forecast (${P.W.tn} days), so the window is shifted`);
  const g = Math.max(0, ...h.map(x => x.g50)); if (g >= 20) W.push(`NWS: ${Math.round(g)}% chance of gusts over 50 mph`);
  const pn = P.pn; if (P.a === 0 && pn.s && pn.p >= 0.1) { const sp0 = pn.s.path; W.push(`NOAA AI (ProbSevere): storm ${Math.round(pn.s.d)} mi ${cardinal(brg(pn.s))} has ${pn.s.pt}% tornado, ${pn.s.ph}% hail, ${pn.s.pw}% wind odds in the next hour${sp0.over ? ', over you now' : `, headed your way: front edge ${psEta(sp0.eta)}`}`); }
  if (!W.length && pk.T == null) W.push('Waiting for the NWS forecast grid');
  return W;
}
const brg = s => (Math.atan2(s.de, s.dn) * 180 / Math.PI + 360) % 360;

/* ---------- learning: forecasts vs what actually happened here ---------- */
const LSRC = { T: ['NWS thunder chance', 'ts', 0.3], Hr: ['HRRR storms nearby', 'ts', 0.3], S: ['SPC severe outlook', 'sev', 0.05], Hu: ['HRRR rotating storms', 'sev', 0.05], G: ['NWS strong gusts', 'sev', 0.1], E: ['HRRR storm ingredients', 'sev', 0.05],
  Lt: ['HRRR lightning', 'ts', 0.3], Nb: ['NOAA blend thunder chance', 'ts', 0.3], Rt: ['REFS ensemble lightning', 'ts', 0.3], Hl: ['HRRR hail size', 'sev', 0.05], Rf: ['REFS ensemble rotating storms', 'sev', 0.05], Gm: ['SPC machine learning (GEFS)', 'sev', 0.05] };
/* 4.8: what really happened on a day. Thunder comes from NOAA NCEI's hourly station records where they reach (2020 on),
   otherwise from the day's check. Severe counts storm reports or warnings here, or radar hail of 1 in or more within 25 mi. */
const catBin = c => c == null || c < 0 ? -1 : Math.min(3, c);
const doyK = k => { const t = Date.parse(k + 'T12:00:00Z'), y = new Date(t).getUTCFullYear(); return Math.floor((t - Date.UTC(y, 0, 1)) / 864e5); };
/* Days near this time of year count fully, the rest of the year a little (storms here are seasonal). */
const seasW = (k, d0) => { let x = Math.abs(doyK(k) - d0); x = Math.min(x, 365 - x); return x <= 45 ? 1 : x <= 90 ? 0.45 : 0.12; };
let NCSET = { k: '', s: null };
function tsOf(k, d) {
  const n = lrn().nc;
  if (n && n.from && k >= n.from && k <= n.thru && n.yrs[k.slice(0, 4)] !== 'none') {
    if (NCSET.k !== n.thru + n.td.length) NCSET = { k: n.thru + n.td.length, s: new Set(n.td) };
    return NCSET.s.has(k) || !!(d.out && d.out.n);
  }
  return d.out ? d.out.ts : null;
}
/* 1 = a severe report or 1 in radar hail within 25 mi, 0.5 = only a warning here (5.0.2), 0 = neither */
const sevOf = d => { const r = d.rad && d.rad.mesh != null ? d.rad.mesh >= 1 : null, o = d.out; return !o ? (r == null ? null : r ? 1 : 0) : r || o.n || (o.sev && !o.warn) ? 1 : o.warn ? 0.5 : 0; };
/* Starting points before there is history, by SPC risk level (none, thunder, marginal, slight, enhanced+). */
const CLP = { ts: [0.03, 0.2, 0.45, 0.6, 0.7], sev: [0.002, 0.01, 0.06, 0.15, 0.3] };
const CLDEF = { ts: { '-1': { p: 0.03, n: 0 }, 0: { p: 0.2, n: 0 }, 1: { p: 0.45, n: 0 }, 2: { p: 0.6, n: 0 }, 3: { p: 0.7, n: 0 } }, sev: { '-1': { p: 0.002, n: 0 }, 0: { p: 0.01, n: 0 }, 1: { p: 0.06, n: 0 }, 2: { p: 0.15, n: 0 }, 3: { p: 0.3, n: 0 } } };
/* Learning is kept per spot (a 0.25° cell, about 17 miles). With "current location" on, a phone that moves around town
   keeps using the learning it already has within 20 miles instead of starting over (and re-downloading the history). */
const LKM = { p: '', k: '' };
const lrnKey = () => {
  const L = LX(); if (!L) return '';
  const own = `learn:${(Math.round(L.lat * 4) / 4).toFixed(2)},${(Math.round(L.lon * 4) / 4).toFixed(2)}`;
  if (!L.gps) return own;
  const p = L.lat.toFixed(2) + ',' + L.lon.toFixed(2); if (LKM.p === p) return LKM.k;
  let k = own;
  try {
    if (localStorage.getItem(own) == null) {
      let best = 20;
      for (let i = 0; i < localStorage.length; i++) {
        const m = /^learn:(-?[\d.]+),(-?[\d.]+)$/.exec(localStorage.key(i) || ''); if (!m) continue;
        const d = miles(L.lat, L.lon, +m[1], +m[2]); if (d < best) { best = d; k = m[0]; }
      }
    }
  } catch (e) {}
  LKM.p = p; LKM.k = k; return k;
};
let LRN = null, LRNK = '';
function lrn() { const k = lrnKey(); if (k !== LRNK) { LRNK = k; LRN = (k && store.get(k)) || { days: {} }; if (!LRN.days) LRN.days = {}; } return LRN; }
const lrnSave = () => { if (LRNK) store.set(LRNK, LRN); };
function lrnStats(d0) {
  const st = {}, D = Object.entries(lrn().days).filter(([, d]) => d.fc && d.out && !d.fc.late);
  for (const s in LSRC) {
    const [, tg, thr] = LSRC[s], r = st[s] = { n: 0, E: 0, O: 0, hit: 0, miss: 0, fa: 0, ev: 0, wn: 0, wE: 0, wO: 0 };
    for (const [k, d] of D) {
      const f = d.fc[s], o = tg === 'ts' ? tsOf(k, d) : sevOf(d); if (f == null || o == null) continue;
      const w = d0 == null ? 1 : seasW(k, d0);
      r.n++; r.E += f; r.O += +o; r.wn += w; r.wE += w * f; r.wO += w * o;
      if (o === 0.5) continue; // a warning alone is neither a catch, a miss nor a false alarm
      if (o) { r.ev++; f >= thr ? r.hit++ : r.miss++; } else if (f >= thr * 3) r.fa++;
    }
  }
  st.days = D.length; st.sev = D.filter(([, d]) => sevOf(d) === 1).length; st.wrn = D.filter(([, d]) => sevOf(d) === 0.5).length; st.ts = D.filter(([k, d]) => tsOf(k, d)).length;
  return st;
}
let LWM = { k: '', v: null };
function learnW() {
  lrn();
  const k = LRNK + '|' + (LRN ? Object.keys(LRN.days).length + ':' + Object.values(LRN.days).filter(d => d.out).length + ':' + Object.values(LRN.days).filter(d => d.rad).length : 0) + '|' + Math.floor(Date.now() / 36e5) + '|' + (LRN && LRN.nc ? LRN.nc.thru + LRN.nc.td.length : '');
  if (LWM.k === k && LWM.v) return LWM.v;
  /* Each source's trust, weighted toward this time of year (between x0.5 and x1.5) */
  const d0 = doyK(dayKey(Date.now())), st = lrnStats(d0), w = { st, d0 };
  for (const s in LSRC) { const r = st[s]; const x = Math.max(r.wO, r.wE), raw = Math.max(0.5, Math.min(1.5, (r.wO + 2) / (r.wE + 2))); w[s] = r.wn < 10 ? 1 : 1 + (raw - 1) * x / (x + 3); } // 5.0.2: one storm day moves trust a little; it takes several to move it a lot
  /* SPC trust by risk level, this time of year (marginal, slight, enhanced+), pulled toward the overall SPC trust when days are few */
  w.Sc = {}; const by = {};
  for (const [dk, d] of Object.entries(LRN.days)) {
    if (!d.fc || !d.out || d.fc.late || d.fc.S == null) continue; const b = catBin(d.fc.c); if (b < 1) continue;
    const o = sevOf(d), x = by[b] || (by[b] = { E: 0, O: 0, n: 0 }), sw = seasW(dk, d0); x.E += sw * d.fc.S; x.O += sw * o; x.n += sw;
  }
  for (const b in by) { const x = by[b], e = Math.max(0.02, x.E / Math.max(x.n, 1e-6)); w.Sc[b] = Math.max(0.4, Math.min(2, (x.O + 3 * w.S * e) / (x.E + 3 * e))); }
  /* How often each SPC risk level brought thunder and severe storms here at this time of year */
  const cl = { ts: {}, sev: {} }; for (const b of [-1, 0, 1, 2, 3]) { cl.ts[b] = { w: 0, o: 0, n: 0 }; cl.sev[b] = { w: 0, o: 0, n: 0 }; }
  for (const [dk, d] of Object.entries(LRN.days)) {
    if (!d.fc || d.fc.late || d.fc.c == null) continue;
    const b = catBin(d.fc.c), sw = seasW(dk, d0), t = tsOf(dk, d), v = sevOf(d);
    if (t != null) { cl.ts[b].w += sw; cl.ts[b].o += sw * (t ? 1 : 0); cl.ts[b].n++; }
    if (v != null) { cl.sev[b].w += sw; cl.sev[b].o += sw * v; cl.sev[b].n++; }
  }
  w.CL = { ts: {}, sev: {} };
  for (const b of [-1, 0, 1, 2, 3]) for (const y of ['ts', 'sev']) { const x = cl[y][b]; w.CL[y][b] = { p: (x.o + 4 * CLP[y][b + 1]) / (x.w + 4), n: x.n, w: Math.round(x.w) }; }
  /* Timing: when storms really started here vs. the start of the forecast window (hours; later is positive) */
  const offs = []; for (const d of Object.values(LRN.days)) if (d.fc && d.fc.w0 && !d.fc.late && d.out && d.out.t0) { const o = (d.out.t0 - d.fc.w0) / 36e5; if (Math.abs(o) <= 9) offs.push(o); }
  offs.sort((a, b) => a - b); w.tn = offs.length; w.toff = offs.length >= 5 ? Math.max(-3, Math.min(3, Math.round(offs[offs.length >> 1] * 2) / 2)) : 0;
  w.CAL = calTab(); w.TF = tfStats();
  LWM = { k, v: w };
  return w;
}
/* 5.0: calibration and accuracy by lead time. The day odds the app showed the same morning, the day before and 2 to 4 days
   ahead are kept for each day, then checked against what happened. Bins say how often "about 30%" really happened. */
const CB = [0, 0.05, 0.15, 0.3, 0.5, 0.7, 1.01], LEADN = ['Same morning', 'Day before', '2–4 days ahead'];
function calTab() {
  const T = {}, now = Date.now();
  for (const y of ['ts', 'sev']) T[y] = [0, 1, 2].map(() => ({ n: 0, bs: 0, o: 0, p: 0, bins: CB.slice(0, -1).map(() => ({ n: 0, p: 0, o: 0 })) }));
  for (const [k, d] of Object.entries(LRN.days)) {
    if (!d.ld || now - dayStart(k) > 400 * 864e5) continue;
    const truth = { ts: tsOf(k, d), sev: sevOf(d) };
    for (const L in d.ld) {
      const x = d.ld[L]; if (!x || x.late) continue;
      for (const [y, f] of [['ts', 'Pt'], ['sev', 'Sv']]) {
        const o = truth[y], pv = x[f]; if (o == null || pv == null) continue;
        const G = T[y][Math.min(2, +L)], b = G.bins[CB.findIndex((c, i) => pv >= c && pv < CB[i + 1])], ov = +o;
        G.n++; G.p += pv; G.o += ov; G.bs += (pv - ov) * (pv - ov); if (b) { b.n++; b.p += pv; b.o += ov; }
      }
    }
  }
  for (const y in T) for (const G of T[y]) {
    const c = G.n ? G.o / G.n : 0, ref = G.n ? G.n * c * (1 - c) : 0;
    G.skill = G.n >= 15 && ref > 0 ? 1 - G.bs / ref : null;
    for (const b of G.bins) { b.pm = b.n ? b.p / b.n : 0; b.pc = b.n ? (b.o + 3 * b.pm) / (b.n + 3) : null; }
  }
  return T;
}
/* Odds corrected by what "about this much" really brought here (only once a bin has enough days) */
function calApply(p, y, lead, W) {
  const G = W && W.CAL && W.CAL[y] && W.CAL[y][Math.min(2, lead)]; if (!G || G.n < 20 || p == null) return p;
  const b = G.bins[CB.findIndex((c, i) => p >= c && p < CB[i + 1])]; if (!b || b.n < 5) return p;
  return Math.max(0, Math.min(0.99, p * Math.max(0.33, Math.min(3, b.pc / Math.max(0.005, b.pm)))));
}
let LLT = 0, LLN = 0;
function lrnLead(O) {
  const now = Date.now(), nIn = lrnIn(PMEMO.v || { hrs: [] }); if ((now - LLT < 5 * 6e4 && nIn <= LLN) || !LX()) return; LLT = now; LLN = nIn;
  const L = lrn(); let ch = false;
  for (const o of O) {
    const d = L.days[o.k] || (L.days[o.k] = {}), ld = d.ld || (d.ld = {}), x = { Pt: +o.Pt0.toFixed(3), Sv: +o.Sv0.toFixed(4), lv: o.lv };
    if (o.i === 0) { if (!ld[0]) { x.late = lhr(now) >= 10; ld[0] = x; ch = true; } }
    else if (!ld[o.i] || ld[o.i].Pt !== x.Pt || ld[o.i].Sv !== x.Sv) { ld[o.i] = x; ch = true; }
  }
  if (ch) lrnSave();
}
/* The answer key for temperature and wind: tomorrow's NWS and NOAA-blend highs, lows and peak gust, kept the day before */
function lrnTemps(L) {
  const pr = ST.fcst.d && ST.fcst.d.properties; if (!pr) return;
  const now = Date.now(), k = dayKey(now + 864e5), a = dayStart(k), ps = pr.periods || [];
  const dp = ps.find(p => p.isDaytime && dayKey(Date.parse(p.startTime)) === k), np = ps.find(p => !p.isDaytime && dayKey(Date.parse(p.startTime)) === k);
  const f = p => p && p.temperature != null ? (p.temperatureUnit === 'C' ? p.temperature * 1.8 + 32 : p.temperature) : null;
  const g = ST.grid.d, nd = nbmWin(a + 7 * 36e5, a + 19 * 36e5), nn = nbmWin(a + 19 * 36e5, a + 32 * 36e5), na = nbmWin(a, a + 864e5);
  const d = L.days[k] || (L.days[k] = {});
  d.tf = { n: { hi: f(dp), lo: f(np), g: g && g.gust ? Math.round(maxWin(g.gust, a, a + 864e5)) : null }, b: { hi: nd && nd.hi > -99 ? nd.hi : null, lo: nn && nn.lo < 199 ? nn.lo : null, g: na ? na.G : null }, at: now };
}
function tfStats() {
  const S = { n: {}, b: {} }, now = Date.now();
  for (const src of ['n', 'b']) for (const q of ['hi', 'lo', 'g']) S[src][q] = { n: 0, e: 0, a: 0 };
  for (const [k, d] of Object.entries(LRN.days)) {
    if (!d.tf || !d.ob || now - dayStart(k) > 60 * 864e5) continue;
    for (const src of ['n', 'b']) for (const q of ['hi', 'lo', 'g']) { const f = d.tf[src] && !(d.tf[src].hi == null && d.tf[src].lo == null) ? d.tf[src][q] : null, o = q === 'g' ? d.ob.gx : d.ob[q]; if (f == null || o == null) continue; const x = S[src][q], e = f - o; x.n++; x.e += e; x.a += Math.abs(e); }
  }
  for (const src in S) for (const q in S[src]) { const x = S[src][q]; x.bias = x.n ? x.e / x.n : 0; x.mae = x.n ? x.a / x.n : 0; }
  return S;
}
/* Days like today: past days here with a similar setup (time of year, SPC risk, NWS thunder chance and, from 5.0 on,
   the HRRR storm environment), and what they brought */
function analogs(k) {
  const L = lrn(), d = L.days[k], fc = d && d.fc; if (!fc) return null;
  const d0 = doyK(k), today = dayKey(Date.now()), c = [];
  for (const [dk, x] of Object.entries(L.days)) {
    if (dk >= today || !x.fc || x.fc.late) continue;
    const t = tsOf(dk, x), v = sevOf(x); if (t == null && v == null) continue;
    let s = Math.min(Math.abs(doyK(dk) - d0), 365 - Math.abs(doyK(dk) - d0)) / 30; s *= s;
    s += 2 * Math.pow(catBin(fc.c) - catBin(x.fc.c), 2);
    if (fc.S != null && x.fc.S != null) s += Math.pow((fc.S - x.fc.S) / 0.1, 2) * 0.5;
    if (fc.T != null && x.fc.T != null) s += Math.pow((fc.T - x.fc.T) / 0.25, 2) * 0.5;
    if (fc.ev && x.fc.ev) s += Math.pow((Math.log(fc.ev.cape + 100) - Math.log(x.fc.ev.cape + 100)) / 0.8, 2) + Math.pow((fc.ev.srh - x.fc.ev.srh) / 120, 2) + Math.pow((fc.ev.shr - x.fc.ev.shr) / 20, 2);
    c.push({ k: dk, s, t, v, o: x.out });
  }
  const top = c.sort((a, b) => a.s - b.s).slice(0, 12).filter(x => x.s < 6); if (top.length < 4) return null;
  const st = top.map(x => x.o && x.o.t0).filter(Boolean).map(t => lhr(t)).sort((a, b) => a - b);
  return { k, n: top.length, ts: top.filter(x => x.t).length, sev: top.filter(x => x.v).length, ty: [...new Set(top.flatMap(x => (x.o && x.o.ty) || []))], start: st.length >= 2 ? st[st.length >> 1] : null, days: top };
}
/* Track record here: SPC's day-ahead category vs. severe reports within 25 miles. Rows: none, thunder, marginal, slight, enhanced+ */
const TRKN = ['General thunder', 'Marginal', 'Slight', 'Enhanced or higher'];
function lrnTrack() {
  const r = {}; for (const d of Object.values(lrn().days)) { if (!d.fc || !d.out || d.fc.late || d.fc.c == null) continue; const c = Math.min(3, d.fc.c); const x = r[c] || (r[c] = { n: 0, hit: 0 }); x.n++; if (d.out.n) x.hit++; }
  return r;
}
/* History: replay the past year from NOAA's SPC archive (the day-ahead outlook for this spot, then the storm reports
   within 25 miles) so the Storm Forecast starts out tuned instead of waiting a season. About 6 MB, once per location. */
const BFDAYS = 365, BFSTART = '2020-01-01';   // NOAA's SPC archive has these outlooks back to 2020
const bfTodo = () => { if (!LX()) return false; const b = lrn().bf; return !b || !b.done || b.v !== 2; };
const bfWifi = () => { const b = lrn().bf; return !!b && !b.done && b.cur < dayKey(Date.now() - 380 * 864e5) && nat('metered') === true; };
const getA = u => get(u).then(JSON.parse).catch(e => { if (/HTTP 404/.test(e.message)) return null; throw e; }); // archive gap is fine, no network is not
async function bfDay(k) {
  const p = new Date(Date.parse(k + 'T12:00:00Z') - 864e5), y = p.getUTCFullYear();
  const base = `${SPC}outlook/archive/${y}/day2otlk_${y}${p2(p.getUTCMonth() + 1)}${p2(p.getUTCDate())}_1730_`;
  const cg = await getA(base + 'cat.nolyr.geojson'); if (!cg || !cg.features) return null;
  const c = CATS.indexOf(catAt(cg)); let pt = 0, pw = 0, ph = 0;
  if (c >= 1) { const [t, w, h] = await Promise.all(['torn', 'wind', 'hail'].map(x => getA(base + x + '.nolyr.geojson'))); pt = t ? probAt(t).p : 0; pw = w ? probAt(w).p : 0; ph = h ? probAt(h).p : 0; }
  let rp = [];
  // Days with no SPC risk at all are counted as quiet without downloading reports (0 of 448 such days had severe weather near Yukon in 2025-26).
  if (c >= 0) { const L = LX(); rp = parseLSR(await get(`https://www.spc.noaa.gov/climo/reports/${k.slice(2, 4)}${k.slice(5, 7)}${k.slice(8, 10)}_rpts.csv`).catch(e => { if (/HTTP 404/.test(e.message)) return ''; throw e; })).filter(r => isFinite(r.lat) && miles(L.lat, L.lon, r.lat, r.lon) <= 25); }
  const S = Math.max(pt, pw, ph) / 100;
  const out = { sev: rp.length > 0, n: rp.length, ts: rp.length ? true : null, bf: 1 }; if (rp.length) out.ty = [...new Set(rp.map(r => r.type))];
  return { fc: { S, lv: plevel(0, S, pt / 100, false), c, bf: 1 }, out };
}
async function jBackfill() {
  if (!LX()) throw new Error('no location yet');
  const L = lrn(), now = Date.now();
  const b = L.bf || (L.bf = { cur: dayKey(now - 864e5), stop: BFSTART, n: 0, done: false, v: 2 });
  if (b.v !== 2) { b.v = 2; b.stop = BFSTART; b.done = false; }   // 4.8: back to 2020 instead of one year
  /* The first year loads on any connection; the older years (about 30 MB) wait for Wi-Fi */
  if (bfWifi()) { lrnSave(); return { n: b.n, done: false, at: now, wait: 'wifi' }; }
  let fails = 0;
  for (let round = 0; round < 10 && !b.done; round++) {
    const ks = []; let c = b.cur; for (let i = 0; i < 3 && c >= b.stop; i++) { ks.push(c); c = dayKey(dayStart(c) - 12 * 36e5); }
    if (!ks.length) { b.done = true; break; }
    const res = await Promise.all(ks.map(async k => {
      const d = L.days[k], live = d && d.fc && !d.fc.bf && now - dayStart(k) < 6 * 864e5;
      if ((d && d.out) || live) return null;
      try { return await bfDay(k); } catch (e) { return e; }
    }));
    let err = null;
    res.forEach((r, i) => {
      if (r instanceof Error) { err = r; return; } if (!r) return;
      const x = L.days[ks[i]] || (L.days[ks[i]] = {}); if (!x.fc || x.fc.late) x.fc = r.fc; x.out = Object.assign(r.out, x.warn ? { sev: true, warn: x.warn } : {}); b.n++;
    });
    if (err) { if (++fails >= 3) { lrnSave(); throw err; } continue; }   // days that worked are kept; the batch is retried
    b.cur = c; if (b.cur < b.stop) b.done = true;
    if (bfWifi()) break;
  }
  lrnSave(); LWM.k = ''; PMEMO.k = '';
  return { n: b.n, done: b.done, at: now };
}
/* 4.8: thunder history. NOAA NCEI's hourly airport records log thunder every hour, so the thunder side learns from
   2020 on, not only from days since the app was installed. About 1 MB per year, one year per minute while open. */
const NCEIU = 'https://www.ncei.noaa.gov/access/services/';
const NCY0 = 2020;
const ncTodo = () => { if (!LX()) return false; const n = lrn().nc; return !n || n.loc !== LRNK || n.v !== 2 || !n.done || Date.now() - (n.at || 0) > 7 * 864e5; };
/* Thunder in the hourly codes: manual 17, 29 and 91-99; automated 90-99 */
const csvRow = l => { const o = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(cur); cur = ''; } else cur += ch; } o.push(cur); return o; };
const ncThunder = (mw, aw) => [mw].flat().some(v => { const c = +String(v || '').slice(0, 2); return c === 17 || c === 29 || (c >= 91 && c <= 99); }) || [aw].flat().some(v => { const c = +String(v || '').slice(0, 2); return c >= 90 && c <= 99; });
async function jNCEI() {
  const L = lrn(), P = LX(), now = Date.now(); if (!P) throw new Error('no location yet');
  let n = L.nc;
  if (!n || n.loc !== LRNK || n.v !== 2) {
    const y = new Date(now).getUTCFullYear() - 1; let best = null;
    for (const d of [0.6, 1.2]) {
      const j = await getJ(`${NCEIU}search/v1/data?dataset=global-hourly&bbox=${(P.lat + d).toFixed(2)},${(P.lon - d).toFixed(2)},${(P.lat - d).toFixed(2)},${(P.lon + d).toFixed(2)}&startDate=${y}-01-01T00:00:00&endDate=${y}-12-31T23:59:59&limit=25`);
      for (const r of j.results || []) for (const st of r.stations || []) {
        const c = r.location && r.location.coordinates; if (!c || /99999$/.test(st.id) || !(st.dataTypes || []).some(t => t.id === 'AW1' || t.id === 'MW1')) continue;
        /* Newer small-airport stations (WBAN 00xxx) often lack a lightning sensor, so established airport stations win unless they're 40+ miles farther */
        const mi = miles(P.lat, P.lon, c[1], c[0]), sc = mi + (/^\d{6}00/.test(st.id) ? 40 : 0); if (!best || sc < best.sc) best = { id: st.id, name: st.name, mi: Math.round(mi), sc };
      }
      if (best) break;
    }
    if (!best) throw new Error('no NOAA hourly weather station nearby');
    n = L.nc = { loc: LRNK, id: best.id, name: best.name, mi: best.mi, from: '', thru: '', td: [], yrs: {}, done: false, v: 2 };
  }
  const yN = new Date(now).getUTCFullYear(), metered = nat('metered') === true;
  for (let y = yN; y >= NCY0; y--) {
    const end = y === yN ? dayKey(now - 3 * 864e5) : `${y}-12-31`, got = n.yrs[y];
    if (got === 'done' || got === 'none' || (got && got >= end) || (y === yN && n.cy && now - n.cy < 7 * 864e5)) continue;
    if (metered && y < yN - 1) { lrnSave(); return { wait: 'wifi', id: n.id }; }
    const csv = await get(`${NCEIU}data/v1?dataset=global-hourly&stations=${n.id}&startDate=${y}-01-01&endDate=${end}&format=csv&dataTypes=MW1,MW2,AW1,AW2`);
    const lines = csv.split(/\r?\n/), hd = csvRow(lines[0] || ''), ix = x => hd.indexOf(x);
    const iD = ix('DATE'), m1 = ix('MW1'), m2 = ix('MW2'), a1 = ix('AW1'), a2 = ix('AW2'), td = new Set(n.td.filter(k => !k.startsWith(y + '-')));
    let rows = 0;
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue; const f = csvRow(lines[i]); if (f.length < hd.length) continue; rows++;
      if (ncThunder([f[m1], f[m2]], [f[a1], f[a2]])) { const t = Date.parse(f[iD] + 'Z'); if (isFinite(t)) td.add(dayKey(t)); }
    }
    /* NOAA publishes the current year's records late, so an empty current year is checked again in a week */
    if (y === yN && rows < 200) { n.cy = now; lrnSave(); continue; }
    n.yrs[y] = rows < 200 ? 'none' : y === yN ? end : 'done';
    n.td = [...td].sort();
    const ys = Object.keys(n.yrs).filter(x => n.yrs[x] !== 'none').sort();
    n.from = ys.length ? `${ys[0]}-01-01` : ''; n.thru = ys.length ? (n.yrs[yN] && n.yrs[yN] !== 'none' && n.yrs[yN] !== 'done' ? n.yrs[yN] : `${ys[ys.length - 1]}-12-31`) : '';
    lrnSave(); LWM.k = ''; PMEMO.k = '';
    return { id: n.id, y, days: n.td.length, at: now };   // one year per run
  }
  n.done = true; n.at = now; lrnSave();
  return { id: n.id, done: true, days: n.td.length, at: now };
}
/* 4.8: radar-based scoring. NOAA's MRMS radar hail size (MESH) and rotation tracks for the day within 25 miles don't
   depend on someone calling in a report. NOAA keeps them about a day, so yesterday's are read today. */
const MRMSD = 'https://mrms.ncep.noaa.gov/2D/';
/* 5.0.2: from NOAA's public MRMS archive, which keeps every day, so a day still gets its radar check if the app wasn't opened the day after */
const MRMSA = 'https://noaa-mrms-pds.s3.amazonaws.com/CONUS/';
const radFile = (p, k) => { const d = new Date(dayStart(dayKey(dayStart(k) + 36 * 36e5))), y = `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`; return `${MRMSA}${p}_00.50/${y}/MRMS_${p}_00.50_${y}-${p2(d.getUTCHours())}${p2(Math.floor(d.getUTCMinutes() / 30) * 30)}00.grib2.gz`; };
const radTodo = () => { if (!LX() || Date.now() < dayStart(dayKey(Date.now())) + 45 * 6e4) return null; const a = dayStart(dayKey(Date.now())); for (let i = 1; i <= 5; i++) { const k = dayKey(a - i * 864e5 + 12 * 36e5), d = lrn().days[k]; if (d && d.fc && !d.fc.bf && !d.rad) return k; } return null; };
async function jRadar() {
  const k = radTodo(); if (!k) return { n: 0 };
  const L = lrn(), d = L.days[k], f = d.fc || {}, P = LX();
  /* Quiet days are skipped without downloading (there is nothing on radar to score) */
  if (!((f.lv || 0) >= 1 || (f.c != null && f.c >= 0) || (f.T || 0) >= 0.15 || d.warn)) { d.rad = { q: 1 }; lrnSave(); return { n: 0, quiet: k }; }
  const one = async p => { try { const r = await meshAt(await getB(radFile(p, k)), P.lat, P.lon, 25); return r.best ? r.best.in * 25.4 : 0; } catch (e) { if (/HTTP 404/.test(e.message)) return null; throw e; } };
  const mm = await one('MESH_Max_1440min'), rot = await one('RotationTrack1440min');
  /* Rotation tracks are in 0.001/s: a quiet day shows up to about 9, a strong mesocyclone 15 or more */
  d.rad = { mesh: mm == null ? null : +(mm / 25.4).toFixed(2), rot: rot == null ? null : Math.round(rot) };
  lrnSave(); LWM.k = '';
  return { n: 1, k, mesh: d.rad.mesh, rot: d.rad.rot };
}
let LCT = 0, LCN = 0;
/* 5.0.2: the slower models take a few minutes to load. A save made before they arrive keeps their numbers from an earlier save
   for the same day (up to 18 hours old) instead of wiping them, and a new save follows as soon as more sources are in. */
const LMODEL = ['Hr', 'Hu', 'E', 'Lt', 'Hl', 'Nb', 'Rt', 'Rf', 'Gm', 'T'];
const lrnIn = P => (P.hrs.some(h => h.fr) ? 1 : 0) + (P.hrs.some(h => h.nb != null) ? 1 : 0) + (P.hrs.some(h => h.rf) ? 1 : 0) + (ST.gml.d ? 1 : 0) + P.hrs.filter(h => h.fr).length / 100;
function lrnMerge(b, old, at) {
  if (!old || old.bf || !at || Date.now() - at > 18 * 36e5) return b;
  let kept = 0; for (const k of LMODEL) if (b[k] == null && old[k] != null) { b[k] = old[k]; kept++; }
  if (kept) { if (!b.ev && old.ev) b.ev = old.ev; if ((old.lv || 0) > b.lv) { b.lv = old.lv; if (old.w0) { b.w0 = old.w0; b.w1 = old.w1; b.wl = old.wl; } } }
  return b;
}
function lrnCapture(P) {
  const now = Date.now(), nIn = lrnIn(P); if ((now - LCT < 5 * 6e4 && nIn <= LCN) || !ST.grid.d) return; LCT = now; LCN = nIn;
  const L = lrn(), today = dayKey(now), by = {};
  for (const h of P.hrs) {
    const k = dayKey(h.t), b = by[k] || (by[k] = { T: null, Hr: null, S: 0, Hu: null, G: 0, E: null, Lt: null, Hl: null, Nb: null, Rt: null, Rf: null, Gm: null, n: 0, lv: 0, c: -1 });
    b.n++; b.lv = Math.max(b.lv, h.lv);
    if (h.lv >= 1) { if (h.lv > (b.wl || 0)) { b.wl = h.lv; b.w0 = h.t; b.w1 = h.t; } else if (h.lv === b.wl) b.w1 = h.t; } if (h.s && h.s.day <= 2) b.c = Math.max(b.c, CATS.indexOf(h.s.cat));
    if (h.T != null) b.T = Math.max(b.T || 0, h.T / 100);
    if (h.fr) { b.Hr = Math.max(b.Hr || 0, h.cHr); b.Hu = Math.max(b.Hu || 0, h.comp.Hu); if (h.env) b.E = Math.max(b.E || 0, h.comp.E); if (h.fr.s.lt10 != null) b.Lt = Math.max(b.Lt || 0, h.comp.Lt); if (h.fr.s.hl25 != null) b.Hl = Math.max(b.Hl || 0, h.comp.Hl); }
    if (h.nb != null) b.Nb = Math.max(b.Nb || 0, h.comp.Nb);
    if (h.rf) { b.Rt = Math.max(b.Rt || 0, h.comp.Rt); b.Rf = Math.max(b.Rf || 0, h.comp.Rf); }
    if (h.env) { const e = h.env, v = b.ev || (b.ev = { cape: 0, srh: 0, shr: 0, cin: null }); v.cape = Math.max(v.cape, e.cape); v.srh = Math.max(v.srh, e.srh); v.shr = Math.max(v.shr, e.shr); if (e.cin != null && e.cape0 >= 100) v.cin = Math.max(v.cin ?? -999, e.cin); }
    b.S = Math.max(b.S, h.s ? h.s.any / 100 : 0); b.G = Math.max(b.G, h.comp.G);
  }
  for (const k in by) { const gm = gmlFor(k); if (gm && gm.sev != null) by[k].Gm = gm.sev / 100; }
  try { lrnTemps(L); } catch (e) {}
  for (const k in by) {
    if (k < today) continue;
    const b = by[k], d = L.days[k] || (L.days[k] = {});
    if (k > today) { if (b.n >= 20) { d.fc = lrnMerge(b, d.fc, d.at); d.at = now; } }
    else if (!d.fc) { b.late = lhr(now) >= 10; d.fc = b; d.at = now; }
    else if (!d.fc.bf && !d.fc.late && lhr(now) < 10) for (const q of LMODEL) if (d.fc[q] == null && b[q] != null) d.fc[q] = b[q]; // this morning's models fill what last night's save lacked
  }
  const ks = Object.keys(L.days).sort(); while (ks.length > 2700) delete L.days[ks.shift()];
  lrnSave();
}
function lrnAlerts(D) {
  const w = (D.metro || []).filter(p => /Tornado Warning|Tornado Emergency|Severe Thunderstorm Warning/.test(p.event)); if (!w.length || !LX()) return;
  const d = lrn().days[dayKey(Date.now())] || (LRN.days[dayKey(Date.now())] = {});
  if (!d.warn) { d.warn = w.some(p => /Tornado/.test(p.event)) ? 'TO' : 'SV'; lrnSave(); }
}
const TSRE = /(^|\s)(\+|-|VC)?TS[A-Z]*(?=\s|$)/;
async function jVerify() {
  const L = lrn(), LXv = LX(), today = dayKey(Date.now());
  const todo = Object.keys(L.days).filter(k => k < today && lrnDue(L.days[k], k)).sort();
  if (!todo.length) return { n: 0, at: Date.now() };
  let sd = {}; try { sd = JSON.parse(nat('stormDays') || '{}') || {}; } catch (e) {}
  for (const k of todo.slice(0, 3)) {
    const csv = await get(`https://www.spc.noaa.gov/climo/reports/${k.slice(2, 4)}${k.slice(5, 7)}${k.slice(8, 10)}_rpts.csv`);
    const rp = parseLSR(csv, Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 12)).filter(r => isFinite(r.lat) && miles(LXv.lat, LXv.lon, r.lat, r.lon) <= 25);
    let ts = null, th = []; const st = STNS()[0];
    if (st) { const a = dayStart(k), j = await getJ(`${NWS}/stations/${st[0]}/observations?start=${new Date(a).toISOString().slice(0, 19)}Z&end=${new Date(a + 864e5).toISOString().slice(0, 19)}Z`, null); if (j && j.features && j.features.length) {
      const o = j.features.map(f => [Date.parse((f.properties || {}).timestamp), TSRE.test(String((f.properties || {}).rawMessage || '').split(' RMK')[0])]).filter(x => x[1] && isFinite(x[0])).map(x => x[0]).sort((x, y) => x - y);
      ts = o.length > 0; th = o.filter((t, i) => !i || t - o[i - 1] > 2 * 36e5); // 5.0.2: when each round of thunder began
    } }
    const warn = sd[k] || L.days[k].warn || (L.days[k].out || {}).warn || '';
    L.days[k].out = { sev: rp.length > 0 || !!warn, n: rp.length, ty: [...new Set(rp.map(r => r.type))], warn, ts: ts === null ? (rp.length ? true : null) : ts || rp.length > 0 || !!warn, st: st ? st[0] : '' };
    /* Timing learns from the first severe report or, without one, the round of thunder closest to the forecast window */
    const o = L.days[k].out, w0 = (L.days[k].fc || {}).w0; o.th = th;
    if (rp.length) { o.t0 = Math.min(...rp.map(r => r.t)); o.t1 = Math.max(...rp.map(r => r.t)); }
    else if (th.length && w0) o.t0 = th.slice().sort((x, y) => Math.abs(x - w0) - Math.abs(y - w0))[0];
  }
  lrnSave(); LWM.k = '';
  return { n: todo.length, at: Date.now() };
}
/* Days to check: not checked yet, or checked before 5.0.2 with thunder but no start time */
const lrnDue = (d, k) => !!d.fc && Date.now() - dayStart(k) < 6 * 864e5 && (!d.out || (!d.out.bf && d.out.ts && !d.out.th));
const lrnTodo = () => { const L = lrn(), today = dayKey(Date.now()); return Object.keys(L.days).some(k => k < today && lrnDue(L.days[k], k)); };

/* ---------- the model hours loaded for your spot ---------- */
let FSDRAG = false; // a finger is on the time bar
const FRS = () => { const c = Date.now() - 30 * 6e4; return HR.frames.filter(f => f.t >= c); };
/* ---------- 4.8: Metroid discussions. The app's own areas of concern from the HRRR model, rated 1 to 10, each with a
   discussion written from the numbers, in the style of an SPC mesoscale discussion. Not an official NWS or SPC product. ---------- */
const MDCOL = L => L >= 9 ? '#e040fb' : L >= 7 ? '#ff3b3b' : L >= 5 ? '#ff8a1f' : L >= 3 ? '#ffd23f' : '#4dd0a7';
const MDN = ['', 'Storms', 'Storms', 'Strong storms', 'Strong storms', 'Severe storms possible', 'Severe storms possible', 'Severe storms likely', 'Severe storms likely', 'Dangerous storms', 'Dangerous storms'];
const MDGUIDE = 'Levels: 1–2 storms with lightning and heavy rain · 3–4 strong storms, small hail and gusty winds · 5–6 severe storms possible · 7–8 severe storms likely, tornadoes possible · 9–10 dangerous storms, strong tornadoes possible.';
/* One forecast hour at one model point: simulated radar (dBZ), updraft helicity (rotation) and the supercell and tornado indexes */
function mdLevel(r, u, scp, stp) {
  if (r < 40 && u < 10) return 0;
  let L = r >= 55 ? 3 : r >= 50 ? 2 : 1;
  if (u >= 10) L = Math.max(L, 3);
  if (u >= 25 || (r >= 50 && scp >= 1)) L = Math.max(L, 4);
  if (u >= 50 || (r >= 45 && scp >= 2)) L = Math.max(L, 5);
  if (u >= 75 || (u >= 25 && stp >= 0.5)) L = Math.max(L, 6);
  if (u >= 100 && (scp >= 4 || stp >= 1)) L = Math.max(L, 7);
  if (u >= 150 && stp >= 1) L = Math.max(L, 8);
  if (u >= 200 && stp >= 2) L = Math.max(L, 9);
  if (u >= 300 && stp >= 3) L = Math.max(L, 10);
  return L;
}
let MDM = { k: '', v: [] }, MDOPEN = 0, MDFOCUS = 0, FMD = null;
const MDCITY = {};
function mdAll() {
  const F = HR.frames, G = HR.grid; if (!F.length || !G || !LX()) return [];
  const W = learnW(), k0 = F.map(f => f.id).join() + '|' + locKey() + '|' + W.Hu.toFixed(2) + '|' + Math.floor(Date.now() / 6e5) + '|' + RF.run + '|' + ST.ps.at + '|' + ST.lsr.at;
  if (MDM.k === k0) return MDM.v;
  const n = G.nx * G.ny, nx = G.nx, ny = G.ny, t0 = F[0].t, now = Date.now();
  /* The model's rotating-storm signal has a track record here; when it has kept over- or under-calling, levels 4+ move one step */
  const adj = W.st && W.st.Hu && W.st.Hu.wn >= 10 ? (W.Hu < 0.8 ? -1 : W.Hu > 1.2 ? 1 : 0) : 0;
  const blocks = new Map(); F.forEach(f => { if (f.t < now - 36e5) return; const b = Math.floor((f.t - t0) / (6 * 36e5)); if (!blocks.has(b)) blocks.set(b, []); blocks.get(b).push(f); });
  const all = [];
  for (const fs of blocks.values()) {
    const lv = new Uint8Array(n), mr = new Int8Array(n).fill(-10), mu = new Uint8Array(n), ms = new Uint8Array(n), mt = new Uint8Array(n), ta = new Float64Array(n), tb = new Float64Array(n), ec = new Uint16Array(n), es = new Uint16Array(n), eh = new Uint8Array(n);
    for (const f of fs) {
      const e = f.scg ? f : envFrame(f.t);
      for (let k = 0; k < n; k++) {
        const r = f.ref[k], u = f.uh[k]; if (r < 40 && u < 10) continue;
        const L = mdLevel(r, u, e ? e.scg[k] / 10 : 0, e ? e.stg[k] / 20 : 0); if (!L) continue;
        if (L > lv[k]) lv[k] = L; if (r > mr[k]) mr[k] = r; if (u > mu[k]) mu[k] = u;
        if (e) { if (e.scg[k] > ms[k]) ms[k] = e.scg[k]; if (e.stg[k] > mt[k]) mt[k] = e.stg[k]; if (e.cpg && e.cpg[k] * 25 > ec[k]) ec[k] = e.cpg[k] * 25; if (e.srg && e.srg[k] * 2 > es[k]) es[k] = e.srg[k] * 2; if (e.shg && e.shg[k] > eh[k]) eh[k] = e.shg[k]; }
        if (L >= 3) { if (!ta[k] || f.t < ta[k]) ta[k] = f.t; if (f.t > tb[k]) tb[k] = f.t; }
      }
    }
    /* Group nearby points of level 3+ (within about 6 km of each other) into areas */
    const seen = new Uint8Array(n);
    for (let s0 = 0; s0 < n; s0++) {
      if (lv[s0] < 3 || seen[s0]) continue;
      const q = [s0], pts = []; seen[s0] = 1;
      while (q.length) { const k = q.pop(); pts.push(k); const i = k % nx, j = (k / nx) | 0; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const kk = jj * nx + ii; if (!seen[kk] && lv[kk] >= 3) { seen[kk] = 1; q.push(kk); } } }
      if (pts.length < 6) continue;
      let ws = 0, la = 0, lo = 0, pk = 0, R = -10, U = 0, SC = 0, ST2 = 0, CP = 0, SR = 0, SH = 0, A = Infinity, B = 0;
      for (const k of pts) { const w = lv[k]; ws += w; la += G.lat[k] * w; lo += G.lon[k] * w; pk = Math.max(pk, lv[k]); R = Math.max(R, mr[k]); U = Math.max(U, mu[k]); SC = Math.max(SC, ms[k]); ST2 = Math.max(ST2, mt[k]); CP = Math.max(CP, ec[k]); SR = Math.max(SR, es[k]); SH = Math.max(SH, eh[k]); if (ta[k] && ta[k] < A) A = ta[k]; if (tb[k] > B) B = tb[k]; }
      la /= ws; lo /= ws; const cl = Math.cos(la * Math.PI / 180);
      let rad = 0, sxx = 0, syy = 0, sxy = 0;
      for (const k of pts) { const dx = (G.lon[k] - lo) * cl * 69.1, dy = (G.lat[k] - la) * 69.1; rad = Math.max(rad, Math.hypot(dx, dy)); sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
      const tr = (sxx + syy) / 2, dd = Math.sqrt(Math.max(0, tr * tr - (sxx * syy - sxy * sxy))), l1 = tr + dd, l2 = tr - dd;
      all.push({ stage: 'fc', lv: Math.max(1, Math.min(10, pk + (pk >= 4 ? adj : 0))), raw: pk, adj: pk >= 4 ? adj : 0, lat: la, lon: lo, r: Math.max(12, Math.round(rad + 5)), t0: isFinite(A) ? A : fs[0].t, t1: (B || fs[fs.length - 1].t) + 36e5, ref: R, uh: U, scp: SC / 10, stp: ST2 / 20, cape: CP, srh: SR, shr: SH, pts: pts.length, elong: l2 > 0.5 ? Math.sqrt(l1 / l2) : 9 });
    }
  }
  /* 5.0: environment-only areas. No storms in the model, but where one forms the air supports supercells or tornadoes
     (the cap and cloud base already count in these indexes). At most two, the closest first. */
  const ENV = [];
  for (const f of F) {
    if (!f.scg || f.t < now - 36e5) continue;
    const seen = new Uint8Array(n), hot = k => (f.scg[k] >= 30 || f.stg[k] >= 20) && f.ref[k] < 40 && f.uh[k] < 10;
    for (let s0 = 0; s0 < n; s0++) {
      if (seen[s0] || !hot(s0)) continue;
      const q = [s0], pts = []; seen[s0] = 1;
      while (q.length) { const k = q.pop(); pts.push(k); const i = k % nx, j = (k / nx) | 0; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const kk = jj * nx + ii; if (!seen[kk] && hot(kk)) { seen[kk] = 1; q.push(kk); } } }
      if (pts.length < 60) continue;
      let la = 0, lo = 0, SC = 0, ST2 = 0, CP = 0, SR = 0, SH = 0, CI = 0;
      for (const k of pts) { la += G.lat[k]; lo += G.lon[k]; SC = Math.max(SC, f.scg[k]); ST2 = Math.max(ST2, f.stg[k]); CP = Math.max(CP, f.cpg[k] * 25); SR = Math.max(SR, f.srg[k] * 2); SH = Math.max(SH, f.shg[k]); if (f.cig) CI += f.cig[k] * 2; }
      la /= pts.length; lo /= pts.length; const cl = Math.cos(la * Math.PI / 180); let rad = 0;
      for (const k of pts) rad = Math.max(rad, Math.hypot((G.lon[k] - lo) * cl * 69.1, (G.lat[k] - la) * 69.1));
      const stp = ST2 / 20, lv = stp >= 2 ? 3 : stp >= 1 ? 2 : 1;
      ENV.push({ stage: 'env', lv, raw: lv, adj: 0, lat: la, lon: lo, r: Math.max(15, Math.round(rad + 5)), t0: f.t, t1: f.t + 3 * 36e5, ref: Math.max(...pts.map(k => f.ref[k])), uh: 0, scp: SC / 10, stp, cape: CP, srh: SR, shr: SH, cin: -Math.round(CI / pts.length), pts: pts.length, elong: 1 });
    }
  }
  /* One storm area crossing a 6-hour boundary is one discussion: merge areas that overlap and touch in time */
  all.sort((a, b) => a.t0 - b.t0);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], cl = Math.cos(a.lat * Math.PI / 180), d = Math.hypot((b.lon - a.lon) * cl, b.lat - a.lat) * 69.1;
    if (d > (a.r + b.r) * 0.7 || b.t0 > a.t1 + 36e5) continue;
    const w = a.pts + b.pts, la = (a.lat * a.pts + b.lat * b.pts) / w, lo = (a.lon * a.pts + b.lon * b.pts) / w, c2 = Math.cos(la * Math.PI / 180);
    const r = Math.max(a.r + Math.hypot((a.lon - lo) * c2, a.lat - la) * 69.1, b.r + Math.hypot((b.lon - lo) * c2, b.lat - la) * 69.1);
    Object.assign(a, { lat: la, lon: lo, r: Math.round(r), lv: Math.max(a.lv, b.lv), raw: Math.max(a.raw, b.raw), adj: a.lv >= b.lv ? a.adj : b.adj, t0: Math.min(a.t0, b.t0), t1: Math.max(a.t1, b.t1), ref: Math.max(a.ref, b.ref), uh: Math.max(a.uh, b.uh), scp: Math.max(a.scp, b.scp), stp: Math.max(a.stp, b.stp), cape: Math.max(a.cape, b.cape), srh: Math.max(a.srh, b.srh), shr: Math.max(a.shr, b.shr), pts: w, elong: Math.max(a.elong, b.elong) });
    all.splice(j, 1); j = i;
  }
  /* Environment areas that overlap in place and time are one; skip any that a storm area already covers */
  ENV.sort((a, b) => a.t0 - b.t0);
  for (let i = 0; i < ENV.length; i++) for (let j = i + 1; j < ENV.length; j++) { const a = ENV[i], b = ENV[j], cl = Math.cos(a.lat * Math.PI / 180); if (Math.hypot((b.lon - a.lon) * cl, b.lat - a.lat) * 69.1 > (a.r + b.r) * 0.7 || b.t0 > a.t1) continue; Object.assign(a, { t1: Math.max(a.t1, b.t1), lv: Math.max(a.lv, b.lv), raw: Math.max(a.raw, b.raw), scp: Math.max(a.scp, b.scp), stp: Math.max(a.stp, b.stp), cape: Math.max(a.cape, b.cape), srh: Math.max(a.srh, b.srh), shr: Math.max(a.shr, b.shr), r: Math.max(a.r, b.r), pts: a.pts + b.pts }); ENV.splice(j, 1); j = i; }
  const Lx = LX(), dist = m => Math.hypot((m.lon - Lx.lon) * Math.cos(Lx.lat * Math.PI / 180), m.lat - Lx.lat) * 69.1;
  const envs = ENV.filter(e => !all.some(a => Math.hypot((a.lon - e.lon) * Math.cos(e.lat * Math.PI / 180), a.lat - e.lat) * 69.1 < a.r + e.r * 0.5 && a.t0 < e.t1 && e.t0 < a.t1) && dist(e) <= 150).sort((a, b) => dist(a) - dist(b)).slice(0, 2);
  const out = all.sort((a, b) => b.lv - a.lv || b.pts - a.pts).slice(0, 6 - Math.min(envs.length, 2)).concat(envs).sort((a, b) => a.t0 - b.t0);
  /* Stage: happening now (NOAA ProbSevere storms, storm reports or a warning here inside the area while it is valid) */
  const ps = psStorms(), lsr = ST.lsr.d || [], warned = (D_last.metro || []).some(p => /Tornado Warning|Severe Thunderstorm Warning/.test(p.event));
  for (const m of out) {
    if (m.stage === 'fc' && now >= m.t0 - 36e5 && now <= m.t1) {
      const cl = Math.cos(m.lat * Math.PI / 180), inA = (la, lo) => Math.hypot((lo - m.lon) * cl, la - m.lat) * 69.1 <= m.r;
      const nPs = ps.filter(x => x.ps >= 10 && inA(x.la, x.lo)).length, nR = lsr.filter(r => r.t > now - 2 * 36e5 && isFinite(r.lat) && inA(r.lat, r.lon)).length;
      if (nPs || nR || (warned && inA(Lx.lat, Lx.lon))) { m.stage = 'live'; m.live = { ps: nPs, rp: nR, warn: warned && inA(Lx.lat, Lx.lon) }; }
    }
    if (RF.steps.length) { m.ens = refsNear(m.lat, m.lon, m.t0, m.t1, 'u25'); m.ensR = refsNear(m.lat, m.lon, m.t0, m.t1, 'r40'); }
  }
  out.forEach((m, i) => { m.id = i + 1; Object.assign(m, mdText(m, W)); });
  MDM = { k: k0, v: out };
  return out;
}
function mdThreats(m) {
  const t = [];
  if (m.stp >= 1 && m.uh >= 75) t.push('a few tornadoes'); else if (m.stp >= 0.5 && m.uh >= 25) t.push('a brief tornado or two');
  if (m.ref >= 55 && (m.scp >= 2 || m.uh >= 50)) t.push('large hail'); else if (m.ref >= 55) t.push('hail');
  if (m.elong >= 3 && m.ref >= 50) t.push('damaging winds along a line of storms'); else if (m.shr >= 40 && m.ref >= 50) t.push('damaging gusts');
  if (m.t1 - m.t0 >= 5 * 36e5 && m.ref >= 50) t.push('repeated downpours and flooding');
  if (!t.length) t.push(m.ref >= 50 ? 'heavy rain, lightning and gusty winds' : 'lightning and heavy rain');
  return t;
}
const mdJoin = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const mdCityKey = m => m.lat.toFixed(2) + ',' + m.lon.toFixed(2);
/* The nearest town for the area's center, from the NWS points service (asked once per area) */
function mdCity(m) {
  const k = mdCityKey(m); if (k in MDCITY) return MDCITY[k]; MDCITY[k] = '';
  getJ(`${NWS}/points/${m.lat.toFixed(4)},${m.lon.toFixed(4)}`).then(j => { const r = j && j.properties && j.properties.relativeLocation && j.properties.relativeLocation.properties; if (r && r.city) { MDCITY[k] = `${r.city}, ${r.state}`; MDM.k = ''; lastHTML = ''; render(); } }).catch(() => {});
  return '';
}
function mdText(m, W) {
  const Lx = LX(), now = Date.now(), cl = Math.cos(Lx.lat * Math.PI / 180), d = Math.round(Math.hypot((m.lon - Lx.lon) * cl, m.lat - Lx.lat) * 69.1), b = (Math.atan2((m.lon - Lx.lon) * cl, m.lat - Lx.lat) * 180 / Math.PI + 360) % 360;
  const city = mdCity(m), where = d <= 8 ? `over ${LN()}` : `centered ${d} mi ${cardinal(b)} of ${LN()}`;
  const when = m.t0 <= now + 18e5 ? `now through ${fHM(m.t1)}` : dayKey(m.t0) === dayKey(m.t1 - 1) ? `${dayWord(m.t0)}, ${fHM(m.t0)} to ${fHM(m.t1)}` : `${dayWord(m.t0)} ${fHM(m.t0)} to ${dayWord(m.t1)} ${fHM(m.t1)}`;
  const inside = [...(Lx && d <= m.r ? [LN()] : []), ...WATCH().filter(w => Math.hypot((w.lon - m.lon) * cl, w.lat - m.lat) * 69.1 <= m.r && !(Lx && sameSpot(w, { lat: Lx.lat, lon: Lx.lon }))).map(w => String(w.n).split(',')[0])];
  const th = mdThreats(m), mid = (m.t0 + m.t1) / 2, s = spcFor(mid);
  const ing = m.cape ? `Instability near ${m.cape.toLocaleString()} J/kg${m.shr ? ` with ${m.shr} kt of deep wind shear` : ''} ${m.scp >= 2 ? 'supports rotating storms' : m.shr >= 30 ? 'supports organized storms' : 'favors short-lived pulse storms'}.` : '';
  const cap = m.cin <= -100 ? ` A cap (CIN near ${m.cin} J/kg) holds storms down unless a front, dryline or outflow breaks it.` : '';
  const ens = m.ens != null ? ` The REFS ensemble gives ${m.ens}% for rotating storms${m.ensR != null ? ` and ${m.ensR}% for strong storms` : ''} nearby (${m.ens >= 40 || (m.ensR || 0) >= 50 ? 'it agrees' : m.ens >= 15 || (m.ensR || 0) >= 25 ? 'some members agree' : 'few members agree'}).` : '';
  const stg = m.stage === 'env' ? `Environment only: no model makes storms here yet, but if one forms the air supports ${m.stp >= 1 ? 'tornadic supercells' : 'supercells'}.${cap}`
    : m.stage === 'live' ? `Happening now: ${[m.live.ps ? `NOAA ProbSevere is tracking ${m.live.ps} storm${m.live.ps > 1 ? 's' : ''}` : '', m.live.rp ? `${m.live.rp} storm report${m.live.rp > 1 ? 's' : ''} in the last 2 hours` : '', m.live.warn ? `a warning covers ${LN()}` : ''].filter(Boolean).join(', ')} inside this area.`
    : `Forecast: the HRRR model makes storms here.${ens}`;
  const summary = (m.stage === 'env' ? `${stg} Watch ${when} for storms trying to form.` : `The HRRR model ${m.t0 <= now + 18e5 ? 'has' : 'develops'} ${MDN[m.lv].toLowerCase()} here ${when}. ${ing} Main threats: ${mdJoin(th)}.`).replace(/\s+/g, ' ').trim();
  const body = [
    `Stage: ${stg}`,
    m.stage === 'env' ? '' : `Simulated radar peaks near ${m.ref} dBZ${m.uh >= 25 ? `, and updraft helicity reaches ${m.uh} m²/s² (rotating updrafts)` : m.uh >= 10 ? `, with weak rotation (updraft helicity ${m.uh} m²/s²)` : ''}.`,
    m.srh ? `Low-level spin (0–1 km helicity) reaches ${m.srh} m²/s²; the supercell index peaks near ${m.scp.toFixed(1)} and the tornado index near ${m.stp.toFixed(1)}${m.stp >= 1 ? ', a tornado-favorable setup' : ''}.` : '',
    m.elong >= 3 && m.stage !== 'env' ? `The storms organize into a line roughly ${Math.round(m.r * 2)} miles long.` : '',
    m.stage !== 'env' && cap ? cap.trim() : '',
    s && (s.cat || s.any) && d <= m.r + 40 ? `SPC for ${LN()} in this period: ${s.cat ? (CATN[s.cat] || s.cat) + ' risk' : `${s.any}% severe probability`}.` : '',
    `Track record here: the model's rotating-storm signal is trusted ×${W.Hu.toFixed(2)}${m.adj ? `, so this area was ${m.adj > 0 ? 'raised' : 'lowered'} one level` : ''}.`,
    `Confidence: ${m.t0 - now < 6 * 36e5 ? 'moderate' : 'low'}. The HRRR can be off by an hour or two and 20 to 50 miles; NOAA's ProbSevere rates each real storm once it forms (Radar tab).`,
  ].filter(Boolean).join(' ');
  const head = `🧭 METROID DISCUSSION ${m.id} · LEVEL ${m.lv} OF 10`, place = `About ${m.r * 2} mi across, ${where}${city ? ` (near ${city})` : ''}`;
  const text = [head, `Concerning: ${m.stage === 'env' ? 'Storm environment (no storms forecast yet)' : MDN[m.lv]}`, `Stage: ${MDSTG[m.stage]}`, `Area: ${place}`, `Valid: ${when}`, inside.length ? `Your places inside: ${inside.join(', ')}` : '', '', `SUMMARY: ${summary}`, '', `DISCUSSION: ${body}`, '', MDGUIDE, `From the NOAA HRRR run of ${dt(HR.run.ref)}. Made by Metroid Weather's own model, not an official NWS or SPC product; follow NWS watches and warnings.`].filter((x, i, a) => x || a[i - 1]).join('\n');
  return { when, where, place, inside, th, summary, body, text, d, stg };
}
const MDSTG = { env: 'Environment only', fc: 'Forecast', live: 'Happening now' };
/* Circles on the map at the forecast hours each area is active */
function mdDraw(st) {
  if (!FMD) return; FMD.clearLayers(); if (!mlOn('md') || mLay() !== 'radar' || st.k !== 'f') return;
  for (const m of mdAll()) {
    const on = st.t >= m.t0 - 36e5 && st.t <= m.t1, col = MDCOL(m.lv); if (!on) continue;
    const pop = `<b>Metroid discussion ${m.id} · level ${m.lv}/10</b><br>${esc(MDN[m.lv])} · ${esc(m.when)}<br><span class="sm">${esc(m.summary)}</span><br><button class="lnk" data-act="mdopen" data-t="${m.id}">Read the discussion</button>`;
    L.circle([m.lat, m.lon], { radius: m.r * 1609.34, color: col, weight: on ? 2.5 : 1.2, opacity: on ? 0.95 : 0.4, dashArray: '7 6', fillColor: col, fill: false }).bindPopup(pop).addTo(FMD);
    L.marker([m.lat + m.r / 69.1, m.lon], { icon: L.divIcon({ className: 'mdlab', html: `<span style="border-color:${col};opacity:${on ? 1 : 0.55}">MD ${m.id} · ${m.lv}/10</span>`, iconSize: null }), keyboard: false }).bindPopup(pop).addTo(FMD);
  }
}
function mdCard() {
  if (!LX()) return '';
  const M = mdAll(), F = HR.frames, hz = F.length ? (F[F.length - 1].t - Date.now() > 20 * 36e5 ? '48' : '18') : '18';
  let body;
  if (!M.length) return ''; // shown only when there is an area to watch
  if (!F.length) body = hrrrStat();
  else if (!M.length) body = `<p class="empty">No areas of concern in the latest HRRR run (next ${hz} hours).</p>`;
  else body = M.map(m => {
    SHR['md' + m.id] = () => [`Metroid discussion ${m.id}`, m.text];
    return `<div class="mdrow" id="md-${m.id}" style="border-color:${MDCOL(m.lv)}"><div class="mdh"><span class="mdlv" style="background:${MDCOL(m.lv)}">${m.lv}</span><div><b>Discussion ${m.id}: ${esc(m.stage === 'env' ? 'Storm environment' : MDN[m.lv])}</b> <span class="mdst ${m.stage}">${MDSTG[m.stage]}</span><p class="mute sm">${esc(m.when)} · ${esc(m.place)}</p></div></div>
      ${m.inside.length ? `<p class="sm"><b>Your places inside:</b> ${esc(m.inside.join(', '))}</p>` : ''}<p class="sm">${esc(m.summary)}</p>
      ${det('md' + m.id, 'Read the full discussion', `<p class="sm">${esc(m.body)}</p><p class="mute sm">${esc(MDGUIDE)}</p>`)}
      <div class="btns"><button class="btn" data-act="mdmap" data-t="${m.id}">Show on map</button><button class="btn" data-act="mdtext" data-t="${m.id}">Text it</button><button class="btn" data-act="share" data-k="md${m.id}">Share</button></div></div>`;
  }).join('');
  const top = M.length ? Math.max(...M.map(m => m.lv)) : 0;
  return card('Metroid discussions', `<p class="mute sm">The app's own areas of concern from the HRRR model, rated 1 to 10, each with a discussion written from the model's numbers and this spot's track record, in the style of an SPC mesoscale discussion. Each is tagged <b>Environment only</b> (the air could support severe storms, none forecast yet), <b>Forecast</b> (the model makes storms; the REFS ensemble says how many of its runs agree) or <b>Happening now</b> (NOAA ProbSevere storms, reports or a warning inside it). Not an official NWS or SPC product.</p>${body}${F.length ? `<p class="mute sm">From the HRRR run of ${esc(dt(HR.run.ref))}. ${esc(MDGUIDE)}</p>` : ''}`, '', 's-md', M.length ? `${M.length} area${M.length === 1 ? '' : 's'} · highest level ${top}/10` : 'No areas of concern');
}
/* Leaflet popups keep taps from reaching the page; their buttons are passed on through a stand-in inside the page */
function popActs(e) {
  const el = e.popup.getElement(); if (!el) return;
  el.querySelectorAll('[data-act]').forEach(b => { b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); if (b.dataset.act === 'go') { go(b.dataset.t); return; } const p = document.createElement('button'); Object.assign(p.dataset, b.dataset); p.hidden = true; document.getElementById('main').appendChild(p); p.click(); p.remove(); }; });
}

/* ---------- views ---------- */
let PHSEL = null, LRST = 0;
function tlSVG(P) {
  const Wd = 480, Ht = 128, bw = 10, top = 24, base = 100, mid = new Set();
  let h = `<svg id="ptl" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="Storm chance and level for the next 48 hours">`;
  h += `<line x1="0" x2="${Wd}" y1="${base}" y2="${base}" class="ptax"/>`;
  [0.25, 0.5, 0.75].forEach(f => { h += `<line x1="0" x2="${Wd}" y1="${(base - f * (base - top)).toFixed(1)}" y2="${(base - f * (base - top)).toFixed(1)}" class="ptgr"/>`; });
  P.hrs.forEach((x, i) => {
    const X = i * bw, hh = Math.max(3, x.Pt * (base - top)), lh = lhr(x.t);
    if (lh === 0 && i) { mid.add(i); h += `<line x1="${X}" x2="${X}" y1="6" y2="${base}" class="ptday"/><text x="${X + 3}" y="15" class="ptdl">${esc(fD.format(x.t))}</text>`; }
    h += `<rect data-act="phr" data-t="${i}" x="${X + 1}" y="${(base - hh).toFixed(1)}" width="${bw - 2}" height="${hh.toFixed(1)}" rx="1.5" class="ptb lv${x.lv}${PHSEL === i ? ' sel' : ''}"/>`;
    if (x.Sv >= 0.02) h += `<rect x="${X + 1}" y="${base + 3}" width="${bw - 2}" height="5" class="pts lv${x.lv}" opacity="${Math.min(1, 0.35 + x.Sv * 2).toFixed(2)}"/>`;
    if (i % 6 === 0) h += `<text x="${X + 1}" y="${base + 22}" class="ptl">${i === 0 ? 'Now' : esc(fHM(x.t).replace(':00', ''))}</text>`;
  });
  if (!mid.size) h += `<text x="3" y="15" class="ptdl">${esc(fD.format(P.hrs[0].t))}</text>`;
  return h + '</svg>';
}
function hrDetail(x) {
  const parts = [`<b class="c${x.lv}">${PLVN[x.lv]}</b>`, `Storm chance <b>${pct(x.Pt)}</b>`];
  if (x.Sv >= 0.01) parts.push(`Severe <b>${pct(x.Sv)}</b>`);
  const hz = [['Tornado', x.tor], ['Hail', x.hail], ['Wind', x.wind]].filter(z => z[1] >= 0.01).map(z => `${z[0]} ${pct(z[1])}`);
  let s = `<p class="sm"><b>${esc(fD.format(x.t))} ${esc(fHM(x.t))}</b> · ${parts.join(' · ')}${hz.length ? ' · ' + hz.join(', ') : ''}</p><div class="kv">`;
  s += kv('NWS thunder', x.T == null ? '—' : Math.round(x.T) + '%');
  s += kv('SPC', x.s ? (x.s.day <= 2 ? `${CATN[x.s.cat] || 'None'}${x.s.any ? ' · ' + x.s.any + '%' : ''}` : `${x.s.any}% (Day ${x.s.day})`) : '—');
  s += kv('HRRR storms near', x.fr ? (x.fr.s.r10 >= 20 ? x.fr.s.r10 + ' dBZ' : 'None') : '—');
  s += kv('HRRR rotation', x.fr ? (x.fr.s.u25 >= 25 ? `${x.fr.s.u25} · ${x.fr.s.dU < 999 ? x.fr.s.dU + ' mi' : ''}` : 'None') : '—');
  s += kv('50+ mph gusts', Math.round(x.g50) + '%');
  if (x.fr && x.fr.s.lt10 != null) s += kv('HRRR lightning · hail', `${x.fr.s.lt10 >= 0.02 ? 'lightning within 10 mi' : 'no lightning'} · ${x.fr.s.hl25 >= 0.25 ? x.fr.s.hl25.toFixed(1) + ' in hail' : 'no hail'}`);
  if (x.nb != null) s += kv('NOAA blend thunder', Math.round(x.nb) + '%');
  if (x.rf) s += kv('REFS ensemble', `lightning ${x.rf.lt ?? 0}% · storms ${x.rf.r40 ?? 0}% · rotating ${x.rf.u25 ?? 0}%`);
  if (x.env) s += kv('Storm ingredients (HRRR, within 25 mi)', `instability ${x.env.cape.toLocaleString()} J/kg · low-level spin ${x.env.srh} m²/s² · shear ${x.env.shr} kt · supercell ${x.env.scp} · tornado ${x.env.stp}${x.env.cin != null ? ` · cap ${x.env.cin} J/kg` : ''}${x.env.lcl != null ? ` · cloud base ${x.env.lcl} m` : ''}`);
  else if (x.fr && x.fr.s.cape) s += kv('Instability', x.fr.s.cape + ' J/kg');
  return s + '</div>';
}
/* 5.0.2: say which models are not in the odds yet, so a number that is still settling doesn't look final */
function prMiss() {
  const M = [['hrrr', 'HRRR', () => HR.frames.length], ['nbm', 'NOAA blend', () => NBD()], ['refs', 'REFS ensemble', () => ST.refs.d && ST.refs.d.loc === locKey()], ['gml', 'SPC machine learning', () => ST.gml.d && ST.gml.d.loc === locKey()]].filter(([k, , ok]) => ST[k] && !ok()), n = x => x.map(m => m[1]).join(', ');
  const bad = M.filter(([k]) => ST[k].err && !ST[k].busy), wait = M.filter(m => !bad.includes(m));
  return (wait.length ? `<p class="sm c1"><b>Still loading:</b> ${esc(n(wait))}. The odds can change when they arrive (up to 5 minutes).</p>` : '') + (bad.length ? `<p class="sm c2"><b>Not in these odds:</b> ${esc(n(bad))}. NOAA's server didn't answer; retrying.</p>` : '');
}
function prHero(P) {
  const lv = P.top, why = P.why;
  const sh = EXON() || EXO.has('s-prh');
  return `<section class="card prh${sh ? ' exs' : ''}" style="border-left-color:var(--l${lv})">${EXON() ? '' : `<button class="exb${sh ? ' on' : ''}" data-act="ex" data-k="s-prh" aria-label="${sh ? 'Hide' : 'Show'} explanations" aria-pressed="${sh}">?</button>`}<div class="prtop">${ico('i-storm', 'prico')}<div><span class="prlv l${lv}">${esc(PLVN[lv])}</span><p class="prwin">${lv ? esc(prWin(P)) : 'No storms expected in the next 48 hours'}</p></div></div>
  ${why.length ? `<ul class="prwhy">${why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  ${prMiss()}<p class="mute sm">This app's own estimate, not an NWS forecast.</p><p class="mute sm ex">Built from NOAA data for ${esc(LNF())}${P.W.st.days >= 10 ? ` and tuned by ${P.W.st.days} days of checking forecasts here` : ''}. Watches, warnings and the alarm always come from NWS.</p></section>`;
}
function hrrrStat() {
  const s = ST.hrrr, pr = HR.prog, n = HR.frames.length;
  const pg = s.busy ? `Downloading the HRRR model${pr && pr.done ? `: ${pr.done} of ${pr.of} hours` : ''}…` : '';
  if (!n) return `<p class="${pg ? 'mute ' : ''}sm">${pg || (nmPaused() ? esc(nmMsg()) + '.' : s.err ? `HRRR model data unavailable (${esc(s.err)}). Retrying.` : prStormy() ? 'Waiting for HRRR model data.' : 'HRRR model data loads when you open this tab or when storms are possible.')}</p>`;
  const last = HR.frames[n - 1], hold = nmPaused() && (HR.miss || s.err) ? ` ${esc(nmMsg())}.` : HR.miss && !s.busy ? ` ${HR.miss} hour${HR.miss > 1 ? 's' : ''} didn't download; retrying.` : '';
  return `<p class="mute sm">HRRR run from ${esc(dt(HR.run.ref))}${HR.ext ? ` (out to ${esc(dt(last.t))} from the ${esc(tm(HR.ext.ref))} run)` : ` through ${esc(dt(last.t))}`}.${hold} NOAA's hourly 3 km model; it can miss timing by an hour or two and placement by 20 to 50 miles, so look at the pattern, not the exact spot. ${pg}</p>`;
}
function prLive() {
  const st = psStorms().filter(s => s.d <= 100 && (s.ps >= 3 || s.d <= 25 || s.path.eta != null)).sort((a, b) => (b.ps + (b.path.eta != null ? 40 : 0) - b.d / 4) - (a.ps + (a.path.eta != null ? 40 : 0) - a.d / 4)).slice(0, 6), old = psOld();
  const s = ST.ps; if (s.d ? !st.length && old < 10 : !s.err) return ''; // no storms near: nothing to show
  let body;
  if (!s.d) body = s.err ? `<p class="empty">ProbSevere unavailable (${esc(s.err)}). Retrying.</p>` : '<p class="mute sm">Loading NOAA ProbSevere…</p>';
  else if (!st.length) body = `<p class="empty">No storms within 100 miles right now.</p>`;
  else body = st.map(x => {
    const p = x.path, over = p.over, hit = p.eta != null && !over;
    return `<div class="psrow" style="border-color:${PSCOL(x)}"><div class="psh"><b>${over ? 'Over you' : `Front edge ${Math.round(p.edge)} mi, ${cardinal(brg(p))}`}</b><span class="mute sm">moving ${cardinal(p.dir)} ${spU(p.mph)}</span></div>
      <div class="psb">${[['Tornado', x.pt], ['Hail', x.ph], ['Wind', x.pw], ['Any', x.ps]].map(([n, v]) => `<span class="${v >= 50 ? 'c3' : v >= 20 ? 'c2' : v >= 10 ? 'c1' : ''}"><b class="hud">${v}%</b>${n}</span>`).join('')}</div>
      <p class="sm">${hit ? `<b class="c2">Headed your way:</b> front edge ${psEta(p.eta)}` : over ? '<b class="c2">On top of your location now</b>' : p.tmin > 0 && p.dmin < p.d ? `Closest pass about ${Math.round(p.dmin)} mi in ${Math.round(p.tmin)} min` : 'Moving away or past you'}${x.mesh >= 0.5 ? ` · radar hail estimate ${x.mesh.toFixed(2)} in` : ''}</p></div>`;
  }).join('');
  return card('Live storms near you', `<p class="mute sm">NOAA/CIMSS ProbSevere v3 is a set of machine-learning models NOAA runs on every storm, using radar, satellite, lightning and the HRRR environment. Percentages are its odds of a tornado, 1 in.+ hail or 58 mph+ wind in the next 60 minutes. Arrival times are estimates: about 4 in 10 storms on this path weaken or miss, and new ones can form close by. Act on NWS warnings, not on these times.${s.d ? ` Data ${esc(tm(s.d.valid))}.` : ''}</p>${s.d && old >= 10 ? `<p class="sm c2"><b>This storm data is ${old} minutes old.</b> Storms have moved since then.</p>` : ''}${body}`);
}
function bfLine(L) {
  const b = L.bf, s = ST.bf, yrs = Math.round((Date.now() - dayStart(BFSTART)) / 864e5 / 365.25);
  if (!b) return LX() ? '<p class="mute sm">Getting SPC outlooks and storm reports for this spot from NOAA, back to 2020…</p>' : '';
  if (b.done && b.v === 2) return `<p class="mute sm">Includes NOAA's SPC archive from ${BFSTART.slice(0, 4)} on (${b.n.toLocaleString()} days): the day-ahead outlook for this spot and the storm reports within 25 miles.</p>`;
  const done = Math.max(0, Math.round((Date.now() - dayStart(b.cur)) / 864e5));
  return `<p class="mute sm">Learning from NOAA's SPC archive back to ${BFSTART.slice(0, 4)}: ${(done / 365.25).toFixed(1)} of about ${yrs} years so far${bfWifi() ? '. The older years (about 30 MB) wait for Wi-Fi' : s.err ? ` (paused: ${esc(s.err)}; retrying)` : '. It keeps going while the app is open'}.</p>`;
}
function ncLine(L) {
  const n = L.nc, s = ST.ncei; if (!LX()) return '';
  if (!n) return `<p class="mute sm">Thunder history: finding the nearest NOAA hourly weather station${s.err ? ` (${esc(s.err)}; retrying)` : '…'}</p>`;
  const ys = Object.keys(n.yrs).filter(y => n.yrs[y] !== 'none').length, tot = new Date().getUTCFullYear() - NCY0 + 1;
  return `<p class="mute sm">Thunder history: ${esc(n.name.replace(/, [A-Z]{2} US$/, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()))} (${n.mi} mi), NOAA NCEI hourly records: ${n.td.length} thunder days in ${ys} of ${tot} years${n.done ? '' : bfWifi() || nat('metered') === true ? '; older years wait for Wi-Fi' : '; loading'}.</p>`;
}
function radLine(L) {
  const r = Object.values(L.days).filter(d => d.rad && !d.rad.q), h = r.filter(d => d.rad.mesh >= 1).length, ro = r.filter(d => d.rad.rot >= 15).length;
  return `<p class="mute sm">Radar check (NOAA MRMS, within 25 mi): ${r.length ? `${r.length} stormy day${r.length === 1 ? '' : 's'} scored, ${h} with radar hail of 1 in or more, ${ro} with strong rotation` : 'starts with the next stormy day'}. Radar hail counts as severe even when nobody reports it.</p>`;
}
/* 5.0: how the app's own day odds held up by lead time, and what "about this much" really brought */
function leadTab(W) {
  const C = W.CAL; if (!C || !C.ts.some(G => G.n)) return '<p class="mute sm">Accuracy by lead time: the app started keeping its day odds at each lead time in 5.0; this fills in as days are checked.</p>';
  const sk = G => G.skill == null ? `<span class="mute">${G.n} day${G.n === 1 ? '' : 's'}</span>` : `<b class="${G.skill > 0.05 ? '' : 'c2'}">${G.skill >= 0 ? Math.round(G.skill * 100) + '% better' : Math.round(-G.skill * 100) + '% worse'}</b> <span class="mute">(${G.n})</span>`;
  const rows = [0, 1, 2].map(g => `<tr><td>${LEADN[g]}</td><td>${sk(C.ts[g])}</td><td>${sk(C.sev[g])}</td></tr>`).join('');
  const bins = C.ts[1].bins.map((b, i) => b.n >= 4 ? `<tr><td>${Math.round(CB[i] * 100)}–${Math.round(Math.min(1, CB[i + 1]) * 100)}%</td><td class="n">${b.n}</td><td class="n">${Math.round(b.pm * 100)}%</td><td class="n"><b>${Math.round(b.o / b.n * 100)}%</b></td></tr>` : '').join('');
  return `<p class="sgh">Accuracy by lead time</p><p class="mute sm">Compared with guessing from this spot's history alone (a skill score; above 0% means the forecast added something).</p><table class="ltab"><tr><th>Made</th><th>Thunder</th><th>Severe</th></tr>${rows}</table>
    ${bins ? `<p class="sgh">Calibration, the day before</p><table class="ltab"><tr><th>App said</th><th>Days</th><th>Average</th><th>Happened</th></tr>${bins}</table><p class="mute sm">Once a band has 5 or more days (and 20 in all), the 5-day odds are corrected toward what really happened.</p>` : ''}`;
}
function tfTab(W) {
  const T = W.TF; if (!T) return '';
  const n = T.n.hi.n + T.b.hi.n; if (!n) return `<p class="sgh">Temperature check</p><p class="mute sm">Each day the app keeps tomorrow's NWS and NOAA-blend highs, lows and peak gusts, then checks them against NOAA's RTMA analysis at this spot (hourly, 2.5 km). Results appear after the first full day.</p>`;
  const dk = v => isC() ? v * 5 / 9 : v, c = x => x.n ? `${x.bias >= 0.5 ? '+' : ''}${dk(x.bias).toFixed(1)}° · ±${dk(x.mae).toFixed(1)}°` : '—', g = x => x.n ? `${x.bias >= 0.5 ? '+' : ''}${sp(x.bias)} · ±${sp(x.mae)} ${wu()}` : '—';
  return `<p class="sgh">Temperature check (NOAA RTMA answer key)</p><table class="ltab"><tr><th></th><th>High</th><th>Low</th><th>Peak gust</th></tr><tr><td>NWS</td><td>${c(T.n.hi)}</td><td>${c(T.n.lo)}</td><td>${g(T.n.g)}</td></tr><tr><td>NOAA blend</td><td>${c(T.b.hi)}</td><td>${c(T.b.lo)}</td><td>${g(T.b.g)}</td></tr></table>
    <p class="mute sm">Last 60 days, forecasts made the day before (${T.n.hi.n} days). The first number is the average lean (+ means too warm or too windy), the second the typical miss. RTMA highs and lows come from hourly analyses, so they can run a degree under the true peak.</p>`;
}
/* Days like today and tomorrow */
function secAnalog() {
  if (!LX()) return '';
  const now = Date.now(), L = lrn(), A = [dayKey(now), dayKey(now + 864e5)].map(k => analogs(k)).filter(a => a && (((L.days[a.k] || {}).fc || {}).lv >= 1 || ((L.days[a.k] || {}).fc || {}).c >= 1 || a.ts >= 3));
  if (!A.length) return '';
  const row = a => {
    const nm = a.k === dayKey(now) ? 'Today' : 'Tomorrow';
    return `<div class="lrow"><b>${nm}</b><span>${a.ts} of ${a.n} similar days had thunder · ${a.sev} had severe storms within 25 mi${a.ty.length ? ` (${esc(a.ty.join(', ').toLowerCase())})` : ''}${a.start != null ? ` · storms usually started around ${fHM(dayStart(a.k) + a.start * 36e5)}` : ''}</span></div>
      ${det('anl' + nm, 'Show the days', `<div class="anl">${a.days.map(x => `<span>${esc(fMD.format(dayStart(x.k) + 12 * 36e5))} ${x.k.slice(0, 4)}: ${x.v ? 'severe' : x.t ? 'thunder' : 'quiet'}</span>`).join('')}</div>`)}`;
  };
  return card('Days like today', `${A.map(row).join('')}<p class="mute sm">Past days at this spot with a similar setup: time of year, SPC risk level, the NWS thunder chance and (from 5.0 on) the HRRR storm environment. A reality check, not a forecast.</p>`, '', 's-analog', A.map(a => `${a.ts}/${a.n} thunder`).join(' · '));
}
function seasTab(W) {
  const C = W.CL; if (!C) return '';
  const rows = [3, 2, 1, 0, -1].filter(b => C.ts[b].n + C.sev[b].n > 0).map(b => `<tr><td>${b < 0 ? 'No risk' : esc(TRKN[b])}</td><td>${C.ts[b].w}</td><td><b class="hud">${pct(C.ts[b].p)}</b></td><td><b class="hud">${pct(C.sev[b].p)}</b></td><td>${W.Sc && W.Sc[b] != null ? '×' + W.Sc[b].toFixed(2) : '—'}</td></tr>`).join('');
  return rows ? `<p class="sgh">This time of year here</p><table class="ltab"><tr><th>SPC day ahead</th><th>Days</th><th>Thunder</th><th>Severe</th><th>SPC trust</th></tr>${rows}</table><p class="mute sm">Days within about six weeks of today's date count fully, the rest of the year less. "SPC trust" scales SPC's severe odds at that risk level here. Feeds the 48-hour odds and days 3–5.</p>` : '';
}
function trackTab() {
  const r = lrnTrack(), rows = [3, 2, 1, 0].filter(c => r[c] && r[c].n).map(c => `<tr><td>${esc(TRKN[c])}</td><td>${r[c].n}</td><td>${r[c].hit}</td><td><b class="hud">${Math.round(100 * r[c].hit / r[c].n)}%</b></td></tr>`).join('');
  return rows ? `<p class="sgh">Track record here</p><table class="ltab"><tr><th>SPC day ahead</th><th>Days</th><th>Severe</th><th>Rate</th></tr>${rows}</table><p class="mute sm">How often each SPC risk level, issued the day before, was followed by a tornado, hail or wind report within 25 miles.</p>` : '';
}
function prLearn() {
  const st = lrnStats(), L = lrn(), W = learnW(), ks = Object.keys(L.days).sort().reverse(), today = dayKey(Date.now());
  const rows = Object.entries(LSRC).map(([k, [n, tg]]) => { const r = st[k]; return `<tr><td>${esc(n)}</td><td>${r.ev ? `${r.hit} of ${r.ev}` : '—'}</td><td>${r.n ? r.fa : '—'}</td><td><b class="hud">×${W[k].toFixed(2)}</b></td></tr>`; }).join('');
  const recent = ks.filter(k => k <= today).slice(0, 7).map(k => {
    const d = L.days[k], fc = d.fc, o = d.out;
    const f = fc ? (fc.bf ? `SPC: ${fc.c >= 0 ? CATN[CATS[fc.c]] : 'no risk'}` : `${fc.late ? 'same-day ' : ''}${PLVN[fc.lv || 0]}`) : 'not logged';
    const out = !o ? (k === today ? 'today' : 'checking soon') : [o.ts ? 'thunder' : o.ts === false ? 'no thunder' : '', o.n ? `${o.n} severe report${o.n > 1 ? 's' : ''} within 25 mi (${o.ty.join(', ').toLowerCase()})` : '', o.warn ? (o.warn.includes('TO') ? 'tornado warning' : 'severe warning') : ''].filter(Boolean).join(' · ') || 'quiet';
    return `<div class="lrow"><b>${esc(fMD.format(dayStart(k) + 12 * 36e5))}</b><span>${esc(f)}</span><span class="mute">${esc(out)}</span></div>`;
  }).join('');
  return card('Track record', `<p class="sm">Every day the app saves what it expected for ${esc(LNF())} the day before, then checks it against what happened: thunder at ${STNS()[0] ? esc(STNS()[0][0]) : 'the nearest NWS station'}, SPC storm reports within 25 miles, radar hail, and warnings here. A warning with nothing severe confirmed within 25 miles counts as half a severe day. Sources that keep over-calling storms here get trusted less, and ones that under-call get trusted more (between ×0.5 and ×1.5).</p>
    <p class="sm"><b>${st.days}</b> day${st.days === 1 ? '' : 's'} checked · ${st.ts} with thunder · ${st.sev} with severe weather${st.wrn ? ` · ${st.wrn} with only a warning` : ''}${st.days < 10 ? ` · trust starts adjusting after 10 checked days` : ''}</p>
    ${bfLine(L)}${ncLine(L)}${radLine(L)}${W.tn ? `<p class="mute sm">Timing: ${W.tn} stormy day${W.tn === 1 ? '' : 's'} compared so far; ${W.tn >= 5 ? (Math.abs(W.toff) >= 1 ? `storms have started about ${Math.abs(W.toff)} h ${W.toff > 0 ? 'later' : 'earlier'} than forecast, so the window is shifted by that much` : 'storms have arrived on time, within an hour') : 'needs 5 before it adjusts the window'}.</p>` : ''}<p class="mute sm">Storm types: ${styBfLine()}</p>
    <table class="ltab"><tr><th>Source</th><th>Caught</th><th>False alarms</th><th>Trust</th></tr>${rows}</table>
    ${trackTab()}
    ${seasTab(W)}
    ${leadTab(W)}${tfTab(W)}
    ${recent ? `<p class="sgh">Recent days</p>${recent}` : ''}
    <p class="mute sm">Severe storms at one spot are rare, so this gets sharper over a storm season, not a week. Learning stays on this phone and is kept separately for each location.</p>
    <div class="btns"><button class="btn" data-act="lrnreset">${LRST && Date.now() - LRST < 5000 ? 'Tap again to erase' : 'Reset learning'}</button></div>`, '', 's-learn', `${st.days} day${st.days === 1 ? '' : 's'} checked · ${st.ts} with thunder · ${st.sev} severe`);
}
/* ---------- 4.3: every storm type in the storm types guide, forecast and learned for each location ---------- */
// [key, group, name, what it is, how the app checks whether it happened here]
const STYP = [
  ['thun', 0, 'Any thunderstorm', 'Any storm with thunder and lightning.', 'thunder reported at the station'],
  ['pulse', 0, 'Pulse storm', 'Brief single-cell storms from daytime heat: heavy rain, small hail, a short severe burst.', 'thunder on a day of 80° or more, with no more than one severe report within 25 mi'],
  ['dry', 0, 'Dry thunderstorm', 'High-based storms with lightning but little rain reaching the ground; they can start grass fires.', 'thunder with under 0.05 in of rain at the station'],
  ['multi', 0, 'Multicell cluster', 'Groups of storms at different stages moving together for hours: downpours, hail, gusty winds.', 'thunder plus a severe report within 25 mi, hail, or a gust of 45 mph or more'],
  ['line', 0, 'Squall line', 'A long line of storms, often ahead of a cold front: fast heavy rain and a strong gust front.', 'thunder with a gust of 50 mph or more, or 3 or more wind reports within 60 mi'],
  ['bow', 0, 'Bow echo', 'A bowing part of a line or cluster that drives concentrated straight-line winds, sometimes brief tornadoes.', '5 or more wind reports within 60 mi, or a 75 mph wind report within 25 mi'],
  ['sup', 0, 'Supercell', 'A long-lived rotating storm: very large hail, damaging winds and most strong tornadoes.', 'a tornado or 2 in hail within 25 mi'],
  ['mcs', 0, 'Storm complex (MCS)', 'A large organized complex of storms lasting hours, often overnight: widespread heavy rain and wind.', 'thunder with 1.25 in of rain or more, or 12 or more severe reports within 100 mi'],
  ['der', 0, 'Derecho', 'A long-lived, fast windstorm from a band of storms: damage along 240+ miles with 58 mph+ gusts.', '25 or more wind reports within 300 mi spread over 240+ miles, with one within 40 mi'],
  ['trop', 1, 'Tropical remnants', 'What is left of a hurricane or tropical storm moving inland: heavy rain and gusty wind.', 'an NHC storm center within 300 mi with 0.5 in of rain or more here'],
  ['low', 1, 'Strong storm system', 'A deep low-pressure system along a front: widespread wind with soaking rain or snow.', 'gusts of 40 mph or more with 0.5 in of rain or 1 in of snow'],
  ['bomb', 1, 'Bomb cyclone', 'A storm system that deepens explosively within 24 hours: hurricane-force gusts or heavy snow.', 'station pressure falling 12 mb or more within a day'],
  ['snow', 2, 'Snowstorm', 'Heavy snow piling up over several hours.', '3 in of snow or more at the station'],
  ['bliz', 2, 'Blizzard', 'Snow or blowing snow with strong winds and near-zero visibility for hours.', 'snow or blowing snow with gusts of 40 mph or more'],
  ['ice', 2, 'Ice storm', 'Freezing rain glazing trees, power lines and roads.', 'glaze or freezing rain with 0.25 in of precipitation or more'],
  ['hail', 2, 'Hailstorm', 'A severe storm dropping hailstones; 1 in or larger counts as severe.', 'a 1 in hail report within 25 mi, or hail at the station'],
  ['sqll', 2, 'Snow squall', 'A brief, intense burst of snow and wind that drops visibility fast.', 'under 3 in of snow with gusts of 35 mph or more on a cold day'],
  ['tor', 3, 'Tornado', 'A violently rotating column of air reaching the ground from a storm.', 'a tornado report within 25 mi'],
  ['wind', 3, 'Windstorm', 'Damaging wind without thunderstorms, from a strong pressure gradient.', 'gusts of 50 mph or more with no thunder'],
  ['dust', 3, 'Dust storm', 'Strong wind lifting dust that cuts visibility, sometimes as a wall (haboob).', 'dust or blowing dust at the station'],
  ['fire', 3, 'Wildfire weather', "Hot, dry, windy air that lets grass fires spread fast; the guide's firestorm risk as it shows up here.", 'humidity of 20% or lower with gusts of 25 mph or more and no rain'],
  ['geo', 4, 'Geomagnetic storm', "A solar storm shaking Earth's magnetic field: auroras farther south, radio and GPS trouble.", 'the planetary Kp index reaching 5 (G1) or higher'],
];
const STK = STYP.map(x => x[0]), STX = Object.fromEntries(STYP.map(x => [x[0], x]));
const STGRP = ['Thunderstorms', 'Large systems', 'Winter and ice', 'Wind, dust and fire', 'Space weather'];
// Types whose archived (past-year) forecasts come from the same NOAA products the live forecast uses, so they can tune trust.
const STBFW = ['tor', 'hail', 'sup', 'line', 'bow', 'mcs', 'der', 'fire'];
const MONN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const minWin = (s, a, b) => s.reduce((m, x) => (x.t + x.h * 36e5 > a && x.t < b && x.v != null) ? Math.min(m, x.v) : m, Infinity);
const hasWin = (s, a, b) => !!s && s.some(x => x.t + x.h * 36e5 > a && x.t < b && x.v != null);
const wxWin = (s, a, b) => (s || []).filter(x => x.t + x.h * 36e5 > a && x.t < b && x.v).map(x => x.v).join(';');
const c95 = x => Math.max(0, Math.min(0.95, x));

/* Where the forecasters' text is about here: the state, its abbreviation and the regions it belongs to. */
const STREG = { 'southern plains': 'OK TX KS NM', 'central plains': 'KS NE OK MO', 'northern plains': 'ND SD NE MT', 'high plains': 'TX OK KS CO NM NE WY', 'southern high plains': 'TX OK NM', 'red river': 'OK TX AR LA', 'ozark': 'MO AR OK', 'mid-south': 'TN AR MS', 'arklatex': 'AR LA TX', 'lower mississippi valley': 'LA MS AR TN', 'mid-mississippi valley': 'MO IL IA', 'upper mississippi valley': 'MN WI IA', 'ohio valley': 'OH IN KY WV IL', 'tennessee valley': 'TN AL', 'midwest': 'IL IN IA MI MN MO OH WI', 'great lakes': 'MI WI IL IN OH NY PA MN', 'southeast': 'GA FL AL SC NC MS TN', 'gulf coast': 'TX LA MS AL FL', 'mid-atlantic': 'VA MD DE NJ PA DC', 'northeast': 'NY PA NJ CT MA RI VT NH ME', 'new england': 'CT MA RI VT NH ME', 'carolinas': 'NC SC', 'appalachian': 'WV VA KY TN NC PA', 'rockies': 'CO WY MT ID UT NM', 'great basin': 'NV UT', 'southwest': 'AZ NM', 'pacific northwest': 'WA OR', 'four corners': 'AZ NM UT CO', 'dakotas': 'ND SD', 'panhandle': 'TX OK FL', 'texas': 'TX', 'florida': 'FL' };
let SRX = { s: '', r: null };
function regionRx() {
  const s = STATE(); if (SRX.s === s && SRX.r) return SRX.r;
  const words = [STNAME[s], ...Object.keys(STREG).filter(k => STREG[k].split(' ').includes(s))].filter(Boolean).map(w => w.replace(/[-/]/g, '.'));
  const rw = words.length ? new RegExp(`\\b(${words.join('|')})\\b`, 'i') : /$^/, ra = /^[A-Z]{2}$/.test(s) ? new RegExp(`(^|[^A-Za-z])${s}([^A-Za-z]|$)`) : /$^/;
  SRX = { s, r: { test: t => rw.test(t) || ra.test(t) } };
  return SRX.r;
}
/* Storm modes SPC forecasters name in the sections of an outlook about here. */
const MODERX = { sup: /supercell|rotating storm|mesocyclone/gi, line: /squall line|quasi-linear|\bqlcs\b|linear (segment|mode|system|band|cluster|structure)|lines? of (storms|thunderstorms|convection)|broken line|line segment/gi, bow: /\bbow(s|ing)?\b|bow echo/gi, mcs: /\bmcs\b|mesoscale convective|convective (system|complex)|\bmcv\b|upscale growth|organized cluster/gi, der: /derecho/gi, multi: /cluster|multicell|multi-cell/gi, pulse: /\bpulse|single-cell|disorganized|weak (deep-layer |vertical |effective )?(wind )?shear/gi, dry: /dry thunder|dry lightning|high-based|inverted-v|dry microburst/gi };
function spcModes(t) {
  const T = String(t || '').replace(/\r/g, ''), i = T.search(/\.\.\.\s*SUMMARY\s*\.\.\./i), body = i >= 0 ? T.slice(i) : T.replace(/^[\s\S]*?Valid \d{6}Z - \d{6}Z/, '');
  const rx = regionRx(), st = STNAME[STATE()], srx = st ? new RegExp(`\\b${st}\\b|(^|[^A-Za-z])${STATE()}([^A-Za-z]|$)`) : /$^/;
  const parts = body.split(/\n(?=[ \t]*\.\.\.[A-Za-z][^\n]{0,80}\.\.\.[ \t]*\n)/).filter(p => !/^\s*\.\.\.\s*(SUMMARY|Synopsis)\s*\.\.\./i.test(p));
  const head = p => (p.trim().split('\n')[0] || ''), byHead = parts.filter(p => rx.test(head(p))), mine = byHead.length ? byHead : parts.filter(p => srx.test(p));
  const use = mine.join('\n'), m = {};
  for (const k in MODERX) m[k] = Math.min(4, (use.match(MODERX[k]) || []).length);
  return { m, here: mine.length > 0 };
}
async function jSpcTx() {
  const r = await Promise.all([1, 2, 3].map(d => get(`${SPC}outlook/day${d}otlk.txt`).catch(() => '')));
  if (!r.some(Boolean)) throw new Error('SPC outlook text unreachable');
  return { loc: locKey(), days: r.map((t, i) => Object.assign({ day: i + 1 }, spcModes(t))) };
}
/* NHC: active tropical storms within 2,500 miles, with their forecast track points. */
function nhcPos(t) {
  const T = String(t || '').replace(/<[^>]+>/g, ' '), now = new Date(), out = [];
  for (const m of T.matchAll(/(?:FORECAST|OUTLOOK) VALID (\d\d)\/(\d\d)(\d\d)Z\s+(\d+(?:\.\d)?)([NS])\s+(\d+(?:\.\d)?)([EW])/g)) {
    const d = +m[1], mo = now.getUTCMonth() + (d < now.getUTCDate() - 5 ? 1 : 0);
    out.push({ t: Date.UTC(now.getUTCFullYear(), mo, d, +m[2], +m[3]), lat: (m[5] === 'S' ? -1 : 1) * m[4], lon: (m[7] === 'W' ? -1 : 1) * m[6] });
  }
  return out;
}
async function jNHC() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const j = await getJ('https://www.nhc.noaa.gov/CurrentStorms.json'), out = [];
  for (const s of (j && j.activeStorms) || []) {
    const la = +s.latitudeNumeric, lo = +s.longitudeNumeric; if (!isFinite(la) || !isFinite(lo) || miles(L.lat, L.lon, la, lo) > 2500) continue;
    const pos = [{ t: Date.parse(s.lastUpdate) || Date.now(), lat: la, lon: lo }], u = s.forecastAdvisory && s.forecastAdvisory.url;
    if (u) pos.push(...nhcPos(await get(u).catch(() => '')));
    out.push({ name: s.name || '', cls: s.classification || '', pos });
  }
  return { loc: locKey(), storms: out };
}
/* WPC discussions: a bomb cyclone or a strong storm system named for this part of the country, by day. */
function wpcFlags() {
  const out = {}, rx = regionRx(), now = Date.now(), WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (const p of ST.wpc.d || []) {
    const short = p.src === 'WPC Short Range';
    for (const para of String(p.text || '').split(/\n\s*\n/)) {
      const t = para.replace(/\s+/g, ' '); if (!rx.test(t)) continue;
      const bomb = /\bbomb|explosive(ly)? (deepen|cyclogenesis|intensif)|rapid(ly)? (deepen|intensif)|bombogenesis/i.test(t), low = bomb || /(deep(ening)?|strong|powerful|intense|vigorous) (surface )?(low|cyclone|storm system|low pressure)/i.test(t);
      if (!low) continue;
      const days = [];
      for (let i = 0; i < 8; i++) { const k = dayKey(now + i * 864e5), wd = WD[new Date(dayStart(k) + 12 * 36e5).getUTCDay()]; if (new RegExp('\\b' + wd + '\\b', 'i').test(t)) days.push(k); }
      if (!days.length) for (let i = short ? 0 : 3; i <= (short ? 2 : 7); i++) days.push(dayKey(now + i * 864e5));
      for (const k of days) { const o = out[k] || (out[k] = { bomb: false, low: false }); o.bomb = o.bomb || bomb; o.low = o.low || low; }
    }
  }
  return out;
}
/* WPC winter odds: "10% to 40%"-style bands to a number. */
const bandP = s => { const t = String(s || ''); if (/greater than|> ?\d/i.test(t)) return 0.8; const n = (t.match(/\d+/g) || []).map(Number).filter(x => x <= 100); return n.length ? (n.length > 1 ? (n[0] + n[1]) / 200 : n[0] / 100) : 0; };

/* ---------- one day's forecast signals ---------- */
function styDays() {
  const out = [], seen = new Set(), now = Date.now();
  for (let i = 0; out.length < 9 && i < 260; i++) { const k = dayKey(now + i * 36e5); if (!seen.has(k)) { seen.add(k); out.push({ k, t0: dayStart(k) }); } }
  return out.slice(0, 8).map((d, i) => Object.assign(d, { t1: out[i + 1].t0, i }));
}
function styFeat(dy, P, WF) {
  const g = ST.grid.d || {}, A = dy.i === 0 ? Math.max(dy.t0, Date.now()) : dy.t0, B = dy.t1, has = s => hasWin(s, A, B);
  const f = { k: dy.k, i: dy.i, m0: +dy.k.slice(5, 7) - 1 };
  f.grid = has(g.qpf) || has(g.gust);
  f.thunG = has(g.thunder) ? maxWin(g.thunder, A, B) / 100 : null;
  f.pop = has(g.pop) ? maxWin(g.pop, A, B) : null;
  if (f.grid) { f.qpf = g.qpf ? sumWin(g.qpf, A, B) : 0; f.snow = g.snow ? sumWin(g.snow, A, B) : 0; f.ice = g.ice ? sumWin(g.ice, A, B) : 0; }
  f.gust = has(g.gust) ? maxWin(g.gust, A, B) : null;
  f.rh = has(g.rh) ? minWin(g.rh, A, B) : null;
  f.tx = has(g.T) ? maxWin(g.T, A, B) : null;
  f.wx = wxWin(g.wx, A, B);
  f.s = spcFor(dy.t0 + 18 * 36e5) || (dy.i === 0 ? spcFor(Date.now()) : null);
  const sd = f.s && f.s.day;
  if (sd && sd <= 3 && ST.spctx.d && ST.spctx.d.loc === locKey()) f.m = (ST.spctx.d.days[sd - 1] || {}).m || null;
  if (sd && sd <= 2 && ST.fire.d) f.fl = ST.fire.d['d' + sd] || [];
  const w = ST.wint.d && ST.wint.d.loc === locKey() ? ST.wint.d : null;
  if (sd && sd <= 3 && w) { const ps = w.probs.filter(p => p.day === sd), pp = what => Math.max(0, ...ps.filter(p => p.what === what).map(p => bandP(p.out))); f.wp = { sn4: pp('4 in'), sn8: pp('8 in'), ice: pp('ice') }; const ws = w.wssi.find(x => +x.day === sd); f.wssi = ws ? String(ws.impact).toUpperCase() : ''; }
  const sw = ST.swpc.d; if (sw) { if (sw.k3 && sw.k3[dy.k] != null) f.kp = sw.k3[dy.k]; else if (sw.k27 && sw.k27[dy.k] != null) { f.kp = sw.k27[dy.k]; f.kp27 = true; } }
  if (ST.nhc.d && ST.nhc.d.loc === locKey()) { const L = LX(); f.nhc = Infinity; f.nhcN = ''; for (const s of ST.nhc.d.storms) for (const q of s.pos) if (q.t >= A - 12 * 36e5 && q.t < B + 12 * 36e5) { const d = miles(L.lat, L.lon, q.lat, q.lon); if (d < f.nhc) { f.nhc = d; f.nhcN = s.name; } } }
  f.wb = ST.wpc.d ? (WF[dy.k] || { bomb: false, low: false }) : null;
  // The hour-by-hour storm model (HRRR, ProbSevere, learned trust) covers today and tomorrow.
  const hs = P ? P.hrs.filter(h => h.t + 36e5 > A && h.t < B) : [];
  if (hs.length >= 3) { const mx = k => Math.max(0, ...hs.map(h => h[k] || 0)); f.h = { Pt: mx('Pt'), Sv: mx('Sv'), tor: mx('tor'), hail: mx('hail'), wind: mx('wind'), Hu: Math.max(0, ...hs.map(h => (h.comp && h.comp.Hu) || 0)) }; }
  // thunder and severe odds for the day
  f.T = f.h ? Math.max(f.h.Pt, f.thunG || 0) : f.thunG != null ? f.thunG : f.s ? (f.s.cat ? [0.4, 0.55, 0.62, 0.7, 0.75, 0.8][Math.max(0, CATS.indexOf(f.s.cat))] : f.s.any >= 15 ? 0.45 : null) : null;
  f.Sv = f.h ? f.h.Sv : f.s ? f.s.any / 100 : null;
  return f;
}
/* Raw odds for each type from a day's signals (live, or rebuilt from NOAA's archive). null means no data covers it. */
function styCalc(f) {
  const p = {}, why = {}, W = (k, s) => (why[k] || (why[k] = [])).push(s), s = f.s, T = f.T, Sv = f.Sv, wx = f.wx || '', fl = f.fl || [];
  const m = f.m && s && (CATS.indexOf(s.cat) >= 1 || (Sv || 0) >= 0.02) ? f.m : {};
  const pct = x => Math.round(x * 100) + '%';
  p.thun = T; if (T != null) W('thun', f.h ? `Storm model: ${pct(f.h.Pt)} at the busiest hour` : f.thunG != null ? `NWS: ${pct(f.thunG)} chance of thunder` : `SPC outlook: ${s && s.cat ? CATN[s.cat] + ' area' : 'storms possible'}`);
  if (T != null) {
    const warm = f.tx != null ? (f.tx >= 85 ? 1 : f.tx >= 78 ? 0.7 : f.tx >= 70 ? 0.4 : 0.12) : (f.m0 >= 4 && f.m0 <= 8 ? 0.8 : 0.25), org = Math.min(0.9, (Sv || 0) * 4 + (m.sup || m.line || m.mcs ? 0.4 : 0));
    p.pulse = c95(T * warm * (1 - org) + (m.pulse ? 0.1 : 0)); if (f.tx != null) W('pulse', `High near ${Math.round(f.tx)}°`); if (m.pulse) W('pulse', 'SPC mentions weak shear or pulse storms here');
    p.multi = c95(T * ((Sv || 0) >= 0.05 ? 0.35 : (Sv || 0) >= 0.02 ? 0.25 : 0.12) + (m.multi ? 0.08 : 0)); if (m.multi) W('multi', 'SPC mentions storm clusters here');
    p.mcs = c95(T * Math.max(m.mcs ? 0.55 : 0, f.qpf >= 1 && T >= 0.4 ? 0.3 : 0, /heavy_rain/.test(wx) ? 0.15 : 0, 0.03)); if (m.mcs) W('mcs', 'SPC mentions an organized storm complex here'); if (f.qpf >= 1) W('mcs', `NWS: ${f.qpf.toFixed(1)} in of rain in the forecast`);
  }
  // dry lightning: SPC fire outlook first, then the NWS forecast's own tag, then a dry setup
  const fdt = fl.includes('SDRT') ? 0.55 : fl.includes('IDRT') ? 0.3 : 0;
  if (f.fl || T != null) { p.dry = c95(Math.max(fdt, /dry_thunderstorms/.test(wx) && T ? T * 0.8 : 0, T && f.rh != null && T >= 0.15 && (f.qpf || 0) < 0.03 && f.rh < 25 ? T * 0.5 : 0, m.dry && T ? T * 0.4 : 0)); if (fdt) W('dry', `SPC fire outlook: ${fdt > 0.4 ? 'scattered' : 'isolated'} dry thunderstorms`); if (/dry_thunderstorms/.test(wx)) W('dry', 'NWS forecast calls for dry thunderstorms'); }
  if (s) {
    const sw = (s.w || 0) / 100, h = f.h || {};
    p.line = T == null ? null : c95(T * Math.max(m.line ? 0.45 : 0, /damaging_wind/.test(wx) ? 0.3 : 0, Math.min(0.45, sw * 2.5), Math.min(0.45, (h.wind || 0) * 2))); if (m.line) W('line', 'SPC mentions a line of storms here');
    p.bow = (Sv || 0) > 0 ? c95(Math.max(m.bow ? 0.35 : 0, Math.min(0.35, sw), Math.min(0.35, (h.wind || 0) * 0.8)) * (T || 0.5)) : 0; if (m.bow) W('bow', 'SPC mentions bowing segments here');
    p.sup = c95(Math.max((h.tor || s.t / 100) * 2, (h.hail || s.h / 100) * (s.sig ? 0.8 : 0.5), (h.Hu || 0) * 1.2, m.sup ? (Sv || 0.05) * 0.8 : 0, s.day >= 3 && !s.cat ? s.any / 100 * 0.4 : 0)); if (m.sup) W('sup', 'SPC mentions supercells here'); if (h.Hu >= 0.1) W('sup', 'HRRR model shows rotating storms nearby');
    p.der = c95(m.der ? 0.25 : s.sig && s.w >= 30 ? 0.12 : s.w >= 45 ? 0.08 : (s.w || 0) > 0 ? 0.01 : 0); if (m.der) W('der', 'SPC mentions a derecho');
    p.tor = c95(h.tor != null && f.h ? h.tor : s.day <= 3 && s.cat != null ? s.t / 100 : s.any / 100 * 0.25); if (s.t) W('tor', `SPC: ${s.t}% tornado chance within 25 mi`);
    p.hail = c95(Math.max(h.hail != null && f.h ? h.hail : s.day <= 3 && s.cat != null ? s.h / 100 : s.any / 100 * 0.6, /large_hail/.test(wx) ? 0.1 : 0)); if (s.h) W('hail', `SPC: ${s.h}% chance of 1 in hail within 25 mi`);
    if (s.any) { const t = `SPC day ${s.day}: ${s.cat ? CATN[s.cat] + ' risk, ' : ''}${s.any}% severe within 25 mi${s.sig ? ', hatched for significant storms' : ''}`; ['sup', 'line', 'bow', 'der', 'tor', 'hail'].forEach(k => W(k, t)); }
  }
  if (f.grid) {
    const g = f.gust || 0, wet = f.qpf >= 0.5 || f.snow >= 1;
    p.low = c95(lerpT([[30, 0], [35, 0.06], [40, 0.22], [50, 0.5], [60, 0.7]], g) * (wet ? 1.3 : f.qpf >= 0.2 ? 0.9 : 0.5) + (f.wb && f.wb.low ? 0.15 : 0));
    p.wind = c95((f.T || 0) < 0.3 ? lerpT([[38, 0], [42, 0.08], [45, 0.2], [50, 0.45], [58, 0.75]], g) : lerpT([[38, 0], [42, 0.08], [45, 0.2], [50, 0.45], [58, 0.75]], g) * 0.5);
    p.snow = c95(Math.max(f.wp ? f.wp.sn4 * 1.2 : 0, lerpT([[0, 0], [0.5, 0.04], [1, 0.12], [2, 0.3], [3, 0.5], [4, 0.65], [6, 0.85]], f.snow)));
    p.bliz = c95(f.snow >= 1 || /blowing_snow/.test(wx) || (f.wp && f.wp.sn4 >= 0.3) ? lerpT([[30, 0], [35, 0.25], [40, 0.45], [50, 0.7]], g) * (f.snow >= 2 ? 1 : 0.7) + (/MAJOR|EXTREME/.test(f.wssi || '') ? 0.15 : 0) : 0);
    p.ice = c95(Math.max(f.wp ? f.wp.ice : 0, lerpT([[0, 0], [0.02, 0.05], [0.1, 0.25], [0.25, 0.55], [0.5, 0.8]], f.ice), /freezing_rain/.test(wx) ? 0.15 : 0));
    p.sqll = c95(f.tx != null && f.tx <= 40 && /snow_showers/.test(wx) && g >= 30 ? (g >= 40 ? 0.3 : 0.18) : 0);
    p.dust = c95(Math.max(/blowing_dust/.test(wx) ? 0.5 : 0, g >= 40 && f.rh != null && f.rh <= 25 && f.qpf < 0.01 ? lerpT([[40, 0.1], [50, 0.3], [60, 0.5]], g) : 0));
    if (g >= 35) ['low', 'wind', 'bliz', 'dust', 'sqll'].forEach(k => W(k, `NWS: gusts to ${Math.round(g)} mph`));
    if (f.qpf >= 0.2) W('low', `NWS: ${f.qpf.toFixed(2)} in of rain`); if (f.snow >= 0.1) ['snow', 'bliz', 'low', 'sqll'].forEach(k => W(k, `NWS: ${f.snow.toFixed(1)} in of snow`)); if (f.ice >= 0.01) W('ice', `NWS: ${f.ice.toFixed(2)} in of ice`);
    if (f.wp && f.wp.sn4) W('snow', `WPC: ${Math.round(f.wp.sn4 * 100)}% chance of 4 in of snow`); if (f.wp && f.wp.ice) W('ice', `WPC: ${Math.round(f.wp.ice * 100)}% chance of 0.25 in of ice`); if (f.wssi) W('bliz', `WPC winter severity: ${f.wssi.toLowerCase()}`);
    if (/blowing_dust/.test(wx)) W('dust', 'NWS forecast calls for blowing dust');
    if (f.wb && f.wb.low) W('low', 'WPC describes a strong storm system for this region');
  }
  // wildfire weather: SPC fire outlook (days 1–2), then NWS humidity and gusts
  const fk = fl.includes('EXTM') ? 0.85 : fl.includes('CRIT') ? 0.6 : fl.includes('ELEV') ? 0.3 : 0;
  if (f.fl || (f.rh != null && f.gust != null)) {
    const g = f.gust || 0, rh = f.rh == null ? 100 : f.rh;
    p.fire = c95(Math.max(fk, rh <= 15 && g >= 30 ? 0.6 : rh <= 20 && g >= 25 ? 0.45 : rh <= 25 && g >= 20 ? 0.2 : 0) * ((f.qpf || 0) >= 0.1 ? 0.3 : 1));
    if (fk) W('fire', `SPC fire outlook: ${(FIREN[fl.find(x => /EXTM|CRIT|ELEV/.test(x))] || 'elevated').toLowerCase()}`); if (f.rh != null && f.rh <= 30) W('fire', `NWS: humidity down to ${Math.round(f.rh)}%${f.gust ? `, gusts to ${Math.round(f.gust)} mph` : ''}`);
  }
  if (f.wb) { p.bomb = c95(f.wb.bomb ? ((f.gust || 0) >= 45 ? 0.45 : 0.25) : 0); if (f.wb.bomb) W('bomb', 'WPC discussion: rapid deepening of a storm for this region'); }
  if (f.nhc != null) { p.trop = c95(f.nhc <= 150 ? 0.6 : f.nhc <= 300 ? 0.35 : f.nhc <= 500 ? 0.1 : 0); if (isFinite(f.nhc) && f.nhc <= 800) W('trop', `NHC: ${f.nhcN} forecast within ${Math.round(f.nhc)} mi`); }
  if (f.kp != null) { p.geo = c95(lerpT([[3, 0.02], [4, 0.1], [4.67, 0.3], [5, 0.5], [6, 0.8], [7, 0.9]], f.kp) * (f.kp27 ? 0.85 : 1)); W('geo', `NOAA SWPC: Kp up to ${(+f.kp).toFixed(1)}${f.kp27 ? ' (27-day outlook)' : ''}`); }
  return { p, why };
}

/* ---------- what happened here on a day ---------- */
const rptURL = k => `https://www.spc.noaa.gov/climo/reports/${k.slice(2, 4)}${k.slice(5, 7)}${k.slice(8, 10)}_rpts.csv`;
const getRpt = k => get(rptURL(k)).catch(e => { if (/HTTP 404/.test(e.message)) return ''; throw e; });
function styRep(rows, L) {
  const D = r => isFinite(r.lat) ? miles(L.lat, L.lon, r.lat, r.lon) : 1e9, R = rows.map(r => Object.assign({ d: D(r) }, r)), n25 = R.filter(r => r.d <= 25), mg = r => parseFloat(r.mag);
  const w300 = R.filter(r => r.type === 'Wind' && r.d <= 300); let sp = 0;
  for (let i = 0; i < w300.length; i++) for (let j = i + 1; j < w300.length; j++) sp = Math.max(sp, miles(w300[i].lat, w300[i].lon, w300[j].lat, w300[j].lon));
  return { n25: n25.length, t25: n25.filter(r => r.type === 'Tornado').length, h1: n25.filter(r => r.type === 'Hail' && mg(r) >= 100).length, h2: n25.filter(r => r.type === 'Hail' && mg(r) >= 200).length, w25: n25.filter(r => r.type === 'Wind').length, w75: n25.filter(r => r.type === 'Wind' && mg(r) >= 75).length, w60: R.filter(r => r.type === 'Wind' && r.d <= 60).length, n100: R.filter(r => r.d <= 100).length, d300: w300.length, sp, w40: R.filter(r => r.type === 'Wind' && r.d <= 40).length };
}
const STQ = { n25: 0, t25: 0, h1: 0, h2: 0, w25: 0, w75: 0, w60: 0, n100: 0, d300: 0, sp: 0, w40: 0, q: 1 };
/* NOAA daily station records (GHCN-Daily via NCEI): rain, snow, peak gust, highs and lows, and weather types (thunder, hail, tornado, dust...). */
async function ghcn(id, a, b) {
  const t = await getJ(`https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=${id}&startDate=${a}&endDate=${b}&dataTypes=PRCP,SNOW,TMAX,TMIN,WSF2,WSF5,WT01,WT03,WT04,WT05,WT06,WT07,WT08,WT09,WT10,WT11,WT17,WT18&units=standard&format=json`);
  const n = x => { const v = num(x); return isNaN(v) ? null : v; };
  return (Array.isArray(t) ? t : []).map(r => ({ k: r.DATE, g: { p: n(r.PRCP), s: n(r.SNOW), tx: n(r.TMAX), tn: n(r.TMIN), gu: n(r.WSF5), w2: n(r.WSF2), wt: Object.keys(r).filter(z => /^WT\d\d$/.test(z)).map(z => z.slice(2)).join(' ') } }));
}
/* The station for checking: the NWS climate-report airport if there is one, otherwise the nearest NOAA first-order station. */
async function styStation() {
  const P = GRID(); if (P.sty && P.sty.g) return P.sty;
  if (P.cli == null || ST.cli.busy || (!P.cli && !ST.cli.tried)) throw new Error('finding the climate station');
  const L = LX(), m = await getJ('https://data.rcc-acis.org/StnMeta?params=' + encodeURIComponent(JSON.stringify({ bbox: [L.lon - 1, L.lat - 0.8, L.lon + 1, L.lat + 0.8].map(v => +v.toFixed(2)).join(','), elems: 'snow,pcpn', sdate: dayKey(Date.now() - 30 * 864e5), meta: 'name,sids,ll' })));
  // Full climate sites (they also have a cooperative-observer ID) measure snowfall; plain airport sensors often don't.
  const c = ((m && m.meta) || []).map(s => { const ids = (s.sids || []).map(x => String(x).split(' ')), g = ids.find(x => x[1] === '6' && /^USW/.test(x[0])), ic = ids.find(x => x[1] === '5'); return g && ic && s.ll ? { g: g[0], icao: ic[0], name: s.name, coop: ids.some(x => x[1] === '2'), d: miles(L.lat, L.lon, s.ll[1], s.ll[0]) } : null; }).filter(Boolean).sort((a, b) => (b.coop && b.d <= 50) - (a.coop && a.d <= 50) || a.d - b.d);
  const pick = (P.cli && c.find(s => s.icao === 'K' + P.cli && s.d <= 70)) || c[0];
  if (!pick || pick.d > 70) throw new Error('no NOAA first-order weather station within 70 miles');
  P.sty = { g: pick.g, icao: pick.icao, name: pick.name.replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, x => x.toUpperCase()).replace(/\bAp\b/, 'Airport'), d: pick.d }; savePrefs();
  return P.sty;
}
/* One day of hourly reports at the station (NWS): driest hour, strongest gust, lowest visibility, pressure fall, weather. */
async function styObsDay(icao, k) {
  const a = dayStart(k), j = await getJ(`${NWS}/stations/${icao}/observations?start=${new Date(a - 6 * 36e5).toISOString().slice(0, 19)}Z&end=${new Date(a + 864e5).toISOString().slice(0, 19)}Z&limit=500`);
  const pts = ((j && j.features) || []).map(f => f.properties || {}).map(p => ({ t: Date.parse(p.timestamp), rh: val(p.relativeHumidity), g: val(p.windGust) != null ? kmh(val(p.windGust)) : null, w: val(p.windSpeed) != null ? kmh(val(p.windSpeed)) : null, v: val(p.visibility) != null ? val(p.visibility) / 1609.34 : null, slp: val(p.seaLevelPressure) != null ? val(p.seaLevelPressure) / 100 : null, x: String(p.rawMessage || '').split(' RMK')[0] })).filter(p => p.t).sort((x, y) => x.t - y.t);
  const day = pts.filter(p => p.t >= a), o = { n: day.length, rh: null, gu: 0, ts: 0, fz: 0, bz: 0, du: 0, sq: 0, fire: 0, slpd: 0 };
  for (const p of day) {
    if (p.rh != null) o.rh = o.rh == null ? p.rh : Math.min(o.rh, p.rh);
    o.gu = Math.max(o.gu, p.g || 0);
    const sn = /(^|\s)[-+]?(SH)?SN\b|BLSN/.test(p.x), low = p.v != null;
    if (TSRE.test(p.x)) o.ts++;
    if (/FZRA|FZDZ/.test(p.x)) o.fz++;
    if (sn && low && p.v <= 0.25 && Math.max(p.g || 0, p.w || 0) >= 35) o.bz++;
    if (sn && low && p.v <= 0.5 && (p.g || 0) >= 30) o.sq++;
    if (/\b(BL)?DU\b|\bBLSA\b|\bDS\b|\bSS\b/.test(p.x) && low && p.v <= 3) o.du++;
    if (p.rh != null && p.rh <= 20 && ((p.g || 0) >= 25 || (p.w || 0) >= 20)) o.fire++;
  }
  const sl = pts.filter(p => p.slp != null);
  for (let i = 0; i < sl.length; i++) for (let j = i + 1; j < sl.length && sl[j].t - sl[i].t <= 864e5; j++) o.slpd = Math.max(o.slpd, sl[i].slp - sl[j].slp);
  o.slpd = Math.round(o.slpd * 10) / 10;
  return o;
}
/* What happened, per type: 1 yes, 0 no, null when the records needed aren't in yet. */
function styOut(x) {
  const g = x.g, r = x.r, ob = x.ob, o = {}, wt = c => !!(g && g.wt && g.wt.split(' ').includes(c));
  const th = g ? (wt('03') || !!(ob && ob.ts) || !!(r && r.n25)) : ob && ob.n ? !!ob.ts || !!(r && r.n25) : null;
  const gu = Math.max(g && g.gu || 0, ob && ob.gu || 0), pr = g ? g.p : null, sn = g ? g.s : null, tx = g ? g.tx : null, b = v => v == null ? null : v ? 1 : 0;
  o.thun = b(th);
  o.pulse = th == null || tx == null ? null : b(th && tx >= 80 && (!r || r.n25 <= 1));
  o.dry = th == null || pr == null ? null : b(th && pr < 0.05);
  o.multi = th == null ? null : b(th && (!!(r && r.n25 >= 1) || wt('05') || gu >= 45));
  o.line = th == null ? null : b(th && (gu >= 50 || !!(r && r.w60 >= 3)));
  o.bow = r ? b(r.w60 >= 5 || r.w75 >= 1) : null;
  o.sup = r || g ? b(!!(r && (r.t25 >= 1 || r.h2 >= 1)) || wt('10')) : null;
  o.mcs = th == null ? null : b(th && ((pr != null && pr >= 1.25) || !!(r && r.n100 >= 12)));
  o.der = r ? b(r.d300 >= 25 && r.sp >= 240 && r.w40 >= 1) : null;
  o.trop = x.nhc != null && pr != null ? b(x.nhc && pr >= 0.5) : null;
  o.low = g && pr != null ? b(gu >= 40 && (pr >= 0.5 || (sn || 0) >= 1)) : null;
  o.bomb = ob && ob.n >= 12 ? b(ob.slpd >= 12) : null;
  o.snow = sn == null ? null : b(sn >= 3);
  o.bliz = g ? b((((sn || 0) >= 1 || wt('09')) && gu >= 40) || !!(ob && ob.bz >= 3)) : ob && ob.n ? b(ob.bz >= 3) : null;
  o.ice = g ? b(((wt('06') || wt('17')) && (pr || 0) >= 0.25) || !!(ob && ob.fz >= 3 && (pr || 0) >= 0.25)) : null;
  o.hail = r || g ? b(!!(r && r.h1 >= 1) || wt('05')) : null;
  o.sqll = g && sn != null && tx != null ? b((sn > 0 && sn < 3 && gu >= 35 && tx <= 40) || !!(ob && ob.sq >= 1)) : ob && ob.n ? b(ob.sq >= 1) : null;
  o.tor = r || g ? b(!!(r && r.t25 >= 1) || wt('10')) : null;
  o.wind = g || (ob && ob.n) ? b(gu >= 50 && !th) : null;
  o.dust = g || (ob && ob.n) ? b(wt('07') || !!(ob && ob.du >= 1)) : null;
  // Exact with hourly reports (humidity and wind in the same hour); for past-year days only the daily records exist, so: dry, windy, a big temperature swing.
  o.fire = ob && ob.n >= 12 ? b(ob.fire >= 1 && (pr == null || pr < 0.05)) : g && pr != null && g.w2 != null && tx != null && g.tn != null ? b(pr < 0.01 && g.w2 >= 28 && tx - g.tn >= 30) : null;
  o.geo = x.kp == null ? null : b(x.kp >= 5);
  return o;
}

/* ---------- storage, learning and the past year ---------- */
function styS() { const L = lrn(); if (!L.sty) L.sty = { d: {} }; if (!L.sty.d) L.sty.d = {}; return L.sty; }
const styD = k => { const S = styS(); return S.d[k] || (S.d[k] = {}); };
let STYM = { k: '', v: null };
/* Track record and the trust weight per type, plus how often each type happened here by month. */
function styStats() {
  const S = styS(), k = LRNK + '|' + Object.keys(S.d).length + '|' + (S.v || 0) + '|' + Math.floor(Date.now() / 36e5);
  if (STYM.k === k && STYM.v) return STYM.v;
  const st = {}; STK.forEach(t => st[t] = { n: 0, E: 0, O: 0, hit: 0, miss: 0, fa: 0, nw: 0, Ew: 0, Ow: 0, yes: 0, seen: 0, mon: Array(12).fill(0), monN: Array(12).fill(0) });
  const today = dayKey(Date.now()), y0 = dayKey(Date.now() - 366 * 864e5);
  for (const [day, x] of Object.entries(S.d)) {
    if (day >= today) continue;
    const o = styOut(x), mo = +day.slice(5, 7) - 1;
    for (const t of STK) {
      const r = st[t], v = o[t]; if (v == null) continue;
      if (day >= y0) { r.seen++; r.yes += v; } r.monN[mo]++; r.mon[mo] += v;
      const f = x.f && x.f[t]; if (f == null) continue;
      r.n++; r.E += f; r.O += v; if (v) { f >= 0.15 ? r.hit++ : r.miss++; } else if (f >= 0.3) r.fa++;
      if (!x.fb || STBFW.includes(t)) { r.nw++; r.Ew += f; r.Ow += v; }
    }
  }
  for (const t of STK) { const r = st[t]; r.w = r.nw < 10 ? 1 : Math.max(0.5, Math.min(1.5, (r.Ow + 2) / (r.Ew + 2))); }
  STYM = { k, v: st };
  return st;
}
const styTyp = (r, m) => r.monN[m] >= 20 ? r.mon[m] / r.monN[m] : null;
/* Today to day 8: odds per type, after trust, with the reasons and a "typical" fill where no forecast reaches. */
let STYP_M = { k: '', v: null };
function styPredict() {
  const P = predict(), k = [PMEMO.k, ST.spctx.at, ST.fire.at, ST.wint.at, ST.swpc.at, ST.nhc.at, ST.wpc.at, ST.grid.at, STYM.k, Math.floor(Date.now() / 6e4)].join('|');
  if (STYP_M.k === k && STYP_M.v) return STYP_M.v;
  const days = styDays(), st = styStats(), WF = wpcFlags(), g = ST.grid.d || {};
  const out = { days: days.map(d => { const A = d.i === 0 ? Math.max(d.t0, Date.now()) : d.t0; return Object.assign({ pop: hasWin(g.pop, A, d.t1) ? Math.round(maxWin(g.pop, A, d.t1)) : null }, d); }), t: {} };
  STK.forEach(t => out.t[t] = { p: [], raw: [], typ: [], why: [] });
  days.forEach((d, i) => {
    const f = styFeat(d, P, WF), c = styCalc(f);
    d.f = f; d.raw = c.p;
    for (const t of STK) {
      const r = out.t[t], v = c.p[t], ty = styTyp(st[t], f.m0);
      if (v == null) { r.raw.push(null); r.p.push(ty == null ? null : Math.min(0.3, ty)); r.typ.push(ty != null); r.why.push(ty != null ? [`Typical for ${MONN[f.m0]} here: ${Math.round(ty * 100)}% of days in the past year`] : []); }
      else { r.raw.push(v); r.p.push(c95(v * st[t].w)); r.typ.push(false); r.why.push((c.why[t] || []).slice(0, 4)); }
    }
  });
  for (const t of STK) { const r = out.t[t]; r.max = Math.max(0, ...r.p.map(x => x || 0)); r.at = r.p.indexOf(r.max); }
  out.st = st;
  STYP_M = { k, v: out };
  try { styCapture(out); } catch (e) {}
  return out;
}
let STYC = 0;
/* Save the forecast for each coming day (the latest one made before the day starts is the one that gets checked). */
function styCapture(o) {
  const now = Date.now(); if (now - STYC < 5 * 6e4 || !ST.grid.d) return; STYC = now;
  const S = styS(), today = dayKey(now);
  for (const d of o.days) {
    if (d.k <= today) continue;
    const f = {}; let n = 0; for (const t of STK) if (o.t[t].raw[d.i] != null) { f[t] = Math.round(o.t[t].raw[d.i] * 1000) / 1000; n++; }
    if (n) { const x = styD(d.k); x.f = f; x.fa = now; delete x.fb; }
  }
  // An NHC storm center within 300 miles today, for checking tropical remnants later.
  const L = LX(); if (L && ST.nhc.d && ST.nhc.d.loc === locKey()) { const near = ST.nhc.d.storms.some(s => s.pos[0] && miles(L.lat, L.lon, s.pos[0].lat, s.pos[0].lon) <= 300); const x = styD(today); x.nhc = Math.max(x.nhc || 0, near ? 1 : 0); }
  const ks = Object.keys(S.d).sort(); while (ks.length > 420) delete S.d[ks.shift()];
  lrnSave();
}
/* Daily check of recent days: station records, storm reports, hourly reports and the Kp index. */
const styTodo = () => { if (!LX()) return false; const S = styS(), now = Date.now(); if (!S.gAt || now - S.gAt > 12 * 36e5) return true; for (let i = 1; i <= 6; i++) { const x = S.d[dayKey(now - i * 864e5)]; if (!x || !x.r || x.ob === undefined || x.kp == null) return true; } return false; };
async function jSty() {
  if (!LX()) throw new Error('no location yet');
  const S = styS(), st = await styStation(), L = LX(), now = Date.now(); let did = 0;
  if (!S.gAt || now - S.gAt > 12 * 36e5) { (await ghcn(st.g, dayKey(now - 21 * 864e5), dayKey(now - 864e5))).forEach(r => { if (r.g.p != null || r.g.wt) styD(r.k).g = r.g; }); S.gAt = now; did++; }
  for (let i = 1; i <= 6; i++) {
    const k = dayKey(now - i * 864e5), x = styD(k);
    if (!x.r) { x.r = styRep(parseLSR(await getRpt(k)), L); did++; }
    if (x.ob === undefined && did < 6) { if (!st.icao) x.ob = null; else { try { x.ob = await styObsDay(st.icao, k); } catch (e) { if (!/HTTP 4/.test(e.message)) break; x.ob = null; } } did++; }
  }
  const kp = ST.swpc.d && ST.swpc.d.kpObs; if (kp) for (const k in kp) if (k < dayKey(now)) styD(k).kp = Math.max(styD(k).kp || 0, kp[k]);
  S.v = (S.v || 0) + 1; lrnSave(); STYM.k = '';
  return { at: now, n: did };
}
/* The past year, once per location: NOAA daily records at the station, SPC's day-ahead outlooks (with the forecasters'
   wording) and storm reports, SPC fire outlooks, and the last 30 days of the Kp index. */
const styBfTodo = () => { if (!LX()) return false; const b = styS().bf; return !b || !b.done; };
async function styBfDay(k) {
  const x = styD(k), Lx = LX(), old = lrn().days[k], g = x.g || {};
  const p = new Date(Date.parse(k + 'T12:00:00Z') - 864e5), y = p.getUTCFullYear(), d8 = `${y}${p2(p.getUTCMonth() + 1)}${p2(p.getUTCDate())}`, base = `${SPC}outlook/archive/${y}/day2otlk_${d8}_1730`;
  let c = old && old.fc && old.fc.bf && old.fc.c != null ? old.fc.c : undefined;
  if (c === undefined) { const cg = await getA(base + '_cat.nolyr.geojson'); c = cg && cg.features ? CATS.indexOf(catAt(cg)) : -2; }
  const live = !!(x.f && !x.fb);
  let s = null, m = null;
  if (c >= -1) s = { day: 2, cat: c >= 0 ? CATS[c] : null, t: 0, w: 0, h: 0, any: 0, sig: false };
  if (c >= 1 && !live) {
    const [t, w, h, tx] = await Promise.all([...['torn', 'wind', 'hail'].map(z => getA(`${base}_${z}.nolyr.geojson`)), get(base + '.html').catch(() => '')]);
    const pr = [t, w, h].map(j => j ? probAt(j) : { p: 0, sig: null }); s.t = pr[0].p; s.w = pr[1].p; s.h = pr[2].p; s.any = Math.max(s.t, s.w, s.h); s.sig = pr.some(q => q.sig);
    m = spcModes(String(tx).replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')).m;
  }
  const [fw, fd] = live ? [null, null] : await Promise.all(['windrh', 'dryt'].map(z => getA(`${SPC}fire_wx/${y}/day2fw_${d8}_2000_${z}.nolyr.geojson`)));
  const fl = fw || fd ? [...(fw ? at(fw) : []), ...(fd ? at(fd) : [])].map(q => String(q.LABEL || '')) : null;
  const stormy = c >= 0 || /\b(03|05|10|11)\b/.test(g.wt || '') || (g.gu || 0) >= 50;
  if (!x.r) x.r = stormy ? styRep(parseLSR(await getRpt(k)), Lx) : Object.assign({}, STQ);
  if (live) return; // a live forecast was saved for this day: keep it
  const f = { k, m0: +k.slice(5, 7) - 1, s, m, fl, T: c >= 0 ? [0.4, 0.55, 0.62, 0.7, 0.75, 0.8][c] : c === -1 ? 0.04 : null, Sv: s ? s.any / 100 : null }, cp = styCalc(f).p, keep = ['thun', 'pulse', 'multi', 'mcs', 'line', 'bow', 'sup', 'der', 'tor', 'hail', 'dry', 'fire'], out = {};
  keep.forEach(t => { if (cp[t] != null) out[t] = Math.round(cp[t] * 1000) / 1000; });
  if (Object.keys(out).length) { x.f = out; x.fb = 1; }
}
async function jStyBf() {
  if (!LX()) throw new Error('no location yet');
  const S = styS(), now = Date.now(), b = S.bf || (S.bf = { cur: dayKey(now - 864e5), stop: dayKey(now - BFDAYS * 864e5), n: 0, done: false });
  const st = await styStation();
  if (!b.g) { (await ghcn(st.g, b.stop, b.cur)).forEach(r => { if (r.g.p != null || r.g.wt) styD(r.k).g = r.g; }); b.g = 1; S.gAt = now; lrnSave(); STYM.k = ''; return { n: b.n, done: false }; }
  if (!b.kp) {
    const t = await get('https://services.swpc.noaa.gov/text/daily-geomagnetic-indices.txt');
    for (const ln of t.split('\n')) { const m = /^(\d{4}) (\d\d) (\d\d)\s/.exec(ln); if (!m) continue; const v = (ln.match(/-?\d+\.\d\d/g) || []).map(Number).filter(z => z >= 0); if (v.length) styD(`${m[1]}-${m[2]}-${m[3]}`).kp = Math.max(...v); }
    b.kp = 1;
  }
  let fails = 0;
  for (let i = 0; i < 12 && !b.done; i++) {
    const k = b.cur;
    try { await styBfDay(k); b.n++; } catch (e) { if (++fails >= 3) { lrnSave(); throw e; } continue; }
    b.cur = dayKey(dayStart(k) - 12 * 36e5); if (b.cur < b.stop) b.done = true;
  }
  S.v = (S.v || 0) + 1; lrnSave(); STYM.k = '';
  return { n: b.n, done: b.done, at: now };
}

/* ---------- the card ---------- */
let STYSEL = null;
const styLv = p => p == null ? 0 : p >= 0.6 ? 4 : p >= 0.3 ? 3 : p >= 0.15 ? 2 : p >= 0.05 ? 1 : 0;
const styPct = p => p == null ? '' : p >= 0.05 ? Math.round(p * 100) + '%' : p > 0.005 ? '<5%' : '·';
function styDet(t, o) {
  const [, gr, , what, chk] = STX[t], r = o.t[t], s = o.st[t], i = r.at, dn = d => d.i === 0 ? 'Today' : d.i === 1 ? 'Tomorrow' : fD.format(d.t0 + 12 * 36e5);
  const peak = r.max >= 0.05 ? `<p class="sm"><b>${esc(dn(o.days[i]))}: ${styPct(r.p[i])}${r.typ[i] ? ' (typical)' : ''}</b></p>${r.why[i].length ? `<ul class="b sm">${r.why[i].map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}` : '';
  const mons = s.mon.map((v, m) => v ? MONN[m].slice(0, 3) : '').filter(Boolean);
  const live = STBFW.includes(t) || s.nw >= s.n, track = s.n ? `Forecast on ${s.n} checked day${s.n === 1 ? '' : 's'}: it happened on ${s.O}, the forecast caught ${s.hit} of them${s.fa ? `, ${s.fa} false alarm${s.fa === 1 ? '' : 's'}` : ''}. Trust here ×${s.w.toFixed(2)}.${s.nw < 10 ? live ? ' Trust starts adjusting after 10 checked days.' : " The past-year check stands in SPC's outlook for the NWS forecast, so trust only adjusts from the app's own forecasts, after 10 checked days." : ''}` : 'No checked forecasts yet; this one starts learning as days go by.';
  return `<div class="stdet"><p class="sm">${esc(what)} <span class="mute">(${esc(STGRP[gr])})</span></p>${peak}
    <p class="sm"><b>Past year here:</b> ${s.seen ? `${s.yes} day${s.yes === 1 ? '' : 's'}${mons.length ? ` (${esc(mons.join(', '))})` : ''} of ${s.seen} with records` : 'no records yet'}.</p>
    <p class="sm"><b>Track record:</b> ${esc(track)}</p><p class="mute sm">Counted as happening: ${esc(chk)}.</p></div>`;
}
function styCard() {
  if (!LX()) return '';
  const o = styPredict();
  const dn = d => d.i === 0 ? 'Today' : fD.format(d.t0 + 12 * 36e5);
  const shown = STK.filter(t => t === 'thun' || o.t[t].max >= 0.05).sort((a, c) => (a === 'thun' ? -1 : c === 'thun' ? 1 : o.t[c].max - o.t[a].max));
  const quiet = STK.filter(t => !shown.includes(t));
  const row = t => { const r = o.t[t], sel = STYSEL === t; return `<button class="strow${sel ? ' on' : ''}" data-act="sty" data-t="${t}" aria-expanded="${sel}"><span class="sty-n">${esc(STX[t][2])}</span><span class="sty-p">${r.max >= 0.05 ? `peak ${styPct(r.max)} ${esc(o.days[r.at].i === 0 ? 'today' : fD.format(o.days[r.at].t0 + 12 * 36e5))}` : 'not expected'}</span><span class="sty-c">${r.p.map((p, i) => `<i class="l${styLv(p)}${r.typ[i] ? ' typ' : ''}">${styPct(p)}</i>`).join('')}</span></button>${sel ? styDet(t, o) : ''}`; };
  let h = `<div class="sty"><div class="sthd"><span class="sty-n"></span><span class="sty-c">${o.days.map(d => `<i><b>${esc(dn(d))}</b>${d.pop != null ? `<small>${d.pop}%</small>` : '<small>&nbsp;</small>'}</i>`).join('')}</span></div>${shown.map(row).join('')}</div>`;
  if (quiet.length) { if (STYSEL && quiet.includes(STYSEL)) OPEN.add('styq'); h += det('styq', `+${quiet.length} not expected this week`, `<p class="stq">${quiet.map(t => `<button class="chip${STYSEL === t ? ' on' : ''}" data-act="sty" data-t="${t}">${esc(STX[t][2])}</button>`).join(' ')}</p>${STYSEL && quiet.includes(STYSEL) ? styDet(STYSEL, o) : ''}`, 'stq2'); }
  h += `<p class="mute sm">Odds that each storm type affects ${esc(LNF())} that day, from NOAA (NWS, SPC, WPC, NHC, SWPC) and tuned by checking forecasts here. Faded numbers are typical odds for the time of year where no forecast reaches yet. The small number under each day is the NWS rain chance. Tap a storm type for the reasons and its track record.</p>`;
  const top = shown.filter(t => t !== 'thun' && o.t[t].max >= 0.15)[0];
  return card('Storm types, today to day 8', h, '', 's-sty', top ? `Most likely: ${esc(STX[top][2])} ${styPct(o.t[top].max)}` : `Thunderstorms ${o.t.thun.max >= 0.05 ? 'peak ' + styPct(o.t.thun.max) : 'not expected'}`);
}
function styBfLine() {
  const S = styS(), b = S.bf, st = (PTI() || {}).sty;
  return !b ? 'Getting the past year of NOAA records for this spot…' : b.done ? `Learning from the past year at ${esc(st ? st.name : 'the nearest NOAA station')}: daily records, SPC outlooks and storm reports, SPC fire outlooks, and 30 days of space weather. Each day adds a check.` : `Learning from the past year: ${b.n} of ${BFDAYS} days so far${ST.stybf.err && !/finding the climate|no location/.test(ST.stybf.err) ? ` (paused: ${esc(ST.stybf.err)}; retrying)` : ''}. It keeps going while the app is open.`;
}

function vPredict(D) {
  if (!LX()) return vNoLoc(D);
  lrnAlerts(D);
  const P = predict();
  let h = prHero(P) + (xOn('live') ? safe(prLive, D) : '');
  if (xOn('p48')) h += card('Storm odds, next 48 hours', `${ST.grid.d ? tlSVG(P) : stat('grid')}<div id="phd">${PHSEL != null && P.hrs[PHSEL] ? hrDetail(P.hrs[PHSEL]) : '<p class="mute sm">Bar height is the chance of storms; color is how strong they could be, and the strip under each bar shows severe odds. Tap a bar for that hour.</p>'}</div>`, '', 's-p48', `Highest chance ${pct(Math.max(0, ...P.hrs.map(x => x.Pt || 0)))}`);
  h += (xOn('md') ? safe(mdCard, D) : '') + (xOn('analog') ? safe(secAnalog, D) : '');
  /* Days 3-5 repeat the storm types card on quiet days, so they show only when storms are possible */
  if (xOn('five')) try { const far = outlook5().filter(o => o.i >= 2); if (far.some(o => o.lv >= 1 || o.Pt >= 0.15 || o.Sv >= 0.02)) h += card('Storm odds, days 3–5', `<div class="fivr">${far.map(o => `<div class="fiv"><b>${esc(fD.format(dayStart(o.k) + 12 * 36e5))}</b><span class="hud ${o.lv >= 3 ? 'c3' : o.lv >= 2 ? 'c2' : o.lv >= 1 ? 'c1' : ''}">${pct(o.Pt)}</span><span class="mute sm">thunder</span>${o.Sv >= 0.02 ? `<span class="sm ${o.Sv >= 0.15 ? 'c3' : o.Sv >= 0.05 ? 'c2' : ''}">${pct(o.Sv)} severe</span>` : ''}<span class="mute sm">${esc(PLVN[o.lv])}</span>${o.gm && o.gm.sev >= 1 ? `<span class="mute sm">SPC ML ${Math.round(o.gm.sev)}%</span>` : ''}</div>`).join('')}</div><p class="mute sm">Chance of thunderstorms, and of severe storms where there's a signal, within 25 miles. From SPC's day 3–8 outlooks, SPC's machine-learning guidance from the GEFS ensemble ("SPC ML") and the NWS thunder chance, tuned by how often each SPC risk level brought storms here at this time of year (${(P.W.st && P.W.st.days) || 0} days of history)${P.W.CAL && P.W.CAL.ts[2].n >= 20 ? ' and by how the app\'s own 2–4 day odds have held up' : ''}.</p>`, '', 's-five', far.map(o => `${fD.format(dayStart(o.k) + 12 * 36e5)} ${pct(o.Pt)}`).join(' · ')); } catch (e) {}
  h += (xOn('sty') ? safe(styCard, D) : '') + (xOn('reps') ? safe(reportsCard, D) : '') + (xOn('learn') ? prLearn() : '') + (xOn('ecm') ? safe(secECM, D) : '');
  return h;
}
function prAct(a, b) {
  if (a === 'phr') { const i = +b.dataset.t; PHSEL = PHSEL === i ? null : i; const P = predict(), d = document.getElementById('phd'); if (d && PHSEL != null) d.innerHTML = hrDetail(P.hrs[PHSEL]); document.querySelectorAll('#ptl .ptb').forEach(r => r.classList.toggle('sel', +r.dataset.t === PHSEL)); lastHTML = ''; return true; }
  if (a === 'futr') { PREFS.rmode = 'map'; PREFS.mf = 'radar'; savePrefs(); TL.t = Math.ceil(Date.now() / 36e5) * 36e5; go('radar'); return true; }
  if (a === 'ecoff') { PREFS.ecOff = !PREFS.ecOff; savePrefs(); if (!PREFS.ecOff) { ST.ece.err = null; ST.ece.tried = 0; tick(); } lastHTML = ''; render(); return true; }
  if (a === 'sty') { const t = b.dataset.t; STYSEL = STYSEL === t ? null : t; lastHTML = ''; render(); return true; }
  if (a === 'lrnreset') { if (LRST && Date.now() - LRST < 5000) { LRN = { days: {} }; lrnSave(); LWM.k = ''; PMEMO.k = ''; LRST = 0; } else LRST = Date.now(); lastHTML = ''; render(); return true; }
  return false;
}

/* ---------- 2.9: rain in the next hour, hail at your location, records, winter, smoke, drought, weather radio ---------- */
const freshFor = (k, ms) => !!(ST[k] && ST[k].d && ST[k].at && Date.now() - ST[k].at < ms && (ST[k].d.loc === undefined || ST[k].d.loc === locKey()));
const LVW = ['No rain', 'Light', 'Moderate', 'Heavy', 'Intense'];
const nowTempF = () => { const o = stationObs().find(x => val(x.temperature) != null); return o ? c2f(val(o.temperature)) : null; };

/* Next hour from the native radar nowcast */
let NC = null, NCAT = 0;
App.nowcast = r => { if (r) NC = r; queue(); };
function ncRefresh(force) { if (!window.NativeNet || !NativeNet.nowcast) return; if (!force && Date.now() - NCAT < 4 * 6e4) return; NCAT = Date.now(); nat('nowcast', !!force); }
function secRain() {
  if (!window.NativeNet || !NativeNet.nowcast) return '';
  if (!NC) { try { NC = JSON.parse(nat('nowcastLast') || 'null'); } catch (e) { NC = null; } }
  ncRefresh(false);
  const r = NC; if (!r || !r.series || (r.loc && LX() && r.loc !== `${LX().lat.toFixed(2)},${LX().lon.toFixed(2)}`)) return xOn('rain0') ? card('Next hour', '<p class="mute sm">Checking NOAA radar…</p>') : '';
  const age = Math.max(0, Math.round((Date.now() - (r.checked || r.at)) / 6e4)), T = nowTempF(), kind = T != null && T <= 33 ? 'snow' : 'rain';
  const S = r.series, sh = Math.min(12, Math.floor(age / 5)), seq = S.slice(sh), peakAfter = i => Math.max(1, ...S.slice(i / 5, i / 5 + 7));
  let head, lv = 0;
  if (r.now > 0 && age < 10) { lv = r.now; head = `${LVW[Math.min(4, r.now)]} ${kind} now` + (r.end > 0 ? `, ending in about ${Math.max(5, r.end - age)} min` : ', lasting past the next hour'); }
  else if (r.start > 0 && r.start - age > -5) { lv = peakAfter(r.start); head = `${LVW[Math.min(4, lv)]} ${kind} ${r.start - age <= 0 ? 'arriving now' : `in about ${r.start - age} min`}`; }
  else head = `No ${kind} expected in the next hour`;
  if (!lv && !xOn('rain0') && !(r.near >= 0 && r.near <= 25)) return ''; // nothing falling, coming or close by
  const cells = seq.concat(Array(Math.max(0, 13 - seq.length)).fill(null)).map((v, i) => `<i class="nc${v == null ? ' nd' : ' n' + v}" title="+${i * 5} min"></i>`).join('');
  const mv = r.conf && r.mph >= 3 ? `Moving ${cardinal(r.dir)} at ${spU(r.mph)}` : r.echo > 0 ? 'Barely moving' : '';
  const near = r.near >= 0 && r.now === 0 ? `Nearest ${LVW[Math.min(4, r.nearLv)].toLowerCase()} ${kind} ${r.near} mi ${cardinal(r.nearDir)}` : r.near < 0 ? 'No rain on radar within 40 miles' : '';
  const hp = HZP();
  return card('Next hour', `<p class="nch"><b class="${lv >= 3 ? 'c3' : lv ? 'c1' : 'c0'}">${esc(head)}</b></p>
    <div class="ncbar">${cells}</div><div class="ncax"><span>Now</span><span>15</span><span>30</span><span>45</span><span>60 min</span></div>
    <p class="sm">${esc([mv, near].filter(Boolean).join(' · '))}</p>
    <p class="mute sm">NOAA radar ${esc(tm(r.at))}, carried forward by its motion; showers can pop up or fade, so it's an estimate.${hp.rainAlerts === undefined ? '' : hp.rainAlerts ? ' You get a notification 5 to 45 minutes before rain starts.' : ' Rain notifications are off (Settings, Heads-ups).'}</p>`, '', 's-rain', esc(head));
}

/* Hail at your location: MRMS MESH, the largest radar-estimated hail in the last 24 hours */
async function gunzipB(buf) { const u = new Uint8Array(buf); if (!(u[0] === 0x1f && u[1] === 0x8b)) return u; return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
/* Reads the part of an MRMS file (GRIB2 with a PNG inside) near a spot, row by row, so the full national grid is never held in memory */
async function mrmsRows(buf, lat, lon, rmi, cb, all = false) {
  const u8 = await gunzipB(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const U = (o, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + u8[o + i]; return v; }, S = (o, n) => { const v = U(o, n), t = Math.pow(2, 8 * n - 1); return v >= t ? -(v - t) : v; };
  if (U(0, 4) !== 0x47524942) throw new Error('not a GRIB2 file');
  const g = {}; let q = 16, png = null;
  while (q + 5 < u8.length) {
    if (U(q, 4) === 0x37373737) break;
    const L = U(q, 4), n = u8[q + 4]; if (!L) break;
    if (n === 1) g.ref = Date.UTC(U(q + 12, 2), u8[q + 14] - 1, u8[q + 15], u8[q + 16], u8[q + 17], u8[q + 18]);
    if (n === 3) Object.assign(g, { tm: U(q + 12, 2), ni: U(q + 30, 4), nj: U(q + 34, 4), la1: S(q + 46, 4) / 1e6, lo1: U(q + 50, 4) / 1e6, di: U(q + 63, 4) / 1e6, dj: U(q + 67, 4) / 1e6, scan: u8[q + 71] });
    if (n === 5) Object.assign(g, { t5: U(q + 9, 2), R: dv.getFloat32(q + 11, false), E: S(q + 15, 2), D: S(q + 17, 2), nb: u8[q + 19] });
    if (n === 7) png = u8.subarray(q + 5, q + L);
    q += L;
  }
  if (g.tm !== 0 || g.t5 !== 41 || !png) throw new Error('unexpected MRMS file layout');
  const lo1 = g.lo1 > 180 ? g.lo1 - 360 : g.lo1, cl = Math.cos(lat * Math.PI / 180);
  const jc = Math.round((g.la1 - lat) / g.dj), ic = Math.round((lon - lo1) / g.di), rj = Math.ceil(rmi / 69.1 / g.dj), ri = Math.ceil(rmi / (69.1 * cl) / g.di);
  const j0 = Math.max(0, jc - rj), j1 = Math.min(g.nj - 1, jc + rj), i0 = Math.max(0, ic - ri), i1 = Math.min(g.ni - 1, ic + ri);
  /* PNG: header, then inflate the image data row by row, keeping only the rows near the location */
  const P = (o, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + png[o + i]; return v; };
  let o = 8, w = 0, h = 0, bd = 8, ct = 0; const idat = [];
  while (o + 8 <= png.length) { const len = P(o, 4), ty = String.fromCharCode(png[o + 4], png[o + 5], png[o + 6], png[o + 7]); if (ty === 'IHDR') { w = P(o + 8, 4); h = P(o + 12, 4); bd = png[o + 16]; ct = png[o + 17]; } else if (ty === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len)); else if (ty === 'IEND') break; o += 12 + len; }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct] || 1, bpp = Math.max(1, (bd * ch) >> 3), rb = Math.ceil(w * bd * ch / 8);
  if (w !== g.ni || h !== g.nj) throw new Error('grid and image sizes differ');
  const rd = new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  let prev = new Uint8Array(rb), cur = new Uint8Array(rb), fill = -1, ft = 0, row = 0;
  const B0 = { j0, j1, i0, i1, lo1 }, bE = Math.pow(2, g.E), dD = Math.pow(10, -g.D), px = (r, i) => bd === 16 ? (r[2 * i] << 8) | r[2 * i + 1] : bd === 8 ? r[i] : (r[(i * bd) >> 3] >> (8 - bd - ((i * bd) & 7))) & ((1 << bd) - 1);
  outer: for (;;) {
    const { value, done } = await rd.read(); if (done) break;
    for (let k = 0; k < value.length; k++) {
      if (fill < 0) { ft = value[k]; fill = 0; continue; }
      cur[fill++] = value[k];
      if (fill < rb) continue;
      for (let x = 0; x < rb; x++) {
        const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
        if (ft === 1) cur[x] = (cur[x] + a) & 255; else if (ft === 2) cur[x] = (cur[x] + b) & 255; else if (ft === 3) cur[x] = (cur[x] + ((a + b) >> 1)) & 255;
        else if (ft === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); cur[x] = (cur[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      }
      if (row >= j0 && row <= j1) for (let i = i0; i <= i1; i++) { const mm = (g.R + px(cur, i) * bE) * dD; if (all || mm > 0) cb(row, i, mm, B0); }
      row++; if (row > j1) { rd.cancel().catch(() => {}); break outer; }
      const t = prev; prev = cur; cur = t; fill = -1;
    }
  }
  return g;
}
async function meshAt(buf, lat, lon, rmi, scale = 1 / 25.4) {
  const out = [], cl = Math.cos(lat * Math.PI / 180), g = await mrmsRows(buf, lat, lon, rmi, (j, i, mm) => out.push([j, i, mm])), lo1 = g.lo1 > 180 ? g.lo1 - 360 : g.lo1;
  const pt = ([j, i]) => [g.la1 - j * g.dj, lo1 + i * g.di], mi = (la, lo) => Math.hypot((lo - lon) * cl, la - lat) * 69.1;
  let here = 0, best = null;
  for (const c of out) { const [la, lo] = pt(c), d = mi(la, lo); if (d <= 1.5) here = Math.max(here, c[2]); if (d <= rmi && (!best || c[2] > best.mm)) best = { mm: c[2], d, b: (Math.atan2((lo - lon) * cl, la - lat) * 180 / Math.PI + 360) % 360 }; }
  return { loc: locKey(), ref: g.ref, here: here * scale, best: best && { in: best.mm * scale, d: Math.round(best.d), dir: cardinal(best.b) } };
}
let MESHREQ = false;
const hailNear = (mi = 30) => { const L = LX(); return !!L && [...(ST.lsr.d || []), ...(ST.lsry.d || [])].some(r => r.type === 'Hail' && isFinite(r.lat) && miles(L.lat, L.lon, r.lat, r.lon) <= mi); };
function meshWanted() {
  if (MESHREQ) return true;
  if (freshFor('mesh', 50 * 6e4)) return false;
  let sd = {}; try { sd = JSON.parse(nat('stormDays') || '{}') || {}; } catch (e) {}
  const t = ymd(Date.now()), y = ymd(Date.now() - 864e5);
  return !!(sd[t] || sd[y] || hailNear(30) || (D_last.metro || []).some(p => /Severe Thunderstorm Warning|Tornado Warning/.test(p.event)));
}
async function jMESH() { MESHREQ = false; const L = LX(); if (!L) throw new Error('no location yet'); return meshAt(await getB('https://mrms.ncep.noaa.gov/2D/MESH_Max_1440min/MRMS_MESH_Max_1440min.latest.grib2.gz'), L.lat, L.lon, 10); }
const HAILOBJ = [[4.5, 'softball'], [4, 'grapefruit'], [3, 'teacup'], [2.75, 'baseball'], [2.5, 'tennis ball'], [2, 'hen egg'], [1.75, 'golf ball'], [1.5, 'ping pong ball'], [1.25, 'half dollar'], [1, 'quarter'], [0.88, 'nickel'], [0.75, 'penny'], [0.5, 'marble']];
const hailObj = x => (HAILOBJ.find(([s]) => x >= s - 0.06) || [0, 'pea'])[1];
const hin = x => (Math.round(x * 4) / 4).toFixed(2).replace(/0$/, '');
function secHail() {
  const s = ST.mesh, m = s.d && s.d.loc === locKey() ? s.d : null, L = LX();
  const reps = L ? [...(ST.lsr.d || []), ...(ST.lsry.d || [])].filter(r => r.type === 'Hail' && isFinite(r.lat) && miles(L.lat, L.lon, r.lat, r.lon) <= 10).slice(0, 5) : [];
  let body;
  if (s.busy) body = '<p class="mute sm">Reading NOAA\'s radar hail map (about 0.6 MB)…</p>';
  else if (!m) body = `<p class="sm">${s.err ? `Couldn't read the hail map (${esc(s.err)}).` : 'Checks itself after a severe storm or hail report nearby.'}</p>`;
  else body = `<div class="kv">${kv('At your location', m.here >= 0.25 ? `<span class="${m.here >= 1 ? 'c3' : 'c2'}">${hin(m.here)} in</span>` : 'None')}${kv('Largest within 10 mi', m.best && m.best.in >= 0.25 ? `${hin(m.best.in)} in · ${m.best.d} mi ${m.best.dir}` : 'None')}</div>
    <p class="sm">${m.here >= 0.5 ? `Radar estimates hail up to about <b>${hin(m.here)} in (${hailObj(m.here)})</b> at your location in the last 24 hours.` : m.best && m.best.in >= 0.5 ? `No hail estimated right at your location; the largest nearby was about ${hin(m.best.in)} in (${hailObj(m.best.in)}).` : 'No hail estimated at or near your location in the last 24 hours.'}</p>
    <p class="mute sm">NOAA MRMS maximum estimated hail size, 24 hours to ${esc(dt(m.ref))}. It is a radar estimate that often runs a little large; spotter reports below are ground truth. Save a screenshot if you need it for insurance.</p>`;
  const rp = reps.length ? `<p class="sgh">Hail reports within 10 miles</p><ul class="b sm">${reps.map(r => `<li><b>${esc(lsrMag(r) || 'Hail')}</b> · ${esc(r.loc)} · ${esc(fD.format(r.t))} ${esc(tm(r.t))}</li>`).join('')}</ul>` : '';
  return card('Did my house get hail?', body + rp + `<div class="btns"><button class="btn" data-act="meshnow"${s.busy ? ' disabled' : ''}>Check radar hail now</button></div>`);
}

/* Today in history: records and normals from NOAA's Regional Climate Centers (ACIS) */
const ACIS = 'https://data.rcc-acis.org/StnData?params=';
async function jRec() {
  const P = GRID(), md = ymd(Date.now()).slice(5).replace('-', ''), day = ymd(Date.now());
  if (P.cli == null) throw new Error('finding the climate station');
  const el = (n, red) => ({ name: n, interval: 'dly', duration: 'dly', smry: { reduce: red, add: 'date' }, smry_only: 1, groupby: ['year', md, md] });
  const sids = P.cli ? [P.cli + 'thr', P.cli, 'K' + P.cli] : [];
  if (!sids.length) { const L = LX(), m = await getJ('https://data.rcc-acis.org/StnMeta?params=' + encodeURIComponent(JSON.stringify({ bbox: [L.lon - 0.4, L.lat - 0.3, L.lon + 0.4, L.lat + 0.3].map(v => +v.toFixed(2)).join(','), elems: 'maxt,mint', meta: 'name,sids,valid_daterange' })), null); ((m && m.meta) || []).filter(s => s.valid_daterange && s.valid_daterange[0] && s.valid_daterange[0][1] >= ymd(Date.now() - 30 * 864e5)).sort((a, b) => a.valid_daterange[0][0].localeCompare(b.valid_daterange[0][0])).slice(0, 2).forEach(s => sids.push(s.sids[0].split(' ')[0])); }
  for (const sid of sids) {
    const r = await getJ(ACIS + encodeURIComponent(JSON.stringify({ sid, sdate: 'por', edate: 'por', elems: [el('maxt', 'max'), el('maxt', 'min'), el('mint', 'min'), el('mint', 'max'), el('pcpn', 'max'), el('snow', 'max')], meta: ['name', 'valid_daterange'] })), null);
    if (!r || !r.smry || r.error) continue;
    const n = await getJ(ACIS + encodeURIComponent(JSON.stringify({ sid, sdate: day, edate: day, elems: [{ name: 'maxt', normal: '1' }, { name: 'mint', normal: '1' }, { name: 'pcpn', normal: '1' }] })), null);
    const v = i => { const x = r.smry[i] && r.smry[i][0]; return x && x[0] !== 'M' ? [x[0], (x[1] || '').slice(0, 4)] : null; }, nv = (n && n.data && n.data[0]) || [];
    return { loc: locKey(), day, sid, name: (r.meta && r.meta.name) || sid, since: ((r.meta && r.meta.valid_daterange && r.meta.valid_daterange[0]) || [''])[0].slice(0, 4), hi: v(0), lowHi: v(1), lo: v(2), hiLo: v(3), pc: v(4), sn: v(5), nhi: nv[1], nlo: nv[2], npc: nv[3] };
  }
  throw new Error('no long climate record near here');
}
function secRec() {
  const d = ST.rec.d && ST.rec.d.loc === locKey() ? ST.rec.d : null; if (!d) return card('Today vs normal and records', stat('rec') + anomLines());
  const fp = ((ST.fcst.d && ST.fcst.d.properties.periods) || []).find(p => p.isDaytime), today = fp && /Today|This/.test(fp.name) ? fp : null, num = x => x && !isNaN(parseFloat(x[0]));
  const vs = today && d.nhi && !isNaN(+d.nhi) ? today.temperature - +d.nhi : null;
  const yr = x => x && x[1] ? ` <span class="mute">(${x[1]})</span>` : '', T = x => num(x) ? dgU(+x[0]) + yr(x) : '—', R = (x, sn) => x && !isNaN(parseFloat(x[0])) && parseFloat(x[0]) > 0 ? `${sn ? sin(parseFloat(x[0])) : pin(parseFloat(x[0]))}${yr(x)}` : '—';
  return card('Today vs normal and records', `<p class="sm">${esc(fD.format(Date.now()))}, ${esc(md(Date.now()))} at <b>${esc(d.name)}</b>${d.since ? `, records since ${esc(d.since)}` : ''}</p>
    <div class="kv">${kv('Normal high / low', d.nhi ? `${dg(+d.nhi)} / ${dg(+d.nlo)}` : '—')}${kv('Record high', T(d.hi))}${kv('Record low', T(d.lo))}${kv('Coldest high', T(d.lowHi))}${kv('Warmest low', T(d.hiLo))}${kv('Most rain', R(d.pc))}${kv('Most snow', R(d.sn, 1))}${vs != null ? kv('Today vs normal', `<span class="${vs >= 10 ? 'c2' : vs <= -10 ? 'c1' : ''}">${vs > 0 ? '+' : ''}${dTc(vs)}°</span>`) : ''}</div>
    ${today && num(d.hi) && today.temperature >= +d.hi[0] ? `<p class="sm"><b class="c2">Today's forecast high (${dg(today.temperature)}) ties or beats the record.</b></p>` : ''}${anomLines()}<p class="mute sm">Normals and records: NOAA Regional Climate Centers (ACIS), the same records NWS climate reports use.</p>`);
}
/* What actually happened vs normal, from the NWS daily climate report (flags departures of 10° or more) */
function anomLines() {
  const c = ST.cli.d; if (!c) return '';
  const it = [], flag = d => Math.abs(d) >= 10 ? ' <span class="pill l2">ANOMALY</span>' : '';
  if (c.max && !isNaN(c.max.v)) it.push(`${esc(c.label)} high ${dgU(c.max.v)} (${sgn(dTc(c.max.d))}° vs normal)${flag(c.max.d)}`);
  if (c.min && !isNaN(c.min.v)) it.push(`${esc(c.label)} low ${dgU(c.min.v)} (${sgn(dTc(c.min.d))}° vs normal)${flag(c.min.d)}`);
  return it.length ? `<h3>Observed at ${esc(cliName())}</h3><ul class="b">${it.map(x => `<li>${x}</li>`).join('')}</ul><p class="mute sm">NWS climate report, ${esc(c.date)}. Rain totals vs normal are in the flood card.</p>` : '';
}

/* Winter storm center: WPC snow and ice odds, the Winter Storm Severity Index, NWS totals */
const WMS = 'https://mapservices.weather.noaa.gov/vector/rest/services/';
const identify = (svc, layers, L) => getJ(`${WMS}${svc}/MapServer/identify?geometry=${L.lon.toFixed(4)},${L.lat.toFixed(4)}&geometryType=esriGeometryPoint&sr=4326&layers=all:${layers}&tolerance=0&mapExtent=-130,20,-60,55&imageDisplay=800,600,96&returnGeometry=false&f=json`).then(j => (j && j.results) || []);
async function jWint() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const [pr, ws] = await Promise.all([identify('precip/wpc_prob_winter_precip', '1,2,3,4,6,7,8,9,11,12,13,14', L), identify('outlooks/wpc_wssi', '1,2,3', L)]);
  const A = (r, k) => { const a = r.attributes || {}, key = Object.keys(a).find(x => x.toLowerCase() === k); return key ? a[key] : ''; };
  const probs = pr.map(r => ({ id: r.layerId, day: r.layerId <= 4 ? 1 : r.layerId <= 9 ? 2 : 3, what: [, '4 in', '8 in', '12 in', 'ice'][((r.layerId - 1) % 5) + 1] || '', out: A(r, 'outlook') })).filter(p => p.out && !/less than 10/i.test(p.out));
  const wssi = ws.map(r => ({ day: r.layerId, impact: A(r, 'impact') || A(r, 'label') })).filter(x => x.impact);
  return { loc: locKey(), probs, wssi };
}
const WSSIL = { 'WINTER WEATHER AREA': 1, 'MINOR': 2, 'MODERATE': 3, 'MAJOR': 4, 'EXTREME': 4 };
function secWinter(D) {
  const w = ST.wint.d && ST.wint.d.loc === locKey() ? ST.wint.d : null, g = ST.grid.d || {}, now = Date.now(), e = now + 72 * 36e5;
  const sn = g.snow ? sumWin(g.snow, now, e) : 0, ic = g.ice ? sumWin(g.ice, now, e) : 0, al = (D.metro || []).filter(p => /Winter|Blizzard|Ice Storm|Freezing|Snow|Wind Chill|Cold/i.test(p.event));
  const days = [1, 2, 3].map(d => { const ps = w ? w.probs.filter(p => p.day === d) : [], ws = w ? w.wssi.find(x => +x.day === d) : null; return { d, ps, ws }; });
  const any = sn >= 0.1 || ic >= 0.01 || al.length || (w && (w.probs.length || w.wssi.length));
  const t = ST.spc.d && ST.spc.d[0] && ST.spc.d[0].valid, dn = i => t ? fD.format(t + (i - 1) * 864e5 + 12 * 36e5) : 'Day ' + i;
  let h = `<div class="kv">${kv('NWS snow, next 3 days', sn >= 0.1 ? sin(sn) : 'None')}${kv('NWS ice, next 3 days', ic >= 0.01 ? pin(ic) : 'None')}</div>`;
  if (al.length) h += `<p class="sm">${al.map(p => pill(p.lv, p.event)).join(' ')}</p>`;
  if (w) h += `<div class="scroll"><table><tr><th>Day</th><th>Winter Storm Severity Index</th><th>WPC odds</th></tr>${days.map(x => `<tr><td>${esc(dn(x.d))}</td><td>${x.ws ? `<b class="c${Math.min(3, WSSIL[String(x.ws.impact).toUpperCase()] || 1)}">${esc(String(x.ws.impact).toLowerCase().replace(/^\w/, c => c.toUpperCase()))}</b>` : '<span class="mute">None</span>'}</td><td class="sm">${x.ps.length ? x.ps.map(p => `${p.what === 'ice' ? '¼ in+ ice' : p.what + '+ snow'}: ${esc(p.out)}`).join('<br>') : '<span class="mute">Under 10%</span>'}</td></tr>`).join('')}</table></div>`;
  else h += ST.wint.err ? `<p class="mute sm">WPC winter outlooks unavailable (${esc(ST.wint.err)}).</p>` : '';
  h += ptypeRows(now, e);
  h += `<p class="mute sm">${any || wintry48() ? '' : 'No winter weather expected in the next 3 days. '}WPC probabilities and Winter Storm Severity Index (minor to extreme impacts), plus NWS forecast totals for your location.</p>`;
  return card('Winter storm center', h);
}
/* 5.0: what falls, if anything does: NOAA blend odds by type, and where the HRRR and REFS ensemble show ice or snow near you */
function ptypeRows(a, b) {
  const nb = nbmWin(a, b), out = [];
  if (nb && nb.pop >= 15 && (nb.pz >= 10 || nb.pp >= 10 || nb.ps >= 10)) out.push(kv('NOAA blend, if it precipitates', [['freezing rain', nb.pz], ['sleet', nb.pp], ['snow', nb.ps], ['rain', nb.pr]].filter(x => x[1] >= 10).map(x => `${x[0]} ${x[1]}%`).join(' · ')));
  if (nb && (nb.sn >= 0.1 || nb.ic >= 0.01)) out.push(kv('NOAA blend totals', [nb.sn >= 0.1 ? sin(nb.sn) + ' snow' : '', nb.ic >= 0.01 ? pin(nb.ic) + ' ice' : ''].filter(Boolean).join(' · ')));
  const zr = HR.frames.filter(f => f.t >= a && f.t <= b && f.s.pt && f.s.pt.here && f.s.pt.here !== 'ra');
  if (zr.length) { const PTN = { zr: 'freezing rain', ip: 'sleet', sn: 'snow' }, f0 = zr[0], f1 = zr[zr.length - 1]; out.push(kv('HRRR model here', `${PTN[f0.s.pt.here]} ${dayWord(f0.t)} ${fHM(f0.t)}${f1 !== f0 ? ` to ${fHM(f1.t)}` : ''}`)); }
  const rf = RFD(); if (rf) { const W = rf.pt.filter(x => x.t >= a && x.t <= b), m = k => Math.max(0, ...W.map(x => x[k] || 0)); if (m('zr') >= 10 || m('ip') >= 10 || m('sn') >= 10) out.push(kv('REFS ensemble, most at once', [['freezing rain', m('zr')], ['sleet', m('ip')], ['snow', m('sn')]].filter(x => x[1] >= 10).map(x => `${x[0]} ${x[1]}%`).join(' · '))); }
  return out.length ? `<h3>Precipitation type</h3><div class="kv">${out.join('')}</div>` : '';
}

/* Smoke and air quality forecast (NOAA National Air Quality Forecast Capability) */
const AQS = 'https://mapservices.weather.noaa.gov/raster/rest/services/air_quality/';
async function aqSeries(svc, L, scale) {
  const now = Date.now(), out = new Map();
  for (const [a, b] of [[0, 16], [16, 32], [32, 48]]) {
    const j = await getJ(`${AQS}${svc}/ImageServer/getSamples?geometry=${encodeURIComponent(JSON.stringify({ x: L.lon, y: L.lat, spatialReference: { wkid: 4326 } }))}&geometryType=esriGeometryPoint&time=${now + a * 36e5},${now + b * 36e5}&returnFirstValueOnly=false&outFields=idp_validtime&f=json`, null);
    for (const s of (j && j.samples) || []) { const t = s.attributes && s.attributes.idp_validtime, v = parseFloat(s.value); if (t && isFinite(v)) out.set(t, v * scale); }
  }
  return [...out.entries()].sort((x, y) => x[0] - y[0]);
}
async function jAQF() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const [sm, pm, oz] = await Promise.all([aqSeries('ndgd_smoke_sfc_1hr_avg_time', L, 1e9).catch(() => []), aqSeries('ndgd_apm25_hr01_bc', L, 1).catch(() => []), aqSeries('ndgd_ozone_8hr_avg_time_bc', L, 1).catch(() => [])]);
  if (!sm.length && !pm.length) throw new Error('air quality forecast unavailable');
  return { loc: locKey(), sm, pm, oz };
}
/* ECMWF ENS meteogram for this spot (ECMWF open charts, CC BY 4.0): 15 days of cloud, rain, wind and temperature spread */
async function jECM() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const j = await getJ(`https://charts.ecmwf.int/opencharts-api/v1/products/opencharts_meteogram/?epsgram=classical_15d&lat=${L.lat.toFixed(3)}&lon=${L.lon.toFixed(3)}&station_name=${encodeURIComponent(LN().slice(0, 30))}`);
  const href = j && j.data && j.data.link && j.data.link.href; if (!href) throw new Error('ECMWF chart unavailable');
  return { loc: locKey(), href };
}
function secECM() {
  const d = ST.ecm.d && ST.ecm.d.loc === locKey() ? ST.ecm.d : null;
  return card('European model (ECMWF), next 15 days', ecRows() + (d ? `<a href="${esc(d.href)}" aria-label="Open the full-size ECMWF chart"><img class="ecm" src="${esc(d.href)}" alt="ECMWF ensemble meteogram for ${esc(LNF())}: cloud cover, rain, wind and temperature for 15 days"></a><p class="mute sm">Each box shows the spread of ECMWF's 51 ensemble runs for that day (the middle line is the most likely value; taller boxes mean less certainty). Tap to open full size. Chart © ECMWF, CC BY 4.0; temperatures in °C and wind in m/s.</p>` : stat('ecm')), '', 's-ecm', ECED() ? 'Ensemble odds of rain and of warm or cold spells, days 2–10' : 'Cloud, rain, wind and temperature spread for 15 days');
}
/* 5.0: the ECMWF ensemble's own numbers for this spot (51 runs): rain or snow of 0.04 in and 0.4 in, and odds of a warm or cold spell */
function ecRows() {
  const e = ECED(), m = nat('metered') === true;
  if (!e) return PREFS.ecOff ? '<p class="mute sm">ECMWF ensemble numbers are off. <button class="lnk" data-act="ecoff">Turn on (Wi-Fi only, about 20 MB a day)</button></p>' : `<p class="mute sm">${ST.ece.err ? `ECMWF ensemble numbers unavailable (${esc(ST.ece.err)}).` : m ? 'ECMWF ensemble numbers download on Wi-Fi (about 20 MB a day).' : 'Getting the ECMWF ensemble numbers…'}</p>`;
  const c = v => v == null ? '—' : `<span class="${v >= 70 ? 'c2' : v >= 40 ? 'c1' : ''}">${v}%</span>`, today = dayKey(Date.now());
  return `<div class="scroll"><table class="ecr"><tr><th>Day</th><th>Rain/snow ${isMM() ? '1 mm' : '0.04 in'}+</th><th>${isMM() ? '10 mm' : '0.4 in'}+</th><th>Warm spell</th><th>Cold spell</th></tr>${e.days.filter(x => x.k > today).map(x => `<tr><td>${esc(fD.format(dayStart(x.k) + 12 * 36e5))} ${esc(fMD.format(dayStart(x.k) + 12 * 36e5))}</td><td>${c(x.p1)}</td><td>${c(x.p10)}</td><td>${c(x.warm)}</td><td>${c(x.cold)}</td></tr>`).join('')}</table></div>
    <p class="mute sm">Share of ECMWF's 51 ensemble runs (${esc(dt(e.run))}) with that much rain or melted snow in the day, and with the air about a mile up at least one standard deviation warmer or colder than normal for the date. ECMWF open data, CC BY 4.0. <button class="lnk" data-act="ecoff">Turn off</button></p>`;
}
/* EPA AQI from a concentration (2024 PM2.5 breakpoints, µg/m³, 24-h; ozone ppb, 8-h) */
const AQB = { pm: [[0, 9, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150], [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500]], oz: [[0, 54, 0, 50], [55, 70, 51, 100], [71, 85, 101, 150], [86, 105, 151, 200], [106, 200, 201, 300]] };
const aqiOf = (k, c) => { if (c == null || !isFinite(c)) return null; const B = AQB[k], v = k === 'pm' ? Math.floor(c * 10) / 10 : Math.floor(c), r = B.find(x => v <= x[1]) || B[B.length - 1]; return Math.round((r[3] - r[2]) / (r[1] - r[0]) * (Math.min(v, r[1]) - r[0]) + r[2]); };
const AQN = a => a <= 50 ? [0, 'Good'] : a <= 100 ? [1, 'Moderate'] : a <= 150 ? [2, 'Unhealthy for sensitive groups'] : a <= 200 ? [3, 'Unhealthy'] : a <= 300 ? [4, 'Very unhealthy'] : [4, 'Hazardous'];
const AQTIP = ['Air is fine for everyone.', 'Unusually sensitive people should ease off long, hard outdoor exertion.', 'Children, older adults and people with heart or lung disease should cut back on long or hard outdoor exertion.', 'Everyone should cut back on long or hard outdoor exertion; sensitive groups should avoid it.', 'Everyone should avoid outdoor exertion; sensitive groups stay indoors.'];
/* Oklahoma City pollen and mold counts from the Oklahoma Allergy & Asthma Clinic (posted weekdays) */
async function jPollen() {
  const t = await get('https://oklahomaallergy.com/Allergy-Report'), out = [];
  const de = x => String(x || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const m of t.matchAll(/<h2 class="edn_articleTitle">\s*([^<]+?)\s+Pollen and Allergy Report\s*<\/h2>[\s\S]*?<div class="allergyReportData"([\s\S]*?)>/g)) {
    const g = k => de((new RegExp('data-' + k + '="([^"]*)"').exec(m[2]) || [])[1]);
    out.push({ d: m[1].trim(), v: { Trees: g('trees'), Grass: g('grass'), Weeds: g('weeds'), Mold: g('mold') }, ex: ['trees', 'grass', 'weeds', 'mold'].map(k => g(k + '-exp')).filter(Boolean) });
    if (out.length >= 6) break;
  }
  if (!out.length) throw new Error('allergy report format changed');
  return out;
}
const POLL = { 'Absent': 0, 'Low': 0, 'Medium': 1, 'Moderate': 1, 'High': 2, 'Very High': 3 };
const PMC = v => v < 9.1 ? [0, 'Good'] : v < 35.5 ? [1, 'Moderate'] : v < 55.5 ? [2, 'Unhealthy for sensitive groups'] : v < 125.5 ? [3, 'Unhealthy'] : [4, 'Very unhealthy'];
function secAQF(D) {
  const d = ST.aqf.d && ST.aqf.d.loc === locKey() ? ST.aqf.d : null, al = D ? D.metro.filter(p => /Air Quality|Smoke|Dust/i.test(p.event)) : [];
  let h = al.length ? al.map(p => `<p>${pill(p.lv, p.event)} ${esc(p.headline || '')}</p>`).join('') : '';
  if (d) {
    const now = Date.now(), pk = s => s.reduce((m, x) => x[1] > m[1] ? x : m, [0, -1]), sp = pk(d.sm);
    const pm24 = d.pm.filter(x => x[0] >= now - 36e5 && x[0] < now + 24 * 36e5).map(x => x[1]), pmA = pm24.length ? pm24.reduce((a, b) => a + b, 0) / pm24.length : null;
    const oz = (d.oz || []).filter(x => x[0] < now + 30 * 36e5).map(x => x[1]), ozM = oz.length ? Math.max(...oz) : null;
    const ap = aqiOf('pm', pmA), ao = aqiOf('oz', ozM), aq = Math.max(ap ?? -1, ao ?? -1), [lv, nm] = aq >= 0 ? AQN(aq) : [0, '—'];
    const pp = pk(d.pm), cpk = pp[1] >= 0 ? PMC(pp[1]) : null;
    const bars = d.pm.slice(0, 48).map(([t, v]) => `<i class="aq a${PMC(v)[0]}" style="height:${Math.max(6, Math.min(100, v / 55 * 100)).toFixed(0)}%" title="${esc(dt(t))}: ${v.toFixed(0)}"></i>`).join('');
    h += `<div class="kv">${kv('AQI forecast, next 24 h', aq >= 0 ? `<span class="c${Math.min(3, lv)}">${aq} ${esc(nm)}</span>` : '—')}${kv('Main pollutant', aq < 0 ? '—' : (ao ?? -1) > (ap ?? -1) ? `Ozone · ${Math.round(ozM)} ppb` : `Fine particles · ${pmA.toFixed(0)} µg/m³`)}${kv('Worst hour, 48 h', cpk ? `<span class="c${Math.min(3, cpk[0])}">${esc(cpk[1])}</span> · ${esc(fD.format(pp[0]))} ${esc(fHM(pp[0]))}` : '—')}${kv('Wildfire smoke', sp[1] >= 0 ? (sp[1] >= 5 ? `${sp[1].toFixed(0)} µg/m³ ${esc(fD.format(sp[0]))} ${esc(fHM(sp[0]))}` : 'Little or none') : '—')}</div>
    ${aq >= 0 ? `<p class="sm">${AQTIP[Math.min(4, lv)]}</p>` : ''}${bars ? `<div class="aqbar" role="img" aria-label="Fine particle forecast, next 48 hours">${bars}</div>` : ''}
    <p class="mute sm">AQI worked out with EPA's formula from NOAA air quality forecast guidance (bias-corrected fine particles, 24-hour average, and 8-hour ozone). It is a model forecast, not a monitor reading.${al.length ? '' : ' No NWS air quality, smoke or dust alerts here.'}</p>`;
  } else h += stat('aqf');
  // Pollen and mold: Oklahoma only (the counts come from one station in Oklahoma City)
  if (STATE() === 'OK') {
    const P = ST.pollen.d;
    if (P && P[0]) {
      const r = P[0], prev = P[1], arrow = k => { if (!prev) return ''; const a = POLL[r.v[k]] ?? 0, b = POLL[prev.v[k]] ?? 0; return a > b ? ' ↑' : a < b ? ' ↓' : ''; };
      h += `<h3>Pollen and mold, Oklahoma City</h3><div class="kv">${Object.keys(r.v).map(k => kv(k, r.v[k] ? `<span class="c${Math.min(3, POLL[r.v[k]] ?? 0)}">${esc(r.v[k])}${arrow(k)}</span>` : '—')).join('')}</div>${r.ex.length ? `<p class="sm">${r.ex.map(esc).join(' · ')}</p>` : ''}
      <p class="mute sm">Counted ${esc(r.d)} by the Oklahoma Allergy &amp; Asthma Clinic (weekdays)${prev ? `; arrows compare with ${esc(prev.d)}` : ''}. <a class="lnk" href="https://oklahomaallergy.com/Allergy-Report">Full report ↗</a></p>`;
    } else h += `<h3>Pollen and mold, Oklahoma City</h3>${stat('pollen')}`;
  }
  return card(STATE() === 'OK' ? 'Air quality and pollen' : 'Air quality', h, al.length ? pill(Math.max(...al.map(p => p.lv))) : '', 's-aqf');
}

/* Drought: U.S. Drought Monitor (hosted by NOAA NCEI for drought.gov) and the CPC drought outlook */
const DMN = ['Abnormally dry (D0)', 'Moderate drought (D1)', 'Severe drought (D2)', 'Extreme drought (D3)', 'Exceptional drought (D4)'];
async function jDrought() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const [gj, ol] = await Promise.all([getJ('https://www.ncei.noaa.gov/pub/data/nidis/geojson/us/usdm/USDM-current.geojson', null), identify('outlooks/cpc_drought_outlk', '1,4', L).catch(() => [])]);
  let dm = -1, date = '';
  if (gj && gj.features) for (const f of gj.features) { const v = +((f.properties || {}).DM); if (v > dm && inGeom([L.lon, L.lat], f.geometry)) dm = v; date = date || (f.properties || {}).ValidStart || ''; }
  else throw new Error('Drought Monitor unavailable');
  const out = ol.map(r => ({ id: r.layerId, o: (r.attributes || {}).Outlook || (r.attributes || {}).outlook || '', target: (r.attributes || {}).Target || '' })).filter(x => x.o);
  return { loc: locKey(), dm, out };
}
function secDrought() {
  const d = ST.drought.d && ST.drought.d.loc === locKey() ? ST.drought.d : null; if (!d) return card('Drought', stat('drought'));
  const o = id => d.out.find(x => x.id === id);
  return card('Drought', `<p><b class="${d.dm >= 2 ? 'c3' : d.dm >= 1 ? 'c2' : d.dm === 0 ? 'c1' : 'c0'}">${d.dm >= 0 ? esc(DMN[d.dm]) : 'No drought'}</b> at your location</p>
    <div class="kv">${kv('Monthly outlook', o(1) ? `${esc(o(1).o)}${o(1).target ? ` by ${esc(o(1).target)}` : ''}` : 'No drought expected')}${kv('Seasonal outlook', o(4) ? `${esc(o(4).o)}${o(4).target ? ` by ${esc(o(4).target)}` : ''}` : 'No drought expected')}</div>
    <p class="mute sm">U.S. Drought Monitor (NOAA, USDA and the National Drought Mitigation Center), updated Thursdays, from NOAA's drought.gov data; outlooks from NOAA's Climate Prediction Center.</p>`);
}

/* NOAA Weather Radio: county code and transmitters */
async function jNWR() {
  const I = PTI(); if (!I || !I.same) throw new Error('county not known yet');
  const same = String(I.same).replace(/\D/g, '').padStart(6, '0').slice(-6), txt = await get('https://www.weather.gov/source/nwr/JS/CCL.js'), L = LX();
  const F = {}, re = /^(ST|STATE|COUNTY|SAME|SITENAME|SITELOC|SITESTATE|FREQ|CALLSIGN|LAT|LON|PWR|STATUS|WFO|REMARKS)\[(\d+)\]\s*=\s*"([^"]*)";/gm;
  let m; const hits = new Set();
  while ((m = re.exec(txt))) { (F[m[2]] || (F[m[2]] = {}))[m[1]] = m[3]; if (m[1] === 'SAME' && m[3] === same) hits.add(m[2]); }
  const tx = [...hits].map(i => F[i]).map(r => ({ call: r.CALLSIGN, f: r.FREQ, site: r.SITENAME, st: r.SITESTATE, county: r.COUNTY, state: r.STATE, pwr: r.PWR, status: r.STATUS, rem: r.REMARKS, mi: r.LAT && L ? miles(L.lat, L.lon, +r.LAT, +r.LON) : null })).sort((a, b) => (a.mi ?? 999) - (b.mi ?? 999));
  return { loc: locKey(), same, county: tx[0] ? `${tx[0].county} County, ${tx[0].state}` : '', tx };
}
function secNWR() {
  const d = ST.nwr.d && ST.nwr.d.loc === locKey() ? ST.nwr.d : null; if (!d) return card('NOAA Weather Radio', stat('nwr'));
  return card('NOAA Weather Radio', `<p class="sm">Program your weather radio with <b>SAME code <span class="hud nwrc">${esc(d.same)}</span></b>${d.county ? ` (${esc(d.county)})` : ''} so it only alarms for your county.</p>
    ${d.tx.length ? `<div class="scroll"><table><tr><th>Station</th><th>Frequency</th><th>Transmitter</th><th class="r">Distance</th></tr>${d.tx.map(t => `<tr><td><b>${esc(t.call)}</b>${t.status && t.status !== 'NORMAL' ? `<div class="c2 sm">${esc(t.status.toLowerCase())}</div>` : ''}</td><td class="hud">${esc(t.f)} MHz</td><td class="sm">${esc(t.site)}, ${esc(t.st)} · ${esc(t.pwr)} W${t.rem ? `<div class="mute">${esc(t.rem.toLowerCase())}</div>` : ''}</td><td class="r sm">${t.mi != null ? t.mi + ' mi' : '—'}</td></tr>`).join('')}</table></div>` : '<p class="empty">NOAA lists no transmitter for this county.</p>'}
    <p class="mute sm">Weather radio keeps working when power and cell service go out. Station list from the National Weather Service; usually the closest, strongest transmitter comes in best.</p>`);
}

/* Read-only view of the forecast state for the test harness */
App.dbg = () => ({ THM, thmDay, thmVars, lookPal, MOTIF, MCUR, OBSL, psStorms, spcFor, lrnMerge, SETS, PREFS, savePrefs, mdAll, mdReset: () => { MDM.k = ''; }, outlook5, jNCEI, jRadar, envAt, lrnStats, tsOf, sevOf, backupText, ST, HR, TL, tlStops, mSync, mBox, MF, MFC, rotFind, rotDraw, dbzOf, mAt, map: () => MAP, cur: () => MCUR, chgSnap, chgList, CHG, glance, histYear, frzInfo, frzRows, frzChip, frzNext, frzSeasons, dayWord, dayLbl, inTxt, cdChips, warnRow, auroraTonight, ltgClock, derive, WATCH, jour, lrn, learnW, lrnTrack, jBackfill, dayKey, predict, fxDraw, FX, SLOWER, POW: () => POW, styCalc, styOut, spcModes, nhcPos, wpcFlags, bandP, styStats, styPredict, styS, styRep, regionRx, resetMemo: () => { PMEMO.k = ''; O5M.k = ''; LWM.k = ''; }, rerender: () => { lastHTML = ''; render(); }, JOBS, run, RF, analogs, calTab, tfStats, nbmWin, wintry48, refsAt, nmS, NMQ, NMC, gmlFor, grib2, mdStage: () => mdAll().map(m => [m.stage, m.lv, m.ens]) });

/* ---------- render + boot ---------- */
/* ====================== 4.4: summary, changes, countdowns, places, history, journal, sharing ====================== */
const lc1 = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : '';
const scase = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : ''; // NWS writes "Chance Showers And Thunderstorms"
const dayWord = t => { const k = ymd(t), n = Date.now(); return k === ymd(n) ? (lhr(t) >= 18 || lhr(t) < 5 ? 'tonight' : 'today') : k === ymd(n + 864e5) ? (lhr(t) < 5 ? 'tonight' : lhr(t) >= 18 ? 'tomorrow night' : 'tomorrow') : fD.format(t) + (lhr(t) >= 18 || lhr(t) < 5 ? ' night' : ''); };
const dayLbl = k => k === ymd(Date.now()) ? 'Today' : k === ymd(Date.now() + 864e5) ? 'Tomorrow' : fD.format(dayStart(k) + 12 * 36e5);
const inTxt = t => { const m = Math.round((t - Date.now()) / 6e4); return m < 60 ? `in ${Math.max(1, m)} min` : m < 36 * 60 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} d`; };

/* Sharing: Android's share sheet, or the browser's, or the clipboard. */
function shareTxt(title, text) {
  try { if (window.NativeNet && NativeNet.share) { NativeNet.share(title, text); return; } } catch (e) {}
  if (navigator.share) { navigator.share({ title, text }).catch(() => {}); return; }
  try { navigator.clipboard.writeText(text); toast('Copied to the clipboard'); } catch (e) {}
}
function toast(t) { let el = document.getElementById('toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); } el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }
const SHR = {};
const shareBtn = (k, label = 'Share') => `<button class="icb shb" data-act="share" data-k="${esc(k)}" aria-label="${esc(label)}">${ico('ui-share')}</button>`;

/* Today at a glance: one or two plain sentences from the NWS forecast, plus the next thing worth planning around. */
const SEVT = { tor: 'tornadoes', hail: 'hail', sup: 'hail', line: 'damaging wind', bow: 'damaging wind', der: 'damaging wind', wind: 'damaging wind' };
function glance(D) {
  const ps = (ST.fcst.d && ST.fcst.d.properties.periods) || []; if (!ps.length) return '';
  const per = p => `${p.name}: ${scase(p.shortForecast)}, ${p.isDaytime ? 'high' : 'low'} ${dg(p.temperature)}.`;
  const out = [];
  const w = D.metro.filter(p => p.lv >= 2).sort((a, b) => b.lv - a.lv)[0];
  if (w) out.push(`${w.event} until ${tm(w.ends || w.expires)}.`);
  out.push(per(ps[0]));
  if (ps[1]) out.push(per(ps[1]));
  const near = ps.slice(0, 2).map(p => ymd(Date.parse(p.startTime)));
  let o = null; try { o = LX() ? styPredict() : null; } catch (e) {}
  let ev = '';
  if (o) {
    const i = o.days.findIndex((d, i) => (o.t.thun.p[i] || 0) >= 0.3 && !o.t.thun.typ[i]);
    if (i >= 0) {
      const d = o.days[i], p = o.t.thun.p[i], sv = [...new Set(Object.keys(SEVT).filter(t => (o.t[t].p[i] || 0) >= 0.15 && !o.t[t].typ[i]).map(t => SEVT[t]))];
      ev = `Storms ${p >= 0.6 ? 'likely' : 'possible'} ${i === 0 ? 'today' : i === 1 ? 'tomorrow' : fD.format(d.t0 + 12 * 36e5)}${sv.length ? `; ${sv.join(' and ')} possible` : ''}.`;
    }
  }
  if (!ev) {
    const sn = ps.slice(2, 10).find(p => /snow|sleet|freezing|ice/i.test(p.shortForecast) && popOf(p) >= 30), rn = ps.slice(2, 10).find(p => popOf(p) >= 50);
    if (sn) ev = `${/snow/i.test(sn.shortForecast) ? 'Snow' : 'Wintry mix'} ${popOf(sn) >= 60 ? 'likely' : 'possible'} ${lc1(sn.name)}.`;
    else if (rn && !near.includes(ymd(Date.parse(rn.startTime)))) ev = `Rain ${popOf(rn) >= 70 ? 'likely' : 'possible'} ${lc1(rn.name)}.`;
  }
  if (ev) out.push(ev);
  return out.join(' ');
}

/* What changed since you last looked: forecast highs and lows, rain and storm odds, SPC risk and alerts, by date. */
const CHG = { base: store.get('seen'), cur: null, dis: false };
function chgSnap(D) {
  if (!ready() || !ST.fcst.d || !LX()) return null;
  const o = { t: Date.now(), loc: locKey(), al: [...new Set(D.metro.map(p => p.event))], d: {} };
  for (const p of ST.fcst.d.properties.periods || []) { const k = ymd(Date.parse(p.startTime)), x = o.d[k] || (o.d[k] = {}); if (p.isDaytime) x.hi = p.temperature; else if (x.lo == null) x.lo = p.temperature; x.pop = Math.max(x.pop || 0, popOf(p)); }
  try { const S = styPredict(); S.days.forEach((d, i) => { const x = o.d[d.k] || (o.d[d.k] = {}); if (!S.t.thun.typ[i] && S.t.thun.p[i] != null) x.ts = Math.round(S.t.thun.p[i] * 100); const sv = Object.keys(SEVT).map(t => S.t[t].typ[i] ? 0 : S.t[t].p[i] || 0); x.sv = Math.round(Math.max(...sv) * 100); }); } catch (e) {}
  (ST.spc.d || []).slice(0, 3).forEach((d, i) => { const k = ymd(Date.now() + i * 864e5), x = o.d[k] || (o.d[k] = {}); x.spc = d.cat || ''; });
  return o;
}
function chgList(a, b) {
  if (!a || !b || a.loc !== b.loc) return [];
  const out = [], today = ymd(Date.now());
  b.al.filter(e => !a.al.includes(e)).forEach(e => out.push([9, `New: ${e}`]));
  a.al.filter(e => !b.al.includes(e)).forEach(e => out.push([2, `Ended: ${e}`]));
  for (const k of Object.keys(b.d).sort()) {
    const x = a.d[k], y = b.d[k], n = dayLbl(k); if (!x || k < today) continue;
    if (x.spc !== undefined && y.spc !== undefined && x.spc !== y.spc) out.push([8, `SPC ${CATS.indexOf(y.spc) > CATS.indexOf(x.spc) ? 'raised' : 'lowered'} ${n.toLowerCase() === 'today' || n === 'Tomorrow' ? n.toLowerCase() + "'s" : n + "'s"} risk to ${y.spc ? CATN[y.spc] : 'none'}`]);
    if (x.sv != null && y.sv != null && Math.abs(y.sv - x.sv) >= 10 && Math.max(x.sv, y.sv) >= 15) out.push([7, `${n} severe odds ${x.sv}% → ${y.sv}%`]);
    if (x.ts != null && y.ts != null && Math.abs(y.ts - x.ts) >= 15 && Math.max(x.ts, y.ts) >= 20) out.push([6, `${n} storm chance ${x.ts}% → ${y.ts}%`]);
    if (x.pop != null && y.pop != null && Math.abs(y.pop - x.pop) >= 20) out.push([5, `${n} rain chance ${x.pop}% → ${y.pop}%`]);
    if (x.hi != null && y.hi != null && Math.abs(y.hi - x.hi) >= 5) out.push([4, `${n} high ${dg(x.hi)} → ${dg(y.hi)}`]);
    if (x.lo != null && y.lo != null && Math.abs(y.lo - x.lo) >= 5) out.push([3, `${n} low ${dg(x.lo)} → ${dg(y.lo)}`]);
  }
  return out.sort((p, q) => q[0] - p[0]).slice(0, 4).map(x => x[1]);
}
function chgStrip(D) {
  const cur = chgSnap(D); if (cur) { CHG.cur = cur; if (!CHG.base) { CHG.base = cur; store.set('seen', cur); } }
  if (!cur || !CHG.base || CHG.dis || Date.now() - CHG.base.t < 20 * 6e4) return '';
  const L = chgList(CHG.base, cur); if (!L.length) return '';
  return `<section class="chg"><div class="chh"><b>Since you last looked</b><span class="mute sm">${ago(CHG.base.t)}</span><button class="lnk" data-act="chgok">Got it</button></div><ul>${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
}
const chgSeen = () => { if (CHG.cur) { CHG.base = CHG.cur; store.set('seen', CHG.cur); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') chgSeen(); else { CHG.base = store.get('seen'); CHG.dis = false; lastHTML = ''; } });
addEventListener('pagehide', chgSeen);

/* ---------- lightning: the 30-minute rule ---------- */
function ltgClock() {
  const j = jparse(nat('lightning')); if (!j || !j.last) return null;
  const left = Math.ceil((j.last + 30 * 6e4 - Date.now()) / 6e4);
  return left <= -30 ? null : { at: j.last, mi: j.lastMi, left, by: j.lastBy };
}
function ltgBlock() {
  const c = ltgClock(); if (!c) return '';
  return c.left > 0 ? `<div class="cdx c2"><b class="hud">${c.left} min</b><span>Lightning about ${c.mi} mi from ${esc(c.by || LN())} at ${tm(c.at)}. Stay inside until about <b>${tm(c.at + 30 * 6e4)}</b>, 30 minutes after the last strike within 10 miles. A new strike restarts the clock.</span></div>`
    : `<div class="cdx c0"><b class="hud">CLEAR</b><span>No lightning within 10 miles since ${tm(c.at)}. Safe to head back outside.</span></div>`;
}

/* ---------- aurora tonight from SWPC's 3-hour Kp forecast ---------- */
const auNeed = la => { la = Math.abs(la); return la >= 60 ? 3 : la >= 55 ? 5 : la >= 50 ? 6 : la >= 45 ? 7 : la >= 40 ? 8 : 9; };
function auroraTonight() {
  const s = ST.swpc.d, L = LX(); if (!s || !s.kf || !L) return null;
  const now = Date.now(), dark = s.kf.filter(x => x.t + 3 * 36e5 > now && x.t < now + 20 * 36e5 && [0, 1.5, 3].some(h => sunAlt(x.t + h * 36e5, L.lat, L.lon) < -12));
  if (!dark.length) return null;
  const b = dark.reduce((a, x) => x.kp > a.kp ? x : a), need = auNeed(L.lat), lv = b.kp >= need ? 2 : b.kp >= need - 1 ? 1 : 0;
  return { kp: b.kp, t: b.t, need, lv, txt: lv === 2 ? `Aurora possible ${dayWord(b.t + 36e5)} (Kp ${fx(b.kp, 1)})` : lv ? `Aurora may show on camera ${dayWord(b.t + 36e5)}` : `Kp ${fx(b.kp, 1)} after dark; about ${need} needed here` };
}

/* ---------- freeze dates: NOAA ACIS daily lows at the climate station, 30 seasons ---------- */
const FRZ = () => store.get('frzc') || {};
const SEAM = [184, 215, 243, 274, 304, 335, 0, 31, 62, 92, 123, 153]; // days from Jul 1 to the 1st of each month (Jan..Dec), 365-day year
const doy7 = d => { const m = +d.slice(5, 7), dd = +d.slice(8, 10); return SEAM[m - 1] + Math.min(dd, m === 2 ? 28 : dd) - 1; }; // days since Jul 1
const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
function frzSeasons(rows) {
  const S = {};
  for (const [d, v] of rows) { const n = parseFloat(v); if (isNaN(n)) continue; const y = +d.slice(0, 4), sy = +d.slice(5, 7) >= 7 ? y : y - 1, x = S[sy] || (S[sy] = { n: 0, first: null, last: null }); x.n++; if (n <= 32) { if (!x.first) x.first = d; x.last = d; } }
  return S;
}
async function jFrzc() {
  const st = await styStation(), now = Date.now(), t = ymd(now), y = +t.slice(0, 4), sy = +t.slice(5, 7) >= 7 ? y : y - 1, F = FRZ();
  const acis = (a, b) => getJ('https://data.rcc-acis.org/StnData?params=' + encodeURIComponent(JSON.stringify({ sid: st.g, sdate: a, edate: b, elems: [{ name: 'mint' }] })));
  if (!F.clim || F.sid !== st.g || F.v !== 2 || now - F.at > 30 * 864e5) {
    const j = await acis(`${sy - 30}-07-01`, ymd(now - 864e5)), S = frzSeasons((j && j.data) || []), past = Object.entries(S).filter(([k, x]) => +k < sy && x.n >= 300);
    if (past.length < 10) throw new Error('not enough freeze records at ' + st.name);
    const fo = past.map(([, x]) => x.first ? doy7(x.first) : null).filter(v => v != null), la = past.map(([, x]) => x.last ? doy7(x.last) : null).filter(v => v != null);
    const gs = past.map(([k, x]) => { const nx = S[+k + 1]; return x.last && nx && nx.first ? Math.round((Date.parse(nx.first) - Date.parse(x.last)) / 864e5) : null; }).filter(v => v != null);
    Object.assign(F, { v: 2, sid: st.g, name: st.name, at: now, clim: { first: med(fo), last: med(la), gs: med(gs), n: past.length, none: past.length - fo.length }, season: S[sy] || null, sy, sAt: now });
  } else if (F.sy !== sy || now - (F.sAt || 0) > 12 * 36e5) {
    const j = await acis(`${sy}-07-01`, ymd(now - 864e5)); F.season = frzSeasons((j && j.data) || [])[sy] || null; F.sy = sy; F.sAt = now;
  }
  store.set('frzc', F);
  return { loc: locKey(), sid: F.sid, at: now };
}
const j7 = (sy, off) => { off = Math.max(0, Math.min(364, Math.round(off))); const mm = [6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5].filter(m => SEAM[m] <= off).pop(); return Date.UTC(mm >= 6 ? sy : sy + 1, mm, off - SEAM[mm] + 1); }; // season day -> date
function frzInfo() {
  const F = FRZ(); if (!F.clim || !ST.frzc.d || ST.frzc.d.loc !== locKey()) return null;
  const now = Date.now(), t = ymd(now), y = +t.slice(0, 4), fall = +t.slice(5, 7) >= 7, sy = fall ? y : y - 1, S = F.sy === sy ? F.season : null, c = F.clim;
  const avgF = c.first != null ? j7(sy, c.first) : null, avgL = c.last != null ? j7(sy, c.last) : null;
  return { F, c, fall, sy, first: S && S.first, last: S && S.last, avgF, avgL };
}
const md0 = t => fMD.format(t + 12 * 36e5);
function frzRows(D) {
  const I = frzInfo(); if (!I) return '';
  const { c, fall, first, last, avgF, avgL } = I, now = Date.now(), dd = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - b) / 864e5), r = [];
  if (avgF) r.push(first ? kv(fall ? 'First freeze this fall' : 'First freeze this season', `${md0(Date.parse(first + 'T00:00:00Z'))}${Math.abs(dd(first, avgF)) >= 2 ? ` <small class="mute">${Math.abs(dd(first, avgF))} d ${dd(first, avgF) > 0 ? 'later' : 'earlier'} than usual</small>` : ''}`) : kv('Average first freeze', `${md0(avgF)}${avgF > now ? ` <small class="mute">${inTxt(avgF)}</small>` : ''}`));
  if (avgL) r.push(!fall && last && Date.parse(last + 'T00:00:00Z') > avgL - 60 * 864e5 && now > avgL ? kv('Last freeze this spring', md0(Date.parse(last + 'T00:00:00Z'))) : kv('Average last freeze', `${md0(avgL)}${!fall && avgL > now ? ` <small class="mute">${inTxt(avgL)}</small>` : ''}`));
  if (c.gs) r.push(kv('Frost-free season', `about ${c.gs} days`));
  return `<h3>Freeze season</h3><div class="kv">${r.join('')}</div><p class="mute sm">Medians of the last ${c.n} seasons at ${esc(I.F.name)} (NOAA ACIS daily lows of ${dgU(32)} or colder).</p>`;
}
function frzNext(D) {
  const now = Date.now(), H = D.hp.filter(h => h.t > now - 36e5), f = H.find(h => h.T <= 32); if (!f) return null;
  const hard = H.find(h => h.T <= 20 && h.t < now + 60 * 36e5), I = frzInfo(), fall = +ymd(now).slice(5, 7) >= 7;
  if (hard) return `Hard freeze ${dayWord(hard.t)} · ${dgU(Math.min(...H.filter(h => h.t < hard.t + 12 * 36e5).map(h => h.T)))}`;
  if (I && fall && !I.first) return `First freeze ${dayWord(f.t)} · ${inTxt(f.t)}`;
  if (I && !fall && I.avgL && now > I.avgL - 30 * 864e5) return `Freeze ${dayWord(f.t)} · ${inTxt(f.t)}`;
  return null;
}
function frzChip() {
  const I = frzInfo(); if (!I) return null; const now = Date.now();
  if (I.fall && !I.first && I.avgF && I.avgF - now < 45 * 864e5) return `Avg first freeze ${md0(I.avgF)} · ${I.avgF > now ? inTxt(I.avgF) : 'any day now'}`;
  if (!I.fall && I.avgL && now < I.avgL && I.avgL - now < 45 * 864e5) return `Avg last freeze ${md0(I.avgL)} · ${inTxt(I.avgL)}`;
  return null;
}

/* Countdown chips on Now: the lightning clock, a freeze worth planning for, aurora tonight. Each opens its card. */
function cdChips(D) {
  const c = [], lt = ltgClock();
  const br = bodyRisk(); if (br) c.push(['weather', 'g-frz', 's-frz', br.cl, br.t]);
  const hr = heatPeak(); if (hr && hr.v >= 2) c.push(['weather', '', 's-plan', 'c' + Math.min(4, hr.v), `HeatRisk ${HRN[hr.v].toLowerCase()} (${HRC[hr.v]}) ${dayWord(hr.t + 12 * 36e5)}`]);
  if (lt) c.push(['weather', 'g-svr', 's-light', lt.left > 0 ? 'c2' : 'c0', lt.left > 0 ? `Lightning ${lt.mi} mi away · wait ${lt.left} min` : 'Lightning all clear']);
  const fz = frzNext(D) || frzChip(); if (fz) c.push(['weather', 'g-frz', 's-frz', /Hard|First/.test(fz) ? 'c2' : 'c1', fz]);
  const qn = quakeNear(); if (qn) c.push(['more', 'g-quake', 's-quake', qCl(qn.m), `M${qn.m.toFixed(1)} quake ${qn.mi} mi ${qn.dir} · ${qAgo(qn.t)}`]);
  const au = auroraTonight(); if (au && au.lv) c.push(['more', 'g-sky', 's-space', au.lv >= 2 ? 'c2' : 'c1', au.txt]);
  return c.length ? `<div class="cdc">${c.map(([tb, g, id, cl, t]) => `<button class="chip ${cl}" data-act="jumpto" data-tab="${tb}" data-g="${g}" data-id="${id}">${esc(t)}</button>`).join('')}</div>` : '';
}

/* ---------- places you watch: watches and warnings for other places (family, work), not just the one location ---------- */
const WATCH = () => (PREFS.watch || []).slice(0, 5);
const wkey = w => (+w.lat).toFixed(3) + ',' + (+w.lon).toFixed(3);
function watchSync() { nat('setWatch', JSON.stringify(WATCH().map(w => ({ n: w.n, lat: +w.lat, lon: +w.lon })))); nat('timerSync'); }
async function jPlaces() {
  const out = {};
  for (const w of WATCH()) {
    const j = await getJ(`${NWS}/alerts/active?point=${(+w.lat).toFixed(4)},${(+w.lon).toFixed(4)}`), now = Date.now();
    out[wkey(w)] = ((j && j.features) || []).map(f => f.properties || {}).filter(p => p.status === 'Actual' && p.messageType !== 'Cancel' && !(Date.parse(p.ends || p.expires) < now)).map(p => ({ ev: p.event, lv: alertLv(p), ends: p.ends || p.expires, hl: p.headline || '' }));
  }
  return out;
}
function placesCard() {
  const W = WATCH(), d = ST.walerts.d || {};
  const row = (w, i) => { const a = d[wkey(w)], top = a && a.length ? Math.max(...a.map(x => x.lv)) : 0; return `<div class="plrow"><div><b>${esc(w.n)}</b>${a ? a.length ? a.slice(0, 3).map(x => `<span class="sm">${pill(x.lv, x.ev)} <span class="mute">until ${dt(x.ends)}</span></span>`).join('') : '<span class="sm mute">No alerts</span>' : `<span class="sm mute">${ST.walerts.err ? 'Retrying…' : 'Checking…'}</span>`}</div>${top >= 2 ? `<button class="chip" data-act="wtext" data-t="${i}">Text</button>` : ''}<button class="chip" data-act="wview" data-t="${i}">Radar</button></div>`; };
  return card('Places you watch', (W.length ? W.map(row).join('') : `<p class="sm">Get watches and warnings for other places too: family, work, the lake house.</p>`) + `<div class="btns"><button class="btn" data-act="sset" data-t="loc">${W.length ? 'Edit places' : 'Add a place'}</button></div><p class="mute sm">Watches and warnings for these places notify you like your own (no tornado alarm or spoken alerts for them). Up to 5 places.</p>`, W.length ? `<span class="n">${W.length}</span>` : '', 's-places', W.length ? W.map(w => { const a = d[wkey(w)]; return `${esc(w.n)}: ${a ? a.length ? esc(a[0].ev) : 'clear' : '…'}`; }).join(' · ') : 'None yet');
}
let WRES = [];
function watchPanel() {
  const W = WATCH(), L = LX(), here = L && !W.some(w => sameSpot(w, { lat: L.lat, lon: L.lon }));
  const rec = (PREFS.recent || []).filter(r => !W.some(w => sameSpot(w, r)) && !(PREFS.place && sameSpot(r, PREFS.place) && !FOLLOW)).slice(0, 4);
  return spanel('Places you watch', sbody(`<p class="sm">Watches and warnings for these places notify you too. Your main location above still drives everything else.</p>
    ${W.length ? `<div class="wl">${W.map((w, i) => `<div class="plrow"><b>${esc(w.n)}</b><button class="chip" data-act="wdel" data-t="${i}">Remove</button></div>`).join('')}</div>` : ''}
    ${W.length < 5 ? `${here ? `<div class="btns"><button class="btn" data-act="where">Watch ${esc(LNF())}</button></div>` : ''}${rec.length ? `<p class="sgh">Recent</p><div class="recent">${rec.map((r, i) => `<button class="chip" data-act="wrec" data-t="${PREFS.recent.indexOf(r)}">+ ${esc(r.n)}${r.st ? ', ' + esc(r.st) : ''}</button>`).join('')}</div>` : ''}<p class="sgh">Add a place</p><input id="wsearch" type="search" autocomplete="off" placeholder="City or ZIP to watch"><div id="wres"></div>` : '<p class="mute sm">5 places is the most.</p>'}`), 'Checked about every 15 minutes in the background, and every 3 minutes on the Alerts tab. No tornado alarm, spoken alert or Storm mode for these places.');
}
function wresHTML(q) {
  if (!GZ) return '<p class="mute sm">Loading the city list…</p>';
  if (q.trim().length < 2) return '';
  WRES = gazFind(q);
  return WRES.length ? `<div class="cres">${WRES.map((r, i) => `<button data-act="wadd" data-t="${i}">${ico('ui-pin')}<span><b>${esc(r.n)}</b>${r.st ? ', ' + esc(r.st) : ''}</span></button>`).join('')}</div>` : '<p class="mute sm">No U.S. place by that name.</p>';
}
function watchAdd(r) {
  if (!r) return; const p = { n: r.n + (r.st && r.st !== STATE() ? ', ' + r.st : ''), lat: +r.lat, lon: +r.lon };
  if (WATCH().some(w => sameSpot(w, p)) || WATCH().length >= 5) return;
  PREFS.watch = [...WATCH(), p]; savePrefs(); watchSync(); ST.walerts.tried = 0; run(JOBS.find(j => j.k === 'walerts')); lastHTML = ''; render();
}

/* ---------- storm history: every checked day here, kept as a growing archive ---------- */
const HTY = ['tor', 'hail', 'sup', 'der', 'bow', 'line', 'mcs', 'multi', 'trop', 'bomb', 'low', 'bliz', 'snow', 'ice', 'sqll', 'wind', 'dust', 'fire', 'geo'];
const HTN = { tor: 'Tornado', hail: 'Hail', sup: 'Supercell', der: 'Derecho', bow: 'Bow echo', line: 'Squall line', mcs: 'Storm complex', multi: 'Severe storms', trop: 'Tropical remnants', bomb: 'Bomb cyclone', low: 'Strong storm system', bliz: 'Blizzard', snow: 'Snowstorm', ice: 'Ice storm', sqll: 'Snow squall', wind: 'Windstorm', dust: 'Dust storm', fire: 'Fire weather', geo: 'Geomagnetic storm', thun: 'Thunder' };
let HISTM = { k: '', v: null };
function histAll() {
  const L = lrn(), S = styS(), k = LRNK + '|' + (S.v || 0) + '|' + Object.keys(S.d).length;
  if (HISTM.k === k && HISTM.v) return HISTM.v;
  const H = L.hist || (L.hist = {}), today = dayKey(Date.now()); let ch = 0;
  for (const [day, x] of Object.entries(S.d)) {
    if (day >= today || (!x.g && !x.r && !x.ob)) continue;
    const o = styOut(x), g = x.g || {}, e = { y: STK.filter(t => o[t]).join(' '), tx: g.tx, tn: g.tn, p: g.p, s: g.s, gu: Math.max(g.gu || 0, (x.ob && x.ob.gu) || 0) || null, n: x.r ? x.r.n25 : null };
    const old = JSON.stringify(H[day]), nw = JSON.stringify(e); if (old !== nw) { H[day] = e; ch++; }
  }
  const ks = Object.keys(H).sort(); while (ks.length > 2200) delete H[ks.shift()];
  if (ch) lrnSave();
  HISTM = { k, v: H };
  return H;
}
function histYear() {
  const H = histAll(), y0 = dayKey(Date.now() - 365 * 864e5), days = Object.keys(H).filter(k => k >= y0).sort(), n = {};
  for (const k of days) for (const t of (H[k].y || '').split(' ').filter(Boolean)) n[t] = (n[t] || 0) + 1;
  const best = (f, cmp) => days.reduce((a, k) => { const v = f(H[k]); return v != null && (a == null || cmp(v, a[1])) ? [k, v] : a; }, null);
  return { H, days, n, hot: best(x => x.tx, (a, b) => a > b), cold: best(x => x.tn, (a, b) => a < b), wet: best(x => x.p, (a, b) => a > b), snow: best(x => x.s || null, (a, b) => a > b), gust: best(x => x.gu, (a, b) => a > b) };
}
const histTz = () => { try { if (!LX()) return ''; const Y = histYear(); if (!Y.days.length) return 'Builds from NOAA records as the past year loads'; const sv = ['tor', 'hail', 'multi', 'der', 'bow', 'line'].reduce((m, t) => Math.max(m, Y.n[t] || 0), 0); return `Past year: ${Y.n.thun || 0} thunder days${Y.n.tor ? `, ${Y.n.tor} tornado` : ''}${Y.n.hail ? `, ${Y.n.hail} hail` : ''}${Y.n.snow ? `, ${Y.n.snow} snow` : ''}${!Y.n.tor && !Y.n.hail && sv ? `, ${sv} severe` : ''} · ${Y.days.length} days on record`; } catch (e) { return ''; } };
function histDay(k, x) {
  const ty = (x.y || '').split(' ').filter(t => HTY.includes(t)), J = jour().filter(j => j.k === k);
  const bits = [x.tx != null ? `${dg(x.tx)} / ${dg(x.tn)}` : null, x.p >= 0.01 ? pin(x.p) + ' rain' : null, x.s >= 0.1 ? sin(x.s) + ' snow' : null, x.gu >= 40 ? 'gust ' + spU(x.gu) : null, x.n ? `${x.n} storm report${x.n > 1 ? 's' : ''} within 25 mi` : null].filter(Boolean);
  return `<div class="hday"><b>${esc(fMD.format(dayStart(k) + 12 * 36e5))}</b><span>${ty.map(t => `<i class="tag">${esc(HTN[t])}</i>`).join(' ')}${J.length ? ' 📝' : ''}</span><span class="mute">${esc(bits.join(' · '))}</span>${J.map(j => `<span class="sm">“${esc(short(j.tx, 120))}”</span>`).join('')}</div>`;
}
function secHist() {
  if (!LX()) return '';
  const Y = histYear(), H = Y.H, st = (PTI() || {}).sty;
  if (!Y.days.length) return card('Storm history', `<p class="sm">${esc(styBfLine())}</p>`, '', 's-hist');
  const tiles = ['thun', 'tor', 'hail', 'multi', 'line', 'der', 'mcs', 'snow', 'ice', 'bliz', 'wind', 'dust', 'fire', 'geo'].filter(t => t === 'thun' || Y.n[t]).map(t => kv(HTN[t] + ' days', Y.n[t] || 0)).join('');
  const ex = [Y.hot && kv('Hottest', `${dg(Y.hot[1])} <small class="mute">${md0(dayStart(Y.hot[0]))}</small>`), Y.cold && kv('Coldest', `${dg(Y.cold[1])} <small class="mute">${md0(dayStart(Y.cold[0]))}</small>`), Y.wet && kv('Wettest day', `${pin(Y.wet[1])} <small class="mute">${md0(dayStart(Y.wet[0]))}</small>`), Y.snow && kv('Most snow', `${sin(Y.snow[1])} <small class="mute">${md0(dayStart(Y.snow[0]))}</small>`), Y.gust && kv('Top gust', `${spU(Y.gust[1])} <small class="mute">${md0(dayStart(Y.gust[0]))}</small>`)].filter(Boolean).join('');
  const notable = Object.keys(H).sort().reverse().filter(k => (H[k].y || '').split(' ').some(t => HTY.includes(t)) || jour().some(j => j.k === k)), mons = {};
  notable.forEach(k => (mons[k.slice(0, 7)] = mons[k.slice(0, 7)] || []).push(k));
  const ml = Object.entries(mons).map(([m, ks]) => det('hm' + m, `<b>${esc(MONN[+m.slice(5) - 1])} ${m.slice(0, 4)}</b> <span class="mute sm">${ks.length} day${ks.length > 1 ? 's' : ''} · ${esc((() => { const all = new Set(ks.flatMap(k => (H[k].y || '').split(' '))); return HTY.filter(t => all.has(t)).map(t => HTN[t]).slice(0, 3).join(', ') || 'your notes'; })())}</span>`, ks.map(k => histDay(k, H[k])).join(''), 'hmon')).join('');
  SHR.hist = () => [`Storm history, ${LNF()}: past 12 months`, `Past 12 months at ${LNF()}: ` + ['thun', 'tor', 'hail', 'multi', 'snow', 'ice', 'wind'].filter(t => Y.n[t]).map(t => `${Y.n[t]} ${HTN[t].toLowerCase()} days`).join(', ') + '. From NOAA records, via Metroid Weather.'];
  return card('Storm history', `<p class="sm">Past 12 months at ${esc(LNF())}</p><div class="kv">${tiles}</div>${ex ? `<h3>Extremes</h3><div class="kv">${ex}</div>` : ''}<h3>Notable days</h3>${ml || '<p class="sm mute">No notable storms on record yet.</p>'}${datRows()}<p class="mute sm">From NOAA daily records at ${esc(st ? st.name : 'the climate station')}, SPC storm reports within 25 miles and NWS hourly reports: the same checks the storm types card learns from. Every checked day is kept, so this grows into a longer archive over time.</p>`, shareBtn('hist', 'Share storm history'), 's-hist', histTz());
}

/* ---------- weather journal: your own notes, stamped with the weather ---------- */
let JDRAFT = '', JDEL = null, JFOCUS = false;
const jour = () => store.get('jour') || [];
const jourTz = () => { const J = jour(); return J.length ? `${J.length} note${J.length > 1 ? 's' : ''} · latest ${fMD.format(J[0].t)}` : 'Write down what the weather did: hail, the first snow, a big storm'; };
function jourWx() {
  const o = stationObs().find(x => val(x.temperature) != null);
  return { T: o ? c2f(val(o.temperature)) : null, sky: o ? o.textDescription || '' : '', loc: LNF() };
}
function secJour() {
  const J = jour(), H = LX() ? histAll() : {};
  const ent = j => { const h = H[j.k], ty = h ? (h.y || '').split(' ').filter(t => HTY.includes(t)) : [];
    return `<div class="jent"><div class="jh"><b>${esc(fMD.format(j.t))} · ${esc(tm(j.t))}</b><span class="mute sm">${esc(j.w.loc || '')}${j.w.T != null ? ` · ${dg(j.w.T)}${j.w.sky ? ' ' + esc(lc1(j.w.sky)) : ''}` : ''}</span></div><p>${esc(j.tx).replace(/\n/g, '<br>')}</p>${h ? `<p class="mute sm">That day: ${esc([h.tx != null ? `${dg(h.tx)} / ${dg(h.tn)}` : '', h.p >= 0.01 ? pin(h.p) + ' rain' : '', h.s >= 0.1 ? sin(h.s) + ' snow' : '', ...ty.map(t => HTN[t])].filter(Boolean).join(' · '))}</p>` : ''}<div class="btns jb"><button class="chip" data-act="jshare" data-t="${j.id}">Share</button><button class="chip" data-act="jdel" data-t="${j.id}">${JDEL === j.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`; };
  return card('Weather journal', `<textarea id="jtext" rows="3" maxlength="1000" placeholder="What did the weather do? Hail on the car, the first snow, a wild sunset…">${esc(JDRAFT)}</textarea><div class="btns"><button class="btn" data-act="jsave">Save note</button>${J.length ? '<button class="btn" data-act="jall">Share all</button>' : ''}</div><p class="mute sm">Each note is stamped with the time, place and conditions. Once NOAA's records for that day are in, the day's high, low, rain and any storms are added. Notes stay on this phone.</p>${J.slice(0, 15).map(ent).join('')}${J.length > 15 ? det('jold', `${J.length - 15} older note${J.length > 16 ? 's' : ''}`, J.slice(15).map(ent).join('')) : ''}`, J.length ? `<span class="n">${J.length}</span>` : '', 's-jour', null);
}
function jourAct(a, b) {
  if (/^j(save|del)$/.test(a)) { const ta = $('#jtext'); if (ta) { JDRAFT = ta.value; ta.blur(); } }
  if (a === 'jsave') { const tx = (($('#jtext') || {}).value || JDRAFT).trim(); if (!tx) return true; const now = Date.now(), J = jour(); J.unshift({ id: now.toString(36), t: now, k: dayKey(now), tx, w: jourWx() }); store.set('jour', J.slice(0, 500)); JDRAFT = ''; HISTM.k = ''; toast('Saved to your journal'); lastHTML = ''; render(); return true; }
  if (a === 'jdel') { const id = b.dataset.t; if (JDEL === id) { store.set('jour', jour().filter(j => j.id !== id)); JDEL = null; } else JDEL = id; lastHTML = ''; render(); return true; }
  if (a === 'jshare') { const j = jour().find(x => x.id === b.dataset.t); if (j) shareTxt('Weather journal', `${fMD.format(j.t)}, ${tm(j.t)} · ${j.w.loc}${j.w.T != null ? ` · ${dg(j.w.T)} ${j.w.sky || ''}` : ''}\n${j.tx}`); return true; }
  if (a === 'jall') { shareTxt('Weather journal', jour().map(j => `${fMD.format(j.t)} ${new Date(j.t).getFullYear()}, ${tm(j.t)} · ${j.w.loc}${j.w.T != null ? ` · ${dg(j.w.T)} ${j.w.sky || ''}` : ''}\n${j.tx}`).join('\n\n')); return true; }
  if (a === 'jnote') { GOPEN['g-jour'] = true; store.set('grp', GOPEN); JFOCUS = true; JUMPTO = 'g-jour'; go('more'); return true; }
  return false;
}

/* ====================== 4.6: rain totals, damage surveys, rivers, HeatRisk, frostbite ====================== */
/* Rain totals at your spot from NOAA MRMS (radar and gauges). The last hour is small; 24 and 72 hours are big files, so they wait for Wi-Fi or a tap. */
let QPEREQ = false;
const QPEF = { h1: 'MultiSensor_QPE_01H_Pass2', h24: 'MultiSensor_QPE_24H_Pass2', h72: 'MultiSensor_QPE_72H_Pass2' };
function wetRecently() {
  try { const H = LX() ? histAll() : {}; for (let i = 0; i <= 3; i++) { const x = H[dayKey(Date.now() - i * 864e5)]; if (x && x.p >= 0.05) return true; } } catch (e) {}
  const o = stationObs()[0]; return !!(o && /rain|drizzle|storm|shower/i.test(o.textDescription || ''));
}
function qpeWanted() { if (QPEREQ) return true; if (freshFor('qpe', 55 * 6e4)) return false; return wetRecently(); }
async function jQPE() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const big = QPEREQ || nat('metered') !== true, out = { loc: locKey(), big }, prev = ST.qpe.d && ST.qpe.d.loc === locKey() ? ST.qpe.d : {};
  QPEREQ = false;
  for (const k of big ? ['h1', 'h24', 'h72'] : ['h1']) {
    const r = await meshAt(await getB(`https://mrms.ncep.noaa.gov/2D/${QPEF[k]}/MRMS_${QPEF[k]}.latest.grib2.gz`), L.lat, L.lon, 1.5);
    out[k] = r.here; out[k + 't'] = r.ref;
  }
  if (!big) for (const k of ['h24', 'h72']) if (prev[k] != null) { out[k] = prev[k]; out[k + 't'] = prev[k + 't']; }
  return out;
}
/* 5.0: NOAA MRMS FLASH. Rain vs flash flood guidance (100% means enough rain to start flooding small streams) and the CREST runoff
   model (unit streamflow; about 2 m³/s per km² is where flash flooding tends to begin, 6 where it turns significant). */
function flashRows() {
  const f = FLD(); if (!f || f.rr == null) return '';
  const rr = f.rrB ? Math.round(f.rrB.in) : Math.round(f.rr || 0), us = f.usB ? f.usB.in : f.us;
  const lv = rr >= 100 || (us || 0) >= 6 ? 3 : rr >= 75 || (us || 0) >= 2 ? 2 : rr >= 40 ? 1 : 0;
  return `<h3>Flash flood check (NOAA FLASH)</h3><div class="kv">${kv('Rain vs flood guidance', rr ? `<span class="c${lv}">${rr}%</span>${f.rrB ? ` <span class="mute sm">${f.rrB.d} mi ${f.rrB.dir}</span>` : ''}` : 'None')}${us != null ? kv('Runoff (CREST)', `<span class="c${(us || 0) >= 6 ? 3 : (us || 0) >= 2 ? 2 : 0}">${(us || 0).toFixed(1)} m³/s/km²</span>`) : ''}</div>
    <p class="mute sm">${lv >= 3 ? 'Flash flooding is likely in the worst spots within 10 miles. ' : lv === 2 ? 'Getting close to flooding in low spots. ' : ''}Highest within 10 miles${f.rt ? `, as of ${esc(tm(f.rt))}` : ''}. Rain vs flood guidance compares radar rain with how much it takes to flood small streams (100% = enough).</p>`;
}
function qpeRows() {
  const s = ST.qpe, q = s.d && s.d.loc === locKey() ? s.d : null;
  const v = (k, n) => q && q[k] != null ? kv(n, pin(q[k])) : '';
  return `<h3>Radar rain totals here</h3>${q ? `<div class="kv">${v('h1', 'Last hour')}${v('h24', 'Last 24 hours')}${v('h72', 'Last 3 days')}</div><p class="mute sm">NOAA MRMS radar estimates corrected with rain gauges, at your spot${q.h1t ? `, to ${esc(dt(q.h1t))}` : ''}.${q.big ? '' : ' The 24-hour and 3-day totals download on Wi-Fi or when you tap the button.'}</p>` : `<p class="sm mute">${s.busy ? 'Reading NOAA\'s radar rain map…' : s.err ? `Couldn't read the rain map (${esc(s.err)}).` : 'Checks itself after rain. The 24-hour and 3-day maps are 3 to 6 MB.'}</p>`}<div class="btns"><button class="btn" data-act="qpenow"${s.busy ? ' disabled' : ''}>Get rain totals now</button></div>`;
}

/* NWS damage surveys (the Damage Assessment Toolkit): tornado paths within 25 miles in the last 2 years. */
async function jDAT() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const since = ymd(Date.now() - 730 * 864e5);
  const j = await getJ('https://services.dat.noaa.gov/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/FeatureServer/1/query?' + new URLSearchParams({ geometry: `${L.lon},${L.lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', distance: '25', units: 'esriSRUnit_StatuteMile', where: `stormdate >= DATE '${since}'`, outFields: 'stormdate,efscale,length,width,maxwind,injuries,fatalities,wfo,startlat,startlon,endlat,endlon,event_id', returnGeometry: 'false', orderByFields: 'stormdate DESC', resultRecordCount: '30', f: 'json' }));
  if (j && j.error) throw new Error(j.error.message || 'survey service error');
  const seen = new Set();
  return { loc: locKey(), t: ((j && j.features) || []).map(f => f.attributes || {}).filter(a => a.stormdate && /^EF/.test(a.efscale || '')).map(a => {
    const la = (a.startlat + a.endlat) / 2, lo = (a.startlon + a.endlon) / 2;
    return { d: a.stormdate, ef: a.efscale, len: a.length, w: a.width, mw: a.maxwind, inj: a.injuries, fat: a.fatalities, n: a.event_id || '', mi: isFinite(la) ? Math.round(miles(L.lat, L.lon, la, lo)) : null };
  }).filter(x => { const k = x.d + x.n; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
function datRows() {
  const s = ST.dat, d = s.d && s.d.loc === locKey() ? s.d.t : null; if (!d) return s.err ? `<p class="mute sm">NWS damage surveys: ${esc(s.err)}</p>` : '';
  return `<h3>NWS tornado damage surveys within 25 miles</h3>${d.length ? `<ul class="b sm">${d.slice(0, 8).map(x => `<li><b>${esc(x.ef)}</b> ${esc(md0(x.d - 12 * 36e5) + ', ' + new Date(x.d).getUTCFullYear())}${x.n ? ` · ${esc(String(x.n).replace(/^\d{6}\s*/, ''))}` : ''}${x.len ? ` · ${fx(x.len, 1)} mi long` : ''}${x.w ? `, ${Math.round(x.w)} yd wide` : ''}${x.mw ? ` · peak ${spU(x.mw)}` : ''}${x.mi != null ? ` · ${x.mi} mi away` : ''}${x.fat ? ` · ${x.fat} killed` : ''}${x.inj ? ` · ${x.inj} hurt` : ''}</li>`).join('')}</ul>` : '<p class="sm mute">No surveyed tornadoes within 25 miles in the last 2 years.</p>'}<p class="mute sm">Paths and EF ratings from NWS storm surveys (preliminary until final). <a href="https://apps.dat.noaa.gov/stormdamage/damageviewer/">Open the NWS damage viewer ↗</a></p>`;
}

/* Rivers and lakes near you: NOAA's National Water Prediction Service gauges within about 30 miles. */
const FLC = { no_flooding: [0, 'Normal'], action: [1, 'Action stage'], minor: [2, 'Minor flooding'], moderate: [3, 'Moderate flooding'], major: [4, 'Major flooding'] };
async function jRivers() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const dy = 0.45, dx = 0.45 / Math.cos(L.lat * Math.PI / 180);
  const j = await getJ(`https://api.water.noaa.gov/nwps/v1/gauges?bbox.xmin=${(L.lon - dx).toFixed(3)}&bbox.ymin=${(L.lat - dy).toFixed(3)}&bbox.xmax=${(L.lon + dx).toFixed(3)}&bbox.ymax=${(L.lat + dy).toFixed(3)}&srid=EPSG_4326`);
  return { loc: locKey(), g: ((j && j.gauges) || []).map(g => { const o = (g.status || {}).observed || {}, f = (g.status || {}).forecast || {};
    return { id: g.lid, n: g.name, mi: Math.round(miles(L.lat, L.lon, g.latitude, g.longitude)), v: o.primary > -900 ? o.primary : null, u: o.primaryUnit || '', c: o.floodCategory || '', t: Date.parse(o.validTime) || null, fc: f.floodCategory || '', fv: f.primary > -900 ? f.primary : null, ft: Date.parse(f.validTime) || null };
  }).filter(g => g.v != null).sort((a, b) => (FLC[b.c] ? FLC[b.c][0] : -1) - (FLC[a.c] ? FLC[a.c][0] : -1) || a.mi - b.mi) };
}
function secRivers() {
  const s = ST.rivers, d = s.d && s.d.loc === locKey() ? s.d.g : null;
  if (!d) return card('Rivers and lakes near you', stat('rivers'), '', 's-rivers');
  const worst = d.reduce((m, g) => Math.max(m, FLC[g.c] ? FLC[g.c][0] : 0), 0), lvl = worst >= 3 ? 3 : worst === 2 ? 2 : worst === 1 ? 1 : 0;
  const row = g => { const c = FLC[g.c], fc = FLC[g.fc]; return `<li><b>${esc(g.n)}</b> · ${fx(g.v, 1)} ${esc(g.u)}${c ? ` · <span class="c${Math.min(4, c[0])}">${esc(c[1])}</span>` : ''}${fc && fc[0] > (c ? c[0] : 0) ? ` · forecast <span class="c${Math.min(4, fc[0])}">${esc(fc[1].toLowerCase())}</span>` : ''} <span class="mute">${g.mi} mi</span> <a href="https://water.noaa.gov/gauges/${encodeURIComponent(g.id)}">↗</a></li>`; };
  return card('Rivers and lakes near you', d.length ? `<ul class="b sm">${d.slice(0, 6).map(row).join('')}</ul><p class="mute sm">NOAA National Water Prediction Service gauges within about 30 miles. Stages are in feet (lake gauges may show elevation above sea level).</p>` : '<p class="sm">No river or lake gauges within about 30 miles.</p>', pillUp(lvl), 's-rivers', d.length ? `${worst ? esc(FLC[d[0].c][1]) + ' at ' + esc(d[0].n) : `${d.length} gauges, none flooding`}` : 'No gauges nearby');
}

/* NWS HeatRisk (0 to 4) for the next 7 days, May through September or when highs reach the upper 80s. */
const HRN = ['Little to none', 'Minor', 'Moderate', 'Major', 'Extreme'], HRC = ['green', 'yellow', 'orange', 'red', 'magenta'];
function heatWanted() { const m = +ymd(Date.now()).slice(5, 7); if (m >= 5 && m <= 9) return true; const ps = (ST.fcst.d && ST.fcst.d.properties.periods) || []; return ps.some(p => p.isDaytime && p.temperature >= 88); }
async function jHeat() {
  const L = LX(); if (!L) throw new Error('no location yet');
  const j = await getJ('https://mapservices.weather.noaa.gov/experimental/rest/services/NWS_HeatRisk/ImageServer/identify?' + new URLSearchParams({ geometry: JSON.stringify({ x: L.lon, y: L.lat, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPoint', returnGeometry: 'false', returnCatalogItems: 'true', returnPixelValues: 'true', f: 'json' }));
  const items = ((j && j.catalogItems && j.catalogItems.features) || []).map(f => f.attributes || {}), vals = (j && j.properties && j.properties.Values) || [];
  return { loc: locKey(), d: items.map((a, i) => ({ t: a.idp_validtime, v: Math.round(+vals[i]) })).filter(x => x.t && isFinite(x.v) && x.v >= 0 && x.v <= 4).sort((a, b) => a.t - b.t) };
}
function heatPeak() { const s = ST.heatrisk, d = s.d && s.d.loc === locKey() ? s.d.d : null; if (!d) return null; const n = Date.now(), up = d.filter(x => x.t > n - 864e5 && x.t < n + 3 * 864e5); return up.length ? up.reduce((m, x) => x.v > m.v ? x : m) : null; }

/* Frostbite and heat danger from the latest report here. */
function bodyRisk() {
  const o = stationObs().find(x => val(x.temperature) != null); if (!o) return null;
  const wc = val(o.windChill) != null ? c2f(val(o.windChill)) : null, hi = val(o.heatIndex) != null ? c2f(val(o.heatIndex)) : null;
  if (wc != null && wc <= -18) return { cl: 'c3', t: `Frostbite in ${wc <= -48 ? 5 : wc <= -33 ? 10 : 30} min · wind chill ${dg(wc)}` };
  if (hi != null && hi >= 103) return { cl: hi >= 125 ? 'c4' : 'c3', t: `${hi >= 125 ? 'Extreme heat danger' : 'Heat danger'} · feels like ${dg(hi)}` };
  return null;
}

/* ---------- 4.7: the Weatherman report. The next 5 days from every feed (NWS forecast and grid, SPC storm and fire
   outlooks, WPC flood and winter outlooks, HeatRisk, air quality, pollen, rivers, radar rain totals, the sky calendar
   and the app's own storm learning), told in plain, silly words and ready to text. Jokes stay put until "New jokes". ---------- */
let WXSEED = 0;
const wxHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const wxPick = (a, k) => a[wxHash(k + '|' + WXSEED) % a.length];
const WXJ = {
  svr4: ['Big storm day. Know where your shelter is and keep alerts loud.', 'This one is serious: have a shelter plan and check the sky often.'],
  svr3: ['Strong storms likely. Charge your phone, know your safe spot, keep alerts on.', 'Storms could get nasty. Not a day to ignore the warnings.'],
  svr2: ['Storms could get rowdy. Keep your phone charged and the trampoline tied down.', 'Mother Nature is bringing the drum section. Stay weather-aware.', 'A few storms could get feisty. Keep an eye on the sky (and the app).'],
  svr1: ['A storm or two could get a little spicy. Maybe some hail, maybe a gusty one.', 'Mostly bark, maybe a little bite: one strong storm is possible.'],
  ts: ['A few rumbles of thunder. Dogs will have opinions.', 'Thunder possible, so maybe skip the golf.', 'Some thunder in the mix. When thunder roars, go indoors.'],
  flood: ["Heavy rain could flood roads. Turn around, don't drown.", 'Rain by the bucketful. Low spots and creeks could flood.'],
  wintry: ['A few snowflakes could crash the party. No need to panic-buy bread yet.', "Rain or snow? Mother Nature can't decide.", 'A little wintry mischief possible. Watch for slick spots.'],
  ice: ['Ice possible. Roads turn into hockey rinks, so go slow or stay home.', 'Freezing rain could glaze everything. Walk like a penguin.'],
  snow: ['Snow! The bread and milk aisles should brace themselves.', 'Snowman-building conditions unlocked. Drive slow.', 'Flakes are flying. Find your gloves.'],
  heat: ['Feels like {fl}. Hot enough to bake cookies on the dashboard. Hydrate!', 'Dangerous heat. Water, shade and AC are your best friends.'],
  hot: ['Toasty! Sunscreen and a water bottle, please.', 'Hot one. The pool is calling.'],
  cold: ['Feels like {fl}. That is "why did I go outside" cold.', 'Bitter wind chill. Layers on layers on layers.'],
  hardfrz: ['Hard freeze: bring in pets and plants, and drip the faucets.', 'Deep freeze. Cover the pipes and check on the pets.'],
  wind: ['Gusts to {g}. Hold onto your hat (and your trash cans).', 'Windy! Bad hair day guaranteed.', 'Breezy enough to fly a kite, or lose one.'],
  fire: ["Fire danger is up. Don't burn anything, seriously.", 'Dry and breezy, which grass fires love. No burning today.'],
  rain: ['Grab the umbrella. Your hair will thank you.', 'Good day to be a duck.', 'Wet one. Puddle-jumping boots recommended.'],
  showers: ['A stray shower or two. Nothing to cancel plans over.', 'Maybe a sprinkle. Keep an umbrella in the car.'],
  air: ['Air quality is iffy. Easy on the outdoor workouts.', 'Hazy air. Sensitive lungs, take it easy.'],
  fog: ['Foggy at times. Headlights on, ninja mode off.', "Fog rolling in. Drive like you can't see, because you can't."],
  nice: ["Chef's kiss. Windows-down kind of day.", 'Gorgeous. Go touch some grass.', 'Picture-perfect. Even the weatherman is jealous.'],
  sunny: ['Plenty of sunshine. Sunglasses on.', 'Sunny and bright. Vitamin D is on the house.'],
  cloudy: ["Gray and blah, like a Monday that won't end.", 'Clouds hogging the sky. Cozy-sweater vibes.'],
  chilly: ['Chilly! Jacket weather.', 'Hoodie and hot cocoa kind of day.'],
  mild: ['Pretty decent. No complaints from the weatherman.', 'Nothing wild. A solid, ordinary day.'],
  /* tonight-only versions, for when the day is already over */
  sunnyN: ['Clear skies. Good night for stargazing.', 'Clear and quiet. The stars are out.'],
  cloudyN: ['Cloudy and quiet. Nothing to see up there.', 'Gray blanket overhead. Sleep tight.'],
  chillyN: ['Chilly night. Extra blanket time.', 'Cool night. Perfect sleeping weather.'],
  hotN: ['Warm night. Fan on high.', 'Sticky night. The AC earns its keep.'],
  mildN: ['Quiet night. Sweet dreams.', 'Nothing exciting overnight. Rest easy.'],
};
const WXE = { wintry: '🌨️', svr4: '⛈️', svr3: '⛈️', svr2: '⛈️', svr1: '🌩️', ts: '🌩️', flood: '🌊', ice: '🧊', snow: '❄️', heat: '🥵', hot: '☀️', cold: '🥶', hardfrz: '🥶', wind: '💨', fire: '🔥', rain: '🌧️', showers: '🌦️', air: '😷', fog: '🌫️', nice: '😎', sunny: '☀️', cloudy: '☁️', chilly: '🧥', mild: '🙂' };
/* How much a day deserves a heads-up, and what to call it in the summary line */
const WXSEV = { svr4: 4, svr3: 3, svr2: 2, ice: 3, heat: 3, flood: 2, snow: 2, cold: 2, hardfrz: 2, svr1: 1, wintry: 1, wind: 1, fire: 1, air: 1 };
const WXN = { wintry: 'wintry weather chance', svr4: 'big storms', svr3: 'strong storms', svr2: 'storms', svr1: 'strong storm chance', flood: 'flooding', ice: 'ice', snow: 'snow', heat: 'heat', cold: 'wind chill', hardfrz: 'hard freeze', wind: 'wind', fire: 'fire danger', air: 'hazy air' };
const wxSpcLv = s => !s ? 0 : s.cat ? Math.max(0, CATS.indexOf(s.cat)) : s.any >= 30 ? 3 : s.any >= 15 ? 2 : 0;
const wxDif = f => isC() ? Math.round(f * 5 / 9) : Math.round(f);
function wxDays(D) {
  const pr = ST.fcst.d && ST.fcst.d.properties; if (!pr) return null;
  const ps = pr.periods || [], G = ST.grid.d || {}, now = Date.now(), a0 = dayStart(dayKey(now)), mine = s => s.d && s.d.loc === locKey() ? s.d : null;
  let P = null, O5 = null; try { P = predict(); O5 = outlook5(); } catch (e) {}
  const ero = {}; (ST.ero.d || []).forEach(e => { const m = e && /(\d\d)\/(\d\d)\/(\d\d)/.exec(e.valid || ''); if (m && e.cat) ero[`20${m[3]}-${m[1]}-${m[2]}`] = e.cat; });
  const w = mine(ST.wint), fire = ST.fire.d, hr = (mine(ST.heatrisk) || {}).d || [], aq = mine(ST.aqf);
  const fz = (() => { try { return frzNext(D); } catch (e) { return null; } })(), fz1 = fz && /^First freeze/.test(fz) ? D.hp.find(h => h.t > now - 36e5 && h.T <= 32) : null;
  const out = [], used = new Set();
  for (let i = 0; i < 5; i++) {
    const k = dayKey(a0 + i * 864e5 + 12 * 36e5), a = dayStart(k), b = dayStart(dayKey(a + 36 * 36e5)), s0 = Math.max(a, now);
    const dp = ps.find(p => p.isDaytime && Date.parse(p.endTime) > now && dayKey(Date.parse(p.startTime)) === k);
    const np = ps.filter(p => !p.isDaytime && dayKey(Date.parse(p.startTime)) === k).pop();
    if (!dp && !np) continue;
    const w0 = Math.max(now, Date.parse((dp || np).startTime)), w1 = np ? Date.parse(np.endTime) : Date.parse(dp.endTime) + 12 * 36e5;
    const HW = D.hp.filter(h => h.t >= w0 - 36e5 && h.t < w1), hpk = HW.reduce((m, h) => !m || h.pop > m.pop ? h : m, null);
    const hi = dp ? dp.temperature : null, lo = np ? np.temperature : null, sf = (dp || np).shortForecast || '', pop = Math.max(popOf(dp), popOf(np), hpk ? hpk.pop : 0);
    const wtx = [...HW.filter(h => h.pop >= 10).map(h => h.sf), dp && dp.shortForecast, np && np.shortForecast].filter(x => x && /snow|sleet|freezing|ice/i.test(x));
    let wintry = wtx.length > 0, kind = wtx.some(x => /rain/i.test(x)) && wtx.some(x => /snow/i.test(x)) ? 'rain or snow' : wtx.some(x => /sleet|freezing|ice/i.test(x)) ? 'wintry mix' : 'snow';
    /* 5.0: the NOAA blend's precipitation-type odds catch ice and snow the forecast wording can miss */
    const nbw = nbmWin(w0, w1), nbIce = nbw && nbw.pop >= 20 && (nbw.pz >= 30 || nbw.pp >= 30);
    if (nbw && nbw.pop >= 20 && (nbIce || nbw.ps >= 40)) { wintry = true; if (!wtx.length) kind = nbw.pz >= Math.max(nbw.pp, nbw.ps) ? 'freezing rain' : nbw.pp >= nbw.ps ? 'sleet' : nbw.pr >= 30 ? 'rain or snow' : 'snow'; }
    const nite = dp && hpk && hpk.pop >= 10 && (lhr(hpk.t) >= 18 || lhr(hpk.t) < 6) ? ', mainly at night' : '';
    const H = D.hp.filter(h => h.t >= s0 - 36e5 && h.t < b + 9 * 36e5), tmin = Math.min(lo ?? 99, ...H.map(h => h.T));
    const amt = sr => sr ? sumWin(sr, w0, w1) : 0, rain = amt(G.qpf), snow = amt(G.snow), ice = amt(G.ice);
    const gust = G.gust ? maxWin(G.gust, w0, w1) : 0, thun = G.thunder ? maxWin(G.thunder, w0, w1) : 0;
    const app = (G.app || []).filter(x => x.v != null && x.t + x.h * 36e5 > w0 && x.t < w1).map(x => x.v), flMin = app.length ? Math.min(...app) : null, flMax = app.length ? Math.max(...app) : null;
    let spc = null; for (const h of [12, 15, 18, 21, 24, 27]) { const s = spcFor(a + h * 36e5); if (s && (!spc || wxSpcLv(s) > wxSpcLv(spc) || (wxSpcLv(s) === wxSpcLv(spc) && s.any > spc.any))) spc = s; }
    const o5 = O5 ? O5.find(o => o.k === k) : null, ph = P ? P.hrs.filter(h => h.t >= w0 - 36e5 && h.t < w1) : [], plv = o5 ? o5.lv : ph.length ? Math.max(...ph.map(h => h.lv)) : 0;
    const sl = wxSpcLv(spc), pm = plv >= 4 ? 3 : plv >= 3 ? 2 : plv >= 2 ? 1 : 0, sev = Math.max(Math.min(4, sl), pm);
    const eroC = ero[k] || null, eroL = eroC ? EROL[eroC] || 0 : 0;
    const ws = w && i < 3 ? w.wssi.find(x => +x.day === i + 1) : null, wsL = ws ? WSSIL[String(ws.impact).toUpperCase()] || 0 : 0;
    const fc = (i === 0 ? fire && fire.d1 : i === 1 ? fire && fire.d2 : null) || [], fireC = ['EXTM', 'CRIT', 'SDRT', 'ELEV', 'IDRT'].find(x => fc.includes(x)) || null;
    const hv = hr.filter(x => dayKey(x.t) === k).reduce((m, x) => Math.max(m, x.v), -1);
    let aqi = -1; if (aq) { const pm25 = (aq.pm || []).filter(x => x[0] >= a && x[0] < b).map(x => x[1]), oz = (aq.oz || []).filter(x => x[0] >= a && x[0] < b).map(x => x[1]); aqi = Math.max(pm25.length ? aqiOf('pm', pm25.reduce((s, v) => s + v, 0) / pm25.length) ?? -1 : -1, oz.length ? aqiOf('oz', Math.max(...oz)) ?? -1 : -1); }
    const cloudy = /cloudy|overcast/i.test(sf) && !/partly cloudy/i.test(sf), T = hi ?? lo;
    const c = sev >= 4 ? 'svr4' : sev === 3 ? 'svr3' : sev === 2 ? 'svr2' : eroL >= 2 ? 'flood' : ice >= 0.05 ? 'ice' : snow >= 0.5 || wsL >= 2 ? 'snow'
      : hv >= 3 || flMax >= 105 ? 'heat' : flMin != null && flMin <= 0 ? 'cold' : wintry && pop >= 10 ? 'wintry' : tmin <= 20 ? 'hardfrz' : sev === 1 ? 'svr1' : fireC ? 'fire' : gust >= 35 ? 'wind'
      : thun >= 30 || (spc && spc.cat === 'TSTM' && pop >= 30) ? 'ts' : pop >= 60 || rain >= 0.25 ? 'rain' : pop >= 30 ? 'showers' : aqi >= 101 ? 'air' : /fog/i.test(sf) ? 'fog'
      : T >= 95 ? 'hot' : hi != null && hi >= 65 && hi <= 85 && pop < 20 && gust < 25 && !cloudy ? 'nice' : T < 50 ? 'chilly' : /sunny|clear/i.test(sf) ? 'sunny' : cloudy ? 'cloudy' : 'mild';
    const facts = [];
    if (sl >= 1) facts.push(spc.cat ? `storm risk ${sl} of 5` : `${spc.any}% severe area`);
    if (pm > Math.min(sl, 3)) facts.push(`my model: ${PLVN[plv].toLowerCase()}`);
    if (eroL) facts.push(`flood risk ${eroC.toLowerCase()}`);
    if (rain >= 0.05) { facts.push(`${pin(rain)} rain`); if (wintry && snow < 0.1 && ice < 0.01) facts.push(`${kind} possible`); } else if (pop >= 10) facts.push(wintry ? `${pop}% chance of ${kind}${nite}` : `${pop}% rain chance${nite}`);
    if (snow >= 0.1) facts.push(`${sin(snow)} snow`);
    if (ice >= 0.01) facts.push(`${pin(ice)} ice`);
    if (nbIce) facts.push(`${Math.max(nbw.pz, nbw.pp)}% odds it falls as ${nbw.pz >= nbw.pp ? 'freezing rain' : 'sleet'} (NOAA blend)`);
    if (wsL >= 2) facts.push(`winter impact ${String(ws.impact).toLowerCase()}`);
    if (gust >= 30) facts.push(`gusts ${sp(gust)} ${wu()}`);
    if (hv >= 2) facts.push(`HeatRisk ${HRN[hv].toLowerCase()}`);
    if (flMin != null && flMin <= 20 && lo != null && flMin <= lo - 5) facts.push(`feels like ${dg(flMin)}`); else if (flMax != null && flMax >= 95 && hi != null && flMax >= hi + 3) facts.push(`feels like ${dg(flMax)}`);
    if (fz1 && fz1.t >= a && fz1.t < b + 9 * 36e5) facts.push('first freeze of the season');
    if (fireC) facts.push(`fire danger ${FIREN[fireC].toLowerCase()}`);
    if (aqi >= 101) facts.push(`air ${AQN(aqi)[1].toLowerCase()}`);
    const name = i === 0 ? (dp ? 'Today' : 'Tonight') : fD.format(a + 12 * 36e5);
    const temps = hi != null && lo != null ? `${dg(hi)}/${dg(lo)}` : hi != null ? `high ${dg(hi)}` : `low ${dg(lo)}`;
    const J = (!dp && WXJ[c + 'N']) || WXJ[c], j0 = wxHash(k + c + '|' + WXSEED) % J.length;
    let jk = J[j0]; for (let n = 1; n < J.length && used.has(jk); n++) jk = J[(j0 + n) % J.length]; used.add(jk);
    const joke = jk.replace('{fl}', dg(c === 'heat' ? flMax : flMin)).replace('{g}', `${sp(gust)} ${wu()}`);
    const score = 100 - pop * 0.5 - sev * 15 - Math.abs((T ?? 72) - 72) * 1.2 - Math.max(0, gust - 20) * 1.5 - (snow + ice) * 20 - (aqi >= 101 ? 15 : 0) - (fireC ? 5 : 0) - (cloudy ? 8 : 0) - (c === 'fog' ? 5 : 0);
    out.push({ k, a, b, i, name, nn: i === 0 ? 'Tonight' : name + ' night', full: i === 0 ? (dp ? 'today' : 'tonight') : F({ weekday: 'long' }).format(a + 12 * 36e5), dp: !!dp, hi, lo, temps, c, e: WXE[c], joke, facts, score, rain, snow, ice, gust, pop, wintry, kind, nite, sl, tmin, flMin, flMax, hv, eroC, eroL, fireC, aqi, spc, sev, line: `${WXE[c]} ${name}: ${temps}. ${joke}${facts.length ? ` (${facts.slice(0, 3).join(', ')})` : ''}` });
  }
  return { days: out, P };
}
function wxBrain(R) {
  const P = R.P, W = P ? P.W : null, n = W && W.st ? W.st.days : 0, by = n ? ` (learned from ${n} days here)` : '';
  let s;
  if (P && P.top >= 1) { const ta = P.hrs[P.a].t + (P.sh || 0), tb = P.hrs[P.b].t + 36e5 + (P.sh || 0), w = P.a === 0 && Date.now() - ta < 36e5 && P.b - P.a < 1 ? 'right now' : ymd(ta) === ymd(tb - 1) ? `${dayWord(ta)}, ${fHM(ta)} to ${fHM(tb)}` : `from ${dayWord(ta)} ${fHM(ta)} to ${dayWord(tb)} ${fHM(tb)}`; s = `🧠 My storm brain${by}: ${PLVN[P.top].toLowerCase()} ${w}.`; }
  else if (P) s = `🧠 My storm brain${by} sees nothing stormy in the next 48 hours.`;
  else return '';
  const d = R.days.find(x => x.spc && x.spc.cat && x.spc.cat !== 'TSTM' && x.spc.day <= 2);
  let O5 = null; try { O5 = outlook5(); } catch (e) {}
  const far = (O5 || []).filter(o => o.i >= 2 && o.lv >= 1);
  if (far.length) s += ` Further out: ${far.map(o => `${fD.format(dayStart(o.k) + 12 * 36e5)} ${PLVN[o.lv].toLowerCase()} (${pct(o.Pt)} thunder${o.Sv >= 0.03 ? `, ${pct(o.Sv)} severe` : ''})`).join('; ')}.`;
  if (d) { const i = Math.min(3, CATS.indexOf(d.spc.cat)), r = lrnTrack()[i]; if (r && r.n >= 5) s += ` On past ${TRKN[i].toLowerCase()} risk days here, severe storms actually showed up within 25 mi ${r.hit} of ${r.n} times.`; }
  /* 5.0: days like today, and how the NWS temperatures have been leaning lately */
  if (P && P.top >= 1) { const a = analogs(dayKey(P.hrs[P.a].t)); if (a) s += ` On ${a.n} similar days here, ${a.ts} had thunder and ${a.sev} had severe storms.`; }
  const tf = W && W.TF; if (tf && tf.n.hi.n >= 7 && Math.abs(tf.n.hi.bias) >= 2) s += ` Heads-up: lately the NWS high has run about ${Math.round(Math.abs(tf.n.hi.bias) * (isC() ? 5 / 9 : 1))}° ${tf.n.hi.bias > 0 ? 'too warm' : 'too cool'} here (checked against NOAA's RTMA).`;
  return s;
}
function wxExtras(D, R) {
  const X = [], U = [], now = Date.now(), mine = s => s.d && s.d.loc === locKey() ? s.d : null, days = R.days, end = days.length ? days[days.length - 1].b : now + 5 * 864e5;
  (D.metro || []).slice().sort((x, y) => y.lv - x.lv).slice(0, 2).forEach(p => U.push(`🚨 ${p.event} until ${tm(p.ends || p.expires)}.${p.lv >= 3 ? ' This is the real deal, take action.' : ''}`));
  const lt = ltgClock(); if (lt && lt.left > 0) U.push(`⚡ Lightning ${lt.mi} mi away. Stay inside ${lt.left} more min.`);
  const rv = (mine(ST.rivers) || {}).g || [], fl = rv.filter(g => FLC[g.c] && FLC[g.c][0] >= 2); if (fl.length) U.push(`🌊 ${fl[0].n} is flooding${fl.length > 1 ? ` (and ${fl.length - 1} more gauge${fl.length > 2 ? 's' : ''})` : ''}.`);
  const q = mine(ST.qpe); if (q && q.h24 >= 0.25) X.push(`💧 Already fell: ${pin(q.h24)} in the last 24 hours.`);
  const r = ST.rec.d, t0 = days[0]; if (r && r.nhi && t0 && t0.hi != null) { const d = t0.hi - +r.nhi; if (Math.abs(d) >= 10) X.push(d > 0 ? `🔥 ${t0.name} runs ${wxDif(d)}° warmer than normal.` : `🧊 ${t0.name} runs ${wxDif(-d)}° colder than normal.`); }
  const dr = ST.drought.d; if (dr && dr.loc === locKey() && dr.dm >= 1) { const tot = days.reduce((s, x) => s + x.rain, 0); if (tot >= 0.5) X.push(`🌱 The drought (level D${dr.dm}) gets a drink: about ${pin(tot)} total.`); }
  try { mdAll().filter(m => m.lv >= 3 && m.inside.length).slice(0, 2).forEach(m => U.push(`🧭 Metroid discussion ${m.id} (level ${m.lv}/10, ${MDN[m.lv].toLowerCase()}) covers ${mdJoin(m.inside)}, ${m.when}.`)); } catch (e) {}
  const qn = quakeNear(48); if (qn) X.push(`🌎 The ground joined in: an M${qn.m.toFixed(1)} earthquake ${qn.mi} mi ${qn.dir} of ${LN()}, ${qAgo(qn.t)}.`);
  const au = auroraTonight(); if (au && au.lv) X.push(`🌌 ${au.txt}.`);
  skyEvents().filter(e => e.p >= now - 6 * 36e5 && e.p < end && (!e.moon || /full/i.test(e.n))).slice(0, 2).forEach(e => X.push(`${e.moon ? '🌕' : '🌠'} ${e.n} ${dayWord(e.p)}.`));
  if (STATE() === 'OK' && ST.pollen.d && ST.pollen.d[0]) { const v = ST.pollen.d[0].v, h = Object.keys(v).filter(x => (POLL[v[x]] ?? 0) >= 2); if (h.length) X.push(`🤧 Pollen: ${h.map(x => `${x.toLowerCase()} ${String(v[x]).toLowerCase()}`).join(', ')}. Sneeze responsibly.`); }
  return [U, X];
}
/* 4.7.1: the report reads like a TV weatherman's "ops center" briefing, themed by holiday or season. Every number in it
   comes from the forecast; only the jokes are made up. */
const WXTH = {
  ny: { e: '🎆', t: 'NEW YEAR WEATHER REPORT', o: 'RESOLUTION OPS CENTER', s: [['🎆 Fireworks Visibility', M => 100 - Math.max(M.wet, M.wind)], ['🏋️ Resolution Survival Probability', M => 8 + M.r % 18]],
    f: ['Expect widespread resolutions through January 2nd, tapering to isolated by mid-month.', 'Confetti coverage remains widespread overnight, with a high chance nobody knows the second verse of Auld Lang Syne.'],
    act: 'start that New Year walk', bye: 'Happy New Year', wish: 'May your fireworks launch, your resolutions outlast Tuesday, and your forecast stay below severe-warning criteria. 😂', calm: 'Sparkling and Operational', dz: 'Midnight karaoke', unit: 'party hat', yard: 'patio decorations', rec: 'Maintain a minimum safe distance of one noisemaker from anyone still asleep.' },
  val: { e: '💘', t: "VALENTINE'S WEATHER REPORT", o: 'CUPID OPS CENTER', s: [['💘 Romantic Walk Odds', M => M.out], ['🌹 Flower Delivery Wind Risk', M => M.wind]],
    f: ['Chocolate sales remain under a strong high-pressure system, with scattered roses through the weekend.', 'Expect widespread heart-shaped everything, with a slight chance of a reservation still being open.'],
    act: 'go for a romantic walk', bye: "Happy Valentine's Day", wish: 'May your chocolates be plentiful, your dinner reservation be real, and your forecast stay below severe-warning criteria. 😂', calm: 'Lovely and Operational', dz: 'Forgetting to buy a card', unit: 'box of chocolates', yard: 'balloon bouquet', rec: 'Maintain a minimum safe distance of one heart-shaped pizza.' },
  pat: { e: '☘️', t: "ST. PATRICK'S WEATHER REPORT", o: 'LUCK OPS CENTER', s: [['🌈 Rainbow Odds', M => Math.min(M.wet, 100 - M.wet) * 2], ['🍀 Luck Required', M => 100 - M.out]],
    f: ['Expect widespread green, with a slight chance of finding a four-leaf clover.', 'Pinch risk remains high for anyone not wearing green.'],
    act: 'go hunting for clovers', bye: "Happy St. Patrick's Day", wish: 'May your luck be strong, your shirt be green, and your forecast stay below severe-warning criteria. 😂', calm: 'Lucky and Operational', dz: 'Getting pinched', unit: 'pot of gold', yard: 'lawn leprechaun', rec: 'Maintain a minimum safe distance of one pot of gold.' },
  j4: { e: '🎆', t: 'INDEPENDENCE DAY WEATHER REPORT', o: 'FIREWORKS OPS CENTER', s: [['🎆 Fireworks Launch Readiness', M => 100 - Math.max(M.wet, M.wind, M.storm)], ['🔥 Grill Heat Index', M => M.heat]],
    f: ["Expect scattered fireworks after dark, with a 100% chance of the neighbor's dog having opinions.", 'Burger production remains at record levels, with isolated ketchup spills near the picnic table.'],
    act: 'fire up the grill', bye: 'Happy Fourth of July', wish: 'May your burgers be juicy, your fingers stay attached, and your forecast stay below severe-warning criteria. 😂', calm: 'Patriotic and Operational', dz: 'Lighting fireworks in dry grass', unit: 'cooler', yard: 'flag', rec: 'Maintain a minimum safe distance of one cooler from anything that goes boom.' },
  hal: { e: '🎃', t: 'HALLOWEEN WEATHER REPORT', o: 'SPOOKY OPS CENTER', s: [['🎃 Trick-or-Treat Readiness', M => M.out], ['🍬 Candy Survival Probability', M => 5 + M.r % 16]],
    f: ['Expect scattered trick-or-treaters after dark, with a high risk of parents stealing from the candy bowl.', 'Pumpkin coverage remains widespread, with isolated sightings of very fancy dogs in costumes.'],
    act: 'trick-or-treat', bye: 'Happy Halloween', wish: 'May your candy be full-size, your costume stay on, and your forecast stay below severe-warning criteria. 😂', calm: 'Spooky and Operational', dz: 'The house giving out toothbrushes', unit: 'candy bowl', yard: 'inflatable ghost', rec: 'Maintain a minimum safe distance of one candy bowl from the dentist.' },
  tg: { e: '🦃', t: 'THANKSGIVING WEATHER REPORT', o: 'TURKEY OPS CENTER', s: [['🦃 Turkey Readiness Score', M => 90 + M.r % 10], ['🏈 Backyard Football Odds', M => M.out]],
    f: ['Conditions remain highly favorable for second helpings, with scattered naps developing after dinner.', 'Expect scattered leftovers through the weekend, with increasing chances of online shopping after midnight.'],
    act: 'throw the football around', bye: 'Happy Thanksgiving', wish: 'May your turkey be moist, your pies be plentiful, and your family debates stay below severe-warning criteria. 😂', calm: 'Stuffed and Operational', dz: 'Politics at the dinner table', unit: 'casserole dish', yard: 'lawn turkey', rec: 'Maintain a minimum safe distance of one casserole dish.' },
  xmas: { e: '🎄', t: 'HOLIDAY WEATHER REPORT', o: 'NORTH POLE OPS CENTER', s: [['🎅 Sleigh Flight Readiness', M => 100 - Math.max(M.wind, M.wet, M.storm)], ['☕ Hot Cocoa Demand', M => M.cold]],
    f: ['Expect scattered gift wrapping through the weekend, with increasing chances of hot cocoa after sunset.', 'Holiday light displays remain highly favorable, with a 100% chance of at least one strand not working.', 'Cookie production continues at record levels, with isolated crumbs reported near the couch.'],
    act: 'hang the lights', bye: 'Happy holidays', wish: 'May your cocoa be hot, your lights stay lit, and your family debates stay below severe-warning criteria. 😂', calm: 'Merry and Operational', dz: 'The last cookie on the plate', unit: 'gingerbread house', yard: 'inflatable Santa', rec: 'Maintain a minimum safe distance of one fruitcake.' },
  win: { e: '❄️', t: 'WINTER WEATHER REPORT', o: 'COCOA OPS CENTER', s: [['☕ Hot Cocoa Demand', M => M.cold], ['☂️ Umbrella Usefulness', M => M.wet]],
    f: ['Blanket coverage remains widespread, with increasing chances of hot cocoa after sunset.', 'Couch occupancy remains at record levels, with isolated trips to the fridge.'],
    act: 'get outside', bye: 'Stay warm', wish: 'May your socks be fuzzy, your car start on the first try, and your forecast stay below severe-warning criteria. 😂', calm: 'Cozy and Operational', dz: 'Stepping on a cold floor barefoot', unit: 'cocoa mug', yard: 'trash cans', rec: 'Maintain a minimum safe distance of one blanket from the thermostat debate.' },
  spr: { e: '🌷', t: 'SPRING WEATHER REPORT', o: 'STORM SEASON OPS CENTER', s: [['☂️ Umbrella Usefulness', M => M.wet], ['🌪 Storm Season Alertness', M => Math.max(20, M.storm)]],
    f: ['Pollen counts and storm chasers both remain active, so keep one eye on the sky.', 'Expect scattered allergies, with a high chance of someone saying "the sky looks green".'],
    act: 'get outside', bye: 'Happy spring', wish: 'May your allergies be mild, your weather radio be charged, and your forecast stay below severe-warning criteria. 😂', calm: 'Blooming and Operational', dz: 'Pollen in your coffee', unit: 'umbrella', yard: 'patio furniture', rec: 'Know your safe spot now, so you never have to think about it later.' },
  sum: { e: '☀️', t: 'SUMMER WEATHER REPORT', o: 'SWEAT OPS CENTER', s: [['🥵 Sweat Index', M => M.heat], ['🏊 Pool Day Odds', M => M.out]],
    f: ['Expect widespread sweating, with isolated relief near pools and air conditioners.', 'Seatbelt buckles remain dangerously hot through the afternoon.'],
    act: 'hit the pool', bye: 'Stay cool', wish: 'May your AC hold, your ice cream not melt, and your forecast stay below severe-warning criteria. 😂', calm: 'Sunny and Operational', dz: 'A hot seatbelt buckle', unit: 'water bottle', yard: 'pool floaties', rec: 'Maintain a minimum safe distance of one water bottle at all times.' },
  fall: { e: '🍂', t: 'FALL WEATHER REPORT', o: 'HOODIE OPS CENTER', s: [['🍂 Hoodie Necessity', M => M.cold], ['☂️ Umbrella Usefulness', M => M.wet]],
    f: ['Pumpkin spice remains at record levels, with scattered hoodies through the weekend.', 'Expect widespread leaf piles, with a high chance of someone jumping in one.'],
    act: 'get outside', bye: 'Happy fall', wish: "May your hoodie be cozy, your leaves be raked by someone else, and your forecast stay below severe-warning criteria. 😂", calm: 'Crisp and Operational', dz: 'Pumpkin spice overload', unit: 'pumpkin', yard: 'leaf piles', rec: 'Maintain a minimum safe distance of one leaf pile.' },
};
function wxTheme(t) {
  const d = ymd(t), m = +d.slice(5, 7), day = +d.slice(8, 10), y = +d.slice(0, 4);
  const tg = 22 + (11 - new Date(Date.UTC(y, 10, 1)).getUTCDay() + 7) % 7;   // fourth Thursday of November
  if ((m === 12 && day >= 30) || (m === 1 && day <= 2)) return WXTH.ny;
  if (m === 12) return WXTH.xmas;
  if (m === 11 && day >= tg - 3 && day <= tg + 1) return WXTH.tg;
  if (m === 10 && day >= 24) return WXTH.hal;
  if (m === 7 && day <= 5) return WXTH.j4;
  if (m === 2 && day >= 10 && day <= 14) return WXTH.val;
  if (m === 3 && day >= 14 && day <= 17) return WXTH.pat;
  return m <= 2 ? WXTH.win : m <= 5 ? WXTH.spr : m <= 8 ? WXTH.sum : m <= 11 ? WXTH.fall : WXTH.win;
}
/* One plain sentence per day; quiet days in a row share a sentence. */
const WXCALM = { nice: ['looks gorgeous', 'look gorgeous'], sunny: ['stays sunny', 'stay sunny'], cloudy: ['stays gray', 'stay gray'], chilly: ['stays chilly', 'stay chilly'], mild: ['looks pretty decent', 'look pretty decent'] };
function wxStory(days) {
  const out = [], cap = x => x[0].toUpperCase() + x.slice(1);
  for (let i = 0; i < days.length; i++) {
    const d = days[i], N = d.full, C = cap(N), g = `${sp(d.gust)} ${wu()}`, nt = d.i === 0 ? 'tonight' : `${N} night`;
    if (!d.dp && WXCALM[d.c]) { out.push(`Tonight stays ${/clear|sunny/i.test(d.line) || d.c === 'sunny' ? 'clear' : d.c === 'cloudy' ? 'cloudy' : 'quiet'}, down to ${dg(d.lo)}.`); continue; }
    if (WXCALM[d.c]) {
      let j = i; while (j + 1 < days.length && days[j + 1].c === d.c && days[j + 1].dp) j++;
      const grp = days.slice(i, j + 1), names = grp.length === 1 ? C : grp.length === 2 ? `${C} and ${grp[1].full}` : `${C} through ${grp[grp.length - 1].full}`;
      const breezy = d.c !== 'nice' && grp.some(x => x.gust >= 25) ? ' but breezy' : '';
      out.push(`${names} ${WXCALM[d.c][grp.length > 1 ? 1 : 0]}${breezy}${grp.length === 1 && d.hi != null && d.c === 'nice' ? ` at ${dg(d.hi)}` : ''}.`); i = j; continue;
    }
    if (d.c === 'wind' && days[i + 1] && days[i + 1].c === 'wind') {
      let j = i; while (j + 1 < days.length && days[j + 1].c === 'wind') j++;
      const grp = days.slice(i, j + 1), nm = grp.length === 2 ? `${C} and ${grp[1].full}` : `${C} through ${grp[grp.length - 1].full}`;
      out.push(`${nm} get windy, with gusts near ${sp(Math.max(...grp.map(x => x.gust)))} ${wu()}.`); i = j; continue;
    }
    out.push({
      svr4: `${C} could get dangerous (SPC risk ${d.sl} of 5), so have a shelter plan.`, svr3: `${C} could bring strong storms (SPC risk ${d.sl} of 5), so stay weather-aware.`,
      svr2: `${C} could get stormy${d.sl ? ` (SPC risk ${d.sl} of 5)` : ''}, so stay weather-aware.`, svr1: `${C} could bring a strong storm or two.`, ts: `A few rumbles of thunder are possible ${N}.`,
      flood: `Heavy rain could flood roads ${N}.`, ice: `Ice could glaze the roads ${N}.`, snow: `Snow moves in ${N}${d.snow >= 0.1 ? `, around ${sin(d.snow)}` : ''}.`,
      wintry: `${C} turns chilly, and a few ${d.kind} showers could sneak in${d.nite ? ' ' + nt : ''} (${d.pop}%).`,
      heat: `${C} turns dangerously hot, feeling like ${dg(d.flMax)}.`, hot: `${C} heats up to ${dg(d.hi ?? d.lo)}.`, cold: `${C} brings a bitter wind chill near ${dg(d.flMin)}.`,
      hardfrz: `A hard freeze arrives ${d.dp ? nt : 'tonight'}, near ${dg(d.tmin)}.`, wind: `${C} gets windy, with gusts near ${g}.`, fire: `Fire danger climbs ${N}, so skip any burning.`,
      rain: `${C} brings rain${d.rain >= 0.05 ? `, about ${pin(d.rain)}` : ''}.`, showers: `A few showers are possible ${N} (${d.pop}%).`, air: `Air quality dips ${N}.`, fog: `Watch for fog ${N}.`,
    }[d.c] || `${C} looks pretty decent.`);
  }
  return out.join(' ');
}
function wxWatch(R, D) {
  const W = [];
  R.days.forEach(d => {
    if (d.sev >= 2) W.push([d.sev + 1, `${d.name}: storms, ${d.sl ? `SPC risk ${d.sl} of 5` : 'my storm model is watching'}`]); else if (d.sev === 1) W.push([2, `${d.name}: a strong storm or two possible`]);
    if (d.eroL) W.push([d.eroL + 1, `${d.name}: flood risk ${d.eroC.toLowerCase()}`]); else if (d.rain >= 1) W.push([2, `${d.name}: heavy rain, ${pin(d.rain)}`]);
    if (d.ice >= 0.01) W.push([4, `${d.name}: ice, ${pin(d.ice)}`]);
    if (d.snow >= 0.1) W.push([3, `${d.name}: snow, ${sin(d.snow)}`]); else if (d.wintry && d.pop >= 10) W.push([2, `${d.nite ? d.nn : d.name}: ${d.kind} showers (${d.pop}%)`]);
    if (d.hv >= 2 || d.flMax >= 103) W.push([Math.max(2, d.hv + 1), `${d.name}: heat, feels like ${dg(d.flMax)}`]);
    if (d.flMin != null && d.flMin <= 10) W.push([2, `${d.dp ? d.nn : d.name}: wind chill near ${dg(d.flMin)}`]); else if (d.tmin <= 20) W.push([2, `${d.dp ? d.nn : d.name}: hard freeze near ${dg(d.tmin)}`]);
    if (d.gust >= 35) W.push([d.gust >= 45 ? 3 : 2, `${d.name}: gusts to ${sp(d.gust)} ${wu()}`]);
    if (d.fireC) W.push([2, `${d.name}: fire danger ${FIREN[d.fireC].toLowerCase()}`]);
    if (d.aqi >= 101) W.push([2, `${d.name}: air ${AQN(d.aqi)[1].toLowerCase()}`]);
  });
  const dr = ST.drought.d; if (dr && dr.loc === locKey() && dr.dm >= 1 && R.days.reduce((s, x) => s + x.rain, 0) < 0.5) W.push([1, `Drought (level D${dr.dm}): little rain coming`]);
  const G = new Map(); W.forEach(([v, t], i) => { const m = /^([^:]+): (.*)$/.exec(t), k = m ? m[1] : t, g = G.get(k) || { v: 0, i, k, t: [] }; g.v = Math.max(g.v, v); g.t.push(m ? m[2] : ''); G.set(k, g); });
  return [...G.values()].sort((a, b) => b.v - a.v || a.i - b.i).slice(0, 5).map(g => g.t.filter(Boolean).length ? `${g.k}: ${g.t.filter(Boolean).join(', ')}` : g.k);
}
function wxReport(D) {
  const R = wxDays(D); if (!R || !R.days.length) return null;
  const now = Date.now(), k0 = R.days[0].k, TH = wxTheme(now), o = stationObs().find(x => val(x.temperature) != null), sky = o && o.textDescription ? String(o.textDescription).toLowerCase() : '';
  const cl = v => Math.max(0, Math.min(100, Math.round(v))), ds = R.days, hs = ds.map(d => d.hi ?? d.lo);
  const best = ds.filter(d => d.dp).reduce((m, d) => !m || d.score > m.score ? d : m, null) || ds[0];
  const watch = ds.filter(d => (WXSEV[d.c] || 0) >= 2).sort((x, y) => WXSEV[y.c] - WXSEV[x.c] || x.i - y.i)[0];
  const M = { wet: cl(Math.max(...ds.map(d => d.pop))), wind: cl((Math.max(0, ...ds.map(d => d.gust)) - 10) * 2.5), cold: cl((70 - hs.reduce((a, b) => a + b, 0) / hs.length) * 3), heat: cl((Math.max(...hs) - 75) * 4), storm: cl(Math.max(...ds.map(d => d.sev)) * 25), out: cl(best.score), r: wxHash(k0 + '|' + WXSEED) };
  R.brain = wxBrain(R); [R.urgent, R.extras] = wxExtras(D, R);
  const warn = (D.metro || []).some(p => p.lv >= 3), top = Math.max(0, ...ds.map(d => WXSEV[d.c] || 0)), has = c => ds.some(d => d.c === c);
  R.title = `${warn ? '⚠️ ' : ''}${TH.e} ${TH.t}: ${TH.o} ${TH.e}`;
  R.status = warn ? 'SHELTER PLAN ACTIVE' : (D.metro || []).some(p => p.lv >= 2) || top >= 3 ? 'Weather-Aware' : top >= 2 ? 'On Alert' : has('wind') ? 'Breezy but Operational' : has('wintry') ? 'Cozy, with a Chance of Flakes' : has('rain') || has('showers') || has('ts') ? 'Damp but Operational' : TH.calm;
  R.now = o ? `${dg(c2f(val(o.temperature)))}${sky ? ' and ' + sky : ''}` : '';
  R.scores = TH.s.map(([n, f]) => [n, cl(f(M)) + '%']);
  const h = lhr(now), hi = h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : h >= 17 ? 'Good evening' : 'Hello, night owls of';
  R.quote = `${hi}${hi.endsWith('of') ? ' ' : ', '}${LN()}. ${wxStory(ds)} ${wxPick(TH.f, 'f' + k0)} Remember: ${best.full} is the best day to ${TH.act}.`;
  R.windows = ds.filter(d => d.dp && d.sev === 0 && !d.wintry && d.pop < 20 && d.gust < 30 && d.rain < 0.05 && !['fire', 'air', 'heat', 'cold', 'fog'].includes(d.c)).sort((x, y) => y.score - x.score).slice(0, 3)
    .map(d => `${d.name}: ${{ nice: 'gorgeous', sunny: 'sunny', cloudy: 'gray', chilly: 'chilly', hot: 'hot', hardfrz: 'cold' }[d.c] || 'decent'}${d.pop >= 10 ? ', mostly dry' : ['cloudy', 'chilly', 'hardfrz'].includes(d.c) ? ' but dry' : ''}, ${dg(d.hi)}${d.gust >= 25 ? ' (breezy)' : ''}`);
  if (!R.windows.length) R.windows = ['None this week. Indoor ops recommended. 🛋️'];
  R.watch = wxWatch(R, D); if (!R.watch.length) R.watch = [`Only threat: ${TH.dz.toLowerCase()}`];
  const g0 = Math.max(0, ...ds.map(d => d.gust));
  R.rec = warn ? 'If a warning covers you, get to your safe spot now. Everything else can wait.'
    : top >= 2 && watch && /^svr/.test(watch.c) ? `Charge your phone, know your safe spot and keep alerts on for ${watch.full}.`
    : has('flood') ? "Turn around, don't drown: never drive through flooded roads."
    : has('ice') || has('snow') ? 'Leave early, drive slow and keep a blanket in the car.'
    : has('heat') ? 'Water, shade and AC. Check on neighbors and pets.'
    : has('cold') || has('hardfrz') ? 'Drip the faucets, bring in the pets and cover the plants.'
    : g0 >= 35 ? `Secure the ${TH.yard} before it relocates to the next county.`
    : has('wintry') ? `Keep a jacket within one ${TH.unit} of the door.`
    : has('fire') ? 'No outdoor burning. Seriously.'
    : has('air') ? 'Easy on the outdoor workouts if you have sensitive lungs.'
    : has('rain') || has('showers') || has('ts') ? 'Keep an umbrella in the car.' : TH.rec;
  R.best = best; R.bye = `${TH.bye}, ${LN()}! ${TH.e}`; R.wish = warn ? 'Stay safe out there. The jokes will be back after the warning. 🙏' : TH.wish;
  R.board = ds.map(d => `${d.e} ${d.name}: ${d.temps}${d.facts.length ? ' · ' + d.facts.slice(0, 2).join(', ') : ''}${d === best ? ' · best day' : ''}`);
  const notes = ds.filter(d => WXSEV[d.c]).slice(0, 2).map(d => `${WXN[d.c][0].toUpperCase() + WXN[d.c].slice(1)} ${d.name === 'Today' || d.name === 'Tonight' ? d.name.toLowerCase() : d.name}`);
  R.sum = [...notes, notes.length ? `best day ${best.name}` : `Quiet stretch · best day ${best.name}`, hs.length ? `highs ${dg(Math.min(...ds.map(d => d.hi).filter(x => x != null)))}–${dg(Math.max(...hs))}` : ''].filter(Boolean).join(' · ');
  R.text = [[R.title, ...R.urgent].join('\n'), `Weather Man Summary 🎤\n"${R.quote}"`,
    [`📍 Location: ${LN()}`, `🕒 Mission Status: ${R.status}`, R.now ? `🌡 Right Now: ${R.now}` : '', ...R.scores.map(([n, v]) => `${n}: ${v}`)].filter(Boolean).join('\n'),
    '📅 5-Day Ops Board:\n' + R.board.join('\n'),
    ['🌤 Good Weather Windows:', ...R.windows.map(x => '• ' + x), '⛈ Watch List:', ...R.watch.map(x => '• ' + x), `Recommendation: ${R.rec}`].join('\n'),
    [R.brain, ...R.extras].filter(Boolean).join('\n'),
    `${R.bye}\n${R.wish}\n— Metroid Weather (NOAA data)`].filter(Boolean).join('\n\n');
  return R;
}
function secWx(D) {
  const R = wxReport(D);
  if (!R) return card('Weatherman report', stat('fcst'), '', 's-wx');
  SHR.wx = () => ['Weatherman report', R.text];
  const li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  const days = R.days.map(d => { const b = d === R.best, f = d.facts.map(x => `<span>${esc(x)}</span>`).join('') + (b ? '<span class="wxbest">best day</span>' : ''); return `<div class="wxd"><span class="wxe" aria-hidden="true">${d.e}</span><div class="wxb"><b>${esc(d.name)}</b> <b class="hud">${esc(d.temps)}</b><p class="sm">${esc(d.joke)}</p>${f ? `<p class="wxf">${f}</p>` : ''}</div></div>`; }).join('');
  return card('Weatherman report', `<p class="wxh">${esc(R.title)}</p>${R.urgent.length ? `<ul class="b sm wxu">${li(R.urgent)}</ul>` : ''}`
    + `<h3>Weather Man Summary 🎤</h3><blockquote class="wxq">“${esc(R.quote)}”</blockquote>`
    + `<div class="kv">${kv('📍 Location', esc(LN()))}${kv('🕒 Mission status', esc(R.status))}${R.now ? kv('🌡 Right now', esc(R.now)) : ''}${R.scores.map(([n, v]) => kv(n, v)).join('')}</div>`
    + `<h3>📅 5-Day Ops Board</h3>${days}`
    + `<h3>🌤 Good weather windows</h3><ul class="b sm">${li(R.windows)}</ul><h3>⛈ Watch list</h3><ul class="b sm">${li(R.watch)}</ul><p class="sm"><b>Recommendation:</b> ${esc(R.rec)}</p>`
    + ([R.brain, ...R.extras].filter(Boolean).length ? `<ul class="b sm wxx">${li([R.brain, ...R.extras].filter(Boolean))}</ul>` : '')
    + `<p class="sm wxbye"><b>${esc(R.bye)}</b><br>${esc(R.wish)}</p>`
    + `<div class="btns"><button class="btn" data-act="wxtext">Text it</button><button class="btn" data-act="share" data-k="wx">Share</button><button class="btn" data-act="wxroll">New jokes</button></div>`
    + `<p class="sm"><button class="lnk" data-act="wxhide">Hide this card</button></p>`
    + `<p class="mute sm">Built from the NWS forecast, hourly forecast and forecast grid, SPC storm and fire outlooks, WPC flood and winter outlooks, NWS HeatRisk, NOAA air quality, ${STATE() === 'OK' ? 'the Oklahoma City pollen count, ' : ''}NOAA river gauges and radar rain totals, the sky calendar and this app's own storm learning. Each day includes the night after it, like the 7-day forecast. Storm risk is SPC's 1-to-5 scale. Scores are made from the forecast (wind, rain chances, temperatures, storm risk) with a dash of silliness; the jokes are just jokes and warnings are not.</p>`,
    `<button class="icb" data-act="wxtext" aria-label="Text the weatherman report">${ico('ui-msg')}</button>${shareBtn('wx', 'Share the weatherman report')}`, 's-wx', esc(R.sum));
}

const VIEWS = { weather: vWeather, radar: vRadar, more: vMore, meso: vMore, euro: vPredict, alerts: vAlerts, settings: vSettings, shelter: vShelter, loc: vLoc, cities: vLoc, city: vLoc, setup: vSetup };
let tab = FIRST ? 'setup' : location.hash.slice(1) || PREFS.start; if (tab === 'meso') tab = 'more'; if (!VIEWS[tab]) tab = 'weather';
let VER = nat('version') || '';
function liveUI() {
  const last = Math.max(0, ...JOBS.map(j => ST[j.k].at || 0));
  // Online means a source answered in the last few minutes (alerts refresh every minute). Saved data that is skipped
  // because it's still fresh (drought, weather radio, records, smoke, hail) no longer counts as being offline.
  const off = Date.now() - OKT > 150e3;
  const bad = off || !!ST.alerts.err; // a model or map feed that is retrying is listed under More, Sources
  $('#dot').className = 'dot' + (busyN ? ' busy' : bad ? ' err' : '');
  $('#upd').innerHTML = !last ? 'Connecting…' : off ? `Saved · ${tm(last)}<br><small>${busyN ? 'updating…' : 'offline, retrying'}</small>` : `Live · ${tm(last)}<br><small>${ST.alerts.err ? 'alerts retrying' : 'alerts ' + (ST.alerts.at ? ago(ST.alerts.at) : '…')}</small>`;
}
let lastHTML = '';
let typeT = 0;
/* ---------- Reactive weather theme: effects that follow the weather here, plus seasonal decorations ----------
   Two canvases: one behind the cards (sky, clouds, rain, snow, fog, wind, seasonal particles) and one in front that
   only touches the edges (frost, heat shimmer, warning glow, lightning flash). Off in high contrast; frozen for
   reduced motion; paused when the app is hidden or the radar map is open. */
const FXP = () => Object.assign({ on: true, deco: false, wid: true, wdeco: true, str: 'subtle', wstr: 'full', prev: 'live', dprev: 'live', at: 0, pow: 'auto' }, PREFS.fx || {});
const FX = { key: '', st: null, b: null, f: null, cb: null, cf: null, w: 0, h: 0, dpr: 1, P: [], A: [], raf: 0, last: 0, iv: 31, flash: 0, nextFlash: 0, bolt: null, frost: null, shoot: null, fw: [], nextFw: 0, deco: '', fClear: false, fVis: true, idle: false, touch: Date.now(), look: '' };
const FXRM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
/* Battery: the phone's battery saver, charge level and charger, read from Android about once a minute */
let POW = { save: false, level: -1, plug: true };
const powRead = () => { const p = jparse(nat('power')); if (p && typeof p === 'object') POW = { save: !!p.save, level: p.level == null ? -1 : +p.level, plug: !!p.plug }; };
const LOWB = () => POW.save || (POW.level >= 0 && POW.level <= 20 && !POW.plug);
/* Effects hold still with the phone's "remove animations" setting, on low battery or battery saver, and after 2 minutes without a touch */
const fxStill = () => FXRM() || (FXP().pow !== 'off' && (LOWB() || FX.idle));
function fxStillSync() { const st = fxStill(); document.documentElement.classList.toggle('fxstill', st); if (!st && FX.st && document.documentElement.classList.contains('fx')) fxStart(); }
function fxWake() { FX.touch = Date.now(); if (FX.idle) { FX.idle = false; fxStillSync(); } }
['pointerdown', 'touchstart', 'wheel', 'keydown', 'scroll'].forEach(ev => addEventListener(ev, fxWake, { passive: true, capture: true }));
/* The look the widgets copy: weather scenes, decorations, strength, previews, and the color theme. The theme goes over as its
   colors plus the dates it changes for the next year, so the widgets keep up with the season while the app is closed. */
function lookPal() {
  const day = ymdIn(Date.now(), TZ).join('-'), key = day + TZ + PREFS.color; if (FX.palK === key) return FX.pal;
  const n = ([y, m, d]) => y * 1e4 + m * 100 + d, cal = [];
  if (THM[PREFS.color]) cal.push([0, PREFS.color]);
  else for (let i = 0; i < 800; i++) { const t = Date.now() + i * 432e5, k = thmDay(t); if (!cal.length || cal[cal.length - 1][1] !== k) cal.push([n(ymdIn(t, TZ)), k]); }
  const hex = V => ['bg', 'hero', 'line', 'track', 'mute', 'ink', 'cy'].map(x => V[x]), pal = {};
  cal.forEach(([, k]) => { if (!pal[k]) pal[k] = { d: hex(thmVars(k, false)), l: hex(thmVars(k, true)), r: THM[k].r || [] }; });
  FX.palK = key; return (FX.pal = { tz: TZ, cal, pal });
}
function lookSync() {
  const p = FXP(), th = PREFS.theme || 'dark';
  const o = JSON.stringify(Object.assign({ on: !!p.wid, deco: !!p.wdeco, str: p.wstr, prev: p.prev, dprev: p.dprev, at: p.at, hc: th === 'hc', th }, lookPal()));
  if (o !== FX.look) { FX.look = o; nat('setLook', o); }
}
const rnd = (a, b) => a + Math.random() * (b - a);
/* What the sky is doing at the location right now, from the latest station report (or the hourly forecast) */
function fxNow(D) {
  const L = LX(); if (!L) return null;
  const now = Date.now(), o = stationObs().find(x => x.textDescription) || null, ch = curHour(D);
  const t = ((o && o.textDescription) || (ch && ch.sf) || '').toLowerCase(), c2f = v => v == null ? null : v * 9 / 5 + 32;
  const T = o && val(o.temperature) != null ? c2f(val(o.temperature)) : ch ? ch.T : null;
  const hi = o ? c2f(val(o.heatIndex)) : null, wc = o ? c2f(val(o.windChill)) : null, feels = hi != null ? hi : wc != null ? wc : T;
  const ws = o && val(o.windSpeed) != null ? val(o.windSpeed) * 0.621371 : (ch && ch.w) || 0, gu = o && val(o.windGust) != null ? val(o.windGust) * 0.621371 : 0;
  const wd = o && val(o.windDirection) != null ? val(o.windDirection) : 270;
  const alt = sunAlt(now, L.lat, L.lon), tod = alt > 6 ? 'day' : alt > -6 ? 'dusk' : 'night';
  const pr = /thunder|t-storm|tstm/.test(t) ? 'storm' : /freezing (rain|drizzle)/.test(t) ? 'frz' : /sleet|ice pellet/.test(t) ? 'sleet' : /hail/.test(t) ? 'hail'
    : /heavy snow|blizzard/.test(t) ? 'hsnow' : /snow|flurr/.test(t) ? (/light|flurr/.test(t) ? 'lsnow' : 'snow') : /heavy rain/.test(t) ? 'hrain' : /drizzle/.test(t) ? 'drizzle'
    : /rain|shower/.test(t) ? (/light/.test(t) ? 'lrain' : 'rain') : null;
  const fog = /smoke/.test(t) ? 'smoke' : /dust|sand/.test(t) ? 'dust' : /haze/.test(t) ? 'haze' : /fog|mist/.test(t) ? 'fog' : null;
  const sky = /overcast/.test(t) || (pr && pr !== 'lrain' && pr !== 'drizzle') ? 'over' : /partly/.test(t) ? 'partly' : /mostly cloudy|^cloudy|cloudy$/.test(t) ? 'mostly' : /mostly (sunny|clear)|few clouds/.test(t) ? 'few' : 'clear';
  const warn = Math.max(0, ...D.metro.filter(p => /Warning|Emergency/.test(p.event)).map(p => p.lv));
  return { pr, fog, sky, tod, T, feels, ws, gu, wd, blow: /blowing|drifting/.test(t), warn, tor: D.metro.some(p => /Tornado (Warning|Emergency)/.test(p.event)) };
}
/* Season and holiday at the location (seasons flip south of the equator) */
function fxSeason() {
  const L = LX() || { lat: 35 }, [, m, d] = ymdIn(Date.now(), TZ), md = m * 100 + d, s = L.lat < 0 ? (m + 6 - 1) % 12 + 1 : m;
  const season = s === 12 || s <= 2 ? 'winter' : s <= 5 ? 'spring' : s <= 8 ? 'summer' : 'autumn';
  const hol = md >= 1230 || md <= 102 ? 'newyear' : md >= 1201 && md <= 1226 ? 'xmas' : md >= 207 && md <= 214 ? 'valentine' : md >= 311 && md <= 317 ? 'stpat' : md >= 628 && md <= 705 ? 'july4' : md >= 1015 && md <= 1031 ? 'halloween' : null;
  return { season, hol };
}
const FXPREV = { rain: { pr: 'rain', sky: 'over' }, storm: { pr: 'storm', sky: 'over', warn: 3 }, snow: { pr: 'snow', sky: 'over', T: 28 }, ice: { pr: 'frz', sky: 'over', T: 30 }, hail: { pr: 'hail', sky: 'over' }, fog: { fog: 'fog', sky: 'over' }, smoke: { fog: 'smoke', sky: 'partly' }, wind: { ws: 32, gu: 48, sky: 'partly' }, heat: { feels: 106, T: 101, sky: 'clear', tod: 'day' }, frost: { T: 14, feels: 4, sky: 'clear' }, clear: { sky: 'clear', tod: 'day' }, cloudy: { sky: 'mostly' }, night: { sky: 'clear', tod: 'night' } };
const DECPREV = { xmas: { season: 'winter', hol: 'xmas' }, ice: { season: 'winter', hol: null }, newyear: { season: 'winter', hol: 'newyear' }, valentine: { season: 'winter', hol: 'valentine' }, spring: { season: 'spring', hol: null }, stpat: { season: 'spring', hol: 'stpat' }, summer: { season: 'summer', hol: null }, july4: { season: 'summer', hol: 'july4' }, autumn: { season: 'autumn', hol: null }, halloween: { season: 'autumn', hol: 'halloween' } };
function fxUpdate(D) {
  const p = FXP(), off = !p.on || (PREFS.theme === 'hc') || tab === 'radar' || !LX();
  if (p.prev !== 'live' && Date.now() - p.at > 3 * 6e4) { PREFS.fx = Object.assign(p, { prev: 'live', dprev: 'live' }); savePrefs(); }
  lookSync();
  document.documentElement.classList.toggle('fx', !off);
  if (off) { fxStop(); delete document.documentElement.dataset.sky; fxDeco(null); return; }
  let s = fxNow(D); if (!s) return;
  const pv = FXPREV[FXP().prev]; if (pv) s = Object.assign({ pr: null, fog: null, ws: 6, gu: 0, wd: 250, T: 60, feels: 60, warn: 0, tor: false, blow: false }, { tod: s.tod }, pv);
  const se = Object.assign(fxSeason(), DECPREV[FXP().dprev] || {});
  s.season = se.season; s.hol = p.deco ? se.hol : null; s.deco = p.deco; s.str = p.str === 'subtle' ? 0.55 : 1;
  s.heat = s.feels != null && s.feels >= 90 ? (s.feels >= 102 ? 2 : 1) : 0; s.cold = s.T != null && s.T <= 32 ? (s.T <= 18 ? 2 : 1) : 0; s.wind = s.ws >= 28 || s.gu >= 45 ? 2 : s.ws >= 18 || s.gu >= 30 ? 1 : 0;
  // Sky tint (CSS gradients) follows the same reading
  const c = s.pr === 'storm' ? 'storm' : /snow|sleet|frz|hail/.test(s.pr || '') ? 'snow' : s.pr ? 'rain' : s.fog ? 'fog' : s.sky === 'over' || s.sky === 'mostly' ? 'cloudy' : 'clear';
  document.documentElement.dataset.sky = c + '-' + s.tod + (s.heat ? ' heat' : s.cold ? ' cold' : '');
  fxDeco(p.deco ? se : null);
  const key = JSON.stringify([s.pr, s.fog, s.sky, s.tod, s.heat, s.cold, s.wind, s.warn, s.tor, s.blow, s.season, s.hol, s.deco, s.str, Math.round(s.wd / 45)]);
  FX.st = s; if (key !== FX.key) { FX.key = key; fxBuild(); }
  fxStart();
}
function fxCanvas() {
  if (FX.cb) return;
  FX.cb = document.createElement('canvas'); FX.cb.id = 'fxb'; FX.cb.setAttribute('aria-hidden', 'true');
  FX.cf = document.createElement('canvas'); FX.cf.id = 'fxf'; FX.cf.setAttribute('aria-hidden', 'true');
  document.body.prepend(FX.cb); document.body.append(FX.cf);
  FX.b = FX.cb.getContext('2d'); FX.f = FX.cf.getContext('2d');
  window.addEventListener('resize', () => { if (FX.st) { fxSize(); fxBuild(); fxDeco(FXP().deco ? Object.assign(fxSeason(), DECPREV[FXP().dprev] || {}) : null, true); if (document.documentElement.classList.contains('fx')) fxStart(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) fxStop(true); else { powRead(); fxWake(); if (FX.st && document.documentElement.classList.contains('fx')) fxStart(); } });
  fxSize();
}
function fxSize() {
  FX.dpr = Math.min(1.5, window.devicePixelRatio || 1); FX.w = innerWidth; FX.h = innerHeight; FX.fClear = true;
  [FX.cb, FX.cf].forEach(c => { c.width = Math.round(FX.w * FX.dpr); c.height = Math.round(FX.h * FX.dpr); });
  FX.b.setTransform(FX.dpr, 0, 0, FX.dpr, 0, 0); FX.f.setTransform(FX.dpr, 0, 0, FX.dpr, 0, 0); FX.frost = null;
}
function fxStart() { fxCanvas(); FX.cb.style.display = FX.cf.style.display = ''; if (!FX.raf && !document.hidden) { FX.last = 0; FX.raf = requestAnimationFrame(fxLoop); } }
function fxStop(keep) { if (FX.raf) cancelAnimationFrame(FX.raf); FX.raf = 0; if (!keep && FX.cb) { FX.cb.style.display = FX.cf.style.display = 'none'; FX.key = ''; } }
/* Build the particle sets for the current reading */
function fxBuild() {
  fxCanvas(); const s = FX.st, W = FX.w, H = FX.h, k = s.str, P = FX.P = [], A = FX.A = [];
  const n = x => Math.round(x * k * Math.min(1.4, Math.max(0.6, W * H / (400 * 800))));
  const dir = Math.sin((s.wd + 180) * AR) || 0.4, slant = (s.wind ? (s.wind === 2 ? 0.55 : 0.35) : 0.12) * Math.sign(dir || 1);
  const add = (cnt, f) => { for (let i = 0; i < cnt; i++) P.push(f(i)); };
  // clouds and sky objects
  const cover = { clear: 0, few: 2, partly: 4, mostly: 6, over: 8 }[s.sky] || 0;
  for (let i = 0; i < cover; i++) A.push({ t: 'cloud', x: rnd(-0.2, 1.1) * W, y: rnd(-0.05, s.sky === 'over' ? 0.55 : 0.35) * H, s: rnd(0.8, 1.7) * (W / 400), v: rnd(4, 10) * (s.wind ? 3 : 1) * Math.sign(dir || 1), a: (s.pr === 'storm' ? 0.30 : s.sky === 'over' ? 0.22 : 0.15) * k, dark: s.pr === 'storm' || s.sky === 'over' });
  if (s.tod !== 'night' && (s.sky === 'clear' || s.sky === 'few' || s.sky === 'partly') && !s.pr && !s.fog) A.push({ t: 'sun', hot: s.heat });
  if (s.tod === 'night' && (s.sky === 'clear' || s.sky === 'few' || s.sky === 'partly') && !s.pr && !s.fog) { for (let i = 0; i < n(80); i++) A.push({ t: 'star', x: Math.random() * W, y: Math.random() * H * 0.75, r: rnd(0.5, 1.4), ph: rnd(0, 6.3), sp: rnd(0.6, 1.8) }); A.push({ t: 'moon' }); FX.shoot = { next: performance.now() + rnd(3e3, 9e3) }; }
  // precipitation
  const rain = (cnt, len, v, w) => add(n(cnt), () => ({ t: 'rain', x: rnd(-0.2, 1.2) * W, y: rnd(-1, 1) * H, l: rnd(len * 0.6, len), v: rnd(v * 0.8, v * 1.2), w, a: rnd(0.22, 0.5) * k, sl: slant }));
  if (s.pr === 'drizzle') rain(110, 9, 340, 1); else if (s.pr === 'lrain') rain(120, 14, 620, 1.2); else if (s.pr === 'rain' || s.pr === 'frz') rain(170, 19, 780, 1.4); else if (s.pr === 'hrain') rain(250, 24, 980, 1.6); else if (s.pr === 'storm') rain(280, 26, 1050, 1.6);
  const snow = (cnt, sz) => add(n(cnt), () => ({ t: 'snow', x: Math.random() * W, y: Math.random() * H, r: rnd(sz * 0.4, sz), v: rnd(28, 62) * (sz / 3), ph: rnd(0, 6.3), a: rnd(0.35, 0.8) * k, dr: (s.blow || s.wind === 2 ? 160 : s.wind ? 70 : 18) * Math.sign(dir || 1) }));
  if (s.pr === 'lsnow') snow(55, 2.6); else if (s.pr === 'snow') snow(100, 3.2); else if (s.pr === 'hsnow') snow(170, 3.6);
  if (s.pr === 'sleet' || s.pr === 'hail' || s.pr === 'frz') add(n(s.pr === 'hail' ? 45 : s.pr === 'frz' ? 25 : 80), () => ({ t: 'pel', x: Math.random() * W, y: rnd(-1, 0) * H, r: s.pr === 'hail' ? rnd(2, 4.2) : rnd(1, 1.8), v: s.pr === 'hail' ? rnd(700, 950) : rnd(520, 700), vy: 0, b: 0, a: rnd(0.45, 0.85) * k, sl: slant }));
  // fog, haze, smoke, dust
  if (s.fog) { const col = { fog: '190,205,215', haze: '220,210,170', smoke: '170,140,110', dust: '205,170,120' }[s.fog]; for (let i = 0; i < 7; i++) A.push({ t: 'fog', x: rnd(-0.3, 1) * W, y: rnd(0.1, 1) * H, r: rnd(0.45, 0.9) * Math.max(W, H), v: rnd(5, 14) * Math.sign(dir || 1), a: (s.fog === 'fog' ? 0.16 : 0.12) * k, col }); if (s.fog !== 'fog') add(n(40), () => ({ t: 'mote', x: Math.random() * W, y: Math.random() * H, r: rnd(0.6, 1.6), v: rnd(10, 30) * Math.sign(dir || 1), ph: rnd(0, 6.3), a: rnd(0.2, 0.5) * k, col })); }
  // wind streaks
  if (s.wind) add(n(s.wind === 2 ? 26 : 14), () => ({ t: 'gust', x: Math.random() * W, y: Math.random() * H, l: rnd(40, 110), v: rnd(380, 620) * (s.wind === 2 ? 1.3 : 1) * Math.sign(dir || 1), a: rnd(0.06, 0.16) * k }));
  // seasonal particles (never snow or rain, so they can't be mistaken for weather)
  if (s.deco) {
    const wet = !!s.pr, night = s.tod === 'night', leafC = ['#d9661f', '#c2401c', '#e0a12a', '#a8501b', '#e57a2e'], petC = ['#ffc6dc', '#ffe3ef', '#fff4f8', '#f7a8c8'];
    const leaf = (cols, cnt, kind) => add(n(cnt), () => ({ t: 'leaf', kind, x: Math.random() * W, y: Math.random() * H, s: rnd(5, 9), rot: rnd(0, 6.3), vr: rnd(-1.5, 1.5), v: rnd(30, 60), ph: rnd(0, 6.3), c: cols[Math.floor(Math.random() * cols.length)], dr: (s.wind ? 150 * s.wind : 20) * Math.sign(dir || 1), a: 0.85 * Math.min(1, k + 0.2) }));
    if (s.season === 'autumn' && !(s.hol === 'halloween' && night)) leaf(leafC, wet ? 4 : 9, 'leaf');
    if (s.season === 'spring' && s.hol !== 'stpat') leaf(petC, wet ? 3 : 9, 'petal');
    if (s.hol === 'stpat') leaf(['#2fb34a', '#4fd06a', '#1f8f3a'], 7, 'clover');
    if (s.hol === 'valentine') add(n(6), () => ({ t: 'heart', x: Math.random() * W, y: rnd(0, 1.2) * H, s: rnd(5, 9), v: rnd(14, 26), ph: rnd(0, 6.3), a: rnd(0.35, 0.7) }));
    if (s.season === 'summer' && night && !wet) add(n(14), () => ({ t: 'fly', x: Math.random() * W, y: rnd(0.45, 0.98) * H, ph: rnd(0, 6.3), sp: rnd(0.5, 1.2), vx: rnd(-12, 12), vy: rnd(-8, 8) }));
    if (s.hol === 'halloween' && night) add(3, i => ({ t: 'bat', x: rnd(-0.3, 1) * W, y: rnd(0.08, 0.45) * H, v: rnd(40, 80) * (i % 2 ? 1 : -1), ph: rnd(0, 6.3), s: rnd(7, 11) }));
    FX.fw = []; FX.nextFw = (s.hol === 'july4' || s.hol === 'newyear') && night ? performance.now() + 1500 : 0;
  } else { FX.fw = []; FX.nextFw = 0; }
  FX.nextFlash = s.pr === 'storm' ? performance.now() + rnd(2500, 7000) : 0; FX.flash = 0; FX.bolt = null; FX.frost = null; FX.fClear = false;
  // 30 frames a second for falling rain, snow, ice and gusts; 20 for slow scenes (clouds, sun, stars, fog, leaves)
  FX.iv = s.pr || s.wind ? 31 : 48;
}
/* Frost crystals growing in from the edges, drawn once per size */
function fxFrost(level) {
  const W = FX.w, H = FX.h, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
  g.strokeStyle = 'rgba(225,245,255,0.5)'; g.lineCap = 'round';
  const depth = level === 2 ? 46 : 32, branch = (x, y, ang, len, w, d) => { if (d > 3 || len < 3) return; const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); branch(x2, y2, ang + rnd(0.4, 0.8), len * 0.62, w * 0.7, d + 1); branch(x2, y2, ang - rnd(0.4, 0.8), len * 0.62, w * 0.7, d + 1); if (Math.random() < 0.5) branch(x2, y2, ang + rnd(-0.2, 0.2), len * 0.7, w * 0.7, d + 1); };
  const edge = (cnt, pos) => { for (let i = 0; i < cnt; i++) { const [x, y, a] = pos(Math.random()); branch(x, y, a + rnd(-0.5, 0.5), rnd(depth * 0.2, depth * 0.42), 1.1, 0); } };
  edge(W / 18, r => [r * W, 0, Math.PI / 2]); edge(W / 18, r => [r * W, H, -Math.PI / 2]); edge(H / 22, r => [0, r * H, 0]); edge(H / 22, r => [W, r * H, Math.PI]);
  [[0, 0, Math.PI / 4], [W, 0, Math.PI * 3 / 4], [0, H, -Math.PI / 4], [W, H, -Math.PI * 3 / 4]].forEach(([x, y, a]) => { for (let i = 0; i < 7; i++) branch(x, y, a + rnd(-0.7, 0.7), rnd(depth * 0.55, depth * 0.95), 1.5, 0); });
  const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); gr.addColorStop(0, 'rgba(200,235,255,0)'); gr.addColorStop(1, `rgba(200,235,255,${level === 2 ? 0.16 : 0.09})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return c;
}
function fxLoop(t) {
  FX.raf = 0; if (!FX.st || document.hidden) return;
  const dt = FX.last ? Math.min(0.06, (t - FX.last) / 1000) : 0.016, still = fxStill();
  if (FX.last && t - FX.last < FX.iv && !still) { FX.raf = requestAnimationFrame(fxLoop); return; }
  FX.last = t; fxDraw(t, still ? 0 : dt);
  if (!still) FX.raf = requestAnimationFrame(fxLoop); else FX.last = 0; // holding still: one frame, then the loop stops until something wakes it
}
function fxDraw(t, dt) {
  const s = FX.st, b = FX.b, f = FX.f, W = FX.w, H = FX.h, light = document.documentElement.classList.contains('light'), k = s.str;
  b.clearRect(0, 0, W, H);
  const ink = light ? '30,70,95' : '175,215,240';
  for (const a of FX.A) {
    if (a.t === 'cloud') { a.x += a.v * dt; if (a.v > 0 && a.x > W + 200 * a.s) a.x = -200 * a.s; if (a.v < 0 && a.x < -200 * a.s) a.x = W + 200 * a.s; fxCloud(b, a, light); }
    else if (a.t === 'sun') { const x = W * 0.86, y = H * 0.04, r = Math.min(W, H) * (a.hot ? 0.75 : 0.55), g = b.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,${a.hot ? 170 : 210},${a.hot ? 80 : 120},${(a.hot ? 0.30 : 0.18) * k})`); g.addColorStop(1, 'rgba(255,200,120,0)'); b.fillStyle = g; b.fillRect(0, 0, W, H);
      b.save(); b.translate(x, y); b.rotate(t / 24000); for (let i = 0; i < 12; i++) { b.rotate(Math.PI / 6); b.fillStyle = `rgba(255,220,150,${0.045 * k})`; b.beginPath(); b.moveTo(0, 0); b.lineTo(r * 1.1, -r * 0.06); b.lineTo(r * 1.1, r * 0.06); b.fill(); } b.restore(); }
    else if (a.t === 'star') { const al = (0.35 + 0.35 * Math.sin(t / 1000 * a.sp + a.ph)) * k; b.fillStyle = light ? `rgba(60,80,120,${al * 0.5})` : `rgba(235,245,255,${al})`; b.beginPath(); b.arc(a.x, a.y, a.r, 0, 6.3); b.fill(); }
    else if (a.t === 'moon') fxMoon(b, W * 0.84, H * 0.09, Math.min(W, H) * 0.045, light);
    else if (a.t === 'fog') { a.x += a.v * dt; if (a.x - a.r > W) a.x = -a.r; if (a.x + a.r < 0) a.x = W + a.r; const g = b.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.r); g.addColorStop(0, `rgba(${a.col},${a.a})`); g.addColorStop(1, `rgba(${a.col},0)`); b.fillStyle = g; b.fillRect(0, 0, W, H); }
  }
  if (FX.shoot && t > FX.shoot.next) { const sh = FX.shoot; if (!sh.x) Object.assign(sh, { x: rnd(0.1, 0.7) * W, y: rnd(0.02, 0.3) * H, life: 0 }); sh.life += dt; const p = sh.life / 0.9, x = sh.x + p * W * 0.35, y = sh.y + p * H * 0.12;
    const g = b.createLinearGradient(x, y, x - 60, y - 20); g.addColorStop(0, `rgba(255,255,255,${0.8 * (1 - p)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); b.strokeStyle = g; b.lineWidth = 1.4; b.beginPath(); b.moveTo(x, y); b.lineTo(x - 60, y - 20); b.stroke();
    if (p >= 1) FX.shoot = { next: t + rnd(9e3, 22e3) }; }
  for (const p of FX.P) {
    if (p.t === 'rain') { p.y += p.v * dt; p.x += p.v * p.sl * dt; if (p.y - p.l > H) { if (p.v > 600 && Math.random() < 0.35) p.sp = { x: p.x, y: H - rnd(0, H * 0.08), r: 0 }; p.y = rnd(-80, -10); p.x = rnd(-0.2, 1.2) * W; }
      b.strokeStyle = `rgba(${ink},${p.a})`; b.lineWidth = p.w; b.beginPath(); b.moveTo(p.x, p.y); b.lineTo(p.x - p.l * p.sl, p.y - p.l); b.stroke();
      if (p.sp) { p.sp.r += 40 * dt; b.strokeStyle = `rgba(${ink},${Math.max(0, 0.3 - p.sp.r / 30)})`; b.beginPath(); b.ellipse(p.sp.x, p.sp.y, p.sp.r, p.sp.r * 0.3, 0, 0, 6.3); b.stroke(); if (p.sp.r > 9) p.sp = null; } }
    else if (p.t === 'snow') { p.y += p.v * dt; p.ph += dt; p.x += (Math.sin(p.ph) * 14 + p.dr) * dt; if (p.y > H + 5) { p.y = -5; p.x = Math.random() * W; } if (p.x > W + 5) p.x = -5; if (p.x < -5) p.x = W + 5; b.fillStyle = light ? `rgba(120,150,175,${p.a})` : `rgba(240,248,255,${p.a})`; b.beginPath(); b.arc(p.x, p.y, p.r, 0, 6.3); b.fill(); }
    else if (p.t === 'pel') { if (p.b) { p.vy += 900 * dt; p.y += p.vy * dt; if (p.y > H + 5) { p.b = 0; p.y = rnd(-H, -5); p.x = Math.random() * W; } } else { p.y += p.v * dt; p.x += p.v * p.sl * dt; if (p.y > H - rnd(2, H * 0.06)) { p.b = 1; p.vy = -p.v * rnd(0.12, 0.22); } } b.fillStyle = light ? `rgba(90,120,145,${p.a})` : `rgba(235,245,255,${p.a})`; b.beginPath(); b.arc(p.x, p.y, p.r, 0, 6.3); b.fill(); }
    else if (p.t === 'mote') { p.x += p.v * dt; p.ph += dt; p.y += Math.sin(p.ph) * 6 * dt; if (p.x > W) p.x = 0; if (p.x < 0) p.x = W; b.fillStyle = `rgba(${p.col},${p.a})`; b.beginPath(); b.arc(p.x, p.y, p.r, 0, 6.3); b.fill(); }
    else if (p.t === 'gust') { p.x += p.v * dt; if (p.v > 0 && p.x - p.l > W) { p.x = -rnd(0, 200); p.y = Math.random() * H; } if (p.v < 0 && p.x + p.l < 0) { p.x = W + rnd(0, 200); p.y = Math.random() * H; } const g = b.createLinearGradient(p.x, p.y, p.x - Math.sign(p.v) * p.l, p.y); g.addColorStop(0, `rgba(${ink},${p.a})`); g.addColorStop(1, `rgba(${ink},0)`); b.strokeStyle = g; b.lineWidth = 1.2; b.beginPath(); b.moveTo(p.x, p.y); b.quadraticCurveTo(p.x - Math.sign(p.v) * p.l / 2, p.y - 3, p.x - Math.sign(p.v) * p.l, p.y); b.stroke(); }
    else if (p.t === 'leaf') { p.y += p.v * dt; p.ph += dt * 1.6; p.x += (Math.sin(p.ph) * 30 + p.dr) * dt; p.rot += p.vr * dt; if (p.y > H + 12) { p.y = -12; p.x = Math.random() * W; } if (p.x > W + 12) p.x = -12; if (p.x < -12) p.x = W + 12; fxLeaf(b, p); }
    else if (p.t === 'heart') { p.y -= p.v * dt; p.ph += dt; const x = p.x + Math.sin(p.ph) * 10; if (p.y < -12) { p.y = H + 12; p.x = Math.random() * W; } b.fillStyle = `rgba(255,95,140,${p.a})`; fxHeart(b, x, p.y, p.s); }
    else if (p.t === 'fly') { p.ph += dt * p.sp; p.x += (p.vx + Math.sin(p.ph * 1.7) * 10) * dt; p.y += (p.vy + Math.cos(p.ph * 1.3) * 8) * dt; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < H * 0.4 || p.y > H) p.vy *= -1; const al = Math.max(0, Math.sin(p.ph * 2.2)) ** 3; const g = b.createRadialGradient(p.x, p.y, 0, p.x, p.y, 7); g.addColorStop(0, `rgba(220,255,120,${0.9 * al})`); g.addColorStop(1, 'rgba(220,255,120,0)'); b.fillStyle = g; b.fillRect(p.x - 7, p.y - 7, 14, 14); }
    else if (p.t === 'bat') { p.x += p.v * dt; p.ph += dt * 9; if (p.x > W + 30) p.x = -30; if (p.x < -30) p.x = W + 30; const fl = Math.sin(p.ph) * p.s * 0.6, y = p.y + Math.sin(p.ph / 5) * 8; b.fillStyle = light ? 'rgba(40,30,60,.7)' : 'rgba(10,8,18,.85)'; b.beginPath(); b.moveTo(p.x, y); b.quadraticCurveTo(p.x - p.s * 0.6, y - fl, p.x - p.s * 1.4, y - fl * 0.4); b.quadraticCurveTo(p.x - p.s * 0.7, y + 1, p.x, y + 2); b.quadraticCurveTo(p.x + p.s * 0.7, y + 1, p.x + p.s * 1.4, y - fl * 0.4); b.quadraticCurveTo(p.x + p.s * 0.6, y - fl, p.x, y); b.fill(); }
  }
  // fireworks for the Fourth of July and New Year's Eve, at night
  if (FX.nextFw && t > FX.nextFw) { const x = rnd(0.15, 0.85) * W, y = rnd(0.1, 0.38) * H, cols = s.hol === 'july4' ? ['255,70,70', '255,255,255', '80,140,255'] : ['255,215,90', '255,255,255', '120,230,255', '255,120,200'], col = cols[Math.floor(Math.random() * cols.length)]; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, sp = rnd(50, 110); FX.fw.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, col }); } FX.nextFw = t + rnd(2500, 6000); }
  FX.fw = FX.fw.filter(q => { q.life += dt; q.vy += 40 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const al = Math.max(0, 1 - q.life / 1.6); b.fillStyle = `rgba(${q.col},${al * 0.9})`; b.fillRect(q.x - 1, q.y - 1, 2.2, 2.2); return al > 0; });
  // lightning: a bolt behind the cards and a quick flash in front
  if (FX.nextFlash && t > FX.nextFlash) { FX.flash = 1; FX.bolt = fxBolt(rnd(0.1, 0.9) * W, H); FX.bolt.until = t + 180; FX.nextFlash = t + (Math.random() < 0.3 ? rnd(120, 300) : rnd(4000, 12000)); }
  const fr = FX.flash > 0 || !!s.cold || !!s.heat || s.warn >= 3;
  if (fr || !FX.fClear) { f.clearRect(0, 0, W, H); FX.fClear = !fr; }
  if (fr !== FX.fVis) { FX.fVis = fr; FX.cf.style.visibility = fr ? '' : 'hidden'; }
  if (FX.bolt && t < FX.bolt.until) { b.strokeStyle = light ? 'rgba(90,70,160,.55)' : 'rgba(225,235,255,.85)'; b.lineWidth = 2; b.shadowColor = '#b9c9ff'; b.shadowBlur = 12; b.beginPath(); FX.bolt.pts.forEach(([x, y], i) => i ? b.lineTo(x, y) : b.moveTo(x, y)); b.stroke(); b.shadowBlur = 0; }
  if (FX.flash > 0) { f.fillStyle = `rgba(220,230,255,${0.16 * FX.flash * k})`; f.fillRect(0, 0, W, H); FX.flash = Math.max(0, FX.flash - dt * 5); }
  // front layer: frost edges, heat shimmer, warning glow
  if (s.cold) { if (!FX.frost) FX.frost = fxFrost(s.cold); f.globalAlpha = (s.cold === 2 ? 0.75 : 0.55) * Math.min(1, k + 0.2); f.drawImage(FX.frost, 0, 0, W, H); f.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { const ph = t / 900 + i * 1.7, x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * W, y = i % 2 ? 6 + (i * 13) % 30 : H - 80 - (i * 17) % 30, al = Math.max(0, Math.sin(ph)) ** 6; f.fillStyle = `rgba(255,255,255,${0.9 * al})`; f.fillRect(x - 1, y - 1, 2, 2); } }
  if (s.heat) { const g = f.createLinearGradient(0, H, 0, H * 0.6); g.addColorStop(0, `rgba(255,${s.heat === 2 ? 90 : 140},40,${(s.heat === 2 ? 0.16 : 0.10) * k})`); g.addColorStop(1, 'rgba(255,140,40,0)'); f.fillStyle = g; f.fillRect(0, H * 0.6, W, H * 0.4);
    f.lineWidth = 2; for (let j = 0; j < 5; j++) { const y0 = H - ((t / 18 + j * H * 0.09) % (H * 0.42)); f.strokeStyle = `rgba(255,190,110,${0.07 * k * (1 - (H - y0) / (H * 0.42))})`; f.beginPath(); for (let x = 0; x <= W; x += 12) { const y = y0 + Math.sin(x / 26 + t / 420 + j) * 4; x ? f.lineTo(x, y) : f.moveTo(x, y); } f.stroke(); } }
  if (s.warn >= 3) { const pu = 0.5 + 0.5 * Math.sin(t / 380), col = s.tor || s.warn >= 4 ? '200,70,255' : '255,60,60', g = f.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.72); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${(0.10 + 0.14 * pu) * Math.min(1, k + 0.3)})`); f.fillStyle = g; f.fillRect(0, 0, W, H); }
}
function fxCloud(b, a, light) {
  const c = a.dark ? (light ? '95,110,125' : '120,135,150') : (light ? '150,170,185' : '200,215,228'), r = 34 * a.s;
  [[0, 0, 1], [0.9, -0.25, 0.8], [1.7, 0.05, 0.9], [-0.8, 0.1, 0.75], [0.6, 0.35, 0.9]].forEach(([dx, dy, rr]) => { const x = a.x + dx * r, y = a.y + dy * r, g = b.createRadialGradient(x, y, 0, x, y, r * rr * 1.25); g.addColorStop(0, `rgba(${c},${a.a})`); g.addColorStop(1, `rgba(${c},0)`); b.fillStyle = g; b.beginPath(); b.arc(x, y, r * rr * 1.25, 0, 6.3); b.fill(); });
}
function fxMoon(b, x, y, r, light) {
  const m = moonNow(), wax = /Waxing|First/.test(m.name), il = m.ill / 100, dark = light ? 'rgb(196,205,222)' : 'rgb(28,38,56)', lit = light ? 'rgb(140,152,186)' : 'rgb(232,238,252)';
  const g = b.createRadialGradient(x, y, r, x, y, r * 4); g.addColorStop(0, `rgba(220,230,255,${light ? 0.08 : 0.14})`); g.addColorStop(1, 'rgba(220,230,255,0)'); b.fillStyle = g; b.beginPath(); b.arc(x, y, r * 4, 0, 6.3); b.fill();
  // dark disc, the lit half on the sunward side, then an ellipse that fills toward gibbous or eats back to a crescent
  b.fillStyle = dark; b.beginPath(); b.arc(x, y, r, 0, 6.3); b.fill();
  b.fillStyle = lit; b.beginPath(); b.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !wax); b.closePath(); b.fill();
  b.fillStyle = il > 0.5 ? lit : dark; b.beginPath(); b.ellipse(x, y, Math.abs(1 - 2 * il) * r, r, 0, 0, 6.3); b.fill();
}
function fxLeaf(b, p) {
  b.save(); b.translate(p.x, p.y); b.rotate(p.rot); b.globalAlpha = p.a; b.fillStyle = p.c;
  if (p.kind === 'petal') { b.beginPath(); b.ellipse(0, 0, p.s * 0.5, p.s * 0.28, 0, 0, 6.3); b.fill(); }
  else if (p.kind === 'clover') { for (let i = 0; i < 3; i++) { b.rotate(2.094); b.beginPath(); b.arc(0, -p.s * 0.32, p.s * 0.3, 0, 6.3); b.fill(); } }
  else { b.beginPath(); b.moveTo(0, -p.s); b.quadraticCurveTo(p.s * 0.7, -p.s * 0.2, 0, p.s); b.quadraticCurveTo(-p.s * 0.7, -p.s * 0.2, 0, -p.s); b.fill(); b.strokeStyle = 'rgba(80,30,10,.5)'; b.lineWidth = 0.6; b.beginPath(); b.moveTo(0, -p.s); b.lineTo(0, p.s); b.stroke(); }
  b.restore();
}
function fxHeart(b, x, y, s) { b.beginPath(); b.moveTo(x, y + s * 0.35); b.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.45, y - s, x, y - s * 0.45); b.bezierCurveTo(x + s * 0.45, y - s, x + s, y - s * 0.3, x, y + s * 0.35); b.fill(); }
function fxBolt(x, H) { const pts = [[x, 0]]; let y = 0; while (y < H * rnd(0.35, 0.6)) { y += rnd(14, 34); x += rnd(-22, 22); pts.push([x, y]); } return { pts }; }
const fxDecoPos = () => { const el = document.getElementById('deco'), top = document.querySelector('header.top'); if (!el || !top) return; const bn = document.querySelector('.banner.on'); el.style.top = Math.max(0, Math.round((bn && bn.offsetHeight ? bn : top).getBoundingClientRect().bottom)) + 'px'; };
/* Seasonal decorations hung under the top bar: holiday lights, icicles, flowers, bunting, leaves, pumpkin lights */
function fxDeco(se, force) {
  const top = document.querySelector('header.top'); if (!top) return;
  let el = document.getElementById('deco');
  const kind = !se ? '' : se.hol === 'xmas' ? 'lights' : se.hol === 'newyear' ? 'confetti' : se.hol === 'valentine' ? 'hearts' : se.hol === 'stpat' ? 'clovers' : se.hol === 'july4' ? 'bunting' : se.hol === 'halloween' ? 'pumpkins' : { winter: 'icicles', spring: 'flowers', summer: 'summer', autumn: 'leaves' }[se.season];
  if (!kind) { if (el) el.remove(); FX.deco = ''; return; }
  // Hang below the top bar, or below the alert banner when one is showing, so alert text stays clear
  const bn = document.querySelector('.banner.on'), y = Math.round((bn && bn.offsetHeight ? bn : top).getBoundingClientRect().bottom);
  if (el) el.style.top = Math.max(0, y) + 'px';
  const W = top.clientWidth || innerWidth, key = kind + W;
  if (FX.deco === key && el && !force) return;
  FX.deco = key; if (!el) { el = document.createElement('div'); el.id = 'deco'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  const n = Math.max(8, Math.round(W / 34)), step = W / n, wire = `<path class="dw" d="M0 3 ${Array.from({ length: n }, (_, i) => `Q${(i + 0.5) * step} 15 ${(i + 1) * step} 3`).join(' ')}"/>`;
  const at = i => [(i + 0.5) * step, 9 + 0.5];
  let g = '';
  if (kind === 'lights' || kind === 'pumpkins') { const cols = kind === 'lights' ? ['#ff3b3b', '#2fd47a', '#ffd23f', '#3fb6ff', '#ff8a1f', '#c45cff'] : ['#ff8a1f', '#c45cff', '#ff8a1f', '#7cff5a']; g = wire + Array.from({ length: n }, (_, i) => { const [x, y] = at(i), c = cols[i % cols.length]; return kind === 'lights' ? `<g class="bulb" style="--d:${(i % 5) * 0.4}s;--c:${c}"><rect x="${x - 1.6}" y="${y - 1}" width="3.2" height="3" fill="#3a4a40"/><ellipse cx="${x}" cy="${y + 6}" rx="3.4" ry="5" fill="${c}"/></g>` : `<g class="bulb" style="--d:${(i % 4) * 0.5}s;--c:${c}"><ellipse cx="${x}" cy="${y + 6}" rx="5.2" ry="4.4" fill="${c}"/><path d="M${x} ${y + 1.5}v2" stroke="#2f6b2f" stroke-width="1.6"/></g>`; }).join(''); }
  else if (kind === 'icicles') g = `<path d="M0 0H${W}V2H0Z" fill="rgba(220,240,255,.55)"/>` + Array.from({ length: n * 2 }, (_, i) => { const x = (i + 0.5) * step / 2, l = 5 + ((i * 7919) % 13); return `<path class="ice" style="--d:${(i % 7) * 0.6}s" d="M${x - 2.4} 1L${x + 2.4} 1L${x} ${l + 2}Z"/>`; }).join('');
  else if (kind === 'flowers' || kind === 'leaves' || kind === 'clovers' || kind === 'hearts' || kind === 'confetti') {
    const vine = `<path class="dv" d="M0 4 ${Array.from({ length: n }, (_, i) => `Q${(i + 0.5) * step} 10 ${(i + 1) * step} 4`).join(' ')}"/>`;
    g = vine + Array.from({ length: n }, (_, i) => { const [x] = at(i), y = 8;
      if (kind === 'flowers') { const c = ['#ff8fc0', '#ffd23f', '#c59bff', '#ffffff'][i % 4]; return `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(r => `<ellipse rx="2.2" ry="3.6" cy="-3" transform="rotate(${r})" fill="${c}"/>`).join('')}<circle r="1.8" fill="#ffb02e"/></g>`; }
      if (kind === 'leaves') { const c = ['#d9661f', '#c2401c', '#e0a12a', '#a8501b'][i % 4]; return `<path transform="translate(${x} ${y + 2}) rotate(${(i % 2 ? 1 : -1) * 25})" d="M0 -6Q5 -1 0 6Q-5 -1 0 -6Z" fill="${c}"/>`; }
      if (kind === 'clovers') return `<g transform="translate(${x} ${y + 2})" fill="#2fb34a">${[0, 120, 240].map(r => `<circle r="2.6" cy="-2.8" transform="rotate(${r})"/>`).join('')}</g>`;
      if (kind === 'hearts') return `<path transform="translate(${x} ${y + 3}) scale(.55)" d="M0 6C-10-2-5-11 0-5C5-11 10-2 0 6Z" fill="${['#ff5a8a', '#ff9ab8', '#ff3b6b'][i % 3]}"/>`;
      return Array.from({ length: 3 }, (_, j) => `<rect class="cf" style="--d:${((i + j) % 6) * 0.35}s" x="${x - 6 + j * 5}" y="${y + (j % 2) * 3}" width="2.6" height="5" fill="${['#ffd23f', '#3fe0ff', '#ff6bd0', '#ffffff'][(i + j) % 4]}" transform="rotate(${(j - 1) * 30} ${x - 6 + j * 5} ${y})"/>`).join('');
    }).join('');
  }
  else if (kind === 'bunting' || kind === 'summer') { const cols = kind === 'bunting' ? ['#e23b3b', '#ffffff', '#2f6fe0'] : ['#3fe0ff', '#ffd23f', '#ff8a1f', '#2fd47a']; g = wire + Array.from({ length: n }, (_, i) => { const x = (i + 0.5) * step; return `<path d="M${x - step * 0.32} 6L${x + step * 0.32} 6L${x} 18Z" fill="${cols[i % cols.length]}" opacity=".9"/>`; }).join(''); }
  el.className = 'deco-' + kind; el.style.top = Math.max(0, y) + 'px';
  el.innerHTML = `<svg width="${W}" height="24" viewBox="0 0 ${W} 24">${g}</svg>`;
}
let CRUMB = '';
function render() {
  if (FSDRAG) { clearTimeout(typeT); typeT = setTimeout(render, 700); return; }
  const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && /^(text|textarea)$/.test(ae.type) && ae.closest('#main')) { clearTimeout(typeT); typeT = setTimeout(render, 1500); return; }
  { const c = tab === 'radar' ? 'radar/' + (PREFS.rmode || 'map') : tab; if (c !== CRUMB) { CRUMB = c; nat('crumb', c); } }
  let D; try { D = derive(); D_cur = D; } catch (e) { $('#main').innerHTML = card('Engine fault', `<p class="empty">${esc(e.message)}</p>`); return; }
  try { fxUpdate(D); } catch (e) { console.log('fx: ' + e.message); }
  const sh = shelterTarget(D);
  if (sh && tab !== 'shelter' && !SHOWN.includes(sh.id)) { SHOWN.push(sh.id); store.set('shown', SHOWN.slice(-40)); tab = 'shelter'; try { history.replaceState(null, '', '#shelter'); } catch (e) {} window.scrollTo(0, 0); }
  const cr = tab === 'shelter' ? null : nat('lastCrash');
  if (tab !== 'radar' && MWRAP && MWRAP.classList.contains('full')) mFull(false);
  const view = !LX() && !['settings', 'setup', 'loc'].includes(tab) ? vNoLoc : VIEWS[tab];
  const page = view(D), onmap = page === MSLOT, html = onmap ? page : (cr ? card('Problem report', `<p class="sm">The app hit a problem. Screenshot this and send it to Claude so it can be fixed.</p><pre>${esc(cr)}</pre><button class="btn" data-act="clearcrash">Dismiss</button>`) : '') + page;
  if (html !== lastHTML) { const m = $('#main'), sl = document.getElementById('mapslot'); if (sl && sl === m.firstElementChild && sl.firstChild && html.startsWith(MSLOT)) { while (sl.nextSibling) sl.nextSibling.remove(); sl.insertAdjacentHTML('afterend', html.slice(MSLOT.length)); } else m.innerHTML = html; lastHTML = html; }
  document.documentElement.classList.toggle('onmap', onmap); barSync();
  if (TL.play && !mapOpen()) tlPlay(false);
  if (tab === 'radar') { mapAttach(D); const sl = $('#radslot'), want = radSrc(); if (sl) { if (RIMG.dataset.src !== want) { RIMG.dataset.src = want; RIMG.src = want; } if (RIMG.parentNode !== sl) sl.prepend(RIMG); } }
  document.querySelectorAll('nav.cmd button').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); { const g = $('#gear'); if (g) g.classList.toggle('on', tab === 'settings'); }
  const bd = $('#bd');
  if (D.metro.length) { bd.hidden = false; bd.textContent = D.metro.length; bd.style.background = `var(--l${Math.max(...D.metro.map(p => p.lv))})`; } else bd.hidden = true;
  liveUI();
  try { pushWidget(D); } catch (e) {}
}
let JUMPTO = null;
function go(t) { try { document.activeElement && document.activeElement.blur && document.activeElement.blur(); } catch (e) {} if (t === 'meso') { t = 'more'; GOPEN['g-disc'] = true; JUMPTO = 'g-disc'; } if (!VIEWS[t]) t = 'weather'; if (t === 'settings' && tab !== 'settings' && !KEEPSSEC) SSEC = null; KEEPSSEC = false; const ch = t !== tab; tab = t; if (t === 'radar' && Date.now() - radT > 110000) radT = Date.now(); try { history.replaceState(null, '', '#' + t); } catch (e) {} if (ch) window.scrollTo(0, 0); render(); if (JUMPTO) { const el = document.getElementById(JUMPTO); JUMPTO = null; if (el) el.scrollIntoView({ block: 'start' }); } if (JFOCUS) { JFOCUS = false; const j = $('#jtext'); if (j) j.focus(); } }
App.go = go;
App.me = j => { if (j && isFinite(j.lat)) { const moved = !ME || miles(ME.lat, ME.lon, j.lat, j.lon) >= 1; ME = j; if (FOLLOW) { resolve(false); if (moved) run(JOBS[0]); } queue(); } };
App.perm = () => { FOLLOW = nat('follow') === true; lastHTML = ''; render(); };
App.resume = () => { powRead(); fxWake(); fxStillSync(); if (FOLLOW && (!ME || Date.now() - ME.t > 2 * 6e4)) nat('locate'); if (tab === 'radar' && Date.now() - radT > 110000) { radT = Date.now(); queue(); } tick(false); run(JOBS[0]); };
$('#nav').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) go(b.dataset.t); });
$('#rf').addEventListener('click', () => tick(true));
{ const g = $('#gear'); if (g) g.addEventListener('click', () => { SSEC = null; KEEPSSEC = true; go('settings'); window.scrollTo(0, 0); }); }
$('#banner').addEventListener('click', () => { $('#banner').classList.remove('on'); fxDecoPos(); go('alerts'); });
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t !== tab && VIEWS[t]) go(t); });
$('#main').addEventListener('click', e => {
  const gs = e.target.closest('details.grp > summary'); if (gs) { const d = gs.parentNode; GOPEN[d.dataset.g] = !d.open; store.set('grp', GOPEN); lastHTML = ''; setTimeout(render, 0); return; }
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
  if (a === 'ctog') { const ln = e.target.closest('a'); if (ln) return; ccTog(b.dataset.k); lastHTML = ''; render(); return; }
  if (a === 'ex') { const k = b.dataset.k; EXO.has(k) ? EXO.delete(k) : EXO.add(k); lastHTML = ''; render(); return; }
  if (a === 'share') { const f = SHR[b.dataset.k]; if (f) { const [t, x] = f(); shareTxt(t, x); } return; }
  if (a === 'chgok') { CHG.dis = true; chgSeen(); lastHTML = ''; render(); return; }
  if (a === 'jumpto' && b.dataset.tab === 'settings') { SSEC = 'news'; KEEPSSEC = true; go('settings'); KEEPSSEC = false; window.scrollTo(0, 0); return; }
  if (a === 'jumpto') { const g = b.dataset.g, id = b.dataset.id; if (g) { GOPEN[g] = true; store.set('grp', GOPEN); } if (ccSet().has(id)) ccTog(id); JUMPTO = id; if (tab !== b.dataset.tab) go(b.dataset.tab); else { lastHTML = ''; render(); const el = document.getElementById(id); JUMPTO = null; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (jourAct(a, b)) return;
  if (backupAct(a)) return;
  if (a === 'ordmv') { const o = topOrder(), i = o.indexOf(b.dataset.t), j = i + +b.dataset.k; if (i >= 0 && j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; PREFS.order = o; savePrefs(); lastHTML = ''; render(); } return; }
  if (a === 'wview') { const w = WATCH()[+b.dataset.t]; if (!w) return; PREFS.rmode = 'map'; savePrefs(); go('radar'); setTimeout(() => { try { if (MAP) MAP.setView([+w.lat, +w.lon], 9); } catch (er) {} }, 400); return; }
  if (a === 'qkmap') { PREFS.mo = Object.assign({}, PREFS.mo, { qk: true }); PREFS.rmode = 'map'; savePrefs(); go('radar'); return; }
  if (MAP && /^m(panel|help|shut|full|home|zoom|spd|fl|day)$|^fplay$/.test(a) && mapAct(a, b)) return;
  if (a === 'mdopen') { MDOPEN = +b.dataset.t; OPEN.add('md' + MDOPEN); if (MAP) MAP.closePopup(); go('euro'); setTimeout(() => { const e = document.getElementById('md-' + MDOPEN); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 400); return; }
  if (a === 'mdmap') { MDFOCUS = +b.dataset.t; PREFS.rmode = 'map'; PREFS.mf = 'radar'; savePrefs(); go('radar'); return; }
  if (a === 'mdtext') { const m = mdAll().find(x => x.id === +b.dataset.t); if (m) { if (window.NativeNet && NativeNet.text) NativeNet.text(m.text); else shareTxt(`Metroid discussion ${m.id}`, m.text); } return; }
  if (a === 'wxtext') { const f = SHR.wx; if (f) { const x = f()[1]; if (window.NativeNet && NativeNet.text) NativeNet.text(x); else shareTxt('Weatherman report', x); } return; }
  if (a === 'wxroll') { WXSEED++; lastHTML = ''; render(); toast('Fresh jokes, same forecast'); return; }
  if (a === 'wxhide') { if (!PREFS.hide.includes('wx')) PREFS.hide.push('wx'); savePrefs(); lastHTML = ''; render(); toast('Hidden. Turn it back on in Settings › What shows'); return; }
  if (a === 'wtext') { const w = WATCH()[+b.dataset.t], x = w && (ST.walerts.d || {})[wkey(w)]; if (x && x.length) { const t = x.reduce((m, y) => y.lv > m.lv ? y : m); const msg = `${t.ev} for ${w.n} until ${tm(t.ends)}.${t.lv >= 3 ? " Please take shelter if you're there." : ' Keep an eye on the weather.'}`; if (window.NativeNet && NativeNet.share) NativeNet.share('Text', msg); else shareTxt('Text', msg); } return; }
  if (a === 'wdel') { PREFS.watch = WATCH().filter((w, i) => i !== +b.dataset.t); savePrefs(); watchSync(); lastHTML = ''; render(); return; }
  if (a === 'wadd') { watchAdd(WRES[+b.dataset.t]); return; }
  if (a === 'wrec') { watchAdd((PREFS.recent || [])[+b.dataset.t]); return; }
  if (a === 'where') { const L = LX(); if (L) watchAdd({ n: FOLLOW && ME && ME.name ? ME.name : LN(), lat: L.lat, lon: L.lon }); return; }
  if (prAct(a, b)) return;
  if (a === 'meshnow') { MESHREQ = true; run(JOBS.find(j => j.k === 'mesh')); render(); return; }
  if (a === 'qpenow') { QPEREQ = true; ST.qpe.at = 0; run(JOBS.find(j => j.k === 'qpe')); render(); return; }
  if (a === 'go') go(b.dataset.t);
  else if (a === 'jump') { const id = b.dataset.id; if (ccSet().has(id)) { ccTog(id); lastHTML = ''; render(); } let el = document.getElementById(id); if (el && el.tagName === 'DETAILS' && !el.open) { GOPEN[el.id] = true; store.set('grp', GOPEN); lastHTML = ''; render(); el = document.getElementById(id); } if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (a === 'bgloc') { nat('askBgLoc'); }
  else if (a === 'sset') { SSEC = b.dataset.t || null; KEEPSSEC = true; if (tab !== 'settings') go('settings'); else { lastHTML = ''; render(); } window.scrollTo(0, 0); }
  else if (a === 'fx') { const k = b.dataset.k, v = b.dataset.t, p = FXP(); if (k === 'on' || k === 'deco') p[k] = v === '1'; else p[k] = v; if (k === 'prev' || k === 'dprev') p.at = Date.now(); PREFS.fx = p; savePrefs(); FX.key = ''; render(); fxStillSync(); }
  else if (a === 'look' && b.dataset.k === 'ts') { nat('setTextScale', +b.dataset.t); render(); }
  else if (a === 'look' && b.dataset.k === 'ex') { PREFS.ex = b.dataset.t; savePrefs(); lastHTML = ''; render(); }
  else if (a === 'ccall') { CC = new Set(); store.set('cc', []); b.textContent = 'Done'; lastHTML = ''; }
  else if (a === 'look') { const k = b.dataset.k, v = b.dataset.t; if (k === 'theme') PREFS.theme = v; else if (k === 'col') PREFS.color = v; else PREFS.units = Object.assign({}, U(), { [k]: k === 'h24' ? v === 'true' : v }); savePrefs(); mkFmt(); applyTheme(); nat('setUnits', U().t || 'F', U().w || 'mph', !!U().h24); mapSig = ''; lastSnap = ''; render(); }
  else if (a === 'cadd') { const r = CRES[+b.dataset.t]; if (r) setPlace(r); }
  else if (a === 'recent') { const r = (PREFS.recent || [])[+b.dataset.t]; if (r) setPlace(r); }
  else if (a === 'lmode') { setMode(b.dataset.t === 'gps'); }
  else if (a === 'asknotif') { nat('askNotif'); }
  else if (a === 'setupdone') { PREFS.setupDone = true; savePrefs(); nat('setupDone', true); go(PREFS.start || 'weather'); }
  else if (a === 'nonudge') { PREFS.setupNudge = false; savePrefs(); nat('setupDone', true); render(); }
  else if (a === 'updcheck') { UPDBUSY = true; nat('updateCheck', true); lastHTML = ''; render(); }
  else if (a === 'snooze') { nat('snooze', +b.dataset.t); setTimeout(render, 300); }
  else if (a === 'showltg') { PREFS.mo = Object.assign({}, PREFS.mo, { ltg: true }); PREFS.rmode = 'map'; savePrefs(); go('radar'); }
  else if (a === 'hz') { const k = b.dataset.k; nat('setHazard', k, k === 'notifyAll' ? String(b.dataset.t === '1') : b.dataset.t); if (k === 'autoKinds') autoCheck(); render(); }
  else if (a === 'askbat') { nat('askBattery'); }
  else if (a === 'speaktest') { nat('speakTest'); }
  else if (a === 'checknow') { nat('checkNow'); b.textContent = 'Checking…'; }
  else if (a === 'health') { SSEC = 'health'; KEEPSSEC = true; go('settings'); }
  else if (a === 'testcd') { nat('testCountdown'); }
  else if (a === 'thr') { const i = +b.dataset.t; THSEL = THSEL === i ? null : i; render(); }
  else if (a === 'ml') { const k = b.dataset.t; PREFS.mo = Object.assign({}, PREFS.mo, { [k]: !mlOn(k) }); savePrefs(); render(); if (MAP) { const o = document.getElementById('mpanel'); if (o && !o.hidden) mPanel(true); if (k === 'flow' || k === 'lbl') mSync(); if (k === 'rot' && mlOn(k)) tick(); } }
  else if (a === 'rmode') { mPanelShut(); PREFS.rmode = b.dataset.t; savePrefs(); render(); }
  else if (a === 'clearcrash') { nat('clearCrash'); render(); }
  else if (a === 'silence') { nat('silence'); b.textContent = 'Alarm silenced'; }
  else if (a === 'safe') { nat('silence'); if (!SHOWN.includes(b.dataset.t)) SHOWN.push(b.dataset.t); store.set('shown', SHOWN.slice(-40)); go('weather'); }
  else if (a === 'oset') { nat('openSetting', b.dataset.t); }
  else if (a === 'testalarm') { nat('alarm', 'TEST: Tornado warning alarm', 'This is only a test of the Metroid Weather tornado alarm. Tap to open the shelter screen.'); }
  else if (a === 'storm') { const hrs = +b.dataset.t; if (hrs) nat('stormStart', hrs); else nat('stormStop'); setTimeout(render, 600); }
  else if (a === 'morning') { nat('setMorning', +b.dataset.t); render(); }
  else if (a === 'mnow') { nat('morningNow'); b.textContent = 'Sent. Check your notifications'; }
  else if (a === 'radar') { PREFS.radar = b.dataset.t; savePrefs(); render(); }
  else if (a === 'loop') { PREFS.loop = b.dataset.t === '1'; savePrefs(); render(); }
  else if (a === 'start') { PREFS.start = b.dataset.t; savePrefs(); render(); }
  else if (a === 'showall') { PREFS.hide = []; PREFS.show = Object.fromEntries(Object.keys(XT).map(k => [k, true])); savePrefs(); lastHTML = ''; render(); toast('Everything is on'); }
  else if (a === 'simple') { PREFS.hide = HIDE0.slice(); PREFS.show = {}; PREFS.order = []; savePrefs(); lastHTML = ''; render(); toast('Back to the simple layout'); }
  else if (a === 'maplay') { PREFS.rmode = 'map'; savePrefs(); go('radar'); setTimeout(() => mPanel(true), 300); }
  else if (a === 'bg') { nat('setBg', !nat('bgEnabled')); render(); }
  else if (a === 'desktest') { nat('deskTest'); }
  else if (a === 'testend') { nat('pushEnded', 'test-end', 'TEST: Tornado Warning ended', 'This is a test. When a warning ends, the app says so like this and lists what is still in effect.', 'This is a test. Tornado Warning has ended.'); }
  else if (a === 'test') { nat('push', 'test-' + Date.now(), 'Metroid Weather test alert', 'Notifications are working. New NWS alerts for your location will look like this.'); nat('vibrate'); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS' && d.dataset.k) d.open ? OPEN.add(d.dataset.k) : OPEN.delete(d.dataset.k); }, true);
let y0 = null; const ptr = $('#ptr');
addEventListener('touchstart', e => { y0 = scrollY <= 0 && !(e.target.closest && e.target.closest('.map')) ? e.touches[0].clientY : null; }, { passive: true });
function hScrub(e) {
  const svg = e.target.closest && e.target.closest('#hchart'); if (!svg || !HC) return;
  const r = svg.getBoundingClientRect(); if (!r.width) return;
  const vx = (e.clientX - r.left) * HC.W / r.width, i = Math.max(0, Math.min(HC.n - 1, Math.floor((vx - HC.L) / HC.st))), h = HC.H[i];
  if (!h || i === HC.i) return; HC.i = i; HSEL = h.t;
  const g = svg.querySelector('#hcur'); if (g) { g.setAttribute('transform', `translate(${HC.X(i).toFixed(1)} 0)`); g.querySelector('circle').setAttribute('cy', HC.yT(h.T).toFixed(1)); }
  const rd = $('#hrd'); if (rd) rd.innerHTML = hrdTxt(h);
}
$('#main').addEventListener('pointerdown', hScrub);
$('#main').addEventListener('pointerdown', e => { if (e.target.id === 'fslide') { FSDRAG = true; if (TL.play) tlPlay(false); } });
addEventListener('pointerup', () => { FSDRAG = false; });
addEventListener('pointercancel', () => { FSDRAG = false; });
$('#main').addEventListener('pointermove', hScrub);
$('#main').addEventListener('input', e => { if (e.target.id === 'fslide') { const S = tlStops(); TL.t = (S[+e.target.value] || S[0]).t; mSync(); return; } if (e.target.id === 'csearch') { const r = $('#cres'); if (r) r.innerHTML = cresHTML(e.target.value); return; } if (e.target.id === 'wsearch') { const r = $('#wres'); if (!GZ) gazLoad().then(() => { const q = $('#wsearch'), r2 = $('#wres'); if (q && r2) r2.innerHTML = wresHTML(q.value); }).catch(() => {}); if (r) r.innerHTML = wresHTML(e.target.value); return; } if (e.target.id === 'jtext') { JDRAFT = e.target.value; return; } if (e.target.id === 'safe') { PREFS.safe = e.target.value.slice(0, 400); savePrefs(); } });
let rzT = 0; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(render, 200); });
addEventListener('touchmove', e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; ptr.style.height = dy > 20 ? Math.min(40, dy / 3) + 'px' : '0'; }, { passive: true });
addEventListener('touchend', () => { if (y0 == null) return; const hgt = parseFloat(ptr.style.height) || 0; ptr.style.height = '0'; y0 = null; if (hgt >= 30) tick(true); });
loadCache();
FOLLOW = nat('follow') === true; try { ME = JSON.parse(nat('me') || 'null'); } catch (e) { ME = null; }
if (FOLLOW) nat('locate');
resolve(false); syncLoc();
setInterval(() => { if (FOLLOW && document.visibilityState !== 'hidden') nat('locate'); }, 5 * 6e4);
setInterval(() => { if (document.visibilityState !== 'hidden') nat('scan'); }, 5 * 6e4);
App.scan = () => queue();
powRead(); applyTheme(); nat('setUnits', U().t || 'F', U().w || 'mph', !!U().h24);
nat('setAlarm', PREFS.alarm !== false);
watchSync();
if (FIRST) store.set('seenVer', CHANGES[0].v); // a new install has nothing to catch up on
function gearDot() { const g = $('#gear'); if (g) g.classList.toggle('newdot', newsUnseen()); }
gearDot();
render(); tick(true);
setInterval(() => { if (document.visibilityState !== 'hidden' && ltgClock() && (tab === 'weather' || tab === 'more')) render(); }, 30000);
setInterval(() => tick(false), 10000);
setInterval(queue, 60000);
setInterval(() => { powRead(); fxStillSync(); if (thmNow() !== THMK) { applyTheme(); lastHTML = ''; queue(); } }, 60000); // the theme changes at midnight on its own
setInterval(() => { if (!FX.idle && Date.now() - FX.touch > 120e3) { FX.idle = true; fxStillSync(); } }, 15000);
setInterval(() => { if (tab === 'radar' && document.visibilityState !== 'hidden') { radT = Date.now(); TL.at = 0; render(); } }, 120000);
/* 4.6: Enter or Space on a folding title works like a tap (keyboards, switch access) */
$('#main').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); } });
$('#main').addEventListener('change', e => {
  const alm = e.target.closest('input[data-alm="bred"]'); if (alm) { ALMBRED = alm.value; lastHTML = ''; render(); return; }
  const hzc = e.target.closest('input[data-hz]'); if (hzc) { nat('setHazard', hzc.dataset.hz, String(hzc.checked)); if (hzc.dataset.hz === 'autoStorm') { autoCheck(); render(); } return; }
  const cd = e.target.closest('input[data-pref="countdown"]'); if (cd) { nat('setCountdown', cd.checked); if (!cd.checked) nat('countdown', '[]'); else if (ST.alerts.d) onAlerts(); return; }
  const dk = e.target.closest('input[data-desk]'); if (dk) { nat('deskSet', dk.dataset.desk, dk.checked); lastHTML = ''; render(); return; }
  const bgc = e.target.closest('input[data-pref="bg"]'); if (bgc) { nat('setBg', bgc.checked); return; }
  const xs = e.target.closest('input[data-show]'); if (xs) { PREFS.show = Object.assign({}, PREFS.show, { [xs.dataset.show]: xs.checked }); savePrefs(); lastHTML = ''; render(); return; }
  const fxs = e.target.closest('input[data-fx]'); if (fxs) { PREFS.fx = Object.assign(FXP(), { [fxs.dataset.fx]: fxs.checked }); savePrefs(); FX.key = ''; lastHTML = ''; render(); fxStillSync(); return; }
  const wf = e.target.closest('input[data-pref="wifiOnly"]'); if (wf) { PREFS.wifiOnly = wf.checked; savePrefs(); return; }
  const pa = e.target.closest('input[data-pref="alarm"]'); if (pa) { PREFS.alarm = pa.checked; savePrefs(); nat('setAlarm', pa.checked); return; } const c = e.target.closest('input[data-sec]'); if (!c) return; const id = c.dataset.sec; PREFS.hide = c.checked ? PREFS.hide.filter(x => x !== id) : [...new Set([...PREFS.hide, id])]; savePrefs(); lastHTML = ''; render(); });
}
