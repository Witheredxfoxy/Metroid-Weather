package com.blake.metroidweather;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Lock-screen countdown while a storm warning threatens your location: a live
 * timer to the storm's estimated arrival (or to the end of the warning), updated with
 * every alert check and removed when the warning ends.
 */
final class Countdown {
    static final int BASE_ID = 4600;
    private static final String[] DIRS = {"N", "NE", "E", "SE", "S", "SW", "W", "NW"};

    private Countdown() {
    }

    static boolean enabled(Context c) {
        return AlertJob.prefs(c).getBoolean("countdown", true);
    }

    static final class Target {
        final String name;
        final double lat, lon;
        final String same;

        Target(String name, double lat, double lon, String same) {
            this.name = name;
            this.lat = lat;
            this.lon = lon;
            this.same = same;
        }
    }

    /** The one location (pass null to read it): your current location or the picked city or ZIP. */
    static List<Target> targets(Context c, JSONObject loc) {
        List<Target> out = new ArrayList<>();
        if (loc == null) loc = Loc.active(c);
        if (loc != null && loc.has("lat")) out.add(new Target(cap(Loc.label(c, loc)), loc.optDouble("lat"), loc.optDouble("lon"), loc.optString("same")));
        return out;
    }

    static String cap(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    static long parse(String iso) {
        try {
            return iso == null || iso.isEmpty() ? 0 : OffsetDateTime.parse(iso).toInstant().toEpochMilli();
        } catch (Exception e) {
            return 0;
        }
    }

    static boolean shelterType(String ev) {
        return ev.contains("Tornado Warning") || ev.contains("Tornado Emergency") || ev.contains("Severe Thunderstorm Warning")
                || ev.contains("Extreme Wind Warning") || ev.contains("Flash Flood Warning") || ev.contains("Flash Flood Emergency");
    }

    /** Rebuild the countdown notifications from the current alert list for your location. */
    static synchronized void update(Context c, JSONArray feats) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Set<String> before = new HashSet<>(AlertJob.prefs(c).getStringSet("cd", new HashSet<String>()));
        Set<String> now = new HashSet<>();
        if (enabled(c) && feats != null) {
            Notifier.ensureChannel(c);
            List<Target> ts = targets(c, null);
            long t = System.currentTimeMillis();
            for (int i = 0; i < feats.length() && now.size() < 3; i++) {
                try {
                    JSONObject f = feats.getJSONObject(i), p = f.optJSONObject("properties");
                    if (p == null) continue;
                    String ev = p.optString("event", "");
                    if (!shelterType(ev) || !"Actual".equals(p.optString("status", "Actual")) || "Cancel".equals(p.optString("messageType"))) continue;
                    if (!AlertTypes.wants(c, ev)) continue;
                    long ends = parse(p.optString("ends", "").isEmpty() || "null".equals(p.optString("ends")) ? p.optString("expires") : p.optString("ends"));
                    if (ends > 0 && ends < t) continue;
                    Notification n = build(c, p, f.optJSONObject("geometry"), ts, ends, t);
                    if (n == null) continue;
                    int id = BASE_ID + (Events.key(p).hashCode() & 0x3f);
                    nm.notify(id, n);
                    now.add(String.valueOf(id));
                } catch (Exception ignored) {
                }
            }
        }
        for (String id : before) {
            if (!now.contains(id)) {
                try {
                    nm.cancel(Integer.parseInt(id));
                } catch (Exception ignored) {
                }
            }
        }
        AlertJob.prefs(c).edit().putStringSet("cd", now).apply();
    }

    private static Notification build(Context c, JSONObject p, JSONObject geom, List<Target> ts, long ends, long t) throws Exception {
        String ev = p.optString("event");
        double[] mot = motion(p);
        Target best = null;
        long bestEta = 0;
        double[] bestR = null;
        double bestDist = 0;
        String bestDir = "";
        boolean bestIn = false;
        for (Target tg : ts) {
            boolean in = false;
            // The feed is for the location itself, so a warning with no polygon covers it.
            in = geom == null || AlertJob.inGeometry(geom, tg.lon, tg.lat);
            long eta = 0;
            double dist = 0;
            double[] rCand = null;
            String dir = "";
            if (mot != null) {
                double[] r = approach(mot, tg.lat, tg.lon, t);
                dist = r[0];
                dir = DIRS[(int) Math.round(r[1] / 45.0) % 8];
                if (r[2] > 0) eta = (long) r[2];
                if (eta > 0 && (bestR == null || bestR[2] <= 0 || r[2] < bestR[2])) rCand = r;
            }
            boolean hit = eta > 0 && (ends <= 0 || eta <= ends + 600_000L);
            if (!in && !hit) continue;
            // Prefer the soonest arrival; a place already inside the warning beats one with no arrival time.
            boolean better = best == null
                    || (hit && (bestEta == 0 || eta < bestEta))
                    || (!hit && bestEta == 0 && in && !bestIn);
            if (better) {
                best = tg;
                bestEta = hit ? eta : 0;
                bestR = hit ? rCand : null;
                bestDist = dist;
                bestDir = dir;
                bestIn = in;
            }
        }
        if (best == null) return null;
        SimpleDateFormat hm = Notifier.hm(c);
        boolean tor = ev.contains("Tornado");
        String until = ends > 0 ? hm.format(new Date(ends)) : "";
        String move = mot != null ? "moving " + DIRS[(int) Math.round(((mot[0] + 180) % 360) / 45.0) % 8] + " " + Notifier.speed(c, mot[1]) : "";
        String title = ev + " · " + best.name;
        String text;
        long when;
        String sub;
        if (bestEta > 0) {
            when = bestEta;
            sub = "Storm arrival";
            text = "Could reach " + best.name + " " + (bestR != null ? Hazards.eta(bestR) : "about " + hm.format(new Date(bestEta))) + ". Storm " + Math.round(bestDist) + " mi " + bestDir
                    + (move.isEmpty() ? "" : ", " + move) + "." + (until.isEmpty() ? "" : " Warning until " + until + ".");
        } else {
            when = ends > 0 ? ends : t;
            sub = "Warning ends";
            text = best.name + " is inside the warning" + (until.isEmpty() ? "" : " until " + until) + "."
                    + (move.isEmpty() ? "" : " Storm " + move + ".");
        }
        if (tor) text += " Take shelter now.";
        Notification.Builder b = new Notification.Builder(c, Notifier.COUNTDOWN)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setSubText(sub)
                .setColor(tor ? 0xFFFF4646 : ev.contains("Flood") ? 0xFF2FD47A : 0xFFFFD23F)
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(true)
                .setWhen(when)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setContentIntent(Notifier.openApp(c, tor ? "shelter" : "alerts", 6));
        if (ends > t) b.setTimeoutAfter(ends - t + 60_000L);
        return b.build();
    }

    /** A sample countdown (10 minutes, removed after 2) so the lock-screen look can be checked. */
    static void test(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notifier.ensureChannel(c);
        long t = System.currentTimeMillis(), eta = t + 600_000L;
        String text = "TEST ONLY. Could reach Yukon about " + Notifier.hm(c).format(new Date(eta))
                + ". Storm 9 mi SW, moving NE 37 mph.";
        nm.notify(BASE_ID + 63, new Notification.Builder(c, Notifier.COUNTDOWN)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("TEST · Tornado Warning · Yukon")
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setSubText("Storm arrival")
                .setColor(0xFFFF4646)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setShowWhen(true)
                .setWhen(eta)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setAutoCancel(true)
                .setTimeoutAfter(120_000L)
                .setContentIntent(Notifier.openApp(c, "settings", 7))
                .build());
    }

    /** {from-direction degrees, speed mph, issued ms, lat0, lon0, lat1, lon1, ...} from the warning's motion line. */
    static double[] motion(JSONObject p) {
        try {
            JSONObject par = p.optJSONObject("parameters");
            JSONArray em = par != null ? par.optJSONArray("eventMotionDescription") : null;
            if (em == null || em.length() == 0) return null;
            String[] parts = em.getString(0).trim().split("\\.\\.\\.");
            if (parts.length < 5) return null;
            long issued = parse(parts[0].trim());
            if (issued <= 0) issued = System.currentTimeMillis();
            double from = Double.parseDouble(parts[2].replace("DEG", "").trim());
            double mph = Double.parseDouble(parts[3].replace("KT", "").trim()) * 1.15078;
            String[] pts = parts[4].trim().split("\\s+");
            double[] out = new double[3 + pts.length * 2];
            out[0] = from;
            out[1] = mph;
            out[2] = issued;
            int n = 0;
            for (String s : pts) {
                String[] ll = s.split(",");
                if (ll.length != 2) continue;
                out[3 + n * 2] = Double.parseDouble(ll[0]);
                out[4 + n * 2] = Double.parseDouble(ll[1]);
                n++;
            }
            if (n == 0) return null;
            double[] trimmed = new double[3 + n * 2];
            System.arraycopy(out, 0, trimmed, 0, trimmed.length);
            return trimmed;
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Straight-line projection of the storm toward a place: {distance mi, bearing from the place
     * to the storm, arrival ms or 0}. Arrival only when the track passes within 8 miles.
     */
    static double[] approach(double[] m, double lat, double lon, long now) {
        double to = Math.toRadians((m[0] + 180) % 360), ux = Math.sin(to), uy = Math.cos(to), mph = m[1];
        double hrs = Math.min(1, Math.max(0, (now - m[2]) / 3_600_000.0));
        double k = Math.cos(Math.toRadians(lat));
        double bestAlong = Double.MAX_VALUE, nearest = Double.MAX_VALUE, nearBearing = 0, hitDist = 0, hitBearing = 0;
        for (int i = 3; i + 1 < m.length; i += 2) {
            double sx = (m[i + 1] - lon) * k * 69.1 + ux * mph * hrs, sy = (m[i] - lat) * 69.1 + uy * mph * hrs;
            double dist = Math.hypot(sx, sy), along = -(sx * ux + sy * uy), cross = Math.abs(sx * uy - sy * ux);
            double bearing = (Math.toDegrees(Math.atan2(sx, sy)) + 360) % 360;
            if (dist < nearest) {
                nearest = dist;
                nearBearing = bearing;
            }
            if (along > 0 && cross <= 8 && along < bestAlong) {
                bestAlong = along;
                hitDist = dist;
                hitBearing = bearing;
            }
        }
        if (bestAlong < Double.MAX_VALUE && mph > 0) {
            // Range: the same track at 20% faster and 20% slower.
            return new double[]{hitDist, hitBearing, now + bestAlong / mph * 3_600_000.0,
                    now + bestAlong / (mph * 1.2) * 3_600_000.0, now + bestAlong / (mph * 0.8) * 3_600_000.0};
        }
        return new double[]{nearest, nearBearing, 0, 0, 0};
    }
}
