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
 * for up to 5 extra places notify once each (again only if upgraded), and come down when they end.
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
                    state.put(key, new JSONObject().put("lv", Math.max(was, lv)).put("nid", nid).put("t", now));
                    if (lv <= was || !AlertTypes.wants(c, ev)) continue;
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
            state.remove(k);
        }
        pr.edit().putString("wstate", state.toString()).apply();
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
