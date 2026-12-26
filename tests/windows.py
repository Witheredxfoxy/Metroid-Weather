"""Windows app: the real desktop/src-tauri/shim.js with a stand-in for the Rust side. Takes 1 to 3 minutes.   python tests/windows.py"""
from harness import *
SHIM = open(os.path.join(ROOT, 'desktop', 'src-tauri', 'shim.js'), encoding='utf-8').read()
REL = json.dumps({'body': 'versionCode: 43\nversionName: 4.9.1', 'assets': [{'name': 'MetroidWeather.apk'}, {'name': 'MetroidWeather-Windows-Setup.exe'}]})
FAKE = """
window.__MW = {v: '4.9', c: 42};
window.__TAURI_INTERNALS__ = { invoke(cmd, args) {
  window.pyCall(cmd, [JSON.stringify(args || {})]);
  if (cmd === 'http_get') { if (/api\\.github\\.com/.test(args.url)) return Promise.resolve([200, %s]); return window.pyFetch(args.url).then(r => [r[0], r[1]]); }
  if (cmd === 'http_bin') return (args.range ? window.pyFetchR(args.url, args.range) : window.pyFetchB(args.url)).then(r => [r[0], r[1]]);
  if (cmd === 'get_autostart') return Promise.resolve(false);
  if (cmd === 'set_autostart') return Promise.resolve(!!args.on);
  if (cmd === 'save_text') return Promise.resolve(true);
  if (cmd === 'open_text') return Promise.resolve(null);
  return Promise.resolve(null);
} };
""" % json.dumps(REL)

async def main():
    async with async_playwright() as p:
        b = await launch(p, '--autoplay-policy=no-user-gesture-required')
        ctx = await b.new_context(viewport={'width': 470, 'height': 860})
        page, errs, calls = await new_page(ctx, call=lambda calls: lambda m, a: calls.append([m, json.loads(a[0]) if a else None]))
        prefs = {'place': {'n': 'Yukon', 'st': 'OK', 'lat': LAT, 'lon': LON, 'zip': ''}, 'recent': [], 'setupDone': True, 'safe': 'Hall closet', 'hide': []}
        await page.add_init_script(FAKE + SHIM + "\nwindow.__sset = t => { const b = document.createElement('button'); b.dataset.act = 'sset'; b.dataset.t = t; document.querySelector('#main').appendChild(b); b.click(); b.remove(); };\ntry{ if(!localStorage.getItem('prefs')) localStorage.setItem('prefs', %s); localStorage.setItem('shown', JSON.stringify(['urn:test:tor'])); }catch(e){}" % json.dumps(json.dumps(prefs)))
        P = lambda s: print(s, flush=True)
        chk = Checks()
        await page.goto(APP + '#weather'); await page.wait_for_timeout(12000)
        chk('loads', await page.evaluate("!!(window.App && App.go) && App.dbg().SETS.some(x => x.id === 'desk')"), errs[:6])
        sp = [c for c in calls if c[0] == 'set_prefs']
        chk('location pushed to the alert checker', sp and sp[-1][1]['prefs']['hasLoc'] and abs(sp[-1][1]['prefs']['lat'] - LAT) < 1e-3, sp[-1:] )
        chk('weather data came through Rust http_get', sum(1 for c in calls if c[0] == 'http_get') > 10)
        # Settings list
        await page.evaluate("App.go('settings')"); await page.wait_for_timeout(600)
        rows = await page.evaluate("[...document.querySelectorAll('#main .slist [data-act=sset]')].map(b => b.dataset.t)")
        chk('phone-only rows hidden', not any(x in rows for x in ['heads', 'storm', 'speak', 'morning', 'health']), rows)
        chk('Windows app row present', 'desk' in rows, rows)
        txt = {}
        for s in ['notif', 'alarm', 'update', 'desk', 'look', 'backup', 'loc', 'about']:
            await page.evaluate(f"__sset('{s}')"); await page.wait_for_timeout(350)
            txt[s] = await page.evaluate("document.querySelector('#main').innerText.replace(/\\s+/g, ' ')")
        chk('notifications panel works', 'Every 1½ minutes' in txt['notif'] and 'Windows notification settings' in txt['notif'] and 'Android settings' not in txt['notif'], txt['notif'][:500])
        chk('alarm panel works', 'Brings Metroid Weather to the front' in txt['alarm'] and 'Do Not Disturb' not in txt['alarm'] and 'Silence alarm' in txt['alarm'], txt['alarm'][:400])
        chk('update panel works', 'this computer' in txt['update'].lower() and 'MetroidWeather-Windows-Setup.exe' in txt['update'] and 'version 4.9' in txt['update'], txt['update'][:400])
        chk('look panel', 'Match Windows' in txt['look'] and 'Zooms the whole app' in txt['look'], txt['look'][:300])
        chk('desk panel', 'Start with Windows' in txt['desk'] and 'Keep running in the tray' in txt['desk'], txt['desk'][:300])
        # switches
        await page.evaluate("__sset('desk')"); await page.wait_for_timeout(300)
        await page.click('input[data-desk="autostart"]', force=True); await page.wait_for_timeout(300)
        chk('start with Windows switch', any(c[0] == 'set_autostart' and c[1]['on'] for c in calls) and await page.evaluate("NativeNet.deskGet('autostart') === true"))
        await page.click('input[data-desk="tray"]', force=True); await page.wait_for_timeout(300)
        sp = [c for c in calls if c[0] == 'set_prefs']
        chk('tray switch reaches Rust', sp[-1][1]['prefs']['tray'] is False, sp[-1:])
        await page.evaluate("window.__mwPoll({at: Date.now() - 30000, n: 2})"); await page.evaluate("App.dbg().rerender()"); await page.wait_for_timeout(300)
        t = await page.evaluate("document.querySelector('#main').innerText")
        chk('last background check shown', '2 alerts for your location' in t, t[:300])
        await page.click('button[data-act="desktest"]'); await page.wait_for_timeout(200)
        chk('test pop-up', any(c[0] == 'notify' and 'test' in c[1]['title'] for c in calls))
        # alert levels reach Rust
        await page.evaluate("__sset('notif')"); await page.wait_for_timeout(300)
        await page.click('button[data-act="testend"]'); await page.wait_for_timeout(200)
        chk('a warning that ends gets a pop-up too, and the test says TEST', any(c[0] == 'notify' and c[1]['title'].startswith('TEST: Tornado Warning ended') for c in calls) and [c for c in calls if c[0] == 'set_prefs'][-1][1]['prefs']['kinds'].get('endOn') is True)
        await page.evaluate("document.querySelector('input[data-hz=lv_adv]').click()"); await page.wait_for_timeout(300)
        sp = [c for c in calls if c[0] == 'set_prefs']
        chk('alert level switch reaches Rust', sp[-1][1]['prefs']['kinds']['lv_adv'] is False and sp[-1][1]['prefs']['kinds']['cat_severe'] is True, sp[-1:])
        await page.evaluate("document.querySelector('button[data-act=snooze][data-t=\\'60\\']').click()"); await page.wait_for_timeout(500)
        sp = [c for c in calls if c[0] == 'set_prefs']
        chk('snooze reaches Rust', sp[-1][1]['prefs']['snooze'] > time.time() * 1000 + 50 * 60000, sp[-1:])
        # updates
        await page.evaluate("__sset('update')"); await page.wait_for_timeout(300)
        await page.click('button[data-act="updcheck"]'); await page.wait_for_timeout(500)
        t = await page.evaluate("document.querySelector('#main').innerText")
        chk('update check finds 4.9.1', 'Version 4.9.1 is ready' in t, t[:400])
        await page.click('button[data-act="oset"][data-t="download"]'); await page.wait_for_timeout(200)
        chk('download opens the installer link', any(c[0] == 'open_url' and c[1]['url'].endswith('MetroidWeather-Windows-Setup.exe') for c in calls))
        # links
        n0 = len(calls)
        await page.evaluate("(() => { const a = document.createElement('a'); a.href = 'https://www.mesonet.org/'; a.textContent = 'x'; a.id = 'lnk'; document.querySelector('#main').appendChild(a); })()")
        await page.click('#lnk'); await page.wait_for_timeout(300)
        chk('outside links open in the browser', any(c[0] == 'open_url' and 'mesonet' in c[1]['url'] for c in calls[n0:]) and page.url.startswith('file:'), page.url)
        # text size
        await page.evaluate("__sset('look')"); await page.wait_for_timeout(300)
        await page.click('[data-act="look"][data-k="ts"][data-t="115"]'); await page.wait_for_timeout(300)
        chk('text size zooms the window', any(c[0] == 'set_zoom' and abs(c[1]['z'] - 1.15) < 1e-6 for c in calls))
        # backup
        await page.evaluate("__sset('backup')"); await page.wait_for_timeout(300)
        bk = await page.query_selector('button[data-act="bksave"], button[data-act="backup"]')
        if bk: await bk.click(); await page.wait_for_timeout(400)
        t = await page.evaluate("document.querySelector('#main').innerText")
        chk('backup saves through Rust', any(c[0] == 'save_text' and 'metroid-weather-backup' in c[1]['text'] for c in calls) and 'Backup saved' in t, [c[0] for c in calls[-5:]])
        # alarm
        await page.evaluate("window.__mwAlarm({event: 'Tornado Warning', head: 'test'})"); await page.wait_for_timeout(800)
        st = await page.evaluate("[location.hash.slice(1), document.querySelector('#main').innerText.slice(0, 200)]")
        chk('alarm opens the shelter screen', st[0] == 'shelter', st)
        await page.click('button[data-act="silence"]'); await page.wait_for_timeout(300)
        chk('silence stops the siren', any(c[0] == 'alarm_done' for c in calls))
        # alerts tab settings card, setup checklist
        await page.evaluate("App.go('alerts')"); await page.wait_for_timeout(600)
        t = await page.evaluate("(document.querySelector('#s-aset') || {}).innerText || ''")
        chk('alerts tab card without Storm mode', 'Notifications' in t and 'Storm mode' not in t and ('1½ min' in t or 'Snoozed' in t), t[:300])
        await page.evaluate("App.go('setup')"); await page.wait_for_timeout(500)
        t = await page.evaluate("document.querySelector('#main').innerText.replace(/\\s+/g, ' ')")
        chk('setup checklist for Windows', 'Alert pop-ups' in t and 'Start with Windows' in t and 'Battery' not in t and 'Spoken' not in t, t[:400])
        # sharing
        await page.evaluate("App.go('weather')"); await page.wait_for_timeout(500)
        await page.evaluate("NativeNet.text('hello there')"); await page.wait_for_timeout(400)
        chk('texting copies instead', 'Copied' in await page.evaluate("(document.getElementById('toast') || {}).textContent || ''"))
        if os.environ.get('SHOTS'):
            for s in ['desk', 'notif', 'update']:
                await page.evaluate(f"__sset('{s}')"); await page.wait_for_timeout(400)
                await page.screenshot(path=f'{OUT}/desk_{s}.png')
            await page.evaluate("App.go('weather')"); await page.wait_for_timeout(800); await page.screenshot(path=f'{OUT}/desk_now.png')
        chk('no page errors', not real_errors(errs), real_errors(errs)[:6])
        await b.close(); chk.done()
asyncio.run(main())
