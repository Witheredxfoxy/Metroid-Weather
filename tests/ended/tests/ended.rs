// The Windows app's "it ended" notices, with made-up alerts and a replay of NOAA's own messages for Dec 22, 2026.
use ended_test::*;
use serde_json::{json, Value};
use std::collections::HashMap;

const LA: f64 = 35.4676;
const LO: f64 = -97.5164;
const NOW: i64 = 1_800_000_000_000;

fn alarm(ev: &str) -> bool {
    ev.contains("Tornado Warning")
}
fn iso(t: i64) -> String {
    // whole seconds in UTC, built by searching days so the test doesn't lean on ms()
    let (mut d, s) = (t / 1000 / 86_400, t / 1000 % 86_400);
    let mut y = 1970;
    let leap = |y: i64| (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
    while d >= if leap(y) { 366 } else { 365 } {
        d -= if leap(y) { 366 } else { 365 };
        y += 1;
    }
    let mut m = 0;
    let len = [31, if leap(y) { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    while d >= len[m] {
        d -= len[m];
        m += 1;
    }
    format!("{y:04}-{:02}-{:02}T{:02}:{:02}:{:02}+00:00", m + 1, d + 1, s / 3600, s / 60 % 60, s % 60)
}
fn al(ev: &str, vt: &str, end: i64, here: bool) -> Value {
    let x = if here { -98.0 } else { -97.0 };
    json!({"properties": {"id": format!("{ev}{vt}{end}"), "event": ev, "status": "Actual", "messageType": "Alert", "sent": iso(NOW), "ends": iso(end), "expires": iso(end),
        "geocode": {"UGC": ["OKC109"]}, "parameters": {"VTEC": [format!("/O.NEW.KOUN.{vt}.261223T0013Z-261223T0045Z/")]}},
        "geometry": {"type": "Polygon", "coordinates": [[[x, 35.0], [x + 1.0, 35.0], [x + 1.0, 36.0], [x, 36.0], [x, 35.0]]]}})
}
fn hm(_: i64) -> String {
    "T".into()
}
fn start(f: &[Value]) -> HashMap<String, Ev> {
    let mut m = HashMap::new();
    let told: Vec<String> = f.iter().map(|x| key(&x["properties"])).collect();
    track(&mut m, f, &told, LA, LO, NOW);
    m
}

#[test]
fn times() {
    assert_eq!(ms("2026-12-22T18:45:00-06:00"), 1_797_986_700_000);
    let t = ms("2026-12-22T18:45:00-06:00");
    assert_eq!(clock(t, offset("2026-12-22T18:45:00-06:00"), t - 5 * MIN), "6:45 PM");
    assert_eq!(clock(t, -21_600, t - 780 * MIN), "6:45 PM Tuesday");
    assert_eq!(clock(ms("2026-12-23T00:05:00-06:00"), -21_600, t), "12:05 AM");
    assert_eq!(ms(&iso(NOW)), NOW);
    assert_eq!(ms("null"), 0);
}

#[test]
fn ended_early_and_said_once() {
    let (t, w) = (al("Tornado Warning", "TO.W.0121", NOW + 20 * MIN, true), al("Tornado Watch", "TO.A.0731", NOW + 200 * MIN, true));
    let mut m = start(&[t, w.clone()]);
    track(&mut m, &[w.clone()], &[], LA, LO, NOW + MIN);
    let k = "KOUN.TO.W.0121";
    assert!(waiting(&m[k]) && !hush(&m, k, LA, LO, NOW + MIN, alarm));
    let v = look(&[], k, LA, LO, NOW + MIN);
    assert_eq!(v, Look::Ended);
    let (a, b) = words(&m, k, "Oklahoma City, OK", v, NOW + MIN, &hm).unwrap();
    assert_eq!(a, "Tornado Warning ended: Oklahoma City, OK");
    assert_eq!(b, "NWS ended it early. It was set to last until T. Still in effect here: Tornado Watch until T. Check the radar before you head out.");
    m.get_mut(k).unwrap().done = true;
    assert!(!waiting(&m[k]));
    assert!(came_back(&m, &al("Tornado Warning", "TO.W.0121", NOW + 30 * MIN, true)["properties"]), "if it returns, it pops up again");
}

#[test]
fn not_sure_says_nothing() {
    let t = al("Tornado Warning", "TO.W.0121", NOW + 20 * MIN, true);
    let mut m = start(&[t.clone()]);
    track(&mut m, &[], &[], LA, LO, NOW + MIN);
    let k = "KOUN.TO.W.0121";
    assert_eq!(look(&[t], k, LA, LO, NOW + MIN), Look::Still);
    assert!(words(&m, k, "x", Look::Still, NOW + MIN, &hm).is_none());
    assert!(words(&m, k, "x", Look::Unknown, NOW + MIN, &hm).is_none());
    assert!(words(&m, k, "x", Look::Unknown, NOW + 25 * MIN, &hm).is_none());
    assert!(words(&m, k, "x", Look::Unknown, NOW + 31 * MIN, &hm).is_some());
}

#[test]
fn trimmed() {
    let mut m = start(&[al("Tornado Warning", "TO.W.0121", NOW + 20 * MIN, true)]);
    track(&mut m, &[], &[], LA, LO, NOW + MIN);
    let k = "KOUN.TO.W.0121";
    let v = look(&[al("Tornado Warning", "TO.W.0121", NOW + 20 * MIN, false)], k, LA, LO, NOW + MIN);
    assert!(matches!(v, Look::Outside(_)));
    assert!(words(&m, k, "Yukon", v, NOW + MIN, &hm).unwrap().0.contains("no longer covers Yukon"));
}

#[test]
fn misleading_endings_stay_quiet() {
    let (t, s) = (al("Tornado Warning", "TO.W.0121", NOW + 20 * MIN, true), al("Severe Thunderstorm Warning", "SV.W.1097", NOW + 20 * MIN, true));
    let mut m = start(&[t.clone(), s.clone()]);
    track(&mut m, &[t.clone()], &[], LA, LO, NOW + MIN);
    assert!(hush(&m, "KOUN.SV.W.1097", LA, LO, NOW + MIN, alarm), "a tornado warning is on");
    let mut m = start(&[t.clone()]);
    track(&mut m, &[al("Tornado Warning", "TO.W.0122", NOW + 40 * MIN, true)], &[], LA, LO, NOW + MIN);
    assert!(hush(&m, "KOUN.TO.W.0121", LA, LO, NOW + MIN, alarm), "a new one took over");
    let mut m = start(&[al("Winter Storm Watch", "WS.A.0004", NOW + 200 * MIN, true)]);
    track(&mut m, &[al("Winter Weather Advisory", "WW.Y.0009", NOW + 200 * MIN, true)], &[], LA, LO, NOW + MIN);
    assert!(hush(&m, "KOUN.WS.A.0004", LA, LO, NOW + MIN, alarm), "a watch became something else");
    let mut m = start(&[t]);
    track(&mut m, &[], &[], 32.78, -96.8, NOW + MIN);
    assert!(hush(&m, "KOUN.TO.W.0121", 32.78, -96.8, NOW + MIN, alarm), "another city");
}

#[test]
fn replay_dec_22() {
    let h: Value = serde_json::from_str(include_str!("../okc_dec22.json")).unwrap();
    let h = h["features"].as_array().unwrap();
    let (mut m, mut told_ids, mut log): (HashMap<String, Ev>, Vec<String>, Vec<String>) = Default::default();
    let mut t = ms("2026-12-22T14:15:00-06:00");
    while t < ms("2026-12-22T21:20:00-06:00") {
        let sent: Vec<&Value> = h.iter().filter(|f| ms(f["properties"]["sent"].as_str().unwrap()) <= t).collect();
        let dead: Vec<&str> = sent.iter().flat_map(|f| f["properties"]["references"].as_array().unwrap().iter().map(|r| r["identifier"].as_str().unwrap())).collect();
        let act: Vec<Value> = sent.iter().filter(|f| !dead.contains(&f["properties"]["id"].as_str().unwrap()) && live(&f["properties"], t)).map(|f| (*f).clone()).collect();
        let new: Vec<String> = act.iter().map(|f| key(&f["properties"])).filter(|k| !told_ids.contains(k)).collect();
        told_ids.extend(new.clone());
        track(&mut m, &act, &new, LA, LO, t);
        for k in m.iter().filter(|(_, e)| waiting(e)).map(|x| x.0.clone()).collect::<Vec<_>>() {
            if hush(&m, &k, LA, LO, t, alarm) {
                m.get_mut(&k).unwrap().done = true;
            } else if let Some((a, _)) = words(&m, &k, "OKC", look(&act, &k, LA, LO, t), t, &hm) {
                m.get_mut(&k).unwrap().done = true;
                log.push(format!("{} {a}", (t - ms("2026-12-22T00:00:00-06:00")) / MIN));
            }
        }
        t += MIN;
    }
    assert_eq!(log, ["1112 Tornado Warning ended: OKC", "1141 Severe Thunderstorm Warning ended: OKC", "1159 Tornado Watch ended: OKC"]);
}
