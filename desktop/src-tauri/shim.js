/* Metroid Weather for Windows: stands in for the Android bridge (window.NativeNet), so app.js runs unchanged.
   Settings that the phone keeps on the Java side live here in localStorage ('mwDesk') and are pushed to Rust,
   which checks alerts in the background. Rust answers back through window.__mwPoll and window.__mwAlarm. */
(() => {
  if (window.NativeNet) return;
  const MW = window.__MW || { v: '', c: 0 };
  const inv = (cmd, args) => { try { return window.__TAURI_INTERNALS__.invoke(cmd, args || {}); } catch (e) { return Promise.reject(e); } };
  const KEY = 'mwDesk';
  const HZK = ['lv_warn', 'lv_watch', 'lv_adv', 'lv_other', 'cat_severe', 'cat_flood', 'cat_winter', 'cat_temp', 'cat_wind', 'cat_fire', 'cat_air', 'cat_tropical', 'cat_other', 'endOn'];
  const DEF = { bg: true, snooze: 0, alarm: true, autoUpdate: true, tray: true, autostart: false, ts: 100, loc: null };
  HZK.forEach(k => { DEF[k] = true; });
  let P;
  try { P = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { P = Object.assign({}, DEF); }
  let syncT = 0;
  const sync = () => {
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      const L = P.loc && isFinite(P.loc.lat) && isFinite(P.loc.lon) ? P.loc : null, kinds = {};
      HZK.forEach(k => { kinds[k] = P[k] !== false; });
      inv('set_prefs', { prefs: { bg: !!P.bg, snooze: +P.snooze || 0, alarm: P.alarm !== false, tray: P.tray !== false, hasLoc: !!L, lat: L ? +L.lat : 0, lon: L ? +L.lon : 0, name: (L && L.name) || '', kinds } }).catch(() => {});
    }, 60);
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} sync(); };
  const app = (n, ...a) => { const f = window.App && window.App[n]; if (typeof f === 'function') { try { f(...a); } catch (e) { console.error(e); } } };
  const say = t => { if (typeof window.toast === 'function') window.toast(t); };
  const redraw = () => { try { if (typeof window.render === 'function') window.render(); } catch (e) {} };
  const notify = (title, body) => inv('notify', { title: String(title || 'Metroid Weather'), body: String(body || '') }).catch(() => {});
  const openUrl = u => inv('open_url', { url: String(u) }).catch(() => say("Couldn't open that link"));
  function copy(t, msg) {
    const done = () => say(msg);
    const old = () => {
      try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); done(); } catch (e) { say("Couldn't copy it"); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(String(t)).then(done, old); else old();
  }

  /* Tornado alarm: a loud rising and falling siren until it's silenced (at most 3 minutes). */
  let AC = null, alT = 0;
  function siren(on) {
    clearTimeout(alT);
    if (!on) { if (AC) { try { AC.close(); } catch (e) {} AC = null; inv('alarm_done').catch(() => {}); } return; }
    if (AC) return;
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
      o.type = 'sawtooth'; o.frequency.value = 880;
      lfo.type = 'triangle'; lfo.frequency.value = 0.35; lg.gain.value = 360;
      lfo.connect(lg); lg.connect(o.frequency);
      g.gain.value = 0.55; o.connect(g); g.connect(AC.destination);
      o.start(); lfo.start();
      if (AC.resume) AC.resume();
      alT = setTimeout(() => siren(false), 3 * 6e4);
    } catch (e) { AC = null; }
  }
  window.__mwAlarm = o => { siren(true); app('go', 'shelter'); app('resume'); };

  /* Last background check, for Settings → Alert notifications. */
  let POLL = null;
  window.__mwPoll = s => { POLL = s; };

  /* App updates: the same GitHub release as the phone, but the Windows installer. */
  const REL = 'https://api.github.com/repos/Witheredxfoxy/Metroid-Weather/releases/tags/latest';
  const SETUP = 'MetroidWeather-Windows-Setup.exe';
  const DL = 'https://github.com/Witheredxfoxy/Metroid-Weather/releases/download/latest/' + SETUP;
  const res = (state, msg) => ({ state, msg, have: MW.v, at: Date.now() });
  function updCheck(user) {
    if (!user && (P.autoUpdate === false || Date.now() - (+P.updAt || 0) < 6 * 36e5)) return;
    P.updAt = Date.now(); save();
    inv('http_get', { url: REL }).then(([code, body]) => {
      let r;
      if (code === 404) r = res('error', 'No release published yet.');
      else if (code !== 200) r = res('error', code < 0 ? "Couldn't check GitHub: " + body : 'GitHub answered ' + code + '.');
      else {
        const j = JSON.parse(body), notes = j.body || '', mc = /versionCode:\s*(\d+)/.exec(notes), mn = /versionName:\s*([0-9][0-9.]*)/.exec(notes);
        const win = (j.assets || []).some(a => a.name === SETUP);
        if (!mc) r = res('error', "The release doesn't say its version yet. Open GitHub to check.");
        else if (+mc[1] <= MW.c) r = res('current', `You have the newest version (${MW.v}).`);
        else if (!win) r = res('error', `Version ${mn ? mn[1] : mc[1]} is out, but its Windows installer isn't on GitHub yet. Try again in a few minutes.`);
        else {
          const name = mn ? mn[1] : mc[1];
          r = res('new', `Version ${name} is ready. Click Download, then run the installer.`);
          if (!user && P.updTold !== +mc[1]) { P.updTold = +mc[1]; save(); notify(`Metroid Weather ${name} is ready`, 'Open Settings → App updates to download it. Your settings and data stay.'); }
        }
      }
      P.updLast = r; save(); app('upd', r);
    }, e => { const r = res('error', "Couldn't check GitHub: " + e); P.updLast = r; save(); app('upd', r); });
  }

  const nowNum = () => Date.now();
  window.NativeNet = {
    desktop: true,
    /* network */
    get(id, url) { inv('http_get', { url }).then(r => app('net', id, r[0], r[1]), e => app('net', id, -1, String(e))); },
    getBin(id, url) { inv('http_bin', { url }).then(r => app('net', id, r[0], r[1]), e => app('net', id, -1, String(e))); },
    getBinRange(id, url, range) { inv('http_bin', { url, range }).then(r => app('net', id, r[0], r[1]), e => app('net', id, -1, String(e))); },
    /* about */
    version() { return MW.v; },
    /* sharing: Windows has no text app, so copy */
    share(title, text) { copy(text, 'Copied. Paste it anywhere.'); },
    text(body) { copy(body, 'Copied. Paste it into a text or chat.'); },
    /* backups */
    saveFile(name, txt) { inv('save_text', { name, text: txt }).then(ok => app('fileDone', !!ok), () => app('fileDone', false)); },
    openFile() { inv('open_text').then(t => app('restoreFile', t == null ? null : t), () => app('restoreFile', null)); },
    restart() { location.reload(); },
    exportPrefs() { const o = { bg: P.bg, alarm: P.alarm, autoUpdate: P.autoUpdate }; HZK.forEach(k => { o[k] = P[k] !== false; }); return JSON.stringify(o); },
    importPrefs(j) { try { const o = JSON.parse(j) || {}; ['bg', 'alarm', 'autoUpdate'].concat(HZK).forEach(k => { if (typeof o[k] === 'boolean') P[k] = o[k]; }); save(); } catch (e) {} },
    /* location (a city or ZIP; there's no GPS on a PC) */
    setLoc(j) { try { const o = JSON.parse(j); if (o && isFinite(o.lat) && isFinite(o.lon)) { P.loc = { lat: +o.lat, lon: +o.lon, name: o.name || '' }; save(); } } catch (e) {} },
    /* alert notifications */
    hazardPrefs() { const o = { autoUpdate: P.autoUpdate !== false }; HZK.forEach(k => { o[k] = P[k] !== false; }); return JSON.stringify(o); },
    setHazard(k, v) { if (HZK.includes(k) || k === 'autoUpdate') { P[k] = v === true || v === 'true'; save(); } },
    bgEnabled() { return !!P.bg; },
    setBg(on) { P.bg = !!on; save(); },
    snoozeUntil() { return +P.snooze > nowNum() ? +P.snooze : 0; },
    snooze(min) { P.snooze = +min > 0 ? nowNum() + min * 6e4 : 0; save(); },
    push(id, title, text) { notify(title, text); },
    pushEnded(id, title, text) { notify(title, text); },
    checkNow() { inv('check_now').catch(() => {}); },
    /* tornado alarm */
    canFullScreen() { return true; },
    setAlarm(on) { P.alarm = !!on; save(); },
    alarm(title, text) { notify(title, text); siren(true); app('go', 'shelter'); },
    silence() { siren(false); },
    /* look */
    textScale() { return +P.ts || 100; },
    setTextScale(v) { P.ts = Math.max(70, Math.min(160, +v || 100)); save(); inv('set_zoom', { z: P.ts / 100 }).catch(() => {}); },
    /* updates */
    updateInfo() { return JSON.stringify({ have: MW.v, code: MW.c, auto: P.autoUpdate !== false, last: P.updLast || null }); },
    updateCheck() { updCheck(true); },
    openSetting(t) {
      if (t === 'download') openUrl(DL);
      else if (t === 'notifications') openUrl('ms-settings:notifications');
      else if (t === 'startup') openUrl('ms-settings:startupapps');
    },
    /* Windows-only (Settings → Windows app) */
    deskGet(k) { return P[k]; },
    deskPoll() { return POLL ? JSON.stringify(POLL) : null; },
    deskSet(k, v) {
      if (k === 'tray') { P.tray = !!v; save(); }
      else if (k === 'autostart') { P.autostart = !!v; save(); inv('set_autostart', { on: !!v }).then(r => { P.autostart = !!r; save(); redraw(); }, () => {}); }
    },
    deskTest() { notify('Metroid Weather test alert', 'Pop-ups are working. New NWS alerts for your location will look like this.'); }
  };

  /* Links open in the default browser instead of replacing the app. */
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const h = a.getAttribute('href') || '';
    if (/^(https?:|mailto:|tel:)/i.test(h)) { e.preventDefault(); openUrl(a.href); }
  }, true);
  window.open = u => { if (u) { try { openUrl(new URL(u, location.href).href); } catch (e) {} } return null; };

  /* Start-up: push settings to the alert checker, restore text size, sync start-with-Windows, check for updates. */
  const start = () => {
    sync();
    if ((+P.ts || 100) !== 100) inv('set_zoom', { z: P.ts / 100 }).catch(() => {});
    inv('get_autostart').then(r => { if (P.autostart !== !!r) { P.autostart = !!r; save(); } }, () => {});
    setTimeout(() => updCheck(false), 20000);
    setInterval(() => updCheck(false), 36e5);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
