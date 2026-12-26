package com.blake.metroidweather;

import android.app.NotificationManager;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Background check of NWS alerts (about every 15 minutes, Android's minimum for periodic jobs)
 * for the app's one location: your current location or the city or ZIP you picked.
 */
public class AlertJob extends JobService {
    static final int JOB_ID = 4201;
    static final String POINT = "https://api.weather.gov/alerts/active?point=%.4f,%.4f";

    private Thread worker;
    /** True on the background check's own thread: it redraws the widgets once at the end instead of after each step. */
    static final ThreadLocal<Boolean> IN_JOB = new ThreadLocal<>();

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("metroid", Context.MODE_PRIVATE);
    }

    static boolean isEnabled(Context c) {
        return prefs(c).getBoolean("bg", true);
    }

    static void setEnabled(Context c, boolean on) {
        prefs(c).edit().putBoolean("bg", on).apply();
        if (on) schedule(c);
        else cancel(c);
    }

    static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        for (JobInfo j : js.getAllPendingJobs()) {
            if (j.getId() == JOB_ID) return;
        }
        JobInfo info = new JobInfo.Builder(JOB_ID, new ComponentName(c, AlertJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build();
        js.schedule(info);
    }

    static void cancel(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }

    static synchronized void addSeen(Context c, String csv) {
        Set<String> s = new HashSet<>(prefs(c).getStringSet("seen", new HashSet<String>()));
        for (String id : csv.split(",")) {
            if (!id.isEmpty()) s.add(id);
        }
        prefs(c).edit().putStringSet("seen", s).apply();
    }

    @Override
    public boolean onStartJob(final JobParameters params) {
        worker = new Thread(() -> {
            IN_JOB.set(true);
            try {
                check(getApplicationContext());
                Ended.run(getApplicationContext());
            } catch (Exception ignored) {
            }
            Context app = getApplicationContext();
            try {
                WxNow.refresh(app);
                TempBar.update(app);
            } catch (Exception ignored) {
            }
            try {
                Heads.check(app);
            } catch (Exception ignored) {
            }
            try {
                Watch.check(app);
                BackupTimer.update(app, BackupTimer.active(app));
            } catch (Exception ignored) {
            }
            try {
                Aurora.check(app);
            } catch (Exception ignored) {
            }
            try {
                RainAlert.run(app, 10);
            } catch (Exception ignored) {
            }
            try {
                MetroidWidget.refresh(app);
            } catch (Exception ignored) {
            }
            try {
                Updater.check(app, true, false);
            } catch (Exception ignored) {
            }
            jobFinished(params, false);
        });
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return true;
    }

    static synchronized void check(Context c) throws Exception {
        JSONObject loc = Loc.fresh(c);
        if (loc == null) return;
        Http.Result r;
        try {
            r = Http.get(String.format(java.util.Locale.US, POINT, loc.getDouble("lat"), loc.getDouble("lon")));
        } catch (Exception e) {
            Fallback.failed(c, loc);
            throw e;
        }
        if (r.code != 200) {
            Fallback.failed(c, loc);
            return;
        }
        Fallback.ok(c);
        prefs(c).edit().putLong("checkAt", System.currentTimeMillis()).apply();
        process(c, new JSONObject(r.body).getJSONArray("features"), loc);
        BackupTimer.update(c, BackupTimer.active(c));
    }

    /**
     * Everything that follows a fresh alert feed for the location, from the background job, Storm mode
     * or the open app: one notification per event (re-alerting only when it gets worse),
     * the tornado alarm, spoken alerts, Auto Storm mode, countdowns and hail/wind/lightning heads-ups.
     * Returns what was notified, so the open app can show its banner.
     */
    static synchronized JSONArray process(Context c, JSONArray feats, JSONObject loc) throws Exception {
        SharedPreferences pr = prefs(c);
        long now = System.currentTimeMillis();
        String raw = pr.getString("events", null);
        JSONObject state;
        try {
            state = raw == null ? new JSONObject() : new JSONObject(raw);
        } catch (Exception e) {
            state = new JSONObject();
        }
        // First run after updating from 2.2: alerts it already notified stay quiet.
        Set<String> oldSeen = raw == null ? pr.getStringSet("seen", null) : null;
        Set<String> keysNow = new HashSet<>();
        Set<String> events = new LinkedHashSet<>();
        JSONArray out = new JSONArray();
        int level = 0;
        String autoKinds = AutoStorm.kinds(c);
        long autoEnd = 0;
        String autoWhy = null;
        boolean autoTor = false, near = false;
        Set<Integer> showing = Notifier.showing(c);
        Set<Integer> nidsNow = new HashSet<>();
        String label = Loc.label(c, loc);
        List<String> names = new ArrayList<>();
        for (int i = 0; i < feats.length(); i++) {
            JSONObject f = feats.getJSONObject(i), p = f.optJSONObject("properties");
            if (p == null) continue;
            if (!"Actual".equals(p.optString("status")) || "Cancel".equals(p.optString("messageType"))) continue;
            long ends = endOf(p);
            if (ends > 0 && ends < now) continue;
            // The feed is for this one point, so every alert in it covers the location.
            String covered = label;
            String ev = p.optString("event", "Weather alert");
            // Storm mode checks every minute while a storm or flood watch or warning covers the location.
            if (Countdown.shelterType(ev) || ev.matches(".*(Tornado|Severe Thunderstorm|Flash Flood) Watch.*")) near = true;
            if (AutoStorm.triggers(ev, autoKinds)) {
                long e = ends > 0 ? ends : now + 3_600_000L;
                boolean torW = ev.contains("Tornado Warning") || ev.contains("Tornado Emergency");
                if (torW ? !autoTor : !autoTor && (autoWhy == null || e > autoEnd)) autoWhy = ev + " for " + covered;
                autoEnd = Math.max(autoEnd, e);
                autoTor |= torW;
            }
            String key = Events.key(p);
            keysNow.add(key);
            events.add(ev);
            if (StormDays.counts(ev)) StormDays.mark(c, ev);
            int lv = levelOf(ev, p.optString("description", ""), p);
            level = Math.max(level, lv);
            JSONObject prev = state.optJSONObject(key);
            // We said this one was over and it's back: tell you again, with the alarm if it's that kind.
            boolean saidOver = prev != null && prev.has("x");
            if (prev != null) {
                prev.remove("g");
                prev.remove("x");
                prev.remove("q");
            }
            String prevSent = prev == null ? "" : prev.optString("sent", ""), sent = p.optString("sent", "");
            String kind = Events.kind(p);
            boolean collapse = Events.collapsible(kind, ev, lv);
            // Before recording this message: has another alert of the same kind already notified here recently?
            boolean sameKindRecent = collapse && prev == null && Events.recentSameKind(state, key, kind, now, SAME_KIND_WINDOW);
            Events.Decision d = Events.decide(state, key, ev, lv, Events.severity(p), names, false, now);
            if (saidOver && d.why == null) d.why = Events.NEW;
            JSONObject st = state.getJSONObject(key);
            Ended.track(st, p, loc, Loc.gps(c));
            st.put("sent", sent.compareTo(prevSent) > 0 ? sent : prevSent).put("k", kind);
            // One notification per kind for kinds NWS repeats (flood advisories...), one per event otherwise.
            int nid = collapse ? ("kind:" + kind).hashCode() : key.hashCode();
            st.put("nid", nid);
            nidsNow.add(nid);
            long e0 = endOf(p);
            String until0 = e0 > 0 ? " until " + Notifier.hm(c).format(new java.util.Date(e0)) : "";
            String share0 = ev + (covered.isEmpty() ? "" : " for " + covered) + until0 + ". " + p.optString("headline", "") + " (NWS, via Metroid Weather)";
            if (d.why == null) {
                // Same event, nothing worse: quietly refresh its notification (new NWS message, still in the shade).
                if (sent.compareTo(prevSent) > 0 && showing.contains(nid) && AlertTypes.wants(c, ev)) {
                    Notifier.alert(c, nid, ev + (covered.isEmpty() ? "" : " · " + covered), p.optString("headline", p.optString("areaDesc", "")), share0, lv, true);
                }
                continue;
            }
            if (oldSeen != null && oldSeen.contains(p.optString("id"))) continue;
            // Settings: alert levels and types you turned off don't notify (tornado, extreme wind and flash flood emergencies always do).
            if (!AlertTypes.wants(c, ev)) continue;
            if (Events.NEW.equals(d.why) && sameKindRecent) {
                // Another flood advisory (or similar) right after the last one: replace it silently, no sound or speech.
                st.put("n", now);
                Notifier.alert(c, nid, ev + (covered.isEmpty() ? "" : " · " + covered), "Updated: " + p.optString("headline", p.optString("areaDesc", "")), share0, lv, true, true);
                continue;
            }
            st.put("n", now);
            notifyEvent(c, key, nid, p, ev, lv, d, covered, loc);
            out.put(new JSONObject().put("key", key).put("event", ev).put("lv", lv).put("why", d.why).put("cov", covered));
        }
        // Events that left the feed (ended, canceled, or a different location): take their notifications down.
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            java.util.Iterator<String> it = state.keys();
            while (it.hasNext()) {
                String k = it.next();
                JSONObject s = state.optJSONObject(k);
                int nid = s == null ? k.hashCode() : s.optInt("nid", k.hashCode());
                boolean gone = !keysNow.contains(k);
                // The "ended" notice uses the same spot, so leave that one up. Ended.run finds out what happened and says it.
                if (gone && s != null && !s.has("g")) s.put("g", now);
                if (gone && !nidsNow.contains(nid) && showing.contains(nid) && nm != null && (s == null || !s.has("x"))) nm.cancel(nid);
            }
            String ak = pr.getString("alarmKey", "");
            if (!ak.isEmpty() && !keysNow.contains(ak)) {
                Notifier.silence(c);
                pr.edit().putString("alarmKey", "").apply();
            }
        } catch (Exception ignored) {
        }
        Events.prune(state, keysNow, now);
        StringBuilder sb = new StringBuilder();
        for (String e : events) {
            if (sb.length() > 0) sb.append('\n');
            sb.append(e);
        }
        pr.edit().putString("events", state.toString())
                .putStringSet("seen", new HashSet<String>())
                .putString("metroEvents", sb.toString())
                .putInt("metroLv", level)
                .putLong("metroAt", now)
                .putBoolean("stormFast", near)
                .apply();
        try {
            Notifier.summary(c);
        } catch (Exception ignored) {
        }
        try {
            if (!Boolean.TRUE.equals(IN_JOB.get())) MetroidWidget.refresh(c);
        } catch (Exception ignored) {
        }
        try {
            Countdown.update(c, feats);
        } catch (Exception ignored) {
        }
        try {
            AutoStorm.apply(c, autoEnd, autoWhy == null ? "" : autoWhy, autoTor);
        } catch (Exception ignored) {
        }
        Ended.fallback(c, now);
        Hazards.scan(c, feats);
        return out;
    }

    static long endOf(JSONObject p) {
        String endS = p.optString("ends", "");
        return Countdown.parse(endS.isEmpty() || "null".equals(endS) ? p.optString("expires") : endS);
    }

    /** Post (or replace) the event's notification, sound the tornado alarm, and speak it. */
    /** Same-kind alerts within this long of each other count as one ongoing situation. */
    static final long SAME_KIND_WINDOW = 2 * 3_600_000L;

    static void notifyEvent(Context c, String key, int nid, JSONObject p, String ev, int lv, Events.Decision d, String covered, JSONObject loc) {
        // The loud alarm: tornado warnings and emergencies, extreme wind warnings and flash flood emergencies. Never watches.
        boolean tornado = alarmWorthy(ev);
        String headline = p.optString("headline", p.optString("areaDesc", ""));
        String until = "";
        long end = endOf(p);
        if (end > 0) until = " until " + Notifier.hm(c).format(new java.util.Date(end));
        String title, text;
        if (Events.UP.equals(d.why)) {
            title = "UPGRADED: " + ev + (covered.isEmpty() ? "" : " · " + covered);
            text = d.upWhat + " " + headline;
        } else if (Events.ME.equals(d.why)) {
            title = ev + " now covers you";
            text = "Covers " + covered + until + ". " + headline;
        } else if (Events.MORE.equals(d.why)) {
            title = ev + " now covers " + String.join(", ", d.added);
            text = "Covers " + covered + until + ". " + headline;
        } else {
            title = ev + (covered.isEmpty() ? "" : " · " + covered);
            text = headline;
        }
        // 4.6: the backup path already alerted for this warning while NOAA's alert service was down: refresh it quietly.
        if (!Events.UP.equals(d.why) && Fallback.claimed(c, p)) {
            Notifier.alert(c, nid, title, text, ev + (covered.isEmpty() ? "" : " for " + covered) + until + ". " + headline + " (NWS, via Metroid Weather)", lv, true);
            return;
        }
        if (tornado && !covered.isEmpty() && prefs(c).getBoolean("alarm", true)) {
            prefs(c).edit().putString("alarmKey", key).apply();
            boolean flood = ev.contains("Flood");
            Notifier.alarm(c, ev.toUpperCase(java.util.Locale.US) + (flood ? ": MOVE TO HIGHER GROUND" : ": TAKE SHELTER"),
                    (Events.UP.equals(d.why) ? d.upWhat + " " : "") + ev + " covers " + covered + until + "."
                            + (flood ? " Get to higher ground now. Never drive into flood water." : " Take shelter now.") + motionText(c, p));
        }
        String share = ev + (covered.isEmpty() ? "" : " for " + covered) + until + ". " + headline + " (NWS, via Metroid Weather)";
        Notifier.alert(c, nid, title, text, share, lv);
        if (lv < 3 && Notifier.snoozed(c)) return;
        speak(c, p, (Events.UP.equals(d.why) ? "Upgraded. " : "") + ev, covered, loc, tornado);
    }

    static boolean alarmWorthy(String ev) {
        return ev.contains("Tornado Warning") || ev.contains("Tornado Emergency") || ev.contains("Extreme Wind Warning") || ev.contains("Flash Flood Emergency");
    }

    /** Read a newly notified alert aloud when Spoken alerts allow it. */
    static void speak(Context c, JSONObject p, String ev, String covered, JSONObject loc, boolean tornado) {
        try {
            int kind = Speaker.kindOf(ev);
            if (!Speaker.wants(c, kind)) return;
            String endS = p.optString("ends", "");
            long ends = Countdown.parse(endS.isEmpty() || "null".equals(endS) ? p.optString("expires") : endS);
            JSONObject par = p.optJSONObject("parameters");
            String eta = "";
            double[] mot = Countdown.motion(p);
            if (mot != null) {
                long now = System.currentTimeMillis();
                for (Countdown.Target tg : Countdown.targets(c, loc)) {
                    double[] r = Countdown.approach(mot, tg.lat, tg.lon, now);
                    if (r[2] > 0 && (ends <= 0 || r[2] <= ends + 600_000L)) {
                        eta = "The storm could reach " + tg.name + " in about " + Math.max(1, Math.round((r[2] - now) / 60_000.0)) + " minutes";
                        break;
                    }
                }
            }
            Speaker.say(c, Speaker.alertText(ev, covered, ends, Hazards.num(par, "maxHailSize"), Hazards.num(par, "maxWindGust"), eta), kind, tornado);
        } catch (Exception ignored) {
        }
    }

    private static boolean inRing(JSONArray ring, double x, double y) throws Exception {
        boolean in = false;
        for (int i = 0, j = ring.length() - 1; i < ring.length(); j = i++) {
            double xi = ring.getJSONArray(i).getDouble(0), yi = ring.getJSONArray(i).getDouble(1);
            double xj = ring.getJSONArray(j).getDouble(0), yj = ring.getJSONArray(j).getDouble(1);
            if ((yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) in = !in;
        }
        return in;
    }

    private static boolean inPolygon(JSONArray poly, double x, double y) throws Exception {
        if (poly.length() == 0 || !inRing(poly.getJSONArray(0), x, y)) return false;
        for (int h = 1; h < poly.length(); h++) if (inRing(poly.getJSONArray(h), x, y)) return false;
        return true;
    }

    static boolean inGeometry(JSONObject g, double lon, double lat) throws Exception {
        String type = g.optString("type");
        JSONArray co = g.optJSONArray("coordinates");
        if (co == null) return false;
        if ("Polygon".equals(type)) return inPolygon(co, lon, lat);
        if ("MultiPolygon".equals(type)) {
            for (int i = 0; i < co.length(); i++) if (inPolygon(co.getJSONArray(i), lon, lat)) return true;
        }
        return false;
    }

    /** " Storm moving NE at 37 mph." from the warning's TIME...MOT...LOC line, when present. */
    static String motionText(Context c, JSONObject p) {
        try {
            JSONObject par = p.optJSONObject("parameters");
            JSONArray em = par != null ? par.optJSONArray("eventMotionDescription") : null;
            if (em == null || em.length() == 0) return "";
            String[] parts = em.getString(0).split("\\.\\.\\.");
            int from = -1, kt = -1;
            for (String s : parts) {
                if (s.endsWith("DEG")) from = Integer.parseInt(s.replace("DEG", "").trim());
                if (s.endsWith("KT")) kt = Integer.parseInt(s.replace("KT", "").trim());
            }
            if (from < 0 || kt < 0) return "";
            String[] dirs = {"N", "NE", "E", "SE", "S", "SW", "W", "NW"};
            String to = dirs[(int) Math.round(((from + 180) % 360) / 45.0) % 8];
            return " Storm moving " + to + " at " + Notifier.speed(c, kt * 1.15078) + ".";
        } catch (Exception e) {
            return "";
        }
    }

    /** Mission level for an alert, matching the app: advisory 1, watch 2, warning 3, emergency or PDS 4. */
    static int levelOf(String event, String description) {
        return levelOf(event, description, null);
    }

    static int levelOf(String event, String description, JSONObject p) {
        if (event.contains("Emergency") || description.contains("PARTICULARLY DANGEROUS SITUATION")) return 4;
        if (p != null && Events.severity(p) >= 2 && event.contains("Tornado Warning")) return 4;
        if (p != null && Events.severity(p) >= 4) return 4;
        if (event.contains("Warning")) return 3;
        if (event.contains("Watch")) return 2;
        return 1;
    }
}
