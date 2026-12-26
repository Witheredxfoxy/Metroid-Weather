// Metroid Weather for Windows: the same web app as the Android version, in a WebView2 window.
// Rust does what the phone's Java side does: web requests, files, notifications, the tray,
// and a background alert check that keeps running while the window is hidden.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ended;

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::error::Error as _;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_window_state::StateFlags;

const UA: &str = "MetroidWeather/1.0 (Windows; personal weather app)";
const VNAME: &str = env!("MW_VNAME");
const VCODE: &str = env!("MW_VCODE");
const SHIM: &str = include_str!("../shim.js");
const POLL_SECS: u64 = 90;
const ACCEPT: &str = "application/geo+json,application/json;q=0.9,*/*;q=0.8";

/// Alert settings, pushed from the web side (Settings → Alert notifications, Location, Windows app).
#[derive(Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct Prefs {
    bg: bool,
    snooze: f64,
    alarm: bool,
    tray: bool,
    has_loc: bool,
    lat: f64,
    lon: f64,
    name: String,
    kinds: HashMap<String, bool>,
}

impl Default for Prefs {
    fn default() -> Self {
        Self { bg: true, snooze: 0.0, alarm: true, tray: true, has_loc: false, lat: 0.0, lon: 0.0, name: String::new(), kinds: HashMap::new() }
    }
}

struct Shared {
    prefs: Mutex<Prefs>,
    seen: Mutex<HashMap<String, i64>>,
    /// Alerts here by event number, to tell when one ends.
    events: Mutex<HashMap<String, ended::Ev>>,
    wake: tokio::sync::Notify,
    http: reqwest::Client,
    dir: PathBuf,
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

fn load<T: for<'de> Deserialize<'de> + Default>(dir: &Path, f: &str) -> T {
    std::fs::read_to_string(dir.join(f)).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn store<T: Serialize>(dir: &Path, f: &str, v: &T) {
    let _ = std::fs::create_dir_all(dir);
    if let Ok(s) = serde_json::to_string(v) {
        let _ = std::fs::write(dir.join(f), s);
    }
}

fn clip(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { s.chars().take(n).collect::<String>() + "…" }
}

fn err_txt(e: &reqwest::Error) -> String {
    if e.is_timeout() {
        return "Timeout: the server took too long".into();
    }
    if e.is_connect() {
        return "No connection: couldn't reach the server".into();
    }
    let mut s = e.to_string();
    let mut src = e.source();
    while let Some(x) = src {
        s = format!("{s}: {x}");
        src = x.source();
    }
    s
}

fn toast(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/* ---------- web requests (the phone's NativeNet.get / getBin) ---------- */

#[tauri::command]
async fn http_get(st: State<'_, Shared>, url: String) -> Result<(i32, String), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Ok((-1, "Bad address".into()));
    }
    match st.http.get(&url).header(reqwest::header::ACCEPT, ACCEPT).timeout(Duration::from_secs(40)).send().await {
        Ok(r) => {
            let code = r.status().as_u16() as i32;
            match r.text().await {
                Ok(t) => Ok((code, t)),
                Err(e) => Ok((-1, err_txt(&e))),
            }
        }
        Err(e) => Ok((-1, err_txt(&e))),
    }
}

/// Binary download (model data), handed to the page as base64 like on the phone.
/// With a range ("a-b,c-d"), only those bytes of a big file come back (206 Partial Content).
#[tauri::command]
async fn http_bin(st: State<'_, Shared>, url: String, range: Option<String>) -> Result<(i32, String), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Ok((-1, "Bad address".into()));
    }
    let mut req = st.http.get(&url).timeout(Duration::from_secs(150));
    if let Some(r) = range.as_deref().filter(|r| !r.is_empty()) {
        req = req.header(reqwest::header::RANGE, format!("bytes={r}"));
    }
    match req.send().await {
        Ok(r) => {
            let code = r.status().as_u16() as i32;
            if code != 200 && !(code == 206 && range.is_some()) {
                return Ok((code, String::new()));
            }
            match r.bytes().await {
                Ok(b) => Ok((code, base64::engine::general_purpose::STANDARD.encode(&b))),
                Err(e) => Ok((-1, err_txt(&e))),
            }
        }
        Err(e) => Ok((-1, err_txt(&e))),
    }
}

/* ---------- backups ---------- */

#[tauri::command]
async fn save_text(app: AppHandle, name: String, text: String) -> Result<bool, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().set_file_name(&name).add_filter("Metroid Weather backup", &["json"]).save_file(move |p| {
        let _ = tx.send(p);
    });
    let Some(p) = rx.await.ok().flatten() else { return Ok(false) };
    let Ok(path) = p.into_path() else { return Ok(false) };
    Ok(std::fs::write(path, text).is_ok())
}

#[tauri::command]
async fn open_text(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().add_filter("Metroid Weather backup", &["json"]).pick_file(move |p| {
        let _ = tx.send(p);
    });
    let Some(p) = rx.await.ok().flatten() else { return Ok(None) };
    let Ok(path) = p.into_path() else { return Ok(None) };
    Ok(Some(std::fs::read_to_string(path).unwrap_or_default()))
}

/* ---------- links, notifications, window ---------- */

fn linkable(url: &str) -> bool {
    let u = url.to_ascii_lowercase();
    ["http://", "https://", "mailto:", "tel:", "ms-settings:"].iter().any(|p| u.starts_with(p))
}

#[tauri::command]
fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !linkable(&url) {
        return Err("That kind of link can't be opened".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) {
    toast(&app, &title, &body);
}

#[tauri::command]
fn set_prefs(st: State<'_, Shared>, prefs: Prefs) {
    let wake = {
        let mut p = st.prefs.lock().unwrap();
        let w = p.bg != prefs.bg || p.has_loc != prefs.has_loc || (p.lat - prefs.lat).abs() > 1e-4 || (p.lon - prefs.lon).abs() > 1e-4;
        *p = prefs.clone();
        w
    };
    store(&st.dir, "prefs.json", &prefs);
    if wake {
        st.wake.notify_one();
    }
}

#[tauri::command]
fn check_now(st: State<'_, Shared>) {
    st.wake.notify_one();
}

#[tauri::command]
fn get_autostart(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> bool {
    let a = app.autolaunch();
    let _ = if on { a.enable() } else { a.disable() };
    a.is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_zoom(win: WebviewWindow, z: f64) {
    let _ = win.set_zoom(z.clamp(0.5, 2.0));
}

#[tauri::command]
fn alarm_done(win: WebviewWindow) {
    let _ = win.set_always_on_top(false);
}

/* ---------- background alert check (the phone's AlertJob) ---------- */

fn level(ev: &str) -> &'static str {
    if ev.contains("Warning") || ev.contains("Emergency") {
        "warn"
    } else if ev.contains("Watch") {
        "watch"
    } else if ev.contains("Advisory") {
        "adv"
    } else {
        "other"
    }
}

/// Same groups as the phone's Settings → Alert types.
fn category(ev: &str) -> &'static str {
    let e = ev.to_lowercase();
    let has = |w: &[&str]| w.iter().any(|x| e.contains(x));
    if has(&["tornado", "severe thunderstorm", "extreme wind"]) {
        "severe"
    } else if has(&["hurricane", "tropical", "storm surge", "typhoon", "tsunami", "coastal", "lakeshore", "beach", "rip current", "surf"]) {
        "tropical"
    } else if has(&["flood", "hydrologic"]) {
        "flood"
    } else if has(&["fog", "smoke", "dust", "air quality", "air stagnation", "ashfall"]) {
        "air"
    } else if has(&["wind chill", "heat", "cold", "freeze", "frost"]) {
        "temp"
    } else if has(&["winter", "blizzard", "ice", "snow", "sleet", "freezing", "avalanche"]) {
        "winter"
    } else if has(&["fire", "red flag"]) {
        "fire"
    } else if e.contains("wind") {
        "wind"
    } else {
        "other"
    }
}

/// Life-threatening alerts: always notify, and sound the alarm when it's on.
fn alarm_worthy(ev: &str) -> bool {
    ev.contains("Tornado Warning") || ev.contains("Tornado Emergency") || ev.contains("Extreme Wind Warning") || ev.contains("Flash Flood Emergency")
}

fn eval_main(app: &AppHandle, js: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(js);
    }
}

fn set_tip(app: &AppHandle, t: &str) {
    if let Some(tr) = app.tray_by_id("tray") {
        let _ = tr.set_tooltip(Some(t));
    }
}

fn sound_alarm(app: &AppHandle, ev: &str, head: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_always_on_top(true);
        let _ = w.set_focus();
        let _ = w.request_user_attention(Some(tauri::UserAttentionType::Critical));
        let o = serde_json::json!({ "event": ev, "head": head });
        let _ = w.eval(&format!("window.__mwAlarm&&window.__mwAlarm({o})"));
    }
}

/// One check. New alerts (not updates of ones already shown) notify when their level and type are on.
fn handle_alerts(app: &AppHandle, p: &Prefs, body: &serde_json::Value) -> usize {
    let st = app.state::<Shared>();
    let now = now_ms();
    let snoozed = p.snooze as i64 > now;
    let on = |k: String| p.kinds.get(&k).copied().unwrap_or(true);
    let mut fire: Vec<(String, String, bool)> = Vec::new();
    let mut n = 0;
    // Events a pop-up has announced, so their end gets one too.
    let mut told: Vec<String> = Vec::new();
    {
        let mut seen = st.seen.lock().unwrap();
        let mut events = st.events.lock().unwrap();
        for f in body["features"].as_array().map(|a| a.as_slice()).unwrap_or(&[]) {
            let q = &f["properties"];
            let s = |k: &str| q[k].as_str().unwrap_or("").to_string();
            if s("status") != "Actual" || s("messageType") == "Cancel" {
                continue;
            }
            n += 1;
            let id = s("id");
            let ev = s("event");
            let always = alarm_worthy(&ev);
            let lv = level(&ev);
            let want = always || (on(format!("lv_{lv}")) && on(format!("cat_{}", category(&ev))));
            let key = ended::key(q);
            // We said it was over and it's back: pop up again.
            let back = ended::came_back(&events, q);
            if id.is_empty() || (seen.contains_key(&id) && !back) {
                // Already announced by the version before this one.
                if want && !events.contains_key(&key) {
                    told.push(key);
                }
                continue;
            }
            let update = q["references"]
                .as_array()
                .map(|a| a.iter().any(|r| r["identifier"].as_str().map_or(false, |x| seen.contains_key(x))))
                .unwrap_or(false);
            seen.insert(id, now);
            if (update && !back) || !want {
                continue;
            }
            if snoozed && lv != "warn" {
                continue;
            }
            let head = q["parameters"]["NWSheadline"][0].as_str().map(String::from).unwrap_or_else(|| s("headline"));
            fire.push((ev, head, always));
            told.push(key);
        }
        let feats = body["features"].as_array().map(|a| a.as_slice()).unwrap_or(&[]);
        ended::track(&mut events, feats, &told, p.lat, p.lon, now);
        store(&st.dir, "events.json", &*events);
        seen.retain(|_, t| now - *t < 4 * 86_400_000);
        store(&st.dir, "seen.json", &*seen);
    }
    let extra = fire.len().saturating_sub(3);
    for (ev, head, _) in fire.iter().take(3) {
        toast(app, ev, &clip(head, 230));
    }
    if extra > 0 {
        toast(app, &format!("{extra} more alerts for your location"), "Open Metroid Weather to see them all on the Alerts tab.");
    }
    if p.alarm {
        if let Some((ev, head, _)) = fire.iter().find(|x| x.2) {
            sound_alarm(app, ev, head);
        }
    }
    n
}

/// After a good check: announce watches and warnings that are over, once a second NWS request agrees.
async fn say_ended(app: &AppHandle, p: &Prefs) {
    let st = app.state::<Shared>();
    let now = now_ms();
    let on = p.kinds.get("endOn").copied().unwrap_or(true);
    let due: Vec<(String, ended::Ev)> = {
        let mut m = st.events.lock().unwrap();
        let keys: Vec<String> = m.iter().filter(|(_, e)| ended::waiting(e)).map(|x| x.0.clone()).collect();
        let mut out = Vec::new();
        for k in keys {
            let quiet = !on || ended::hush(&m, &k, p.lat, p.lon, now, alarm_worthy);
            if let Some(e) = m.get_mut(&k) {
                if quiet || (p.snooze as i64 > now && e.lv < 3) {
                    e.done = true;
                } else {
                    out.push((k, e.clone()));
                }
            }
        }
        store(&st.dir, "events.json", &*m);
        out
    };
    for (k, e) in due {
        let mut look = ended::Look::Unknown;
        if let Some(u) = ended::url(&e) {
            if let Ok(r) = st.http.get(&u).header(reqwest::header::ACCEPT, "application/geo+json").timeout(Duration::from_secs(30)).send().await {
                if r.status().is_success() {
                    if let Some(v) = r.text().await.ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
                        if let Some(f) = v["features"].as_array() {
                            look = ended::look(f, &k, p.lat, p.lon, now);
                        }
                    }
                }
            }
        }
        let said = {
            let mut m = st.events.lock().unwrap();
            let w = ended::words(&m, &k, &p.name, look, now, &|t| ended::clock(t, e.off, now));
            if w.is_some() {
                if let Some(x) = m.get_mut(&k) {
                    x.done = true;
                }
                store(&st.dir, "events.json", &*m);
            }
            w
        };
        if let Some((title, body)) = said {
            toast(app, &title, &clip(&body, 300));
        }
    }
}

async fn poll_once(app: &AppHandle) {
    let st = app.state::<Shared>();
    let p = st.prefs.lock().unwrap().clone();
    if !p.bg || !p.has_loc {
        set_tip(app, "Metroid Weather");
        eval_main(app, &format!("window.__mwPoll&&window.__mwPoll({})", serde_json::json!({ "at": now_ms(), "off": true })));
        return;
    }
    let url = format!("https://api.weather.gov/alerts/active?point={:.4},{:.4}", p.lat, p.lon);
    let res = st.http.get(&url).header(reqwest::header::ACCEPT, "application/geo+json").timeout(Duration::from_secs(30)).send().await;
    let out = match res {
        Ok(r) if r.status().is_success() => match r.text().await.ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
            Some(v) => Ok(handle_alerts(app, &p, &v)),
            None => Err("NWS sent something unreadable".to_string()),
        },
        Ok(r) => Err(format!("NWS answered {}", r.status().as_u16())),
        Err(e) => Err(err_txt(&e)),
    };
    let status = match &out {
        Ok(n) => {
            set_tip(app, &match n {
                0 => "Metroid Weather · no alerts".to_string(),
                1 => "Metroid Weather · 1 alert".to_string(),
                _ => format!("Metroid Weather · {n} alerts"),
            });
            serde_json::json!({ "at": now_ms(), "n": n })
        }
        Err(e) => serde_json::json!({ "at": now_ms(), "err": e }),
    };
    eval_main(app, &format!("window.__mwPoll&&window.__mwPoll({status})"));
    if out.is_ok() {
        say_ended(app, &p).await;
    }
}

fn start_poller(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        loop {
            poll_once(&app).await;
            let st = app.state::<Shared>();
            let _ = tokio::time::timeout(Duration::from_secs(POLL_SECS), st.wake.notified()).await;
        }
    });
}

/* ---------- start-up ---------- */

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--tray"])))
        .setup(|app| {
            let dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("MetroidWeather"));
            let http = reqwest::Client::builder().user_agent(UA).connect_timeout(Duration::from_secs(15)).build()?;
            app.manage(Shared {
                prefs: Mutex::new(load(&dir, "prefs.json")),
                seen: Mutex::new(load(&dir, "seen.json")),
                events: Mutex::new(load(&dir, "events.json")),
                wake: tokio::sync::Notify::new(),
                http,
                dir,
            });

            // Started by Windows at sign-in: stay in the tray.
            let hidden = std::env::args().any(|a| a == "--tray");
            let init = format!("window.__MW={{v:{},c:{}}};\n{}", serde_json::to_string(VNAME)?, VCODE.parse::<i64>().unwrap_or(0), SHIM);
            let h = app.handle().clone();
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Metroid Weather")
                .inner_size(470.0, 860.0)
                .min_inner_size(360.0, 560.0)
                .center()
                .visible(false)
                .initialization_script(&init)
                // Tauri's own defaults, plus letting the tornado alarm sound without a click first.
                .additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required")
                .on_navigation(move |url| {
                    let local = url.scheme() == "tauri" || url.host_str().map_or(false, |x| x == "tauri.localhost" || x.ends_with(".localhost"));
                    if !local && linkable(url.as_str()) {
                        let _ = h.opener().open_url(url.as_str(), None::<&str>);
                    }
                    local
                })
                .build()?;
            // First run on a short screen: fit the window.
            if let (Ok(Some(m)), Ok(sz)) = (win.current_monitor(), win.inner_size()) {
                let f = m.scale_factor();
                let (scr, cur) = (m.size().to_logical::<f64>(f), sz.to_logical::<f64>(f));
                if cur.height > scr.height - 90.0 {
                    let _ = win.set_size(tauri::LogicalSize::new(cur.width, (scr.height - 90.0).max(560.0)));
                    let _ = win.center();
                }
            }
            if !hidden {
                win.show()?;
                let _ = win.set_focus();
            }

            let open_i = MenuItem::with_id(app, "open", "Open Metroid Weather", true, None::<&str>)?;
            let check_i = MenuItem::with_id(app, "check", "Check alerts now", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit Metroid Weather", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_i, &check_i, &sep, &quit_i])?;
            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip("Metroid Weather")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "open" => show_main(app),
                    "check" => app.state::<Shared>().wake.notify_one(),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(ic) = app.default_window_icon() {
                tray = tray.icon(ic.clone());
            }
            tray.build(app)?;

            start_poller(app.handle().clone());
            Ok(())
        })
        .on_window_event(|w, e| {
            if let WindowEvent::CloseRequested { api, .. } = e {
                let app = w.app_handle();
                let st = app.state::<Shared>();
                if st.prefs.lock().unwrap().tray {
                    api.prevent_close();
                    let _ = w.hide();
                    let told = st.dir.join("told-tray");
                    if !told.exists() {
                        let _ = std::fs::create_dir_all(&st.dir);
                        let _ = std::fs::write(&told, "1");
                        toast(app, "Metroid Weather is still running", "It keeps checking alerts from the system tray. Right-click the tray icon to quit, or change this in Settings → Windows app.");
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            http_get,
            http_bin,
            save_text,
            open_text,
            open_url,
            notify,
            set_prefs,
            check_now,
            get_autostart,
            set_autostart,
            set_zoom,
            alarm_done
        ])
        .run(tauri::generate_context!())
        .expect("error while running Metroid Weather");
}
