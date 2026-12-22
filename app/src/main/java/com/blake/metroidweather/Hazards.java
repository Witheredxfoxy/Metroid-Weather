package com.blake.metroidweather;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Early and specific heads-ups for your location (current location or your city or ZIP):
 * hail and wind from NWS warnings, SPC "watch likely" mesoscale discussions,
 * and NOAA lightning density within about 10 miles.
 */
final class Hazards {
    static final String MD_URL = "https://www.spc.noaa.gov/products/spcmdrss.xml";
    static final String LTG_WMS = "https://nowcoast.noaa.gov/geoserver/lightning_detection/wms";
    private static final SimpleDateFormat HM = new SimpleDateFormat("h:mm a", Locale.US);

    private Hazards() {
    }

    static SharedPreferences p(Context c) {
        return AlertJob.prefs(c);
    }

    /** Remember a key; true when it is new. Keeps the newest 80 keys. */
    static synchronized boolean firstTime(Context c, String set, String key) {
        String all = p(c).getString(set, "");
        if (("\n" + all + "\n").contains("\n" + key + "\n")) return false;
        String next = key + (all.isEmpty() ? "" : "\n" + all);
        String[] lines = next.split("\n");
        if (lines.length > 80) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 80; i++) sb.append(i > 0 ? "\n" : "").append(lines[i]);
            next = sb.toString();
        }
        p(c).edit().putString(set, next).apply();
        return true;
    }

    static void notify(Context c, int id, String title, String text, String tab, int color) {
        if (!Notifier.allowed(c)) return;
        // Hail and wind come from warnings and always sound; lightning and SPC heads-ups go silent while snoozed.
        boolean warn = color == 0xFF2FD47A || color == 0xFF3FB6FF;
        boolean quiet = !warn && Notifier.snoozed(c);
        Notifier.ensureChannel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        nm.notify(id, new Notification.Builder(c, quiet ? Notifier.QUIET : Notifier.HAZARD)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(color)
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(Notifier.openApp(c, tab, 8))
                .build());
        // Hail and wind are already in the spoken warning; lightning and SPC heads-ups are spoken with "everything".
        if (!quiet && !warn) Speaker.say(c, title + ". " + text, Speaker.OTHER, false);
    }

    static String hm(long t) {
        synchronized (HM) {
            if (Notifier.H24) return new SimpleDateFormat("H:mm", Locale.US).format(new Date(t));
            return HM.format(new Date(t));
        }
    }

    /** "about 5:40 PM (5:36–5:47 PM)" from the middle estimate and the range. */
    static String eta(double[] r) {
        if (r[2] <= 0) return "";
        return "about " + hm((long) r[2]) + (r.length > 4 && r[3] > 0 && r[4] > 0 ? " (" + hm((long) r[3]) + "–" + hm((long) r[4]) + ")" : "");
    }

    static double num(JSONObject par, String k) {
        try {
            JSONArray a = par == null ? null : par.optJSONArray(k);
            if (a == null || a.length() == 0) return 0;
            Matcher m = Pattern.compile("([0-9]+(?:\\.[0-9]+)?)").matcher(a.getString(0));
            return m.find() ? Double.parseDouble(m.group(1)) : 0;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Hail and damaging-wind heads-ups from warnings covering your location. */
    static void warnings(Context c, JSONArray feats) {
        if (feats == null) return;
        boolean hailOn = p(c).getBoolean("hailOn", true), windOn = p(c).getBoolean("windOn", true);
        if (!hailOn && !windOn) return;
        double hailMin = p(c).getFloat("hailMin", 1.0f), windMin = p(c).getInt("windMin", 70);
        List<Countdown.Target> ts = Countdown.targets(c, null);
        long t = System.currentTimeMillis();
        for (int i = 0; i < feats.length(); i++) {
            try {
                JSONObject f = feats.getJSONObject(i), pr = f.optJSONObject("properties");
                if (pr == null) continue;
                String ev = pr.optString("event", "");
                if (!(ev.contains("Severe Thunderstorm Warning") || ev.contains("Tornado Warning") || ev.contains("Tornado Emergency"))) continue;
                if (!"Actual".equals(pr.optString("status", "Actual")) || "Cancel".equals(pr.optString("messageType"))) continue;
                if (!AlertTypes.wants(c, ev)) continue;
                String endS = pr.optString("ends", "");
                long ends = Countdown.parse(endS.isEmpty() || "null".equals(endS) ? pr.optString("expires") : endS);
                if (ends > 0 && ends < t) continue;
                JSONObject par = pr.optJSONObject("parameters");
                double hail = num(par, "maxHailSize"), wind = num(par, "maxWindGust");
                boolean hailHit = hailOn && hail >= hailMin, windHit = windOn && wind >= windMin;
                if (!hailHit && !windHit) continue;
                double[] mot = Countdown.motion(pr);
                JSONObject geom = f.optJSONObject("geometry");
                List<String> lines = new ArrayList<>();
                String first = null;
                for (Countdown.Target tg : ts) {
                    boolean in = false;
                    in = geom == null || AlertJob.inGeometry(geom, tg.lon, tg.lat);
                    double[] r = mot != null ? Countdown.approach(mot, tg.lat, tg.lon, t) : null;
                    boolean hit = r != null && r[2] > 0 && (ends <= 0 || r[2] <= ends + 600_000L);
                    if (!in && !hit) continue;
                    if (first == null) first = tg.name;
                    lines.add(hit ? "could reach " + tg.name + " " + eta(r) : tg.name + " is inside the warning");
                    if (lines.size() == 3) break;
                }
                if (first == null) continue;
                String key = Events.key(pr) + "|" + (hailHit ? "h" : "") + (windHit ? "w" : "") + "|" + first;
                if (!firstTime(c, "hzSeen", key)) continue;
                String what = hailHit ? "Hail up to " + fmtHail(hail) + " in" + (windHit ? " and " + Notifier.speed(c, wind) + " gusts" : "")
                        : Notifier.speed(c, wind) + " wind gusts";
                StringBuilder text = new StringBuilder(cap(String.join("; ", lines))).append(".");
                if (hailHit) text.append(" Move cars into a garage or under cover, and stay away from windows.");
                else text.append(" Secure loose outdoor items and stay away from windows.");
                if (ends > 0) text.append(" Warning until ").append(hm(ends)).append(".");
                notify(c, 4700 + (key.hashCode() & 0x3f), what + " heading for " + first, text.toString(),
                        ev.contains("Tornado") ? "shelter" : "alerts", hailHit ? 0xFF2FD47A : 0xFF3FB6FF);
            } catch (Exception ignored) {
            }
        }
    }

    static String fmtHail(double h) {
        return String.format(Locale.US, "%.2f", h);
    }

    static String cap(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static boolean inRing(List<double[]> ring, double lat, double lon) {
        boolean in = false;
        for (int i = 0, j = ring.size() - 1; i < ring.size(); j = i++) {
            double yi = ring.get(i)[0], xi = ring.get(i)[1], yj = ring.get(j)[0], xj = ring.get(j)[1];
            if ((yi > lat) != (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) in = !in;
        }
        return in;
    }

    /** SPC mesoscale discussions that say a watch is likely for an area holding your location. Checks at most every 4 minutes. */
    static void spc(Context c) {
        long t = System.currentTimeMillis();
        if (t - p(c).getLong("mdAt", 0) < 4 * 60_000L || !p(c).getBoolean("mdOn", true)) return;
        try {
            Http.Result r = Http.get(MD_URL, 10_000, 20_000);
            if (r.code != 200) return;
            p(c).edit().putLong("mdAt", t).apply();
            List<Countdown.Target> ts = Countdown.targets(c, null);
            String[] items = r.body.split("<item>");
            for (int i = 1; i < items.length; i++) {
                String it = items[i];
                Matcher num = Pattern.compile("SPC MD (\\d+)").matcher(it);
                if (!num.find()) continue;
                String md = num.group(1);
                String txt = it.replaceAll("(?i)<br\\s*/?>", "\n").replaceAll("<[^>]+>", "").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">");
                Matcher pm = Pattern.compile("Probability of Watch Issuance\\.\\.\\.(\\d+)", Pattern.CASE_INSENSITIVE).matcher(txt);
                int prob = pm.find() ? Integer.parseInt(pm.group(1)) : 0;
                Matcher cm = Pattern.compile("Concerning\\.\\.\\.([\\s\\S]*?)\\n\\s*\\n", Pattern.CASE_INSENSITIVE).matcher(txt);
                String conc = cm.find() ? cm.group(1).replaceAll("\\s+", " ").trim() : "";
                boolean likely = prob >= 40 || conc.toLowerCase(Locale.US).contains("watch likely");
                if (!likely) continue;
                Matcher lm = Pattern.compile("LAT\\.\\.\\.LON\\s+([\\d\\s]+)").matcher(txt);
                if (!lm.find()) continue;
                String[] ns = lm.group(1).trim().split("\\s+");
                List<double[]> ring = new ArrayList<>();
                for (String s : ns) {
                    if (s.length() != 8) continue;
                    double la = Integer.parseInt(s.substring(0, 4)) / 100.0, lo = Integer.parseInt(s.substring(4)) / 100.0;
                    if (lo < 50) lo += 100;
                    ring.add(new double[]{la, -lo});
                }
                if (ring.size() < 3) continue;
                List<String> hit = new ArrayList<>();
                for (Countdown.Target tg : ts) if (inRing(ring, tg.lat, tg.lon)) hit.add(tg.name);
                if (hit.isEmpty() || !firstTime(c, "mdSeen", md)) continue;
                Matcher sm = Pattern.compile("SUMMARY\\.\\.\\.([\\s\\S]*?)\\n\\s*\\n").matcher(txt);
                String sum = sm.find() ? sm.group(1).replaceAll("\\s+", " ").trim() : "";
                String kind = conc.toLowerCase(Locale.US).contains("tornado watch") ? "tornado watch"
                        : conc.toLowerCase(Locale.US).contains("severe thunderstorm watch") ? "severe thunderstorm watch" : "watch";
                String title = "SPC heads-up: " + kind + " likely" + (prob > 0 ? " (" + prob + "%)" : "") + " · " + String.join(", ", hit.subList(0, Math.min(3, hit.size())));
                String text = "SPC Mesoscale Discussion " + md + " covers " + String.join(", ", hit) + "." + (sum.isEmpty() ? "" : " " + sum)
                        + " This comes before any watch: get your plan ready.";
                notify(c, 4800 + (md.hashCode() & 0x3f), title, text, "meso", 0xFFFF8A1F);
            }
        } catch (Exception ignored) {
        }
    }

    /**
     * NOAA nowCOAST lightning strike density (15-minute, about 5-mile cells, from ground networks):
     * flags activity within about 10 miles of each place. Checks at most every 5 minutes.
     */
    static void lightning(Context c) {
        long t = System.currentTimeMillis();
        if (t - p(c).getLong("ltgAt", 0) < 5 * 60_000L) return;
        List<Countdown.Target> ts = Countdown.targets(c, null);
        if (ts.isEmpty()) return;
        try {
            double minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
            for (Countdown.Target tg : ts) {
                minLat = Math.min(minLat, tg.lat);
                maxLat = Math.max(maxLat, tg.lat);
                minLon = Math.min(minLon, tg.lon);
                maxLon = Math.max(maxLon, tg.lon);
            }
            minLat -= 0.2;
            maxLat += 0.2;
            minLon -= 0.25;
            maxLon += 0.25;
            int w = (int) Math.max(16, Math.min(600, Math.ceil((maxLon - minLon) * 56)));
            int h = (int) Math.max(16, Math.min(600, Math.ceil((maxLat - minLat) * 69)));
            String url = LTG_WMS + "?service=WMS&version=1.3.0&request=GetMap&layers=ldn_lightning_strike_density&styles=&format=image/png&transparent=true&crs=CRS:84"
                    + String.format(Locale.US, "&bbox=%.4f,%.4f,%.4f,%.4f&width=%d&height=%d", minLon, minLat, maxLon, maxLat, w, h);
            byte[] png = Http.bytes(url, 10_000, 20_000);
            p(c).edit().putLong("ltgAt", t).apply();
            if (png == null) return;
            Bitmap bm = BitmapFactory.decodeByteArray(png, 0, png.length);
            if (bm == null) return;
            double mx = (maxLon - minLon) * 56 / bm.getWidth(), my = (maxLat - minLat) * 69 / bm.getHeight();
            JSONArray near = new JSONArray();
            double nearest = 99;
            String nearBy = "";
            for (Countdown.Target tg : ts) {
                int px = (int) Math.round((tg.lon - minLon) / (maxLon - minLon) * bm.getWidth());
                int py = (int) Math.round((maxLat - tg.lat) / (maxLat - minLat) * bm.getHeight());
                int rx = (int) Math.ceil(10 / mx), ry = (int) Math.ceil(10 / my);
                double best = 99;
                for (int dy = -ry; dy <= ry; dy++) {
                    for (int dx = -rx; dx <= rx; dx++) {
                        int x = px + dx, y = py + dy;
                        if (x < 0 || y < 0 || x >= bm.getWidth() || y >= bm.getHeight()) continue;
                        double mi = Math.hypot(dx * mx, dy * my);
                        if (mi > 10 || mi >= best) continue;
                        if ((bm.getPixel(x, y) >>> 24) > 0) best = mi;
                    }
                }
                if (best < 99) {
                    if (best < nearest) {
                        nearest = best;
                        nearBy = tg.name;
                    }
                    JSONArray one = new JSONArray();
                    one.put(tg.name);
                    one.put(Math.max(1, Math.round(best)));
                    near.put(one);
                    long last = p(c).getLong("ltgNote:" + tg.name, 0);
                    if (p(c).getBoolean("ltgOn", true) && t - last > 30 * 60_000L) {
                        p(c).edit().putLong("ltgNote:" + tg.name, t).apply();
                        notify(c, 4900 + (tg.name.hashCode() & 0x3f), "Lightning about " + Math.max(1, Math.round(best)) + " mi from " + tg.name,
                                "NOAA lightning data shows strikes within about 10 miles in the last 15 minutes. Head indoors and wait 30 minutes after the last thunder.",
                                "weather", 0xFFFFD23F);
                    }
                }
            }
            // 4.4: the 30-minute rule. Remember the last strike within 10 miles, and say when it has been 30 minutes.
            android.content.SharedPreferences pp = p(c);
            if (near.length() > 0) pp.edit().putLong("ltgLast", t).putInt("ltgLastMi", (int) Math.max(1, Math.round(nearest))).putString("ltgLastBy", nearBy).apply();
            long last = pp.getLong("ltgLast", 0);
            if (near.length() == 0 && last > 0 && t - last >= 30 * 60_000L && t - last < 3 * 3_600_000L && pp.getLong("ltgClearFor", 0) != last) {
                pp.edit().putLong("ltgClearFor", last).apply();
                if (pp.getBoolean("ltgClear", true)) notify(c, 4899, "Lightning all clear",
                        "No lightning within 10 miles of " + pp.getString("ltgLastBy", "you") + " since " + hm(last) + ". Safe to head back outside.", "weather", 0xFF4FD6A6);
            }
            JSONObject res = new JSONObject();
            res.put("t", t);
            res.put("near", near);
            if (last > 0) res.put("last", last).put("lastMi", pp.getInt("ltgLastMi", 0)).put("lastBy", pp.getString("ltgLastBy", ""));
            p(c).edit().putString("ltg", res.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** Everything above, each guarded so one failure never blocks the others. */
    static void scan(Context c, JSONArray feats) {
        try {
            warnings(c, feats);
        } catch (Exception ignored) {
        }
        try {
            spc(c);
        } catch (Exception ignored) {
        }
        try {
            lightning(c);
        } catch (Exception ignored) {
        }
    }
}
