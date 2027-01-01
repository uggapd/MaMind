package id.maminder.app;

import android.animation.ObjectAnimator;
import android.app.*;
import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.media.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

public class RingActivity extends Activity {
    private String id, step, kind, titleStr, subStr, clockStr, toneStr, sholatName, cityStr;
    private boolean routine, closing;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView statusBubble;
    private LinearLayout bottomControls;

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
        show(getIntent());
    }

    @Override public void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); show(i); }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private int[] themeColors(String k, String sh) {
        if ("sholat".equals(k)) {
            if ("Subuh".equalsIgnoreCase(sh)) return new int[]{0xFF1A2248, 0xFF3E3D75, 0xFFD27D66};
            if ("Dzuhur".equalsIgnoreCase(sh)) return new int[]{0xFF0E4D64, 0xFF1B7B8C, 0xFF4CA8A0};
            if ("Ashar".equalsIgnoreCase(sh)) return new int[]{0xFF284B45, 0xFF647A53, 0xFFD18E4B};
            if ("Maghrib".equalsIgnoreCase(sh)) return new int[]{0xFF231942, 0xFF6B325E, 0xFFD86B43};
            return new int[]{0xFF0A1628, 0xFF132D46, 0xFF1A4B4B}; // Isya
        }
        if ("agenda".equals(k)) return new int[]{0xFF0F2E22, 0xFF1C5740, 0xFF2E7A5B};
        return new int[]{0xFF132B29, 0xFF1E4E46, 0xFF356B57}; // Alarm / Test
    }

    private void show(Intent i) {
        closing = false;
        id = i.getStringExtra("id");
        step = i.getStringExtra("step");
        kind = i.getStringExtra("kind");
        if (kind == null) kind = Planner.TEST.equals(id) ? "test" : "agenda";
        if (id == null || step == null || !RingService.ringing(id, step)) { finish(); return; }

        titleStr = i.getStringExtra("title");
        if (titleStr == null || titleStr.isEmpty()) titleStr = "Pengingat MaMind";
        subStr = i.getStringExtra("subtitle");
        if (subStr == null) subStr = "";
        clockStr = i.getStringExtra("clock");
        if (clockStr == null || clockStr.isEmpty()) {
            clockStr = LocalTime.now().format(DateTimeFormatter.ofPattern("HH.mm", Locale.ROOT));
        } else {
            clockStr = clockStr.replace(':', '.');
        }
        toneStr = i.getStringExtra("tone"); if (toneStr == null) toneStr = "";
        sholatName = i.getStringExtra("sholatName"); if (sholatName == null) sholatName = "";
        cityStr = i.getStringExtra("city"); if (cityStr == null) cityStr = "";
        routine = i.getBooleanExtra("routine", false);

        int[] cols = themeColors(kind, sholatName);
        FrameLayout root = new FrameLayout(this);
        root.addView(new BackdropView(this, cols, "sholat".equals(kind), sholatName),
            new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_HORIZONTAL);
        content.setPadding(dp(24), dp(68), dp(24), dp(42));

        // Top badge
        String badgeText = "sholat".equals(kind) ? ("SHOLAT " + sholatName.toUpperCase(Locale.ROOT))
            : ("agenda".equals(kind) ? "PENGINGAT AGENDA"
            : ("test".equals(kind) ? "UJI ALARM" : (routine ? "ALARM RUTIN" : "ALARM")));
        TextView badge = new TextView(this);
        badge.setText(badgeText);
        badge.setTextColor(0xFFFFFFFF);
        badge.setTextSize(12);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setLetterSpacing(0.08f);
        badge.setPadding(dp(16), dp(7), dp(16), dp(7));
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(0x33FFFFFF);
        badgeBg.setCornerRadius(dp(99));
        badgeBg.setStroke(dp(1), 0x44FFFFFF);
        badge.setBackground(badgeBg);
        content.addView(badge, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // Giant clock
        TextView clockTv = new TextView(this);
        clockTv.setText(clockStr);
        clockTv.setTextColor(0xFFFFFFFF);
        clockTv.setTextSize(68);
        clockTv.setTypeface(Typeface.create("sans-serif-light", Typeface.BOLD));
        clockTv.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams clockLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clockLp.topMargin = dp(20);
        content.addView(clockTv, clockLp);

        // Title
        TextView titleTv = new TextView(this);
        titleTv.setText(titleStr);
        titleTv.setTextColor(0xFFFFFFFF);
        titleTv.setTextSize(26);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleLp.topMargin = dp(8);
        content.addView(titleTv, titleLp);

        // Subtitle
        if (!subStr.isEmpty()) {
            TextView subTv = new TextView(this);
            subTv.setText(subStr);
            subTv.setTextColor(0xCCFFFFFF);
            subTv.setTextSize(15);
            subTv.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            subLp.topMargin = dp(6);
            content.addView(subTv, subLp);
        }

        // Middle spacer + message bubble
        View spacer1 = new View(this);
        content.addView(spacer1, new LinearLayout.LayoutParams(1, 0, 1f));

        statusBubble = new TextView(this);
        String promptMsg = "sholat".equals(kind) ? ("Saatnya menunaikan sholat " + sholatName + ".")
            : ("agenda".equals(kind) ? "Waktunya selesaikan agenda ini!" : "Bangun & semangat jalani harimu!");
        statusBubble.setText(promptMsg);
        statusBubble.setTextColor(0xF0FFFFFF);
        statusBubble.setTextSize(15);
        statusBubble.setGravity(Gravity.CENTER);
        statusBubble.setPadding(dp(20), dp(12), dp(20), dp(12));
        GradientDrawable bubbleBg = new GradientDrawable();
        bubbleBg.setColor(0x28FFFFFF);
        bubbleBg.setCornerRadius(dp(20));
        bubbleBg.setStroke(dp(1), 0x38FFFFFF);
        statusBubble.setBackground(bubbleBg);
        content.addView(statusBubble, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View spacer2 = new View(this);
        content.addView(spacer2, new LinearLayout.LayoutParams(1, 0, 1f));

        // Bottom controls container
        bottomControls = new LinearLayout(this);
        bottomControls.setOrientation(LinearLayout.VERTICAL);
        bottomControls.setGravity(Gravity.CENTER_HORIZONTAL);

        String swipeLabel = "sholat".equals(kind) ? "Geser · Sudah Sholat"
            : ("agenda".equals(kind) ? "Geser · Selesai" : "Geser · Matikan Alarm");
        SwipeSlider slider = new SwipeSlider(this, swipeLabel, () -> completePrimary());
        LinearLayout.LayoutParams slideLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(68));
        bottomControls.addView(slider, slideLp);

        // Secondary action pills
        LinearLayout secRow = new LinearLayout(this);
        secRow.setOrientation(LinearLayout.HORIZONTAL);
        secRow.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams secRowLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        secRowLp.topMargin = dp(18);

        int snoozeM = Planner.config(this).optInt("snooze", 10);
        secRow.addView(makePill("Tunda " + snoozeM + " mnt", false, () -> triggerSnooze()));
        if ("agenda".equals(kind)) {
            View gap = new View(this);
            secRow.addView(gap, new LinearLayout.LayoutParams(dp(12), 1));
            secRow.addView(makePill("Batal", true, () -> triggerCancel()));
        }
        bottomControls.addView(secRow, secRowLp);

        content.addView(bottomControls, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(content, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
    }

    private TextView makePill(String label, boolean danger, Runnable onClick) {
        TextView btn = new TextView(this);
        btn.setText(label);
        btn.setTextColor(danger ? 0xFFFFD4D4 : 0xFFFFFFFF);
        btn.setTextSize(15);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(22), dp(12), dp(22), dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(danger ? 0x38D94B4B : 0x26FFFFFF);
        bg.setCornerRadius(dp(99));
        bg.setStroke(dp(1), danger ? 0x66FF8E8E : 0x44FFFFFF);
        btn.setBackground(bg);
        btn.setOnClickListener(v -> {
            vibrate("tick");
            onClick.run();
        });
        return btn;
    }

    private void completePrimary() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        vibrate("success");
        playCompletionSfx(kind);

        String reply = "sholat".equals(kind) ? ("Alhamdulillah, semoga sholat " + sholatName + " diterima.")
            : ("agenda".equals(kind) ? "Keren! Agenda sudah diselesaikan." : "Selamat beraktivitas!");
        if (statusBubble != null) statusBubble.setText(reply);
        if (bottomControls != null) bottomControls.animate().alpha(0f).setDuration(250).start();

        boolean isExtra = "alarm".equals(kind) || "sholat".equals(kind);
        if (isExtra) {
            Intent it = new Intent(this, ReminderReceiver.class).setAction("dismiss_extra")
                .setData(Planner.uri("dismiss_extra", id, step))
                .putExtra("id", id).putExtra("step", step).putExtra("kind", kind).putExtra("routine", routine);
            sendBroadcast(it);
        } else {
            String act = "test".equals(kind) ? "skip" : "done";
            sendBroadcast(Planner.intent(this, act, id, step));
        }
        ui.postDelayed(this::finish, 1100);
    }

    private void triggerSnooze() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        if (statusBubble != null) statusBubble.setText("Oke, ditunda sebentar ya...");
        if (bottomControls != null) bottomControls.animate().alpha(0f).setDuration(200).start();

        boolean isExtra = "alarm".equals(kind) || "sholat".equals(kind);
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
        ui.postDelayed(this::finish, 750);
    }

    private void triggerCancel() {
        if (closing) return;
        closing = true;
        RingService.stopImmediate();
        if (statusBubble != null) statusBubble.setText("Agenda dibatalkan.");
        if (bottomControls != null) bottomControls.animate().alpha(0f).setDuration(200).start();
        sendBroadcast(Planner.intent(this, "cancel", id, step));
        ui.postDelayed(this::finish, 700);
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

    // Crisp Morning Dew sine tone on USAGE_ALARM so it's clearly audible while dragging
    private void playDragStepTone(int stepIndex) {
        final double[] notes = "sholat".equals(kind)
            ? new double[]{392.0, 440.0, 493.88, 587.33, 659.25, 783.99}
            : new double[]{523.25, 587.33, 659.25, 783.99, 880.0, 1046.5};
        final double freq = notes[Math.max(0, Math.min(notes.length - 1, stepIndex))];
        new Thread(() -> playSineBurst(new double[]{freq}, 95, 0.35f)).start();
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
                playSineBurst(new double[]{f}, 120, 0.42f);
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

    @Override public void onDestroy() {
        try { unregisterReceiver(changes); } catch (Exception ignored) {}
        ui.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private static final class BackdropView extends View {
        private final int[] colors;
        private final boolean mosque;
        private final String sholat;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        BackdropView(Context c, int[] colors, boolean mosque, String sholat) {
            super(c);
            this.colors = colors;
            this.mosque = mosque;
            this.sholat = sholat;
        }

        @Override protected void onDraw(Canvas canvas) {
            int w = getWidth(), h = getHeight();
            paint.setShader(new LinearGradient(0, 0, 0, h, colors, new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
            canvas.drawRect(0, 0, w, h, paint);
            paint.setShader(null);

            // Soft glowing decorative circles
            paint.setColor(0x14FFFFFF);
            canvas.drawCircle(w * 0.5f, h * 0.34f, w * 0.44f, paint);
            paint.setColor(0x0DFFFFFF);
            canvas.drawCircle(w * 0.5f, h * 0.34f, w * 0.62f, paint);

            if (mosque) {
                // Subtle crescent moon or sun glow
                paint.setColor(0x28FFF4C2);
                canvas.drawCircle(w * 0.78f, h * 0.16f, w * 0.08f, paint);
                // Minimalist mosque dome + minarets silhouette near bottom
                paint.setColor(0x24000000);
                float base = h * 0.80f;
                canvas.drawRect(0, base, w, h, paint);
                canvas.drawArc(new RectF(w * 0.25f, base - w * 0.24f, w * 0.75f, base + w * 0.24f), 180, 180, true, paint);
                canvas.drawRect(w * 0.14f, base - w * 0.32f, w * 0.20f, base, paint);
                canvas.drawRect(w * 0.80f, base - w * 0.32f, w * 0.86f, base, paint);
            }
        }
    }

    private final class SwipeSlider extends FrameLayout {
        private final View fillView;
        private final TextView labelView;
        private final TextView knobView;
        private final Runnable onComplete;
        private float startX, currentX;
        private boolean dragging, hitMax;
        private int lastStep = -1;

        SwipeSlider(Context c, String label, Runnable onComplete) {
            super(c);
            this.onComplete = onComplete;
            GradientDrawable trackBg = new GradientDrawable();
            trackBg.setColor(0x2EFFFFFF);
            trackBg.setCornerRadius(dp(99));
            trackBg.setStroke(dp(1), 0x4DFFFFFF);
            setBackground(trackBg);
            setClipToOutline(true);

            fillView = new View(c);
            GradientDrawable fillBg = new GradientDrawable();
            fillBg.setColor(0x40FFFFFF);
            fillBg.setCornerRadius(dp(99));
            fillView.setBackground(fillBg);
            addView(fillView, new LayoutParams(dp(64), ViewGroup.LayoutParams.MATCH_PARENT));

            labelView = new TextView(c);
            labelView.setText(label);
            labelView.setTextColor(0xE6FFFFFF);
            labelView.setTextSize(16);
            labelView.setTypeface(Typeface.DEFAULT_BOLD);
            labelView.setGravity(Gravity.CENTER);
            addView(labelView, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            knobView = new TextView(c);
            knobView.setText("›");
            knobView.setTextColor(0xFF144230);
            knobView.setTextSize(28);
            knobView.setTypeface(Typeface.DEFAULT_BOLD);
            knobView.setGravity(Gravity.CENTER);
            GradientDrawable knobBg = new GradientDrawable();
            knobBg.setColor(0xFFFFFFFF);
            knobBg.setShape(GradientDrawable.OVAL);
            knobView.setBackground(knobBg);
            knobView.setElevation(dp(4));
            LayoutParams kLp = new LayoutParams(dp(56), dp(56), Gravity.CENTER_VERTICAL | Gravity.START);
            kLp.leftMargin = dp(6);
            addView(knobView, kLp);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            if (closing) return false;
            float maxSlide = Math.max(1, getWidth() - knobView.getWidth() - dp(12));
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    dragging = true;
                    hitMax = false;
                    lastStep = 0;
                    startX = e.getX() - currentX;
                    RingService.setDuck(0.15f);
                    playDragStepTone(0);
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (!dragging) return false;
                    currentX = Math.max(0f, Math.min(maxSlide, e.getX() - startX));
                    float ratio = currentX / maxSlide;
                    knobView.setTranslationX(currentX);
                    knobView.setScaleX(1f + ratio * 0.08f);
                    knobView.setScaleY(1f + ratio * 0.08f);
                    LayoutParams flp = (LayoutParams) fillView.getLayoutParams();
                    flp.width = Math.round(currentX + knobView.getWidth() + dp(12));
                    fillView.setLayoutParams(flp);
                    labelView.setAlpha(Math.max(0f, 1f - ratio * 1.4f));

                    int st = Math.min(5, (int) (ratio * 6f));
                    if (st > lastStep) {
                        lastStep = st;
                        playDragStepTone(st);
                    }
                    if (ratio >= 0.82f && !hitMax) {
                        hitMax = true;
                        vibrate("hit");
                        ObjectAnimator.ofFloat(this, "translationX", 0, -dp(5), dp(5), -dp(3), dp(3), 0)
                            .setDuration(220).start();
                    } else if (ratio < 0.70f) {
                        hitMax = false;
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (!dragging) return false;
                    dragging = false;
                    if (currentX / maxSlide >= 0.74f) {
                        knobView.setTranslationX(maxSlide);
                        onComplete.run();
                    } else {
                        currentX = 0f;
                        lastStep = -1;
                        hitMax = false;
                        knobView.animate().translationX(0f).scaleX(1f).scaleY(1f).setDuration(200).start();
                        LayoutParams flp2 = (LayoutParams) fillView.getLayoutParams();
                        flp2.width = dp(64);
                        fillView.setLayoutParams(flp2);
                        labelView.animate().alpha(1f).setDuration(200).start();
                        RingService.setDuck(1.0f);
                    }
                    return true;
            }
            return super.onTouchEvent(e);
        }
    }
}
