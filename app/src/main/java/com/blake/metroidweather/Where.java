package com.blake.metroidweather;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Current location: the phone's own location, used as the app's one location when
 * the person picks it. A fix is saved with the county, the nearest town and the NWS
 * forecast link from the NWS points service.
 */
final class Where {
    /** A fix older than this is not used (with location allowed only while open, the last fix stands in). */
    static final long MAX_AGE = 24 * 3_600_000L;

    interface Done {
        void fix(JSONObject me);
    }

    private Where() {
    }

    static boolean enabled(Context c) {
        return AlertJob.prefs(c).getBoolean("follow", false);
    }

    static void setEnabled(Context c, boolean on) {
        AlertJob.prefs(c).edit().putBoolean("follow", on).apply();
    }

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean background(Context c) {
        if (!allowed(c)) return false;
        return Build.VERSION.SDK_INT < 29
                || c.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    /** "none", "fore" (while the app or Storm mode is open) or "bg" (all the time). */
    static String level(Context c) {
        return !allowed(c) ? "none" : background(c) ? "bg" : "fore";
    }

    static JSONObject saved(Context c) {
        try {
            String s = AlertJob.prefs(c).getString("me", null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    /** The saved fix if Follow me is on and the fix is recent enough to act on. */
    static JSONObject usable(Context c) {
        if (!enabled(c)) return null;
        JSONObject me = saved(c);
        if (me == null || System.currentTimeMillis() - me.optLong("t") > MAX_AGE) return null;
        return me;
    }

    static String providerFor(LocationManager lm) {
        if (Build.VERSION.SDK_INT >= 31 && lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)) return LocationManager.FUSED_PROVIDER;
        if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) return LocationManager.NETWORK_PROVIDER;
        if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) return LocationManager.GPS_PROVIDER;
        return null;
    }

    /** Newest location the phone already knows, without waiting. Null when not allowed right now. */
    static Location lastKnown(Context c) {
        if (!allowed(c)) return null;
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm == null) return null;
        Location best = null;
        String[] ps = Build.VERSION.SDK_INT >= 31
                ? new String[]{LocationManager.FUSED_PROVIDER, LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}
                : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER};
        for (String p : ps) {
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            } catch (Exception ignored) {
            }
        }
        return best;
    }

    /** Ask for a fresh fix (up to about 20 seconds), then save it. done runs on a background thread. */
    static void locate(final Context c, final Done done) {
        final AtomicBoolean finished = new AtomicBoolean(false);
        final Handler main = new Handler(Looper.getMainLooper());
        final Runnable fallback = () -> {
            if (finished.getAndSet(true)) return;
            new Thread(() -> done.fix(update(c, lastKnown(c)))).start();
        };
        try {
            // A good fix from the last 2 minutes (any app's) is used as is: no extra work for the location hardware.
            Location recent = lastKnown(c);
            if (recent != null && System.currentTimeMillis() - recent.getTime() < 120_000L && recent.hasAccuracy() && recent.getAccuracy() <= 250f) {
                finished.set(true);
                new Thread(() -> done.fix(update(c, recent))).start();
                return;
            }
            LocationManager lm = c.getSystemService(LocationManager.class);
            String p = lm == null || !allowed(c) ? null : providerFor(lm);
            if (p == null) {
                fallback.run();
                return;
            }
            final LocationListener once = new LocationListener() {
                @Override
                public void onLocationChanged(Location l) {
                    try {
                        lm.removeUpdates(this);
                    } catch (Exception ignored) {
                    }
                    if (finished.getAndSet(true)) return;
                    new Thread(() -> done.fix(update(c, l))).start();
                }

                @Override
                public void onStatusChanged(String provider, int status, Bundle extras) {
                }

                @Override
                public void onProviderEnabled(String provider) {
                }

                @Override
                public void onProviderDisabled(String provider) {
                }
            };
            lm.requestLocationUpdates(p, 0L, 0f, once, Looper.getMainLooper());
            main.postDelayed(() -> {
                try {
                    lm.removeUpdates(once);
                } catch (Exception ignored) {
                }
                fallback.run();
            }, 20_000L);
        } catch (Exception e) {
            fallback.run();
        }
    }

    /** Use the newest known location if it is newer than the saved one. Network call: background threads only. */
    static JSONObject refresh(Context c) {
        if (!enabled(c)) return null;
        try {
            Location l = lastKnown(c);
            JSONObject me = saved(c);
            if (l != null && (me == null || l.getTime() > me.optLong("t") + 20_000L)) update(c, l);
        } catch (Exception ignored) {
        }
        return usable(c);
    }

    /** Save a fix. Looks up county and nearest town when the phone moved more than a mile. */
    static synchronized JSONObject update(Context c, Location l) {
        JSONObject old = saved(c);
        if (l == null) return old;
        try {
            JSONObject me = new JSONObject();
            me.put("lat", Math.round(l.getLatitude() * 1e5) / 1e5);
            me.put("lon", Math.round(l.getLongitude() * 1e5) / 1e5);
            me.put("acc", Math.round(l.getAccuracy()));
            me.put("t", l.getTime() > 0 ? Math.min(l.getTime(), System.currentTimeMillis()) : System.currentTimeMillis());
            boolean moved = old == null || !old.has("same")
                    || miles(old.optDouble("lat"), old.optDouble("lon"), l.getLatitude(), l.getLongitude()) > 1.0;
            if (!moved) {
                me.put("name", old.optString("name"));
                me.put("same", old.optString("same"));
                me.put("county", old.optString("county"));
                me.put("fc", old.optString("fc"));
            } else {
                lookup(me);
            }
            AlertJob.prefs(c).edit().putString("me", me.toString()).apply();
            return me;
        } catch (Exception e) {
            return old;
        }
    }

    /** NWS points: county zone (for SAME code) and the nearest town's name. */
    private static void lookup(JSONObject me) {
        try {
            Http.Result r = Http.get(String.format(java.util.Locale.US, "https://api.weather.gov/points/%.4f,%.4f",
                    me.getDouble("lat"), me.getDouble("lon")), 10_000, 15_000);
            if (r.code != 200) return;
            JSONObject p = new JSONObject(r.body).getJSONObject("properties");
            String county = p.optString("county", "");
            String zone = county.substring(county.lastIndexOf('/') + 1);
            String fips = stateFips(zone.length() >= 2 ? zone.substring(0, 2) : "");
            if (fips != null && zone.length() == 6) me.put("same", "0" + fips + zone.substring(3));
            JSONObject rel = p.optJSONObject("relativeLocation");
            JSONObject rp = rel != null ? rel.optJSONObject("properties") : null;
            if (rp != null) me.put("name", rp.optString("city"));
            me.put("county", zone);
            me.put("fc", p.optString("forecast", ""));
        } catch (Exception ignored) {
        }
    }

    private static final String FIPS = "AL01AK02AZ04AR05CA06CO08CT09DE10DC11FL12GA13HI15ID16IL17IN18IA19KS20KY21LA22ME23MD24MA25"
            + "MI26MN27MS28MO29MT30NE31NV32NH33NJ34NM35NY36NC37ND38OH39OK40OR41PA42RI44SC45SD46TN47TX48UT49VT50VA51WA53WV54WI55WY56"
            + "AS60GU66MP69PR72VI78";

    /** State postal code to FIPS (for county SAME codes). */
    static String stateFips(String st) {
        if (st == null || st.length() != 2) return null;
        for (int i = 0; i + 4 <= FIPS.length(); i += 4) if (FIPS.startsWith(st, i)) return FIPS.substring(i + 2, i + 4);
        return null;
    }

    static double miles(double la1, double lo1, double la2, double lo2) {
        double k = Math.cos(Math.toRadians((la1 + la2) / 2));
        return Math.hypot((lo2 - lo1) * k * 69.1, (la2 - la1) * 69.1);
    }

    /** One line for notifications: "you (near Norman)". */
    static String label(JSONObject me) {
        String n = me == null ? "" : me.optString("name", "");
        return n.isEmpty() ? "you" : "you (near " + n + ")";
    }
}
