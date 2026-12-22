package com.blake.metroidweather;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Spoken alerts: reads new alerts aloud with the phone's text-to-speech voice,
 * lowering music while it talks (like navigation directions).
 */
final class Speaker {
    /** What to speak. */
    static final int OTHER = 1, WATCH = 2, WARNING = 3;

    private Speaker() {
    }

    static SharedPreferences p(Context c) {
        return AlertJob.prefs(c);
    }

    /** "off", "warn" (warnings, default), "watch" (warnings and watches), "all" (everything). */
    static String mode(Context c) {
        return p(c).getString("speak", "warn");
    }

    static int kindOf(String event) {
        if (event.contains("Warning") || event.contains("Emergency")) return WARNING;
        if (event.contains("Watch")) return WATCH;
        return OTHER;
    }

    static boolean wants(Context c, int kind) {
        String m = mode(c);
        if ("off".equals(m)) return false;
        if ("all".equals(m)) return true;
        if ("watch".equals(m)) return kind >= WATCH;
        return kind >= WARNING;
    }

    static boolean headphonesOrCar(AudioManager am) {
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                    || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET) return true;
            if (Build.VERSION.SDK_INT >= 31 && t == AudioDeviceInfo.TYPE_BLE_HEADSET) return true;
        }
        return false;
    }

    /** Whether speaking right now fits the settings. Tornado warnings ignore silent mode, like the alarm. */
    static boolean allowedNow(Context c, boolean tornado) {
        AudioManager am = c.getSystemService(AudioManager.class);
        if (am == null) return false;
        if (p(c).getBoolean("speakCarOnly", false) && !headphonesOrCar(am)) return false;
        boolean silent = am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL;
        return !silent || tornado || p(c).getBoolean("speakSilent", false);
    }

    /** Speak if the settings allow it. Never blocks the main thread; elsewhere waits up to 45 s so a background check stays alive. */
    static void say(final Context c, final String text, final int kind, final boolean tornado) {
        if (text == null || text.isEmpty() || !wants(c, kind) || !allowedNow(c, tornado)) return;
        if (Looper.myLooper() == Looper.getMainLooper()) {
            new Thread(() -> speakNow(c.getApplicationContext(), text)).start();
        } else {
            speakNow(c.getApplicationContext(), text);
        }
    }

    /** The test button: speaks whatever the settings say, except "off". */
    static void test(final Context c) {
        new Thread(() -> speakNow(c.getApplicationContext(),
                "Metroid Weather. This is how a spoken alert will sound. Severe thunderstorm warning for Yukon until 5 15 PM. Hail up to 1 and three quarter inches.")).start();
    }

    private static synchronized void speakNow(Context c, String text) {
        final CountDownLatch done = new CountDownLatch(1);
        final TextToSpeech[] tts = new TextToSpeech[1];
        final AudioManager am = c.getSystemService(AudioManager.class);
        final AudioAttributes aa = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
        final AudioFocusRequest focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(aa)
                .build();
        try {
            tts[0] = new TextToSpeech(c, status -> {
                try {
                    if (status != TextToSpeech.SUCCESS) {
                        done.countDown();
                        return;
                    }
                    tts[0].setLanguage(Locale.US);
                    tts[0].setAudioAttributes(aa);
                    tts[0].setSpeechRate(0.95f);
                    tts[0].setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String id) {
                        }

                        @Override
                        public void onDone(String id) {
                            done.countDown();
                        }

                        @Override
                        public void onError(String id) {
                            done.countDown();
                        }
                    });
                    if (am != null) am.requestAudioFocus(focus);
                    if (tts[0].speak("Metroid Weather. " + text, TextToSpeech.QUEUE_ADD, null, "mw" + System.currentTimeMillis()) != TextToSpeech.SUCCESS) {
                        done.countDown();
                    }
                } catch (Exception e) {
                    done.countDown();
                }
            });
            done.await(45, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        } finally {
            try {
                if (am != null) am.abandonAudioFocusRequest(focus);
            } catch (Exception ignored) {
            }
            try {
                if (tts[0] != null) tts[0].shutdown();
            } catch (Exception ignored) {
            }
        }
    }

    /** Words for an alert: what, where, until, plus hail and wind when the warning lists them. */
    static String alertText(String event, String covered, long ends, double hail, double wind, String eta) {
        StringBuilder sb = new StringBuilder(event);
        if (covered != null && !covered.isEmpty()) {
            String w = covered.replace("(near ", "near ").replace(")", "");
            int k = w.lastIndexOf(", ");
            if (k > 0) w = w.substring(0, k) + " and " + w.substring(k + 2);
            sb.append(" for ").append(w);
        }
        if (ends > 0) sb.append(", until ").append(Hazards.hm(ends));
        sb.append(".");
        if (hail >= 0.75) sb.append(" Hail up to ").append(String.format(Locale.US, "%.2f", hail)).append(" inches.");
        if (wind >= 50) sb.append(" Wind gusts to ").append(Math.round(wind)).append(" miles per hour.");
        if (eta != null && !eta.isEmpty()) sb.append(" ").append(eta).append(".");
        if (event.contains("Tornado Warning") || event.contains("Tornado Emergency") || event.contains("Extreme Wind Warning")) sb.append(" Take shelter now.");
        else if (event.contains("Flash Flood Emergency")) sb.append(" Move to higher ground now.");
        return sb.toString();
    }
}
