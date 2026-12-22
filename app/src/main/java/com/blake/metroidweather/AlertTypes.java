package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Which NWS alerts send a notification, from the Settings switches: by level (warnings,
 * watches, advisories, statements) and by type (severe storms, flooding, winter, ...).
 * Tornado warnings and emergencies, extreme wind warnings and flash flood emergencies always
 * notify. Every alert still shows in the app either way.
 */
final class AlertTypes {
    private AlertTypes() {
    }

    static String level(String ev) {
        if (ev.contains("Warning") || ev.contains("Emergency")) return "warn";
        if (ev.contains("Watch")) return "watch";
        if (ev.contains("Advisory")) return "adv";
        return "other";
    }

    static String category(String ev) {
        String e = ev.toLowerCase(java.util.Locale.US);
        if (e.contains("tornado") || e.contains("severe thunderstorm") || e.contains("extreme wind")) return "severe";
        if (e.contains("hurricane") || e.contains("tropical") || e.contains("storm surge") || e.contains("typhoon") || e.contains("tsunami")
                || e.contains("coastal") || e.contains("lakeshore") || e.contains("beach") || e.contains("rip current") || e.contains("surf")) return "tropical";
        if (e.contains("flood") || e.contains("hydrologic")) return "flood";
        if (e.contains("fog") || e.contains("smoke") || e.contains("dust") || e.contains("air quality") || e.contains("air stagnation") || e.contains("ashfall")) return "air";
        if (e.contains("wind chill") || e.contains("heat") || e.contains("cold") || e.contains("freeze") || e.contains("frost")) return "temp";
        if (e.contains("winter") || e.contains("blizzard") || e.contains("ice") || e.contains("snow") || e.contains("sleet") || e.contains("freezing")
                || e.contains("avalanche")) return "winter";
        if (e.contains("fire") || e.contains("red flag")) return "fire";
        if (e.contains("wind")) return "wind";
        return "other";
    }

    /** Life-threatening alerts that always notify (and sound the alarm when it's on). */
    static boolean always(String ev) {
        return AlertJob.alarmWorthy(ev);
    }

    static boolean wants(Context c, String ev) {
        if (always(ev)) return true;
        SharedPreferences p = AlertJob.prefs(c);
        return p.getBoolean("lv_" + level(ev), true) && p.getBoolean("cat_" + category(ev), true);
    }
}
