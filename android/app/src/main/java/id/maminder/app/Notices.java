package id.maminder.app;

import android.app.*;
import android.content.*;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.*;
import android.text.SpannableString;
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

        NotificationChannel statusCh=new NotificationChannel("status","Agenda aktif",NotificationManager.IMPORTANCE_LOW);
        statusCh.setSound(null,null);
        statusCh.enableVibration(false);
        statusCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(statusCh);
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
    static Notification.Builder base(Context c,String channel) {
        channels(c);
        return new Notification.Builder(c,channel).setSmallIcon(R.drawable.bell).setColor(0xff1b5e43)
            .setVisibility(Planner.config(c).optBoolean("private")?Notification.VISIBILITY_PRIVATE:Notification.VISIBILITY_PUBLIC).setShowWhen(true);
    }
    static CharSequence boldLabel(String s){SpannableString sp=new SpannableString(s);sp.setSpan(new StyleSpan(Typeface.BOLD),0,s.length(),0);return sp;}
    static Notification.Action action(Context c,String label,String act,String id,String step) {
        boolean bold="Selesai".equals(label)||"Matikan".equals(label)||"Sudah Sholat".equals(label)||"Siap, OTW Wudhu".equals(label);
        CharSequence lbl=bold?boldLabel(label):label;
        return new Notification.Action.Builder(null,lbl,Planner.operation(c,Planner.intent(c,act,id,step))).build();
    }
    static Notification.Action extraAction(Context c,String label,Intent it) {
        boolean bold="Matikan".equals(label)||"Sudah Sholat".equals(label)||"Siap, OTW Wudhu".equals(label);
        CharSequence lbl=bold?boldLabel(label):label;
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
        if(t==null)return base(c,VISUAL).setContentTitle("MaMind").build();
        String due=t.optString("due");
        String title=t.optString("title","Pengingat MaMind");
        String clock=due.length()>=16?due.substring(11,16):"";
        String sub=due.isEmpty()?"Uji bunyi dan getaran":heading(t,step,cfg)+" · "+LocalDateTime.parse(due).format(DATE);
        String kind=Planner.TEST.equals(id)?"test":"agenda";
        Notification.Builder b=base(c,ringing?RING:VISUAL)
          .setSubText(Planner.TEST.equals(id)?"Uji Alarm":"Agenda")
          .setContentTitle(title).setContentText(sub)
          .setStyle(new Notification.BigTextStyle().bigText(sub)).setContentIntent(Planner.show(c,id))
          .setCategory(ringing?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
          .setOngoing(ringing||step.equals("d3")||step.equals("d1")||step.equals("v4320")||step.equals("v1440"));
        if(ringing){
            Intent screen=new Intent(c,RingActivity.class).setData(Planner.uri("ring",id,step))
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",sub).putExtra("clock",clock);
            PendingIntent open=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);if(full(c))b.setFullScreenIntent(open,true);
        }else if(!due.isEmpty()&&!step.equals("due")&&!step.equals("due_late")&&Plan.at(t,"due",ZoneId.systemDefault())>System.currentTimeMillis())
            b.setTimeoutAfter(Math.max(1000,Plan.at(t,"due",ZoneId.systemDefault())-System.currentTimeMillis()));
        if(!Planner.TEST.equals(id))b.addAction(action(c,"Batal","cancel",id,step));
        int snoozeM=cfg.optInt("snooze",10);
        b.addAction(action(c,"Tunda "+snoozeM+" mnt","snooze",id,step));
        if(Planner.TEST.equals(id))b.addAction(action(c,"Matikan","skip",id,step));
        else b.addAction(action(c,"Selesai","done",id,step));
        return b.build();
    }
    static Notification makeExtra(Context c,String kind,String id,String step,String title,String subtitle,
                                  String clock,String tone,String sholatName,String city,boolean routine,boolean ringing){
        String ch=ringing?RING:("sholat_pre".equals(kind)?SHOLAT_PRE:VISUAL);
        String subText="sholat".equals(kind)||"sholat_pre".equals(kind)?("Sholat · "+(city.isEmpty()?"Kemenag RI":city)):"Alarm";
        Notification.Builder b=base(c,ch)
            .setSubText(subText)
            .setContentTitle(title)
            .setContentText(subtitle)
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
            b.addAction(extraAction(c,"Tunda 10 mnt",snoozeIt));
            b.addAction(extraAction(c,"sholat".equals(kind)?"Sudah Sholat":"Matikan",dismissIt));
        }else{
            b.setContentIntent(Planner.show(c,"")).setAutoCancel(true);
            b.addAction(extraAction(c,"Siap, OTW Wudhu",dismissIt));
        }
        return b.build();
    }
    static List<JSONObject> active(JSONObject s){
        List<JSONObject> rows=new ArrayList<>();JSONArray a=Plan.arr(s,"tasks");
        for(int i=0;i<a.length();i++){JSONObject t=a.optJSONObject(i);if(Plan.active(t))rows.add(t);}
        Collections.sort(rows,Comparator.comparing(o->o.optString("due")));return rows;
    }
    static void board(Context c,JSONObject s){
        long now=System.currentTimeMillis();JSONObject cfg=Plan.cfg(s);ZoneId z=ZoneId.systemDefault();
        List<JSONObject> rows=new ArrayList<>();JSONObject next=null,late=null;
        if(cfg.optBoolean("board",true)&&allowed(c,"status"))for(JSONObject t:active(s)){
            long at=Plan.at(t,"due",z);
            if(t.optLong("snooze")>now)continue;
            if(at<=now){if(cfg.optBoolean("keepLate",true)&&(cfg.optInt("lateFor")<=0||now-at<cfg.optInt("lateFor")*Plan.MIN))late=t;}
            else if(at-now<=cfg.optInt("lead",1440)*Plan.MIN||cfg.optBoolean("allDay")&&t.optString("due").startsWith(LocalDate.now().toString())){
                if(next==null)next=t;rows.add(t);
            }
        }
        if(late!=null)rows.add(late);
        if(next==null)next=late;
        if(next==null){cancel(c,Planner.BOARD,"board");return;}
        String id=next.optString("id");long when=Plan.at(next,"due",z);String token=String.valueOf(when)+(when<=now?"L":"N");
        if((id+"/"+token).equals(Planner.prefs(c).getString("dismissedBoard","")))return;
        String caption=LocalDateTime.parse(next.optString("due")).format(DATE);
        Notification.Builder b=base(c,"status").setOngoing(true).setOnlyAlertOnce(true)
                .setSubText("Agenda aktif").setContentTitle(next.optString("title"))
                .setContentText((when<=now?"Terlambat · ":"")+caption).setContentIntent(Planner.show(c,id))
                .setDeleteIntent(Planner.operation(c,Planner.intent(c,"hide",id,token))).setShowWhen(false);
        if(cfg.optBoolean("countdown",true)&&when>now)b.setWhen(when).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
        if(cfg.optBoolean("allDay")&&rows.size()>1){
            Notification.InboxStyle style=new Notification.InboxStyle().setBigContentTitle("Agenda terdekat");
            for(int i=0;i<Math.min(6,rows.size());i++){
                JSONObject t=rows.get(i);style.addLine(LocalDateTime.parse(t.optString("due")).format(DATE)+" · "+t.optString("title"));
            }b.setStyle(style);
        }
        if(cfg.optBoolean("boardDone",true))b.addAction(action(c,"Selesai","done",id,"board"));
        if(cfg.optBoolean("boardDelay",true))b.addAction(action(c,"Tunda "+cfg.optInt("snooze",10)+" mnt","snooze",id,"board"));
        b.addAction(new Notification.Action.Builder(null,"Buka",Planner.show(c,id)).build());
        post(c,Planner.BOARD,"board",b.build());
    }
    static void summary(Context c,JSONObject s,boolean night){
        if(!allowed(c,VISUAL))return;
        long now=System.currentTimeMillis(),end=night?LocalDate.now().plusDays(2).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli():now+604800000L;
        Notification.InboxStyle lines=new Notification.InboxStyle();int count=0;
        for(JSONObject t:active(s)){
            long when=Plan.at(t,"due",ZoneId.systemDefault());
            if((night||when>=now)&&when<end&&++count<=7)lines.addLine(LocalDateTime.parse(t.optString("due")).format(DATE)+" · "+t.optString("title"));
        }
        if(count>0){
            wakeScreenBriefly(c,5000);
            post(c,night?Planner.NIGHT:Planner.WEEK,"summary",base(c,VISUAL).setContentTitle(night?"Belum selesai & besok":"Agenda seminggu ke depan")
               .setContentText(count+" agenda").setStyle(lines).setAutoCancel(true).setContentIntent(Planner.show(c,night?"_all":Planner.WEEK)).build());
        }
    }
}
