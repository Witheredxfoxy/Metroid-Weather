package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * "Rain in about 20 minutes": runs the radar nowcast with each background check (and every few
 * minutes in Storm mode) and notifies once when rain is 5 to 45 minutes away.
 */
final class RainAlert {
    static final int NOTE_ID = 4600;

    private RainAlert() {
    }

    static boolean on(Context c) {
        return AlertJob.prefs(c).getBoolean("rainAlerts", true);
    }

    /** Network: background threads only. minGapMin: skip if a nowcast ran more recently than this. */
    static JSONObject run(Context c, int minGapMin) {
        SharedPreferences p = AlertJob.prefs(c);
        long now = System.currentTimeMillis();
        try {
            if (now - p.getLong("ncAt", 0) < minGapMin * 60_000L) return new JSONObject(p.getString("nowcast", "{}"));
            // In the background, only when someone will see it: rain alerts on, or the large widget on a home screen.
            if (minGapMin >= 5 && !on(c) && !MetroidWidgetLarge.installed(c)) return null;
            JSONObject loc = Loc.fresh(c);
            if (loc == null) return null;
            JSONObject r = Nowcast.run(loc.getDouble("lat"), loc.getDouble("lon"));
            r.put("loc", String.format(java.util.Locale.US, "%.2f,%.2f", loc.getDouble("lat"), loc.getDouble("lon"))).put("checked", now);
            boolean was = p.getBoolean("ncWet", false);
            int s0 = r.getInt("now"), start = r.getInt("start");
            p.edit().putString("nowcast", r.toString()).putLong("ncAt", now).putBoolean("ncWet", s0 > 0).apply();
            if (on(c) && s0 == 0 && !was && start >= 5 && start <= 45 && now - p.getLong("ncNote", 0) > 90 * 60_000L && !Notifier.snoozed(c)) {
                p.edit().putLong("ncNote", now).apply();
                notifyRain(c, r, start);
            }
            return r;
        } catch (Exception e) {
            return null;
        }
    }

    static void notifyRain(Context c, JSONObject r, int start) {
        int peak = 1;
        for (int k = start / 5; k <= Math.min(12, start / 5 + 6); k++) peak = Math.max(peak, r.optJSONArray("series").optInt(k, 0));
        int t = WxNow.tempF(c);
        boolean cold = t != Integer.MIN_VALUE && t <= 33;
        String kind = cold ? "snow or sleet" : peak >= 3 ? "rain and storms" : "rain";
        String word = peak >= 4 ? "Intense" : Nowcast.WORDS[peak];
        SimpleDateFormat f = Notifier.hm(c);
        String when = f.format(new Date(System.currentTimeMillis() + start * 60_000L));
        int end = -1;
        for (int k = start / 5 + 1; k <= 12; k++) if (r.optJSONArray("series").optInt(k, 0) == 0) { end = k * 5; break; }
        String from = r.optBoolean("conf") && r.optInt("mph") >= 3 ? " from the " + Nowcast.cardinal(r.optInt("dir") + 180) : "";
        String title = word + " " + kind + " in about " + start + " min";
        String text = "Moving in" + from + " around " + when + "."
                + (end > 0 ? " Should last about " + (end - start) + " min." : " Likely lasting past the next hour.")
                + " From NOAA radar; an estimate.";
        Notifier.rain(c, title, text);
    }
}
