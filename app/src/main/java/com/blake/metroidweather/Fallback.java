package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/**
 * 4.6: a second NOAA path for warnings. When api.weather.gov fails two checks in a row, the background check
 * asks NOAA's own warning map (the WWA map service) whether a warning covers your location. Warnings only;
 * the tornado alarm still sounds. When the main service answers again, the same warning updates quietly.
 */
final class Fallback {
    static final String URL = "https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query"
            + "?geometry=%.4f,%.4f&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects"
            + "&outFields=prod_type,phenom,sig,expiration,ends,issuance,wfo&returnGeometry=false&f=json";

    private Fallback() {
    }

    static void ok(Context c) {
        SharedPreferences p = AlertJob.prefs(c);
        if (p.getInt("nwsFail", 0) != 0) p.edit().putInt("nwsFail", 0).apply();
    }

    static void failed(Context c, JSONObject loc) {
        SharedPreferences p = AlertJob.prefs(c);
        int n = p.getInt("nwsFail", 0) + 1;
        p.edit().putInt("nwsFail", n).putLong("nwsFailAt", System.currentTimeMillis()).apply();
        if (n >= 2 && loc != null) {
            try {
                check(c, loc);
            } catch (Exception ignored) {
            }
        }
    }

    static synchronized void check(Context c, JSONObject loc) throws Exception {
        SharedPreferences p = AlertJob.prefs(c);
        Http.Result r = Http.get(String.format(Locale.US, URL, loc.getDouble("lon"), loc.getDouble("lat")));
        if (r.code != 200) return;
        JSONArray f = new JSONObject(r.body).optJSONArray("features");
        if (f == null) return;
        long now = System.currentTimeMillis();
        JSONObject st = state(p, now);
        for (int i = 0; i < f.length(); i++) {
            JSONObject a = f.getJSONObject(i).optJSONObject("attributes");
            if (a == null || !"W".equals(a.optString("sig"))) continue;
            String ev = a.optString("prod_type", "");
            long ends = a.optLong("ends", 0) > 0 ? a.optLong("ends") : a.optLong("expiration", 0);
            if (ev.isEmpty() || (ends > 0 && ends < now)) continue;
            int lv = AlertJob.levelOf(ev, "", new JSONObject().put("event", ev));
            boolean alarm = AlertJob.alarmWorthy(ev);
            if (lv < 3 || !(alarm || AlertTypes.wants(c, ev))) continue;
            String ph = a.optString("phenom") + ".W", key = ph + "." + a.optLong("issuance");
            if (st.has(key)) continue;
            st.put(key, new JSONObject().put("ph", ph).put("ends", ends).put("t", now).put("ev", ev).put("nid", ("fb:" + key).hashCode()));
            String until = ends > 0 ? " until " + Notifier.hm(c).format(new Date(ends)) : "";
            if (alarm && p.getBoolean("alarm", true)) {
                p.edit().putString("alarmKey", "fb:" + key).apply();
                Notifier.alarm(c, ev.toUpperCase(Locale.US) + ": TAKE SHELTER", ev + " covers your location" + until + ". Take shelter now.");
            }
            Notifier.alert(c, ("fb:" + key).hashCode(), ev + until,
                    "NOAA's main alert service isn't answering, so this came from NOAA's warning map. Details follow when it's back.",
                    ev + " for my location" + until + " (NOAA warning map, via Metroid Weather)", lv);
        }
        p.edit().putString("fbstate", st.toString()).apply();
    }

    /** Did the backup path already alert for this warning? Then the main path only refreshes it quietly. */
    static boolean claimed(Context c, JSONObject p) {
        try {
            String k = Events.key(p);
            String[] part = k.split("\\.");
            if (part.length < 3) return false;
            String ph = part[1] + "." + part[2];
            long end = AlertJob.endOf(p), now = System.currentTimeMillis();
            SharedPreferences pr = AlertJob.prefs(c);
            JSONObject st = state(pr, now);
            Iterator<String> it = st.keys();
            while (it.hasNext()) {
                JSONObject s = st.optJSONObject(it.next());
                if (s == null || !ph.equals(s.optString("ph"))) continue;
                long e = s.optLong("ends", 0);
                if (e == 0 || end == 0 || Math.abs(e - end) < 30 * 60_000L) {
                    if (pr.getString("alarmKey", "").startsWith("fb:")) pr.edit().putString("alarmKey", k).apply();
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private static JSONObject state(SharedPreferences p, long now) {
        JSONObject st;
        try {
            st = new JSONObject(p.getString("fbstate", "{}"));
        } catch (Exception e) {
            st = new JSONObject();
        }
        List<String> old = new ArrayList<>();
        Iterator<String> it = st.keys();
        while (it.hasNext()) {
            String k = it.next();
            JSONObject s = st.optJSONObject(k);
            if (s == null || now - s.optLong("t") > 6 * 3_600_000L) old.add(k);
        }
        for (String k : old) st.remove(k);
        return st;
    }
}
