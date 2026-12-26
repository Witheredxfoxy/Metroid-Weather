package com.blake.metroidweather;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Posts high-priority alert notifications that open the Alerts tab. */
final class Notifier {
    static final String CHANNEL = "alerts";
    static final String STORM = "storm";
    static final String BRIEF = "briefing";
    static final String TORNADO = "tornado";
    static final String COUNTDOWN = "countdown";
    static final String HAZARD = "hazard";
    static final String QUIET = "quiet";
    static final String UPDATES = "updates";
    static final String RAIN = "rain";
    static final String GROUP = "metroid-alerts";
    static final int ALARM_ID = 4500, SUMMARY_ID = 4399, SNOOZE_ID = 4398;

    private Notifier() {
    }

    static void ensureChannel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Weather alerts",
                NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("New NWS watches, warnings and advisories for your location");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
        NotificationChannel st = new NotificationChannel(STORM, "Storm mode status", NotificationManager.IMPORTANCE_LOW);
        st.setDescription("Shown while Storm mode checks for alerts every minute");
        nm.createNotificationChannel(st);
        NotificationChannel br = new NotificationChannel(BRIEF, "Morning briefing", NotificationManager.IMPORTANCE_DEFAULT);
        br.setDescription("Daily forecast summary at the time you choose");
        nm.createNotificationChannel(br);
        NotificationChannel tw = new NotificationChannel(TORNADO, "Tornado warning alarm", NotificationManager.IMPORTANCE_HIGH);
        tw.setDescription("Loud alarm when a tornado warning or emergency covers your location");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        tw.setSound(sound, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        tw.enableVibration(true);
        tw.setVibrationPattern(new long[]{0, 900, 400, 900, 400, 900});
        tw.setBypassDnd(true);
        tw.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(tw);
        NotificationChannel cd = new NotificationChannel(COUNTDOWN, "Storm arrival countdown", NotificationManager.IMPORTANCE_HIGH);
        cd.setDescription("Live timer on the lock screen while a storm warning covers your location");
        cd.setSound(null, null);
        cd.enableVibration(true);
        cd.setVibrationPattern(new long[]{0, 250, 120, 250});
        cd.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(cd);
        NotificationChannel hz = new NotificationChannel(HAZARD, "Hail, wind, lightning and SPC heads-ups", NotificationManager.IMPORTANCE_HIGH);
        hz.setDescription("Hail or damaging wind in warnings for your location, lightning within about 10 miles, and SPC 'watch likely' discussions");
        hz.enableVibration(true);
        hz.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(hz);
        NotificationChannel q = new NotificationChannel(QUIET, "Snoozed alerts (silent)", NotificationManager.IMPORTANCE_LOW);
        q.setDescription("Watches, advisories and heads-ups that arrive while you've snoozed alerts. Warnings still sound.");
        nm.createNotificationChannel(q);
        NotificationChannel rn = new NotificationChannel(RAIN, "Rain arriving", NotificationManager.IMPORTANCE_DEFAULT);
        rn.setDescription("Rain or snow about to start at your location, from NOAA radar");
        nm.createNotificationChannel(rn);
        NotificationChannel up = new NotificationChannel(UPDATES, "App updates", NotificationManager.IMPORTANCE_DEFAULT);
        up.setDescription("A new version of Metroid Weather was installed or needs a tap");
        nm.createNotificationChannel(up);
    }

    /** Rain about to start; tapping opens the Briefing. */
    static void rain(Context c, String title, String text) {
        if (!allowed(c)) return;
        ensureChannel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification n = new Notification.Builder(c, RAIN)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .setTimeoutAfter(75 * 60_000L)
                .setContentIntent(openApp(c, "weather", 15))
                .build();
        nm.notify(RainAlert.NOTE_ID, n);
    }

    /** App update notices; tapping opens the app on the given tab. */
    static void cancelUpdate(Context c) {
        try {
            c.getSystemService(NotificationManager.class).cancel(Updater.NOTE_ID);
        } catch (Exception ignored) {
        }
    }

    static void update(Context c, String title, String text, String tab) {
        updateTap(c, title, text, openApp(c, tab, 14));
    }

    static void updateTap(Context c, String title, String text, PendingIntent tap) {
        if (!allowed(c)) return;
        ensureChannel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        nm.notify(Updater.NOTE_ID, new Notification.Builder(c, UPDATES)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFF5CC9EA)
                .setAutoCancel(true)
                .setContentIntent(tap)
                .build());
    }

    /** Clock style from the app's Units setting (12- or 24-hour). */
    static volatile boolean H24 = false;

    static SimpleDateFormat hm(Context c) {
        H24 = AlertJob.prefs(c).getBoolean("u24", false);
        return new SimpleDateFormat(H24 ? "H:mm" : "h:mm a", Locale.US);
    }

    /** A speed given in mph, in the app's chosen unit. */
    static String speed(Context c, double mph) {
        String u = AlertJob.prefs(c).getString("uW", "mph");
        return "kmh".equals(u) ? Math.round(mph * 1.609344) + " km/h" : "ms".equals(u) ? Math.round(mph * 0.44704) + " m/s" : Math.round(mph) + " mph";
    }

    /** A Fahrenheit temperature in the app's chosen unit. */
    static String temp(Context c, int f) {
        return "C".equals(AlertJob.prefs(c).getString("uT", "F")) ? Math.round((f - 32) * 5 / 9.0) + "°C" : f + "°";
    }

    /** "Snooze 1 h" and quiet hours quiet watches, advisories and heads-ups; warnings always come through. */
    static boolean snoozed(Context c) {
        return System.currentTimeMillis() < AlertJob.prefs(c).getLong("snoozeUntil", 0) || quietHours(c);
    }

    /** Inside the user's nightly quiet hours (for example 10 PM to 7 AM), if turned on. */
    static boolean quietHours(Context c) {
        android.content.SharedPreferences p = AlertJob.prefs(c);
        if (!p.getBoolean("qOn", false)) return false;
        java.util.Calendar k = java.util.Calendar.getInstance();
        int m = k.get(java.util.Calendar.HOUR_OF_DAY) * 60 + k.get(java.util.Calendar.MINUTE), a = p.getInt("qFrom", 22 * 60), b = p.getInt("qTo", 7 * 60);
        return a == b ? false : a < b ? m >= a && m < b : m >= a || m < b;
    }

    static void snooze(Context c, long until) {
        AlertJob.prefs(c).edit().putLong("snoozeUntil", until).apply();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (until <= System.currentTimeMillis()) {
            nm.cancel(SNOOZE_ID);
            return;
        }
        if (!allowed(c)) return;
        ensureChannel(c);
        String t = hm(c).format(new Date(until));
        nm.notify(SNOOZE_ID, new Notification.Builder(c, QUIET)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Alerts snoozed until " + t)
                .setContentText("Watches, advisories and heads-ups arrive silently. Warnings still sound.")
                .setColor(0xFF5CC9EA)
                .setOngoing(false)
                .setTimeoutAfter(Math.max(1000L, until - System.currentTimeMillis()))
                .setContentIntent(openApp(c, "alerts", 12))
                .addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Resume now",
                        broadcast(c, ActionReceiver.RESUME, 0, 13)).build())
                .build());
    }

    static PendingIntent broadcast(Context c, String action, int id, int req) {
        Intent i = new Intent(c, ActionReceiver.class).setAction(action).putExtra("id", id);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /**
     * One notification per NWS event (same id for its updates), with Radar, Snooze 1 h and Share buttons,
     * grouped with the other alerts. Quiet (silent channel) while snoozed, except warnings.
     */
    static void alert(Context c, int id, String title, String text, String share, int lv) {
        alert(c, id, title, text, share, lv, false);
    }

    /** IDs of this app's notifications still in the shade. */
    static java.util.Set<Integer> showing(Context c) {
        java.util.Set<Integer> out = new java.util.HashSet<>();
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) for (StatusBarNotification sb : nm.getActiveNotifications()) out.add(sb.getId());
        } catch (Exception ignored) {
        }
        return out;
    }

    /** update: refresh the text of a notification already showing, without sound or vibration. */
    static void alert(Context c, int id, String title, String text, String share, int lv, boolean update) {
        alert(c, id, title, text, share, lv, update, false);
    }

    /** silent: always the quiet channel (no sound even if the earlier one was dismissed). */
    static void alert(Context c, int id, String title, String text, String share, int lv, boolean update, boolean silent) {
        alert(c, id, title, text, share, lv, update, silent, null);
    }

    /** sms: a "Text" button that opens your messaging app with this text ready (places you watch). */
    static void alert(Context c, int id, String title, String text, String share, int lv, boolean update, boolean silent, String sms) {
        if (!allowed(c)) return;
        ensureChannel(c);
        boolean quiet = silent || (lv < 3 && snoozed(c));
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, share);
        PendingIntent sh = PendingIntent.getActivity(c, id, Intent.createChooser(send, "Share alert"),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        int color = lv >= 4 ? 0xFFD05CFF : lv == 3 ? 0xFFFF4646 : lv == 2 ? 0xFFFF8A1F : 0xFFFFD23F;
        Notification n = new Notification.Builder(c, quiet ? QUIET : CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(color)
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setGroup(GROUP)
                .setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
                .setOnlyAlertOnce(update)
                .setContentIntent(openApp(c, "alerts", 20 + (id & 0xff)))
                .addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Radar",
                        openApp(c, "radar", 300 + (id & 0xff))).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Snooze 1 h",
                        broadcast(c, ActionReceiver.SNOOZE, id, 600 + (id & 0xff))).build())
                .addAction(sms != null ? new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Text",
                        PendingIntent.getActivity(c, 900 + (id & 0xff), new Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("smsto:")).putExtra("sms_body", sms),
                                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build()
                        : new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat), "Share", sh).build())
                .build();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(id, n);
    }

    /** A watch or warning is over: same sound as when it came (silent channel when quiet), in the place its notification had. */
    static void ended(Context c, int id, String title, String text, String share, String sms, boolean quiet) {
        if (!allowed(c)) return;
        ensureChannel(c);
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, share);
        Icon ic = Icon.createWithResource(c, R.drawable.ic_stat);
        Notification.Builder b = new Notification.Builder(c, quiet ? QUIET : CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFF5CC9EA)
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setGroup(GROUP)
                .setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
                .setTimeoutAfter(6 * 3_600_000L)
                .setContentIntent(openApp(c, "alerts", 20 + (id & 0xff)))
                .addAction(new Notification.Action.Builder(ic, "Radar", openApp(c, "radar", 300 + (id & 0xff))).build());
        if (sms != null) {
            b.addAction(new Notification.Action.Builder(ic, "Text", PendingIntent.getActivity(c, 900 + (id & 0xff),
                    new Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("smsto:")).putExtra("sms_body", sms), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
        } else {
            b.addAction(new Notification.Action.Builder(ic, "Share", PendingIntent.getActivity(c, id, Intent.createChooser(send, "Share alert"),
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build());
        }
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(id, b.build());
    }

    /** Summary for the alert group: shown when two or more alerts are in the shade. */
    static void summary(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || !allowed(c)) return;
        List<String> lines = new ArrayList<>();
        try {
            for (StatusBarNotification sb : nm.getActiveNotifications()) {
                Notification n = sb.getNotification();
                if (sb.getId() == SUMMARY_ID || n == null || !GROUP.equals(n.getGroup())) continue;
                CharSequence t = n.extras == null ? null : n.extras.getCharSequence(Notification.EXTRA_TITLE);
                if (t != null) lines.add(t.toString());
            }
        } catch (Exception e) {
            return;
        }
        if (lines.size() < 2) {
            nm.cancel(SUMMARY_ID);
            return;
        }
        ensureChannel(c);
        Notification.InboxStyle box = new Notification.InboxStyle().setSummaryText(lines.size() + " alerts");
        for (String l : lines) box.addLine(l);
        nm.notify(SUMMARY_ID, new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(lines.size() + " weather alerts")
                .setContentText(lines.get(0))
                .setStyle(box)
                .setColor(0xFFFF8A1F)
                .setGroup(GROUP)
                .setGroupSummary(true)
                .setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
                .setOnlyAlertOnce(true)
                .setAutoCancel(true)
                .setContentIntent(openApp(c, "alerts", 19))
                .build());
    }

    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 33
                || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static PendingIntent openApp(Context c, String tab, int req) {
        Intent open = new Intent(c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (tab != null) open.putExtra("tab", tab);
        return PendingIntent.getActivity(c, req, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Tornado alarm: loud, repeats until opened or silenced, and opens the shelter screen. */
    static void alarm(Context c, String title, String text) {
        if (!allowed(c)) return;
        ensureChannel(c);
        PendingIntent shelter = openApp(c, "shelter", 5);
        Notification n = new Notification.Builder(c, TORNADO)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFFFF4646)
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(shelter)
                .setFullScreenIntent(shelter, true)
                .build();
        n.flags |= Notification.FLAG_INSISTENT;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(ALARM_ID, n);
    }

    static void silence(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(ALARM_ID);
    }

    static boolean canFullScreen(Context c) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm == null || nm.canUseFullScreenIntent();
    }

    static void briefing(Context c, String title, String text, String big) {
        if (!allowed(c)) return;
        ensureChannel(c);
        Notification n = new Notification.Builder(c, BRIEF)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(big))
                .setColor(0xFF5CC9EA)
                .setAutoCancel(true)
                .setContentIntent(openApp(c, "weather", 3))
                .build();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(4401, n);
    }

    static void show(Context c, int id, String title, String text) {
        if (!allowed(c)) return;
        ensureChannel(c);
        Intent open = new Intent(c, MainActivity.class)
                .putExtra("tab", "alerts")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFFFF8A1F)
                .setCategory(Notification.CATEGORY_EVENT)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(pi)
                .build();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(id, n);
    }
}
