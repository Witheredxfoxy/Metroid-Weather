"""Presses every button on every page and lists any that cause an error. Slow (about 10 minutes); read the summary at the end.   python tests/taps.py"""
from harness import *

async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page, errs, calls = await new_page(ctx)
        await page.add_init_script(phone_script(PLACES))
        P = lambda s: print(s, flush=True)
        await page.goto(debug_copy() + '#weather'); await page.wait_for_timeout(16000)
        if not await page.evaluate('!!(window.App && App.go)'): P('LOAD FAILED: ' + str(errs[:6])); sys.exit(1)
        await page.wait_for_timeout(20000)
        SKIPACT = {'recent', 'cadd', 'lmode', 'bgloc'}
        mark = [0]
        def new_errs():
            e = [x for x in errs[mark[0]:] if 'favicon' not in x and 'ERR_' not in x and 'Failed to load resource' not in x]; mark[0] = len(errs); return e
        P('LOAD: ' + str(new_errs()[:20]))
        async def open_page(pg):
            if pg.startswith('set:'):
                await page.evaluate("App.go('weather'); App.go('settings')"); await page.wait_for_timeout(150)
                if pg != 'set:':
                    await page.evaluate(f"(() => {{ const b = document.querySelector('[data-act=\"sset\"][data-t=\"{pg[4:]}\"]'); if (b) b.click(); }})()")
            else:
                await page.evaluate(f"App.go('{pg}')")
            await page.wait_for_timeout(250)
        pages = ['weather', 'radar', 'euro', 'alerts', 'more']
        await open_page('set:'); sets = await page.evaluate("[...document.querySelectorAll('[data-act=\"sset\"]')].map(b => b.dataset.t).filter(Boolean)")
        pages += ['set:'] + ['set:' + t for t in dict.fromkeys(sets)]
        found = {}
        total = 0
        for pg in pages:
            await open_page(pg)
            # open every group once (remembered), and every card
            for _ in range(12):
                n = await page.evaluate("(() => { const d = [...document.querySelectorAll('details.grp:not([open]) > summary')][0]; if (!d) return 0; d.click(); return 1; })()")
                if not n: break
                await page.wait_for_timeout(250)
            descs = await page.evaluate("""(() => { const seen = {}, out = [];
              for (const b of document.querySelectorAll('#main [data-act], #main details:not(.grp) > summary')) {
                const a = b.dataset.act || 'summary', key = a + '|' + (b.dataset.t || '') + '|' + (b.dataset.k || '') + '|' + (b.dataset.id || '') + '|' + (b.dataset.g || '');
                const sel = b.dataset.act ? `[data-act="${a}"]` + ['t', 'k', 'id', 'g'].filter(x => b.dataset[x] !== undefined).map(x => `[data-${x}="${CSS.escape(b.dataset[x])}"]`).join('') : 'details:not(.grp) > summary';
                const all = [...document.querySelectorAll('#main ' + sel)], idx = all.indexOf(b);
                seen[key] = (seen[key] || 0) + 1; if (seen[key] > 2) continue;
                out.push([a, sel, idx, (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 40)]); }
              return out; })()""")
            P(f'PAGE {pg}: {len(descs)} controls')
            for a, sel, idx, label in descs:
                if a in SKIPACT: continue
                await open_page(pg); total += 1
                ok = await page.evaluate(f"(() => {{ const b = document.querySelectorAll('#main ' + {json.dumps(sel)})[{idx}]; if (!b) return false; b.scrollIntoView({{block: 'center'}}); b.dispatchEvent(new MouseEvent('click', {{bubbles: true, cancelable: true}})); return true; }})()")
                await page.wait_for_timeout(350)
                if a in ('ctog', 'ex', 'summary'):  # put it back the way it was
                    await page.evaluate(f"(() => {{ const b = document.querySelectorAll('#main ' + {json.dumps(sel)})[{idx}]; if (b) b.dispatchEvent(new MouseEvent('click', {{bubbles: true, cancelable: true}})); }})()"); await page.wait_for_timeout(200)
                e = new_errs()
                if e: found.setdefault(f'{pg} :: {a} {sel} #{idx} "{label}"', e[:4]); P(f'   !! {pg} {a} "{label}": {e[:3]}')
                # the page itself must still render
                sec = await page.evaluate("[...document.querySelectorAll('#main .card h2 .ht')].filter(h => h.textContent === 'Section offline').length")
                if sec: P(f'   !! Section offline after {a} "{label}"')
        # typing
        await open_page('set:loc'); await page.fill('#csearch', 'Moore'); await page.wait_for_timeout(1500); await page.fill('#wsearch', 'Lawton'); await page.wait_for_timeout(1500)
        await open_page('more'); await page.fill('#jtext', 'test note <b>bold</b> & "quotes"'); await page.evaluate("document.querySelector('[data-act=jsave]').click()"); await page.wait_for_timeout(800)
        P('TYPING: ' + str(new_errs()[:5]) + ' | note escaped: ' + str(await page.evaluate("!document.querySelector('#s-jour b:not(.hud)') || ![...document.querySelectorAll('#s-jour .jent p')].some(p => p.querySelector('b'))")))
        ids = await page.evaluate("(() => { const c = {}; for (const e of document.querySelectorAll('[id]')) c[e.id] = (c[e.id] || 0) + 1; return Object.entries(c).filter(([k, v]) => v > 1); })()")
        P(f'CLICKED {total} controls; problems on {len(found)}; duplicate ids on More: {ids}')
        for k, v in found.items(): P(' * ' + k + '\n     ' + '\n     '.join(v))
        P('ERRORS: ' + str([e for e in errs if 'favicon' not in e][:12]))
        await b.close()
asyncio.run(main())
