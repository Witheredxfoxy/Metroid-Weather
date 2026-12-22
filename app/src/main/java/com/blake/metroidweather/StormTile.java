package com.blake.metroidweather;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * 4.6: a Storm mode tile for the pull-down Quick Settings. Off: opens the app and starts Storm mode for 6 hours
 * (a foreground service has to start from the app). On: turns it off right there.
 */
public class StormTile extends TileService {
    @Override
    public void onStartListening() {
        show();
    }

    @Override
    public void onClick() {
        if (StormService.until(this) > System.currentTimeMillis()) {
            StormService.stop(this);
            show();
            return;
        }
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("tab", "alerts").putExtra("autostorm", System.currentTimeMillis() + 6 * 3_600_000L);
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startActivityAndCollapse(PendingIntent.getActivity(this, 4812, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            } else {
                startActivityAndCollapse(i);
            }
        } catch (Exception e) {
            MetroidApp.record(this, "storm tile", e);
        }
    }

    private void show() {
        Tile t = getQsTile();
        if (t == null) return;
        long u = StormService.until(this);
        boolean on = u > System.currentTimeMillis();
        t.setState(on ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel("Storm mode");
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle(on ? "Until " + Notifier.hm(this).format(new java.util.Date(u)) : "Off");
        t.updateTile();
    }
}
