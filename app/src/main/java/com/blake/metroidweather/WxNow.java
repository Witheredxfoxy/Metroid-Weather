package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Current temperature and the NWS forecast for the location, fetched in the background so the
 * status-bar temperature and the large widget stay fresh with the app closed.
 * Saved as pref "wxnow": {T (°F), sky, obsAt, at, loc, place, hi, lo, days: [{n, hi, lo, sf}]}.
 */
final class WxNow {
    private WxNow() {
    }

    static JSONObject cached(Context c) {
        try {
            return new JSONObject(AlertJob.prefs(c).getString("wxnow", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** The latest known temperature in °F (from the app or the background), or MIN_VALUE. */
    static int tempF(Context c) {
        JSONObject w = cached(c);
        return w.has("T") && System.currentTimeMillis() - w.optLong("obsAt", 0) < 3 * 3_600_000L ? w.optInt("T") : Integer.MIN_VALUE;
    }

    /** The widget's refresh button: a new reading now, even if the last one is recent. */
    static JSONObject refresh(Context c, boolean force) {
        if (force) {
            try {
                JSONObject w = cached(c);
                w.put("at", 0).put("fcAt", Math.min(w.optLong("fcAt", 0), System.currentTimeMillis() - 50 * 60_000L));
                AlertJob.prefs(c).edit().putString("wxnow", w.toString()).apply();
            } catch (Exception ignored) {
            }
        }
        return refresh(c);
    }

    /** Network: background threads only. Observations every 10 minutes at most, the forecast hourly. */
    static JSONObject refresh(Context c) {
        SharedPreferences p = AlertJob.prefs(c);
        JSONObject w = cached(c);
        try {
            JSONObject loc = Loc.fresh(c);
            if (loc == null) return w;
            double lat = loc.getDouble("lat"), lon = loc.getDouble("lon");
            String key = String.format(Locale.US, "%.2f,%.2f", lat, lon);
            long now = System.currentTimeMillis();
            if (!key.equals(w.optString("loc"))) w = new JSONObject().put("loc", key);
            if (!w.has("stn") || !w.has("fc")) {
                Http.Result r = Http.get(String.format(Locale.US, "https://api.weather.gov/points/%.4f,%.4f", lat, lon));
                if (r.code != 200) return w;
                JSONObject pp = new JSONObject(r.body).getJSONObject("properties");
                w.put("fc", pp.optString("forecast")).put("fh", pp.optString("forecastHourly"));
                JSONObject rel = pp.optJSONObject("relativeLocation");
                if (rel != null && rel.optJSONObject("properties") != null) w.put("place", rel.getJSONObject("properties").optString("city"));
                Http.Result s = Http.get(pp.optString("observationStations") + "?limit=3");
                JSONArray fs = s.code == 200 ? new JSONObject(s.body).optJSONArray("features") : null;
                JSONArray stns = new JSONArray();
                for (int i = 0; fs != null && i < fs.length(); i++) stns.put(fs.getJSONObject(i).getJSONObject("properties").optString("stationIdentifier"));
                w.put("stn", stns);
            }
            if (now - w.optLong("at", 0) >= 10 * 60_000L) {
                JSONArray stns = w.optJSONArray("stn");
                for (int i = 0; stns != null && i < stns.length(); i++) {
                    Http.Result o = Http.get("https://api.weather.gov/stations/" + stns.optString(i) + "/observations/latest");
                    if (o.code != 200) continue;
                    JSONObject op = new JSONObject(o.body).getJSONObject("properties");
                    JSONObject t = op.optJSONObject("temperature");
                    if (t == null || t.isNull("value")) continue;
                    w.put("T", (int) Math.round(t.getDouble("value") * 9 / 5 + 32)).put("sky", op.optString("textDescription", ""))
                            .put("obsAt", now).put("stnUsed", stns.optString(i));
                    double fl = val(op, "heatIndex");
                    if (Double.isNaN(fl)) fl = val(op, "windChill");
                    if (Double.isNaN(fl)) w.remove("feels"); else w.put("feels", (int) Math.round(fl * 9 / 5 + 32));
                    double ws = val(op, "windSpeed"), wd = val(op, "windDirection");
                    if (Double.isNaN(ws)) w.remove("wind"); else w.put("wind", (int) Math.round(ws * 0.621371));
                    if (Double.isNaN(wd)) w.remove("wdir"); else w.put("wdir", (int) Math.round(wd));
                    double gu = val(op, "windGust");
                    if (Double.isNaN(gu)) w.remove("gust"); else w.put("gust", (int) Math.round(gu * 0.621371));
                    break;
                }
                w.put("at", now);
            }
            if (now - w.optLong("fcAt", 0) >= 60 * 60_000L && !w.optString("fc").isEmpty()) {
                Http.Result f = Http.get(w.optString("fc"));
                if (f.code == 200) {
                    JSONArray ps = new JSONObject(f.body).getJSONObject("properties").getJSONArray("periods");
                    w.put("days", days(ps)).put("gusts", gusts(ps)).put("fcAt", now);
                    if (ps.length() > 0) {
                        JSONObject p0 = ps.getJSONObject(0);
                        w.put("p0", p0.optString("name") + ": " + (p0.optBoolean("isDaytime") ? "high " : "low ") + p0.optInt("temperature") + "°, " + p0.optString("shortForecast"));
                    }
                }
            }
            if (now - w.optLong("fhAt", 0) >= 2 * 3_600_000L && !w.optString("fh").isEmpty()) {
                Http.Result h = Http.get(w.optString("fh"));
                if (h.code == 200) {
                    JSONArray ps = new JSONObject(h.body).getJSONObject("properties").getJSONArray("periods"), hs = new JSONArray(), hx = new JSONArray();
                    for (int i = 0; i < ps.length() && hx.length() < 48; i++) {
                        JSONObject q = ps.getJSONObject(i);
                        long t0 = java.time.OffsetDateTime.parse(q.optString("startTime")).toInstant().toEpochMilli();
                        if (t0 < now - 3_600_000L) continue;
                        JSONObject pop = q.optJSONObject("probabilityOfPrecipitation"), rh = q.optJSONObject("relativeHumidity");
                        int pp = pop == null || pop.isNull("value") ? 0 : pop.optInt("value");
                        if (hs.length() < 24) hs.put(new JSONObject().put("t", t0).put("T", q.optInt("temperature")).put("pop", pp)
                                .put("sf", q.optString("shortForecast")).put("d", q.optBoolean("isDaytime")));
                        // 48 hours for the forecast heads-ups: temperature, humidity and the top sustained wind
                        hx.put(new JSONObject().put("t", t0).put("T", q.optInt("temperature")).put("rh", rh == null || rh.isNull("value") ? -1 : rh.optInt("value"))
                                .put("ws", maxNum(q.optString("windSpeed"))).put("pop", pp));
                    }
                    w.put("hours", hs).put("hx", hx).put("fhAt", now);
                }
            }
            p.edit().putString("wxnow", w.toString()).apply();
        } catch (Exception e) {
            // keep the last good values
        }
        return w;
    }

    /** The largest number in text like "10 to 15 mph". */
    static int maxNum(String s) {
        int m = 0;
        java.util.regex.Matcher x = java.util.regex.Pattern.compile("\\d+").matcher(s == null ? "" : s);
        while (x.find()) m = Math.max(m, Integer.parseInt(x.group()));
        return m;
    }

    /** NWS 7-day periods that mention gusts ("with gusts as high as 40 mph"): [{n, t, g}]. */
    static JSONArray gusts(JSONArray ps) throws Exception {
        JSONArray out = new JSONArray();
        java.util.regex.Pattern re = java.util.regex.Pattern.compile("gusts as high as (\\d+) mph", java.util.regex.Pattern.CASE_INSENSITIVE);
        for (int i = 0; i < ps.length() && i < 6; i++) {
            JSONObject p = ps.getJSONObject(i);
            java.util.regex.Matcher m = re.matcher(p.optString("detailedForecast"));
            if (m.find()) out.put(new JSONObject().put("n", p.optString("name")).put("t", java.time.OffsetDateTime.parse(p.optString("startTime")).toInstant().toEpochMilli()).put("g", Integer.parseInt(m.group(1))));
        }
        return out;
    }

    static double val(JSONObject o, String k) {
        JSONObject v = o.optJSONObject(k);
        return v == null || v.isNull("value") ? Double.NaN : v.optDouble("value", Double.NaN);
    }

    /** Day/night periods folded into days: {n: "Mon", hi, lo, sf}. Tonight alone becomes "Tonight". */
    static JSONArray days(JSONArray ps) throws Exception {
        JSONArray out = new JSONArray();
        JSONObject cur = null;
        for (int i = 0; i < ps.length() && out.length() < 6; i++) {
            JSONObject p = ps.getJSONObject(i);
            String n = p.optString("name");
            if (p.optBoolean("isDaytime")) {
                cur = new JSONObject().put("n", n.length() > 3 && !n.startsWith("This") && !n.equals("Today") ? n.substring(0, 3) : "Today").put("hi", p.optInt("temperature")).put("sf", p.optString("shortForecast"));
                out.put(cur);
            } else if (cur != null && !cur.has("lo")) {
                cur.put("lo", p.optInt("temperature"));
            } else {
                out.put(new JSONObject().put("n", "Tonight").put("lo", p.optInt("temperature")).put("sf", p.optString("shortForecast")));
            }
        }
        return out;
    }

    /** The app's own reading (merged from several stations) wins while it is fresh. */
    static void fromApp(Context c, int tempF, String sky) {
        try {
            JSONObject w = cached(c);
            w.put("T", tempF).put("sky", sky).put("obsAt", System.currentTimeMillis());
            AlertJob.prefs(c).edit().putString("wxnow", w.toString()).apply();
        } catch (Exception ignored) {
        }
    }
}
