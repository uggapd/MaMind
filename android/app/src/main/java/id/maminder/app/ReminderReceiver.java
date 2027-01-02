package id.maminder.app;
import android.content.*;
import android.widget.Toast;
import org.json.JSONObject;
import java.time.ZoneId;

public class ReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        String action=i.getAction();
        if(action==null)return;
        if(CloudSync.ACTION_SYNC.equals(action)){
            CloudSync.run(c, goAsync());
            return;
        }
        if("fire_extra".equals(action)){
            ExtraScheduler.scheduleAll(c);
            return;
        }
        String id=i.getStringExtra("id"),step=i.getStringExtra("step");
        if(id==null||step==null)return;
        if("dismiss_extra".equals(action)){
            Notices.cancel(c,id,step);
            RingService.dismiss(c,id,step);
            String kind=i.getStringExtra("kind");
            boolean routine=i.getBooleanExtra("routine",true);
            if("alarm".equals(kind)&&!routine)ExtraScheduler.markAlarmRemoved(c,id);
            return;
        }
        if("snooze_extra".equals(action)){
            Notices.cancel(c,id,step);
            RingService.dismiss(c,id,step);
            int snoozeM=Planner.config(c).optInt("snooze",10);
            ExtraScheduler.snoozeExtra(c,
                nvl(i.getStringExtra("kind"),"alarm"), id,
                nvl(i.getStringExtra("title"),"Pengingat MaMind"),
                nvl(i.getStringExtra("subtitle"),""),
                nvl(i.getStringExtra("clock"),""),
                nvl(i.getStringExtra("tone"),""),
                nvl(i.getStringExtra("sholatName"),""),
                nvl(i.getStringExtra("city"),""),
                i.getBooleanExtra("routine",false),
                i.getBooleanExtra("adzanSound",true),
                snoozeM*Plan.MIN);
            return;
        }
        synchronized(Planner.class){
            if(action.equals("fire")){
                if(Planner.TEST.equals(id)){
                    long at=Planner.prefs(c).getLong("testTime",0);
                    if(at!=0&&at==i.getLongExtra("when",0)){
                        Planner.prefs(c).edit().remove("testTime").apply();
                        deliver(c,Planner.task(c,id),"test",Planner.config(c));
                    }
                }else Planner.reset(c);
            }else if(action.equals("hide")){
                Planner.prefs(c).edit().putString("dismissedBoard",id+"/"+step).apply();
            }else if(!Planner.handle(c,id,step,action,Planner.config(c).optInt("snooze",10)*Plan.MIN))
                Toast.makeText(c,"Perubahan belum tersimpan. Periksa agenda.",Toast.LENGTH_LONG).show();
        }
    }
    private static String nvl(String s,String d){return s==null?d:s;}
    static void deliver(Context c,JSONObject t,String step,JSONObject cfg){
        if(t==null)return;
        String id=t.optString("id");
        boolean sound=!"due_late".equals(step)&&Plan.audible(t,step)&&(step.equals("test")||!Plan.quiet(cfg,t,System.currentTimeMillis(),ZoneId.systemDefault()));
        if(sound&&Notices.allowed(c,Notices.RING)){
            String kind=Planner.TEST.equals(id)?"test":"agenda";
            String due=t.optString("due");
            String clock=due.length()>=16?due.substring(11,16):"";
            String tone=Plan.obj(t,"rules").optString("tone","");
            if(tone.isEmpty())tone=ExtraScheduler.toneFor(c,Planner.TEST.equals(id)?"alarm":"agenda");
            try{
                c.startForegroundService(new Intent(c,RingService.class)
                    .putExtra("id",id).putExtra("step",step).putExtra("due",due)
                    .putExtra("kind",kind).putExtra("title",t.optString("title","Pengingat MaMind"))
                    .putExtra("subtitle",Notices.heading(t,step,cfg))
                    .putExtra("clock",clock).putExtra("tone",tone).putExtra("group",Notices.groupName(c,t)));
                return;
            }catch(RuntimeException e){android.util.Log.w("MaMind","Alarm dibatasi sistem",e);}
        }
        if(Notices.allowed(c,Notices.VISUAL)){
            Notices.wakeScreenBriefly(c,6000);
            Notices.post(c,id,step,Notices.make(c,id,step,false));
        }
    }
}
