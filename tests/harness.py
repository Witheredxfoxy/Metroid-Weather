"""Shared test harness for Metroid Weather.

It opens the app's own web files (app/src/main/assets) in Chrome with a stand-in for the phone (phone_mock.js) and answers the
app's web requests from saved NOAA files in fixtures/, made-up test alerts, or, for a few feeds, the real NOAA servers (kept in
tests/.cache afterwards). Every alert marked TEST FIXTURE is invented.
"""
import asyncio, base64, datetime as dt, gzip, hashlib, json, os, re, shutil, sys, tempfile, time, urllib.error, urllib.request
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, 'app', 'src', 'main', 'assets')
FX = os.path.join(HERE, 'fixtures', 'nws'); FX3 = os.path.join(HERE, 'fixtures', 'points'); IMG = os.path.join(HERE, 'fixtures', 'img')
CACHE = os.path.join(HERE, '.cache'); OUT = os.path.join(HERE, 'out')
os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get('CHROME') or next((p for p in (shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chrome'), r'C:\Program Files\Google\Chrome\Application\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') if p and os.path.exists(p)), None)

def file_url(folder): return 'file:///' + folder.replace(os.sep, '/').lstrip('/') + '/index.html'
APP = file_url(ASSETS)

def debug_copy():
    """A copy of the app whose silent catches and caught section errors are printed to the console."""
    d = os.path.join(tempfile.gettempdir(), 'metroid-debug-app'); shutil.rmtree(d, ignore_errors=True); shutil.copytree(ASSETS, d)
    p = os.path.join(d, 'app.js'); L = open(p, encoding='utf-8').read().split('\n')
    for i, l in enumerate(L): L[i] = l.replace('catch (e) {}', f"catch (e) {{ console.error('SWALLOWED@{i+1}', String(e && e.message), String(e && e.stack).split('\\n')[1]); }}")
    s = '\n'.join(L).replace("const safe = (f, D) => { try { return f(D); } catch (e) {", "const safe = (f, D) => { try { return f(D); } catch (e) { console.error('SECTION ' + (f.name || '?') + ': ' + e.message + ' @ ' + String(e.stack).split('\\n')[1]);", 1)
    open(p, 'w', encoding='utf-8').write(s); return file_url(d)

async def tiles(r):
    """Map pictures: small stand-ins, never the real map servers."""
    u = r.request.url
    if 'radar.weather.gov/ridge' in u: await r.fulfill(path=IMG + '/k.gif', content_type='image/gif')
    elif any(h in u for h in ['opengeo', 'nowcoast', 'mapservices']): await r.fulfill(path=IMG + ('/rad.png' if 'radar_base' in u else '/ref.png'), content_type='image/png')
    elif 'charts.ecmwf.int/content' in u: await r.fulfill(path=IMG + '/ref.png', content_type='image/png')
    else: await r.abort()

async def launch(p, *extra): return await p.chromium.launch(executable_path=CHROME, args=['--allow-file-access-from-files', *extra])

SYN = True  # add the made-up watches and warnings to the alert feed

ids = {}
for f in ['afd', 'cli', 'epd', 'spd']:
    ids[json.load(open(f'{FX}/{f}.json'))['id']] = f'{f}.json'

def route(url):
    if 'radar_base_reflectivity_time/ImageServer/query' in url:
        import time as _t
        n = int(_t.time() * 1000)
        return [200, json.dumps({'features': [{'attributes': {'idp_validtime': n - k * 7 * 60000}} for k in range(12)]})]
    if SYN and 'spcmdrss.xml' in url:
        x = open(f'{FX}/mdrss.xml').read()
        item = '''<item><link>https://www.spc.noaa.gov/products/md/md2501.html</link><title>SPC MD 2501</title><description><![CDATA[<pre>Mesoscale Discussion 2501

   Areas affected...Central Oklahoma

   Concerning...Severe potential...Tornado Watch likely

   Valid 051400Z - 051600Z

   Probability of Watch Issuance...80 percent

   SUMMARY...Supercells moving into central Oklahoma will pose a tornado and large hail risk this afternoon. A tornado watch will likely be needed soon.

LAT...LON   35209830 35909830 35909720 35209720 35209830

</pre>]]></description></item>'''
        return [200, x.replace('<item>', item + '<item>', 1)]
    return route0(url)
def route0(url):
    m = {
        r'/alerts/active': 'alerts.json',
        r'/stations/(K\w+)/observations/latest': None,
        r'/gridpoints/OUN/97,94/forecast/hourly$': 'hourly.json',
        r'/gridpoints/OUN/97,94/forecast$': 'fcst.json',
        r'/gridpoints/OUN/97,94$': 'grid.json',
        r'/gridpoints/OUN/88,96/forecast/hourly$': 'y_hourly.json',
        r'/gridpoints/OUN/88,96/forecast$': 'y_fcst.json',
        r'/gridpoints/OUN/88,96$': 'y_grid.json',
        r'/stations/(K\w+)/observations\?limit': 'OBSL',
        r'spcmdrss.xml': 'mdrss.xml',
        r'day1fw_windrh': 'fw1.json', r'day1fw_dryt': 'fw1d.json', r'day2fw_windrh': 'fw2.json',
        r'noaa-scales': 'scales.json', r'planetary-k-index': 'kp.json', r'3-day-forecast': 'swpc3day.txt',
        r'types/AFD/locations/OUN': 'afdlist.json', r'types/CLI/locations/OKC': 'clilist.json',
        r'types/PMD/locations/EPD': 'pmdepd.json', r'types/PMD/locations/SPD': 'pmdspd.json',
        r'fxus06.html': 'cpc.html',
        r'today.csv': 'lsr_test.csv',
        r'watch/ww0707.html': 'ww.html',
    }
    for pat, f in m.items():
        mm = re.search(pat, url)
        if mm:
            if f is None:
                f = f'obs_{mm.group(1)}.json'
            elif f == 'OBSL':
                f = f'obsl_{mm.group(1)}.json'
            break
    else:
        mm = re.search(r'day(\d)otlk_(\w+)\.lyr', url)
        if mm:
            f = f'spc{mm.group(1)}{mm.group(2)}.json'
        elif (mm := re.search(r'Day(\d)_Latest', url)):
            f = f'ero{mm.group(1)}.json'
        elif (mm := re.search(r'/products/([0-9a-f-]{36})$', url)):
            f = ids.get(mm.group(1))
        else:
            f = None
    p = f'{FX}/{f}' if f else None
    if not p or not os.path.exists(p):
        return [404, 'not found']
    body = open(p, encoding='latin-1' if f.endswith('.csv') else 'utf-8').read()
    if SYN and f == 'alerts.json':
        j = json.loads(body)
        import datetime as _dt
        _now = _dt.datetime.now(_dt.timezone.utc)
        iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%S+00:00')
        j['features'].insert(0, {'geometry': {'type': 'Polygon', 'coordinates': [[[-97.98, 35.38], [-97.70, 35.38], [-97.70, 35.60], [-97.98, 35.60], [-97.98, 35.38]]]}, 'properties': {
            'id': 'urn:test:tor', 'status': 'Actual', 'messageType': 'Alert', 'event': 'Tornado Warning',
            'headline': 'TEST FIXTURE: Tornado Warning for Canadian County', 'areaDesc': 'Canadian, OK', 'geocode': {'SAME': ['040017']},
            'severity': 'Extreme', 'certainty': 'Observed', 'urgency': 'Immediate', 'sent': iso(_now), 'onset': iso(_now), 'ends': iso(_now + _dt.timedelta(minutes=40)),
            'senderName': 'NWS Norman OK', 'description': 'Synthetic test warning.', 'instruction': 'Test only.',
            'parameters': {'eventMotionDescription': [iso(_now - _dt.timedelta(minutes=2)).replace('+00:00', '-00:00') + '...storm...236DEG...32KT...35.42,-97.92'], 'tornadoDetection': ['RADAR INDICATED'], 'maxHailSize': ['1.00']}}})
        j['features'].insert(0, {'properties': {
            'id': 'urn:test:ww', 'status': 'Actual', 'messageType': 'Alert', 'event': 'Tornado Watch', 'headline': 'TEST FIXTURE: Tornado Watch 707',
            'areaDesc': 'Oklahoma, OK', 'geocode': {'SAME': ['040109', '040017']}, 'severity': 'Severe', 'certainty': 'Possible', 'urgency': 'Future',
            'sent': iso(_now), 'onset': iso(_now), 'ends': iso(_now + _dt.timedelta(hours=6)), 'senderName': 'NWS Storm Prediction Center', 'description': 'Synthetic watch.',
            'parameters': {'VTEC': ['/O.NEW.KWNS.TO.A.0707.261205T1800Z-261206T0300Z/']}}})
        j['features'].insert(0, {'properties': {
            'id': 'urn:test:1', 'status': 'Actual', 'messageType': 'Alert', 'event': 'Tornado Watch',
            'headline': 'TEST FIXTURE: Tornado Watch issued for Oklahoma County until 11 PM',
            'areaDesc': 'Oklahoma, OK; Cleveland, OK', 'geocode': {'SAME': ['040109', '040027']},
            'severity': 'Severe', 'certainty': 'Possible', 'urgency': 'Future', 'sent': '2026-12-05T19:00:00Z',
            'onset': '2026-12-05T19:00:00Z', 'ends': '2026-12-06T05:00:00Z', 'senderName': 'NWS Storm Prediction Center',
            'description': 'Synthetic test alert.', 'instruction': 'Test only.', 'parameters': {}}})
        # a metro warning far from every place (Kingfisher County): should NOT notify
        j['features'].insert(0, {'geometry': {'type': 'Polygon', 'coordinates': [[[-98.10, 35.85], [-97.90, 35.85], [-97.90, 36.05], [-98.10, 36.05], [-98.10, 35.85]]]}, 'properties': {
            'id': 'urn:test:far', 'status': 'Actual', 'messageType': 'Alert', 'event': 'Severe Thunderstorm Warning',
            'headline': 'TEST FIXTURE: Severe Thunderstorm Warning for Kingfisher County', 'areaDesc': 'Kingfisher, OK', 'geocode': {'SAME': ['040073']},
            'severity': 'Severe', 'certainty': 'Observed', 'urgency': 'Immediate', 'sent': iso(_now), 'onset': iso(_now), 'ends': iso(_now + _dt.timedelta(minutes=45)),
            'senderName': 'NWS Norman OK', 'description': 'Synthetic far warning.', 'instruction': 'Test only.', 'parameters': {}}})
        body = json.dumps(j)
    return [200, body]

def okfeed(keep):
    c, b = route('https://api.weather.gov/alerts/active?area=OK')
    j = json.loads(b); j['features'] = [f for f in j['features'] if f['properties']['id'] in keep]; return [200, json.dumps(j)]
def route24(url):
    R = lambda f: [200, open(f, encoding='utf-8').read()]
    if 'uv_index/bulletin.txt' in url: return R(f'{FX3}/uv.txt')
    if '/points/32.7930,-96.7670' in url: return R(f'{FX3}/pt.json')
    if '/points/35.5067,-97.7625' in url: return R(f'{FX3}/pt_yukon.json')
    if '/points/35.4500,-97.8500' in url: return R(f'{FX3}/pt_mustang.json')
    if re.search(r'/gridpoints/FWD/90,105/forecast/hourly', url): return R(f'{FX3}/hr.json')
    if re.search(r'/gridpoints/FWD/90,105/forecast$', url): return R(f'{FX3}/fc.json')
    if re.search(r'/gridpoints/FWD/90,105/stations', url): return R(f'{FX3}/sts.json')
    if re.search(r'/gridpoints/FWD/90,105$', url): return R(f'{FX3}/grid_fwd.json')
    if re.search(r'/gridpoints/OUN/(88,96|85,93)/stations', url): return R(f'{FX3}/sts_oun.json')
    if re.search(r'/gridpoints/OUN/(88,96|85,93)/forecast/hourly', url): return R(FX + '/y_hourly.json')
    if re.search(r'/gridpoints/OUN/(88,96|85,93)/forecast$', url): return R(FX + '/y_fcst.json')
    if re.search(r'/gridpoints/OUN/(88,96|85,93)$', url): return R(FX + '/y_grid.json')
    if re.search(r'/stations/(KDAL|KRBD|KADS|KJWG)/observations/latest', url): return R(f'{FX3}/ob.json')
    if re.search(r'/stations/(KDAL|KRBD|KADS|KJWG)/observations\?limit', url): return [200, '{"features":[]}']
    if 'types/AFD/locations/FWD' in url: return R(FX + '/afdlist.json')
    if 'types/CLI/locations/DAL' in url or 'types/CLI/locations/OKC' in url: return R(FX + '/clilist.json')
    if 'types/CLI/locations/' in url: return [200, '{"@graph":[]}']
    if 'alerts/active?point=32.7930,-96.7670' in url:
        import datetime as _dt
        n = _dt.datetime.now(_dt.timezone.utc); iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%S+00:00')
        return [200, json.dumps({'features': [{'geometry': None, 'properties': {'id': 'urn:test:dal', 'status': 'Actual', 'messageType': 'Alert', 'event': 'Wind Advisory', 'headline': 'TEST FIXTURE: Wind Advisory for Dallas County', 'areaDesc': 'Dallas, TX', 'geocode': {'SAME': ['048113']}, 'severity': 'Moderate', 'certainty': 'Likely', 'urgency': 'Expected', 'sent': iso(n), 'onset': iso(n), 'ends': iso(n + _dt.timedelta(hours=8)), 'senderName': 'NWS Fort Worth TX', 'description': 'Synthetic.', 'instruction': 'Test only.', 'parameters': {'VTEC': ['/O.NEW.KFWD.WI.Y.0012.261205T2200Z-261206T0600Z/']}}}]})]
    if 'alerts/active?point=' in url: return okfeed({'urn:test:tor', 'urn:test:ww'})
    if 'alerts/active?area=' in url: return [500, 'should not be called']
    return route(url)

MOCK = open(os.path.join(HERE, 'phone_mock.js'), encoding='utf-8').read().replace("version(){ return '2.6'; }", "version(){ return '2.7'; }")
MOCK = MOCK.replace("hazardPrefs(){ return JSON.stringify(this._hz); }", "hazardPrefs(){ return JSON.stringify(Object.assign({rainAlerts: true, tempBar: true, frzOn: true, frzMin: 32, gustOn: true, gustMin: 45, heatOn: true, heatMin: 105, swingOn: false, swingMin: 20, qOn: false, qFrom: 1320, qTo: 420, lv_warn: true, lv_watch: true, lv_adv: true, lv_other: true, endOn: true}, this._hz)); }, pushEnded(...a){ window.pyCall('pushEnded', a); }, _ts: 100, textScale(){ return this._ts; }, setTextScale(v){ this._ts = v; window.pyCall('setTextScale', [v]); }").replace("/On$|^notifyAll$", "/On$|^rainAlerts$|^tempBar$|^qOn$|^notifyAll$")
MOCK = MOCK.replace("window.NativeNet = {", "window.NativeNet = {\n  getBin(id, url){ window.pyFetchB(url).then(([c,b]) => setTimeout(() => App.net(id, c, b), 30)); }, stormDays(){ return JSON.stringify(window.__SD || {}); }, _nc: {at: Date.now() - 3*60000, checked: Date.now() - 60000, dt: 8, series: [0,0,0,0,0,1,2,2,3,2,1,0,0], now: 0, start: 25, end: 55, peak: 3, mph: 31, dir: 62, conf: true, echo: 900, near: 14, nearDir: 245, nearLv: 2}, nowcastLast(){ return JSON.stringify(this._nc); }, nowcast(f){ window.pyCall('nowcast', [f]); setTimeout(() => App.nowcast(this._nc), 80); },", 1)
NOW = dt.datetime.now(dt.timezone.utc)
CT = dt.timezone(dt.timedelta(hours=-6))
iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%S+00:00')
d12 = NOW.replace(hour=12, minute=0, second=0, microsecond=0)
if NOW.hour < 12: d12 -= dt.timedelta(days=1)
def spcdate(d): return d.strftime('%Y%m%d%H%M')
LAT, LON = 35.5067, -97.7625
def poly(dl=1.2):
    return {'type': 'Polygon', 'coordinates': [[[LON - dl, LAT - dl], [LON + dl, LAT - dl], [LON + dl, LAT + dl], [LON - dl, LAT + dl], [LON - dl, LAT - dl]]]}
def spc_gj(day, label, label2=''):
    v = d12 + dt.timedelta(days=day - 1)
    feats = [] if label is None else [{'type': 'Feature', 'geometry': poly(), 'properties': {'LABEL': label, 'LABEL2': label2, 'VALID': spcdate(v), 'EXPIRE': spcdate(v + dt.timedelta(days=1)), 'ISSUE': spcdate(NOW)}}]
    if label is None: feats = [{'type': 'Feature', 'geometry': {'type': 'Polygon', 'coordinates': [[[-80, 30], [-79, 30], [-79, 31], [-80, 30]]]}, 'properties': {'LABEL': 'TSTM', 'VALID': spcdate(v), 'EXPIRE': spcdate(v + dt.timedelta(days=1)), 'ISSUE': spcdate(NOW)}}]
    return json.dumps({'type': 'FeatureCollection', 'features': feats})
SPCX = {('1', 'cat'): 'TSTM', ('1', 'torn'): None, ('1', 'wind'): None, ('1', 'hail'): None,
        ('2', 'cat'): 'SLGT', ('2', 'torn'): '0.05', ('2', 'wind'): '0.15', ('2', 'hail'): '0.15',
        ('3', 'cat'): 'MRGL', ('3', 'prob'): '0.05'}
def series(vals):
    return {'uom': 'wmoUnit:percent', 'values': [{'validTime': iso(t) + '/PT1H', 'value': v} for t, v in vals]}
def grid_body():
    j = json.load(open(FX + '/y_grid.json'))
    p = j['properties']; base = NOW.replace(minute=0, second=0, microsecond=0)
    tomorrow_ct = (NOW.astimezone(CT) + dt.timedelta(days=1)).replace(hour=15, minute=0, second=0, microsecond=0)
    t0 = tomorrow_ct.astimezone(dt.timezone.utc)
    th, g50, g60 = [], [], []
    for h in range(0, 24 * 7):
        t = base + dt.timedelta(hours=h)
        win = t0 <= t < t0 + dt.timedelta(hours=6)
        th.append((t, 60 if win else (20 if h < 6 else 0)))
        g50.append((t, 30 if win else 0)); g60.append((t, 10 if win else 0))
    p['probabilityOfThunder'] = series(th); p['potentialOf50mphWindGusts'] = series(g50); p['potentialOf60mphWindGusts'] = series(g60)
    return json.dumps(j)
# HRRR: an hourly run 2 h ago and the last synoptic run with 48 h
RUN = (NOW - dt.timedelta(hours=2)).replace(minute=0, second=0, microsecond=0)
SYN = (NOW - dt.timedelta(hours=3)).replace(minute=0, second=0, microsecond=0); SYN = SYN.replace(hour=SYN.hour - SYN.hour % 6)
def hrrr_listing(day):
    names = []
    for r, mx in [(RUN, 18), (SYN, 48)]:
        if r.strftime('%Y%m%d') == day: names += [f'hrrr.t{r.hour:02d}z.wrfsfcf{f:02d}.grib2' for f in range(0, mx + 1)]
    return '<html><select>' + ''.join(f'<option value="{n}">{n}</option>' for n in names) + '</select></html>'
def ps_body():
    j = json.load(open(f'{FX}/ps_live.json'))
    def storm(i, la, lo, ve, vn, ps, ph, pw, pt, mesh):
        f = json.loads(json.dumps(j['features'][0]))
        f['geometry'] = {'type': 'Polygon', 'coordinates': [[[lo - .06, la - .04], [lo + .06, la - .04], [lo + .07, la + .05], [lo - .05, la + .05], [lo - .06, la - .04]]]}
        f['properties'].update({'ID': str(900000 + i), 'MLAT': f'{la:.2f}', 'MLON': f'{lo:.2f}', 'MOTION_EAST': f'{ve:.1f}', 'MOTION_SOUTH': f'{-vn:.1f}', 'ProbSevere': str(ps), 'ProbHail': str(ph), 'ProbWind': str(pw), 'ProbTor': str(pt), 'MESH': str(mesh)})
        return f
    j['features'] = [storm(1, 35.4236, -98.0088, 12.38, 5.13, 45, 35, 20, 12, 1.25), storm(2, 36.52, -97.6, 10, 9, 8, 6, 5, 1, 0.3), storm(3, 34.9, -97.1, 11, 6, 22, 18, 9, 2, 0.8)] + j['features']
    v = NOW - dt.timedelta(minutes=3); j['validTime'] = v.strftime('%Y%m%d_%H%M%S UTC')
    return json.dumps(j)
def ps_listing():
    v = NOW - dt.timedelta(minutes=3)
    return f'<a href="MRMS_PROBSEVERE_{v.strftime("%Y%m%d_%H%M%S")}.json">x</a><a href="MRMS_PROBSEVERE_{(v - dt.timedelta(minutes=2)).strftime("%Y%m%d_%H%M%S")}.json">y</a>'
Y1 = (NOW.astimezone(CT) - dt.timedelta(days=1)).strftime('%y%m%d')
def reports(ymd):
    h = 'Time,F_Scale,Location,County,State,Lat,Lon,Comments\n'
    w = 'Time,Speed,Location,County,State,Lat,Lon,Comments\n'
    g = 'Time,Size,Location,County,State,Lat,Lon,Comments\n'
    if ymd == Y1: g += '2215,175,2 N Yukon,Canadian,OK,35.54,-97.76,Golf ball hail. (OUN)\n'
    return h + w + g
def obs_hist(url):
    m = re.search(r'start=([0-9T:-]+)Z', url); st = dt.datetime.fromisoformat(m.group(1)).replace(tzinfo=dt.timezone.utc)
    thunder = (st.astimezone(CT) + dt.timedelta(hours=8)).strftime('%y%m%d') == Y1
    raw = 'KPWA 052253Z 24015G25KT 10SM -TSRA BKN040CB 22/18 A2990 RMK AO2 TSB2245' if thunder else 'KPWA 042253Z 18008KT 10SM CLR 15/05 A3010 RMK AO2 TSNO'
    return json.dumps({'features': [{'properties': {'rawMessage': raw}}]})

def real(url, binary=False):
    rq = urllib.request.Request(url, headers={'User-Agent': 'MetroidWeather/1.0 (Android; personal weather app)', 'Accept-Encoding': 'gzip'})
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            b = r.read()
            if r.headers.get('Content-Encoding') == 'gzip': b = gzip.decompress(b)
            return [r.status, base64.b64encode(b).decode() if binary else b.decode('utf-8', 'replace')]
    except urllib.error.HTTPError as e: return [e.code, '']
    except Exception as e: return [-1, str(e)]
URLS = []
def route27(url):
    URLS.append(url)
    if any(h in url for h in ['nomads.ncep', 'mrms.ncep', 'day4-8', 'rcc-acis.org', 'mapservices.weather.noaa.gov', 'ncei.noaa.gov', 'source/nwr/JS', 'yesterday.csv']): return real(url)
    m = re.search(r'products/outlook/day(\d)otlk_(\w+)\.lyr\.geojson', url)
    if m: return [200, spc_gj(int(m.group(1)), SPCX.get((m.group(1), m.group(2))))]
    m = re.search(r'day4-8/day(\d)prob\.lyr\.geojson', url)
    if m: return [200, spc_gj(int(m.group(1)), '0.15' if m.group(1) == '5' else None)]
    if 'filter_hrrr_2d.pl' in url and 'file=' not in url: return [200, hrrr_listing(re.search(r'hrrr\.(\d{8})', url).group(1))]
    if 'ProbSevere/PROBSEVERE/?' in url: return [200, ps_listing()]
    if 'ProbSevere/PROBSEVERE/MRMS' in url: return [200, ps_body()]
    m = re.search(r'climo/reports/(\d{6})_rpts\.csv', url)
    if m: return [200, reports(m.group(1))]
    if re.search(r'/stations/KPWA/observations\?start=', url): return [200, obs_hist(url)]
    if re.search(r'/gridpoints/OUN/(88,96|85,93)$', url): return [200, grid_body()]
    return route24(url)
BIN = []
def fetchb(url):
    BIN.append(url)
    if 'MESH' in url: return [200, base64.b64encode(open(FX + '/mesh.grib2.gz', 'rb').read()).decode()]
    return real(url, True)
def learn_seed():
    days = {}
    today = NOW.astimezone(CT).date()
    for i in range(3, 16):
        d = (today - dt.timedelta(days=i)).isoformat()
        sev = i in (5, 9); ts = i in (4, 5, 9, 12)
        days[d] = {'fc': {'T': 0.6 if ts else 0.1, 'Hr': 0.5 if ts else 0, 'S': 0.15 if sev else (0.05 if i == 7 else 0), 'Hu': 0.2 if i == 9 else 0, 'G': 0.1 if sev else 0, 'n': 24, 'lv': 3 if sev else 1 if ts else 0}, 'out': {'sev': sev, 'n': 2 if sev else 0, 'ty': ['Hail'] if sev else [], 'warn': 'SV' if i == 9 else '', 'ts': ts, 'st': 'KPWA'}}
    for i in (1, 2):
        d = (today - dt.timedelta(days=i)).isoformat()
        days[d] = {'fc': {'T': 0.5, 'Hr': 0.4, 'S': 0.15, 'Hu': None, 'G': 0.1, 'n': 24, 'lv': 3}}
    return json.dumps({'days': days})

# Made-up pollen page in the shape the app reads. The clinic's real page is theirs, so no copy of it is kept here.
ALLERGY = ''.join(f'''<h2 class="edn_articleTitle"> {d} Pollen and Allergy Report </h2><div class="edn_article"><div class="allergyReportData" data-trees="{t}" data-trees-exp="Test tree note" data-grass="Low" data-grass-exp="" data-weeds="Low" data-weeds-exp="" data-mold="{m}" data-mold-exp="Test mold note"></div></div>''' for d, t, m in [('Tuesday, December 8, 2026', 'High', 'Medium'), ('Monday, December 7, 2026', 'Medium', 'Low'), ('Friday, December 4, 2026', 'Low', 'Low')])
SO60 = open(FX + '/so60.json').read()
def aq_fake(url):
    m = re.search(r'time=(\d+),(\d+)', url); a, b = int(m.group(1)), int(m.group(2))
    step = 8 * 3600000 if 'ozone' in url else 3600000
    v = (lambda i: 31.0) if 'ozone' in url else (lambda i: 2e-9) if 'smoke' in url else (lambda i: 6 + 5 * ((i % 24) / 24))
    return [200, json.dumps({'samples': [{'attributes': {'idp_validtime': t}, 'value': str(v(k))} for k, t in enumerate(range(a, b, step))]})]
def obs_trend(url):
    # 3.5 hours of KPWA reports, pressure falling 1.4 hPa over 3 hours
    n = int(time.time() // 900 * 900)
    fs = [{'properties': {'timestamp': dt.datetime.fromtimestamp(n - k * 900, dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S+00:00'), 'temperature': {'value': 12.2}, 'dewpoint': {'value': 5.0}, 'relativeHumidity': {'value': 62}, 'barometricPressure': {'value': 101320 + k * 47}, 'rawMessage': ''}} for k in range(15)]
    return [200, json.dumps({'features': fs})]
def route40(url):
    if '/observations?start=' in url and 'limit=60' in url: return obs_trend(url)
    if 'air_quality/' in url and 'getSamples' in url: return aq_fake(url)
    if 'USDM-current.geojson' in url or 'cpc_drought_outlk' in url or 'rcc-acis.org' in url or 'source/nwr/JS' in url:
        f = CACHE + '/' + hashlib.md5(re.sub(r'[?&]_=\d+', '', url).encode()).hexdigest()
        if os.path.exists(f): return json.load(open(f))
        r = route27(url); json.dump(r, open(f, 'w')); return r
    if 'oklahomaallergy.com' in url: return [200, ALLERGY]
    if 'opencharts-api' in url: return [200, json.dumps({'data': {'link': {'href': 'https://charts.ecmwf.int/content/test-meteogram.png'}}})]
    if 'surface_obs/MapServer' in url:
        d = json.loads(SO60)
        for f in d['features']: f['attributes']['timeobs'] = int(time.time() * 1000) - 20 * 60000
        return [200, json.dumps(d)]
    return route27(url)

MOCK = MOCK.replace("window.NativeNet = {", "window.NativeNet = {\n  power(){ return JSON.stringify({save: false, level: 80, plug: true}); }, setLook(j){ window.pyCall('setLook', [j]); }, setBars(...a){ window.pyCall('setBars', a); },", 1)

def cached_real(url):
    f = CACHE + '/' + hashlib.md5(re.sub(r'[?&]_=\d+', '', url).encode()).hexdigest()
    if os.path.exists(f): return json.load(open(f))
    r = real(url); json.dump(r, open(f, 'w')); return r

D2TXT = '''
   SPC AC 081730

   Day 2 Convective Outlook
   NWS Storm Prediction Center Norman OK
   1130 AM CST Mon Dec 08 2026

   Valid 091200Z - 101200Z

   ...THERE IS A MARGINAL RISK OF SEVERE THUNDERSTORMS ACROSS PARTS OF
   CENTRAL OKLAHOMA...

   ...SUMMARY...
   Isolated severe storms are possible across central Oklahoma.

   ...Southern Plains...
   A few supercells may develop along the dryline across central
   Oklahoma during the late afternoon, with a risk of large hail. Storms
   should grow upscale into a line of storms by evening.

   ...Mid-Atlantic...
   A derecho is not expected; bowing segments are possible in Virginia.
'''
def hsh(s): return int(hashlib.md5(s.encode()).hexdigest()[:6], 16)
def arch_cat(url):
    d = re.search(r'day2otlk_(\d{8})_1730', url).group(1)
    return [200, spc_gj(2, 'MRGL' if hsh(d) % 9 == 0 else 'TSTM' if hsh(d) % 4 == 0 else None)]
def arch_prob(url):
    d = re.search(r'day2otlk_(\d{8})_1730', url).group(1)
    return [200, spc_gj(2, '0.05' if hsh(d) % 2 == 0 else None)]
def fire_arch(url):
    d = re.search(r'day2fw_(\d{8})_2000', url).group(1)
    if 'dryt' in url: return [200, json.dumps({'type': 'FeatureCollection', 'features': []})]
    lab = 'ELEV' if hsh(d) % 6 == 0 else None
    j = json.loads(spc_gj(2, lab)) if lab else {'type': 'FeatureCollection', 'features': []}
    return [200, json.dumps(j)]
def day_obs(url):
    m = re.search(r'start=([0-9T:-]+)Z', url); st = dt.datetime.fromisoformat(m.group(1)).replace(tzinfo=dt.timezone.utc)
    day = (st + dt.timedelta(hours=12)).astimezone(CT).date()
    ago = (NOW.astimezone(CT).date() - day).days
    fs = []
    for h in range(0, 30):
        t = st + dt.timedelta(hours=h)
        rh, g, slp, raw, vis = 55, 20, 101500, 'KOKC 000000Z 18010KT 10SM CLR', 16000
        if ago == 1 and 12 <= h <= 20: rh, g = 14, 45     # a critical fire weather afternoon (gusts in km/h: 45 km/h = 28 mph)
        if ago == 3: slp = 101800 - h * 55                  # pressure falling 16 mb in a day
        fs.append({'properties': {'timestamp': t.strftime('%Y-%m-%dT%H:%M:%S+00:00'), 'relativeHumidity': {'value': rh}, 'windGust': {'value': g}, 'windSpeed': {'value': 20}, 'visibility': {'value': vis}, 'seaLevelPressure': {'value': slp}, 'rawMessage': raw}})
    return [200, json.dumps({'features': fs})]
STORM = os.environ.get('STORM') == '1'
def route44(url):
    m = re.search(r'products/outlook/day(\d)otlk\.txt', url)
    if m: return [200, D2TXT if m.group(1) == '2' else '\n   ...SUMMARY...\n   No severe storms expected.\n']
    if 'CurrentStorms.json' in url:
        if not STORM: return [200, json.dumps({'activeStorms': []})]
        return [200, json.dumps({'activeStorms': [{'name': 'Testy', 'classification': 'TS', 'latitudeNumeric': 27.5, 'longitudeNumeric': -95.0, 'lastUpdate': NOW.strftime('%Y-%m-%dT%H:%M:%S.000Z'), 'forecastAdvisory': {'url': 'https://www.nhc.noaa.gov/text/MIATCMAT2.shtml'}}]})]
    if 'MIATCMAT2' in url:
        t1 = NOW + dt.timedelta(days=1); t2 = NOW + dt.timedelta(days=2)
        return [200, f'<pre>FORECAST VALID {t1.strftime("%d/%H")}00Z 31.0N  96.5W\nFORECAST VALID {t2.strftime("%d/%H")}00Z 34.6N  97.4W\n</pre>']
    if re.search(r'outlook/archive/\d{4}/day2otlk_\d{8}_1730_cat', url): return arch_cat(url)
    if re.search(r'outlook/archive/\d{4}/day2otlk_\d{8}_1730_(torn|wind|hail)', url): return arch_prob(url)
    if re.search(r'outlook/archive/\d{4}/day2otlk_\d{8}_1730\.html', url): return [200, '<html><pre>' + D2TXT + '</pre></html>']
    if re.search(r'fire_wx/\d{4}/day2fw_', url): return fire_arch(url)
    if re.search(r'/stations/K\w+/observations\?start=.*&end=.*limit=500', url): return day_obs(url)
    if 'ncei.noaa.gov' in url or 'rcc-acis.org/StnMeta' in url or '27-day-outlook' in url or 'daily-geomagnetic' in url or '3-day-forecast' in url or 'noaa-planetary-k-index' in url: return cached_real(url)
    return route40(url)

LTG = os.environ.get('LTG', '1') == '1'
MOCK = MOCK.replace("lightning(){ return null; }", "lightning(){ return %s; }" % ("JSON.stringify({t: Date.now() - 60000, near: [['Yukon', 6]], last: Date.now() - 12*60000, lastMi: 6, lastBy: 'Yukon'})" if LTG else 'null'))
MOCK = MOCK.replace("window.NativeNet = {", "window.NativeNet = {\n  share(t, x){ window.pyCall('share', [t, x]); }, setWatch(j){ window.pyCall('setWatch', [j]); },", 1)
# Shift stale NWS gridpoint fixtures (7-day, hourly, grid) forward by whole days so they start today.
import re, json, datetime as _dt
_ISO = re.compile(r'(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)([+-]\d\d:\d\d)')
def shift_days(body, days):
    def f(m):
        d = _dt.date.fromisoformat(m.group(1)) + _dt.timedelta(days=days)
        return f'{d.isoformat()}T{m.group(2)}{m.group(3)}'
    return _ISO.sub(f, body)
def shifted(route):
    def r(url):
        res = route(url)
        if '/gridpoints/' in url and res and res[0] == 200 and isinstance(res[1], str):
            m = re.search(r'"startTime":\s*"(\d{4}-\d\d-\d\d)T(\d\d)', res[1]) or re.search(r'"validTime":\s*"(\d{4}-\d\d-\d\d)T', res[1])
            if m:
                first = _dt.date.fromisoformat(m.group(1)); today = _dt.datetime.now(_dt.timezone(_dt.timedelta(hours=-6))).date()
                n = (today - first).days
                if n > 0: return [200, shift_days(res[1], n)]
        return res
    return r
route44 = shifted(route44)
REAL46 = ('services.dat.noaa.gov', 'api.water.noaa.gov', 'NWS_HeatRisk')
def route45(url):
    if any(h in url for h in REAL46 + tuple(x for x in os.environ.get('REALX', '').split(',') if x)): return cached_real(url)
    if 'alerts/active?point=35.22' in url: return [200, json.dumps({'features': [{'properties': {'status': 'Actual', 'messageType': 'Alert', 'event': 'Severe Thunderstorm Warning', 'ends': (NOW + dt.timedelta(hours=1)).strftime('%Y-%m-%dT%H:%M:%S+00:00'), 'headline': 'Severe Thunderstorm Warning until 5 PM', 'description': ''}}]})]
    if 'alerts/active?point=36.15' in url: return [200, json.dumps({'features': []})]
    return route44(url)

def phone_script(prefs):
    """Start-up script for a phone page: the phone mock, a saved place, a year of learning history and a look 3 hours ago."""
    seed = json.loads(learn_seed())
    today = NOW.astimezone(CT).date()
    for i in range(17, 366):
        d = (today - dt.timedelta(days=i)).isoformat(); h = hsh(((today - dt.timedelta(days=i + 1)).strftime('%Y%m%d')))
        seed['days'][d] = {'fc': {'T': None, 'Hr': None, 'S': 0, 'Hu': None, 'G': None, 'n': 24, 'lv': 0, 'c': 1 if h % 9 == 0 else 0 if h % 4 == 0 else -1, 'bf': 1}, 'out': {'sev': False, 'n': 0, 'ty': [], 'warn': '', 'ts': None, 'st': '', 'bf': 1}}
    seed['bf'] = {'cur': (today - dt.timedelta(days=366)).isoformat(), 'stop': (today - dt.timedelta(days=365)).isoformat(), 'n': 349, 'done': True}
    # an earlier look, 3 hours ago, with different numbers, so "Since you last looked" has something to say
    seen = {'t': int(time.time() * 1000) - 3 * 3600 * 1000, 'loc': '35.51,-97.76', 'al': ['Wind Advisory'], 'd': {}}
    for i in range(0, 7):
        k = (today + dt.timedelta(days=i)).isoformat(); seen['d'][k] = {'hi': 50 + i, 'lo': 30, 'pop': 10, 'ts': 5, 'sv': 0}
    J = lambda o: json.dumps(json.dumps(o))
    return MOCK + "window.__SD = {}; try{ if(!localStorage.getItem('prefs') && %s !== '{}') localStorage.setItem('prefs', %s); localStorage.setItem('shown', JSON.stringify(['urn:test:tor'])); if(!localStorage.getItem('seen')) localStorage.setItem('seen', %s); if(!localStorage.getItem('learn:35.50,-97.75')) localStorage.setItem('learn:35.50,-97.75', %s); }catch(e){}" % (J(prefs), J(prefs), J(seen), J(seed))
PLACES = {'place': {'n': 'Yukon', 'st': 'OK', 'lat': LAT, 'lon': LON, 'zip': ''}, 'recent': [{'n': 'Edmond', 'st': 'OK', 'lat': 35.6528, 'lon': -97.4781}], 'setupDone': True, 'safe': 'Hall closet', 'hide': [], 'watch': [{'n': 'Norman', 'lat': 35.2226, 'lon': -97.4395}, {'n': 'Tulsa', 'lat': 36.154, 'lon': -95.993}]}

def fetch_range(url, rng):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': 'bytes=' + rng, 'User-Agent': 'MetroidWeather/1.0'}), timeout=120) as r: return [r.status, base64.b64encode(r.read()).decode()]
    except urllib.error.HTTPError as e: return [e.code, '']
    except Exception as e: return [-1, str(e)]

async def new_page(ctx, call=None, fetch=None):
    """A page with map tiles, web requests (answered in parallel, as on a phone) and native calls wired up. Returns page, errors, calls."""
    page = await ctx.new_page(); errs, calls = [], []
    page.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errs.append(f'PAGEERROR: {e} @ {getattr(e, "stack", "")[:400]}'))
    await page.route(re.compile(r'^https?://'), tiles)
    async def f(u): return await asyncio.to_thread(fetch or route45, u)
    async def fb(u): return await asyncio.to_thread(fetchb, u)
    async def fr(u, r): return await asyncio.to_thread(fetch_range, u, r)
    await page.expose_function('pyFetch', f); await page.expose_function('pyFetchB', fb); await page.expose_function('pyFetchR', fr)
    await page.expose_function('pyCall', call(calls) if call else (lambda m, a: calls.append([m, a])))
    return page, errs, calls

NOISE = ('favicon', 'ERR_', 'Failed to load resource')
def real_errors(errs): return [e for e in errs if not any(n in e for n in NOISE)]
class Checks:
    def __init__(self): self.n = self.bad = 0
    def __call__(self, name, cond, info=''):
        self.n += 1; self.bad += not cond; print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else '  ' + str(info)[:400]), flush=True); return bool(cond)
    def done(self): print(f'{self.n - self.bad}/{self.n} passed', flush=True); sys.exit(1 if self.bad else 0)
