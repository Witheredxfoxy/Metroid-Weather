# Metroid Weather: guide for anyone (or any Claude) working on it

An Android and Windows weather app for one place at a time. Blake owns it and decides what goes out. This repo is public: never
commit passwords, private addresses, or anything personal.

## How changes go in

1. Work on a branch, never on `main`. Start from the latest `main`.
2. Run the tests below, then open a pull request that says in plain words what changed.
3. GitHub builds the phone and Windows apps and runs the tests. Test builds are under the run's **Artifacts**.
4. Blake approves and merges.

**Releasing is separate from merging.** Installed apps offer an update only when `versionCode` goes up. Leave the version alone in
normal work. To release, on purpose and with Blake's OK, in one change:

- `app/build.gradle`: raise `versionCode` by 1 and set `versionName`
- `desktop/src-tauri/Cargo.toml`, `Cargo.lock` (the `metroid-weather` entry) and `tauri.conf.json`: the same version, as x.y.z
- `CHANGES` in `app.js` (shown in Settings) and the "New in" notes in `README.md`

Release finished versions only.

## Rules that must stay true

**Data**
- Only NOAA (any branch), ECMWF, the U.S. Census place list, oklahomaallergy.com for pollen, and USGS for earthquakes. No commercial weather services.
- The Oklahoma Mesonet blocks automated downloads and forbids redistribution. It stays a link. Don't work around it.
- NOAA's model server (NOMADS) blocks a whole home network after 120 requests a minute. Every NOMADS request must go through
  `get`, `getB` or `getBR` in `app.js`, which share one queue (58 a minute at most, background feeds 24). Don't raise those numbers:
  a phone and a PC often share one network. A web page is never parsed as data.
- Don't copy text, art or designs from other apps, books or websites.

**Safety**
- NWS watches and warnings always come first and are never changed, delayed or hidden by the app's own forecasts.
- The app's own outlooks and discussions say they are not official. Keep "the air could support storms", "storms are forecast"
  and "happening now" separate, and never call a tornado from model numbers alone.
- Test alerts say TEST.
- An alert missing from the NWS feed is not proof that it ended. `Ended.java` (phone) and `ended.rs` (Windows) ask NWS a second time before
  saying so, stay quiet when a tornado warning is in effect or a new warning took over, list what is still in effect, and never say "all clear".
  Keep the two in step.
- Color themes never change warning colors or the map, their accents stay clear of the warning colors, and their pictures never look like weather
  (no snowflakes or suns). `tests/phone.py` checks the colors.

**App**
- Active NWS warnings are the first thing on Now and have no off switch.
- New cards and extras get a switch in Settings, What shows. Explanations go behind the **?**, not on the page.
- Don't show the same thing twice. Keep it simple and easy to get around; plain words, short sentences.
- Everything that worked before still works. Phone-only features stay hidden on Windows (`DESK` in `app.js`).
- The app checks for updates and opens the download. It must not install updates itself: Google Play Protect blocks apps that do.
- Big downloads respect the Wi-Fi only settings, and stated data sizes must be true.

## Where things are

| Path | What it is |
|---|---|
| `app/src/main/assets/app.js` | The app itself, shared by phone and Windows: data jobs (`JOBS`), cards (`card(...)`), settings (`SETS`), on/off switches (`SECS` and `PREFS.hide` for whole cards, `XT` and `xOn` for smaller parts), the map (`MF` layers, `mGrid`, `mPaint`, `tlStops`, `rotFind`), the forecast engine (`predict`, `outlook5`, `mdAll`), learning (`lrn*`, `calTab`), the GRIB2 reader (`grib2`), color themes and their dates (`THM`, `thmDay`, `thmVars`) |
| `app/src/main/assets/index.html`, `sky.js` | Page and styles; sun and moon tables |
| `app/src/main/java/...` | Android side: background alerts, alarm, widgets, notifications, web requests. Widgets get their colors and theme dates from `lookPal` in `app.js` (`WidgetLook.java`) |
| `desktop/src-tauri/` | Windows side (Tauri): `src/main.rs` for tray, alerts and web requests; `shim.js` stands in for the Android side |
| `tests/` | Test suites and saved NOAA sample data |
| `archive/` | The last version kept as a zip (5.0.1). Not used by the build |

`window.NativeNet` is the bridge between the web app and either shell. If you add a bridge method, add it to `MainActivity.java`
and `shim.js`, or make sure `app.js` copes without it (`nat()` returns null when a method is missing).

## Tests

Needs Python 3.10+, Google Chrome, and `pip install -r tests/requirements.txt`. On Windows run them with `py -X utf8`.

```
python tests/phone.py        main phone screens and settings, about 1 minute
python tests/windows.py      Windows bridge, tray, updates, alarm, a few minutes
python tests/predictions.py  storm odds, tracking and learning, with a replay of the storms of Dec 22, 2026
python tests/noaa_limit.py   stays under NOAA's request limit (run after touching any model download; see the top of the file)
python tests/taps.py         presses every button, about 10 minutes; run before a release
cargo test --manifest-path tests/ended/Cargo.toml   when the Windows app says a warning ended, with a replay of Dec 22, 2026
SCEN=offline python tests/edge.py     also SCEN=nolo, metric, first
npx eslint --quiet -c tests/eslint.config.mjs app/src/main/assets/app.js desktop/src-tauri/shim.js
```

Alerts in the tests are invented and marked TEST FIXTURE. The tests can't prove that notifications, the alarm or widgets work on a
real phone or PC, so say so and ask for a real check when you change them.
