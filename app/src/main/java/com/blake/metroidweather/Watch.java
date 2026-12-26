package com.blake.metroidweather;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 4.4: places you watch (family, work, a second home). After each background check, watches and warnings
 * for up to 5 extra places notify once each (again only if upgraded), and say so when they end (5.4, see Ended).
 * No tornado alarm, speech or Storm mode for these places: those stay with the main location.
 */
final class Watch {
    private Watch() {
    }

    static void set(Context c, String json) {
        try {
            JSONArray a = new JSONArray(json == null ? "[]" : json), out = new JSONArray();
            for (int i = 0; i < a.length() && out.length() < 5; i++) {
                JSONObject w = a.optJSONObject(i);
                if (w == null || !w.has("lat") || !w.has("lon")) continue;
                out.put(new JSONObject().put("n", w.optString("n", "Place")).put("lat", w.getDouble("lat")).put("lon", w.getDouble("lon")));
            }
            AlertJob.prefs(c).edit().putString("watch", out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** Is a watch or warning out for any place you watch? (Keeps the 10-minute backup timer going.) */
    static boolean active(Context c) {
        try {
            return new JSONObject(AlertJob.prefs(c).getString("wstate", "{}")).length() > 0;
        } catch (Exception e) {
            return false;
        }
    }

    static synchronized void check(Context c) {
        SharedPreferences pr = AlertJob.prefs(c);
        JSONArray places;
        JSONObject state, main;
        try {
            places = new JSONArray(pr.getString("watch", "[]"));
        } catch (Exception e) {
            return;
        }
        try {
            state = new JSONObject(pr.getString("wstate", "{}"));
        } catch (Exception e) {
            state = new JSONObject();
        }
        try {
            main = new JSONObject(pr.getString("events", "{}"));
        } catch (Exception e) {
            main = new JSONObject();
        }
        long now = System.currentTimeMillis();
        Set<String> live = new HashSet<>();
        Set<Integer> showing = Notifier.showing(c);
        for (int i = 0; i < places.length() && i < 5; i++) {
            JSONObject w = places.optJSONObject(i);
            if (w == null) continue;
            String name = w.optString("n", "Place");
            try {
                Http.Result r = Http.get(String.format(Locale.US, AlertJob.POINT, w.getDouble("lat"), w.getDouble("lon")));
                if (r.code != 200) {
                    keep(state, name, live);
                    continue;
                }
                JSONArray feats = new JSONObject(r.body).getJSONArray("features");
                for (int j = 0; j < feats.length(); j++) {
                    JSONObject p = feats.getJSONObject(j).optJSONObject("properties");
                    if (p == null || !"Actual".equals(p.optString("status")) || "Cancel".equals(p.optString("messageType"))) continue;
                    long ends = AlertJob.endOf(p);
                    if (ends > 0 && ends < now) continue;
                    String ev = p.optString("event", "Weather alert");
                    int lv = AlertJob.levelOf(ev, p.optString("description", ""), p);
                    if (lv < 2) continue;
                    String ek = Events.key(p);
                    // Already notified for your main location (same NWS event): don't send it twice.
                    if (main.has(ek)) continue;
                    String key = name + "|" + ek;
                    live.add(key);
                    JSONObject prev = state.optJSONObject(key);
                    int was = prev == null ? 0 : prev.optInt("lv", 0), nid = ("watch:" + key).hashCode();
                    boolean told = prev != null && prev.optBoolean("told"), tell = lv > was && AlertTypes.wants(c, ev);
                    JSONObject st = new JSONObject().put("lv", Math.max(was, lv)).put("nid", nid).put("t", now).put("ev", ev).put("k", Events.kind(p)).put("pl", name).put("told", told || tell);
                    Ended.track(st, p, w.put("same", ""), false);
                    state.put(key, st);
                    if (!tell) continue;
                    String until = ends > 0 ? " until " + Notifier.hm(c).format(new Date(ends)) : "";
                    String head = p.optString("headline", p.optString("areaDesc", ""));
                    String msg = ev + " for " + name + until + "." + (lv >= 3 ? " Please take shelter if you're there." : " Keep an eye on the weather.");
                    Notifier.alert(c, nid, (was > 0 ? "UPGRADED: " : "") + ev + " · " + name, "For " + name + until + ". " + head,
                            ev + " for " + name + until + ". " + head + " (NWS, via Metroid Weather)", lv, false, false, msg);
                }
            } catch (Exception e) {
                keep(state, name, live);
            }
        }
        // Ended, or the place was removed: take the notification down and forget it.
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        List<String> gone = new ArrayList<>();
        Iterator<String> it = state.keys();
        while (it.hasNext()) {
            String k = it.next();
            if (!live.contains(k)) gone.add(k);
        }
        for (String k : gone) {
            JSONObject s = state.optJSONObject(k);
            int nid = s == null ? 0 : s.optInt("nid", 0);
            if (nm != null && nid != 0 && showing.contains(nid)) nm.cancel(nid);
            try {
                if (s != null && !ended(c, k, s, state, places, main, live, now)) continue;
            } catch (Exception ignored) {
            }
            state.remove(k);
        }
        pr.edit().putString("wstate", state.toString()).apply();
    }

    /** Say a place's watch or warning is over, after the same second look as your own. False: not sure yet, ask again next check. */
    private static boolean ended(Context c, String key, JSONObject s, JSONObject state, JSONArray places, JSONObject main, Set<String> live, long now) throws Exception {
        String name = s.optString("pl", ""), ev = s.optString("ev", ""), ek = key.substring(key.indexOf('|') + 1);
        boolean still = false;
        for (int i = 0; i < places.length(); i++) {
            JSONObject w = places.optJSONObject(i);
            still |= w != null && name.equals(w.optString("n", "Place")) && Math.abs(w.optDouble("lat") - s.optDouble("la")) < 0.01 && Math.abs(w.optDouble("lon") - s.optDouble("lo")) < 0.01;
        }
        if (!still || !s.optBoolean("told") || !Ended.on(c) || !AlertTypes.wants(c, ev) || main.has(ek)) return true;
        java.text.SimpleDateFormat f = Notifier.hm(c);
        List<String> others = new ArrayList<>();
        for (String k : live) {
            JSONObject o = state.optJSONObject(k);
            if (o == null || !name.equals(o.optString("pl"))) continue;
            if (o.optString("k").equals(s.optString("k")) || AlertJob.alarmWorthy(o.optString("ev"))) return true;
            long e = o.optLong("end", 0);
            others.add(o.optString("ev") + (e > 0 && !o.optBoolean("open") ? " until " + Ended.when(f, e, now) : ""));
        }
        if (!s.has("g")) s.put("g", now);
        long[] v = Ended.look(ek, s, new JSONObject().put("lat", s.optDouble("la")).put("lon", s.optDouble("lo")));
        long end = s.optLong("end", 0), gone = now - s.optLong("g");
        boolean time = end > 0 && now >= end;
        if (gone > 3 * 3_600_000L) return true;
        if (v[0] == Ended.UNKNOWN && (!time || s.optBoolean("open") || now - end < 600_000L)) return false;
        if (v[0] == Ended.STILL && gone < 1_800_000L) return false;
        if (v[0] == Ended.ENDED && time && s.optBoolean("open") && gone < 3_600_000L) return false;
        String[] t = Ended.words(ev, name, v[0] == Ended.STILL || v[0] == Ended.OUTSIDE ? Ended.OUTSIDE : Ended.ENDED, end, v[1], time, false, others, f);
        // "Check the radar" is advice for you, not for a place across the state.
        String text = t[1].replace(" Check the radar before you head out.", "").replace(" Stay inside for now.", "");
        Notifier.ended(c, s.optInt("nid"), t[0], text, t[0] + ". " + text + " (NWS, via Metroid Weather)", t[0].replace(" · ", " for ") + ". " + text, s.optInt("lv") < 3 && Notifier.snoozed(c));
        return true;
    }

    /** A place whose check failed keeps what it had, so a network blip doesn't clear its notifications. */
    private static void keep(JSONObject state, String name, Set<String> live) {
        Iterator<String> it = state.keys();
        while (it.hasNext()) {
            String k = it.next();
            if (k.startsWith(name + "|")) live.add(k);
        }
    }
}
