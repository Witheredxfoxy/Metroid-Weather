"""Phone app: the main things people tap, on a stormy test day. Takes 1 to 3 minutes.   python tests/phone.py"""
from harness import *
import harness
harness.MOCK = MOCK.replace('hazardPrefs(){ return JSON.stringify(Object.assign({', 'hazardPrefs(){ return JSON.stringify(Object.assign({ltgClear: true, auroraOn: true, ', 1)

async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page, errs, calls = await new_page(ctx)
        await page.add_init_script(phone_script(PLACES))
        P = lambda s: print(s, flush=True)
        await page.goto(APP + '#weather'); await page.wait_for_timeout(16000)
        if not await page.evaluate('!!(window.App && App.go)'): P('LOAD FAILED: ' + str(errs[:6])); sys.exit(1)
        async def ev(x): return await page.evaluate(x)
        async def click(sel, wait=600):
            n = await ev(f"(() => {{ const b = document.querySelector({json.dumps(sel)}); if (!b) return false; b.click(); return true; }})()"); await page.wait_for_timeout(wait); return n
        chk = Checks(); ok = lambda c, m: chk(m, c)
        # 1. fold a card, survive a re-render and a tab switch
        await click('#s-days h2'); ok(await ev("document.querySelector('#s-days').classList.contains('col')"), 'tap 7-day title folds it')
        ok('Today' in (await ev("(document.querySelector('#s-days .csum')||{}).innerText||''")) or 'Tonight' in (await ev("(document.querySelector('#s-days .csum')||{}).innerText||''")), 'folded 7-day shows a one-line summary: ' + await ev("(document.querySelector('#s-days .csum')||{}).innerText||''"))
        await ev("App.go('radar')"); await page.wait_for_timeout(500); await ev("App.go('weather')"); await page.wait_for_timeout(800)
        ok(await ev("document.querySelector('#s-days').classList.contains('col')"), 'fold is remembered')
        await click('#s-days h2'); ok(not await ev("document.querySelector('#s-days').classList.contains('col')"), 'tap again unfolds')
        # 2. explanations behind (i)
        hid = await ev("getComputedStyle(document.querySelector('#s-days .ex')).display")
        await click('#s-days .exb'); shown = await ev("getComputedStyle(document.querySelector('#s-days .ex')).display")
        ok(hid == 'none' and shown == 'block', f'(i) shows the explanation ({hid} -> {shown})')
        await click('#s-days .exb')
        # 3. share the forecast
        await click('#s-days .shb'); await page.wait_for_timeout(300)
        sh = [c for c in calls if c[0] == 'share']; ok(bool(sh) and 'NWS forecast' in sh[-1][1][1], 'share 7-day: ' + (sh[-1][1][1][:120].replace('\n', ' | ') if sh else ''))
        await click('.hbar .shb'); sh = [c for c in calls if c[0] == 'share']; ok('Yukon' in sh[-1][1][1], 'share now: ' + sh[-1][1][1][:200])
        # 4. countdown chip jumps to the lightning card inside its group
        await click('.cdc .chip[data-id="s-light"]', 1200); ok(await ev("(() => { const r = document.querySelector('#s-light').getBoundingClientRect(); return r.top < 300 && r.top > -50; })()"), 'lightning chip scrolls to the lightning card')
        # 5. the map: layer list, time strip, full screen, NWS loop
        await ev("App.go('radar')"); await page.wait_for_timeout(2500); ok(await ev("!!document.querySelector('#mapslot .leaflet-container') && document.getElementById('mfn').textContent === 'Radar'"), 'Radar opens on the map')
        r = await ev("(() => { const m = document.getElementById('mapslot').getBoundingClientRect(), n = document.querySelector('nav.cmd').getBoundingClientRect(); return [m.height, n.top - m.bottom, innerHeight]; })()"); ok(r[0] > r[2] * .6 and 0 <= r[1] < 60, f'the map fills the screen above the buttons: {r}')
        await click('.rpill', 500); n = await ev("document.querySelectorAll('.rlist button').length"); ok(n == 13, f'layer list: {n} layers')
        await click('.rlist [data-t="tmp"]', 1500); ok(await ev("document.getElementById('mfn').textContent === 'Temperature' && document.getElementById('mpanel').hidden"), 'picking a layer switches the map and closes the list')
        await click('.rpill', 400); await click('.rlist [data-t="radar"]', 800); await click('.rdays button:nth-child(2)', 900); ok(await ev("App.dbg().TL.t > Date.now() && document.querySelector('.rwrap').classList.contains('fut')"), 'tapping a day jumps the time strip ahead')
        await ev("App.dbg().TL.t = 0; App.dbg().mSync()"); await page.wait_for_timeout(500); ok(await ev("document.getElementById('flbl').textContent === 'Now' && Math.round(document.getElementById('mhrs').scrollLeft / 64) === App.dbg().tlStops().findIndex(s => s.k === 'n')"), 'the strip goes back to Now')
        await click('[data-act="mfull"]', 500); ok(await ev("document.querySelector('.rwrap').getBoundingClientRect().height >= innerHeight - 1"), 'full screen covers the page'); await click('[data-act="mfull"]', 400)
        await ev("document.querySelector('[data-act=\"rmode\"][data-t=\"loop\"]').click()"); await page.wait_for_timeout(500); ok(await ev("!!document.querySelector('#radslot') && !document.querySelector('#mapslot')"), 'NWS loop still there')
        await ev("document.querySelector('[data-act=\"rmode\"][data-t=\"map\"]').click()"); await page.wait_for_timeout(800); ok(await ev("!!document.querySelector('#mapslot .leaflet-container')"), 'and back to the map')
        # 6. meso alias opens More at the discussions
        await ev("App.go('meso')"); await page.wait_for_timeout(1200)
        ok(await ev("location.hash === '#more' && document.querySelector('#g-disc').open"), 'old Stations link opens More with discussions open')
        # 7. journal
        await ev("App.go('weather')"); await page.wait_for_timeout(500); await click('[data-act="jnote"]', 1200)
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
        t = await ev("document.querySelector('#main').innerText"); ok('more: storm history' in t.lower() and 'now: severe and flood' in t.lower(), 'layout page lists Now and More sections')
        await page.screenshot(path=f'{OUT}/settings_brief.png', full_page=True)
        chk('no page errors', not real_errors(errs), real_errors(errs)[:6])
        await b.close(); chk.done()
asyncio.run(main())
