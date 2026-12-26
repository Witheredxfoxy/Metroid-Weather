package com.blake.metroidweather;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.regex.Pattern;

/**
 * The app's reactive weather theme and seasonal decorations for the home-screen widgets. The widget reads
 * the sky the same way the app does (rain, drizzle, downpours, storms, snow, sleet, freezing rain, hail,
 * fog, haze, smoke, dust, wind, heat, frost, clouds, sun, stars, day, dusk or night) and draws it as a still
 * picture behind its readings, with the season's garland along the top. Nothing animates on the home
 * screen, so the widgets use no battery between their normal redraws. Follows the app's settings:
 * theme on or off, decorations, strength, previews and high contrast (plain background).
 */
final class WidgetFx {
    private WidgetFx() {
    }

    /** The reading the picture is drawn from. */
    static final class Scene {
        String pr, fog, sky = "clear", tod = "day", season = "winter", hol;
        int heat, cold, wind, warn, wd = 270;
        boolean tor, blow, deco = true;
        float k = 1f;

        String key() {
            return pr + "|" + fog + "|" + sky + "|" + tod + "|" + heat + "|" + cold + "|" + wind + "|" + warn + "|" + tor + "|" + blow
                    + "|" + season + "|" + hol + "|" + deco + "|" + k + "|" + Math.round(wd / 45f);
        }
    }

    static JSONObject look(Context c) {
        try {
            return new JSONObject(AlertJob.prefs(c).getString("look", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** True when the app is in high contrast: widgets go plain black like the app. */
    static boolean highContrast(Context c) {
        return look(c).optBoolean("hc", false);
    }

    private static boolean has(String t, String re) {
        return Pattern.compile(re).matcher(t).find();
    }

    /** Sky words to precipitation, fog and cloud cover, as the app's theme reads them. */
    static void classify(Scene s, String t) {
        s.pr = has(t, "thunder|t-storm|tstm") ? "storm" : has(t, "freezing (rain|drizzle)") ? "frz" : has(t, "sleet|ice pellet") ? "sleet" : has(t, "hail") ? "hail"
                : has(t, "heavy snow|blizzard") ? "hsnow" : has(t, "snow|flurr") ? (has(t, "light|flurr") ? "lsnow" : "snow") : has(t, "heavy rain") ? "hrain"
                : has(t, "drizzle") ? "drizzle" : has(t, "rain|shower") ? (has(t, "light") ? "lrain" : "rain") : null;
        s.fog = has(t, "smoke") ? "smoke" : has(t, "dust|sand") ? "dust" : has(t, "haze") ? "haze" : has(t, "fog|mist") ? "fog" : null;
        s.sky = has(t, "overcast") || (s.pr != null && !"lrain".equals(s.pr) && !"drizzle".equals(s.pr)) ? "over"
                : has(t, "partly") ? "partly" : has(t, "mostly cloudy|^cloudy|cloudy$") ? "mostly" : has(t, "mostly (sunny|clear)|few clouds") ? "few" : "clear";
        s.blow = has(t, "blowing|drifting");
    }

    /** Season and holiday for the date; seasons flip south of the equator. {season, holiday or null} */
    static String[] season(Calendar cal, double lat) {
        int m = cal.get(Calendar.MONTH) + 1, d = cal.get(Calendar.DAY_OF_MONTH), md = m * 100 + d, sm = lat < 0 ? (m + 6 - 1) % 12 + 1 : m;
        String season = sm == 12 || sm <= 2 ? "winter" : sm <= 5 ? "spring" : sm <= 8 ? "summer" : "autumn";
        String hol = md >= 1230 || md <= 102 ? "newyear" : md >= 1201 && md <= 1226 ? "xmas" : md >= 207 && md <= 214 ? "valentine"
                : md >= 311 && md <= 317 ? "stpat" : md >= 628 && md <= 705 ? "july4" : md >= 1015 && md <= 1031 ? "halloween" : null;
        return new String[]{season, hol};
    }

    /** The widget's scene, or null when the app's reactive theme is off or high contrast is on. */
    static Scene scene(Context c, WidgetUI.Data d, long now) {
        JSONObject lk = look(c);
        if (!lk.optBoolean("on", true) || lk.optBoolean("hc", false)) return null;
        double lat = 35, lon = -97;
        boolean located = false;
        try {
            JSONObject loc = Loc.active(c);
            if (loc != null) {
                lat = loc.getDouble("lat");
                lon = loc.getDouble("lon");
                located = true;
            }
        } catch (Exception ignored) {
        }
        Scene s = new Scene();
        String sky = d.sky.isEmpty() && d.hours.length() > 0 ? d.hours.optJSONObject(0).optString("sf") : d.sky;
        classify(s, sky == null ? "" : sky.toLowerCase(Locale.US));
        double alt = located ? Sun.altitude(lat, lon, now) : (d.day ? 30 : -30);
        s.tod = alt > 6 ? "day" : alt > -6 ? "dusk" : "night";
        Integer T = d.T == Integer.MIN_VALUE ? null : d.T, feels = d.feels != Integer.MIN_VALUE ? Integer.valueOf(d.feels) : T;
        int ws = Math.max(0, d.wind), gu = Math.max(0, d.gust);
        s.wd = d.wdir >= 0 ? d.wdir : 270;
        String al = d.alerts == null ? "" : d.alerts;
        s.warn = has(al, "Warning|Emergency") ? Math.max(3, d.lv) : 0;
        s.tor = has(al, "Tornado (Warning|Emergency)");
        // Previews picked in the app show on the widgets too, for the same 3 minutes.
        String prev = lk.optString("prev", "live"), dprev = lk.optString("dprev", "live");
        boolean fresh = now - lk.optLong("at", 0) < 180_000L;
        if (fresh && !"live".equals(prev) && preview(prev) != null) {
            Object[] pv = preview(prev);
            s.pr = (String) pv[0];
            s.fog = (String) pv[1];
            s.sky = (String) pv[2];
            if (pv[3] != null) s.tod = (String) pv[3];
            T = (Integer) pv[4];
            feels = (Integer) pv[5];
            ws = (Integer) pv[6];
            gu = (Integer) pv[7];
            s.warn = (Integer) pv[8];
            s.tor = false;
            s.blow = false;
            s.wd = 250;
        }
        String[] se = season(Calendar.getInstance(), lat);
        if (fresh && !"live".equals(dprev)) {
            String[] dp = decoPreview(dprev);
            if (dp != null) se = dp;
        }
        s.deco = lk.optBoolean("deco", true);
        s.season = se[0];
        s.hol = s.deco ? se[1] : null;
        s.k = "subtle".equals(lk.optString("str", "full")) ? 0.55f : 1f;
        s.heat = feels != null && feels >= 90 ? (feels >= 102 ? 2 : 1) : 0;
        s.cold = T != null && T <= 32 ? (T <= 18 ? 2 : 1) : 0;
        s.wind = ws >= 28 || gu >= 45 ? 2 : ws >= 18 || gu >= 30 ? 1 : 0;
        return s;
    }

    /** {pr, fog, sky, tod or null, T, feels, wind, gust, warn}: the app's weather previews. */
    static Object[] preview(String k) {
        switch (k) {
            case "rain": return new Object[]{"rain", null, "over", null, 60, 60, 6, 0, 0};
            case "storm": return new Object[]{"storm", null, "over", null, 60, 60, 6, 0, 3};
            case "snow": return new Object[]{"snow", null, "over", null, 28, 28, 6, 0, 0};
            case "ice": return new Object[]{"frz", null, "over", null, 30, 30, 6, 0, 0};
            case "hail": return new Object[]{"hail", null, "over", null, 60, 60, 6, 0, 0};
            case "fog": return new Object[]{null, "fog", "over", null, 60, 60, 6, 0, 0};
            case "smoke": return new Object[]{null, "smoke", "partly", null, 60, 60, 6, 0, 0};
            case "wind": return new Object[]{null, null, "partly", null, 60, 60, 32, 48, 0};
            case "heat": return new Object[]{null, null, "clear", "day", 101, 106, 6, 0, 0};
            case "frost": return new Object[]{null, null, "clear", null, 14, 4, 6, 0, 0};
            case "clear": return new Object[]{null, null, "clear", "day", 60, 60, 6, 0, 0};
            case "cloudy": return new Object[]{null, null, "mostly", null, 60, 60, 6, 0, 0};
            case "night": return new Object[]{null, null, "clear", "night", 60, 60, 6, 0, 0};
            default: return null;
        }
    }

    static String[] decoPreview(String k) {
        switch (k) {
            case "xmas": return new String[]{"winter", "xmas"};
            case "ice": return new String[]{"winter", null};
            case "newyear": return new String[]{"winter", "newyear"};
            case "valentine": return new String[]{"winter", "valentine"};
            case "spring": return new String[]{"spring", null};
            case "stpat": return new String[]{"spring", "stpat"};
            case "summer": return new String[]{"summer", null};
            case "july4": return new String[]{"summer", "july4"};
            case "autumn": return new String[]{"autumn", null};
            case "halloween": return new String[]{"autumn", "halloween"};
            default: return null;
        }
    }

    /** Which garland hangs along the top, or null. */
    static String decoKind(Scene s) {
        if (s == null || !s.deco) return null;
        if (s.hol != null) {
            switch (s.hol) {
                case "xmas": return "lights";
                case "newyear": return "confetti";
                case "valentine": return "hearts";
                case "stpat": return "clovers";
                case "july4": return "bunting";
                case "halloween": return "pumpkins";
                default: break;
            }
        }
        switch (s.season) {
            case "winter": return "icicles";
            case "spring": return "flowers";
            case "summer": return "summer";
            default: return "leaves";
        }
    }

    // ---------------------------------------------------------------- drawing helpers

    private static int argb(double a, int r, int g, int b) {
        int A = (int) Math.round(Math.max(0, Math.min(1, a)) * 255);
        return (A << 24) | (r << 16) | (g << 8) | b;
    }

    private static int argb(double a, int rgb) {
        return argb(a, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255);
    }

    private static float rnd(Random r, double a, double b) {
        return (float) (a + r.nextDouble() * (b - a));
    }

    private static Paint fill(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        return p;
    }

    private static Paint line(int color, float w) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(w);
        p.setStrokeCap(Paint.Cap.ROUND);
        return p;
    }

    private static void glow(Canvas cv, float x, float y, float r, int inner) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new RadialGradient(x, y, Math.max(0.5f, r), inner, inner & 0x00FFFFFF, Shader.TileMode.CLAMP));
        cv.drawCircle(x, y, r, p);
    }

    private static int count(double perTenK, float w, float h, float k) {
        return (int) Math.round(perTenK * w * h / 10_000.0 * k);
    }

    /** The sky tint at the top of the widget, matching the app's background for the same reading. */
    static int tint(Scene s, boolean light) {
        if (s.heat > 0) return light ? 0xFFDDB8 : 0x4A2A12;
        if (s.cold > 0) return light ? 0xCDE8F8 : 0x1B4258;
        if ("storm".equals(s.pr)) return light ? 0xD3CBE4 : 0x2A1F3D;
        if (s.pr != null) return light ? 0xCBDDE7 : 0x16303D;
        if (s.fog != null || "over".equals(s.sky) || "mostly".equals(s.sky)) return light ? 0xD6DEE4 : 0x1D2A33;
        if ("dusk".equals(s.tod)) return light ? 0xF3D6CC : 0x3A2A3C;
        if ("night".equals(s.tod)) return light ? 0xCFD9EB : 0x0B1A2E;
        return light ? 0xC4E6F6 : 0x123D55;
    }

    /** How strongly the sky colors the theme: clear and cloudy skies leave the theme showing, real weather takes over the top. */
    private static double tintBy(Scene s) {
        return s.heat > 0 || s.cold > 0 || s.pr != null || s.fog != null ? 0.75 : 0.35;
    }

    private static final Map<String, Bitmap> CACHE = new LinkedHashMap<String, Bitmap>(8, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Bitmap> e) {
            return size() > 6;
        }
    };

    /** The picture behind the widget, sized to it: the theme alone, or with the weather scene. Cached by reading and size, so redraws reuse it. */
    static synchronized Bitmap background(Scene s, WidgetLook lk, boolean garland, int wDp, int hDp, float density) {
        int day = Calendar.getInstance().get(Calendar.DAY_OF_YEAR);
        String key = "bg|" + (s == null ? "plain" : s.key()) + "|" + lk.key + "|" + garland + "|" + wDp + "x" + hDp + "|" + density + "|" + day;
        Bitmap hit = CACHE.get(key);
        if (hit != null) return hit;
        float sc = Math.min(density, 2f);
        float maxPx = 400_000f;
        if (wDp * (float) hDp * sc * sc > maxPx) sc = (float) Math.sqrt(maxPx / (wDp * (float) hDp));
        Bitmap bm = Bitmap.createBitmap(Math.max(1, Math.round(wDp * sc)), Math.max(1, Math.round(hDp * sc)), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        cv.scale(sc, sc);
        drawScene(cv, s, lk, garland, wDp, hDp, new Random(key.hashCode()));
        CACHE.put(key, bm);
        return bm;
    }

    static void drawScene(Canvas cv, Scene s, WidgetLook lk, boolean garland, float w, float h, Random r) {
        float R = 20f;
        boolean light = lk.light;
        Path clip = new Path();
        clip.addRoundRect(new RectF(0, 0, w, h), R, R, Path.Direction.CW);
        cv.save();
        cv.clipPath(clip);
        // Base: the color theme, from its tinted top down to the page color, as on the app's top card.
        Paint base = new Paint(Paint.ANTI_ALIAS_FLAG);
        base.setShader(new LinearGradient(0, 0, 0, h, argb(0.96, lk.hero), argb(0.96, lk.bg), Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, base);
        if (s != null) weather(cv, s, light, w, h, r);
        // The theme's ribbon, unless a garland hangs there
        if (lk.ribbon.length > 1 && !garland) {
            Paint rb = new Paint(Paint.ANTI_ALIAS_FLAG);
            rb.setShader(new LinearGradient(0, 0, w, 0, lk.ribbon, null, Shader.TileMode.CLAMP));
            cv.drawRect(0, 0, w, 3f, rb);
        }
        cv.restore();
        boolean warn = s != null && s.warn >= 3;
        cv.drawRoundRect(new RectF(0.5f, 0.5f, w - 0.5f, h - 0.5f), R, R, line(warn ? argb(0.85, s.tor || s.warn >= 4 ? 0xC846FF : 0xFF3C3C) : lk.line, warn ? 1.5f : 1f));
    }

    /** The sky and weather over the theme. In light mode, rain, snow, stars and frost are drawn dark enough to see. */
    private static void weather(Canvas cv, Scene s, boolean light, float w, float h, Random r) {
        float k = s.k;
        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        int tc = tint(s, light);
        double tb = tintBy(s);
        tp.setShader(new RadialGradient(w / 2f, -0.12f * h, Math.max(w * 0.75f, h * 1.25f), new int[]{argb(tb, tc), argb(0.55 * tb, tc), argb(0, tc)}, new float[]{0f, 0.45f, 1f}, Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, tp);
        int ink = light ? 0x1E465F : 0xAFD7F0, flake = light ? 0x7896AF : 0xF0F8FF, pellet = light ? 0x5A7891 : 0xEBF5FF;

        boolean night = "night".equals(s.tod), wet = s.pr != null;
        double dir = Math.sin(Math.toRadians(s.wd + 180));
        if (dir == 0) dir = 0.4;
        float sgn = dir < 0 ? -1f : 1f;
        float slant = (s.wind == 2 ? 0.55f : s.wind == 1 ? 0.35f : 0.12f) * sgn;

        // Sun glow and rays, or stars and moonlight, on clear and partly cloudy skies with nothing falling.
        boolean open = ("clear".equals(s.sky) || "few".equals(s.sky) || "partly".equals(s.sky)) && !wet && s.fog == null;
        if (open && !night) {
            float x = w * 0.86f, y = h * 0.04f, rr = Math.min(w, h) * (s.heat > 0 ? 1.05f : 0.85f);
            glow(cv, x, y, rr, argb((s.heat > 0 ? 0.34 : 0.22) * k, 255, s.heat > 0 ? 170 : 210, s.heat > 0 ? 80 : 120));
            cv.save();
            cv.translate(x, y);
            cv.rotate(rnd(r, 0, 30));
            Paint ray = fill(argb(0.05 * k, 255, 220, 150));
            for (int i = 0; i < 12; i++) {
                cv.rotate(30);
                Path p = new Path();
                p.moveTo(0, 0);
                p.lineTo(rr * 1.1f, -rr * 0.06f);
                p.lineTo(rr * 1.1f, rr * 0.06f);
                p.close();
                cv.drawPath(p, ray);
            }
            cv.restore();
        }
        if (open && night) {
            glow(cv, w * 0.86f, h * 0.1f, Math.min(w, h) * 0.45f, argb((light ? 0.3 : 0.12) * k, light ? 0xFFFFFF : 0xDCE6FF));
            int n = count(7, w, h * 0.85f, 1);
            for (int i = 0; i < n; i++) {
                cv.drawCircle(rnd(r, 0, w), rnd(r, 0, h * 0.85), rnd(r, 0.35, 0.95), fill(argb(rnd(r, 0.25, 0.75) * k * (light ? 0.6 : 1), light ? 0x3C5078 : 0xEBF5FF)));
            }
            if (s.deco && ("july4".equals(s.hol) || "newyear".equals(s.hol))) fireworks(cv, s, w, h, r);
        }
        // Clouds
        int cover = "few".equals(s.sky) ? 1 : "partly".equals(s.sky) ? 2 : "mostly".equals(s.sky) ? 3 : "over".equals(s.sky) ? 4 : 0;
        cover = cover == 0 ? 0 : Math.max(1, Math.round(cover * Math.max(0.6f, w / 260f)));
        boolean dark = "storm".equals(s.pr) || "over".equals(s.sky);
        for (int i = 0; i < cover; i++) {
            float cx = rnd(r, -0.1, 1.05) * w, cy = rnd(r, -0.08, "over".equals(s.sky) ? 0.45 : 0.28) * h, cs = rnd(r, 0.55, 1.1) * Math.max(0.7f, w / 300f);
            cloud(cv, cx, cy, cs, ("storm".equals(s.pr) ? 0.30 : "over".equals(s.sky) ? 0.22 : 0.16) * k, dark, light);
        }
        // Fog, haze, smoke and dust
        if (s.fog != null) {
            int col = "fog".equals(s.fog) ? 0xBECDD7 : "haze".equals(s.fog) ? 0xDCD2AA : "smoke".equals(s.fog) ? 0xAA8C6E : 0xCDAA78;
            for (int i = 0; i < 5; i++) {
                glow(cv, rnd(r, -0.2, 1.1) * w, rnd(r, 0.1, 1) * h, rnd(r, 0.45, 0.9) * Math.max(w, h), argb(("fog".equals(s.fog) ? 0.2 : 0.15) * k, col));
            }
            if (!"fog".equals(s.fog)) {
                int n = count(3, w, h, k);
                for (int i = 0; i < n; i++) cv.drawCircle(rnd(r, 0, w), rnd(r, 0, h), rnd(r, 0.6, 1.4), fill(argb(rnd(r, 0.2, 0.45), col)));
            }
        }
        // Lightning: one bolt behind the readings
        if ("storm".equals(s.pr)) {
            if (!light) cv.drawRect(0, 0, w, h, fill(argb(0.05 * k, 220, 230, 255)));
            float x = rnd(r, 0.15, 0.85) * w, y = 0, end = h * rnd(r, 0.45, 0.75);
            Path b = new Path();
            b.moveTo(x, y);
            while (y < end) {
                y += rnd(r, 6, 14);
                x += rnd(r, -9, 9);
                b.lineTo(x, y);
            }
            cv.drawPath(b, line(argb(0.14 * k, light ? 0x5A46A0 : 0xB9C9FF), 4f));
            cv.drawPath(b, line(argb((light ? 0.45 : 0.6) * k, light ? 0x5A46A0 : 0xE1EBFF), 1.2f));
        }
        // Rain and drizzle
        float[] rain = "drizzle".equals(s.pr) ? new float[]{9, 6, 0.8f} : "lrain".equals(s.pr) ? new float[]{9, 9, 0.9f}
                : "rain".equals(s.pr) || "frz".equals(s.pr) ? new float[]{12, 12, 1f} : "hrain".equals(s.pr) ? new float[]{16, 15, 1.2f}
                : "storm".equals(s.pr) ? new float[]{17, 16, 1.2f} : null;
        if (rain != null) {
            int n = count(rain[0], w, h, k);
            for (int i = 0; i < n; i++) {
                float x = rnd(r, -0.1, 1.1) * w, y = rnd(r, 0, 1.05) * h, l = rnd(r, rain[1] * 0.6, rain[1]);
                cv.drawLine(x, y, x - l * slant, y - l, line(argb(rnd(r, 0.22, 0.5) * k * (light ? 0.7 : 1), ink), rain[2]));
            }
        }
        // Snow
        float[] snow = "lsnow".equals(s.pr) ? new float[]{5, 2.0f} : "snow".equals(s.pr) ? new float[]{8, 2.4f} : "hsnow".equals(s.pr) ? new float[]{12, 2.7f} : null;
        if (snow != null) {
            int n = count(snow[0], w, h, k);
            for (int i = 0; i < n; i++) cv.drawCircle(rnd(r, 0, w), rnd(r, 0, h), rnd(r, snow[1] * 0.4, snow[1]), fill(argb(rnd(r, 0.35, 0.8) * k, flake)));
            if (s.blow || s.wind == 2) {
                for (int i = 0; i < Math.max(2, n / 6); i++) {
                    float x = rnd(r, 0, w), y = rnd(r, 0, h), l = rnd(r, 12, 26);
                    cv.drawLine(x, y, x + l * sgn, y + rnd(r, -1, 1), line(argb(0.18 * k, flake), 0.9f));
                }
            }
        }
        // Sleet, hail and the ice of freezing rain
        if ("sleet".equals(s.pr) || "hail".equals(s.pr) || "frz".equals(s.pr)) {
            boolean hail = "hail".equals(s.pr);
            int n = count(hail ? 4 : "frz".equals(s.pr) ? 2.5 : 6, w, h, k);
            for (int i = 0; i < n; i++) cv.drawCircle(rnd(r, 0, w), rnd(r, 0, h), hail ? rnd(r, 1.4, 2.8) : rnd(r, 0.7, 1.3), fill(argb(rnd(r, 0.45, 0.85) * k, pellet)));
        }
        // Wind
        if (s.wind > 0) {
            int n = count(s.wind == 2 ? 3.4 : 2.2, w, h, k);
            for (int i = 0; i < Math.max(2, n); i++) {
                float x = rnd(r, 0, w), y = rnd(r, 0, h), l = rnd(r, 26, 60);
                Paint g = line(0xFF000000, 1f); // opaque: Android applies the paint's alpha on top of the shader
                g.setShader(new LinearGradient(x, y, x - sgn * l, y, argb(rnd(r, 0.16, 0.3) * k, ink), argb(0, ink), Shader.TileMode.CLAMP));
                Path p = new Path();
                p.moveTo(x, y);
                p.quadTo(x - sgn * l / 2, y - 2, x - sgn * l, y);
                cv.drawPath(p, g);
            }
        }
        // Season's touches (never rain or snow, so they can't be mistaken for weather)
        if (s.deco) seasonal(cv, s, w, h, r, wet, night);
        // Heat: a warm glow and shimmer rising from the bottom
        if (s.heat > 0) {
            Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
            g.setShader(new LinearGradient(0, h, 0, h * 0.5f, argb((s.heat == 2 ? 0.22 : 0.14) * k, 255, s.heat == 2 ? 90 : 140, 40), argb(0, 255, 140, 40), Shader.TileMode.CLAMP));
            cv.drawRect(0, h * 0.5f, w, h, g);
            for (int j = 0; j < 3; j++) {
                float y0 = h - (j + 0.6f) * h * 0.11f;
                Path p = new Path();
                for (float x = 0; x <= w; x += 6) {
                    float y = y0 + (float) Math.sin(x / 13 + j * 1.7) * 2;
                    if (x == 0) p.moveTo(x, y);
                    else p.lineTo(x, y);
                }
                cv.drawPath(p, line(argb(0.09 * k * (1 - j * 0.25), 255, 190, 110), 1f));
            }
        }
        // Frost growing in from the edges
        if (s.cold > 0) frost(cv, s, light, w, h, r);
        // A warning here: a red (tornado: purple) glow around the edge
        if (s.warn >= 3) {
            int col = s.tor || s.warn >= 4 ? 0xC846FF : 0xFF3C3C;
            Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
            g.setShader(new RadialGradient(w / 2, h / 2, Math.max(w, h) * 0.72f, new int[]{argb(0, col), argb(0, col), argb(0.3 * Math.min(1, k + 0.3), col)}, new float[]{0f, Math.min(w, h) * 0.4f / (Math.max(w, h) * 0.72f), 1f}, Shader.TileMode.CLAMP));
            cv.drawRect(0, 0, w, h, g);
        }
    }

    private static void cloud(Canvas cv, float x, float y, float s, double a, boolean dark, boolean light) {
        int c = dark ? (light ? 0x5F6E7D : 0x788796) : light ? 0x96AAB9 : 0xC8D7E4;
        float rr = 22 * s;
        float[][] parts = {{0, 0, 1}, {0.9f, -0.25f, 0.8f}, {1.7f, 0.05f, 0.9f}, {-0.8f, 0.1f, 0.75f}, {0.6f, 0.35f, 0.9f}};
        for (float[] q : parts) glow(cv, x + q[0] * rr, y + q[1] * rr, rr * q[2] * 1.25f, argb(a, c));
    }

    private static void frost(Canvas cv, Scene s, boolean light, float w, float h, Random r) {
        float depth = s.cold == 2 ? 20 : 15, al = (s.cold == 2 ? 0.7f : 0.55f) * Math.min(1f, s.k + 0.2f);
        Paint p = line(argb((light ? 0.7 : 0.5) * al, light ? 0x78AACD : 0xE1F5FF), 1f);
        int top = Math.round(w / 14), side = Math.round(h / 16);
        for (int i = 0; i < top; i++) {
            branch(cv, p, r, rnd(r, 0, w), 0, (float) (Math.PI / 2) + rnd(r, -0.5, 0.5), rnd(r, depth * 0.2, depth * 0.42), 0.9f, 0);
            branch(cv, p, r, rnd(r, 0, w), h, (float) (-Math.PI / 2) + rnd(r, -0.5, 0.5), rnd(r, depth * 0.2, depth * 0.42), 0.9f, 0);
        }
        for (int i = 0; i < side; i++) {
            branch(cv, p, r, 0, rnd(r, 0, h), rnd(r, -0.5, 0.5), rnd(r, depth * 0.2, depth * 0.42), 0.9f, 0);
            branch(cv, p, r, w, rnd(r, 0, h), (float) Math.PI + rnd(r, -0.5, 0.5), rnd(r, depth * 0.2, depth * 0.42), 0.9f, 0);
        }
        float[][] corners = {{0, 0, (float) (Math.PI / 4)}, {w, 0, (float) (Math.PI * 3 / 4)}, {0, h, (float) (-Math.PI / 4)}, {w, h, (float) (-Math.PI * 3 / 4)}};
        for (float[] c : corners) for (int i = 0; i < 5; i++) branch(cv, p, r, c[0], c[1], c[2] + rnd(r, -0.7, 0.7), rnd(r, depth * 0.45, depth * 0.8), 1.1f, 0);
        Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
        float out = Math.max(w, h) * 0.75f;
        g.setShader(new RadialGradient(w / 2, h / 2, out, new int[]{argb(0, 200, 235, 255), argb(0, 200, 235, 255), argb((s.cold == 2 ? 0.18 : 0.1) * al, 200, 235, 255)}, new float[]{0f, Math.min(0.95f, Math.min(w, h) * 0.35f / out), 1f}, Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, g);
        // a few glints
        for (int i = 0; i < 4; i++) cv.drawCircle(rnd(r, 0.1, 0.9) * w, i % 2 == 0 ? rnd(r, 3, 10) : h - rnd(r, 3, 10), 0.8f, fill(argb(0.8 * al, 255, 255, 255)));
    }

    private static void branch(Canvas cv, Paint p, Random r, float x, float y, float ang, float len, float wd, int d) {
        if (d > 3 || len < 2) return;
        float x2 = x + (float) Math.cos(ang) * len, y2 = y + (float) Math.sin(ang) * len;
        p.setStrokeWidth(wd);
        cv.drawLine(x, y, x2, y2, p);
        branch(cv, p, r, x2, y2, ang + rnd(r, 0.4, 0.8), len * 0.62f, wd * 0.7f, d + 1);
        branch(cv, p, r, x2, y2, ang - rnd(r, 0.4, 0.8), len * 0.62f, wd * 0.7f, d + 1);
        if (r.nextDouble() < 0.5) branch(cv, p, r, x2, y2, ang + rnd(r, -0.2, 0.2), len * 0.7f, wd * 0.75f, d + 1);
    }

    private static void fireworks(Canvas cv, Scene s, float w, float h, Random r) {
        int[] cols = "july4".equals(s.hol) ? new int[]{0xFF4646, 0xFFFFFF, 0x508CFF} : new int[]{0xFFD75A, 0xFFFFFF, 0x78E6FF, 0xFF78C8};
        int bursts = w > 200 ? 2 : 1;
        for (int b = 0; b < bursts; b++) {
            float x = (bursts == 1 ? rnd(r, 0.6, 0.85) : b == 0 ? rnd(r, 0.55, 0.7) : rnd(r, 0.78, 0.9)) * w, y = rnd(r, 0.38, 0.6) * h, rad = rnd(r, 9, 15);
            int col = cols[r.nextInt(cols.length)];
            for (int i = 0; i < 24; i++) {
                double a = i / 24.0 * Math.PI * 2;
                float rr = rad * rnd(r, 0.75, 1);
                cv.drawCircle(x + (float) Math.cos(a) * rr, y + (float) Math.sin(a) * rr + rr * 0.12f, 0.9f, fill(argb(0.6 * s.k, col)));
            }
            glow(cv, x, y, rad * 0.8f, argb(0.12 * s.k, col));
        }
    }

    private static void seasonal(Canvas cv, Scene s, float w, float h, Random r, boolean wet, boolean night) {
        float a = 0.8f * Math.min(1f, s.k + 0.2f);
        if ("autumn".equals(s.season) && !("halloween".equals(s.hol) && night)) {
            int[] c = {0xD9661F, 0xC2401C, 0xE0A12A, 0xA8501B, 0xE57A2E};
            int n = count(wet ? 0.6 : 1.4, w, h, 1);
            for (int i = 0; i < n; i++) leaf(cv, rnd(r, 0, w), rnd(r, 0, h), rnd(r, 3.5, 5.5), rnd(r, 0, 360), argb(a, c[r.nextInt(c.length)]));
        }
        if ("spring".equals(s.season) && !"stpat".equals(s.hol)) {
            int[] c = {0xFFC6DC, 0xFFE3EF, 0xFFF4F8, 0xF7A8C8};
            int n = count(wet ? 0.8 : 2.2, w, h, 1);
            for (int i = 0; i < n; i++) {
                float x = rnd(r, 0, w), y = rnd(r, 0, h), sz = rnd(r, 3.5, 5.5);
                cv.save();
                cv.translate(x, y);
                cv.rotate(rnd(r, 0, 180));
                cv.drawOval(new RectF(-sz * 0.5f, -sz * 0.28f, sz * 0.5f, sz * 0.28f), fill(argb(a, c[r.nextInt(c.length)])));
                cv.restore();
            }
        }
        if ("stpat".equals(s.hol)) {
            int n = count(1.2, w, h, 1);
            for (int i = 0; i < n; i++) clover(cv, rnd(r, 0, w), rnd(r, 0, h), rnd(r, 3.5, 5), argb(a, i % 2 == 0 ? 0x2FB34A : 0x4FD06A));
        }
        if ("valentine".equals(s.hol)) {
            int n = count(1.4, w, h, 1);
            for (int i = 0; i < n; i++) heart(cv, rnd(r, 0, w), rnd(r, 0, h), rnd(r, 4.5, 7), argb(rnd(r, 0.4, 0.75), 255, 95, 140));
        }
        if ("summer".equals(s.season) && night && !wet) {
            int n = count(1.6, w, h, 1);
            for (int i = 0; i < n; i++) {
                float x = rnd(r, 0, w), y = rnd(r, 0.4, 0.98) * h, al = rnd(r, 0.3, 0.95);
                glow(cv, x, y, 5, argb(0.9 * al, 220, 255, 120));
            }
        }
        if ("halloween".equals(s.hol) && night) {
            glow(cv, w * 0.8f, h * 0.45f, Math.min(w, h) * 0.5f, argb(0.2 * s.k, 255, 140, 40));
            for (int i = 0; i < 2; i++) bat(cv, w * rnd(r, 0.66, 0.92), h * rnd(r, 0.3, 0.6), rnd(r, 6, 8), rnd(r, -1, 1));
        }
    }

    private static void leaf(Canvas cv, float x, float y, float sz, float rot, int color) {
        cv.save();
        cv.translate(x, y);
        cv.rotate(rot);
        Path p = new Path();
        p.moveTo(0, -sz);
        p.quadTo(sz * 0.7f, -sz * 0.2f, 0, sz);
        p.quadTo(-sz * 0.7f, -sz * 0.2f, 0, -sz);
        p.close();
        cv.drawPath(p, fill(color));
        cv.drawLine(0, -sz, 0, sz, line(argb(0.5, 80, 30, 10), 0.5f));
        cv.restore();
    }

    private static void clover(Canvas cv, float x, float y, float sz, int color) {
        cv.save();
        cv.translate(x, y);
        for (int i = 0; i < 3; i++) {
            cv.rotate(120);
            cv.drawCircle(0, -sz * 0.32f, sz * 0.3f, fill(color));
        }
        cv.restore();
    }

    private static void heart(Canvas cv, float x, float y, float s, int color) {
        Path p = new Path();
        p.moveTo(x, y + s * 0.35f);
        p.cubicTo(x - s, y - s * 0.3f, x - s * 0.45f, y - s, x, y - s * 0.45f);
        p.cubicTo(x + s * 0.45f, y - s, x + s, y - s * 0.3f, x, y + s * 0.35f);
        p.close();
        cv.drawPath(p, fill(color));
    }

    private static void bat(Canvas cv, float x, float y, float s, float flap) {
        float fl = flap * s * 0.6f;
        Path p = new Path();
        p.moveTo(x, y);
        p.quadTo(x - s * 0.6f, y - fl, x - s * 1.4f, y - fl * 0.4f);
        p.quadTo(x - s * 0.7f, y + 1, x, y + 2);
        p.quadTo(x + s * 0.7f, y + 1, x + s * 1.4f, y - fl * 0.4f);
        p.quadTo(x + s * 0.6f, y - fl, x, y);
        p.close();
        cv.drawPath(p, fill(argb(0.92, 6, 4, 12)));
    }

    // ---------------------------------------------------------------- the garland

    /** Garland height in dp: a little shorter on one-row widgets. */
    static float garlandDp(int hDp) {
        return hDp < 90 ? 15f : 20f;
    }

    /** The season's garland along the top edge, drawn sharp at the screen's density. */
    static synchronized Bitmap garland(String kind, boolean light, int wDp, int hDp, float density) {
        float gh = garlandDp(hDp), sc = Math.min(density, 3f);
        String key = "deco|" + kind + "|" + light + "|" + wDp + "|" + gh + "|" + density;
        Bitmap hit = CACHE.get(key);
        if (hit != null) return hit;
        Bitmap bm = Bitmap.createBitmap(Math.max(1, Math.round(wDp * sc)), Math.max(1, Math.round(gh * sc)), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        cv.scale(sc, sc);
        // The app's garland is 24 units tall; scale it to fit, and keep it inside the widget's rounded corners.
        float u = gh / 24f, W = wDp / u, inset = 12f / u;
        cv.scale(u, u);
        drawGarland(cv, kind, light, W, inset);
        CACHE.put(key, bm);
        return bm;
    }

    static void drawGarland(Canvas cv, String kind, boolean light, float W, float inset) {
        float x0 = inset, span = W - inset * 2;
        int n = Math.max(6, Math.round(span / 30f));
        float step = span / n;
        Paint wire = line(light ? 0xFF5B6B63 : 0xFF3A4E44, 1.3f);
        if ("lights".equals(kind) || "pumpkins".equals(kind) || "bunting".equals(kind) || "summer".equals(kind)) {
            Path p = new Path();
            p.moveTo(x0, 3);
            for (int i = 0; i < n; i++) p.quadTo(x0 + (i + 0.5f) * step, 15, x0 + (i + 1) * step, 3);
            cv.drawPath(p, wire);
        }
        if ("lights".equals(kind) || "pumpkins".equals(kind)) {
            int[] cols = "lights".equals(kind) ? new int[]{0xFF3B3B, 0x2FD47A, 0xFFD23F, 0x3FB6FF, 0xFF8A1F, 0xC45CFF} : new int[]{0xFF8A1F, 0xC45CFF, 0xFF8A1F, 0x7CFF5A};
            for (int i = 0; i < n; i++) {
                float x = x0 + (i + 0.5f) * step, y = 9.5f;
                int c = cols[i % cols.length];
                glow(cv, x, y + 6, 9, argb(0.4, c));
                if ("lights".equals(kind)) {
                    cv.drawRect(x - 1.6f, y - 1, x + 1.6f, y + 2, fill(0xFF3A4A40));
                    cv.drawOval(new RectF(x - 3.4f, y + 1, x + 3.4f, y + 11), fill(argb(1, c)));
                    cv.drawOval(new RectF(x - 1.6f, y + 2.5f, x, y + 6), fill(argb(0.45, 255, 255, 255)));
                } else {
                    cv.drawOval(new RectF(x - 5.2f, y + 1.6f, x + 5.2f, y + 10.4f), fill(argb(1, c)));
                    cv.drawLine(x, y + 1.5f, x, y + 3.5f, line(0xFF2F6B2F, 1.6f));
                }
            }
        } else if ("icicles".equals(kind)) {
            cv.drawRect(x0 - inset * 0.5f, 0, x0 + span + inset * 0.5f, 2, fill(light ? argb(0.55, 0x78AACD) : argb(0.55, 220, 240, 255)));
            for (int i = 0; i < n * 2; i++) {
                float x = x0 + (i + 0.5f) * step / 2, l = 5 + ((i * 7919) % 13);
                Path p = new Path();
                p.moveTo(x - 2.4f, 1);
                p.lineTo(x + 2.4f, 1);
                p.lineTo(x, l + 2);
                p.close();
                cv.drawPath(p, fill(light ? argb(0.7, 0x78AACD) : argb(0.8, 215, 238, 255)));
            }
        } else if ("bunting".equals(kind) || "summer".equals(kind)) {
            int[] cols = "bunting".equals(kind) ? new int[]{0xE23B3B, 0xFFFFFF, 0x2F6FE0} : new int[]{0x3FE0FF, 0xFFD23F, 0xFF8A1F, 0x2FD47A};
            for (int i = 0; i < n; i++) {
                float x = x0 + (i + 0.5f) * step;
                Path p = new Path();
                p.moveTo(x - step * 0.32f, 6);
                p.lineTo(x + step * 0.32f, 6);
                p.lineTo(x, 18);
                p.close();
                cv.drawPath(p, fill(argb(0.9, cols[i % cols.length])));
            }
        } else {
            Path v = new Path();
            v.moveTo(x0, 4);
            for (int i = 0; i < n; i++) v.quadTo(x0 + (i + 0.5f) * step, 10, x0 + (i + 1) * step, 4);
            cv.drawPath(v, line(0xFF3D7A3A, 1.4f));
            for (int i = 0; i < n; i++) {
                float x = x0 + (i + 0.5f) * step, y = 8;
                if ("flowers".equals(kind)) {
                    int c = new int[]{0xFF8FC0, 0xFFD23F, 0xC59BFF, 0xFFFFFF}[i % 4];
                    cv.save();
                    cv.translate(x, y);
                    for (int j = 0; j < 5; j++) {
                        cv.drawOval(new RectF(-2.2f, -6.6f, 2.2f, 0.6f), fill(argb(1, c)));
                        cv.rotate(72);
                    }
                    cv.restore();
                    cv.drawCircle(x, y, 1.8f, fill(0xFFFFB02E));
                } else if ("leaves".equals(kind)) {
                    leaf(cv, x, y + 2, 6, (i % 2 == 1 ? 1 : -1) * 25, argb(1, new int[]{0xD9661F, 0xC2401C, 0xE0A12A, 0xA8501B}[i % 4]));
                } else if ("clovers".equals(kind)) {
                    clover(cv, x, y + 2, 8.6f, 0xFF2FB34A);
                } else if ("hearts".equals(kind)) {
                    heart(cv, x, y + 2.5f, 5.5f, argb(1, new int[]{0xFF5A8A, 0xFF9AB8, 0xFF3B6B}[i % 3]));
                } else {
                    int[] cc = {0xFFD23F, 0x3FE0FF, 0xFF6BD0, 0xFFFFFF};
                    for (int j = 0; j < 3; j++) {
                        float cx = x - 6 + j * 5, cy = y + (j % 2) * 3;
                        cv.save();
                        cv.translate(cx, cy);
                        cv.rotate((j - 1) * 30);
                        cv.drawRect(0, 0, 2.6f, 5, fill(argb(1, cc[(i + j) % 4])));
                        cv.restore();
                    }
                }
            }
        }
    }
}
