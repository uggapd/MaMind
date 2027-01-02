package id.maminder.app;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;
import java.time.*;
import java.util.*;

final class Planner {
    static final String TEST = "_test", WEEK = "_week", STATE = "state";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("agenda"+GoogleSession.profile(c), Context.MODE_PRIVATE); }
    static JSONObject state(Context c) throws JSONException {
        return new JSONObject(prefs(c).getString(STATE, "{\"tasks\":[]}"));
    }
    static JSONObject task(Context c,String id) {
        try {
            if (TEST.equals(id)) return new JSONObject().put("id", TEST).put("title", "Uji Alarm MaMind").put("due","").put("alarm",true);
            JSONArray a = state(c).getJSONArray("tasks");
            for (int i=0;i<a.length();i++) if (a.getJSONObject(i).getString("id").equals(id)) return a.getJSONObject(i);
        } catch (JSONException ignored) {}
        return null;
    }
    static Uri uri(String action,String id,String step) {
        return new Uri.Builder().scheme("maminder").authority("local").appendPath(action).appendPath(id).appendPath(step).build();
    }
    static Intent intent(Context c,String action,String id,String step) {
        return new Intent(c,ReminderReceiver.class).setAction(action).setData(uri(action,id,step))
                .putExtra("id",id).putExtra("step",step);
    }
    static PendingIntent operation(Context c,Intent it) {
        return PendingIntent.getBroadcast(c,0,it,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent show(Context c,String id) {
        return PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class).setData(uri("open",id,""))
            .putExtra("id",id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static boolean exact(Context c) {
        return Build.VERSION.SDK_INT<31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static void schedule(Context c,String id,String step,long when) {
        AlarmManager am=c.getSystemService(AlarmManager.class);
        PendingIntent pi=operation(c,intent(c,"fire",id,step).putExtra("when",when));
        if(exact(c)) try {
            if(Plan.audible(step)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(when,show(c,id)),pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);
            return;
        } catch(SecurityException ignored) {}
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);
    }
    static String key(String id,String step){ return id+"/"+step; }
    static synchronized int notificationId(Context c,String id,String step) {
        String k="number/"+key(id,step); SharedPreferences p=prefs(c);
        int number=p.getInt(k,0);
        if(number==0){number=p.getInt("counter",100)+1;p.edit().putInt("counter",number).putInt(k,number).apply();}
        return number;
    }
    static final String DISPATCH="_clock",NIGHT="_night",BOARD="_board";
    static JSONObject config(Context c){
        try{return Plan.cfg(state(c));}catch(Exception e){return new JSONObject();}
    }
    static void cancel(Context c,String id,String step){
        PendingIntent pi=PendingIntent.getBroadcast(c,0,intent(c,"fire",id,step),PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
        if(pi!=null){c.getSystemService(AlarmManager.class).cancel(pi);pi.cancel();}
    }
    static void clearTask(Context c,JSONObject t){
        String id=t.optString("id");
        Set<String> stages=new HashSet<>(Plan.steps(t));
        String prefix="number/"+id+"/";
        for(String k:prefs(c).getAll().keySet())if(k.startsWith(prefix))stages.add(k.substring(prefix.length()));stages.addAll(Plan.STEPS);stages.add("later");stages.add("aLater");
        if(id.equals(TEST))stages=Collections.singleton("test");
        for(String step:stages){cancel(c,id,step);Notices.cancel(c,id,step);RingService.dismiss(c,id,step);}
    }
    static void log(JSONObject t,String action)throws JSONException{
        JSONArray events=Plan.arr(t,"history");events.put(new JSONObject().put("when",Plan.fmt(System.currentTimeMillis(),ZoneId.systemDefault())).put("text",action));t.put("history",events);
    }
    static Map<String,JSONObject> index(JSONObject s)throws JSONException{
        Map<String,JSONObject> m=new LinkedHashMap<>();JSONArray a=s.getJSONArray("tasks");
        for(int i=0;i<a.length();i++){
            JSONObject t=a.getJSONObject(i);String id=t.getString("id");
            if(!id.matches("[a-zA-Z0-9][a-zA-Z0-9_-]{0,120}")||m.put(id,t)!=null)throw new JSONException("ID agenda");
        }return m;
    }
    static String signature(JSONObject t){
        JSONObject r=Plan.obj(t,"rules");
        return t.optString("due")+"|"+t.optBoolean("done")+"|"+t.optBoolean("cancel")+"|"+t.optBoolean("alarm",true)+"|"+r.optString("a")+"|"+r.optString("v")+"|"+t.optString("begin")+"|"+t.optInt("prep")+"|"+t.optInt("trip");
    }
    static synchronized String save(Context c,String previous,String next)throws JSONException{
        JSONObject current=state(c),s=new JSONObject(next);
        if(!new JSONObject(previous).toString().equals(current.toString()))return "STALE";
        Map<String,JSONObject> old=index(current), newer=index(s);List<JSONObject> clear=new ArrayList<>();
        for(Map.Entry<String,JSONObject> entry:old.entrySet()){
            JSONObject prior=entry.getValue(),t=newer.get(entry.getKey());
            if(t==null||!signature(prior).equals(signature(t))){
                clear.add(prior);if(t!=null){t.remove("snooze");t.remove("laterSound");}
            }
        }
        Plan.expand(s,LocalDate.now());
        for(JSONObject t:index(s).values())if(Plan.active(t))for(String step:Plan.steps(t))Plan.at(t,step,ZoneId.systemDefault());
        if(!write(c,s))return "";
        if(!Plan.cfg(current).optBoolean("board",true)&&Plan.cfg(s).optBoolean("board",true))prefs(c).edit().remove("dismissedBoard").apply();
        for(JSONObject t:clear)clearTask(c,t);
        reset(c);return prefs(c).getString(STATE,"");
    }
    static boolean write(Context c,JSONObject s){
        SharedPreferences p=prefs(c);String prev=p.getString(STATE,"{\"tasks\":[]}");
        if(p.edit().putString(STATE,s.toString()).commit())return true;
        p.edit().putString(STATE,prev).apply();return false;
    }
    static synchronized boolean handle(Context c,String id,String step,String action,long duration){
        try{
            if(TEST.equals(id)){
                if(action.equals("snooze")){long when=System.currentTimeMillis()+duration;prefs(c).edit().putLong("testTime",when).apply();schedule(c,id,step,when);}
                else prefs(c).edit().remove("testTime").apply();
            }else{
                JSONObject s=state(c),t=index(s).get(id);if(t==null||!Plan.active(t))return false;
                if(action.equals("done")){t.put("done",true).put("doneAt",System.currentTimeMillis());t.remove("snooze");log(t,"Selesai dari notifikasi");}
                else if(action.equals("cancel")){t.put("cancel",true);t.remove("snooze");log(t,"Dibatalkan dari pengingat");}
                else if(action.equals("snooze")){
                    long when=System.currentTimeMillis()+duration;
                    boolean sound=Plan.audible(t,step)||(step.equals("board")&&Plan.cfg(s).optBoolean("boardSound"));
                    t.put("snooze",when).put("laterSound",sound);
                    log(t,"Ditunda hingga "+Plan.fmt(when,ZoneId.systemDefault()).replace('T',' '));
                }else log(t,Plan.audible(t,step)?"Bunyi dimatikan":"Pemberitahuan dilewati");
                if(!write(c,s))return false;
                if(action.equals("done")||action.equals("cancel"))clearTask(c,t);
            }
            if(!"board".equals(step)){Notices.cancel(c,id,step);RingService.dismiss(c,id,step);}
            reset(c);return true;
        }catch(Exception e){android.util.Log.e("MaMind","Gagal menyimpan tindakan",e);return false;}
    }
    static synchronized void reset(Context c){
        try{poll(c);}catch(Exception e){android.util.Log.e("MaMind","Penjadwalan gagal",e);prefs(c).edit().putBoolean("planError",true).apply();}
        ExtraScheduler.scheduleAll(c);
        CloudSync.schedule(c);
    }
    static void arm(Context c,String step,long when){
        if(when==Long.MAX_VALUE)cancel(c,DISPATCH,step);
        else schedule(c,DISPATCH,step,when);
    }
    // Two system timers serve all active tasks, including long series and custom profiles.
    private static void poll(Context c)throws JSONException{
        long now=System.currentTimeMillis(),sound=Long.MAX_VALUE,visual=Long.MAX_VALUE;
        SharedPreferences pref=prefs(c);long since=pref.getLong("cursor",now);
        JSONObject s=state(c),cfg=Plan.cfg(s);
        boolean changed=Plan.expand(s,LocalDate.now())>0;
        ZoneId z=ZoneId.systemDefault();JSONArray a=s.getJSONArray("tasks");
        long tick=LocalDate.now().plusDays(1).atStartOfDay(z).toInstant().toEpochMilli();
        for(int i=0;i<a.length();i++){
            JSONObject t=a.getJSONObject(i);if(!Plan.active(t))continue;
            long due=Plan.at(t,"due",z);String id=t.optString("id");
            long later=t.optLong("snooze");
            if(later>0){
                boolean beep=t.optBoolean("laterSound");
                if(later<=now){
                    if(now-later<15*Plan.MIN)ReminderReceiver.deliver(c,t,beep?"aLater":"later",cfg);
                    t.remove("snooze");changed=true;
                }else if(beep&&!Plan.quiet(cfg,t,later,z))sound=Math.min(sound,later);else visual=Math.min(visual,later);
            }
            long expire=due+cfg.optInt("lateFor")*Plan.MIN;
            if(cfg.optBoolean("board",true)&&cfg.optBoolean("keepLate",true)&&cfg.optInt("lateFor")>0&&expire>now)visual=Math.min(visual,expire);
            if(due<=since&&due<=now)continue;
            long lastAlarm=0;String ring=null;
            for(String step:Plan.steps(t)){
                long at=Plan.at(t,step,z);
                if(at>now){
                    if(Plan.audible(t,step)&&!Plan.quiet(cfg,t,at,z))sound=Math.min(sound,at);else visual=Math.min(visual,at);
                }else if(at>since&&at>t.optLong("scheduledAt",0)){
                    if(step.equals("a0")){
                        if(now-at<15*Plan.MIN)ReminderReceiver.deliver(c,t,step,cfg);
                        else if(now-at<86400000)ReminderReceiver.deliver(c,t,"due_late",cfg);
                    }else if(step.equals("due")){
                        if(now-at<15*Plan.MIN)ReminderReceiver.deliver(c,t,step,cfg);
                        else if(now-at<86400000)ReminderReceiver.deliver(c,t,"due_late",cfg);
                    }else if(due>now){
                        if(Plan.audible(t,step)){
                            if(at>lastAlarm&&now-at<15*Plan.MIN){lastAlarm=at;ring=step;}
                        }else if(now-at<60*Plan.MIN)ReminderReceiver.deliver(c,t,step,cfg);
                    }
                }
            }
            if(ring!=null&&!(later>0&&t.optBoolean("laterSound")&&Math.abs(later-lastAlarm)<Plan.MIN))ReminderReceiver.deliver(c,t,ring,cfg);
            long start=due-cfg.optInt("lead",1440)*Plan.MIN;
            if(cfg.optBoolean("board",true)&&start>now)visual=Math.min(visual,start);
            int interval=cfg.optInt("repeatBoard");
            if(cfg.optBoolean("board",true)&&interval>=5&&start<=now&&due>now&&later<=now){
                long gap=interval*Plan.MIN;
                long anchor=Math.max(start,t.optLong("scheduledAt",start));
                long n=anchor+Math.max(1,Math.floorDiv(now-anchor,gap)+1)*gap;
                long previous=n-gap;
                if(n<due)visual=Math.min(visual,n);
                if(previous>since&&previous>anchor&&previous>lastAlarm&&now-previous<60000&&Notices.allowed(c,Notices.VISUAL))
                    Notices.post(c,id,"loop",Notices.make(c,id,"loop",false));
            }
        }
        if(changed&&!write(c,s))throw new JSONException("write");
        for(String k:new String[]{WEEK,NIGHT}){
            boolean night=k.equals(NIGHT);
            if(cfg.optBoolean(night?"night":"week",!night)){
                long next=Plan.summary(since,cfg,night);
                if(next<=now&&now-next<3600000)Notices.summary(c,s,night);
                tick=Math.min(tick,Plan.summary(now,cfg,night));
            }
        }
        long test=pref.getLong("testTime",0);
        if(test>now)schedule(c,TEST,"test",test);
        arm(c,"alarm",sound);arm(c,"visual",Math.min(visual,tick));
        pref.edit().putLong("cursor",now).putBoolean("planError",false).apply();
        Notices.board(c,s);AgendaWidget.refresh(c,s);
    }
}
