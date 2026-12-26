package com.blake.metroidweather;

import android.app.Application;
import android.content.Context;
import android.os.Build;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Saves the details of any crash so the next launch can show them in the app,
 * which makes problems on a real phone diagnosable without a computer.
 */
public class MetroidApp extends Application {
    private static final String KEY = "crash";

    @Override
    public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            save(this, "crash on thread " + thread.getName(), error, true);
            if (previous != null) previous.uncaughtException(thread, error);
        });
        nightNow = WidgetLook.night(this);
    }

    private boolean nightNow;

    /** When the phone switches between its light and dark mode, widgets that follow it are redrawn. */
    @Override
    public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        boolean n = WidgetLook.night(this);
        if (n == nightNow) return;
        nightNow = n;
        try {
            if ("system".equals(WidgetFx.look(this).optString("th"))) WidgetUI.updateAll(this);
        } catch (Exception e) {
            record(this, "widget look", e);
        }
    }

    /** Counts a normal, quiet event (like Android closing the page renderer in the background). */
    static void bump(Context c, String key) {
        try {
            android.content.SharedPreferences p = c.getSharedPreferences("metroid", Context.MODE_PRIVATE);
            p.edit().putInt("n:" + key, p.getInt("n:" + key, 0) + 1).apply();
        } catch (Throwable ignored) {
        }
    }

    static int count(Context c, String key) {
        try {
            return c.getSharedPreferences("metroid", Context.MODE_PRIVATE).getInt("n:" + key, 0);
        } catch (Throwable e) {
            return 0;
        }
    }

    /** Records a problem that was caught, so the app kept running. */
    static void record(Context c, String where, Throwable error) {
        save(c, "recovered: " + where, error, false);
    }

    private static void save(Context c, String where, Throwable error, boolean now) {
        try {
            StringBuilder sb = new StringBuilder();
            sb.append(new SimpleDateFormat("MMM d h:mm a", Locale.US).format(new Date()))
                    .append(" · ").append(Build.MODEL)
                    .append(" · Android ").append(Build.VERSION.RELEASE)
                    .append(" · app ").append(version(c)).append('\n').append(where).append('\n');
            if (error != null) {
                StringWriter sw = new StringWriter();
                error.printStackTrace(new PrintWriter(sw));
                sb.append(sw);
            }
            String s = sb.length() > 6000 ? sb.substring(0, 6000) : sb.toString();
            android.content.SharedPreferences.Editor ed =
                    c.getSharedPreferences("metroid", Context.MODE_PRIVATE).edit().putString(KEY, s);
            if (now) ed.commit();
            else ed.apply();
        } catch (Throwable ignored) {
        }
    }

    /** The installed version name from the app's own package info, e.g. "1.7". */
    static String version(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    static String lastCrash(Context c) {
        return c.getSharedPreferences("metroid", Context.MODE_PRIVATE).getString(KEY, "");
    }

    static void clearCrash(Context c) {
        c.getSharedPreferences("metroid", Context.MODE_PRIVATE).edit().remove(KEY).apply();
    }
}
