package com.blake.metroidweather;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * One renderer for every home-screen widget size. Each widget picks its layout from its current size,
 * so resizing a widget changes what it shows:
 * 2 x 1 temperature, 4 x 1 strip, 2 x 2 card, 4 x 2 with an hourly chart, 4 x 3+ with rain, hours and days.
 */
final class WidgetUI {
    static final String REFRESH = "com.blake.metroidweather.WIDGET_REFRESH";
    static final Class<?>[] PROVIDERS = {MetroidWidget.class, MetroidWidgetLarge.class, MetroidWidgetMini.class, MetroidWidgetStrip.class};
    private static final String[] NAMES = {"Green", "Yellow", "Orange", "Red", "Omega"};
    private static final int[] PILLS = {R.drawable.pill_l0, R.drawable.pill_l1, R.drawable.pill_l2, R.drawable.pill_l3, R.drawable.pill_l4};
    private static final int[][] DAYS = {{R.id.g_d0n, R.id.g_d0i, R.id.g_d0t}, {R.id.g_d1n, R.id.g_d1i, R.id.g_d1t}, {R.id.g_d2n, R.id.g_d2i, R.id.g_d2t}, {R.id.g_d3n, R.id.g_d3i, R.id.g_d3t}, {R.id.g_d4n, R.id.g_d4i, R.id.g_d4t}};
    static final int[] RAINC = {0, 0xFF2FD47A, 0xFFFFD23F, 0xFFFF8A1F, 0xFFFF3B3B};

    private WidgetUI() {
    }

    /** Everything a widget shows, from the app's last snapshot and the background readings. */
    static final class Data {
        String loc = "Your location", sky = "", alerts = "", upd = "";
        int T = Integer.MIN_VALUE, feels = Integer.MIN_VALUE, wind = -1, wdir = -1, gust = -1, hi = Integer.MIN_VALUE, lo = Integer.MIN_VALUE, lv = 0;
        JSONArray hours = new JSONArray(), days = new JSONArray();
        long[] sun;
        boolean day = true, refreshing;
        JSONObject nc;
    }

    static Data load(Context c) {
        SharedPreferences p = AlertJob.prefs(c);
        Data d = new Data();
        JSONObject s, w = WxNow.cached(c);
        try {
            s = new JSONObject(p.getString("widget", "{}"));
        } catch (Exception e) {
            s = new JSONObject();
        }
        long at = s.optLong("at", 0), obsAt = w.optLong("obsAt", 0);
        boolean nativeNewer = obsAt >= at;
        d.loc = s.optString("loc", w.optString("place", d.loc));
        if (d.loc.isEmpty()) d.loc = "Your location";
        int tf = WxNow.tempF(c);
        if (nativeNewer && tf != Integer.MIN_VALUE) {
            d.T = tf;
            d.sky = w.optString("sky", "");
            d.feels = w.has("feels") ? w.optInt("feels") : Integer.MIN_VALUE;
            d.wind = w.optInt("wind", -1);
            d.wdir = w.optInt("wdir", -1);
            d.gust = w.optInt("gust", -1);
        } else if (s.has("Tf")) {
            d.T = s.optInt("Tf");
            d.sky = s.optString("sky", "");
            d.feels = s.has("feels") ? s.optInt("feels") : Integer.MIN_VALUE;
            d.wind = s.optInt("wind", -1);
            d.wdir = s.optInt("wdir", -1);
            d.gust = s.optInt("gust", -1);
        }
        long now = System.currentTimeMillis();
        JSONArray hs = w.optLong("fhAt", 0) >= at && w.optJSONArray("hours") != null ? w.optJSONArray("hours") : s.optJSONArray("hours");
        if (hs != null) for (int i = 0; i < hs.length(); i++) {
            JSONObject h = hs.optJSONObject(i);
            if (h != null && h.optLong("t") >= now - 3_600_000L + 60_000L) d.hours.put(h);
        }
        JSONArray ds = w.optLong("fcAt", 0) >= at && w.optJSONArray("days") != null ? w.optJSONArray("days") : s.optJSONArray("days");
        if (ds == null) ds = w.optJSONArray("days");
        if (ds != null) d.days = ds;
        JSONObject d0 = d.days.optJSONObject(0);
        if (d0 != null) {
            if (d0.has("hi")) d.hi = d0.optInt("hi");
            if (d0.has("lo")) d.lo = d0.optInt("lo");
        }
        d.lv = s.optInt("lv", 0);
        JSONArray a = s.optJSONArray("alerts");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; a != null && i < a.length(); i++) sb.append(i > 0 ? ", " : "").append(a.optString(i));
        d.alerts = sb.toString();
        long metroAt = p.getLong("metroAt", 0);
        if (metroAt > at) {
            d.alerts = p.getString("metroEvents", "").replace("\n", ", ");
            d.lv = metroAt - at > 3_600_000L ? p.getInt("metroLv", 0) : Math.max(d.lv, p.getInt("metroLv", 0));
        }
        d.lv = Math.max(0, Math.min(4, d.lv));
        long stamp = Math.max(Math.max(at, metroAt), obsAt);
        d.upd = stamp > 0 ? Notifier.hm(c).format(new Date(stamp)) : "";
        try {
            JSONObject loc = Loc.active(c);
            if (loc != null) {
                d.sun = Sun.next(loc.getDouble("lat"), loc.getDouble("lon"), now);
                if (d.sun != null) d.day = d.sun[1] < d.sun[0];
            }
        } catch (Exception ignored) {
        }
        try {
            d.nc = new JSONObject(p.getString("nowcast", "{}"));
        } catch (Exception e) {
            d.nc = new JSONObject();
        }
        d.refreshing = now - p.getLong("wRefresh", 0) < 60_000L;
        return d;
    }

    /** Weather icon from NWS words, as in the app. */
    static int icon(String sf, boolean day) {
        String s = sf == null ? "" : sf.toLowerCase(Locale.US);
        if (s.matches(".*(thunder|t-storm|tstm).*")) return R.drawable.ic_w_storm;
        if (s.matches(".*(snow|flurr|blizzard).*")) return R.drawable.ic_w_snow;
        if (s.matches(".*(sleet|freezing|ice pellet|wintry).*")) return R.drawable.ic_w_sleet;
        if (s.matches(".*(rain|shower|drizzle).*")) return R.drawable.ic_w_rain;
        if (s.matches(".*(fog|haze|smoke|mist|dust).*")) return R.drawable.ic_w_fog;
        if (s.matches(".*(partly|few clouds|scattered clouds|mostly sunny|mostly clear).*")) return day ? R.drawable.ic_w_pcday : R.drawable.ic_w_pcnight;
        if (s.matches(".*(cloudy|overcast|clouds).*")) return R.drawable.ic_w_cloud;
        if (s.matches(".*(windy|breezy|blustery).*")) return R.drawable.ic_w_wind;
        return day ? R.drawable.ic_w_sun : R.drawable.ic_w_moon;
    }

    /** The same icon in darker shades for a light widget. */
    static int forLight(int res) {
        return res == R.drawable.ic_w_storm ? R.drawable.ic_wl_storm : res == R.drawable.ic_w_snow ? R.drawable.ic_wl_snow : res == R.drawable.ic_w_sleet ? R.drawable.ic_wl_sleet
                : res == R.drawable.ic_w_rain ? R.drawable.ic_wl_rain : res == R.drawable.ic_w_fog ? R.drawable.ic_wl_fog : res == R.drawable.ic_w_pcday ? R.drawable.ic_wl_pcday
                : res == R.drawable.ic_w_pcnight ? R.drawable.ic_wl_pcnight : res == R.drawable.ic_w_cloud ? R.drawable.ic_wl_cloud : res == R.drawable.ic_w_wind ? R.drawable.ic_wl_wind
                : res == R.drawable.ic_w_sun ? R.drawable.ic_wl_sun : R.drawable.ic_wl_moon;
    }

    static int tempColor(int f) {
        if (f <= 20) return 0xFF8FC8FF;
        if (f <= 32) return 0xFFB5DCFF;
        if (f <= 50) return 0xFFC9EEFF;
        if (f <= 70) return 0xFFD8F2FB;
        if (f <= 85) return 0xFFFFD27A;
        if (f <= 95) return 0xFFFF9A3C;
        return 0xFFFF5A5A;
    }

    static String deg(Context c, int f) {
        return f == Integer.MIN_VALUE ? "--°" : Notifier.temp(c, f).replace("°C", "°");
    }

    /** "Rain in about 20 min" from the radar nowcast, else the next likely rain from the hourly forecast. */
    static String rainText(Data d, boolean shortForm) {
        long now = System.currentTimeMillis();
        JSONObject r = d.nc;
        if (r != null && r.has("series") && now - r.optLong("checked", 0) <= 40 * 60_000L) {
            int age = (int) ((now - r.optLong("checked")) / 60_000L), s0 = r.optInt("now"), st = r.optInt("start", -1), end = r.optInt("end", -1);
            String kind = d.T != Integer.MIN_VALUE && d.T <= 33 ? "snow" : "rain";
            if (s0 > 0 && age < 10) return Nowcast.WORDS[Math.min(4, s0)] + " " + kind + " now" + (end > 0 ? ", ending in ~" + Math.max(5, end - age) + " min" : "");
            if (st > 0 && st - age > 0) return Nowcast.WORDS[Math.min(4, Math.max(1, r.optInt("peak")))] + " " + kind + " in ~" + (st - age) + " min";
        }
        for (int i = 0; i < d.hours.length() && i < 12; i++) {
            JSONObject h = d.hours.optJSONObject(i);
            if (h != null && h.optInt("pop") >= 40) {
                SimpleDateFormat f = new SimpleDateFormat(Notifier.H24 ? "H:00" : "h a", Locale.US);
                return (i == 0 ? "Rain likely now" : "Rain likely around " + f.format(new Date(h.optLong("t")))) + " (" + h.optInt("pop") + "%)";
            }
        }
        return shortForm ? "No rain soon" : "No rain in the next 12 hours";
    }

    /** Redraw just these widgets of one provider (the system's own widget updates). */
    static void updateIds(Context c, AppWidgetManager m, int[] ids, Class<?> k) {
        if (m == null || ids == null || ids.length == 0) return;
        Data d = load(c);
        for (int id : ids) update(c, m, id, k, d);
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        Data d = null;
        for (Class<?> k : PROVIDERS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
            if (ids == null) continue;
            for (int id : ids) {
                if (d == null) d = load(c);
                update(c, m, id, k, d);
            }
        }
        if (d != null) AlertJob.prefs(c).edit().putLong("widgetAt", System.currentTimeMillis()).apply();
    }

    static void update(Context c, AppWidgetManager m, int id, Class<?> k, Data d) {
        int[] def = k == MetroidWidgetMini.class ? new int[]{110, 110} : k == MetroidWidgetStrip.class ? new int[]{250, 60} : k == MetroidWidgetLarge.class ? new int[]{250, 250} : new int[]{250, 120};
        int w = def[0], h = def[1];
        try {
            Bundle o = m.getAppWidgetOptions(id);
            if (o != null && o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) > 0) {
                w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
                h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h);
            }
        } catch (Exception ignored) {
        }
        try {
            m.updateAppWidget(id, build(c, d == null ? load(c) : d, w, h));
        } catch (Exception e) {
            MetroidApp.record(c, "widget", e);
        }
    }

    static int layoutFor(int w, int h) {
        if (h < 90) return w < 170 ? R.layout.wg_xs : R.layout.wg_wide;
        if (w < 170) return R.layout.wg_small;
        if (h < 190) return R.layout.wg_medium;
        return R.layout.wg_large;
    }

    /** Each layout's own padding (dp), before room is made for a garland. */
    static int padFor(int layout) {
        return layout == R.layout.wg_xs ? 8 : layout == R.layout.wg_wide ? 10 : layout == R.layout.wg_small ? 11 : 12;
    }

    static RemoteViews build(Context c, Data d, int wDp, int hDp) {
        int layout = layoutFor(wDp, hDp);
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        float dp = c.getResources().getDisplayMetrics().density;
        // The app's color theme, reactive weather and seasonal decorations, as still pictures (no animation on the home screen).
        WidgetLook lk = WidgetLook.of(c, System.currentTimeMillis());
        int pad = Math.round(padFor(layout) * dp), top = pad;
        WidgetFx.Scene fx = null;
        try {
            fx = WidgetFx.scene(c, d, System.currentTimeMillis());
        } catch (Exception e) {
            MetroidApp.record(c, "widget theme", e);
        }
        try {
            if (lk.hc) v.setImageViewResource(R.id.g_bg, R.drawable.widget_bg_hc);
            else v.setImageViewBitmap(R.id.g_bg, WidgetFx.background(fx, lk, hDp >= 70 && WidgetFx.decoKind(fx) != null, wDp, hDp, dp));
        } catch (Exception e) {
            MetroidApp.record(c, "widget theme", e);
            lk = new WidgetLook();
            v.setImageViewResource(R.id.g_bg, R.drawable.widget_bg2);
        }
        String kind = hDp >= 70 ? WidgetFx.decoKind(fx) : null;
        if (kind != null) {
            try {
                v.setImageViewBitmap(R.id.g_deco, WidgetFx.garland(kind, lk.light, wDp, hDp, dp));
                v.setViewVisibility(R.id.g_deco, View.VISIBLE);
                top = pad + Math.round((hDp < 90 ? 4 : 7) * dp);
            } catch (Exception e) {
                MetroidApp.record(c, "widget decorations", e);
                v.setViewVisibility(R.id.g_deco, View.GONE);
            }
        } else {
            v.setViewVisibility(R.id.g_deco, View.GONE);
        }
        v.setViewPadding(R.id.g_box, pad, top, pad, pad);
        String sky = d.sky.isEmpty() && d.hours.length() > 0 ? d.hours.optJSONObject(0).optString("sf") : d.sky;
        int ic = icon(sky, d.day);
        v.setImageViewResource(R.id.g_icon, lk.light ? forLight(ic) : ic);
        v.setTextViewText(R.id.g_temp, deg(c, d.T));
        v.setTextColor(R.id.g_temp, d.T == Integer.MIN_VALUE ? lk.ink : lk.temp(d.T));
        v.setTextViewText(R.id.g_sky, sky.isEmpty() ? "Open the app to load" : sky);
        String hl = (d.hi != Integer.MIN_VALUE ? "H " + deg(c, d.hi) : "") + (d.hi != Integer.MIN_VALUE && d.lo != Integer.MIN_VALUE ? " · " : "") + (d.lo != Integer.MIN_VALUE ? "L " + deg(c, d.lo) : "");
        v.setTextViewText(R.id.g_hl, layout == R.layout.wg_xs ? (d.hi != Integer.MIN_VALUE ? deg(c, d.hi) : "") + (d.lo != Integer.MIN_VALUE ? " / " + deg(c, d.lo) : "") : hl);
        StringBuilder sub = new StringBuilder();
        if (d.feels != Integer.MIN_VALUE && d.T != Integer.MIN_VALUE && Math.abs(d.feels - d.T) >= 3) sub.append("Feels ").append(deg(c, d.feels));
        if (d.wind >= 0) sub.append(sub.length() > 0 ? " · " : "").append(d.wind < 2 ? "Calm" : "Wind " + (d.wdir >= 0 ? Nowcast.cardinal(d.wdir) + " " : "") + Notifier.speed(c, d.wind));
        v.setTextViewText(R.id.g_sub, sub.length() > 0 ? sub.toString() : hl);
        if (sub.length() == 0 && (layout == R.layout.wg_medium || layout == R.layout.wg_large)) v.setViewVisibility(R.id.g_hl, View.GONE);
        v.setTextViewText(R.id.g_loc, d.loc);
        v.setTextViewText(R.id.g_upd, d.refreshing ? "Updating…" : d.upd);
        v.setTextViewText(R.id.g_rain, rainText(d, layout == R.layout.wg_xs || layout == R.layout.wg_small));
        v.setTextViewText(R.id.g_alert, d.alerts.isEmpty() ? (layout == R.layout.wg_small ? "" : "No alerts") : d.alerts);
        v.setTextColor(R.id.g_alert, d.alerts.isEmpty() ? lk.mute : d.lv >= 3 ? lk.bad : lk.alert);
        v.setTextViewText(R.id.g_pill, NAMES[d.lv]);
        v.setInt(R.id.g_pill, "setBackgroundResource", PILLS[d.lv]);
        v.setTextColor(R.id.g_pill, d.lv >= 3 ? 0xFFFFFFFF : 0xFF04110A);
        v.setTextColor(R.id.g_loc, lk.cy);
        v.setTextColor(R.id.g_sky, lk.ink);
        for (int id : new int[]{R.id.g_upd, R.id.g_sub, R.id.g_hl, R.id.g_sun}) v.setTextColor(id, lk.mute);
        v.setTextColor(R.id.g_rain, lk.rain);
        v.setInt(R.id.g_refresh, "setColorFilter", lk.cy);
        if (d.sun != null) {
            SimpleDateFormat f = Notifier.hm(c);
            v.setTextViewText(R.id.g_sun, (d.day ? "Sunset " + f.format(new Date(d.sun[1])) : "Sunrise " + f.format(new Date(d.sun[0]))));
        }
        // Taps: the widget opens the Briefing; parts open Predict, Radar or Alerts; the arrow refreshes.
        v.setOnClickPendingIntent(R.id.g_root, Notifier.openApp(c, "weather", 20));
        v.setOnClickPendingIntent(R.id.g_pill, Notifier.openApp(c, "alerts", 23));
        v.setOnClickPendingIntent(R.id.g_alert, Notifier.openApp(c, "alerts", 23));
        v.setOnClickPendingIntent(R.id.g_rain, Notifier.openApp(c, "radar", 22));
        v.setOnClickPendingIntent(R.id.g_refresh, PendingIntent.getBroadcast(c, 24, new Intent(c, WidgetActions.class).setAction(REFRESH), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        if (layout == R.layout.wg_medium || layout == R.layout.wg_large) {
            int wPx = Math.max(100, Math.round((wDp - 24) * dp));
            // Height left for the chart after the other rows (dp); the large layout drops the chart first, then the days.
            int hh = layout == R.layout.wg_large ? Math.min(84, hDp - 212) : Math.max(30, Math.min(72, hDp - 116));
            int n = wDp >= 300 ? 12 : wDp >= 230 ? 8 : 6;
            if (d.hours.length() >= 2 && hh >= 30) {
                v.setImageViewBitmap(R.id.g_hours, hours(c, d, lk, wPx, Math.round(hh * dp), n, dp));
                v.setViewVisibility(R.id.g_hours, View.VISIBLE);
            } else v.setViewVisibility(R.id.g_hours, View.GONE);
            v.setOnClickPendingIntent(R.id.g_hours, Notifier.openApp(c, "euro", 21));
        }
        if (layout == R.layout.wg_large) {
            JSONArray s = d.nc == null ? null : d.nc.optJSONArray("series");
            boolean fresh = s != null && System.currentTimeMillis() - d.nc.optLong("checked", 0) <= 40 * 60_000L;
            if (fresh) v.setImageViewBitmap(R.id.g_rainbar, rainBar(d.nc, lk, Math.max(100, Math.round((wDp - 36) * dp)), Math.round(8 * dp), dp));
            v.setViewVisibility(R.id.g_rainbar, fresh ? View.VISIBLE : View.GONE);
            v.setOnClickPendingIntent(R.id.g_rainbox, Notifier.openApp(c, "radar", 22));
            int k = 0;
            for (int i = 0; i < d.days.length() && k < 5; i++) {
                JSONObject x = d.days.optJSONObject(i);
                if (x == null || "Today".equals(x.optString("n")) || "Tonight".equals(x.optString("n"))) continue;
                v.setTextViewText(DAYS[k][0], x.optString("n"));
                int di = icon(x.optString("sf"), true);
                v.setImageViewResource(DAYS[k][1], lk.light ? forLight(di) : di);
                v.setTextColor(DAYS[k][0], lk.cy);
                v.setTextColor(DAYS[k][2], lk.ink);
                v.setTextViewText(DAYS[k][2], (x.has("hi") ? deg(c, x.optInt("hi")) : "") + (x.has("lo") ? " " + deg(c, x.optInt("lo")) : ""));
                k++;
            }
            for (; k < 5; k++) for (int j = 0; j < 3; j++) v.setViewVisibility(DAYS[k][j], View.INVISIBLE);
            if (hDp < 190) v.setViewVisibility(R.id.g_days, View.GONE);
            v.setOnClickPendingIntent(R.id.g_days, Notifier.openApp(c, "weather", 20));
        }
        return v;
    }

    /** Next hours: temperature line with values, precipitation chance as blue bars, time labels. */
    static Bitmap hours(Context c, Data d, WidgetLook lk, int w, int h, int n, float dp) {
        Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        n = Math.min(n, d.hours.length());
        int[] T = new int[n], pop = new int[n];
        long[] t = new long[n];
        int mn = Integer.MAX_VALUE, mx = Integer.MIN_VALUE;
        for (int i = 0; i < n; i++) {
            JSONObject x = d.hours.optJSONObject(i);
            T[i] = x.optInt("T");
            pop[i] = x.optInt("pop");
            t[i] = x.optLong("t");
            mn = Math.min(mn, T[i]);
            mx = Math.max(mx, T[i]);
        }
        float col = w / (float) n, labelTop = 12 * dp, bottom = h - 13 * dp, top = labelTop + 4 * dp, span = bottom - top;
        boolean wet = false;
        for (int i = 0; i < n; i++) wet |= pop[i] >= 10;
        boolean tall = h >= 50 * dp && wet;
        // On a tall chart the temperature line keeps to the top half and the rain bars to the bottom, so they don't collide.
        float ph = tall ? span * 0.5f : Math.max(4 * dp, span - 3 * dp), barMax = tall ? span * 0.42f : span;
        Paint bar = new Paint(Paint.ANTI_ALIAS_FLAG);
        Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setTextAlign(Paint.Align.CENTER);
        txt.setTextSize(10 * dp);
        SimpleDateFormat f = new SimpleDateFormat(Notifier.H24 ? "HH" : "ha", Locale.US);
        float[] xs = new float[n], ys = new float[n];
        for (int i = 0; i < n; i++) {
            xs[i] = col * (i + 0.5f);
            ys[i] = mx == mn ? top + ph / 2 : top + (mx - T[i]) / (float) (mx - mn) * ph;
            if (pop[i] >= 10) {
                float bh = Math.max(2 * dp, pop[i] / 100f * barMax);
                bar.setColor((pop[i] >= 50 ? 0x99000000 : 0x5C000000) | (lk.light ? 0x5AAAE0 : 0x3FB6FF));
                cv.drawRoundRect(new RectF(xs[i] - col * 0.3f, bottom - bh, xs[i] + col * 0.3f, bottom), 2 * dp, 2 * dp, bar);
            }
            boolean every = col >= 30 * dp || i % 2 == 0;
            txt.setColor(lk.mute);
            txt.setTextSize(10 * dp);
            String lab = i == 0 && Math.abs(System.currentTimeMillis() - t[i]) < 3_600_000L ? "Now" : f.format(new Date(t[i])).toLowerCase(Locale.US);
            if (every) cv.drawText(lab, xs[i], h - 2 * dp, txt);
            if (pop[i] >= 30 && tall && (every || col >= 22 * dp)) {
                txt.setColor(lk.ink);
                txt.setTextSize(9 * dp);
                cv.drawText(pop[i] + "%", xs[i], bottom - 2 * dp, txt);
            }
        }
        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeWidth(2 * dp);
        line.setColor(lk.cy);
        Path path = new Path();
        for (int i = 0; i < n; i++) {
            if (i == 0) path.moveTo(xs[i], ys[i]);
            else path.lineTo(xs[i], ys[i]);
        }
        cv.drawPath(path, line);
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setTextSize(11 * dp);
        txt.setFakeBoldText(true);
        for (int i = 0; i < n; i++) {
            dot.setColor(lk.temp(T[i]));
            cv.drawCircle(xs[i], ys[i], 2.6f * dp, dot);
            txt.setColor(lk.temp(T[i]));
            String s = deg(c, T[i]);
            cv.drawText(s, xs[i], Math.max(labelTop, ys[i] - 5 * dp), txt);
        }
        return bm;
    }

    /** The next hour of rain from radar: 13 five-minute boxes. */
    static Bitmap rainBar(JSONObject r, WidgetLook lk, int w, int h, float dp) {
        Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        JSONArray s = r.optJSONArray("series");
        int age = (int) ((System.currentTimeMillis() - r.optLong("checked")) / 60_000L) / 5;
        float gap = 2 * dp, cw = (w - gap * 12) / 13f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < 13; i++) {
            int k = i + age, lv = s == null || k > 12 ? -1 : s.optInt(k, 0);
            p.setColor(lv < 0 ? (lk.track & 0x00FFFFFF) | 0x60000000 : lv == 0 ? lk.track : RAINC[Math.min(4, lv)]);
            float x = i * (cw + gap);
            cv.drawRoundRect(new RectF(x, 0, x + cw, h), 2 * dp, 2 * dp, p);
        }
        return bm;
    }

    static void drawIcon(Context c, Canvas cv, int res, float x, float y, float size) {
        Drawable dr = c.getDrawable(res);
        if (dr == null) return;
        dr.setBounds(Math.round(x), Math.round(y), Math.round(x + size), Math.round(y + size));
        dr.draw(cv);
    }
}
