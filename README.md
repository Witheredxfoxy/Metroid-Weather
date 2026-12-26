# Metroid Weather

Live weather intelligence for Android and Windows for one location, where you are right now or a U.S. city or ZIP code you pick, built from the Blake Command Pack V2.
**Want to help build it?** Read [CLAUDE.md](CLAUDE.md) first: how changes go in, the rules, and how to test.

Five tabs refresh on their own while the app is open:

| Tab | What it shows | Refresh |
|---|---|---|
| **Now** | NWS warnings, watches and advisories first, then current conditions with a short forecast in words, what changed since you last looked, short notices (lightning countdown, freeze, aurora), the next hour when rain is near, hazards for the next 48 hours, a 72-hour chart, the 7-day forecast, Plan your day, sun and moon, the Weatherman report, then folding sections for severe and flood, winter and freeze, fire, air and pollen | 1–60 min per source |
| **Radar** | A map page of its own. A layer list (radar, temperature, feels like, rain total, clouds, satellite, wind, gusts, storm fuel, humidity, air pressure, snow depth, smoke), a day and hour strip from the past hour of radar to 48 hours ahead, circles on rotating storms, storm paths with NOAA's odds in words, NWS warnings, reports, lightning, and moving wind lines. The **?** in the corner explains the symbols and opens the NWS radar loop | One screen-filling map. A layer list (radar, temperature, feels like, rain total, clouds, satellite, wind, gusts, storm fuel, humidity, air pressure, snow depth, smoke), a day and hour strip from the past hour of radar to 48 hours ahead, circles on rotating storms, storm paths with NOAA's odds in words, NWS warnings, reports, lightning, and moving wind lines. The NWS radar loop is one tap away under the map. |
| **Storms** | The storm forecast for the next 48 hours, live storms and storm reports when there are any near you, storm types today to day 8, one track record, and the ECMWF 15-day chart | 2–15 min |
| **Alerts** | Every active NWS alert for your location with full details, warnings nearby, places you watch, and quick Storm mode and snooze buttons | 60 s |
| **More** | Nearby stations and the Mesonet link, forecast discussions (SPC mesoscale, NWS, WPC, CPC), storm history, your weather journal, climate, space and sky, horoscopes, sources | as each opens |

Pick the **location** on first launch, or any time by tapping the place name on the Briefing: **Current location** (the phone's GPS) or **City or ZIP** (any U.S. place, with recent searches as shortcuts). The briefing includes a **Ground and freeze report** with freeze hours, estimated ground temperatures, frost and bridge-icing risk. The app opens instantly with its last saved data, then updates.

**Settings → What shows** has a switch for every card, each reading on Now, and each part of the Storms and Alerts tabs. NWS warnings have no switch. **Simple layout** is how a new install starts: horoscopes, the confidence table, the readiness score, shortcut buttons and hanging decorations are off until switched on. Moving weather effects start on, kept subtle.

**Settings → Look and units → Color theme:** Auto follows the seasons and holidays (Christmas, New Year, Valentine's, St. Patrick's, Easter, Memorial Day, July 4, Veterans Day, Halloween, Thanksgiving), or pick one of 14 themes. The phone's bars and the home-screen widgets match, in dark and light. Warning colors and the radar map never change.

**New in 5.4: know when a warning ends.**
- When a watch or warning that was announced is over, the app says so the same way: a notification with sound, spoken when spoken alerts are on, and a pop-up on Windows. It says whether NWS ended it early or it no longer covers you, and lists what is still in effect. Places you watch get it too.
- It asks NWS a second time before saying so, stays quiet when a new warning took over or a tornado warning is in effect, and never says "all clear". Switch and test button under Settings → Alert notifications → When it ends.

**New in 5.3: colors for every season.**
- 14 color themes. Auto follows the seasons and holidays by date, or pick one in Settings → Look and units. The phone's bars match. Warning colors and the radar map never change.
- A new icon, the radar bolt, on Android (with a one-color version), Windows, notifications and the header.
- Home-screen widgets use the app's theme in dark and light and change on time while the app is closed.
- Weather effects are on again by default, kept subtle; they stay off for anyone who had turned them off before 5.2.

**Fixed in 5.2.1: the map follows the hour.**
- Temperatures and wind at stations show the HRRR (or GFS) forecast for the hour on the strip instead of the current readings, in the same download. Watches and advisories at a later hour show only what is in effect then.
- Velocity and the clouds under the radar show at Now only, and an hour that doesn't load leaves the map blank with a message.

**New in 5.2: a cleaner app.**
- Safety: active NWS warnings are the first thing on Now and have no off switch. Between about 11:45 PM and 6 AM the app keeps the SPC outlook for that night (from SPC's archive); before, the new day's outlook had already replaced it.
- The radar is a page of its own, with explanations and the NWS loop behind a **?** in the corner.
- Nothing shown twice, and several cards appear only when they have something to show.
- Settings → What shows: a switch for every card, reading and extra.
- One plain typeface, flat cards, explanations behind the **?** on each card. Moving effects, decorations, horoscopes, the confidence table, the readiness score and shortcut buttons start switched off; widgets keep their look.
- A new version is published only after every automatic test passes.

**New in 5.1: a whole new radar.** One screen-filling map replaces Live, Next 48 h and Last hour.
- A layer list with radar, temperature, feels like, rain total, clouds, satellite, wind, gusts, storm fuel, humidity, air pressure, snow depth and smoke, and a day and hour strip from the past hour to 48 hours ahead.
- Circles on rotating storms (NOAA MRMS low-level rotation, checked against NOAA's tracked storms), and dashed circles in forecast hours where the HRRR model makes storms rotate.
- Storm odds in words, lightning as small bolts and SPC risk as outlines, so nothing covers the storm. NWS warnings stay on top of every layer.
- Overlay choices start fresh, and radar that stops updating says how old it is.

**New in 5.0.2: safer storm times and odds.** Every prediction was checked against NOAA's raw files and past Oklahoma storms.
- Arrival times use a storm's front edge and how far it really moved. They ran about 13 minutes late before.
- Severe odds for today and tomorrow include how often each SPC risk level brought severe storms to your spot. They ran too low before, and they never go below SPC's own number.
- Data that doesn't load no longer reads as low risk, and the Storms tab says which models are still loading.
- Learning saves each day's forecast completely and grades warning-only days as half.

**New in 5.0.1: future radar fix.**
- All NOMADS requests go through one queue (`nmGet`/`nmPump` in app.js): at most 58 a minute, HRRR first, background feeds held to 24, identical requests shared. NOAA's policy is 120 a minute per IP address (SCN 21-32), so a phone and a PC on one network both fit.
- NOAA's block page, 302, 429 or repeated 403 answers pause the queue for 10 to 30 minutes, then one request at a time until one works. A web page is never parsed as data.
- HRRR frames publish as they arrive, missing hours keep the previous run's frame and are retried, and opening Next 48 h always loads the extended run.

**New in 5.0: a smarter prediction center.**
- New sources (all NOAA or ECMWF): National Blend of Models (point data through NOAA's grib filter), the REFS ensemble that replaced HREF (byte-range downloads of only the needed fields), RTMA (hourly analysis at the location, used as the answer key; URMA isn't available for a single point through the filter), MRMS FLASH (QPE-to-FFG ratio, CREST unit streamflow and soil saturation), SPC's GEFS machine-learning guidance (spc_post), and the ECMWF open-data ensemble probabilities (CCSDS-packed; once a day on Wi-Fi).
- HRRR adds CIN, LCL height, LTNG, HAIL (surface) and CSNOW/CICEP/CFRZR/CRAIN. SCP and STP use SPC's CIN and LCL terms.
- The GRIB2 reader handles complex packing with spatial differencing (5.3), CCSDS (5.42), lat/lon grids and probability templates, and can extract just the needed points. It was checked against ecCodes.
- Learning: day odds kept per lead time (`ld`), reliability bins and skill scores (`calTab`) that correct the 5-day odds, NWS/NBM temperature and gust verification against RTMA (`tf`, `ob`), and analog days (`analogs`). New per-source trust for HRRR lightning and hail, NBM thunder, REFS lightning and rotating storms, and SPC ML.
- Discussions carry a stage: env, fc or live. The Android bridge and the Windows app gain `getBinRange` (HTTP Range, 206).

**New in 4.9: Metroid Weather for Windows.**
- The same app on Windows 10 and 11 (Tauri + WebView2, about a 3 MB installer). GitHub builds `MetroidWeather-Windows-Setup.exe` from the same source and puts it on the same release as the APK, so every update lands on both.
- How it works: `desktop/src-tauri` is a small Rust shell. It shows `app/src/main/assets` unchanged in a window, and `shim.js` stands in for the Android bridge (`window.NativeNet`): web requests go through Rust (no browser CORS limits), backups use Windows file dialogs, links open in the default browser, sharing and texting copy to the clipboard, and app updates check the same GitHub release for the Windows installer.
- Alerts: Rust checks NWS alerts for your location every 90 seconds, even with the window closed (it waits in the system tray), and shows a Windows notification for each new alert that passes your level and type switches and snooze. Tornado warnings and emergencies, extreme wind warnings and flash flood emergencies always notify and, with the alarm on, bring the window to the front with a siren and the shelter screen.
- Settings → Windows app: start with Windows (opens hidden in the tray), keep running in the tray when the window closes, last check, test pop-up. Phone-only settings (heads-ups, Storm mode, spoken alerts, morning briefing and widget, system health) are hidden on Windows; current location (GPS) stays phone-only, so pick a city or ZIP.
- The installer isn't code-signed, so Windows SmartScreen may say "Windows protected your PC": More info → Run anyway.

**New in 4.8.1: earthquakes (USGS, added by request).**
- Earthquakes group in More: last 7 days within 100 mi (magnitude, place, distance and direction, depth, Did You Feel It? count, USGS link), 30-day count and largest within 100 mi, magnitude 4+ out to 300 mi, significant worldwide this week, what each size feels like, and the Oklahoma wastewater-disposal context. Quakes chip on the radar map (epicenters sized by magnitude, colored by age). Now chip for 2.5+ within 50 mi or 4+ within 150 mi in the last day; Weatherman line within 48 h. Refreshes every 15 minutes while open.

**New in 4.8: smarter storm brain, Metroid discussions, Almanac.**
- Storm learning: SPC outlook history back to 2020 (older years on Wi-Fi), learned by SPC risk level and time of year; thunder truth from NOAA NCEI hourly airport records (nearest established station, 2020 on); radar truth from NOAA MRMS hail size (MESH) and rotation tracks within 25 mi, read the morning after each stormy day; HRRR storm ingredients (instability, 0–1 km helicity, 0–6 km shear, simplified supercell and tornado indexes) every third hour as a new learnable source; learned timing offset shifts the storm window; a learned outlook for days 3–5 (Storms tab and Weatherman).
- Metroid discussions: areas of concern from the HRRR grid (simulated radar, updraft helicity, supercell and tornado indexes) grouped into circles on the future radar, rated 1–10 (adjusted by this spot's track record), each with a written discussion (area, timing, threats, places inside, ingredients, SPC risk, confidence). Storms tab card with Show on map, Text it and Share; the Weatherman mentions one that covers you or your places. Not an official NWS/SPC product.
- Almanac group at the top of More: CPC monthly and seasonal outlooks for your spot with ENSO status, a 31-day sun/moon calendar (traditional full moon names, seasons, meteor showers, holidays), garden calendar from NOAA average freeze dates, planting by the moon and solunar fishing/hunting times (labeled folklore), weather lore with science notes, livestock due dates. Built from NOAA data, astronomy and folklore; nothing taken from published almanacs.
- Fixed: buttons in map popups now work.

**Fixed in 4.7.4: radar layers.**
- SPC risk and Watches & advisories draw over the radar instead of under it, so widespread rain no longer hides them; with Satellite on, the radar is more see-through. County names come from one NOAA picture per view instead of per tile, so they no longer show twice. The legend says when a layer has nothing to draw, and Temperatures/Wind report a failed station download and retry.

**New in 4.7.3: your places on the radar.**
- Places you watch appear on the Live and Next 48 h radar maps as labeled dots with a cyan ring: cyan when quiet, amber under a watch or advisory, pulsing red under a warning. Tap one for its alerts and distance. The My places chip under the radar turns them on or off (on by default; the chip shows once you watch a place). Loop is an animated picture, so it has no dots.

**Fixed in 4.7.2: quieter recovery.**
- Android closes a hidden app's display engine (the WebView renderer) when it needs memory. The app used to show a "Problem report" for that and rebuild right away in the background. Now it rebuilds quietly when you come back (a notification tap during that still opens the right screen). Real crashes, or any loss while the app is open, are still reported, now with crash-or-memory, the open screen and how many quiet rebuilds came before.

**New in 4.7.1: Weatherman report, ops center edition.**
- The report reads like a TV weatherman's briefing: a themed title (New Year, Valentine's, St. Patrick's, Fourth of July, Halloween, Thanksgiving, the Christmas season, or the season), a quoted Weather Man Summary, mission status, two fun scores worked out from the forecast, a 5-day ops board, good weather windows, a watch list built from real hazards, a recommendation and a themed sign-off. With a warning in effect the title gets ⚠️, the status reads SHELTER PLAN ACTIVE and the jokes stand down.
- Fixed: it missed small rain chances and rain-or-snow showers the Threats and 72-hour cards showed. It now uses the same hourly forecast and its wording, counts each night with the day before it like the 7-day forecast, and calls a day windy from 35 mph like the Threats card.

**New in 4.7: Weatherman report.**
- A card at the top of Now turns the next 5 days into a short, friendly, funny report: one line per day with highs and lows, a joke that fits the weather, and the facts behind it (SPC storm risk 1–5, rain, snow and ice amounts, gusts, flood and winter outlooks, HeatRisk, feels-like, fire danger, air quality). Then the best day to be outside, the day to watch, what the app's own storm learning thinks of the next 48 hours (and how SPC's risk days have turned out here), plus live alerts, flooding rivers, rain that already fell, drought, aurora, meteor showers and pollen when they matter.
- Text it opens your texting app with the report filled in; Share uses the share sheet; New jokes reshuffles the jokes only. Folded, it is one line with the text and share buttons. Hide it with Hide this card or under Settings › Customize (Now: top), where you can also move it.

**New in 4.6: safer alerts and more NOAA data.**
- Updates: the app no longer downloads or installs updates by itself, and no longer asks for the "install unknown apps" permission (Google Play Protect blocked the self-installing builds as "Harmful app blocked"). It checks the release every few hours, sends one "ready" notification per new version, and Settings → App updates opens the download; you tap Update. The build is now a release (not debuggable) build, and the release notes carry the version numbers the app reads.
- Backup warning source: when api.weather.gov fails two checks in a row, the background check asks NOAA's warning map (the WWA map service) whether a warning covers you, and notifies (with the tornado alarm for tornado warnings). When the main service answers again, the same warning updates quietly instead of alerting twice.
- Backup timer: while a watch or warning covers you or a place you watch, an alarm re-runs the alert check every 10 minutes in case Android delays the 15-minute background job.
- Places you watch: warnings for them get a Text button that opens your messaging app with a ready message; the Alerts tab has the same button.
- Storm mode tile for the quick-settings pull-down (on opens the app and starts 6 hours; off turns it off).
- System health: battery steps for Samsung, Pixel, Motorola, OnePlus, Oppo/Realme/Vivo and Xiaomi phones.
- New NOAA data: MRMS radar rain totals at your spot (last hour; 24 hours and 3 days on Wi-Fi or when tapped), NWS damage survey tornado paths within 25 miles in Storm history, river and lake gauges within about 30 miles (National Water Prediction Service), NWS HeatRisk in warm weather, and frostbite or heat danger chips from the latest report.
- Snow and ice bars in the 72-hour chart; key points from the NWS forecast discussion at the top of More → Forecast discussions.
- When a group opens by itself, its first card stays open and the rest fold to one line; Settings → Layout and sections can reorder the cards on Now; folding titles work with TalkBack and keyboards; a Wi-Fi-only option for the future radar model data.

**New in 4.5: ready for Android 17.**
- Built for Android 16 (target level 36), so Play Protect no longer blocks it as an app "built for an older version of Android" (the "Unsafe app" warning on Android 17 phones).
- On Android 15 and newer the page stays clear of the status bar, the navigation bar and the keyboard.
- Settings → What's new: every version in short, newest first, with a dot on Settings (and the gear) after each update until you open it.
- Settings → Back up and restore: one file with your settings, location, places you watch, weather journal, storm history and what the app has learned. Save it to Drive or Downloads; restore it on this phone or a new one. Sent-alert state, timers and caches stay behind, so a restore never repeats or hides a notification.
- Updates now come straight from the renamed Witheredxfoxy/Metroid-Weather repo (the old name only worked through GitHub's redirect).
- Builds use Android Gradle plugin 8.13 and Gradle 8.14; only pushes to main publish the "latest" release.

**Fixed in 4.4.1** (bug check): average last-freeze dates no longer shift a day in leap years; on small phones the header no longer overlaps the app name, and long settings subtitles end with "…" instead of running under the arrow; "First freeze this season" reads right in winter; some unused old code removed.

**New in 4.4: a cleaner app.**
- Tabs are now Now, Radar, Storms, Alerts and More. Stations, forecast discussions, climate, space and sky, horoscopes and sources moved to More, so Now is a quick check.
- Every card folds: tap its title to shrink it to one line with its key numbers, and the app remembers. Sun and moon, the track record, the ECMWF chart and, on an all-green day, the threat grid start folded.
- Long "how this works" notes hide behind a small ⓘ on each card (Settings → Look and units → Cards can always show them).
- Nothing twice: warning details live on Alerts, with one line each on Now and Radar; the SPC heads-up stays on Now; days 3 to 8 live only in Storm types; one Track record card; future radar joined the Radar tab; full Storm mode and notification controls stay in Settings, with a one-line status and quick buttons on Alerts. The commute table and the "not expected" storm types fold away.
- A plain-English summary at the top of Now, and "Since you last looked" (new or ended alerts, and changes in highs, lows, rain, storm and severe odds or SPC's risk, by day).
- Places you watch: up to 5 more places (family, work) get watch and warning notifications too, from the background check, without the tornado alarm. Add them under Settings → Location.
- Share buttons on the forecast, the 7-day, each alert and storm history.
- Storm history on More: thunder, tornado, hail, snow, ice and other storm days in the past 12 months, the year's extremes, and every notable day by month. Every checked day is kept, so it grows into a longer archive.
- Weather journal on More (or the pencil on Now): notes stamped with the time, place and conditions, plus that day's NOAA high, low, rain and storms once they are in. Share one note or all of them.
- Lightning countdown: the 30-minute rule after the last strike within 10 miles, on Now and in the lightning card, plus an optional "Lightning all clear" notification.
- Aurora tonight: from NOAA SWPC's 3-hour Kp forecast, in Space and sky, as a chip on Now when it could reach your sky, and an optional afternoon heads-up.
- Freeze countdown: first and last freeze dates from 30 seasons of NOAA ACIS records at the climate station, this season's first freeze, the frost-free season, and a chip when a first freeze, a hard freeze or the average date is near.

**New in 4.3: every storm type, forecast and learned.** The Predict tab's new Storm types card gives today-to-day-8 odds for each storm type from the storm types guide that can reach Oklahoma: any thunderstorm, pulse storm, dry thunderstorm, multicell cluster, squall line, bow echo, supercell, storm complex (MCS), derecho, tropical remnants, strong storm system, bomb cyclone, snowstorm, blizzard, ice storm, hailstorm, snow squall, tornado, windstorm, dust storm, wildfire weather (the firestorm risk as it shows up here) and geomagnetic storm. Nor'easters and polar cyclones are left out because they can't happen here.
- Sources (all NOAA): the NWS forecast grid, SPC convective and fire outlooks plus the forecasters' wording (supercells, lines, bowing segments, MCS, derecho), WPC winter odds, severity index and discussions, NHC storm tracks, SWPC Kp forecasts, and the hour-by-hour storm model for today and tomorrow.
- Learning: each day the forecast for tomorrow is saved, then checked against NOAA's daily records at the nearest full climate station (thunder, hail, tornado, dust, snow, glaze, peak gusts), SPC storm reports, the station's hourly reports (humidity, visibility, pressure) and the Kp index. Each type gets its own track record and trust (×0.5 to ×1.5).
- The past year is downloaded once per location: daily station records, SPC day-ahead outlooks and wording, storm reports and fire outlooks, and 30 days of space weather. Types without archived NOAA forecasts (winter, wind, dust, tropical, bomb, space weather) start their track record from today but show how often they happened here.
- Where no forecast reaches yet, a faded number shows how typical that type is for the time of year here. Each day also shows the NWS rain chance, so a rainy day without storms no longer looks skipped.
- The card replaces the Days 3 to 8 boxes, so nothing is shown twice.

**New in 4.2: battery saving, and themed widgets.**
- Home-screen widgets now show the same reactive weather theme as the app (rain, storms, snow, ice, hail, fog, smoke, wind, heat, frost, sun, clouds, stars, a red or purple edge during a warning here) plus the season's garland along the top. They are still pictures, so they cost nothing between redraws, and they follow the app's settings: theme on or off, Subtle or Full, decorations, previews and high contrast.
- Settings → Look and units → Battery saving (Auto by default): effects hold still when the phone's battery saver is on, when the battery is at 20% or less and not charging, and after 2 minutes without a touch. With battery saver on, the open app refreshes non-urgent data half as often; alerts, storm discussions and watch details keep their pace. "Always animate" turns this off.
- Lighter effects: slow scenes (sun, clouds, stars, fog, leaves) draw 20 frames a second instead of 30, the effect layers use fewer pixels, and the front layer is hidden when it has nothing to show.
- Fewer wake-ups in the background: widgets wake the phone on their own only every 3 hours as a fallback instead of every 30 minutes (the 15-minute background check redraws them, once per check instead of several times); the status-bar temperature only updates when it changes; Storm mode follows your location every minute only while a watch or warning covers you (every 3 minutes otherwise); and the open app reuses a location fix from the last 2 minutes instead of asking for a new one.
- Fixed: "Partly Cloudy" was read as mostly cloudy by the weather theme.

**New in 4.1: reactive weather theme.** The screen reacts to the weather at your location: rain, drizzle, downpours, thunderstorms with lightning, snow and blowing snow, sleet, freezing rain, hail, fog, haze, smoke and dust, wind, heat shimmer, frost creeping in from the edges, drifting clouds, sunshine, and stars, shooting stars and the real moon phase at night. A glow pulses at the screen edges during a warning here. Seasonal decorations hang under the top bar: holiday lights in December, icicles in winter, flowers and petals in spring, bunting and fireflies in summer, leaves in autumn, plus Valentine's, St. Patrick's, Fourth of July and New Year's fireworks, and Halloween. Settings → Look and units turns it on or off, sets Subtle or Full, turns decorations on or off, and previews every effect and decoration (previews return to the live weather after 3 minutes). Effects pause on the radar map and in the background, freeze with the phone's remove-animations setting, and stay off in high contrast.

**New in 4.0: the big streamline.** Every checklist item we didn't have, with nothing shown twice:
- Current conditions add visibility, cloud ceiling and a 3-hour pressure trend (rising, steady or falling).
- A 72-hour hourly chart with a wind row (arrows show where it blows).
- A new Sun, moon and UV card: sunrise, sunset, daylight change, golden and blue hours, moonrise and moonset, UV peak, and when you need sunscreen.
- Plan your day (the Chozo advisor): what to wear, umbrella, best hours outside, yard and garden, the commute table, and one-line hazard to-dos with links to the details.
- Air quality and pollen: an AQI worked out with the EPA formula from NOAA's fine-particle and ozone forecasts, and the Oklahoma City pollen and mold count from the Oklahoma Allergy & Asthma Clinic.
- The ECMWF (European model) 15-day ensemble chart on the Predict tab.
- Radar map: Temperatures and Wind layers from NOAA surface stations, satellite that switches to visible imagery in daylight, tap anywhere for the nearest report and the NWS forecast there, and a scrub bar for the past-hour replay (which also had a bug that stopped it loading; fixed).
- Backgrounds that follow the sky now and the time of day.
- Forecast heads-ups with your own thresholds (freeze tonight, strong gusts, dangerous heat, big temperature swings) and nightly quiet hours.
- Units for wind (mph, km/h, m/s), rain and snow (in or mm/cm) and pressure (inHg or hPa); a high-contrast theme; a text-size setting.
- Streamlined: the warning tracker and Storm mode button live in Active here; ground saturation is in the flood card; the anomaly check is in Today vs normal and records; smoke and air quality are one card; upcoming events became the sky calendar; the two station lists on the Stations tab are one; repeated sentences in the model discussion are gone; and sunrise, moon phase, rain totals and travel no longer appear in two places.
- Also fixed: sunrise and sunset were showing the next day's times.

**New in 3.1: the Storm Forecast learns from the past year.** The first time you open it at a location, the app replays the last 365 days from NOAA's SPC archive: the day-ahead outlook for that spot and the storm reports within 25 miles (about 6 MB, once, while the app is open). Learning is tuned on day one instead of after a storm season. The "How it learns here" card shows a track record for your spot (for example, how many Slight-risk days brought severe storms within 25 miles), and the forecast's reasons add a "History here" line when SPC has a risk out. The history follows whatever location the app is set to (your current location or the city or ZIP you entered); with current location on, moving around town keeps using the learning already built within 20 miles instead of starting over.

**New in 3.0: redesigned home-screen widgets.** Four widgets in the picker (mini 2 × 2, strip 4 × 1, standard 4 × 2, forecast 4 × 3), all drawn by one engine that switches layout when you resize them. Weather icons for day and night, temperatures colored from cold blue to hot red, feels-like and wind, an hourly temperature line with rain-chance bars, the radar rain bar for the next hour, 5 days with icons, sunrise or sunset, and the alert level. Taps open the Briefing, Predict (chart), Radar (rain) or Alerts, and a refresh arrow gets a new reading right away. The data refreshes in the background even with the app closed. Also fixed: after Android closed and reopened the app, the status line could say "offline, retrying" while everything was live; it now says offline only when NOAA's servers really can't be reached.

**New in 2.9:**
- **Rain in the next hour:** a "Next hour" card at the top of the Briefing and a notification 5 to 45 minutes before rain or snow reaches you, from NOAA radar carried forward by its motion (Settings, Heads-ups, Rain arriving).
- **Did my house get hail?** The largest hail NOAA radar (MRMS) estimated at your location and within 10 miles in the last 24 hours, with spotter hail reports nearby. Checks itself after severe storms, or tap Check.
- **Temperature in the status bar:** a live temperature icon with today's high and low, updated about every 15 minutes (Settings, Morning briefing and widget). New **4 × 3 forecast widget** with conditions, rain in the next hour, 4 days and alerts.
- **Today in history:** record highs and lows, coldest high, warmest low, most rain and snow and normals for today (NOAA Regional Climate Centers).
- **Winter storm center:** WPC odds of 4, 8 and 12 inches of snow and a quarter inch of ice, the Winter Storm Severity Index, and NWS snow and ice totals for 3 days.
- **Smoke and air quality forecast:** NOAA's 48-hour PM2.5 and wildfire smoke forecast for your location. **Drought:** U.S. Drought Monitor category and NOAA CPC drought outlooks.
- **NOAA Weather Radio:** your county's SAME code to program a weather radio, and the nearby transmitters with frequencies.

**New in 2.8: daily horoscopes for all 12 signs.** The separate Leo and Aries assessments are gone. The Horoscopes group on the Briefing lists every sign with today's score and ratings; tap one for its horoscope (the day's mood, love, work and money, a tip, lucky number and color, and the sky behind it). The text is written each day from where the Moon, Sun and planets really are. Entertainment only.

**New in 2.7.1:** in-app updates work on phones that refuse silent installs for apps not from a store (newer Samsung phones: "Self update is blocked by unknown source package"). The app now asks Android's one-tap **Update** prompt instead (or leaves a "tap to install" notification if the app is closed), and a cancelled prompt isn't retried for 12 hours. Declares the Android permission for prompt-free self-updates where the phone allows them.

**New in 2.7: Storm Forecast (Predict tab, replaces Models).** One estimate for your location built from NOAA prediction data:
- **Storm level and timing** for the next 48 hours (Quiet, Storms, Strong, Severe, Dangerous), with the reasons, an hour-by-hour bar chart you can tap, and days 3 to 8.
- **Future radar:** simulated radar from NOAA's HRRR model, hourly for 18 hours and every 3 hours out to 48, with a slider and play button. Magenta streaks mark where the model expects storms to rotate.
- **Live storms near you:** NOAA/CIMSS ProbSevere v3, NOAA's machine-learning odds of a tornado, 1 in.+ hail or 58 mph+ wind from each storm in the next hour, with its path and whether it's headed your way.
- **Learns your location:** every day it checks its forecast against what happened (thunder at the nearest NWS station, SPC storm reports within 25 miles, warnings here) and trusts each source more or less (×0.5 to ×1.5).
- Briefing shows a Storm Forecast card when strong or severe storms are possible. The model discussion moved to the bottom of the tab. HRRR data downloads only while storms are possible or the tab is open (about 1 MB per run).

**New in 2.6: in-app updates.** Settings > App updates has a **Check for update now** button, and the app also checks on its own about every 30 minutes and when you open it. It reads the newest build on this repo's "latest" release, compares version numbers and installs only a **newer** one (never the same or an older build), then reopens. Allow "Install unknown apps" for Metroid Weather once; after that, Android 12 and newer install without asking (older Android shows one Install tap). Automatic installs wait until no watch or warning covers your location and Storm mode is off; the button installs right away. Turn off **Install updates automatically** to only update from the button.

**New in 2.5.1:** flood advisories, flood warnings, hydrologic statements and other advisories that NWS issues one after another now share one notification: a new one within 2 hours of the last replaces it silently instead of sounding again. Flash flood, tornado and severe thunderstorm warnings (and every watch) still sound each time.

**New in 2.5:**
- **Settings page** (gear at the top right): Location, Alert notifications, Heads-ups, Tornado alarm and shelter, Storm mode, Spoken alerts, Look and units, Briefing layout, Morning briefing and widget, System health, Setup checklist, About.
- **Switches for every alert**: by level (warnings, watches, advisories, statements) and by type (severe storms, flooding, winter, heat and cold, wind, fire, fog and air, tropical and coastal, everything else). Tornado warnings and emergencies, extreme wind warnings and flash flood emergencies always notify. Switches only affect notifications; the Alerts tab always shows everything.
- Snooze for 1, 3 or 8 hours.
- Fixes from a full check against live NWS alerts: the loud alarm only for tornado warnings and emergencies, extreme wind warnings and flash flood emergencies (never for a watch, even a PDS one), with "move to higher ground" for flash flood emergencies; the alarm and alert notifications are taken down when the warning ends; hail and wind heads-ups and the countdown no longer repeat with each NWS update; heads-ups aren't spoken twice; wind speeds follow your units; the widget no longer holds an old level after a warning ends; the daily climate report is found from farther away.

**New in 2.4: one location.** Everything (alerts, notifications, forecast, radar and velocity, nearby stations, NWS discussion and climate report, countdown, hail, wind, lightning and SPC heads-ups, widget and morning briefing) follows a single spot: your current location or the city/ZIP you pick, never both. Alerts come only from NWS alerts for that exact point. The OKC town list, saved places, map pins, extra cities and the "whole metro" option are gone; your 2.3 home town carries over as your city.

**New in 2.3:**
- **One alert per warning.** NWS updates replace the notification quietly; you're alerted again only when it gets worse (upgraded, higher damage threat, tornado observed), reaches another of your places, or reaches you. The app and the background job share this, so you never get the same warning twice.
- **Notification buttons:** Radar, Snooze 1 h (quiets watches, advisories and heads-ups; warnings and the tornado alarm still sound) and Share. Alerts are grouped in the shade.
- **Smarter Storm mode:** checks every minute while a warning is within 25 miles of your places or you, every 3 minutes otherwise.
- **Any U.S. city or ZIP** (tap the place name on the Briefing): NWS forecast, conditions, hourly, sunrise and sunset, UV and alerts. Turn on alerts for up to 3 cities. City search works offline from the U.S. Census Bureau place list.
- **Sunrise, sunset, daylight and the NOAA/EPA UV index** on the Briefing; the 48-hour readout adds feels-like, gusts, humidity and dewpoint.
- **Radar velocity** layer from the nearest NWS radar (NOAA does not publish a future-radar product, so there is no forecast radar).
- **Light theme** (or match the phone) and **units**: °C, km/h, 24-hour clock (Customize → Look and units).
- **Setup checklist** on first launch (and from Customize) for notifications, battery, the alarm, Follow me, places, safe spot and spoken alerts.

**New in 2.2:** Spoken alerts read new warnings (or warnings and watches, or everything) for your places and you out loud, lowering music like driving directions. Options: only through car Bluetooth or headphones, and speaking on silent. Tornado warnings speak even on silent.

**New in 2.1:** Auto Storm mode starts by itself when a tornado or severe watch or warning covers your places or you (or any watch or warning, if you choose), and runs until it ends plus 30 minutes. Alert notifications now cover only your places, pins and you unless you pick Whole metro.

**New in 2.0:** custom map pins (work, family, school) that get every alert; an **SPC heads-up** when a mesoscale discussion says a watch is likely for your places; **hail and wind alerts** ("move your car") from NWS warning sizes; **NOAA lightning** within about 10 miles plus a radar layer (and a LightningMaps link); arrival-time ranges and a likely-path cone; rain, snow and ice totals; radar replay controls; a **My safe spot** note on the shelter screen; and a **System health** panel that shows what could delay alerts.

**Follow me** (Customize): your phone's location becomes one more saved place, so warnings that cover you anywhere in Oklahoma get the alert, the arrival time and the tornado alarm. Storm mode follows you live; allow location "All the time" for the background checks too. A **lock-screen countdown** ticks down to a warned storm's estimated arrival (or the warning's end) and clears when the warning ends. The radar map has optional **SPC risk**, **watches & advisories** and **GOES satellite** layers, plus a **last-hour radar replay**.

Version 1.8 follows your phone's text size setting. Each folding group remembers whether you left it open, and a group opens on its own when its hazard reaches ORANGE.

Tap the **sliders button** on the Briefing tab to hide briefing sections and choose which tab the app opens on. All 12 zodiac signs are included, with Leo and Aries pinned.

**Storm days:** a **warning tracker** shows each nearby warning's direction, speed and estimated arrival time at your saved places; a **tornado alarm** sounds (and can override Do Not Disturb) when a tornado warning covers a saved place; a **shelter screen** opens with what to do; **SPC storm reports** within 75 miles and **SPC watch details** (odds and primary threats) appear on Radar and Alerts. Pick **saved places** in Customize.

**Storm mode** (Alerts tab) checks for new metro alerts every minute with the app closed, for 6 or 12 hours, with a persistent notification and a Turn off button. A **morning briefing** notification can be set in Customize. Add the **home-screen widget** from your launcher's Widgets list.

With the app closed, a background job checks NWS about every 15 minutes and sends a notification for any new watch, warning or advisory covering your location.

Data sources are limited to the pack's authorized list: NOAA NWS, SPC, WPC, CPC and SWPC (satellite imagery comes from NOAA nowCOAST; radar velocity from NOAA NCEP's RIDGE II service; UV from the NOAA/EPA UV index bulletin). The offline city and ZIP list is the U.S. Census Bureau 2025 Gazetteer (public domain), used only to find a place's coordinates. The Oklahoma Mesonet
blocks automated downloads and prohibits redistribution, so the app links to mesonet.org instead of pulling its data.
To add Mesonet readings, request access from datarequest@mesonet.org first.

## Get the APK

**Option A, download it:** open [Releases → latest](https://github.com/Witheredxfoxy/Metroid-Weather/releases/latest) on your phone, tap `MetroidWeather.apk`,
and allow installs from your browser when Android asks. On a PC, download `MetroidWeather-Windows-Setup.exe` from the same page.
GitHub builds both and publishes them when a new version number is merged to `main`.

**Option B, Android Studio:** open this folder, let Gradle sync, then Run on a connected phone, or use
Build → Build APK(s).

Requirements: Android 8.0 or newer. Allow notifications when the app asks so background alerts can reach you.

## Layout

```
app/src/main/assets/       the app: index.html, app.js, sky.js (precomputed sky tables to early 2028)
app/src/main/java/...      WebView host, native HTTP bridge, background alert job, notifications
desktop/src-tauri/         Windows shell (Tauri) and shim.js, its stand-in for the Android bridge
tests/                     test suites and saved sample data
.github/workflows/build.yml  cloud build that tests, builds and publishes both apps
```

The fixed `app/debug.keystore` signs every build with the same key so new builds install over old ones.
It is a standard debug key, not a secret.
