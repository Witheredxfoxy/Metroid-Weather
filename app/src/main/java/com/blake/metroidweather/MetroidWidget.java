package com.blake.metroidweather;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** "Metroid Weather" widget (4 x 2 by default; adapts when resized). Drawing lives in WidgetUI. */
public class MetroidWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        // Only this provider's widgets: the background check already redraws every size together.
        WidgetUI.updateIds(c, m, ids, getClass());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        WidgetUI.update(c, m, id, getClass(), null);
    }

    /** Redraw every Metroid Weather widget, all sizes. */
    static void refresh(Context c) {
        WidgetUI.updateAll(c);
    }
}
