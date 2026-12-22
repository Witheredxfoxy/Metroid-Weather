"""Odd situations: SCEN=offline, nolo (no location), metric, first (first run) or storm; also WIDTH=320 and THEME=light.
Prints page sizes, anything wider than the screen, and errors.   SCEN=offline python tests/edge.py"""
from harness import *
SCEN = os.environ.get('SCEN', 'storm'); THEME = os.environ.get('THEME', 'dark'); WIDTH = int(os.environ.get('WIDTH', '390'))
def answer(url): return [0, ''] if SCEN == 'offline' else route45(url)
async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': WIDTH, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page, errs, calls = await new_page(ctx, fetch=answer)
        prefs = json.loads(json.dumps(PLACES))
        prefs['theme'] = THEME
        if SCEN == 'nolo': prefs.pop('place'); prefs['recent'] = []
        if SCEN == 'metric': prefs['units'] = {'t': 'C', 'w': 'kmh', 'r': 'mm', 'p': 'hPa', 'h24': True}
        if SCEN == 'first': prefs = {}
        await page.add_init_script(phone_script(prefs))
        P = lambda s: print(s, flush=True)
        await page.goto(debug_copy() + '#weather'); await page.wait_for_timeout(16000)
        await page.wait_for_timeout(int(os.environ.get('WAIT', '20000')))
        P(f'SCEN {SCEN} theme={THEME} width={WIDTH}: early errors {[e for e in errs if "favicon" not in e and "ERR_" not in e][:8]}')
        mark = len(errs)
        tabs = ['setup'] if SCEN == 'first' else ['weather', 'radar', 'euro', 'alerts', 'more', 'settings']
        for t in tabs:
            await page.evaluate(f"App.go('{t}')"); await page.wait_for_timeout(600)
            for _ in range(12):
                n = await page.evaluate("(() => { const d = [...document.querySelectorAll('details.grp:not([open]) > summary')][0]; if (!d) return 0; d.click(); return 1; })()")
                if not n: break
                await page.wait_for_timeout(300)
            info = await page.evaluate("""(() => { const de = document.documentElement, w = de.clientWidth;
              const wide = [...document.querySelectorAll('#main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1 && !e.closest('.scroll, .leaflet-container, .hscroll, .tl, .hrs, pre, .tg5, .chart, svg, .ctab, .mlay, .rpc, .stab, .seg, .recent, .cdc, .chips, .jumps, .daysx, .hourly') ; }).slice(0, 6).map(e => e.tagName + '.' + e.className.toString().slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().right) + ' ' + (e.innerText || '').slice(0, 30).replace(/\\n/g, ' '));
              return { h: de.scrollHeight, sw: de.scrollWidth, w, off: [...document.querySelectorAll('#main .card h2 .ht')].filter(h => h.textContent === 'Section offline').length, wide }; })()""")
            await page.screenshot(path=f'{OUT}/edge_{SCEN}_{THEME}_{WIDTH}_{t}.png', full_page=True)
            e = [x for x in errs[mark:] if 'favicon' not in x and 'ERR_' not in x and 'Failed to load' not in x]; mark = len(errs)
            P(f'  {t}: {info["h"]}px, page width {info["sw"]}/{info["w"]}, section offline {info["off"]}, too wide {info["wide"]}, errors {e[:6]}')
        P('ERRORS: ' + str([e for e in errs if 'favicon' not in e][:12]))
        await b.close()
asyncio.run(main())
