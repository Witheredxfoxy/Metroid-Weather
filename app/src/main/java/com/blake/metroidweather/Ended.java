package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.TreeSet;

/**
 * 5.4: when a watch or warning you were told about is over, says so the same way: a notification with sound, and spoken when
 * spoken alerts cover it. (On Dec 22, 2026 a Tornado Warning was canceled 13 minutes early and its notification just vanished.)
 *
 * Missing from the feed is not proof that it's over. NOAA's list can drop an alert for a moment, a new warning can take over from the
 * old one, NWS trims a warning as the storm passes, or you may have driven out of it. So a second NOAA request asks whether the
 * same warning is still out anywhere. When that can't be checked, nothing is said until a later check. It never says "all clear".
 */
final class Ended {
    static final String AREA = "https://api.weather.gov/alerts/active?area=%s&event=%s";
    /** What the second look found. STILL: it covers this spot after all. OUTSIDE: it's still out, but not here. */
    static final int UNKNOWN = 0, STILL = 1, OUTSIDE = 2, ENDED = 3;
    private static final long MIN = 60_000L;

    private Ended() {
    }

    static boolean on(Context c) {
        return AlertJob.prefs(c).getBoolean("endOn", true);
    }

    /** Remember, while an alert is active here, what is needed to tell when it ends. */
    static void track(JSONObject st, JSONObject p, JSONObject loc, boolean gps) throws Exception {
        String e = p.optString("ends", "");
        st.put("end", AlertJob.endOf(p)).put("open", e.isEmpty() || "null".equals(e)).put("ar", areas(p)).put("gps", gps);
        if (loc != null && loc.has("lat")) st.put("la", loc.getDouble("lat")).put("lo", loc.getDouble("lon"));
    }

    /** The states (or marine areas) an alert is for: "OK" or "OK,TX". */
    static String areas(JSONObject p) {
        TreeSet<String> s = new TreeSet<>();
        JSONObject g = p.optJSONObject("geocode");
        JSONArray u = g == null ? null : g.optJSONArray("UGC");
        for (int i = 0; u != null && i < u.length(); i++) {
            String z = u.optString(i, "");
            if (z.matches("[A-Z]{2}[CZ]\\d{3}")) s.add(z.substring(0, 2));
        }
        return String.join(",", s);
    }

    /** Left the feed, was announced as a watch or warning, and nothing has been said yet. */
    static boolean waiting(JSONObject s) {
        return s != null && s.has("g") && s.has("end") && !s.has("x") && !s.has("q") && s.optLong("n", 0) > 0 && s.optInt("lv", 0) >= 2;
    }

    private static JSONObject events(Context c) {
        try {
            return new JSONObject(AlertJob.prefs(c).getString("events", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static boolean anyWaiting(Context c) {
        JSONObject state = events(c);
        for (Iterator<String> it = state.keys(); it.hasNext(); ) if (waiting(state.optJSONObject(it.next()))) return true;
        return false;
    }

    /** When the next announced watch or warning is set to end (0 = none), so the check can run right after it. */
    static long next(Context c, long after) {
        JSONObject state = events(c);
        long best = 0;
        for (Iterator<String> it = state.keys(); it.hasNext(); ) {
            JSONObject s = state.optJSONObject(it.next());
            if (s == null || s.has("g") || s.optLong("n", 0) <= 0 || s.optInt("lv", 0) < 2) continue;
            long e = s.optLong("end", 0);
            if (e > after && (best == 0 || e < best)) best = e;
        }
        return best;
    }

    /** After a good alert check, never while holding up a new warning. Background threads only. */
    static void run(Context c) {
        try {
            List<String> keys = new ArrayList<>();
            JSONObject state = events(c);
            for (Iterator<String> it = state.keys(); it.hasNext(); ) {
                String k = it.next();
                if (waiting(state.optJSONObject(k))) keys.add(k);
            }
            for (String k : keys) {
                JSONObject s = state.optJSONObject(k);
                String why = quiet(c, state, k, System.currentTimeMillis());
                long[] v = why != null ? new long[]{UNKNOWN, 0} : look(k, s, Loc.active(c));
                synchronized (AlertJob.class) {
                    finish(c, k, (int) v[0], v[1], System.currentTimeMillis());
                }
            }
        } catch (Exception e) {
            MetroidApp.record(c, "alert ended", e);
        }
    }

    /** The second look: {verdict, when it ends if it's still out}. */
    static long[] look(String key, JSONObject s, JSONObject loc) {
        String ar = s.optString("ar", ""), ev = s.optString("ev", "");
        if (ar.isEmpty() || ev.isEmpty() || loc == null) return new long[]{UNKNOWN, 0};
        try {
            Http.Result r = Http.get(String.format(Locale.US, AREA, ar, URLEncoder.encode(ev, "UTF-8").replace("+", "%20")));
            if (r.code != 200) return new long[]{UNKNOWN, 0};
            return verdict(new JSONObject(r.body).getJSONArray("features"), key, loc.optDouble("lat"), loc.optDouble("lon"), loc.optString("same", ""), System.currentTimeMillis());
        } catch (Exception e) {
            return new long[]{UNKNOWN, 0};
        }
    }

    /** Is this same event (by its NWS event number) in the list, and does it cover the spot? */
    static long[] verdict(JSONArray feats, String key, double lat, double lon, String same, long now) throws Exception {
        long until = 0;
        boolean out = false;
        for (int i = 0; i < feats.length(); i++) {
            JSONObject f = feats.getJSONObject(i), p = f.optJSONObject("properties");
            if (p == null || !"Actual".equals(p.optString("status")) || "Cancel".equals(p.optString("messageType"))) continue;
            if (!key.equals(Events.key(p))) continue;
            long e = AlertJob.endOf(p);
            if (e > 0 && e < now) continue;
            out = true;
            until = Math.max(until, e);
            JSONObject g = f.optJSONObject("geometry");
            if (g != null) {
                if (AlertJob.inGeometry(g, lon, lat)) return new long[]{STILL, e};
                continue;
            }
            JSONObject gc = p.optJSONObject("geocode");
            JSONArray sm = gc == null ? null : gc.optJSONArray("SAME");
            for (int j = 0; !same.isEmpty() && sm != null && j < sm.length(); j++) if (same.equals(sm.optString(j))) return new long[]{STILL, e};
        }
        return new long[]{out ? OUTSIDE : ENDED, until};
    }

    private static final String[] FAMILY = {"WS BZ IS WW LE LB HS SQ ZR", "FA FF FL", "EH XH HT", "EC WC CW FZ FR HZ", "HW WI DU DS", "HU TR SS TY HI TI", "FW", "CF SU LS", "GL SC SR HF SE"};

    private static boolean sameFamily(String a, String b) {
        String x = a.split("\\.")[0], y = b.split("\\.")[0];
        for (String f : FAMILY) if (f.contains(x) && f.contains(y) && x.length() == 2 && y.length() == 2) return true;
        return x.equals(y);
    }

    /**
     * Endings that would mislead, so nothing is said: you picked a different place, a new alert of the same kind took over, a watch
     * turned into a warning, or a tornado warning (or another alarm-level warning) is in effect here right now. Null when it should be said.
     */
    static String quiet(Context c, JSONObject state, String key, long now) {
        JSONObject s = state.optJSONObject(key), loc = Loc.active(c);
        if (s == null) return "gone";
        if (!on(c)) return "off";
        String ev = s.optString("ev", ""), kind = s.optString("k", "");
        if (!AlertTypes.wants(c, ev)) return "type off";
        boolean gps = Loc.gps(c);
        if (gps != s.optBoolean("gps", gps) || (!gps && moved(s, loc))) return "place changed";
        for (Iterator<String> it = state.keys(); it.hasNext(); ) {
            String k = it.next();
            JSONObject o = state.optJSONObject(k);
            if (k.equals(key) || !active(o, now)) continue;
            String oe = o.optString("ev", ""), ok = o.optString("k", "");
            if (ok.equals(kind) || oe.equals(ev)) return "replaced";
            if (AlertJob.alarmWorthy(oe)) return "worse now";
            if (ev.contains("Watch") && !oe.contains("Watch") && sameFamily(kind, ok)) return "upgraded";
        }
        return null;
    }

    private static boolean active(JSONObject o, long now) {
        if (o == null || o.has("g")) return false;
        long e = o.optLong("end", 0);
        return e <= 0 || e > now;
    }

    private static boolean moved(JSONObject s, JSONObject loc) {
        if (loc == null || !loc.has("lat") || !s.has("la")) return false;
        double dy = (loc.optDouble("lat") - s.optDouble("la")) * 69, dx = (loc.optDouble("lon") - s.optDouble("lo")) * 69 * Math.cos(Math.toRadians(loc.optDouble("lat")));
        return Math.sqrt(dx * dx + dy * dy) > 1;
    }

    /** Decide with the saved state as it is now (the alert may have come back meanwhile), then announce. Called with AlertJob locked. */
    static void finish(Context c, String key, int verdict, long until, long now) throws Exception {
        SharedPreferences pr = AlertJob.prefs(c);
        JSONObject state = events(c), s = state.optJSONObject(key);
        if (!waiting(s)) return;
        JSONObject loc = Loc.active(c);
        String why = quiet(c, state, key, now);
        if (why != null) {
            s.put("q", why);
            pr.edit().putString("events", state.toString()).apply();
            return;
        }
        long end = s.optLong("end", 0), gone = now - s.optLong("g", now);
        boolean time = end > 0 && now >= end, moved = moved(s, loc);
        if (verdict == UNKNOWN) {
            // Couldn't ask. Its own end time passing is enough after a while; otherwise wait for the next check.
            if (!time || s.optBoolean("open") || now - end < 10 * MIN) return;
            verdict = ENDED;
        }
        if (verdict == STILL) {
            if (gone < 30 * MIN) return;
            verdict = OUTSIDE;
        }
        if (verdict == OUTSIDE && moved && gone < 50_000L) return;
        // "Until further notice" alerts are renewed by new messages that can run late: give those an hour.
        if (verdict == ENDED && time && s.optBoolean("open") && gone < 60 * MIN) return;
        s.put("x", now);
        pr.edit().putString("events", state.toString()).apply();
        announce(c, key, s, state, loc, verdict, until, time, moved, now);
    }

    private static void announce(Context c, String key, JSONObject s, JSONObject state, JSONObject loc, int verdict, long until, boolean time, boolean moved, long now) {
        String ev = s.optString("ev", "Weather alert"), where = Loc.label(c, loc);
        int lv = s.optInt("lv", 2);
        long end = s.optLong("end", 0);
        SimpleDateFormat f = Notifier.hm(c);
        String[] w = words(ev, where, verdict, end, until, time, moved, others(state, key, f, now), f);
        boolean late = now - Math.max(time ? end : 0, s.optLong("t", now)) > 90 * MIN;
        Notifier.ended(c, s.optInt("nid", key.hashCode()), w[0], w[1], w[0] + ". " + w[1] + " (NWS, via Metroid Weather)", null, late || (lv < 3 && Notifier.snoozed(c)));
        Notifier.summary(c);
        if (late || (lv < 3 && Notifier.snoozed(c))) return;
        Speaker.say(c, w[2], Speaker.kindOf(ev), AlertJob.alarmWorthy(ev));
    }

    /** "Severe Thunderstorm Warning until 7:00 PM" for each alert still in effect here, most serious first. */
    static List<String> others(JSONObject state, String key, SimpleDateFormat f, long now) {
        List<JSONObject> l = new ArrayList<>();
        for (Iterator<String> it = state.keys(); it.hasNext(); ) {
            String k = it.next();
            JSONObject o = state.optJSONObject(k);
            if (!k.equals(key) && active(o, now)) l.add(o);
        }
        // Two of the same kind (one warning handing over to the next) are listed once, with the later end.
        Collections.sort(l, (a, b) -> b.optInt("lv", 0) != a.optInt("lv", 0) ? b.optInt("lv", 0) - a.optInt("lv", 0) : Long.compare(b.optLong("end", 0), a.optLong("end", 0)));
        List<String> out = new ArrayList<>(), had = new ArrayList<>();
        for (JSONObject o : l) {
            if (had.contains(o.optString("ev"))) continue;
            had.add(o.optString("ev"));
            long e = o.optLong("end", 0);
            out.add(o.optString("ev") + (e > 0 && !o.optBoolean("open") ? " until " + when(f, e, now) : ""));
        }
        return out;
    }

    /** "7:00 PM", with the day when it isn't within the next 12 hours. */
    static String when(SimpleDateFormat f, long t, long now) {
        return f.format(new Date(t)) + (t - now > 12 * 60 * MIN ? " " + new SimpleDateFormat("EEEE", Locale.US).format(new Date(t)) : "");
    }

    /** {title, text, spoken}. Says what NWS did and what is still in effect. */
    static String[] words(String ev, String where, int verdict, long end, long until, boolean time, boolean moved, List<String> others, SimpleDateFormat f) {
        String at = where.isEmpty() ? "" : " · " + where, forW = where.isEmpty() ? "" : " for " + where, here = where.isEmpty() ? "your location" : where;
        String title, text, say;
        long now = System.currentTimeMillis();
        if (verdict == OUTSIDE && moved) {
            title = "You left the " + ev + " area";
            text = "It's still in effect there" + (until > 0 ? " until " + when(f, until, now) : "") + ".";
            say = "You left the " + ev + " area. It is still in effect there.";
        } else if (verdict == OUTSIDE) {
            title = ev + " no longer covers " + here;
            text = "NWS still has it in effect nearby" + (until > 0 ? " until " + when(f, until, now) : "") + ".";
            say = ev + " no longer covers " + here + ". It is still in effect nearby.";
        } else {
            title = ev + " ended" + at;
            text = time && end > 0 ? "It ended at " + f.format(new Date(end)) + "." : "NWS ended it early" + (end > 0 ? ". It was set to last until " + when(f, end, now) : "") + ".";
            say = ev + forW + " has ended.";
        }
        if (others.isEmpty()) {
            text += " No other NWS alerts here now.";
            say += " No other weather service alerts here now.";
        } else {
            int n = Math.min(3, others.size());
            String l = String.join(", ", others.subList(0, n));
            text += " Still in effect here: " + l + (others.size() > n ? " and " + (others.size() - n) + " more" : "") + ".";
            say += " Still in effect here: " + l + ".";
        }
        boolean warned = false;
        for (String o : others) warned |= o.contains("Warning");
        if (Countdown.shelterType(ev)) text += ev.contains("Flood") ? " Water can stay high after the warning ends." : warned ? " Stay inside for now." : " Check the radar before you head out.";
        return new String[]{title, text, say.replace("(near ", "near ").replace(")", "")};
    }

    /** A warning the backup source announced while NOAA's alert service was down, and that ran out before it came back. */
    static void fallback(Context c, long now) {
        try {
            SharedPreferences pr = AlertJob.prefs(c);
            JSONObject st = new JSONObject(pr.getString("fbstate", "{}")), state = events(c);
            boolean ch = false;
            for (Iterator<String> it = st.keys(); it.hasNext(); ) {
                JSONObject a = st.optJSONObject(it.next());
                if (a == null || a.has("x") || !a.has("nid")) continue;
                long e = a.optLong("ends", 0);
                boolean known = false, same = false, worse = false;
                for (Iterator<String> i2 = state.keys(); i2.hasNext(); ) {
                    JSONObject o = state.optJSONObject(i2.next());
                    if (o == null) continue;
                    boolean k = a.optString("ph").equals(o.optString("k"));
                    if (k && (e == 0 || Math.abs(o.optLong("end", 0) - e) < 30 * MIN)) known = true;
                    if (active(o, now)) {
                        same |= k;
                        worse |= AlertJob.alarmWorthy(o.optString("ev"));
                    }
                }
                if (known) {
                    // The main source has it now and will say when it ends.
                    a.put("x", now);
                    ch = true;
                    continue;
                }
                if (e <= 0 || now < e + MIN) continue;
                a.put("x", now);
                ch = true;
                if (same || worse || !on(c) || now - e > 3 * 60 * MIN) continue;
                String ev = a.optString("ev"), where = Loc.label(c, Loc.active(c));
                SimpleDateFormat f = Notifier.hm(c);
                String[] w = words(ev, where, ENDED, e, 0, true, false, others(state, "", f, now), f);
                Notifier.ended(c, a.optInt("nid"), w[0], w[1], w[0] + ". " + w[1] + " (NOAA, via Metroid Weather)", null, now - e > 90 * MIN);
                if (now - e <= 90 * MIN) Speaker.say(c, w[2], Speaker.kindOf(ev), AlertJob.alarmWorthy(ev));
            }
            if (ch) pr.edit().putString("fbstate", st.toString()).apply();
        } catch (Exception e) {
            MetroidApp.record(c, "alert ended", e);
        }
    }
}
