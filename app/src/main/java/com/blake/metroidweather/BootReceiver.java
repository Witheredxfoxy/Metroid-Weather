package com.blake.metroidweather;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart: Storm mode ends, the morning briefing alarm is set again. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        try {
            AlertJob.prefs(c).edit().putLong("stormUntil", 0).apply();
            MorningReceiver.schedule(c);
            MetroidWidget.refresh(c);
        } catch (Exception ignored) {
        }
    }
}
