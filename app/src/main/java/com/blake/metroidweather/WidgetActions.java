package com.blake.metroidweather;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The widget's refresh arrow: a new reading, radar check and redraw in the background. */
public class WidgetActions extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (i == null || !WidgetUI.REFRESH.equals(i.getAction())) return;
        final Context app = c.getApplicationContext();
        AlertJob.prefs(app).edit().putLong("wRefresh", System.currentTimeMillis()).apply();
        WidgetUI.updateAll(app);
        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                WxNow.refresh(app, true);
                RainAlert.run(app, 1);
                TempBar.update(app);
            } catch (Exception e) {
                MetroidApp.record(app, "widget refresh", e);
            } finally {
                AlertJob.prefs(app).edit().putLong("wRefresh", 0).apply();
                WidgetUI.updateAll(app);
                pending.finish();
            }
        }).start();
    }
}
