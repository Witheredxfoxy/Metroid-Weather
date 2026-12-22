package com.blake.metroidweather;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import android.net.Uri;
import org.json.JSONObject;


/**
 * 4.6: update checks only. The app reads the version from the "latest" GitHub release's notes and, when a newer
 * build is out, says so and opens the download in your browser; you install it yourself. The app no longer
 * downloads or installs apps on its own (Play Protect treats self-installing apps from outside the Play Store
 * as harmful), so it doesn't ask for the "install unknown apps" permission any more.
 */
final class Updater {
    static final String REPO = "Witheredxfoxy/Metroid-Weather";
    static final String URL = "https://github.com/" + REPO + "/releases/download/latest/MetroidWeather.apk";
    static final String API = "https://api.github.com/repos/" + REPO + "/releases/tags/latest";
    static final int NOTE_ID = 4390;
    /** Automatic checks at most this often (the app, the background job and Storm mode all ask). */
    static final long AUTO_EVERY = 3 * 3_600_000L;

    private Updater() {
    }

    static SharedPreferences p(Context c) {
        return AlertJob.prefs(c);
    }

    /** "Tell me about updates" (the old autoUpdate switch). */
    static boolean auto(Context c) {
        return p(c).getBoolean("autoUpdate", true);
    }

    static long installedCode(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    static String installedName(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Kept for the settings page: installing is now done by you, from the browser download. */
    static boolean canInstall(Context c) {
        return true;
    }

    static JSONObject result(Context c, String state, String msg) {
        JSONObject o = new JSONObject();
        try {
            o.put("state", state).put("msg", msg).put("have", installedName(c)).put("at", System.currentTimeMillis());
            p(c).edit().putString("updLast", o.toString()).apply();
        } catch (Exception ignored) {
        }
        return o;
    }

    /** Opens the APK download in the browser. */
    static Intent downloadIntent() {
        return new Intent(Intent.ACTION_VIEW, Uri.parse(URL)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    /**
     * Ask GitHub which version the latest release holds (CI writes "versionCode: N" and "versionName: X" into the
     * release notes). userAsked: from the Settings button; otherwise automatic and throttled. Background threads only.
     * The install argument is ignored: nothing is ever installed by the app.
     */
    static synchronized JSONObject check(Context c, boolean install, boolean userAsked) {
        SharedPreferences pr = p(c);
        long now = System.currentTimeMillis();
        if (!userAsked && (!auto(c) || now - pr.getLong("updCheckAt", 0) < AUTO_EVERY)) return null;
        pr.edit().putLong("updCheckAt", now).apply();
        try {
            Http.Result r = Http.get(API);
            if (r.code == 404) return result(c, "error", "No release published yet.");
            if (r.code != 200) return result(c, "error", "GitHub answered " + r.code + ".");
            String notes = new JSONObject(r.body).optString("body", "");
            java.util.regex.Matcher mc = java.util.regex.Pattern.compile("versionCode:\\s*(\\d+)").matcher(notes);
            java.util.regex.Matcher mn = java.util.regex.Pattern.compile("versionName:\\s*([0-9][0-9.]*)").matcher(notes);
            if (!mc.find()) return result(c, "error", "The release doesn't say its version yet. Open GitHub to check.");
            long code = Long.parseLong(mc.group(1)), have = installedCode(c);
            String name = mn.find() ? mn.group(1) : String.valueOf(code);
            if (code <= have) {
                Notifier.cancelUpdate(c);
                return result(c, "current", "You have the newest version (" + installedName(c) + ").");
            }
            if (!userAsked && pr.getLong("updToldCode", 0) != code) {
                pr.edit().putLong("updToldCode", code).apply();
                Notifier.updateTap(c, "Metroid Weather " + name + " is ready",
                        "Tap to download it, then open the file to install. Your settings and data stay.",
                        PendingIntent.getActivity(c, 15, downloadIntent(), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            }
            pr.edit().putLong("updCode", code).putString("updName", name).apply();
            return result(c, "new", "Version " + name + " is ready. Tap Download, then open the file to install it.");
        } catch (Exception e) {
            return result(c, "error", "Couldn't check GitHub: " + e.getMessage());
        }
    }
}
