package id.maminder.app;

import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.*;
import android.text.SpannableString;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import org.json.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

final class Notices {
    static final String VISUAL="mamind_visual_v2", SHOLAT_PRE="mamind_sholat_v2", RING="mamind_alarm_v2";
    static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("EEE d MMM, HH.mm",new Locale("id","ID"));

    static void channels(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        try {
            nm.deleteNotificationChannel("agenda_visual");
            nm.deleteNotificationChannel("agenda_alarm");
        } catch (Exception ignored) {}

        Uri jingle=Uri.parse("android.resource://"+c.getPackageName()+"/"+R.raw.notif_mamind);
        AudioAttributes notifAttr=new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

        NotificationChannel visualCh=new NotificationChannel(VISUAL,"Pengingat & Tenggat",NotificationManager.IMPORTANCE_HIGH);
        visualCh.setSound(jingle,notifAttr);
        visualCh.enableVibration(true);
        visualCh.setVibrationPattern(new long[]{0,160,100,160});
        visualCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(visualCh);

        NotificationChannel sholatCh=new NotificationChannel(SHOLAT_PRE,"Pengingat Sholat",NotificationManager.IMPORTANCE_HIGH);
        sholatCh.setSound(jingle,notifAttr);
        sholatCh.enableVibration(true);
        sholatCh.setVibrationPattern(new long[]{0,180,120,180});
        sholatCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(sholatCh);

        NotificationChannel ringCh=new NotificationChannel(RING,"Alarm MaMind",NotificationManager.IMPORTANCE_HIGH);
        ringCh.setSound(null,null);
        ringCh.enableVibration(false);
        ringCh.setBypassDnd(true);
        ringCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ringCh);

        NotificationChannel timerCh=new NotificationChannel("status","Timer belajar",NotificationManager.IMPORTANCE_LOW);
        timerCh.setSound(null,null);
        timerCh.enableVibration(false);
        timerCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(timerCh);
    }

    @SuppressWarnings("deprecation")
    static void wakeScreenBriefly(Context c, long ms) {
        try {
            PowerManager pm=(PowerManager)c.getSystemService(Context.POWER_SERVICE);
            if(pm!=null){
                PowerManager.WakeLock wl=pm.newWakeLock(
                    PowerManager.FULL_WAKE_LOCK|PowerManager.ACQUIRE_CAUSES_WAKEUP|PowerManager.ON_AFTER_RELEASE,
                    "MaMind:WakeScreen");
                wl.acquire(ms);
            }
        } catch (Exception ignored) {}
    }

    static boolean isDarkMode(Context c) {
        int uiMode = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return uiMode == Configuration.UI_MODE_NIGHT_YES;
    }

    static int blendColor(int base, int target, float ratio) {
        float inv = 1f - ratio;
        int r = Math.round(Color.red(base) * inv + Color.red(target) * ratio);
        int g = Math.round(Color.green(base) * inv + Color.green(target) * ratio);
        int b = Math.round(Color.blue(base) * inv + Color.blue(target) * ratio);
        return Color.rgb(r, g, b);
    }

    static int adaptiveActionColor(Context c, int rawAccent) {
        return isDarkMode(c) ? blendColor(rawAccent, Color.WHITE, 0.42f) : blendColor(rawAccent, Color.BLACK, 0.08f);
    }

    static int adaptiveDangerColor(Context c) {
        return isDarkMode(c) ? 0xFFFF7A7A : 0xFFC62828;
    }

    static boolean allowed(Context c,String channel) {
        channels(c);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(channel);
        return nm.areNotificationsEnabled() && (ch==null || ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }

    static boolean full(Context c) { return Build.VERSION.SDK_INT<34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent(); }

    static int parseHexColor(String hex, int fallback) {
        try { return Color.parseColor(hex); } catch (Exception e) { return fallback; }
    }

    static String groupName(Context c, JSONObject t) {
        if (t == null) return "Umum";
        String gid = t.optString("group", "");
        if (gid.isEmpty()) return "Umum";
        try {
            JSONArray cat = Planner.state(c).optJSONArray("catalog");
            if (cat != null) {
                for (int i = 0; i < cat.length(); i++) {
                    JSONObject g = cat.optJSONObject(i);
                    if (g != null && gid.equals(g.optString("id"))) {
                        String n = g.optString("name", "");
                        if (!n.isEmpty()) return n;
                    }
                }
            }
        } catch (Exception ignored) {}
        return "Umum";
    }

    /**
     * Opsi C Dynamic LargeIcon — Optimized for BOTH Light Mode & Dark Mode:
     * Solid adaptive-contrast rounded badge + top crisp glyph + LARGE readable bottom time band.
     */
    static Bitmap makeBadgeIcon(Context c, String kind, int ringColor, String badgeText) {
        final int sz = 192;
        final boolean dark = isDarkMode(c);
        Bitmap bmp = Bitmap.createBitmap(sz, sz, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        float pad = 6f;
        RectF fullCard = new RectF(pad, pad, sz - pad, sz - pad);
        float radius = 44f;

        // 1. Base solid card surface (vibrant in light mode, rich luminous tint in dark mode)
        int topBg = dark ? blendColor(ringColor, 0xFF1A2220, 0.48f) : blendColor(ringColor, Color.WHITE, 0.84f);
        int borderCol = dark ? blendColor(ringColor, Color.WHITE, 0.28f) : ringColor;
        int glyphCol = dark ? Color.WHITE : blendColor(ringColor, Color.BLACK, 0.12f);

        p.setStyle(Paint.Style.FILL);
        p.setColor(topBg);
        cv.drawRoundRect(fullCard, radius, radius, p);

        // 2. Large high-contrast bottom time band (occupies bottom 42% so "1j", "5m", "H-1", "Now" is crystal-clear!)
        if (badgeText != null && !badgeText.isEmpty()) {
            cv.save();
            Path clip = new Path();
            clip.addRoundRect(fullCard, radius, radius, Path.Direction.CW);
            cv.clipPath(clip);

            float bandTop = sz * 0.56f;
            p.setColor(ringColor);
            cv.drawRect(pad, bandTop, sz - pad, sz - pad, p);

            Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
            tp.setColor(Color.WHITE);
            tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
            tp.setTextSize(badgeText.length() >= 5 ? 36f : (badgeText.length() >= 4 ? 42f : 48f));
            tp.setTextAlign(Paint.Align.CENTER);
            Paint.FontMetrics fm = tp.getFontMetrics();
            float bandCy = (bandTop + (sz - pad)) / 2f;
            float ty = bandCy - (fm.ascent + fm.descent) / 2f;
            cv.drawText(badgeText, sz / 2f, ty, tp);
            cv.restore();
        }

        // 3. Crisp outer ring border (pops cleanly on both white & charcoal cards)
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(8f);
        p.setColor(borderCol);
        cv.drawRoundRect(new RectF(pad + 4f, pad + 4f, sz - pad - 4f, sz - pad - 4f), radius - 4f, radius - 4f, p);

        // 4. Clean centered glyph in upper area
        float cx = sz / 2f;
        float cy = (badgeText != null && !badgeText.isEmpty()) ? (sz * 0.31f) : (sz * 0.50f);
        Paint gp = new Paint(Paint.ANTI_ALIAS_FLAG);
        gp.setColor(glyphCol);
        gp.setStyle(Paint.Style.STROKE);
        gp.setStrokeWidth(8.5f);
        gp.setStrokeCap(Paint.Cap.ROUND);
        gp.setStrokeJoin(Paint.Join.ROUND);

        if ("sholat".equals(kind) || "sholat_pre".equals(kind)) {
            Path moon = new Path();
            moon.addCircle(cx - 4f, cy, 24f, Path.Direction.CW);
            Path cut = new Path();
            cut.addCircle(cx + 11f, cy - 7f, 20f, Path.Direction.CW);
            moon.op(cut, Path.Op.DIFFERENCE);
            gp.setStyle(Paint.Style.FILL);
            cv.drawPath(moon, gp);
            cv.drawCircle(cx + 21f, cy - 14f, 4.5f, gp);
        } else if ("alarm".equals(kind) || "test".equals(kind)) {
            cv.drawCircle(cx, cy + 2f, 22f, gp);
            cv.drawLine(cx, cy + 2f, cx, cy - 9f, gp);
            cv.drawLine(cx, cy + 2f, cx + 9f, cy + 8f, gp);
            cv.drawLine(cx - 22f, cy - 18f, cx - 12f, cy - 25f, gp);
            cv.drawLine(cx + 22f, cy - 18f, cx + 12f, cy - 25f, gp);
        } else {
            Path bell = new Path();
            bell.moveTo(cx - 19f, cy + 12f);
            bell.lineTo(cx - 16f, cy - 4f);
            bell.arcTo(new RectF(cx - 16f, cy - 22f, cx + 16f, cy + 10f), 180, 180, false);
            bell.lineTo(cx + 19f, cy + 12f);
            bell.close();
            cv.drawPath(bell, gp);
            cv.drawLine(cx - 23f, cy + 12f, cx + 23f, cy + 12f, gp);
            gp.setStyle(Paint.Style.FILL);
            cv.drawCircle(cx, cy + 21f, 5f, gp);
        }
        return bmp;
    }

    static Notification.Builder base(Context c,String channel) {
        return base(c,channel,parseHexColor(ExtraScheduler.themeColor(c),0xFF246348));
    }

    static Notification.Builder base(Context c,String channel,int accentColor) {
        channels(c);
        return new Notification.Builder(c,channel).setSmallIcon(R.drawable.bell).setColor(accentColor)
            .setVisibility(Planner.config(c).optBoolean("private")?Notification.VISIBILITY_PRIVATE:Notification.VISIBILITY_PUBLIC).setShowWhen(true);
    }

    static CharSequence boldLabel(String s){return styledLabel(s,true,0);}

    static CharSequence styledLabel(String s, boolean bold, int color) {
        SpannableString sp = new SpannableString(s);
        if (bold) sp.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), 0);
        if (color != 0) sp.setSpan(new ForegroundColorSpan(color), 0, s.length(), 0);
        return sp;
    }

    static Notification.Action action(Context c,String label,String act,String id,String step) {
        return action(c,label,act,id,step,parseHexColor(ExtraScheduler.themeColor(c),0xFF246348));
    }

    static Notification.Action action(Context c,String label,String act,String id,String step,int accentColor) {
        boolean isPrimary="Selesai".equals(label)||"Matikan".equals(label)||"Sudah Sholat".equals(label)||"Siap, OTW Wudhu".equals(label);
        boolean isDanger="Batal".equals(label);
        int col = isDanger ? adaptiveDangerColor(c) : (isPrimary ? adaptiveActionColor(c, accentColor) : 0);
        CharSequence lbl = (isPrimary || isDanger) ? styledLabel(label, isPrimary, col) : label;
        return new Notification.Action.Builder(null,lbl,Planner.operation(c,Planner.intent(c,act,id,step))).build();
    }

    static Notification.Action extraAction(Context c,String label,Intent it,int accentColor) {
        boolean isPrimary="Matikan".equals(label)||"Sudah Sholat".equals(label)||"Siap, OTW Wudhu".equals(label);
        boolean isDanger="Batal".equals(label);
        int col = isDanger ? adaptiveDangerColor(c) : (isPrimary ? adaptiveActionColor(c, accentColor) : 0);
        CharSequence lbl = (isPrimary || isDanger) ? styledLabel(label, isPrimary, col) : label;
        return new Notification.Action.Builder(null,lbl,Planner.operation(c,it)).build();
    }

    static void post(Context c,String id,String step,Notification n){
        c.getSystemService(NotificationManager.class).notify(Planner.notificationId(c,id,step),n);
    }

    static void cancel(Context c,String id,String step) {
        int number=Planner.prefs(c).getInt("number/"+Planner.key(id,step),0);
        if(number!=0)c.getSystemService(NotificationManager.class).cancel(number);
    }

    static String heading(JSONObject t,String step,JSONObject cfg){
        if(step.equals("test"))return Plan.label(step);
        long diff=Plan.at(t,"due",ZoneId.systemDefault())-System.currentTimeMillis();
        String prefix="firm".equals(cfg.optString("tone"))?"JANGAN LUPA · ":"soft".equals(cfg.optString("tone"))?"Pengingat · ":"";
        return prefix+(step.equals("due")||step.equals("due_late")||step.equals("loop")||Plan.audible(t,step)&&!step.equals("aLater")||step.startsWith("v")||step.startsWith("d")?Plan.remaining(diff):Plan.what(step,t));
    }

    static Notification makePreviewAgendaNotif(Context c, String id, String step) {
        int themeCol = parseHexColor(ExtraScheduler.themeColor(c), 0xFF246348);
        int ringColor = 0xFFE66A2C;
        Bitmap largeIcon = makeBadgeIcon(c, "agenda", ringColor, "5m");
        Intent dismissIt = new Intent(c, ReminderReceiver.class).setAction("dismiss_extra")
            .setData(Planner.uri("dismiss_extra", id, step))
            .putExtra("id", id).putExtra("step", step).putExtra("kind", "preview").putExtra("routine", true);

        return base(c, VISUAL, ringColor)
            .setSubText("Akademik")
            .setContentTitle("Presentasi Tugas Besar")
            .setContentText("5 menit lagi · " + LocalTime.now().plusMinutes(5).format(DateTimeFormatter.ofPattern("HH.mm", Locale.ROOT)))
            .setLargeIcon(largeIcon)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(Planner.show(c, ""))
            .addAction(extraAction(c, "Batal", dismissIt, themeCol))
            .addAction(extraAction(c, "Tunda", dismissIt, themeCol))
            .addAction(extraAction(c, "Selesai", dismissIt, themeCol))
            .build();
    }

    static Notification make(Context c,String id,String step,boolean ringing){
        JSONObject t=Planner.task(c,id),cfg=Planner.config(c);
        int themeCol = parseHexColor(ExtraScheduler.themeColor(c), 0xFF246348);
        if(t==null)return base(c,VISUAL,themeCol).setContentTitle("MaMind").build();

        String due=t.optString("due");
        String title=t.optString("title","Pengingat MaMind");
        String gName=groupName(c,t);
        String clock=due.length()>=16?due.substring(11,16):"";
        String kind=Planner.TEST.equals(id)?"test":"agenda";

        int ringColor = themeCol;
        String badge = "Now";
        String subText = Planner.TEST.equals(id) ? "Uji Alarm" : gName;
        String timeLead = "";
        String dateText = due.isEmpty() ? "Uji bunyi dan getaran" : LocalDateTime.parse(due).format(DATE);
        String place = t.optString("place", "");

        if (!due.isEmpty()) {
            long diffMs = Plan.at(t, "due", ZoneId.systemDefault()) - System.currentTimeMillis();
            long diffMin = Math.round(diffMs / 60000.0);
            if (diffMin < -1) {
                ringColor = 0xFFC62828;
                badge = "!";
                long absM = Math.abs(diffMin);
                String lateStr = absM >= 60 ? ((absM / 60) + " jam") : (absM + " mnt");
                subText = gName + " · Terlewat " + lateStr;
            } else if (diffMin <= 1) {
                ringColor = 0xFFC62828;
                badge = "Now";
                timeLead = "Sekarang · ";
            } else if (diffMin <= 360) {
                ringColor = 0xFFE66A2C;
                badge = diffMin < 60 ? (diffMin + "m") : (Math.round(diffMin / 60.0) + "j");
                timeLead = (diffMin < 60 ? (diffMin + " menit lagi · ") : (Math.round(diffMin / 60.0) + " jam lagi · "));
            } else {
                ringColor = themeCol;
                long days = Math.max(1, Math.round(diffMin / 1440.0));
                badge = "H-" + days;
                timeLead = (days == 1 ? "Besok · " : (days + " hari lagi · "));
            }
        } else if (Planner.TEST.equals(id)) {
            badge = "Uji";
        }

        String bodyText = timeLead + dateText + (place.isEmpty() ? "" : (" · " + place));
        Bitmap largeIcon = makeBadgeIcon(c, kind, ringColor, badge);
        Notification.Builder b=base(c,ringing?RING:VISUAL,ringColor)
          .setSubText(subText)
          .setContentTitle(title)
          .setContentText(bodyText)
          .setLargeIcon(largeIcon)
          .setStyle(new Notification.BigTextStyle().bigText(bodyText))
          .setContentIntent(Planner.show(c,id))
          .setCategory(ringing?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
          .setOngoing(true);

        if(ringing){
            Intent screen=new Intent(c,RingActivity.class).setData(Planner.uri("ring",id,step))
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",bodyText).putExtra("clock",clock)
                .putExtra("group",gName);
            PendingIntent open=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);if(full(c))b.setFullScreenIntent(open,true);
        }else if(!due.isEmpty()&&!step.equals("due")&&!step.equals("due_late")&&Plan.at(t,"due",ZoneId.systemDefault())>System.currentTimeMillis())
            b.setTimeoutAfter(Math.max(1000,Plan.at(t,"due",ZoneId.systemDefault())-System.currentTimeMillis()));

        if(!Planner.TEST.equals(id))b.addAction(action(c,"Batal","cancel",id,step,themeCol));
        b.addAction(action(c,"Tunda","snooze",id,step,themeCol));
        if(Planner.TEST.equals(id))b.addAction(action(c,"Matikan","skip",id,step,themeCol));
        else b.addAction(action(c,"Selesai","done",id,step,themeCol));
        return b.build();
    }

    static Notification makeExtra(Context c,String kind,String id,String step,String title,String subtitle,
                                  String clock,String tone,String sholatName,String city,boolean routine,boolean ringing){
        int themeCol = parseHexColor(ExtraScheduler.themeColor(c), 0xFF246348);
        boolean isSholat = "sholat".equals(kind) || "sholat_pre".equals(kind);
        int ringColor = isSholat ? 0xFF1B6D7C : (ringing ? 0xFFE66A2C : themeCol);
        String badge = "sholat_pre".equals(kind) ? (ExtraScheduler.sholatCfg(c).optInt("preMinutes", 5) + "m")
            : ("sholat".equals(kind) ? "Adzan" : (clock.isEmpty() ? "Alarm" : clock.replace(':', '.')));

        String ch=ringing?RING:("sholat_pre".equals(kind)?SHOLAT_PRE:VISUAL);
        String subText=isSholat?("Sholat · "+(city.isEmpty()?"Kemenag RI":city)):(routine?"Alarm Rutin":"Alarm");
        Bitmap largeIcon = makeBadgeIcon(c, kind, ringColor, badge);

        Notification.Builder b=base(c,ch,ringColor)
            .setSubText(subText)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setLargeIcon(largeIcon)
            .setStyle(new Notification.BigTextStyle().bigText(subtitle))
            .setCategory(ringing?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
            .setOngoing(true);

        Intent dismissIt=new Intent(c,ReminderReceiver.class).setAction("dismiss_extra")
            .setData(Planner.uri("dismiss_extra",id,step))
            .putExtra("id",id).putExtra("step",step).putExtra("kind",kind).putExtra("routine",routine);

        if(ringing){
            Intent screen=new Intent(c,RingActivity.class).setData(Planner.uri("ring",id,step))
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",subtitle).putExtra("clock",clock)
                .putExtra("tone",tone).putExtra("sholatName",sholatName).putExtra("city",city)
                .putExtra("routine",routine);
            PendingIntent open=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);
            if(full(c))b.setFullScreenIntent(open,true);

            Intent snoozeIt=new Intent(c,ReminderReceiver.class).setAction("snooze_extra")
                .setData(Planner.uri("snooze_extra",id,step))
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",subtitle).putExtra("clock",clock)
                .putExtra("tone",tone).putExtra("sholatName",sholatName).putExtra("city",city)
                .putExtra("routine",routine);
            b.addAction(extraAction(c,"Tunda",snoozeIt,themeCol));
            b.addAction(extraAction(c,"sholat".equals(kind)?"Sudah Sholat":"Matikan",dismissIt,themeCol));
        }else{
            b.setContentIntent(Planner.show(c,"")).setAutoCancel(true);
            b.addAction(extraAction(c,"Siap, OTW Wudhu",dismissIt,ringColor));
        }
        return b.build();
    }

    static List<JSONObject> active(JSONObject s){
        List<JSONObject> rows=new ArrayList<>();JSONArray a=Plan.arr(s,"tasks");
        for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(Plan.active(t))rows.add(t);}
        Collections.sort(rows,Comparator.comparing(o->o.optString("due")));return rows;
    }

    // "Agenda aktif" persistent board removed so notifications never double up.
    static void board(Context c,JSONObject s){
        cancel(c,Planner.BOARD,"board");
    }

    static void summary(Context c,JSONObject s,boolean night){
        if(!allowed(c,VISUAL))return;
        int themeCol = parseHexColor(ExtraScheduler.themeColor(c), 0xFF246348);
        long now=System.currentTimeMillis(),end=night?LocalDate.now().plusDays(2).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli():now+604800000L;
        Notification.InboxStyle lines=new Notification.InboxStyle();int count=0;
        for(JSONObject t:active(s)){
            long when=Plan.at(t,"due",ZoneId.systemDefault());
            if((night||when>=now)&&when<end&&++count<=7)lines.addLine(LocalDateTime.parse(t.optString("due")).format(DATE)+" · "+t.optString("title"));
        }
        if(count>0){
            wakeScreenBriefly(c,5000);
            Bitmap icon = makeBadgeIcon(c, "agenda", themeCol, String.valueOf(count));
            post(c,night?Planner.NIGHT:Planner.WEEK,"summary",base(c,VISUAL,themeCol)
               .setSubText("Ringkasan")
               .setContentTitle(night?"Belum selesai & besok":"Agenda minggu ini")
               .setContentText(count+" agenda")
               .setLargeIcon(icon)
               .setStyle(lines).setAutoCancel(true).setContentIntent(Planner.show(c,night?"_all":Planner.WEEK)).build());
        }
    }
}
