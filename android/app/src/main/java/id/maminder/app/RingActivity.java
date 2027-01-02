package id.maminder.app;

import android.app.*;
import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

public class RingActivity extends Activity {
    private static final String BASE = MainActivity.HOME + "/__android/";
    private static final String RING_URL = BASE + "ring.html";

    private String id, step, kind, titleStr, subStr, clockStr, toneStr, sholatName, cityStr, groupStr;
    private boolean routine, preview, closing, pageReady;
    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());

    private final BroadcastReceiver changes = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (!closing && !RingService.ringing(id, step)) finish();
        }
    };

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
        );

        IntentFilter filter = new IntentFilter("id.maminder.app.RING_CHANGED");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(changes, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(changes, filter);

        web = new WebView(this);
        web.setBackgroundColor(0xFF0F281E);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setDomStorageEnabled(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                String u = req.getUrl().toString();
                if (req.isForMainFrame() && RING_URL.equals(u)) {
                    try {
                        Map<String, String> h = new HashMap<>();
                        h.put("Cache-Control", "no-store");
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK", h, getAssets().open("ring.html"));
                    } catch (IOException ignored) {}
                }
                if (!req.isForMainFrame() && u.startsWith(BASE)) {
                    String rel = u.substring(BASE.length());
                    int qi = rel.indexOf('?');
                    if (qi >= 0) rel = rel.substring(0, qi);
                    if (!rel.contains("..") && (rel.startsWith("fonts/") || rel.startsWith("audio/"))) {
                        try {
                            String mime = rel.endsWith(".woff2") ? "font/woff2"
                                : rel.endsWith(".mp3") ? "audio/mpeg"
                                : rel.endsWith(".wav") ? "audio/wav" : "application/octet-stream";
                            Map<String, String> h = new HashMap<>();
                            h.put("Cache-Control", "max-age=86400");
                            return new WebResourceResponse(mime, null, 200, "OK", h, getAssets().open(rel));
                        } catch (IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
            }

            @Override public void onPageFinished(WebView v, String url) {
                if (RING_URL.equals(url)) {
                    pageReady = true;
                    pushPayloadToWeb();
                }
            }
        });

        web.addJavascriptInterface(new RingBridge(), "RingNative");
        setContentView(web);
        readIntent(getIntent());
        web.loadUrl(RING_URL);
    }

    @Override public void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readIntent(i);
        if (pageReady) pushPayloadToWeb();
    }

    private void readIntent(Intent i) {
        closing = false;
        id = i.getStringExtra("id");
        step = i.getStringExtra("step");
        kind = i.getStringExtra("kind");
        if (kind == null) kind = Planner.TEST.equals(id) ? "test" : "agenda";
        if (id == null || step == null || !RingService.ringing(id, step)) {
            finish();
            return;
        }
        titleStr = nvl(i.getStringExtra("title"), "Pengingat MaMind");
        subStr = nvl(i.getStringExtra("subtitle"), "");
        clockStr = nvl(i.getStringExtra("clock"), "");
        if (clockStr.isEmpty()) {
            clockStr = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT));
        }
        toneStr = nvl(i.getStringExtra("tone"), "");
        sholatName = nvl(i.getStringExtra("sholatName"), "");
        cityStr = nvl(i.getStringExtra("city"), "");
        groupStr = nvl(i.getStringExtra("group"), "");
        routine = i.getBooleanExtra("routine", false);
        preview = i.getBooleanExtra("preview", false);
    }

    private void pushPayloadToWeb() {
        if (!pageReady || web == null) return;
        try {
            JSONObject payload = new JSONObject()
                .put("kind", kind)
                .put("title", titleStr)
                .put("subtitle", subStr)
                .put("clock", clockStr)
                .put("sholatName", sholatName)
                .put("city", cityStr)
                .put("group", groupStr)
                .put("routine", routine)
                .put("snoozeMin", Planner.config(this).optInt("snooze", 10))
                .put("userName", ExtraScheduler.userName(this))
                .put("themeColor", ExtraScheduler.themeColor(this)).put("preview", preview);
            web.evaluateJavascript("window.initRing && window.initRing(" + payload.toString() + ");", null);
        } catch (Exception ignored) {}
    }

    private static String nvl(String s, String d) { return (s == null || s.isEmpty()) ? d : s; }

    private void completePrimary() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        RingService.vibrateWithStrength(this, "success");
        RingService.playAlarmDoneSfx(this, kind);

        boolean isExtra = preview || "alarm".equals(kind) || "sholat".equals(kind);
        if (isExtra) {
            Intent it = new Intent(this, ReminderReceiver.class).setAction("dismiss_extra")
                .setData(Planner.uri("dismiss_extra", id, step))
                .putExtra("id", id).putExtra("step", step).putExtra("kind", kind).putExtra("routine", routine);
            sendBroadcast(it);
        } else {
            String act = "test".equals(kind) ? "skip" : "done";
            sendBroadcast(Planner.intent(this, act, id, step));
        }
        ui.postDelayed(this::finish, 2600);
    }

    private void triggerSnooze() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        boolean isExtra = preview || "alarm".equals(kind) || "sholat".equals(kind);
        if (isExtra) {
            Intent it = new Intent(this, ReminderReceiver.class).setAction("snooze_extra")
                .setData(Planner.uri("snooze_extra", id, step))
                .putExtra("id", id).putExtra("step", step).putExtra("kind", kind)
                .putExtra("title", titleStr).putExtra("subtitle", subStr).putExtra("clock", clockStr)
                .putExtra("tone", toneStr).putExtra("sholatName", sholatName).putExtra("city", cityStr)
                .putExtra("routine", routine);
            sendBroadcast(it);
        } else {
            sendBroadcast(Planner.intent(this, "snooze", id, step));
        }
        ui.postDelayed(this::finish, 2500);
    }

    private void triggerCancel() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        if (preview) { sendBroadcast(new Intent(this, ReminderReceiver.class).setAction("dismiss_extra").setData(Planner.uri("dismiss_extra", id, step)).putExtra("id", id).putExtra("step", step).putExtra("kind", kind).putExtra("routine", true)); } else { sendBroadcast(Planner.intent(this, "cancel", id, step)); }
        ui.postDelayed(this::finish, 2500);
    }

    private void vibrate(String type) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if ("success".equals(type)) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 32, 24, 52}, -1));
            else if ("hit".equals(type)) v.vibrate(VibrationEffect.createOneShot(20, VibrationEffect.DEFAULT_AMPLITUDE));
            else v.vibrate(VibrationEffect.createOneShot(12, 140));
        } catch (Exception ignored) {}
    }

    private void playDragStepTone(int stepIndex) {
        final double[] notes = "sholat".equals(kind)
            ? new double[]{392.0, 440.0, 493.88, 587.33, 659.25, 783.99}
            : new double[]{523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66};
        final double freq = notes[Math.max(0, Math.min(notes.length - 1, stepIndex))];
        new Thread(() -> playSineBurst(new double[]{freq}, 95, 0.38f)).start();
    }

    private void playCompletionSfx(String k) {
        String assetName = "audio/sfx_" + ("sholat".equals(k) ? "sholat" : ("agenda".equals(k) ? "agenda" : "alarm")) + "_done.mp3";
        try {
            AssetFileDescriptor afd = getAssets().openFd(assetName);
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            mp.setOnCompletionListener(MediaPlayer::release);
            mp.prepare();
            mp.start();
            return;
        } catch (Exception ignored) {}
        final double[] chord = "sholat".equals(k) ? new double[]{392.0, 493.88, 587.33} : new double[]{523.25, 659.25, 783.99, 1046.5};
        new Thread(() -> {
            for (double f : chord) {
                playSineBurst(new double[]{f}, 120, 0.44f);
                try { Thread.sleep(55); } catch (InterruptedException ignored) {}
            }
        }).start();
    }

    private void playSineBurst(double[] freqs, int durMs, float amp) {
        int sr = 22050;
        int n = sr * durMs / 1000;
        short[] pcm = new short[n];
        for (int i = 0; i < n; i++) {
            double t = i / (double) sr;
            double env = Math.sin(Math.PI * i / n);
            double s = 0;
            for (double f : freqs) s += Math.sin(2.0 * Math.PI * f * t);
            pcm[i] = (short) Math.max(-32767, Math.min(32767, (s / freqs.length) * env * amp * 32767));
        }
        try {
            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sr)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(n * 2)
                .setTransferMode(AudioTrack.MODE_STATIC).build();
            track.write(pcm, 0, n);
            track.play();
            Thread.sleep(durMs + 30);
            track.release();
        } catch (Exception ignored) {}
    }

    @Override public void onBackPressed() {
        if (closing) finish();
    }

    @Override public void onDestroy() {
        try { unregisterReceiver(changes); } catch (Exception ignored) {}
        ui.removeCallbacksAndMessages(null);
        if (web != null) {
            web.removeJavascriptInterface("RingNative");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class RingBridge {
        @JavascriptInterface public void duck(float level) { RingService.setDuck(level); }
        @JavascriptInterface public void dragStep(int idx) { /* Silent during drag; completion SFX plays on release */ }
        @JavascriptInterface public void haptic(String type) { RingService.vibrateWithStrength(RingActivity.this, type); }
        @JavascriptInterface public void complete() { runOnUiThread(RingActivity.this::completePrimary); }
        @JavascriptInterface public void snooze() { runOnUiThread(RingActivity.this::triggerSnooze); }
        @JavascriptInterface public void cancel() { runOnUiThread(RingActivity.this::triggerCancel); }
        @JavascriptInterface public void finishNow() { runOnUiThread(RingActivity.this::finish); }
    }
}
