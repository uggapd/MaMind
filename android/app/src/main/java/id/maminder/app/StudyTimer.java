package id.maminder.app;

import android.app.*;
import android.content.*;
import org.json.JSONObject;

/** One study session alarm. Android delivers it even when the WebView is paused. */
public final class StudyTimer extends BroadcastReceiver {
    static final String CHANNEL="study_finish", KEY="study_clock";
    static final int ID=64;
    static String data(Context c){return Planner.prefs(c).getString(KEY,"{}");}
    static PendingIntent operation(Context c){
        return PendingIntent.getBroadcast(c,ID,new Intent(c,StudyTimer.class),
                PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    static synchronized void update(Context c,String json){
        try{
            JSONObject state=new JSONObject(json);
            if(json.length()>8192)return;
            Planner.prefs(c).edit().putString(KEY,state.toString()).apply();
            c.getSystemService(NotificationManager.class).cancel(ID);
            restore(c);
        }catch(Exception ignored){}
    }
    static synchronized void restore(Context c){
        try{
            JSONObject s=new JSONObject(data(c));
            long end=s.optLong("until");
            AlarmManager am=c.getSystemService(AlarmManager.class);
            PendingIntent pending=operation(c);
            am.cancel(pending);
            if(end<=0||s.optLong("delivered")==end)return;
            if(end<=System.currentTimeMillis()){finish(c,s);return;}
            if(Planner.exact(c))try{
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,end,pending);
                return;
            }catch(SecurityException ignored){}
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,end,pending);
        }catch(Exception e){android.util.Log.w("MaMinders","Timer belum dijadwalkan");}
    }
    static void finish(Context c,JSONObject s)throws Exception{
        long end=s.optLong("until");
        if(end<=0||s.optLong("delivered")==end)return;
        Planner.prefs(c).edit().putString(KEY,s.put("delivered",end).toString()).apply();
        if(System.currentTimeMillis()-end>3600000L)return;
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Timer belajar",NotificationManager.IMPORTANCE_HIGH));
        if(!Notices.allowed(c,CHANNEL))return;
        boolean work="work".equals(s.optString("stage","work"));
        String title=work?"Waktu belajar selesai":"Waktu istirahat selesai";
        nm.notify(ID,Notices.base(c,CHANNEL).setContentTitle(title)
                .setContentText("Ketuk untuk membuka timer MaMinders.").setAutoCancel(true)
                .setContentIntent(Planner.show(c,"_study")).setCategory(Notification.CATEGORY_REMINDER).build());
    }
    @Override public void onReceive(Context c,Intent i){restore(c);}
}
