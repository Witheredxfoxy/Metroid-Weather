package com.blake.metroidweather;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.Icon;

/**
 * Auto Storm mode: a watch (or warning) that covers your location starts
 * Storm mode until it ends, plus 30 minutes. Android 12+ only lets a closed app start it
 * when battery is set to Unrestricted; otherwise a notification asks for one tap.
 */
final class AutoStorm {
    static final long GRACE = 30 * 60_000L, MAX = 12 * 3_600_000L;
    static final int ASK_ID = 4310;

    private AutoStorm() {
    }

    static SharedPreferences p(Context c) {
        return AlertJob.prefs(c);
    }

    static boolean enabled(Context c) {
        return p(c).getBoolean("autoStorm", true);
    }

    /** "tor" tornado only, "svr" tornado + severe storms + flash floods (default), "all" any watch or warning. */
    static String kinds(Context c) {
        return p(c).getString("autoKinds", "svr");
    }

    static boolean tornado(String ev) {
        return ev.contains("Tornado Watch") || ev.contains("Tornado Warning") || ev.contains("Tornado Emergency");
    }

    static boolean triggers(String ev, String kinds) {
        if (tornado(ev)) return true;
        if ("tor".equals(kinds)) return false;
        if (ev.contains("Severe Thunderstorm Watch") || ev.contains("Severe Thunderstorm Warning") || ev.contains("Extreme Wind Warning")
                || ev.contains("Flash Flood Warning") || ev.contains("Flash Flood Emergency")) return true;
        return "all".equals(kinds) && (ev.contains("Watch") || ev.contains("Warning"));
    }

    /**
     * After an alert check: end = latest end of alerts that trigger and cover your spots (0 = none),
     * why = one line for the notification, torWarn = a tornado warning covers your spots.
     */
    static synchronized void apply(Context c, long end, String why, boolean torWarn) {
        long now = System.currentTimeMillis();
        boolean running = StormService.isRunning() && StormService.until(c) > now;
        boolean auto = p(c).getBoolean("stormAuto", false);
        if (end <= 0 || !enabled(c)) {
            // Storm mode this feature started ends 30 minutes after its last trigger is gone.
            if (running && auto && now - p(c).getLong("autoSeenAt", 0) > GRACE) {
                p(c).edit().putBoolean("stormAuto", false).apply();
                try {
                    StormService.stop(c);
                } catch (Exception ignored) {
                }
            }
            return;
        }
        long until = Math.min(Math.max(end, now) + GRACE, now + MAX);
        p(c).edit().putLong("autoSeenAt", now).putString("autoWhy", why).putLong("autoUntil", until).apply();
        if (running) {
            if (until > StormService.until(c)) p(c).edit().putLong("stormUntil", until).apply();
            return;
        }
        // You turned it off during this event: stay off until it ends, unless a tornado warning covers your spots.
        if (now < p(c).getLong("autoMuteUntil", 0) && !torWarn) return;
        p(c).edit().putLong("stormUntil", until).putBoolean("stormAuto", true).putLong("autoMuteUntil", 0).apply();
        try {
            c.startForegroundService(new Intent(c, StormService.class));
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) nm.cancel(ASK_ID);
        } catch (Exception e) {
            // Android blocked a background start (battery optimized): ask for one tap instead.
            p(c).edit().putLong("stormUntil", 0).putBoolean("stormAuto", false).apply();
            if (Hazards.firstTime(c, "autoAsk", why + "|" + (until / 600_000L))) ask(c, why, until);
        }
    }

    /** The user turned Storm mode off: if this feature started it, stay off until the current event ends. */
    static void userStopped(Context c) {
        if (p(c).getBoolean("stormAuto", false)) {
            p(c).edit().putLong("autoMuteUntil", p(c).getLong("autoUntil", 0)).putBoolean("stormAuto", false).apply();
        }
    }

    /** The user started Storm mode: it is theirs now, so the auto rules never shorten it. */
    static void userStarted(Context c) {
        p(c).edit().putBoolean("stormAuto", false).putLong("autoMuteUntil", 0).apply();
    }

    static void ask(Context c, String why, long until) {
        if (!Notifier.allowed(c)) return;
        Notifier.ensureChannel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Intent i = new Intent(c, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("tab", "alerts")
                .putExtra("autostorm", until);
        PendingIntent pi = PendingIntent.getActivity(c, 9, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String text = why + ". Tap to start Storm mode (checks every 1 to 3 minutes until "
                + Hazards.hm(until) + "). To have it start by itself, set battery to Unrestricted in System health.";
        nm.notify(ASK_ID, new Notification.Builder(c, Notifier.HAZARD)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Start Storm mode?")
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFFFF8A1F)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Start Storm mode", pi).build())
                .build());
    }

    /** From the tap-to-start notification (the app is in front, so Android allows the start). */
    static void startFromTap(Context c, long until) {
        long now = System.currentTimeMillis();
        if (until <= now) until = now + 3 * 3_600_000L;
        p(c).edit().putLong("stormUntil", Math.min(until, now + MAX)).putBoolean("stormAuto", true).putLong("autoMuteUntil", 0).apply();
        c.startForegroundService(new Intent(c, StormService.class));
    }
}
