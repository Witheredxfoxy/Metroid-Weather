package com.blake.metroidweather;

import android.content.Context;

import org.json.JSONObject;

/**
 * The app's one location: either the phone's current location (GPS mode, "follow" on) or
 * the city or ZIP the person picked. Alerts, the forecast, the countdown, hail, wind,
 * lightning and SPC heads-ups all use only this spot.
 */
final class Loc {
    private Loc() {
    }

    /** True when the location is the phone's own (Current location); false for a picked city or ZIP. */
    static boolean gps(Context c) {
        return Where.enabled(c);
    }

    /** The picked city or ZIP: {lat, lon, name, same, fc}. */
    static JSONObject place(Context c) {
        try {
            String s = AlertJob.prefs(c).getString("place", null);
            JSONObject o = s == null ? null : new JSONObject(s);
            return o != null && o.has("lat") && o.has("lon") ? o : null;
        } catch (Exception e) {
            return null;
        }
    }

    static void setPlace(Context c, String json) {
        AlertJob.prefs(c).edit().putString("place", json).apply();
    }

    /** The active location as saved (no network). */
    static JSONObject active(Context c) {
        return gps(c) ? Where.usable(c) : place(c);
    }

    /** The active location, first refreshing the phone's fix in GPS mode. Background threads only. */
    static JSONObject fresh(Context c) {
        return gps(c) ? Where.refresh(c) : place(c);
    }

    /** "you (near Yukon)" in GPS mode, or the picked place's name. */
    static String label(Context c, JSONObject loc) {
        if (loc == null) return "";
        if (gps(c)) return Where.label(loc);
        String n = loc.optString("name", "");
        return n.isEmpty() ? "your location" : n;
    }
}
