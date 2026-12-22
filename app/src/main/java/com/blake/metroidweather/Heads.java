package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Forecast heads-ups the user sets in Settings: a freeze tonight, strong gusts, dangerous heat and a big
 * temperature swing. Runs after each background check from the NWS forecast WxNow already keeps
 * (48 hourly periods plus the gusts named in the 7-day text). Each event notifies once, at a sensible
 * time of day, and goes silent during snooze or quiet hours like the other heads-ups.
 */
final class Heads {
    static final int FREEZE_ID = 4810, GUST_ID = 4811, HEAT_ID = 4812, SWING_ID = 4813;
    private static final int AMBER = 0xFFFFB020;

    private Heads() {
    }

    static void check(Context c) {
        SharedPreferences p = AlertJob.prefs(c);
        JSONObject w = WxNow.cached(c);
        JSONArray hx = w.optJSONArray("hx");
        long now = System.currentTimeMillis();
        if (hx == null || hx.length() < 6 || now - w.optLong("fhAt", 0) > 8 * 3_600_000L) return;
        Calendar k = Calendar.getInstance();
        int hour = k.get(Calendar.HOUR_OF_DAY);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));
        try {
            if (p.getBoolean("frzOn", true) && hour >= 12 && hour <= 21) freeze(c, hx, now, p.getInt("frzMin", 32), today);
            if (p.getBoolean("gustOn", true) && hour >= 6 && hour <= 21) gusts(c, w.optJSONArray("gusts"), now, p.getInt("gustMin", 45));
            if (p.getBoolean("heatOn", true) && hour >= 6 && hour <= 15) heat(c, hx, now, p.getInt("heatMin", 105), today);
            if (p.getBoolean("swingOn", false) && hour >= 6 && hour <= 21) swing(c, hx, now, p.getInt("swingMin", 20), today);
        } catch (Exception ignored) {
        }
    }

    /** Coldest hour between now and 11 AM tomorrow at or below the threshold. */
    static void freeze(Context c, JSONArray hx, long now, int min, String today) throws Exception {
        Calendar end = Calendar.getInstance();
        end.add(Calendar.DAY_OF_YEAR, 1);
        end.set(Calendar.HOUR_OF_DAY, 11);
        end.set(Calendar.MINUTE, 0);
        JSONObject lo = null;
        for (int i = 0; i < hx.length(); i++) {
            JSONObject h = hx.getJSONObject(i);
            if (h.getLong("t") > end.getTimeInMillis()) break;
            if (lo == null || h.getInt("T") < lo.getInt("T")) lo = h;
        }
        if (lo == null || lo.getInt("T") > min || !Hazards.firstTime(c, "heads", "frz:" + today)) return;
        Hazards.notify(c, FREEZE_ID, "Freeze tonight: low " + Notifier.temp(c, lo.getInt("T")),
                "Coldest around " + Hazards.hm(lo.getLong("t")) + ". Bring pets in, cover plants and protect outdoor faucets.", "weather", AMBER);
    }

    /** NWS 7-day periods in the next 24 hours that name gusts at or above the threshold. */
    static void gusts(Context c, JSONArray g, long now, int min) throws Exception {
        if (g == null) return;
        for (int i = 0; i < g.length(); i++) {
            JSONObject x = g.getJSONObject(i);
            long t = x.getLong("t");
            if (t > now + 24 * 3_600_000L || t < now - 12 * 3_600_000L || x.getInt("g") < min) continue;
            String key = "gust:" + new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t)) + ":" + x.optString("n");
            if (!Hazards.firstTime(c, "heads", key)) continue;
            Hazards.notify(c, GUST_ID, "Strong gusts " + x.optString("n").toLowerCase(Locale.US) + ": up to " + Notifier.speed(c, x.getInt("g")),
                    "From the NWS forecast. Secure trash bins, decorations and trampolines, and take care with high-profile vehicles.", "weather", AMBER);
            return;
        }
    }

    /** Highest heat index in the next 24 hours from temperature and humidity. */
    static void heat(Context c, JSONArray hx, long now, int min, String today) throws Exception {
        double best = -999;
        long at = 0;
        for (int i = 0; i < hx.length(); i++) {
            JSONObject h = hx.getJSONObject(i);
            if (h.getLong("t") > now + 24 * 3_600_000L) break;
            int rh = h.optInt("rh", -1);
            if (rh < 0) continue;
            double hi = heatIndex(h.getInt("T"), rh);
            if (hi > best) {
                best = hi;
                at = h.getLong("t");
            }
        }
        if (best < min || !Hazards.firstTime(c, "heads", "heat:" + today)) return;
        Hazards.notify(c, HEAT_ID, "Dangerous heat: feels like " + Notifier.temp(c, (int) Math.round(best)),
                "Peaks around " + Hazards.hm(at) + ". Drink water, take breaks in the shade or AC, and never leave people or pets in a car.", "weather", AMBER);
    }

    /** A rise or drop of at least the threshold within 24 hours of the first forecast hour. */
    static void swing(Context c, JSONArray hx, long now, int min, String today) throws Exception {
        JSONObject first = hx.getJSONObject(0), hi = first, lo = first;
        for (int i = 1; i < hx.length(); i++) {
            JSONObject h = hx.getJSONObject(i);
            if (h.getLong("t") > now + 24 * 3_600_000L) break;
            if (h.getInt("T") > hi.getInt("T")) hi = h;
            if (h.getInt("T") < lo.getInt("T")) lo = h;
        }
        int t0 = first.getInt("T"), drop = t0 - lo.getInt("T"), rise = hi.getInt("T") - t0;
        boolean down = drop >= rise;
        int d = Math.max(drop, rise);
        if (d < min || !Hazards.firstTime(c, "heads", "swing:" + today + (down ? ":d" : ":u"))) return;
        JSONObject to = down ? lo : hi;
        String deg = "C".equals(AlertJob.prefs(c).getString("uT", "F")) ? Math.round(d * 5 / 9.0) + "°" : d + "°";
        Hazards.notify(c, SWING_ID, (down ? "Temperatures drop " : "Temperatures jump ") + deg + " by " + Hazards.hm(to.getLong("t")),
                "From " + Notifier.temp(c, t0) + " to " + Notifier.temp(c, to.getInt("T")) + (down ? ". Grab a warmer layer before you head out." : ". Dress lighter later on."), "weather", AMBER);
    }

    /** NWS heat index (Rothfusz regression with the usual adjustments), °F. */
    static double heatIndex(double t, double rh) {
        double s = 0.5 * (t + 61.0 + (t - 68.0) * 1.2 + rh * 0.094);
        if ((s + t) / 2 < 80) return s;
        double h = -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t - 0.05481717 * rh * rh
                + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
        if (rh < 13 && t >= 80 && t <= 112) h -= (13 - rh) / 4 * Math.sqrt((17 - Math.abs(t - 95)) / 17);
        else if (rh > 85 && t >= 80 && t <= 87) h += (rh - 85) / 10 * (87 - t) / 5;
        return h;
    }
}
