package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * 4.4: a heads-up in the afternoon or evening when NOAA SWPC's 3-hour Kp forecast for tonight reaches what your
 * latitude needs to see the northern lights (or one less, when a phone camera usually still catches them).
 * Once per night, checked at most every 3 hours.
 */
final class Aurora {
    static final int ID = 4815;
    static final String URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";

    private Aurora() {
    }

    static int need(double lat) {
        lat = Math.abs(lat);
        return lat >= 60 ? 3 : lat >= 55 ? 5 : lat >= 50 ? 6 : lat >= 45 ? 7 : lat >= 40 ? 8 : 9;
    }

    static void check(Context c) {
        SharedPreferences p = AlertJob.prefs(c);
        if (!p.getBoolean("auroraOn", true)) return;
        Calendar k = Calendar.getInstance();
        int hour = k.get(Calendar.HOUR_OF_DAY);
        if (hour < 14) return;
        long now = System.currentTimeMillis();
        if (now - p.getLong("auAt", 0) < 3 * 3_600_000L) return;
        try {
            JSONObject loc = Loc.fresh(c);
            if (loc == null) return;
            p.edit().putLong("auAt", now).apply();
            Http.Result r = Http.get(URL);
            if (r.code != 200) return;
            JSONArray a = new JSONArray(r.body);
            Calendar s = Calendar.getInstance();
            s.set(Calendar.HOUR_OF_DAY, 18);
            s.set(Calendar.MINUTE, 0);
            s.set(Calendar.SECOND, 0);
            s.set(Calendar.MILLISECOND, 0);
            long t0 = s.getTimeInMillis(), t1 = t0 + 12 * 3_600_000L;
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            double best = -1;
            long at = 0;
            for (int i = 0; i < a.length(); i++) {
                Object o = a.get(i);
                String tag;
                double kp;
                if (o instanceof JSONArray) {
                    JSONArray x = (JSONArray) o;
                    tag = x.optString(0);
                    kp = x.optDouble(1, -1);
                } else if (o instanceof JSONObject) {
                    JSONObject x = (JSONObject) o;
                    tag = x.optString("time_tag");
                    kp = x.optDouble("kp", -1);
                } else continue;
                if (tag.length() < 19 || kp < 0) continue;
                long t = f.parse(tag.substring(0, 19).replace(' ', 'T')).getTime();
                if (t + 3 * 3_600_000L <= t0 || t >= t1) continue;
                if (kp > best) {
                    best = kp;
                    at = t;
                }
            }
            int need = need(loc.getDouble("lat"));
            if (best < need - 1) return;
            String night = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t0));
            if (!Hazards.firstTime(c, "heads", "aurora:" + night)) return;
            boolean eye = best >= need;
            Hazards.notify(c, ID, eye ? "Aurora possible tonight" : "Aurora may show on camera tonight",
                    String.format(Locale.US, "NOAA expects Kp %.1f around %s. Look low in the north after dark, away from city lights.", best, Hazards.hm(Math.max(at, t0)))
                            + (eye ? "" : " A phone camera in night mode often catches it before your eyes do."), "more", 0xFF7CF0B0);
        } catch (Exception ignored) {
        }
    }
}
