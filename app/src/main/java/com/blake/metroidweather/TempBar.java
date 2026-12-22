package com.blake.metroidweather;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.Icon;

import org.json.JSONArray;
import org.json.JSONObject;

/** The current temperature as a status-bar icon, in a quiet notification that stays up. */
final class TempBar {
    static final String CH = "tempbar";
    static final int NOTE_ID = 4700;
    private static String lastSig = "";

    private TempBar() {
    }

    static boolean on(Context c) {
        return AlertJob.prefs(c).getBoolean("tempBar", true);
    }

    static void cancel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTE_ID);
    }

    /** Draw the number as a white-on-transparent bitmap; Android uses its shape for the status-bar icon. */
    static Icon icon(String num) {
        int s = 96;
        Bitmap bm = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFFFFFFFF);
        p.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        p.setTextAlign(Paint.Align.CENTER);
        float size = num.length() <= 2 ? 78 : num.length() == 3 ? 58 : 46;
        p.setTextSize(size);
        while (p.measureText(num) > s - 2 && size > 20) p.setTextSize(size -= 2);
        Paint.FontMetrics fm = p.getFontMetrics();
        cv.drawText(num, s / 2f, s / 2f - (fm.ascent + fm.descent) / 2, p);
        return Icon.createWithBitmap(bm);
    }

    /** Post or refresh from the saved readings (pref "wxnow"). */
    static void update(Context c) {
        if (!on(c)) {
            cancel(c);
            return;
        }
        if (!Notifier.allowed(c)) return;
        JSONObject w = WxNow.cached(c);
        int t = WxNow.tempF(c);
        if (t == Integer.MIN_VALUE) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Temperature in the status bar", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shows the current temperature as a status-bar icon");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        boolean celsius = "C".equals(AlertJob.prefs(c).getString("uT", "F"));
        String num = String.valueOf(celsius ? Math.round((t - 32) * 5 / 9.0) : t);
        String sky = w.optString("sky", "");
        StringBuilder sub = new StringBuilder();
        JSONArray d = w.optJSONArray("days");
        JSONObject d0 = d != null && d.length() > 0 ? d.optJSONObject(0) : null;
        if (d0 != null) {
            if (d0.has("hi")) sub.append("H ").append(Notifier.temp(c, d0.optInt("hi")));
            if (d0.has("lo")) sub.append(sub.length() > 0 ? " · " : "").append("L ").append(Notifier.temp(c, d0.optInt("lo")));
        }
        String place = w.optString("place", "");
        if (!place.isEmpty()) sub.insert(0, place + (sub.length() > 0 ? " · " : ""));
        // Same reading as the one already showing: leave it alone (saves redrawing the status bar every check).
        String sig = num + "|" + sky + "|" + sub;
        if (sig.equals(lastSig) && Notifier.showing(c).contains(NOTE_ID)) return;
        Notification n = new Notification.Builder(c, CH)
                .setSmallIcon(icon(num))
                .setContentTitle(Notifier.temp(c, t) + (sky.isEmpty() ? "" : " · " + sky))
                .setContentText(sub.length() > 0 ? sub.toString() : "Metroid Weather")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_STATUS)
                .setContentIntent(Notifier.openApp(c, "weather", 16))
                .build();
        try {
            nm.notify(NOTE_ID, n);
            lastSig = sig;
        } catch (Exception e) {
            MetroidApp.record(c, "status-bar temperature", e);
        }
    }
}
