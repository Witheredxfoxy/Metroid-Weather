"""Checks the storm odds, storm tracking and learning. Tracking and warnings are a replay of the real storms of December 22, 2026 at
Yukon, OK (NOAA ProbSevere files and NWS alerts in fixtures/dec22) with the app's clock set back to that evening."""
from harness import *
import harness
D22 = os.path.join(HERE, 'fixtures', 'dec22'); PSF = json.load(open(D22 + '/probsevere.json')); AL = json.load(open(D22 + '/alerts.json'))
CLK = [0]; SPCFAIL = [set()]; NIGHT = [0]; N = [0, 0]
def ok(c, what): N[0 if c else 1] += 1; print(('ok   ' if c else 'FAIL ') + what)
def ts(k): return dt.datetime.strptime(k, '%Y%m%d_%H%M%S').replace(tzinfo=dt.timezone.utc).timestamp() * 1000
def cst(h, m): return dt.datetime(2026, 12, 22, h, m, tzinfo=dt.timezone(dt.timedelta(hours=-6))).timestamp() * 1000
def fetchb22(u, real=harness.fetchb):
    if 'MergedAzShear' in u: return [200, base64.b64encode(open(D22 + '/azshear_0006.grib2.gz', 'rb').read()).decode()] if CLK[0] else [404, '']
    return real(u)
harness.fetchb = fetchb22
def fetch(u):
    if CLK[0]:
        if 'PROBSEVERE/?C=M' in u: return [200, '\n'.join(f'<a href="MRMS_PROBSEVERE_{k}.json">' for k in sorted(PSF, reverse=True) if ts(k) + 9e4 <= CLK[0])]
        m = re.search(r'MRMS_PROBSEVERE_(\d{8}_\d{6})\.json', u)
        if m: return [200, json.dumps(PSF[m.group(1)])] if m.group(1) in PSF else [404, '']
        if '/alerts/active' in u:
            now = CLK[0]; iso = lambda s: dt.datetime.fromisoformat(s).timestamp() * 1000; cur = {}
            for f in sorted(AL, key=lambda f: iso(f['properties']['sent'])):
                p = f['properties']
                if iso(p['sent']) > now: continue
                k = (p['parameters'].get('VTEC') or [p['id']])[0].split('.')[2:6]; cur[tuple(k)] = f
            return [200, json.dumps({'features': [f for f in cur.values() if f['properties']['messageType'] != 'Cancel' and iso(f['properties']['ends'] or f['properties']['expires']) > now]})]
    if any(k in u for k in SPCFAIL[0]): return [500, '']
    if NIGHT[0] and 'otlk' in u:  # 12:30 AM: SPC has just replaced tonight's outlook with the one that starts at 6 AM; tonight's (10% tornado) is only in the archive
        arch, d2 = '/archive/' in u, 'day2' in u
        if arch and (NIGHT[0] == 'gone' or 'day1otlk_20261226_0100_' not in u): return [404, '']
        kind = re.search(r'_(cat|torn|wind|hail|prob)\.', u).group(1); v, e = ('202612260100', '202612261200') if arch else ('202612261200', '202612271200') if not d2 else ('202612271200', '202612281200')
        lab = {'cat': 'ENH', 'torn': '0.10', 'wind': '0.30', 'hail': '0.15'}[kind] if arch else {'cat': 'TSTM'}.get(kind, 'Less Than 2% All Areas')
        return [200, json.dumps({'features': [{'geometry': {'type': 'Polygon', 'coordinates': [[[-99, 34], [-96, 34], [-96, 37], [-99, 37], [-99, 34]]]}, 'properties': {'LABEL': lab, 'VALID': v, 'EXPIRE': e, 'ISSUE': v}}]})]
    return route45(u)
async def main():
    async with async_playwright() as p:
        b = await launch(p); ctx = await b.new_context(viewport={'width': 412, 'height': 900}); page, errs, calls = await new_page(ctx, fetch=fetch)
        await page.add_init_script("(() => { const n = Date.now.bind(Date); window.__T = 0; Date.now = () => window.__T || n(); })();")
        await page.add_init_script(phone_script(PLACES)); await page.goto(APP + '#radar'); await page.wait_for_timeout(6000)
        ev = page.evaluate
        # ---- storm tracking, minute by minute
        async def at(h, m):
            CLK[0] = cst(h, m); return await ev("async T => { window.__T = T; const D = App.dbg(); await D.JOBS.find(j => j.k === 'ps').run().then(v => { D.ST.ps.d = v; D.ST.ps.at = Date.now(); }); return D.psStorms().filter(s => s.path.eta != null && s.ps >= 10).sort((a, b) => a.path.eta - b.path.eta).map(s => ({ id: s.id, eta: s.path.eta, over: s.path.over, mph: Math.round(s.path.mph), dir: Math.round(s.path.dir), ps: s.ps, pt: s.pt, d: Math.round(s.path.d) })); }", CLK[0])
        first = None; rows = []
        for m in range(26, 60, 4): rows.append((f'5:{m:02d}', await at(17, m)))
        for m in range(0, 34, 3): rows.append((f'6:{m:02d}', await at(18, m)))
        for t, r in rows:
            mins = int(t[0]) * 60 + int(t[2:]); 
            if r and r[0]['over'] and first is None: first = mins
        for t, r in rows: print('    ', t, 'PM', [f"{x['eta']} min, {x['mph']} mph to {x['dir']}, severe {x['ps']:.0f}%, {x['d']} mi" for x in r[:2]])
        ok(first is not None and 18 * 60 + 6 <= first + 12 * 60 <= 18 * 60 + 24, f'the storm reached Yukon at {first // 60}:{first % 60:02d} PM')
        lead = [(first - (int(t[0]) * 60 + int(t[2:])), r[0]['eta']) for t, r in rows if r and 5 <= first - (int(t[0]) * 60 + int(t[2:])) <= 40]
        ok(len(lead) >= 4 and sorted(abs(a - b) for a, b in lead)[len(lead) // 2] <= 10, f'arrival times ahead of it (real, app): {lead}')
        # ---- rotation: the circle sits where the NWS put the tornado-warned storm (35.34, -97.97 in the 6:03 PM warning)
        CLK[0] = cst(18, 8); r = await ev("async T => { window.__T = T; const D = App.dbg(), j = k => D.JOBS.find(j => j.k === k); D.ST.ps.d = await j('ps').run(); D.ST.ps.at = Date.now(); return (await j('rot').run()).c; }", CLK[0])
        near = [c for c in r if ((c['la'] - 35.34) * 69.1) ** 2 + ((c['lo'] + 97.97) * 56.3) ** 2 <= 9]; ok(len(near) == 1 and near[0]['lv'] >= 2, f'rotation circle within 3 miles of the warned storm: {near}'); ok(len(r) <= 8, f'and not many others: {len(r)} circles within 150 miles')
        db = await ev("['0ed314', '0a760c', 'ffe200', 'ffb100', 'ff0000'].map(h => App.dbg().dbzOf(parseInt(h.slice(4) + h.slice(2, 4) + h.slice(0, 2), 16)))"); ok(db == [25, 32, 39.5, 44.5, 50], f'radar colors turn back into the right strength: {db}')
        # ---- Tuesday's warnings as they came in
        for h, m, want, shel in ((17, 0, 'Tornado Watch', False), (17, 45, 'Severe Thunderstorm Warning', True), (18, 5, 'Tornado Warning', True), (19, 10, None, False)):
            CLK[0] = cst(h, m); await ev("async T => { window.__T = T; const D = App.dbg(), j = D.JOBS.find(j => j.k === 'alerts'); D.ST.alerts.d = await j.run(); D.ST.alerts.at = Date.now(); App.go('weather'); D.rerender(); }", CLK[0]); await page.wait_for_timeout(300)
            txt = await ev("document.getElementById('main').innerText"); s = await ev("(document.querySelector('.shel') || {}).innerText || ''")
            ok((want in txt if want else 'Tornado Warning' not in txt and 'Tornado Watch' not in txt) and bool(s) == shel, f"{h - 12}:{m:02d} PM: {want or 'all clear'}{' with the shelter screen: ' + s.split(chr(10))[0] if s else ''}")
        CLK[0] = 0; await ev("window.__T = 0")
        # ---- odds
        o = await ev("""() => { const D = App.dbg(), ST = D.ST, L = D.lrn(), now = Date.now(), H = 36e5; L.days = {}; D.HR.frames = []; ST.nbm.d = ST.refs.d = ST.gml.d = ST.ps.d = null; const S = p => ({ p, sig: null });
          ST.spc.d = [{ cat: 'SLGT', torn: S(5), wind: S(15), hail: S(15), valid: now - H, expire: now + 23 * H }, { cat: 'MRGL', torn: S(0), wind: S(5), hail: S(5), valid: now + 23 * H, expire: now + 47 * H }, { cat: null, any: S(0), valid: now + 47 * H, expire: now + 71 * H }];
          const go = th => { ST.grid.d = Object.assign({}, ST.grid.d, { thunder: th, pg50: [], pg60: [] }); ST.grid.at = Date.now() + Math.random(); D.resetMemo(); const P = D.predict(); return [Math.max(...P.hrs.slice(0, 20).map(h => h.Sv)), P.top]; };
          return { full: go([{ t: now - H, h: 60, v: 40 }]), none: go(null) }; }""")
        ok(o['full'][0] >= .15 and o['full'][1] == 3, f"SPC 15% gives at least 15% and 'severe possible' ({o['full']})"); ok(o['none'][0] >= .15 and o['none'][1] == 3, f"the same when the NWS thunder numbers don't load (was cut in half: {o['none']})")
        SPCFAIL[0] = {'day1otlk_torn'}; r = await ev("App.dbg().JOBS.find(j => j.k === 'spc').run().then(() => 'read as zero', e => e.message)"); SPCFAIL[0] = set(); ok('did not load' in r, 'a missing SPC file is an error, not 0% risk: ' + r)
        # ---- after midnight: storms before 6 AM still get tonight's outlook, not tomorrow's
        nt = """async () => { const D = App.dbg(), T = window.__T = Date.UTC(2026, 11, 26, 6, 30); D.ST.spc.d = await D.JOBS.find(j => j.k === 'spc').run(); D.ST.spc.at = T; D.resetMemo(); const f = h => { const x = D.spcFor(T + h * 36e5); return x && [x.cat, x.any]; }; return [f(1), f(4), f(8)]; }"""
        NIGHT[0] = 'yes'; r = await ev(nt); ok(r[0] == ['ENH', 30] and r[1] == ['ENH', 30] and r[2] == ['TSTM', 0], f"at 12:30 AM the hours before 6 AM keep tonight's SPC outlook: {r}")
        t = await ev("(() => { App.go('weather'); App.dbg().rerender(); const g = document.getElementById('g-svr'); if (!g.open) g.querySelector('summary').click(); return new Promise(r => setTimeout(() => r(document.querySelector('#s-severe').innerText), 400)); })()"); ok('Tonight' in t and 'Enhanced' in t and '10%' in t, 'and the severe card shows it as Tonight')
        NIGHT[0] = 'gone'; r = await ev(nt); ok(r[0] == ['ENH', 30], f'if the archive copy is missing, the one already loaded is kept: {r}'); NIGHT[0] = 0; await ev("window.__T = 0; App.dbg().ST.spc.d = null; App.dbg().resetMemo()")
        # ---- saving and grading
        g = await ev("""() => { const D = App.dbg(), L = D.lrn(), day = i => D.dayKey(Date.now() - i * 864e5); L.days = {}; L.nc = null;
          for (let i = 2; i < 16; i++) L.days[day(i)] = { fc: { S: 0, G: 0, T: 0.02, c: -1, n: 24, lv: 0 }, out: { sev: false, n: 0, warn: '', ts: false, th: [] } };
          L.days[day(1)] = { fc: { S: 0.15, G: 0, T: 0.2, c: 2, n: 24, lv: 3 }, out: { sev: true, n: 0, warn: 'TO', ts: true, th: [] } }; D.resetMemo(); const W = D.learnW();
          const sv = x => D.sevOf(x); return { G: W.G, T: W.T, half: sv(L.days[day(1)]), rep: sv({ out: { sev: true, n: 2, warn: 'TO' } }), rad: sv({ out: { sev: true, n: 0, warn: 'TO' }, rad: { mesh: 1.3 } }), no: sv({ out: { sev: false, n: 0, warn: '' } }), st: D.lrnStats().sev }; }""")
        ok(g['half'] == .5 and g['rep'] == 1 and g['rad'] == 1 and g['no'] == 0 and g['st'] == 0, f'a warning alone is half a severe day, a report or radar hail is a whole one ({g})')
        ok(g['G'] <= 1.15 and g['T'] <= 1.15, f"one storm day moves trust only a little (gusts x{g['G']:.2f}, was x1.50)")
        m = await ev("""() => { const D = App.dbg(), old = { Hr: 0.6, Hu: 0.12, E: 0.1, Nb: 0.3, Rt: 0.4, Rf: 0.2, Gm: 0.39, T: 0.5, lv: 3, w0: 5, w1: 6, wl: 3, ev: { cape: 900 } }; const a = D.lrnMerge({ Hr: null, Hu: null, E: null, Nb: null, Rt: null, Rf: null, Gm: null, T: 0.45, S: 0.15, lv: 2 }, old, Date.now() - 36e5), b = D.lrnMerge({ Hr: 0.1, Nb: null, lv: 1 }, old, Date.now() - 30 * 36e5); return [a, b]; }""")
        ok(m[0]['Hr'] == .6 and m[0]['T'] == .45 and m[0]['lv'] == 3 and m[1]['Hr'] == .1 and m[1]['Nb'] is None, 'a quick open no longer wipes the models from the saved forecast; day-old numbers are not reused')
        print('page errors:', errs[:3]); ok(not errs, 'no page errors'); await b.close()
    print(f'{N[0]} passed, {N[1]} failed'); sys.exit(1 if N[1] else 0)
asyncio.run(main())
