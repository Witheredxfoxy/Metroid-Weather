package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;

/**
 * Days when a tornado or severe thunderstorm warning covered the location, recorded by the
 * background alert check so the Storm Forecast can check its forecasts against them later
 * (even for days the app was never opened). Kept for 60 days.
 */
final class StormDays {
    private StormDays() {
    }

    static void mark(Context c, String event) {
        String code = event.contains("Tornado") ? "TO" : "SV";
        SharedPreferences pr = AlertJob.prefs(c);
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        try {
            JSONObject o = new JSONObject(pr.getString("stormDays", "{}"));
            String had = o.optString(day, "");
            if (had.contains(code)) return;
            o.put(day, had + code);
            String cut = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(System.currentTimeMillis() - 60L * 86_400_000L));
            for (Iterator<String> it = o.keys(); it.hasNext(); ) if (it.next().compareTo(cut) < 0) it.remove();
            pr.edit().putString("stormDays", o.toString()).apply();
        } catch (Exception e) {
            pr.edit().putString("stormDays", "{}").apply();
        }
    }

    static String json(Context c) {
        return AlertJob.prefs(c).getString("stormDays", "{}");
    }

    static boolean counts(String event) {
        return event.contains("Tornado Warning") || event.contains("Tornado Emergency") || event.contains("Severe Thunderstorm Warning");
    }
}
