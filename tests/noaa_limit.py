"""Opens the Radar map cold and plays through every forecast hour against a stand-in for NOAA's model server that blocks after 120 requests a minute, like the real one.
First record real answers (about 4 minutes, deliberately slow):   MODE=fill SECS=420 python tests/noaa_limit.py
Then replay them with the limit on (they go stale after a few hours): SECS=130 python tests/noaa_limit.py
PREBLOCK=1 starts already blocked; SLIDE=10,18 moves the slider and saves pictures; MODE=live uses the real server once."""
import threading
from harness import *
MODE = os.environ.get('MODE', 'replay'); SECS = int(os.environ.get('SECS', '75')); LIMIT = int(os.environ.get('LIMIT', '120')); PREBLOCK = os.environ.get('PREBLOCK')
MOCK = MOCK.replace("window.NativeNet = {", "window.NativeNet = {\n  getBinRange(id, url, range){ window.pyFetchR(url, range).then(([c,b]) => App.net(id, c, b)); },", 1)
NMC = os.path.join(CACHE, 'nomads'); os.makedirs(NMC, exist_ok=True)
T0 = time.time(); HITS = []; BLOCK = [0.0]; LK = threading.Lock(); LASTREAL = [0.0]; REALN = [0]; SZ = {}; BAD = []
def rec(url, rng, binary):
    if MODE == 'live':
        h = {'User-Agent': 'MetroidWeather/1.0'}
        if rng: h['Range'] = 'bytes=' + rng
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=90) as r: d = r.read(); SZ[kind(url)] = SZ.get(kind(url), 0) + len(d); return [r.status, base64.b64encode(d).decode() if binary else d.decode('utf8', 'replace')]
        except urllib.error.HTTPError as e: BAD.append((e.code, url[-90:])); return [e.code, '']
        except Exception as e: BAD.append((str(e), url[-90:])); return [-1, str(e)]
    f = NMC + '/' + hashlib.md5((url + '|' + (rng or '')).encode()).hexdigest()
    if os.path.exists(f): return json.load(open(f))
    with LK:
        w = 0.85 - (time.time() - LASTREAL[0])
        if w > 0: time.sleep(w)
        LASTREAL[0] = time.time(); REALN[0] += 1
    h = {'User-Agent': 'MetroidWeather/1.0'}
    if rng: h['Range'] = 'bytes=' + rng
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=90) as r: d = r.read(); c = r.status
        o = [c, base64.b64encode(d).decode() if binary else d.decode('utf8', 'replace')]
    except urllib.error.HTTPError as e: o = [e.code, '']
    except Exception as e: return [-1, str(e)]
    json.dump(o, open(f, 'w')); return o
ABUSE = '<!DOCTYPE html><html><head><title>Abusive user block</title></head><body>Your access has been blocked</body></html>'
async def nm(url, rng, binary):
    now = time.time(); HITS.append((now - T0, url))
    if MODE == 'replay':
        if sum(1 for t, _ in HITS if t > now - T0 - 60) > LIMIT: BLOCK[0] = max(BLOCK[0], now + 600)
        if now < BLOCK[0]:
            await asyncio.sleep(0.1); return [200, base64.b64encode(ABUSE.encode()).decode() if binary else ABUSE]
        r = await asyncio.to_thread(rec, url, rng, binary); await asyncio.sleep(0.5); return r
    return await asyncio.to_thread(rec, url, rng, binary)
isn = lambda u: 'nomads.ncep.noaa.gov' in u
async def pf(u): return await nm(u, None, False) if isn(u) else await asyncio.to_thread(route45, u)
async def pb(u): return await nm(u, None, True) if isn(u) else await asyncio.to_thread(fetchb, u)
async def pr(u, r): return await nm(u, r, True) if isn(u) else [-1, 'not in this test']
def kind(u):
    for k, p in [('HRRR', 'hrrr'), ('NBM', 'blend'), ('RTMA', 'rtma'), ('REFS', 'refs'), ('SPC ML', 'spc_post')]:
        if p in u: return k
    return 'other'
async def main():
    if PREBLOCK: BLOCK[0] = time.time() + 600
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 412, 'height': 900}); page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(f'PAGEERROR: {e}'))
        await page.route(re.compile(r'^https?://'), tiles)
        await page.expose_function('pyFetch', pf); await page.expose_function('pyFetchB', pb); await page.expose_function('pyFetchR', pr); await page.expose_function('pyCall', lambda m, a: None)
        prefs = {'place': {'n': 'Yukon', 'st': 'OK', 'lat': LAT, 'lon': LON, 'zip': ''}, 'recent': [], 'setupDone': True, 'safe': 'Hall closet', 'hide': []}
        await page.add_init_script(MOCK + "\ntry{ localStorage.setItem('shown', JSON.stringify(['urn:test:tor'])); if(!localStorage.getItem('prefs')) localStorage.setItem('prefs', %s); }catch(e){}" % json.dumps(json.dumps(prefs)))
        global T0; T0 = time.time(); HITS.clear()
        await page.goto(APP + '#radar')
        first = None; full = None
        for i in range(SECS):
            await page.wait_for_timeout(1000)
            if i == 10: await page.evaluate("(() => { const D = App.dbg(); D.TL.t = D.tlStops().find(s => s.k === 'f').t; D.mSync().then(() => document.getElementById('fplay').click()); })()")
            if os.environ.get('RECOVER') and i == 12:
                BLOCK[0] = 0; await page.evaluate("(() => { const D = App.dbg(), S = D.nmS(); S.until = Date.now() - 1; for (const k of ['hrrr','nbm','rtma','refs','gml']) if (D.ST[k]) D.ST[k].tried = 1; })()"); print('pause lifted at 13s, HITS', len(HITS))
            s = await page.evaluate("(() => { const D = App.dbg(); const F = [...D.MFC.values()].filter(g => g.src === 'HRRR'); return { n: F.length, last: F.length ? (Math.max(...F.map(g => g.t)) - Date.now()) / 36e5 : 0, busy: ['hrrr','nbm','rtma','refs','gml'].filter(k => D.ST[k] && D.ST[k].busy), err: Object.fromEntries(['hrrr','nbm','rtma','refs','gml'].map(k => [k, D.ST[k] && D.ST[k].err])) }; })()")
            if s['n'] and first is None: first = i + 1
            if s['last'] > 40 and full is None: full = i + 1
            if MODE == 'fill' and not s['busy'] and i > 25: break
        by = {}; [by.__setitem__(kind(u), by.get(kind(u), 0) + 1) for _, u in HITS]
        ts = sorted(t for t, _ in HITS); peak = max((sum(1 for x in ts if t - 60 < x <= t) for t in ts), default=0)
        print(f'requests to NOMADS: {len(HITS)} {by}; most in any 60 s: {peak}; blocked: {BLOCK[0] > 0 and not PREBLOCK}; real fetches {REALN[0]}')
        print(f'forecast hours on the map: first at {first}s, full 48 h at {full}s, frames now {s["n"]}, reaches +{s["last"]:.0f} h; busy {s["busy"]}')
        print('errors:', json.dumps(s['err']))
        t = await page.evaluate("document.querySelector('#main').innerText"); print('screen:', re.sub(r'\s+', ' ', t)[:420])
        await page.screenshot(path=f'{OUT}/lim_{os.environ.get("TAG", "x")}.png')
        if os.environ.get('SLIDE'):
            for v in os.environ['SLIDE'].split(','):
                await page.evaluate(f"(() => {{ const e = document.getElementById('fslide'); e.value = {v}; e.dispatchEvent(new Event('input', {{bubbles: true}})); }})()"); await page.wait_for_timeout(900)
                print('slider', v, await page.evaluate("[document.getElementById('flbl').textContent, document.getElementById('fsub').textContent, document.getElementById('fslide').max]"))
                await page.screenshot(path=f'{OUT}/lim_s{v}.png')
        if MODE == 'live': print('MB by feed', {k: round(v/1e6, 2) for k, v in SZ.items()}, 'bad', BAD[:6])
        print('page errors:', errs[:5]); await b.close()
        if peak > LIMIT // 2 or BLOCK[0] > 0 and not PREBLOCK: print(f'FAIL more than half of NOAA\'s limit ({LIMIT} a minute): a phone and a PC on one network would not both fit'); sys.exit(1)
        print('PASS stays under half of NOAA\'s limit')
asyncio.run(main())
