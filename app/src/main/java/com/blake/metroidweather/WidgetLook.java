package com.blake.metroidweather;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * The widgets' colors, the same ones the app uses. The app sends its light or dark setting, each theme's colors and the dates
 * they change (lookPal in app.js), so a widget moves to the next season or holiday on time even if the app isn't opened.
 */
final class WidgetLook {
    /** Until the app has sent its colors: the Classic theme in dark. */
    int bg = 0xFF0C1B22, hero = 0xFF173D4F, line = 0xFF264859, track = 0xFF1C4152, mute = 0xFFA3B1BB, ink = 0xFFEEF3F6, cy = 0xFF5CC9EA;
    int rain = 0xFF5EC8FF, alert = 0xFFFFC58A, bad = 0xFFFF8080;
    int[] ribbon = {};
    boolean light, hc;
    String key = "classic";

    static WidgetLook of(Context c, long now) {
        return of(WidgetFx.look(c), night(c), now);
    }

    /** The phone's own dark mode, for people whose app follows it. */
    static boolean night(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    static WidgetLook of(JSONObject look, boolean night, long now) {
        WidgetLook w = new WidgetLook();
        String th = look.optString("th", "dark");
        if (look.optBoolean("hc", false) || "hc".equals(th)) {
            w.hc = true;
            w.key = "hc";
            w.bg = w.hero = 0xFF000000;
            w.line = 0xFFBFBFBF;
            w.track = 0xFF3A3A3A;
            w.mute = 0xFFE2E2E2;
            w.ink = 0xFFFFFFFF;
            w.cy = 0xFF5FF4FF;
            return w;
        }
        w.light = "light".equals(th) || ("system".equals(th) && !night);
        JSONObject pal = look.optJSONObject("pal");
        String k = theme(look, now);
        JSONObject p = pal == null || k == null ? null : pal.optJSONObject(k);
        JSONArray v = p == null ? null : p.optJSONArray(w.light ? "l" : "d");
        if (v == null || v.length() < 7) {
            w.light = false;
            return w;
        }
        try {
            int[] x = new int[7];
            for (int i = 0; i < 7; i++) x[i] = Color.parseColor(v.getString(i));
            JSONArray r = p.optJSONArray("r");
            int[] rb = new int[r == null ? 0 : r.length()];
            for (int i = 0; i < rb.length; i++) rb[i] = Color.parseColor(r.getString(i));
            w.bg = x[0];
            w.hero = x[1];
            w.line = x[2];
            w.track = x[3];
            w.mute = x[4];
            w.ink = x[5];
            w.cy = x[6];
            w.ribbon = rb;
            w.key = k + (w.light ? "-l" : "-d") + v;
        } catch (Exception e) {
            return new WidgetLook();
        }
        if (w.light) {
            w.rain = 0xFF175F92;
            w.alert = 0xFF8F4000;
            w.bad = 0xFFB01A1A;
        }
        return w;
    }

    /** The theme for this day where the forecast is for: the last change on or before it. */
    static String theme(JSONObject look, long now) {
        JSONArray cal = look.optJSONArray("cal");
        if (cal == null) return null;
        Calendar d = Calendar.getInstance(TimeZone.getTimeZone(look.optString("tz", TimeZone.getDefault().getID())));
        d.setTimeInMillis(now);
        int day = d.get(Calendar.YEAR) * 10_000 + (d.get(Calendar.MONTH) + 1) * 100 + d.get(Calendar.DAY_OF_MONTH);
        String k = null;
        for (int i = 0; i < cal.length(); i++) {
            JSONArray e = cal.optJSONArray(i);
            if (e != null && (k == null || e.optInt(0) <= day)) k = e.optString(1);
        }
        return k;
    }

    /** Temperature colors: blue when it's freezing, amber to red when it's hot. */
    int temp(int f) {
        if (!light) return WidgetUI.tempColor(f);
        return f <= 32 ? 0xFF2459A6 : f <= 85 ? ink : f <= 95 ? 0xFF8F4000 : 0xFFB01A1A;
    }
}
