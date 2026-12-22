package com.blake.metroidweather;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Daily morning briefing: a notification with today's NWS forecast for the home location. */
public class MorningReceiver extends BroadcastReceiver {
    static final int REQ = 4400;

    static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, REQ, new Intent(c, MorningReceiver.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        int minutes = AlertJob.prefs(c).getInt("morning", -1);
        if (minutes < 0) return;
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, minutes / 60);
        cal.set(Calendar.MINUTE, minutes % 60);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 60_000L) cal.add(Calendar.DAY_OF_YEAR, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), pi);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult result = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                post(app);
            } catch (Exception e) {
                Notifier.briefing(app, "Morning briefing",
                        "Couldn't reach NWS just now. Tap to open today's briefing.",
                        "Couldn't reach NWS just now. Tap to open today's briefing.");
            } finally {
                try {
                    schedule(app);
                } catch (Exception ignored) {
                }
                result.finish();
            }
        }).start();
    }

    private static String pop(JSONObject p) {
        JSONObject o = p.optJSONObject("probabilityOfPrecipitation");
        int v = o != null ? o.optInt("value", 0) : 0;
        return v > 0 ? " (rain " + v + "%)" : "";
    }

    private static String line(Context c, JSONObject p) {
        return p.optString("name") + ": " + p.optString("shortForecast") + ", "
                + (p.optBoolean("isDaytime") ? "high " : "low ") + Notifier.temp(c, p.optInt("temperature")) + pop(p);
    }

    static void post(Context c) throws Exception {
        SharedPreferences prefs = AlertJob.prefs(c);
        JSONObject loc = Loc.fresh(c);
        if (loc == null) return;
        String fc = loc.optString("fc", "");
        if (fc.isEmpty()) {
            Http.Result pt = Http.get(String.format(java.util.Locale.US, "https://api.weather.gov/points/%.4f,%.4f", loc.getDouble("lat"), loc.getDouble("lon")), 6000, 7000);
            if (pt.code != 200) throw new IllegalStateException("HTTP " + pt.code);
            fc = new JSONObject(pt.body).getJSONObject("properties").optString("forecast", "");
        }
        String name = Loc.gps(c) ? loc.optString("name", "your location") : loc.optString("name", "your location");
        Http.Result r = Http.get(fc, 6000, 7000);
        if (r.code != 200) throw new IllegalStateException("HTTP " + r.code);
        JSONArray ps = new JSONObject(r.body).getJSONObject("properties").getJSONArray("periods");
        JSONObject a = ps.getJSONObject(0);
        StringBuilder text = new StringBuilder(line(c, a));
        if (ps.length() > 1) text.append(". ").append(line(c, ps.getJSONObject(1)));
        text.append('.');
        String events = prefs.getString("metroEvents", "");
        if (!events.isEmpty()) text.append("\nActive here: ").append(events.replace("\n", ", ")).append('.');
        String big = text + "\n\n" + a.optString("detailedForecast");
        Notifier.briefing(c, "Morning briefing · " + name, text.toString(), big);
    }
}
