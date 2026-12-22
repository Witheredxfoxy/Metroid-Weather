package com.blake.metroidweather;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Buttons on alert notifications: Snooze 1 h and Resume. */
public class ActionReceiver extends BroadcastReceiver {
    static final String SNOOZE = "com.blake.metroidweather.SNOOZE";
    static final String RESUME = "com.blake.metroidweather.RESUME";

    @Override
    public void onReceive(Context c, Intent i) {
        if (i == null) return;
        try {
            if (SNOOZE.equals(i.getAction())) {
                int id = i.getIntExtra("id", 0);
                NotificationManager nm = c.getSystemService(NotificationManager.class);
                if (nm != null && id != 0) nm.cancel(id);
                Notifier.snooze(c, System.currentTimeMillis() + 3_600_000L);
                Notifier.summary(c);
            } else if (RESUME.equals(i.getAction())) {
                Notifier.snooze(c, 0);
            }
        } catch (Exception e) {
            MetroidApp.record(c, "notification button", e);
        }
    }
}
