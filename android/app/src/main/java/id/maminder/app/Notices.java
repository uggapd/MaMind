package id.maminder.app;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.graphics.Typeface;
import android.text.SpannableString;
import android.text.style.StyleSpan;
import org.json.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

final class Notices {
    static final String VISUAL="agenda_visual", RING="agenda_alarm";
    static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("EEE d MMM, HH.mm",new Locale("id","ID"));
    static void channels(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        for(String id:new String[]{VISUAL,RING,"status"}) {
            NotificationChannel ch=new NotificationChannel(id,id.equals(RING)?"Alarm agenda":id.equals("status")?"Agenda aktif":"Tenggat dan ringkasan",id.equals("status")?NotificationManager.IMPORTANCE_LOW:NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null,null); ch.enableVibration(false); ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }
    static boolean allowed(Context c,String channel) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(channel);
        return nm.areNotificationsEnabled() && (ch==null || ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static boolean full(Context c) { return Build.VERSION.SDK_INT<34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent(); }
    static Notification.Builder base(Context c,String channel) {
        channels(c);
        return new Notification.Builder(c,channel).setSmallIcon(R.drawable.bell).setColor(0xff357455)
            .setVisibility(Planner.config(c).optBoolean("private")?Notification.VISIBILITY_PRIVATE:Notification.VISIBILITY_PUBLIC).setShowWhen(true);
    }
    static CharSequence boldLabel(String s){SpannableString sp=new SpannableString(s);sp.setSpan(new StyleSpan(Typeface.BOLD),0,s.length(),0);return sp;}
    static Notification.Action action(Context c,String label,String act,String id,String step) {
        CharSequence lbl="Selesai".equals(label)?boldLabel(label):label;
        return new Notification.Action.Builder(null,lbl,Planner.operation(c,Planner.intent(c,act,id,step))).build();
    }
    static Notification.Action _unused_old_action(Context c,String label,String act,String id,String step) {
        return new Notification.Action.Builder(null,label,Planner.operation(c,Planner.intent(c,act,id,step))).build();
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
        return prefix+(step.equals("due")||step.equals("loop")||Plan.audible(step)&&!step.equals("aLater")||step.startsWith("v")||step.startsWith("d")?Plan.remaining(diff):Plan.what(step,t));
    }
    static Notification make(Context c,String id,String step,boolean ringing){
        JSONObject t=Planner.task(c,id),cfg=Planner.config(c);
        if(t==null)return base(c,VISUAL).setContentTitle("MaMind").build();
        String due=t.optString("due");
        String text=due.isEmpty()?"Uji bunyi dan getaran":t.optString("title")+" · "+LocalDateTime.parse(due).format(DATE);
        Notification.Builder b=base(c,ringing?RING:VISUAL).setContentTitle(heading(t,step,cfg)).setContentText(text)
          .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(Planner.show(c,id))
          .setCategory(ringing?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
          .setOngoing(ringing||step.equals("d3")||step.equals("d1")||step.equals("v4320")||step.equals("v1440"));
        if(ringing){
            Intent screen=new Intent(c,RingActivity.class).setData(Planner.uri("ring",id,step)).putExtra("id",id).putExtra("step",step);
            PendingIntent open=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            b.setContentIntent(open);if(full(c))b.setFullScreenIntent(open,true);
        }else if(!due.isEmpty()&&!step.equals("due")&&Plan.at(t,"due",ZoneId.systemDefault())>System.currentTimeMillis())
            b.setTimeoutAfter(Math.max(1000,Plan.at(t,"due",ZoneId.systemDefault())-System.currentTimeMillis()));
        if(!id.equals(Planner.TEST))b.addAction(action(c,"Selesai","done",id,step));
        boolean after=!due.isEmpty()&&System.currentTimeMillis()+cfg.optInt("snooze",10)*Plan.MIN>Plan.at(t,"due",ZoneId.systemDefault());
        b.addAction(action(c,"Tunda "+cfg.optInt("snooze",10)+(after?" mnt (lewat)":" mnt"),"snooze",id,step)).addAction(action(c,ringing?"Matikan":"Lewati","skip",id,step));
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
        if(count>0)post(c,night?Planner.NIGHT:Planner.WEEK,"summary",base(c,VISUAL).setContentTitle(night?"Belum selesai & besok":"Agenda seminggu ke depan")
           .setContentText(count+" agenda").setStyle(lines).setAutoCancel(true).setContentIntent(Planner.show(c,night?"_all":Planner.WEEK)).build());
    }
}
