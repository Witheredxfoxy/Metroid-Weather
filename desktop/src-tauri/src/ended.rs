// 5.4: when a watch or warning that popped up is over, say so the same way (the phone's Ended.java, same rules).
// Missing from the feed is not proof: NOAA's list can drop an alert for a moment, a new warning can take over from the old
// one, and NWS trims warnings as a storm passes. So a second request asks whether the same warning is still out anywhere,
// and when that can't be checked nothing is said until a later check. It never says "all clear".
// No Tauri in here, so tests/ended can test it on its own.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeSet, HashMap};

pub const MIN: i64 = 60_000;

/// One NWS event for the location, by its event number.
#[derive(Clone, Default, Serialize, Deserialize, Debug)]
#[serde(default)]
pub struct Ev {
    pub ev: String,
    /// VTEC kind ("TO.W"), or the event name when there is none.
    pub kind: String,
    /// 3 warning, 2 watch, 1 anything else.
    pub lv: i32,
    pub end: i64,
    /// Seconds from UTC where the alert applies.
    pub off: i64,
    /// "Until further notice": NWS renews it with new messages, so its end time isn't really the end.
    pub open: bool,
    pub area: String,
    pub lat: f64,
    pub lon: f64,
    /// A pop-up announced it.
    pub told: bool,
    pub last: i64,
    /// First check without it (0 = still active).
    pub gone: i64,
    pub done: bool,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Look {
    Unknown,
    /// It covers this spot after all.
    Still,
    /// Still out, but not here; when it ends.
    Outside(i64),
    Ended,
}

fn txt<'a>(p: &'a Value, k: &str) -> &'a str {
    p[k].as_str().unwrap_or("")
}

/// "2026-12-22T18:45:00-06:00" to milliseconds.
pub fn ms(s: &str) -> i64 {
    let b = s.as_bytes();
    if b.len() < 19 || !s.is_ascii() {
        return 0;
    }
    let n = |a: usize, z: usize| s[a..z].parse::<i64>().unwrap_or(0);
    let (mut y, m, d) = (n(0, 4), n(5, 7), n(8, 10));
    if m <= 2 {
        y -= 1;
    }
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    let mut t = days * 86_400 + n(11, 13) * 3600 + n(14, 16) * 60 + n(17, 19);
    if b.len() >= 25 && (b[b.len() - 6] == b'+' || b[b.len() - 6] == b'-') {
        let o = s.len() - 6;
        let off = n(o + 1, o + 3) * 3600 + n(o + 4, o + 6) * 60;
        t -= if b[o] == b'-' { -off } else { off };
    }
    t * 1000
}

/// Seconds from UTC in the same text: alerts carry the local time where they apply.
pub fn offset(s: &str) -> i64 {
    let b = s.as_bytes();
    if b.len() < 25 || !s.is_ascii() {
        return 0;
    }
    let o = b.len() - 6;
    let v = s[o + 1..o + 3].parse::<i64>().unwrap_or(0) * 3600 + s[o + 4..].parse::<i64>().unwrap_or(0) * 60;
    if b[o] == b'-' { -v } else { v }
}

/// "6:45 PM", with the day when it isn't within the next 12 hours.
pub fn clock(t: i64, off: i64, now: i64) -> String {
    let s = t / 1000 + off;
    let (h, m) = (s.rem_euclid(86_400) / 3600, s.rem_euclid(3600) / 60);
    let day = ["Thursday", "Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"][s.div_euclid(86_400).rem_euclid(7) as usize];
    format!("{}:{m:02} {}{}", if h % 12 == 0 { 12 } else { h % 12 }, if h < 12 { "AM" } else { "PM" }, if t - now > 720 * MIN { format!(" {day}") } else { String::new() })
}

pub fn end_of(p: &Value) -> i64 {
    let e = txt(p, "ends");
    ms(if e.is_empty() { txt(p, "expires") } else { e })
}

/// (action, office, phenomenon, significance, number) from "/O.CON.KOUN.TO.W.0121.…/".
fn vtec(p: &Value) -> Vec<Vec<String>> {
    p["parameters"]["VTEC"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|v| {
                    let x: Vec<String> = v.as_str()?.trim_matches('/').split('.').skip(1).take(5).map(String::from).collect();
                    if x.len() == 5 { Some(x) } else { None }
                })
                .collect()
        })
        .unwrap_or_default()
}

/// The same event number through all its updates: "KOUN.TO.W.0121", else the first message it updates, else its own id.
pub fn key(p: &Value) -> String {
    let v = vtec(p);
    if let Some(x) = v.iter().find(|x| !matches!(x[0].as_str(), "UPG" | "CAN" | "EXP")).or_else(|| v.first()) {
        return x[1..].join(".");
    }
    p["references"]
        .as_array()
        .and_then(|a| a.iter().filter(|r| !txt(r, "identifier").is_empty()).min_by(|a, b| txt(a, "sent").cmp(txt(b, "sent"))))
        .map(|r| txt(r, "identifier").to_string())
        .unwrap_or_else(|| txt(p, "id").to_string())
}

fn kind(p: &Value) -> String {
    let v = vtec(p);
    v.iter().find(|x| !matches!(x[0].as_str(), "UPG" | "CAN" | "EXP")).or_else(|| v.first()).map(|x| format!("{}.{}", x[2], x[3])).unwrap_or_else(|| txt(p, "event").to_string())
}

/// "OK" or "OK,TX": the states an alert is for.
fn areas(p: &Value) -> String {
    let s: BTreeSet<String> = p["geocode"]["UGC"].as_array().map(|a| a.iter().filter_map(|z| z.as_str()).filter(|z| z.len() == 6 && z.is_ascii()).map(|z| z[..2].to_string()).collect()).unwrap_or_default();
    s.into_iter().collect::<Vec<_>>().join(",")
}

pub fn live(p: &Value, now: i64) -> bool {
    let e = end_of(p);
    txt(p, "status") == "Actual" && txt(p, "messageType") != "Cancel" && !(e > 0 && e < now)
}

pub fn level(ev: &str) -> i32 {
    if ev.contains("Warning") || ev.contains("Emergency") { 3 } else if ev.contains("Watch") { 2 } else { 1 }
}

/// Record a good feed for the location. `told`: event keys announced in this check.
pub fn track(m: &mut HashMap<String, Ev>, feats: &[Value], told: &[String], lat: f64, lon: f64, now: i64) {
    let mut seen = BTreeSet::new();
    for f in feats {
        let p = &f["properties"];
        if !live(p, now) {
            continue;
        }
        let k = key(p);
        seen.insert(k.clone());
        let e = m.entry(k.clone()).or_default();
        let ev = txt(p, "event").to_string();
        e.lv = level(&ev);
        e.ev = ev;
        e.kind = kind(p);
        e.end = end_of(p);
        e.off = offset(txt(p, "expires"));
        e.open = txt(p, "ends").is_empty();
        e.area = areas(p);
        (e.lat, e.lon) = (lat, lon);
        e.told |= told.contains(&k);
        e.last = now;
        e.gone = 0;
        e.done = false;
    }
    for (k, e) in m.iter_mut() {
        if !seen.contains(k) && e.gone == 0 {
            e.gone = now;
        }
    }
    m.retain(|_, e| e.gone == 0 || now - e.last < 180 * MIN);
}

pub fn waiting(e: &Ev) -> bool {
    e.gone > 0 && e.told && !e.done && e.lv >= 2
}

/// We said this one was over and it's back in the feed: it has to pop up again.
pub fn came_back(m: &HashMap<String, Ev>, p: &Value) -> bool {
    m.get(&key(p)).map_or(false, |e| e.gone > 0 && e.done && e.told)
}

/// The second request: this kind of alert, in the states it was for.
pub fn url(e: &Ev) -> Option<String> {
    if e.area.is_empty() {
        return None;
    }
    Some(format!("https://api.weather.gov/alerts/active?area={}&event={}", e.area, e.ev.replace(' ', "%20")))
}

fn in_ring(r: &Value, x: f64, y: f64) -> bool {
    let Some(a) = r.as_array() else { return false };
    let pt = |i: usize| (a[i][0].as_f64().unwrap_or(0.0), a[i][1].as_f64().unwrap_or(0.0));
    let mut inside = false;
    let mut j = a.len().wrapping_sub(1);
    for i in 0..a.len() {
        let ((xi, yi), (xj, yj)) = (pt(i), pt(j));
        if (yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi {
            inside = !inside;
        }
        j = i;
    }
    inside
}

fn covers(g: &Value, x: f64, y: f64) -> bool {
    let poly = |c: &Value| c.as_array().map_or(false, |r| !r.is_empty() && in_ring(&r[0], x, y) && !r[1..].iter().any(|h| in_ring(h, x, y)));
    match g["type"].as_str() {
        Some("Polygon") => poly(&g["coordinates"]),
        Some("MultiPolygon") => g["coordinates"].as_array().map_or(false, |a| a.iter().any(poly)),
        _ => false,
    }
}

pub fn look(feats: &[Value], k: &str, lat: f64, lon: f64, now: i64) -> Look {
    let (mut out, mut until) = (false, 0);
    for f in feats {
        let p = &f["properties"];
        if !live(p, now) || key(p) != k {
            continue;
        }
        out = true;
        until = until.max(end_of(p));
        if covers(&f["geometry"], lon, lat) {
            return Look::Still;
        }
    }
    if out { Look::Outside(until) } else { Look::Ended }
}

fn on(e: &Ev, now: i64) -> bool {
    e.gone == 0 && (e.end <= 0 || e.end > now)
}

fn family(a: &str, b: &str) -> bool {
    const F: [&str; 9] = ["WS BZ IS WW LE LB HS SQ ZR", "FA FF FL", "EH XH HT", "EC WC CW FZ FR HZ", "HW WI DU DS", "HU TR SS TY HI TI", "FW", "CF SU LS", "GL SC SR HF SE"];
    let (x, y) = (a.split('.').next().unwrap_or(""), b.split('.').next().unwrap_or(""));
    x == y || (x.len() == 2 && y.len() == 2 && F.iter().any(|f| f.contains(x) && f.contains(y)))
}

/// Endings that would mislead: you picked another place, a new alert of the same kind took over, a watch became a warning, or an
/// alarm-level warning is in effect here right now.
pub fn hush(m: &HashMap<String, Ev>, k: &str, lat: f64, lon: f64, now: i64, alarm: fn(&str) -> bool) -> bool {
    let Some(e) = m.get(k) else { return true };
    if (e.lat - lat).abs() > 0.015 || (e.lon - lon).abs() > 0.015 {
        return true;
    }
    m.iter().any(|(o, x)| o != k && on(x, now) && (x.kind == e.kind || x.ev == e.ev || alarm(&x.ev) || (e.ev.contains("Watch") && !x.ev.contains("Watch") && family(&e.kind, &x.kind))))
}

/// What to say, or None to wait for a later check. `hm` writes a time the way Windows shows it.
pub fn words(m: &HashMap<String, Ev>, k: &str, place: &str, v: Look, now: i64, hm: &dyn Fn(i64) -> String) -> Option<(String, String)> {
    let e = m.get(k)?;
    let (time, gone) = (e.end > 0 && now >= e.end, now - e.gone);
    let v = match v {
        Look::Unknown if time && !e.open && now - e.end >= 10 * MIN => Look::Ended,
        Look::Unknown => return None,
        Look::Still if gone < 30 * MIN => return None,
        Look::Still => Look::Outside(e.end),
        Look::Ended if time && e.open && gone < 60 * MIN => return None,
        x => x,
    };
    let here = if place.is_empty() { "your location" } else { place };
    let mut l: Vec<&Ev> = m.iter().filter(|(o, x)| o.as_str() != k && on(x, now)).map(|x| x.1).collect();
    l.sort_by(|a, b| b.lv.cmp(&a.lv).then(b.end.cmp(&a.end)));
    let mut had: Vec<&str> = Vec::new();
    let mut others: Vec<String> = Vec::new();
    for x in l {
        if !had.contains(&x.ev.as_str()) {
            had.push(&x.ev);
            others.push(if x.end > 0 && !x.open { format!("{} until {}", x.ev, hm(x.end)) } else { x.ev.clone() });
        }
    }
    let (title, mut body) = match v {
        Look::Outside(u) => (format!("{} no longer covers {here}", e.ev), format!("NWS still has it in effect nearby{}.", if u > 0 { format!(" until {}", hm(u)) } else { String::new() })),
        _ if time => (format!("{} ended: {here}", e.ev), format!("It ended at {}.", hm(e.end))),
        _ => (format!("{} ended: {here}", e.ev), format!("NWS ended it early.{}", if e.end > 0 { format!(" It was set to last until {}.", hm(e.end)) } else { String::new() })),
    };
    if others.is_empty() {
        body += " No other NWS alerts here now.";
    } else {
        let n = others.len().min(3);
        body += &format!(" Still in effect here: {}{}.", others[..n].join(", "), if others.len() > n { format!(" and {} more", others.len() - n) } else { String::new() });
    }
    if ["Tornado Warning", "Tornado Emergency", "Severe Thunderstorm Warning", "Extreme Wind Warning"].iter().any(|x| e.ev.contains(x)) {
        body += if had.iter().any(|x| x.contains("Warning")) { " Stay inside for now." } else { " Check the radar before you head out." };
    } else if e.ev.contains("Flash Flood") && e.lv >= 3 {
        body += " Water can stay high after the warning ends.";
    }
    Some((title, body))
}
