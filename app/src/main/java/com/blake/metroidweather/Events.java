package com.blake.metroidweather;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * NWS sends a new message every time a warning is updated or extended. This treats all of
 * them as one event (VTEC office.phenomena.significance.number) and only re-alerts when it
 * gets worse.
 */
final class Events {
    static final String NEW = "new", UP = "up", MORE = "more", ME = "me";
    private static final Pattern VTEC = Pattern.compile("/[OTEX]\\.([A-Z]{3})\\.([A-Z]{4})\\.([A-Z]{2})\\.([A-Z])\\.(\\d{4})\\.");
    /** How long an event is remembered after it leaves the feed (so a brief gap doesn't re-alert). */
    static final long KEEP = 3 * 3_600_000L;

    private Events() {
    }

    static final class Decision {
        String why;
        final List<String> added = new ArrayList<>();
        String upWhat = "";
    }

    /** Event key: VTEC (KOUN.TO.W.0042), else the first message it updates, else its own id. */
    static String key(JSONObject p) {
        JSONObject par = p.optJSONObject("parameters");
        JSONArray v = par == null ? null : par.optJSONArray("VTEC");
        if (v != null) {
            String fallback = null;
            for (int i = 0; i < v.length(); i++) {
                Matcher m = VTEC.matcher(v.optString(i));
                if (!m.find()) continue;
                String k = m.group(2) + "." + m.group(3) + "." + m.group(4) + "." + m.group(5);
                // An upgrade message carries the old event (UPG/CAN) and the new one: key on the new one.
                if (!m.group(1).matches("UPG|CAN|EXP")) return k;
                if (fallback == null) fallback = k;
            }
            if (fallback != null) return fallback;
        }
        JSONArray refs = p.optJSONArray("references");
        String best = null, bestSent = null;
        if (refs != null) {
            for (int i = 0; i < refs.length(); i++) {
                JSONObject r = refs.optJSONObject(i);
                if (r == null) continue;
                String id = r.optString("identifier", ""), sent = r.optString("sent", "");
                if (id.isEmpty()) continue;
                if (bestSent == null || sent.compareTo(bestSent) < 0) {
                    best = id;
                    bestSent = sent;
                }
            }
        }
        return best != null ? best : p.optString("id");
    }

    /** Kind of alert regardless of office and number: "FA.Y" (flood advisory), "SV.W", ... or the event name. */
    static String kind(JSONObject p) {
        JSONObject par = p.optJSONObject("parameters");
        JSONArray v = par == null ? null : par.optJSONArray("VTEC");
        String fallback = null;
        if (v != null) {
            for (int i = 0; i < v.length(); i++) {
                Matcher m = VTEC.matcher(v.optString(i));
                if (!m.find()) continue;
                String k = m.group(3) + "." + m.group(4);
                if (!m.group(1).matches("UPG|CAN|EXP")) return k;
                if (fallback == null) fallback = k;
            }
        }
        return fallback != null ? fallback : p.optString("event", "");
    }

    /**
     * Kinds that NWS often issues one after another for the same place during a long event
     * (flood advisories, flood warnings and watches, hydrologic statements, other advisories and
     * statements): a new one soon after another of the same kind replaces it quietly instead of
     * sounding again. Never for flash flood, tornado, severe thunderstorm or other warnings and
     * watches that mean a new threat.
     */
    static boolean collapsible(String kind, String ev, int lv) {
        if (AlertJob.alarmWorthy(ev) || lv >= 4 || kind.startsWith("FF.")) return false;
        if (kind.startsWith("FA.") || kind.startsWith("FL.") || kind.startsWith("HY.")) return true;
        return lv <= 1;
    }

    /** Another event of this kind notified within the window and seen within it (still active or just ended). */
    static boolean recentSameKind(JSONObject state, String key, String kind, long now, long window) {
        Iterator<String> it = state.keys();
        while (it.hasNext()) {
            String k = it.next();
            if (k.equals(key)) continue;
            JSONObject s = state.optJSONObject(k);
            if (s == null || !kind.equals(s.optString("k", ""))) continue;
            if (s.optLong("n", 0) > 0 && now - s.optLong("t", 0) < window) return true;
        }
        return false;
    }

    /** 0 base, 1 tornado observed, 2 considerable or destructive damage threat, 4 catastrophic. */
    static int severity(JSONObject p) {
        JSONObject par = p.optJSONObject("parameters");
        if (par == null) return 0;
        int s = 0;
        for (String k : new String[]{"tornadoDamageThreat", "thunderstormDamageThreat", "flashFloodDamageThreat"}) {
            JSONArray a = par.optJSONArray(k);
            if (a == null) continue;
            for (int i = 0; i < a.length(); i++) {
                String v = a.optString(i).toUpperCase(java.util.Locale.US);
                if (v.contains("CATASTROPHIC")) s = Math.max(s, 4);
                else if (v.contains("CONSIDERABLE") || v.contains("DESTRUCTIVE")) s = Math.max(s, 2);
            }
        }
        JSONArray d = par.optJSONArray("tornadoDetection");
        if (d != null && d.optString(0).toUpperCase(java.util.Locale.US).contains("OBSERVED")) s += 1;
        return s;
    }

    private static boolean has(JSONArray a, String s) {
        if (a == null) return false;
        for (int i = 0; i < a.length(); i++) if (s.equals(a.optString(i))) return true;
        return false;
    }

    /**
     * Record this message under its event and say whether it deserves a notification:
     * NEW (first time), UP (worse), ME (now covers you), MORE (covers more saved places), or null.
     */
    static Decision decide(JSONObject state, String key, String event, int lv, int sev, List<String> cov, boolean mine, long now) throws Exception {
        Decision d = new Decision();
        JSONObject s = state.optJSONObject(key);
        if (s == null) {
            d.why = NEW;
            s = new JSONObject();
        } else {
            JSONArray had = s.optJSONArray("cov");
            for (String n : cov) if (!has(had, n)) d.added.add(n);
            int plv = s.optInt("lv", 0), psev = s.optInt("sev", 0);
            if (lv > plv || sev > psev || (!event.equals(s.optString("ev", event)) && lv >= plv)) {
                d.why = UP;
                if (lv >= 4 && plv < 4) d.upWhat = event.contains("Emergency") ? "Now a " + event.toLowerCase(java.util.Locale.US) + "." : "Now a particularly dangerous situation.";
                else if (sev >= 4 && psev < 4) d.upWhat = "Damage threat raised to catastrophic.";
                else if (sev >= 2 && psev < 2) d.upWhat = "Damage threat raised to considerable.";
                else if ((sev & 1) == 1 && (psev & 1) == 0) d.upWhat = "Tornado now observed, not just radar indicated.";
                else d.upWhat = "Upgraded to " + event + ".";
            } else if (mine && !s.optBoolean("me", false)) {
                d.why = ME;
            } else if (!d.added.isEmpty()) {
                d.why = MORE;
            }
        }
        JSONArray all = s.optJSONArray("cov");
        if (all == null) all = new JSONArray();
        for (String n : cov) if (!has(all, n)) all.put(n);
        s.put("cov", all);
        s.put("lv", Math.max(lv, s.optInt("lv", 0)));
        s.put("sev", Math.max(sev, s.optInt("sev", 0)));
        s.put("me", s.optBoolean("me", false) || mine);
        s.put("ev", event);
        s.put("t", now);
        state.put(key, s);
        return d;
    }

    /** Forget events that left the feed more than KEEP ago. */
    static void prune(JSONObject state, Set<String> active, long now) {
        List<String> drop = new ArrayList<>();
        Iterator<String> it = state.keys();
        while (it.hasNext()) {
            String k = it.next();
            JSONObject s = state.optJSONObject(k);
            if (s == null || (!active.contains(k) && now - s.optLong("t", 0) > KEEP)) drop.add(k);
        }
        for (String k : drop) state.remove(k);
    }
}
