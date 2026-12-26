package com.blake.metroidweather;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.provider.Settings;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hosts the Metroid Weather interface (assets/index.html) in a WebView and gives it a
 * native network bridge, so NOAA requests are made by the app itself.
 */
public class MainActivity extends Activity {
    private WebView web;
    private android.widget.FrameLayout root;
    private final ExecutorService pool = Executors.newFixedThreadPool(6);
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean pageReady = false;
    private String pendingTab = null;
    private static long lastRebuild = 0;
    /** True while the screen is in front of the person; a renderer Android closes while it is hidden is rebuilt on return. */
    private boolean shown = false, rebuildOnReturn = false;
    /** The screen the page last reported (tab and radar mode), for problem reports. */
    private static volatile String crumb = "";
    private int baseZoom = 100;
    private static final int REQ_LOC = 8, REQ_BG = 9;

    private void js(final String code) {
        ui.post(() -> {
            if (web != null) web.evaluateJavascript(code, null);
        });
    }

    /** Fresh fix for Follow me; the page gets it through App.me(). */
    private void locateNow() {
        try {
            Where.locate(getApplicationContext(), me -> js("window.App&&App.me&&App.me(" + (me == null ? "null" : me.toString()) + ")"));
        } catch (Exception e) {
            MetroidApp.record(this, "follow me location", e);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == 7) {
            js("window.App&&App.perm&&App.perm('notif')");
            return;
        }
        if (code != REQ_LOC && code != REQ_BG) return;
        if (Where.enabled(this) && Where.allowed(this)) locateNow();
        js("window.App&&App.perm&&App.perm('loc'," + JSONObject.quote(Where.level(this)) + ")");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(0xFF050B10);
        // 4.5: Android 15+ draws apps under the status and navigation bars. Keep the page clear of them
        // (and of the keyboard) by padding the frame around the WebView; the frame's color fills the bars.
        root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xFF050B10);
        root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, ins) -> {
                android.graphics.Insets b = ins.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                android.graphics.Insets k = ins.getInsets(android.view.WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, Math.max(b.bottom, k.bottom));
                return android.view.WindowInsets.CONSUMED;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        baseZoom = s.getTextZoom();
        s.setTextZoom(Math.round(baseZoom * AlertJob.prefs(this).getInt("textScale", 100) / 100f));
       

        web.addJavascriptInterface(new Bridge(), "NativeNet");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if ("file".equals(u.getScheme())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page's renderer died. Android closes it on its own to free memory when the app is out of sight;
                // that is normal, so it is rebuilt quietly when the person comes back. A real crash, or any loss while the
                // app is on screen, is rebuilt now and recorded with what was on screen.
                boolean crashed = Build.VERSION.SDK_INT < 26 || detail.didCrash();
                if (web == view) web = null;
                try {
                    android.view.ViewParent p = view.getParent();
                    if (p instanceof android.view.ViewGroup) ((android.view.ViewGroup) p).removeView(view);
                } catch (Exception ignored) {
                }
                try {
                    view.destroy();
                } catch (Exception ignored) {
                }
                if (!crashed && !shown) {
                    MetroidApp.bump(MainActivity.this, "bgReclaim");
                    rebuildOnReturn = true;
                    return true;
                }
                MetroidApp.record(MainActivity.this, (crashed ? "WebView renderer crashed" : "Android closed the WebView renderer to free memory")
                        + (shown ? " while the app was open" : " in the background")
                        + (crumb.isEmpty() ? "" : " · screen " + crumb)
                        + " · quiet background rebuilds so far: " + MetroidApp.count(MainActivity.this, "bgReclaim"), null);
                if (!shown) {
                    rebuildOnReturn = true;
                    return true;
                }
                long now = System.currentTimeMillis();
                if (now - lastRebuild > 15000) {
                    lastRebuild = now;
                    recreate();
                } else {
                    finish();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (pendingTab != null) {
                    openTab(pendingTab);
                    pendingTab = null;
                }
            }
        });

        String tab = getIntent().getStringExtra("tab");
        if ("shelter".equals(tab)) wake();
        autoStormFrom(getIntent());
        web.loadUrl("file:///android_asset/index.html" + (tab != null ? "#" + tab : ""));

        // Background extras must never stop the app from opening.
        try {
            Notifier.ensureChannel(this);
        } catch (Exception e) {
            MetroidApp.record(this, "notification channel", e);
        }
        try {
            if (AlertJob.isEnabled(this)) AlertJob.schedule(this);
        } catch (Exception e) {
            MetroidApp.record(this, "background alert job", e);
        }
        try {
            MorningReceiver.schedule(this);
            MetroidWidget.refresh(this);
        } catch (Exception e) {
            MetroidApp.record(this, "morning briefing or widget", e);
        }
        try {
            if (Build.VERSION.SDK_INT >= 33 && AlertJob.prefs(this).getBoolean("setupDone", false)
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            }
        } catch (Exception e) {
            MetroidApp.record(this, "notification permission", e);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        autoStormFrom(intent);
        String tab = intent.getStringExtra("tab");
        if (tab == null) return;
        if ("shelter".equals(tab)) wake();
        if (web == null || rebuildOnReturn) {
            // The page is being rebuilt (Android closed it while hidden): the rebuild opens this tab.
            setIntent(intent);
            return;
        }
        if (pageReady) openTab(tab);
        else pendingTab = tab;
    }

    /** The "Start Storm mode?" notification was tapped. */
    private void autoStormFrom(Intent i) {
        try {
            long until = i == null ? 0 : i.getLongExtra("autostorm", 0);
            if (until > 0) {
                i.removeExtra("autostorm");
                AutoStorm.startFromTap(this, until);
            }
        } catch (Exception e) {
            MetroidApp.record(this, "auto storm mode", e);
        }
    }

    /** Show the shelter screen over the lock screen and turn the display on. */
    private void wake() {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
    }

    private void openTab(String tab) {
        if (web == null) return;
        web.evaluateJavascript("window.App&&App.go&&App.go(" + JSONObject.quote(tab) + ")", null);
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        // Light/dark switched on the phone: the "System" theme follows it.
        js("window.App&&App.sysTheme&&App.sysTheme()");
    }

    static final int REQ_SAVE = 41, REQ_OPEN = 42;
    private String pendingSave;

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_SAVE && req != REQ_OPEN) return;
        Uri u = res == RESULT_OK && data != null ? data.getData() : null;
        if (req == REQ_SAVE) {
            boolean ok = false;
            if (u != null && pendingSave != null) {
                try (java.io.OutputStream os = getContentResolver().openOutputStream(u, "wt")) {
                    os.write(pendingSave.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    ok = true;
                } catch (Exception e) {
                    MetroidApp.record(this, "backup save", e);
                }
            }
            pendingSave = null;
            js("window.App&&App.fileDone&&App.fileDone(" + ok + ")");
            return;
        }
        String text = null;
        if (u != null) {
            try (java.io.InputStream in = getContentResolver().openInputStream(u)) {
                java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0 && b.size() < 40_000_000) b.write(buf, 0, n);
                text = b.toString("UTF-8");
            } catch (Exception e) {
                MetroidApp.record(this, "backup open", e);
            }
        }
        js("window.App&&App.restoreFile&&App.restoreFile(" + (text == null ? "null" : JSONObject.quote(text)) + ")");
    }

    @Override
    protected void onResume() {
        super.onResume();
        shown = true;
        if (rebuildOnReturn) {
            rebuildOnReturn = false;
            lastRebuild = System.currentTimeMillis();
            recreate();
            return;
        }
        if (web == null) return;
        web.onResume();
        web.resumeTimers();
        if (pageReady) web.evaluateJavascript("window.App&&App.resume&&App.resume()", null);
        if (!pool.isShutdown()) {
            final Context app = getApplicationContext();
            pool.execute(() -> {
                JSONObject r = Updater.check(app, true, false);
                if (r != null) js("window.App&&App.upd&&App.upd(" + r.toString() + ")");
            });
        }
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.onPause();
            web.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onStop() {
        shown = false;
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** Methods callable from JavaScript as window.NativeNet.*. */
    public class Bridge {
        @JavascriptInterface
        public void get(final String id, final String url) {
            if (pool.isShutdown()) return;
            pool.execute(() -> {
                int code;
                String body;
                try {
                    Http.Result r = Http.get(url);
                    code = r.code;
                    body = r.body;
                } catch (Exception e) {
                    code = -1;
                    body = e.getClass().getSimpleName() + ": " + e.getMessage();
                }
                final String js = "App.net(" + JSONObject.quote(id) + "," + code + "," + JSONObject.quote(body) + ")";
                ui.post(() -> {
                    if (web != null) web.evaluateJavascript(js, null);
                });
            });
        }

        /** Binary GET for model data (GRIB2), handed to JavaScript as base64. */
        @JavascriptInterface
        public void getBin(final String id, final String url) {
            if (pool.isShutdown()) return;
            pool.execute(() -> {
                int code;
                String body;
                try {
                    Http.Bin r = Http.bin(url, 15000, 60000);
                    code = r.code;
                    body = r.data == null ? "" : java.util.Base64.getEncoder().encodeToString(r.data);
                } catch (Exception e) {
                    code = -1;
                    body = e.getClass().getSimpleName() + ": " + e.getMessage();
                }
                final String js = "App.net(" + JSONObject.quote(id) + "," + code + "," + JSONObject.quote(body) + ")";
                ui.post(() -> {
                    if (web != null) web.evaluateJavascript(js, null);
                });
            });
        }

        /** Byte ranges of a big model file (NOAA REFS, ECMWF open data); several ranges come back as one multipart answer. */
        @JavascriptInterface
        public void getBinRange(final String id, final String url, final String range) {
            if (pool.isShutdown()) return;
            pool.execute(() -> {
                int code;
                String body;
                try {
                    Http.Bin r = Http.bin(url, 15000, 120000, range);
                    code = r.code;
                    body = r.data == null ? "" : java.util.Base64.getEncoder().encodeToString(r.data);
                } catch (Exception e) {
                    code = -1;
                    body = e.getClass().getSimpleName() + ": " + e.getMessage();
                }
                final String js = "App.net(" + JSONObject.quote(id) + "," + code + "," + JSONObject.quote(body) + ")";
                ui.post(() -> {
                    if (web != null) web.evaluateJavascript(js, null);
                });
            });
        }

        /** Days a tornado or severe thunderstorm warning covered the location (for forecast scorekeeping). */
        @JavascriptInterface
        public String stormDays() {
            return StormDays.json(MainActivity.this);
        }

        @JavascriptInterface
        public void push(String key, String title, String text) {
            try {
                Notifier.alert(MainActivity.this, key.hashCode(), title, text, title + ". " + text, 3);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "notification", e);
            }
        }

        /** The "it ended" notice, for the test button: same sound, and spoken when spoken alerts are on. */
        @JavascriptInterface
        public void pushEnded(String key, String title, String text, final String say) {
            try {
                final Context app = getApplicationContext();
                Notifier.ended(app, key.hashCode(), title, text, title + ". " + text, null, false);
                if (say != null && !say.isEmpty()) new Thread(() -> Speaker.say(app, say, Speaker.WARNING, false)).start();
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "notification", e);
            }
        }

        @JavascriptInterface
        public void vibrate() {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                v.vibrate(VibrationEffect.createWaveform(new long[]{0, 350, 150, 350}, -1));
            }
        }

        @JavascriptInterface
        public void markSeen(String csv) {
            // 2.3: replaced by alertFeed (one notification per event, shared with the background job).
        }

        /** The open app's fresh alert feed: same handling as the background job; App.notified() gets what was new. */
        @JavascriptInterface
        public void alertFeed(final String json) {
            if (pool.isShutdown()) return;
            final Context app = getApplicationContext();
            pool.execute(() -> {
                try {
                    JSONArray out = AlertJob.process(app, new JSONArray(json), Loc.active(app));
                    js("window.App&&App.notified&&App.notified(" + out.toString() + ")");
                    if (Ended.anyWaiting(app)) Ended.run(app);
                } catch (Exception e) {
                    MetroidApp.record(app, "alert check", e);
                }
            });
        }

        @JavascriptInterface
        public long snoozeUntil() {
            return Notifier.snoozed(MainActivity.this) ? AlertJob.prefs(MainActivity.this).getLong("snoozeUntil", 0) : 0;
        }

        @JavascriptInterface
        public void snooze(int minutes) {
            try {
                Notifier.snooze(MainActivity.this, minutes <= 0 ? 0 : System.currentTimeMillis() + minutes * 60_000L);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "snooze", e);
            }
        }

        /** Light/dark: the phone's current setting, for the "System" theme. */
        @JavascriptInterface
        public boolean systemDark() {
            int m = getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
            return m == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        }

        @JavascriptInterface
        public void setTheme(final boolean light) {
            ui.post(() -> {
                try {
                    if (web != null) web.setBackgroundColor(light ? 0xFFF3F6F8 : 0xFF050B10);
                    if (root != null) root.setBackgroundColor(light ? 0xFFF3F6F8 : 0xFF050B10);
                    if (Build.VERSION.SDK_INT >= 30 && getWindow() != null && getWindow().getInsetsController() != null) {
                        int f = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        getWindow().getInsetsController().setSystemBarsAppearance(light ? f : 0, f);
                    }
                    if (getWindow() != null) {
                        getWindow().setStatusBarColor(light ? 0xFFF3F6F8 : 0xFF050B10);
                        getWindow().setNavigationBarColor(light ? 0xFFF3F6F8 : 0xFF050B10);
                    }
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "theme", e);
                }
            });
        }

        /** First-run checklist: notifications permission (Android 13+). */
        @JavascriptInterface
        public void askNotif() {
            ui.post(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33 && !Notifier.allowed(MainActivity.this)) {
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
                    } else {
                        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                        startActivity(i);
                    }
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "notification permission", e);
                }
            });
        }

        /** Units for the widget and spoken/notification text: "F" or "C". */
        @JavascriptInterface
        public void setUnits(String temp, String wind, boolean h24) {
            AlertJob.prefs(MainActivity.this).edit().putString("uT", "C".equals(temp) ? "C" : "F")
                    .putString("uW", "kmh".equals(wind) || "ms".equals(wind) ? wind : "mph").putBoolean("u24", h24).apply();
        }

        /** Text size as a percent of the phone's own font size (85 to 150). */
        @JavascriptInterface
        public void setTextScale(int pct) {
            final int v = Math.max(85, Math.min(150, pct));
            AlertJob.prefs(MainActivity.this).edit().putInt("textScale", v).apply();
            runOnUiThread(() -> {
                if (web != null) web.getSettings().setTextZoom(Math.round(baseZoom * v / 100f));
            });
        }

        @JavascriptInterface
        public int textScale() {
            return AlertJob.prefs(MainActivity.this).getInt("textScale", 100);
        }

        @JavascriptInterface
        public String version() {
            return MetroidApp.version(MainActivity.this);
        }

        @JavascriptInterface
        public String lastCrash() {
            return MetroidApp.lastCrash(MainActivity.this);
        }

        @JavascriptInterface
        public void clearCrash() {
            MetroidApp.clearCrash(MainActivity.this);
        }

        @JavascriptInterface
        public long stormUntil() {
            return StormService.isRunning() ? StormService.until(MainActivity.this) : 0;
        }

        @JavascriptInterface
        public void stormStart(int hours) {
            try {
                AutoStorm.userStarted(MainActivity.this);
                StormService.start(MainActivity.this, hours);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "storm mode start", e);
            }
        }

        @JavascriptInterface
        public void stormStop() {
            try {
                AutoStorm.userStopped(MainActivity.this);
                StormService.stop(MainActivity.this);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "storm mode stop", e);
            }
        }

        @JavascriptInterface
        public int morning() {
            return AlertJob.prefs(MainActivity.this).getInt("morning", -1);
        }

        @JavascriptInterface
        public void setMorning(int minutes) {
            AlertJob.prefs(MainActivity.this).edit().putInt("morning", minutes).apply();
            try {
                MorningReceiver.schedule(MainActivity.this);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "morning briefing schedule", e);
            }
        }

        @JavascriptInterface
        public void morningNow() {
            final Context app = getApplicationContext();
            new Thread(() -> {
                try {
                    MorningReceiver.post(app);
                } catch (Exception e) {
                    MetroidApp.record(app, "morning briefing", e);
                }
            }).start();
        }

        @JavascriptInterface
        public void setHome(String grid, String name) {
            AlertJob.prefs(MainActivity.this).edit().putString("homeGrid", grid).putString("homeName", name).apply();
        }

        @JavascriptInterface
        public void setWidget(String json) {
            AlertJob.prefs(MainActivity.this).edit().putString("widget", json).apply();
            try {
                JSONObject s = new JSONObject(json);
                if (s.has("Tf")) {
                    WxNow.fromApp(MainActivity.this, s.getInt("Tf"), s.optString("sky", ""));
                    TempBar.update(MainActivity.this);
                }
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "status-bar temperature", e);
            }
            try {
                MetroidWidget.refresh(MainActivity.this);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "widget", e);
            }
        }

        /** Battery state for the app's power-saving: {save: phone battery saver on, level: percent, plug: charging}. */
        @JavascriptInterface
        public String power() {
            try {
                android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
                android.os.BatteryManager bm = getSystemService(android.os.BatteryManager.class);
                return new JSONObject().put("save", pm != null && pm.isPowerSaveMode())
                        .put("level", bm == null ? -1 : bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY))
                        .put("plug", bm != null && bm.isCharging()).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        /** Colors the status bar and the navigation bar to match the page next to them. A light bar gets dark icons. */
        @JavascriptInterface
        public void setBars(final String top, final boolean lightTop, final String bottom, final boolean lightBottom) {
            ui.post(() -> {
                try {
                    int a = android.graphics.Color.parseColor(top), b = android.graphics.Color.parseColor(bottom);
                    // The frame shows only behind the two bars; the page covers the middle, where the colors meet.
                    if (root != null) root.setBackground(new android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TOP_BOTTOM, new int[]{a, a, b, b}));
                    if (getWindow() == null) return;
                    getWindow().setStatusBarColor(a);
                    getWindow().setNavigationBarColor(b);
                    if (Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) {
                        int s = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS, n = android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        getWindow().getInsetsController().setSystemBarsAppearance((lightTop ? s : 0) | (lightBottom ? n : 0), s | n);
                    }
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "bars", e);
                }
            });
        }

        /** The app's look for the widgets: reactive weather theme, decorations, strength, previews, high contrast. */
        @JavascriptInterface
        public void setLook(String json) {
            String old = AlertJob.prefs(MainActivity.this).getString("look", "");
            if (json == null || json.equals(old)) return;
            AlertJob.prefs(MainActivity.this).edit().putString("look", json).apply();
            try {
                MetroidWidget.refresh(MainActivity.this);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "widget look", e);
            }
        }

        @JavascriptInterface
        public void setPlaces(String json) {
            // 2.4: replaced by setLoc (one location).
        }

        /** 4.5: Back up and restore. The page hands over the file's text; Android's file picker saves or opens it. */
        @JavascriptInterface
        public void saveFile(final String name, final String text) {
            pendingSave = text;
            ui.post(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    pendingSave = null;
                    js("window.App&&App.fileDone&&App.fileDone(false)");
                }
            });
        }

        @JavascriptInterface
        public void openFile() {
            ui.post(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                    startActivityForResult(i, REQ_OPEN);
                } catch (Exception e) {
                    js("window.App&&App.restoreFile&&App.restoreFile(null)");
                }
            });
        }

        @JavascriptInterface
        public String exportPrefs() {
            return Backup.export(MainActivity.this);
        }

        @JavascriptInterface
        public boolean importPrefs(String json) {
            return Backup.restore(MainActivity.this, json);
        }

        /** After a restore: start over so alarms, the background check and the widget pick up the restored settings. */
        @JavascriptInterface
        public void restart() {
            ui.post(() -> recreate());
        }

        /** 4.6: the phone maker, for battery steps that match the phone. */
        @JavascriptInterface
        public String maker() {
            return Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        }

        /** 4.6: on mobile data (or another metered network)? Big downloads can wait for Wi-Fi. */
        @JavascriptInterface
        public boolean metered() {
            try {
                android.net.ConnectivityManager cm = getSystemService(android.net.ConnectivityManager.class);
                return cm != null && cm.isActiveNetworkMetered();
            } catch (Exception e) {
                return false;
            }
        }

        /** 4.6: the open app's alert check also covers places you watch while the Alerts tab is open. */
        @JavascriptInterface
        public void timerSync() {
            BackupTimer.update(MainActivity.this, BackupTimer.active(MainActivity.this));
        }

        /** 4.4: places you watch, [{n, lat, lon}], up to 5. */
        @JavascriptInterface
        public void setWatch(String json) {
            Watch.set(MainActivity.this, json);
        }

        /** 4.4: Android's share sheet for a forecast, an alert or a journal note. */
        /** The page reports which screen is showing, so a problem report can say where it happened. */
        @JavascriptInterface
        public void crumb(String s) {
            crumb = s == null ? "" : s.length() > 60 ? s.substring(0, 60) : s;
        }

        /** Opens the phone's texting app with the message filled in (the person picks who and taps Send). */
        @JavascriptInterface
        public void text(final String body) {
            ui.post(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")).putExtra("sms_body", body));
                } catch (Exception e) {
                    try {
                        startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, body), "Text"));
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void share(final String title, final String text) {
            ui.post(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(send, "Share"));
                } catch (Exception ignored) {
                }
            });
        }

        /** The picked city or ZIP: {lat, lon, name, same, fc}. Used whenever Current location is off. */
        @JavascriptInterface
        public void setLoc(String json) {
            try {
                Loc.setPlace(MainActivity.this, new JSONObject(json).toString());
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "location", e);
            }
        }

        @JavascriptInterface
        public void setAlarm(boolean on) {
            AlertJob.prefs(MainActivity.this).edit().putBoolean("alarm", on).apply();
        }

        @JavascriptInterface
        public void alarm(String title, String text) {
            try {
                Notifier.alarm(MainActivity.this, title, text);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "tornado alarm", e);
            }
        }

        @JavascriptInterface
        public void silence() {
            Notifier.silence(MainActivity.this);
        }

        @JavascriptInterface
        public boolean canFullScreen() {
            return Notifier.canFullScreen(MainActivity.this);
        }

        @JavascriptInterface
        public void openSetting(final String kind) {
            ui.post(() -> {
                try {
                    Intent i;
                    if ("tornado".equals(kind)) {
                        i = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                                .putExtra(Settings.EXTRA_CHANNEL_ID, Notifier.TORNADO);
                    } else if ("download".equals(kind)) {
                        i = Updater.downloadIntent();
                    } else if ("app".equals(kind)) {
                        i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
                    } else if ("fullscreen".equals(kind) && Build.VERSION.SDK_INT >= 34) {
                        i = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + getPackageName()));
                    } else {
                        i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    }
                    startActivity(i);
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "open settings", e);
                }
            });
        }

        @JavascriptInterface
        public boolean follow() {
            return Where.enabled(MainActivity.this);
        }

        @JavascriptInterface
        public String locPerm() {
            return Where.level(MainActivity.this);
        }

        @JavascriptInterface
        public void setFollow(boolean on) {
            Where.setEnabled(MainActivity.this, on);
            if (!on) return;
            ui.post(() -> {
                try {
                    if (!Where.allowed(MainActivity.this)) {
                        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
                    } else {
                        locateNow();
                    }
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "location permission", e);
                }
            });
        }

        @JavascriptInterface
        public void askBgLoc() {
            ui.post(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 29 && Where.allowed(MainActivity.this)) {
                        requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, REQ_BG);
                    }
                } catch (Exception e) {
                    MetroidApp.record(MainActivity.this, "background location permission", e);
                }
            });
        }

        @JavascriptInterface
        public String me() {
            JSONObject m = Where.saved(MainActivity.this);
            return m == null ? null : m.toString();
        }

        @JavascriptInterface
        public void locate() {
            if (Where.enabled(MainActivity.this) && Where.allowed(MainActivity.this)) locateNow();
        }

        @JavascriptInterface
        public boolean countdownOn() {
            return Countdown.enabled(MainActivity.this);
        }

        @JavascriptInterface
        public void setCountdown(boolean on) {
            AlertJob.prefs(MainActivity.this).edit().putBoolean("countdown", on).apply();
        }

        @JavascriptInterface
        public void testCountdown() {
            try {
                Countdown.test(MainActivity.this);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "test countdown", e);
            }
        }

        @JavascriptInterface
        public void countdown(final String json) {
            if (pool.isShutdown()) return;
            final Context app = getApplicationContext();
            pool.execute(() -> {
                try {
                    JSONArray feats = new JSONArray(json);
                    Countdown.update(app, feats);
                    Hazards.warnings(app, feats);
                } catch (Exception e) {
                    MetroidApp.record(app, "storm countdown", e);
                }
            });
        }

        /** SPC heads-up and lightning checks (each throttled), then App.scan() refreshes the page. */
        /** Auto Storm mode check from the open app (Android allows the start while the app is in front). */
        @JavascriptInterface
        public void autoStorm(double end, String why, boolean tor) {
            try {
                AutoStorm.apply(MainActivity.this, (long) end, why, tor);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "auto storm mode", e);
            }
        }

        /** Speak an alert the open app just notified (same rules as the background). */
        @JavascriptInterface
        public void speak(final String text, final int kind, final boolean tornado) {
            final Context app = getApplicationContext();
            new Thread(() -> Speaker.say(app, text, kind, tornado)).start();
        }

        @JavascriptInterface
        public void speakTest() {
            Speaker.test(getApplicationContext());
        }

        @JavascriptInterface
        public void scan() {
            if (pool.isShutdown()) return;
            final Context app = getApplicationContext();
            pool.execute(() -> {
                Hazards.spc(app);
                Hazards.lightning(app);
                js("window.App&&App.scan&&App.scan()");
            });
        }

        @JavascriptInterface
        public String lightning() {
            return AlertJob.prefs(MainActivity.this).getString("ltg", null);
        }

        /** Radar nowcast for the next hour; answers through App.nowcast(json). */
        @JavascriptInterface
        public void nowcast(final boolean force) {
            if (pool.isShutdown()) return;
            pool.execute(() -> {
                JSONObject r = RainAlert.run(getApplicationContext(), force ? 1 : 4);
                final String js = "window.App&&App.nowcast&&App.nowcast(" + (r == null ? "null" : r.toString()) + ")";
                ui.post(() -> {
                    if (web != null) web.evaluateJavascript(js, null);
                });
            });
        }

        @JavascriptInterface
        public String nowcastLast() {
            return AlertJob.prefs(MainActivity.this).getString("nowcast", null);
        }

        @JavascriptInterface
        public String hazardPrefs() {
            try {
                android.content.SharedPreferences p = AlertJob.prefs(MainActivity.this);
                JSONObject o = new JSONObject();
                o.put("hailOn", p.getBoolean("hailOn", true));
                o.put("hailMin", (double) p.getFloat("hailMin", 1.0f));
                o.put("windOn", p.getBoolean("windOn", true));
                o.put("windMin", p.getInt("windMin", 70));
                o.put("mdOn", p.getBoolean("mdOn", true));
                o.put("ltgOn", p.getBoolean("ltgOn", true));
                o.put("ltgClear", p.getBoolean("ltgClear", true));
                o.put("auroraOn", p.getBoolean("auroraOn", true));
                o.put("notifyAll", p.getBoolean("notifyAll", false));
                o.put("autoStorm", p.getBoolean("autoStorm", true));
                o.put("endOn", p.getBoolean("endOn", true));
                o.put("autoKinds", p.getString("autoKinds", "svr"));
                o.put("speak", p.getString("speak", "warn"));
                o.put("speakCarOnly", p.getBoolean("speakCarOnly", false));
                o.put("speakSilent", p.getBoolean("speakSilent", false));
                o.put("stormAuto", StormService.isRunning() && p.getBoolean("stormAuto", false));
                o.put("autoWhy", p.getString("autoWhy", ""));
                o.put("rainAlerts", p.getBoolean("rainAlerts", true));
                o.put("tempBar", p.getBoolean("tempBar", true));
                // Forecast heads-ups (Heads.java) and quiet hours (Notifier.quietHours)
                o.put("frzOn", p.getBoolean("frzOn", true)).put("frzMin", p.getInt("frzMin", 32));
                o.put("gustOn", p.getBoolean("gustOn", true)).put("gustMin", p.getInt("gustMin", 45));
                o.put("heatOn", p.getBoolean("heatOn", true)).put("heatMin", p.getInt("heatMin", 105));
                o.put("swingOn", p.getBoolean("swingOn", false)).put("swingMin", p.getInt("swingMin", 20));
                o.put("qOn", p.getBoolean("qOn", false)).put("qFrom", p.getInt("qFrom", 22 * 60)).put("qTo", p.getInt("qTo", 7 * 60));
                for (String k : new String[]{"lv_warn", "lv_watch", "lv_adv", "lv_other", "cat_severe", "cat_flood", "cat_winter", "cat_temp", "cat_wind", "cat_fire", "cat_air", "cat_tropical", "cat_other"})
                    o.put(k, p.getBoolean(k, true));
                o.put("snooze", Notifier.snoozed(MainActivity.this) ? p.getLong("snoozeUntil", 0) : 0);
                return o.toString();
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public void setHazard(String key, String value) {
            android.content.SharedPreferences.Editor e = AlertJob.prefs(MainActivity.this).edit();
            if (key.matches("lv_(warn|watch|adv|other)|cat_(severe|flood|winter|temp|wind|fire|air|tropical|other)")) {
                e.putBoolean(key, "true".equals(value)).apply();
                return;
            }
            switch (key) {
                case "hailOn": case "windOn": case "mdOn": case "ltgOn": case "notifyAll": case "autoStorm": case "speakCarOnly": case "speakSilent": case "autoUpdate": case "rainAlerts":
                case "frzOn": case "gustOn": case "heatOn": case "swingOn": case "qOn": case "ltgClear": case "auroraOn": case "endOn":
                    e.putBoolean(key, "true".equals(value));
                    break;
                case "tempBar":
                    e.putBoolean(key, "true".equals(value)).apply();
                    if ("true".equals(value)) {
                        if (!pool.isShutdown()) pool.execute(() -> {
                            WxNow.refresh(getApplicationContext());
                            TempBar.update(getApplicationContext());
                        });
                    } else TempBar.cancel(MainActivity.this);
                    return;
                case "hailMin":
                    e.putFloat(key, Float.parseFloat(value));
                    break;
                case "windMin": case "frzMin": case "gustMin": case "heatMin": case "swingMin": case "qFrom": case "qTo":
                    e.putInt(key, Integer.parseInt(value));
                    break;
                case "speak":
                    if (!value.matches("off|warn|watch|all")) return;
                    e.putString(key, value);
                    break;
                case "autoKinds":
                    if (!value.matches("tor|svr|all")) return;
                    e.putString(key, value);
                    break;
                default:
                    return;
            }
            e.apply();
        }

        /** System health: what could stop alerts from reaching you. */
        @JavascriptInterface
        public String health() {
            try {
                Context c = MainActivity.this;
                android.content.SharedPreferences p = AlertJob.prefs(c);
                JSONObject h = new JSONObject();
                h.put("notif", Notifier.allowed(c));
                android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
                h.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()));
                android.app.ActivityManager am = getSystemService(android.app.ActivityManager.class);
                h.put("restricted", Build.VERSION.SDK_INT >= 28 && am != null && am.isBackgroundRestricted());
                android.app.job.JobScheduler jsch = getSystemService(android.app.job.JobScheduler.class);
                h.put("job", jsch != null && jsch.getPendingJob(AlertJob.JOB_ID) != null);
                h.put("bg", AlertJob.isEnabled(c));
                h.put("lastCheck", p.getLong("metroAt", 0));
                h.put("lastWidget", p.getLong("widgetAt", 0));
                h.put("loc", Where.level(c));
                h.put("follow", Where.enabled(c));
                h.put("fullscreen", Notifier.canFullScreen(c));
                android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class);
                android.app.NotificationChannel tc = nm == null ? null : nm.getNotificationChannel(Notifier.TORNADO);
                h.put("dnd", tc != null && tc.canBypassDnd());
                h.put("storm", StormService.isRunning());
                h.put("ltgAt", p.getLong("ltgAt", 0));
                h.put("mdAt", p.getLong("mdAt", 0));
                h.put("snooze", Notifier.snoozed(c) ? p.getLong("snoozeUntil", 0) : 0);
                return h.toString();
            } catch (Exception e) {
                return null;
            }
        }

        @JavascriptInterface
        public void askBattery() {
            ui.post(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        /** Run the same check the background job runs, right now. */
        @JavascriptInterface
        public void checkNow() {
            if (pool.isShutdown()) return;
            final Context app = getApplicationContext();
            pool.execute(() -> {
                try {
                    AlertJob.prefs(app).edit().putLong("mdAt", 0).putLong("ltgAt", 0).apply();
                    AlertJob.check(app);
                    Ended.run(app);
                } catch (Exception e) {
                    MetroidApp.record(app, "check now", e);
                }
                js("window.App&&App.scan&&App.scan()");
            });
        }

        /** App updates: installed version, the automatic setting and the last check's result. */
        @JavascriptInterface
        public String updateInfo() {
            try {
                Context c = MainActivity.this;
                JSONObject o = new JSONObject();
                o.put("have", Updater.installedName(c)).put("code", Updater.installedCode(c)).put("auto", Updater.auto(c)).put("canInstall", Updater.canInstall(c));
                String last = AlertJob.prefs(c).getString("updLast", null);
                if (last != null) o.put("last", new JSONObject(last));
                return o.toString();
            } catch (Exception e) {
                return null;
            }
        }

        /** Check GitHub now (from the Settings button); install too when asked. App.upd(result) gets the answer. */
        @JavascriptInterface
        public void updateCheck(final boolean install) {
            if (pool.isShutdown()) return;
            final Context app = getApplicationContext();
            pool.execute(() -> {
                JSONObject r = Updater.check(app, install, true);
                js("window.App&&App.upd&&App.upd(" + (r == null ? "null" : r.toString()) + ")");
            });
        }

        @JavascriptInterface
        public void setupDone(boolean done) {
            AlertJob.prefs(MainActivity.this).edit().putBoolean("setupDone", done).apply();
        }

        @JavascriptInterface
        public boolean bgEnabled() {
            return AlertJob.isEnabled(MainActivity.this);
        }

        @JavascriptInterface
        public void setBg(boolean on) {
            try {
                AlertJob.setEnabled(MainActivity.this, on);
            } catch (Exception e) {
                MetroidApp.record(MainActivity.this, "background alert job", e);
            }
        }
    }
}
