package com.blake.metroidweather;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 4.6: while a watch or warning covers you or a place you watch, a backup timer runs the alert check every
 * 10 minutes in case Android delays the regular 15-minute background job. It stops when nothing is active.
 */
public class BackupTimer extends BroadcastReceiver {
    static final long EVERY = 10 * 60_000L;

    static void update(Context c, boolean active) {
        try {
            AlarmManager am = c.getSystemService(AlarmManager.class);
            if (am == null) return;
            PendingIntent pi = PendingIntent.getBroadcast(c, 4811, new Intent(c, BackupTimer.class),
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            if (!active || !AlertJob.isEnabled(c)) {
                am.cancel(pi);
                return;
            }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + EVERY, pi);
        } catch (Exception ignored) {
        }
    }

    static boolean active(Context c) {
        return AlertJob.prefs(c).getInt("metroLv", 0) >= 2 || Watch.active(c);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        final Context c = ctx.getApplicationContext();
        final PendingResult done = goAsync();
        new Thread(() -> {
            try {
                if (System.currentTimeMillis() - AlertJob.prefs(c).getLong("checkAt", 0) > 8 * 60_000L) AlertJob.check(c);
            } catch (Exception ignored) {
            }
            try {
                Watch.check(c);
            } catch (Exception ignored) {
            }
            update(c, active(c));
            done.finish();
        }).start();
    }
}
