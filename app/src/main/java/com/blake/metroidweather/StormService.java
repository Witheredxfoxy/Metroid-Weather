package com.blake.metroidweather;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Storm mode: while the person has it switched on, check NWS for new alerts at your location
 * even with the app closed: every minute when a warning is close, every 3 minutes otherwise.
 * Turns itself off at the chosen time.
 */
public class StormService extends Service {
    static final String STOP = "com.blake.metroidweather.STORM_STOP";
    static final int NOTE_ID = 4300;
    static final long EVERY = 60_000L, CALM = 180_000L;
    private static volatile boolean running = false;

    private HandlerThread thread;
    private Handler handler;
    private PowerManager.WakeLock lock;
    private long lastCheck = 0;
    private LocationManager lm;
    private String locProvider;
    private long locEvery;
    private final LocationListener follow = new LocationListener() {
        @Override
        public void onLocationChanged(Location l) {
            final Location fix = l;
            if (handler != null) handler.post(() -> Where.update(getApplicationContext(), fix));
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

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (System.currentTimeMillis() >= until(StormService.this)) {
                stopSelf();
                return;
            }
            try {
                AlertJob.check(getApplicationContext());
                lastCheck = System.currentTimeMillis();
                Ended.run(getApplicationContext());
            } catch (Exception ignored) {
            }
            try {
                RainAlert.run(getApplicationContext(), 5);
            } catch (Exception ignored) {
            }
            try {
                NotificationManager nm = getSystemService(NotificationManager.class);
                if (nm != null) nm.notify(NOTE_ID, note());
            } catch (Exception ignored) {
            }
            followAt(fast(StormService.this) ? EVERY : CALM);
            handler.postDelayed(this, fast(StormService.this) ? EVERY : CALM);
        }
    };

    /** Every minute while a storm or flood watch or warning covers your location; otherwise every 3 minutes. */
    static boolean fast(Context c) {
        return AlertJob.prefs(c).getBoolean("stormFast", true);
    }

    static long until(Context c) {
        return AlertJob.prefs(c).getLong("stormUntil", 0);
    }

    static boolean isRunning() {
        return running;
    }

    static void start(Context c, int hours) {
        long end = System.currentTimeMillis() + Math.max(1, Math.min(24, hours)) * 3_600_000L;
        AlertJob.prefs(c).edit().putLong("stormUntil", end).apply();
        c.startForegroundService(new Intent(c, StormService.class));
    }

    static void stop(Context c) {
        AlertJob.prefs(c).edit().putLong("stormUntil", 0).apply();
        c.stopService(new Intent(c, StormService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notifier.ensureChannel(this);
        if (intent != null && STOP.equals(intent.getAction())) {
            AutoStorm.userStopped(this);
            AlertJob.prefs(this).edit().putLong("stormUntil", 0).apply();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        Notification n = note();
        boolean withLocation = false;
        if (Build.VERSION.SDK_INT >= 34) {
            if (Where.enabled(this) && Where.allowed(this)) {
                try {
                    startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE | ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
                    withLocation = true;
                } catch (Exception e) {
                    startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                }
            } else {
                startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            }
        } else {
            startForeground(NOTE_ID, n);
            withLocation = Where.enabled(this) && Where.allowed(this);
        }
        long left = until(this) - System.currentTimeMillis();
        if (left <= 0) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (lock == null) {
            PowerManager pm = getSystemService(PowerManager.class);
            if (pm != null) {
                lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "metroidweather:storm");
                lock.setReferenceCounted(false);
            }
        }
        if (lock != null) lock.acquire(left + EVERY);
        if (thread == null) {
            thread = new HandlerThread("storm-mode");
            thread.start();
            handler = new Handler(thread.getLooper());
            handler.post(tick);
        }
        if (withLocation && lm == null) {
            try {
                lm = getSystemService(LocationManager.class);
                locProvider = lm == null ? null : Where.providerFor(lm);
                if (locProvider == null) lm = null;
                else followAt(fast(this) ? EVERY : CALM);
            } catch (Exception e) {
                lm = null;
            }
        }
        return START_NOT_STICKY;
    }

    /** Location updates as often as the alert checks: every minute near a watch or warning, every 3 minutes otherwise. */
    private synchronized void followAt(long every) {
        if (lm == null || locProvider == null || every == locEvery) return;
        try {
            if (locEvery > 0) lm.removeUpdates(follow);
            lm.requestLocationUpdates(locProvider, every, 150f, follow, thread.getLooper());
            locEvery = every;
        } catch (Exception e) {
            MetroidApp.record(this, "storm mode location", e);
        }
    }

    private Notification note() {
        SimpleDateFormat f = Notifier.hm(this);
        long end = until(this);
        boolean auto = AlertJob.prefs(this).getBoolean("stormAuto", false);
        String why = AlertJob.prefs(this).getString("autoWhy", "");
        String text = (auto && !why.isEmpty() ? "Started for " + why + ". " : "")
                + (fast(this) ? "Watch or warning here: checking NWS every minute" : "Checking NWS every 3 minutes (every minute during a watch or warning here)")
                + (lm != null ? ", following your location," : "") + " until " + f.format(new Date(end))
                + (lastCheck > 0 ? ". Last check " + f.format(new Date(lastCheck)) + "." : ".");
        PendingIntent off = PendingIntent.getService(this, 1,
                new Intent(this, StormService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, Notifier.STORM)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(auto ? "Storm mode on (auto)" : "Storm mode on")
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFFFF8A1F)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(Notifier.openApp(this, "alerts", 4))
                .addAction(new Notification.Action.Builder(
                        Icon.createWithResource(this, R.drawable.ic_stat), "Turn off", off).build())
                .build();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (lm != null) {
            try {
                lm.removeUpdates(follow);
            } catch (Exception ignored) {
            }
            lm = null;
        }
        if (handler != null) handler.removeCallbacksAndMessages(null);
        if (thread != null) thread.quitSafely();
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
