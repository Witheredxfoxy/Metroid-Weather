package com.blake.metroidweather;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Runs in the new version right after an update: puts background checks, the morning briefing
 * and a running Storm mode back, then reopens the app (or posts "Updated, tap to open" where
 * Android doesn't let an app reopen itself).
 */
public class UpdatedReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (i == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) return;
        try {
            if (AlertJob.isEnabled(c)) AlertJob.schedule(c);
        } catch (Exception ignored) {
        }
        try {
            MorningReceiver.schedule(c);
            MetroidWidget.refresh(c);
            TempBar.update(c);
        } catch (Exception ignored) {
        }
        try {
            if (StormService.until(c) > System.currentTimeMillis()) c.startForegroundService(new Intent(c, StormService.class));
        } catch (Exception ignored) {
        }
        String name = Updater.installedName(c);
        Updater.result(c, "updated", "Updated to version " + name + ".");
        AlertJob.prefs(c).edit().remove("updInstalling").apply();
        try {
            c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
        } catch (Exception ignored) {
        }
        Notifier.update(c, "Metroid Weather updated to " + name, "Tap to open the new version.", "weather");
    }
}
