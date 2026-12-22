package com.blake.metroidweather;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;

/** "Metroid Weather forecast" widget (4 x 3 by default; adapts when resized). Drawing lives in WidgetUI. */
public class MetroidWidgetLarge extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        // Only this provider's widgets: the background check already redraws every size together.
        WidgetUI.updateIds(c, m, ids, getClass());
    }

    static boolean installed(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m == null ? null : m.getAppWidgetIds(new ComponentName(c, MetroidWidgetLarge.class));
            return ids != null && ids.length > 0;
        } catch (Exception e) {
            return false;
        }
    }

    static void refresh(Context c) {
        WidgetUI.updateAll(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        WidgetUI.update(c, m, id, getClass(), null);
    }

    /** "Rain in about 20 min" from the last radar nowcast, if it is recent. */
    static String rainLine(Context c) {
        try {
            JSONObject r = new JSONObject(AlertJob.prefs(c).getString("nowcast", "{}"));
            long chk = r.optLong("checked", 0), now = System.currentTimeMillis();
            if (now - chk > 40 * 60_000L || !r.has("series")) return "";
            int age = (int) ((now - chk) / 60_000L), s0 = r.optInt("now"), st = r.optInt("start", -1), end = r.optInt("end", -1);
            if (s0 > 0) return Nowcast.WORDS[Math.min(4, s0)] + " rain now" + (end > 0 && end - age > 0 ? ", ending in about " + (end - age) + " min" : "");
            if (st > 0 && st - age > 0) return "Rain in about " + (st - age) + " min";
            return "No rain in the next hour";
        } catch (Exception e) {
            return "";
        }
    }
}
