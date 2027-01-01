package id.maminder.app;

import android.app.*;
import android.content.*;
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

    static Bitmap makeBadgeIcon(Context c, String kind, int ringColor, String badgeText) {
        final int sz = 160;
        Bitmap bmp = Bitmap.createBitmap(sz, sz, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        float pad = 10f;
        float boxBottom = sz - 24f;
        RectF card = new RectF(pad, pad, sz - pad, boxBottom);
        float radius = 36f;

        p.setStyle(Paint.Style.FILL);
        p.setColor(Color.argb(46, Color.red(ringColor), Color.green(ringColor), Color.blue(ringColor)));
        cv.drawRoundRect(card, radius, radius, p);

        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(9f);
        p.setColor(ringColor);
        cv.drawRoundRect(card, radius, radius, p);

        float cx = sz / 2f;
        float cy = (pad + boxBottom) / 2f - 4f;
        Paint gp = new Paint(Paint.ANTI_ALIAS_FLAG);
        gp.setColor(ringColor);
        gp.setStyle(Paint.Style.STROKE);
        gp.setStrokeWidth(8.5f);
        gp.setStrokeCap(Paint.Cap.ROUND);
        gp.setStrokeJoin(Paint.Join.ROUND);

        if ("sholat".equals(kind) || "sholat_pre".equals(kind)) {
            Path moon = new Path();
            moon.addCircle(cx - 4f, cy, 26f, Path.Direction.CW);
            Path cut = new Path();
            cut.addCircle(cx + 12f, cy - 8f, 22f, Path.Direction.CW);
            moon.op(cut, Path.Op.DIFFERENCE);
            gp.setStyle(Paint.Style.FILL);
            cv.drawPath(moon, gp);
            cv.drawCircle(cx + 22f, cy - 16f, 5f, gp);
        } else if ("alarm".equals(kind) || "test".equals(kind)) {
            cv.drawCircle(cx, cy + 3f, 24f, gp);
            cv.drawLine(cx, cy + 3f, cx, cy - 10f, gp);
            cv.drawLine(cx, cy + 3f, cx + 10f, cy + 9f, gp);
            cv.drawLine(cx - 24f, cy - 20f, cx - 13f, cy - 28f, gp);
            cv.drawLine(cx + 24f, cy - 20f, cx + 13f, cy - 28f, gp);
        } else {
            Path bell = new Path();
            bell.moveTo(cx - 20f, cy + 14f);
            bell.lineTo(cx - 17f, cy - 4f);
            bell.arcTo(new RectF(cx - 17f, cy - 24f, cx + 17f, cy + 10f), 180, 180, false);
            bell.lineTo(cx + 20f, cy + 14f);
            bell.close();
            cv.drawPath(bell, gp);
            cv.drawLine(cx - 24f, cy + 14f, cx + 24f, cy + 14f, gp);
            gp.setStyle(Paint.Style.FILL);
            cv.drawCircle(cx, cy + 23f, 5.5f, gp);
        }

        if (badgeText != null && !badgeText.isEmpty()) {
            Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
            tp.setColor(Color.WHITE);
            tp.setTypeface(Typeface.DEFAULT_BOLD);
            tp.setTextSize(badgeText.length() > 4 ? 22f : 25f);
            tp.setTextAlign(Paint.Align.CENTER);

            float tw = tp.measureText(badgeText);
            float bw = Math.max(46f, Math.min(sz - 12f, tw + 26f));
            float bh = 36f;
            RectF pill = new RectF(cx - bw / 2f, sz - bh - 2f, cx + bw / 2f, sz - 2f);

            Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
            bp.setStyle(Paint.Style.FILL);
            bp.setColor(ringColor);
            cv.drawRoundRect(pill, bh / 2f, bh / 2f, bp);

            Paint.FontMetrics fm = tp.getFontMetrics();
            float ty = pill.centerY() - (fm.ascent + fm.descent) / 2f;
            cv.drawText(badgeText, pill.centerX(), ty, tp);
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
        int col = isDanger ? 0xFFD64545 : (isPrimary ? accentColor : 0);
        CharSequence lbl = (isPrimary || isDanger) ? styledLabel(label, isPrimary, col) : label;
        return new Notification.Action.Builder(null,lbl,Planner.operation(c,Planner.intent(c,act,id,step))).build();
    }

    static Notification.Action extraAction(Context c,String label,Intent it,int accentColor) {
        boolean isPrimary="Matikan".equals(label)||"Sudah Sholat".equals(label)||"Siap, OTW Wudhu".equals(label);
        CharSequence lbl = isPrimary ? styledLabel(label, true, accentColor) : label;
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
        String bodyText = due.isEmpty() ? "Uji bunyi dan getaran" : LocalDateTime.parse(due).format(DATE);
        String place = t.optString("place", "");
        if (!place.isEmpty()) bodyText += " · " + place;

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
            } else if (diffMin <= 360) {
                ringColor = 0xFFE66A2C;
                badge = diffMin < 60 ? (diffMin + "m") : (Math.round(diffMin / 60.0) + "j");
            } else {
                ringColor = themeCol;
                long days = Math.max(1, Math.round(diffMin / 1440.0));
                badge = "H-" + days;
            }
        } else if (Planner.TEST.equals(id)) {
            badge = "Uji";
        }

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
        int snoozeM=cfg.optInt("snooze",10);
        b.addAction(action(c,"Tunda "+snoozeM+" mnt","snooze",id,step,themeCol));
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
            b.addAction(extraAction(c,"Tunda 10 mnt",snoozeIt,themeCol));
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
