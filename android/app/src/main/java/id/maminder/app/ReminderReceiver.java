package id.maminder.app;
import android.content.*;
import android.widget.Toast;
import org.json.JSONObject;
import java.time.ZoneId;

public class ReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        String id=i.getStringExtra("id"),step=i.getStringExtra("step"),action=i.getAction();
        if(id==null||step==null||action==null)return;
        synchronized(Planner.class){
            if(action.equals("fire")){
                if(id.equals(Planner.TEST)){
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
    static void deliver(Context c,JSONObject t,String step,JSONObject cfg){
        String id=t.optString("id");
        boolean sound=Plan.audible(step)&&(step.equals("test")||!Plan.quiet(cfg,t,System.currentTimeMillis(),ZoneId.systemDefault()));
        if(sound&&Notices.allowed(c,Notices.RING)){
            try{c.startForegroundService(new Intent(c,RingService.class).putExtra("id",id).putExtra("step",step).putExtra("due",t.optString("due")));return;}
            catch(RuntimeException e){android.util.Log.w("MaMinders","Alarm dibatasi sistem",e);}
        }
        if(Notices.allowed(c,Notices.VISUAL))Notices.post(c,id,step,Notices.make(c,id,step,false));
    }
}
