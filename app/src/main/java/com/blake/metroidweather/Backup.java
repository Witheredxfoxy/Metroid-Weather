package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

/**
 * 4.5: the phone-side half of Back up and restore. Only settings travel (alerts, heads-ups, alarm, speech,
 * Storm mode options, units, location, places you watch); working state such as which alerts were
 * already sent, timers and caches stays behind so a restore never repeats or hides a notification.
 */
final class Backup {
    private Backup() {
    }

    private static final Set<String> KEYS = new HashSet<>(Arrays.asList(
            "alarm", "alarmKey", "auroraOn", "autoKinds", "autoStorm", "autoUpdate", "bg", "countdown", "endOn", "follow",
            "frzMin", "frzOn", "gustMin", "gustOn", "hailMin", "hailOn", "heatMin", "heatOn", "look", "ltgClear", "ltgOn",
            "mdOn", "morning", "notifyAll", "place", "qFrom", "qOn", "qTo", "rainAlerts", "setupDone", "speak",
            "speakCarOnly", "speakSilent", "stormFast", "swingMin", "swingOn", "tempBar", "textScale", "u24", "uT", "uW",
            "watch", "windMin", "windOn"));

    private static boolean keep(String k) {
        return KEYS.contains(k) || k.startsWith("cat_") || k.startsWith("lv_");
    }

    static String export(Context c) {
        JSONObject o = new JSONObject();
        try {
            for (Map.Entry<String, ?> e : AlertJob.prefs(c).getAll().entrySet()) {
                String k = e.getKey();
                Object v = e.getValue();
                if (!keep(k) || v == null) continue;
                String t = v instanceof Boolean ? "b" : v instanceof Integer ? "i" : v instanceof Long ? "l" : v instanceof Float ? "f" : v instanceof Set ? "ss" : "s";
                Object val = v instanceof Set ? new JSONArray((Set<?>) v) : v;
                o.put(k, new JSONObject().put("t", t).put("v", val));
            }
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    static boolean restore(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            SharedPreferences.Editor ed = AlertJob.prefs(c).edit();
            Iterator<String> it = o.keys();
            while (it.hasNext()) {
                String k = it.next();
                JSONObject e = o.optJSONObject(k);
                if (e == null || !keep(k)) continue;
                switch (e.optString("t")) {
                    case "b": ed.putBoolean(k, e.optBoolean("v")); break;
                    case "i": ed.putInt(k, e.optInt("v")); break;
                    case "l": ed.putLong(k, e.optLong("v")); break;
                    case "f": ed.putFloat(k, (float) e.optDouble("v")); break;
                    case "ss": {
                        JSONArray a = e.optJSONArray("v");
                        Set<String> s = new HashSet<>();
                        for (int i = 0; a != null && i < a.length(); i++) s.add(a.optString(i));
                        ed.putStringSet(k, s);
                        break;
                    }
                    default: ed.putString(k, e.optString("v"));
                }
            }
            return ed.commit();
        } catch (Exception e) {
            return false;
        }
    }
}
