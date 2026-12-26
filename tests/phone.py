"""Phone app: the main things people tap, on a stormy test day. Takes 1 to 3 minutes.   python tests/phone.py"""
from harness import *
import harness
harness.MOCK = MOCK.replace('hazardPrefs(){ return JSON.stringify(Object.assign({', 'hazardPrefs(){ return JSON.stringify(Object.assign({ltgClear: true, auroraOn: true, ', 1)

NOMADS_DOWN = [0]
HRRR = {h: open(os.path.join(HERE, 'fixtures', 'map', f'hrrr_f{h:02d}.grib2'), 'rb').read() for h in (4, 14)}  # two real HRRR hours over central Oklahoma, Dec 26, 2026
def fetchb_map(url, real=harness.fetchb):
    m = re.search(r'filter_hrrr_2d.*wrfsfcf(\d\d)\.grib2.*var_REFC', url)
    if not m: return real(url)
    return [500, ''] if NOMADS_DOWN[0] else [200, base64.b64encode(HRRR[4 if int(m.group(1)) < 8 else 14]).decode()]
harness.fetchb = fetchb_map
def adv(url, real_route=route45):
    """Two made-up advisories for the map: one in effect now, one that starts in 6 hours."""
    if 'watch_warn_adv/MapServer/1/query' in url:
        iso = lambda h: (dt.datetime.now(dt.timezone(dt.timedelta(hours=-6))) + dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:00:00-06:00')
        return [200, json.dumps({'features': [{'attributes': {'onset': iso(-3), 'ends': iso(4)}}, {'attributes': {'onset': iso(6), 'ends': ' '}}]})]
    return real_route(url)
async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page, errs, calls = await new_page(ctx, fetch=adv)
        await page.add_init_script(phone_script(PLACES))
        P = lambda s: print(s, flush=True)
        await page.goto(APP + '#weather'); await page.wait_for_timeout(16000)
        if not await page.evaluate('!!(window.App && App.go)'): P('LOAD FAILED: ' + str(errs[:6])); sys.exit(1)
        async def ev(x): return await page.evaluate(x)
        async def click(sel, wait=600):
            n = await ev(f"(() => {{ const b = document.querySelector({json.dumps(sel)}); if (!b) return false; b.click(); return true; }})()"); await page.wait_for_timeout(wait); return n
        chk = Checks(); ok = lambda c, m: chk(m, c)
        # 0. NWS warnings come before anything else on Now, and can't be switched off
        first = "document.querySelector('#main > *').innerText"; ok('Tornado Warning' in await ev(first), 'the warning is the first thing on Now')
        await ev("App.dbg().PREFS.hide.push('al'); App.dbg().rerender()"); t = await ev(first); ok('Tornado Warning' in t and 'Watch' not in t, 'with alerts on Now switched off, the warning still shows'); await ev("App.dbg().PREFS.hide = App.dbg().PREFS.hide.filter(x => x !== 'al'); App.dbg().rerender()")
        t = await ev("document.getElementById('main').innerText"); ok('Horoscope' not in t and 'Readiness' not in t and await ev("!document.querySelector('.jump') && !document.documentElement.classList.contains('fx')"), 'the simple layout is the start')
        # 1. fold a card, survive a re-render and a tab switch
        await click('#s-days h2'); ok(await ev("document.querySelector('#s-days').classList.contains('col')"), 'tap 7-day title folds it')
        ok('Today' in (await ev("(document.querySelector('#s-days .csum')||{}).innerText||''")) or 'Tonight' in (await ev("(document.querySelector('#s-days .csum')||{}).innerText||''")), 'folded 7-day shows a one-line summary: ' + await ev("(document.querySelector('#s-days .csum')||{}).innerText||''"))
        await ev("App.go('radar')"); await page.wait_for_timeout(500); await ev("App.go('weather')"); await page.wait_for_timeout(800)
        ok(await ev("document.querySelector('#s-days').classList.contains('col')"), 'fold is remembered')
        await click('#s-days h2'); ok(not await ev("document.querySelector('#s-days').classList.contains('col')"), 'tap again unfolds')
        # 2. explanations behind ?
        hid = await ev("getComputedStyle(document.querySelector('#s-days .ex')).display")
        await click('#s-days .exb'); shown = await ev("getComputedStyle(document.querySelector('#s-days .ex')).display")
        ok(hid == 'none' and shown == 'block', f'? shows the explanation ({hid} -> {shown})')
        await click('#s-days .exb')
        # 3. share the forecast
        await click('#s-days .shb'); await page.wait_for_timeout(300)
        sh = [c for c in calls if c[0] == 'share']; ok(bool(sh) and 'NWS forecast' in sh[-1][1][1], 'share 7-day: ' + (sh[-1][1][1][:120].replace('\n', ' | ') if sh else ''))
        await click('.hbar .shb'); sh = [c for c in calls if c[0] == 'share']; ok('Yukon' in sh[-1][1][1], 'share now: ' + sh[-1][1][1][:200])
        # 4. countdown chip jumps to the lightning card inside its group
        await click('.cdc .chip[data-id="s-light"]', 1200); ok(await ev("(() => { const r = document.querySelector('#s-light').getBoundingClientRect(); return r.top < 300 && r.top > -50; })()"), 'lightning chip scrolls to the lightning card')
        # 5. the map: a page of its own, layer list, time strip, the ? sheet, NWS loop
        await ev("App.go('radar')"); await page.wait_for_timeout(2500); ok(await ev("!!document.querySelector('#mapslot .leaflet-container') && document.getElementById('mfn').textContent === 'Radar'"), 'Radar opens on the map')
        r = await ev("(() => { const m = document.getElementById('mapslot').getBoundingClientRect(), n = document.querySelector('nav.cmd').getBoundingClientRect(); return [m.top, n.top - m.bottom, document.documentElement.scrollHeight - innerHeight, document.querySelectorAll('#main > *').length]; })()"); ok(abs(r[0] - await ev("(document.querySelector('.banner.on') || {offsetHeight: 0}).offsetHeight")) <= 1 and abs(r[1]) <= 1 and r[2] <= 0 and r[3] == 1, f'the map is the whole page, with nothing to scroll to: {r}')
        await click('.rpill', 500); n = await ev("document.querySelectorAll('.rlist button').length"); ok(n == 13, f'layer list: {n} layers')
        await click('.rlist [data-t="tmp"]', 1500); ok(await ev("document.getElementById('mfn').textContent === 'Temperature' && document.getElementById('mpanel').hidden"), 'picking a layer switches the map and closes the list')
        await click('.rpill', 400); await click('.rlist [data-t="radar"]', 800); await click('.rdays button:last-child', 900); ok(await ev("App.dbg().TL.t > Date.now() && document.querySelector('.rwrap').classList.contains('fut')"), 'tapping a day jumps the time strip ahead')
        await ev("App.dbg().TL.t = 0; App.dbg().mSync()"); await page.wait_for_timeout(500); ok(await ev("document.getElementById('flbl').textContent === 'Now' && Math.round(document.getElementById('mhrs').scrollLeft / 64) === App.dbg().tlStops().findIndex(s => s.k === 'n')"), 'the strip goes back to Now')
        # 5b. everything on the map belongs to the hour on the strip: station temperatures and wind, advisories, live-only layers
        await ev("(() => { const P = App.dbg().PREFS; P.mo = Object.assign({}, P.mo, { tmp: true, wnd: true, haz: true, vel: true }); App.dbg().TL.t = 0; App.dbg().rerender(); })()"); await page.wait_for_timeout(3500)
        obs = "[...document.querySelectorAll('.obsm')].map(e => e.className.includes('fc') + ':' + e.innerText.replace(/\\s+/g, ' '))"; haz = "decodeURIComponent((document.querySelector('.leaflet-phaz-pane img') || {src: ''}).src)"; vel = "(document.querySelector('.leaflet-pvel-pane .leaflet-layer') || {style: {}}).style.opacity"
        n0 = await ev(obs); h0 = await ev(haz); v0 = await ev(vel); ok(len(n0) > 0 and all(x.startswith('false') for x in n0) and 'NOT IN' not in h0 and float(v0) > .5, f'at Now: station reports, every advisory issued, live velocity ({len(n0)} stations, {n0[:2]})')
        go = "h => { const D = App.dbg(), S = D.tlStops().filter(s => s.k === 'f'); D.TL.t = S[h].t; return D.mSync(); }"
        await page.evaluate(go, 2); await page.wait_for_timeout(1500); n1 = await ev(obs); h1 = await ev(haz); v1 = await ev(vel)
        ok(len(n1) > 0 and all(x.startswith('true') for x in n1) and n1 != n0, f'3 hours ahead: forecast temperatures and wind at the stations, not the current ones ({n1[:2]})')
        ok('onset NOT IN' in h1 and float(v1) == 0, f'an advisory that starts later is not shown yet, and live velocity is hidden: {h1[h1.find("onset"):][:70]}')
        await page.evaluate(go, 8); await page.wait_for_timeout(1500); n2 = await ev(obs); h2 = await ev(haz); ok(n2 != n1 and 'ends NOT IN' in h2 and 'onset NOT IN' not in h2, '9 hours ahead: they change again, and the advisory that ended is gone')
        NOMADS_DOWN[0] = 1; await page.evaluate(go, 12); await page.wait_for_timeout(1200); n3 = await ev(obs); m = await ev("document.getElementById('mmsg').innerText"); ok(n3 == [] and "didn't load" in m, f'an hour that will not load shows no numbers from another hour: {m}')
        NOMADS_DOWN[0] = 0; await ev("(() => { const P = App.dbg().PREFS; P.mo = {}; App.dbg().TL.t = 0; App.dbg().rerender(); })()"); await page.wait_for_timeout(1500); ok(await ev("document.querySelectorAll('.obsm').length") == 0 and await ev("!document.querySelector('.leaflet-phaz-pane img')"), 'switched off again')
        await click('.rq', 400); t = await ev("document.getElementById('mhelp').innerText"); ok('How to read the map' in t and 'Tornado warning' in t and 'not a warning' in t, '? opens the explanation')
        await click('.rscrim', 300); ok(await ev("document.getElementById('mhelp').hidden"), 'a tap beside it closes it')
        await click('.rq', 400); await click('#mhelp [data-act="rmode"]', 700); ok(await ev("!!document.querySelector('#radslot') && !document.querySelector('#mapslot') && !document.documentElement.classList.contains('onmap')"), 'NWS loop still there, from the ? sheet')
        await click('[data-act="rmode"][data-t="map"]', 900); ok(await ev("!!document.querySelector('#mapslot .leaflet-container') && document.getElementById('mhelp').hidden"), 'and back to the map')
        # 6. meso alias opens More at the discussions
        await ev("App.go('meso')"); await page.wait_for_timeout(1200)
        ok(await ev("location.hash === '#more' && document.querySelector('#g-disc').open"), 'old Stations link opens More with discussions open')
        # 7. what shows: switches work and are remembered; then the journal through its button
        await ev("App.go('weather'); App.go('settings')"); await page.wait_for_timeout(300); await click('[data-act="sset"][data-t="brief"]', 500); await click('.fold details summary', 300)
        for k in ('jbtn', 'm_hum'): await click(f'[data-show="{k}"]', 300)
        ok(await ev("document.querySelector('.fold details').open && JSON.parse(localStorage.getItem('prefs')).show.jbtn === true && JSON.parse(localStorage.getItem('prefs')).show.m_hum === false"), 'a switch keeps its list open and is saved')
        await ev("App.go('weather')"); await page.wait_for_timeout(500); t = await ev("document.getElementById('s-hero').innerText"); ok('Humidity' not in t and 'Dewpoint' in t, 'humidity is gone from Now, dewpoint stays')
        await click('[data-act="jnote"]', 1200)
        ok(await ev("document.activeElement && document.activeElement.id === 'jtext'"), 'note button opens the journal, ready to type')
        await page.fill('#jtext', 'Hail on the car, pea size'); await click('[data-act="jsave"]', 900)
        ok(await ev("JSON.parse(localStorage.getItem('jour'))[0].tx === 'Hail on the car, pea size'"), 'journal note saved: ' + str(await ev("JSON.stringify(JSON.parse(localStorage.getItem('jour'))[0].w)")))
        ok('Hail on the car' in await ev("document.querySelector('#s-jour').innerText"), 'note listed')
        await click('[data-act="jdel"]'); await click('[data-act="jdel"]'); ok(await ev("JSON.parse(localStorage.getItem('jour')).length") == 0, 'delete needs two taps')
        # 8. settings: places you watch
        await ev("App.go('weather'); App.go('settings')"); await page.wait_for_timeout(400); await click('[data-act="sset"][data-t="loc"]', 800)
        ok('places you watch' in (await ev("document.querySelector('#main').innerText")).lower(), 'location page has Places you watch')
        await click('[data-act="wdel"][data-t="1"]', 500); ok(await ev("JSON.parse(localStorage.getItem('prefs')).watch.length") == 1, 'remove a watched place')
        await click('[data-act="wrec"]', 800); w = await ev("JSON.parse(localStorage.getItem('prefs')).watch.map(x => x.n).join()"); ok('Edmond' in w, 'add from recent: ' + w)
        await page.fill('#wsearch', 'Tulsa'); await page.wait_for_timeout(2500); await click('[data-act="wadd"][data-t="0"]', 800)
        w = await ev("JSON.parse(localStorage.getItem('prefs')).watch.map(x => x.n).join()"); ok('Tulsa' in w, 'add from search: ' + w)
        sw = [c for c in calls if c[0] == 'setWatch']; ok(len(sw) >= 3 and 'Tulsa' in sw[-1][1][0], 'native gets the list: ' + (sw[-1][1][0][:120] if sw else ''))
        # 9. settings: heads-ups and cards
        await ev("App.go('weather'); App.go('settings')"); await page.wait_for_timeout(300); await click('[data-act="sset"][data-t="heads"]', 600)
        t = await ev("document.querySelector('#main').innerText"); ok('Lightning all clear' in t and 'Aurora tonight' in t, 'heads-ups list all clear and aurora')
        await ev("App.go('weather'); App.go('settings')"); await page.wait_for_timeout(300); await click('[data-act="sset"][data-t="look"]', 600)
        await click('[data-act="look"][data-k="ex"][data-t="show"]', 600); await ev("App.go('weather')"); await page.wait_for_timeout(800)
        ok(await ev("getComputedStyle(document.querySelector('#s-days .ex')).display === 'block' && !document.querySelector('#s-days .exb')"), 'Always show explanations')
        await ev("App.go('weather'); App.go('settings')"); await click('[data-act="sset"][data-t="brief"]', 600)
        t = await ev("document.querySelector('#main').innerText"); ok(all(x in t for x in ('Current conditions', 'Cards on Now', 'Folding sections on Now', 'Storms tab', 'Alerts tab', 'More tab')), 'What shows lists every tab')
        await click('[data-act="showall"]', 500); n1 = await ev("App.dbg().PREFS.hide.length"); await ev("App.go('more')"); await page.wait_for_timeout(500); h = 'Horoscopes' in await ev("document.querySelector('#main').innerText"); await ev("App.go('settings')"); await click('[data-act="sset"][data-t="brief"]', 500); await click('[data-act="simple"]', 500); ok(n1 == 0 and h and await ev("App.dbg().PREFS.hide.join() === 'zoo,conf'"), 'Show everything and Simple layout')
        await page.screenshot(path=f'{OUT}/settings_brief.png', full_page=True)
        chk('no page errors', not real_errors(errs), real_errors(errs)[:6])
        await b.close(); chk.done()
asyncio.run(main())
