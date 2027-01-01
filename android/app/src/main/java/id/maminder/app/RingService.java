package id.maminder.app;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.util.*;
import org.json.*;

public class RingService extends Service {
    private static RingService live;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String,Signal> signals=new LinkedHashMap<>();
    private String foreground;
    private MediaPlayer player;
    private Vibrator vibrator;
    private static class Signal{
        final String id,step; Runnable timeout;
        Signal(String id,String step){this.id=id;this.step=step;}
    }
    @Override public void onCreate(){super.onCreate();live=this;Notices.channels(this);}
    static void dismiss(Context c,String id,String step) {
        Runnable stop=()->{if(live!=null)live.remove(Planner.key(id,step));};
        if(Looper.myLooper()==Looper.getMainLooper())stop.run();else new Handler(Looper.getMainLooper()).post(stop);
    }
    static boolean ringing(String id,String step){return live!=null && live.signals.containsKey(Planner.key(id,step));}
    @Override public int onStartCommand(Intent i,int flags,int startId){
        if(i==null){stopSelf();return START_NOT_STICKY;}
        String id=i.getStringExtra("id"),step=i.getStringExtra("step"),key=Planner.key(id,step);
        JSONObject task=Planner.task(this,id);
        Signal s=new Signal(id,step);
        Notification note=Notices.make(this,id,step,true);
        if(foreground==null){
            startForeground(Planner.notificationId(this,id,step),note);foreground=key;
        }else Notices.post(this,id,step,note);
        Signal old=signals.put(key,s);
        if(old!=null && old.timeout!=null)handler.removeCallbacks(old.timeout);
        if(task==null||(!id.equals(Planner.TEST)&&(!Plan.active(task)||!task.optString("due").equals(i.getStringExtra("due"))||
              (!step.equals("aLater")&&!Plan.steps(task).contains(step))))){
            remove(key);return START_NOT_STICKY;
        }
        JSONObject r=Plan.obj(task,"rules");
        if(signals.size()==1 && player==null)play(r);
        boolean last=true;
        if(!id.equals(Planner.TEST)&&!step.equals("aLater"))for(String k:Plan.steps(task))
            if(Plan.audible(k)&&Plan.minutes(k)<Plan.minutes(step))last=false;
        int duration=id.equals(Planner.TEST)?1:r.optInt(last?"last":"duration",last?0:5);
        if(duration>0){
            s.timeout=()->remove(key);handler.postDelayed(s.timeout,duration*60000L);
        }
        return START_NOT_STICKY;
    }
    private void play(JSONObject r){
        AudioAttributes attr=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        Uri sound=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        String tone=r.optString("tone");
        if(tone.equals("bell"))sound=null;
        else if(tone.startsWith("content://"))sound=Uri.parse(tone);
        try {
            if(sound==null)throw new Exception();
            player=new MediaPlayer();player.setAudioAttributes(attr);player.setDataSource(this,sound);player.prepare();
        }catch(Exception e){
            if(player!=null)player.release();
            player=MediaPlayer.create(this,R.raw.alarm,attr,0);
        }
        if(player!=null){
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.setLooping(true);player.start();
        }
        vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);
        if(vibrator!=null && vibrator.hasVibrator()&&!"off".equals(r.optString("vibrate")))
            vibrator.vibrate(VibrationEffect.createWaveform("short".equals(r.optString("vibrate"))?new long[]{0,150,1300}:new long[]{0,400,200,400,1500},0),attr);
    }
    private void releaseAudio(){
        if(player!=null){player.release();player=null;}
        if(vibrator!=null){vibrator.cancel();vibrator=null;}
    }
    private void remove(String key){
        Signal old=signals.remove(key);
        if(old==null)return;
        if(old.timeout!=null)handler.removeCallbacks(old.timeout);
        if(key.equals(foreground)) {
            stopForeground(STOP_FOREGROUND_REMOVE);foreground=null;
            if(!signals.isEmpty()){
                Signal next=signals.values().iterator().next(); foreground=Planner.key(next.id,next.step);
                startForeground(Planner.notificationId(this,next.id,next.step),Notices.make(this,next.id,next.step,true));
            }
        }
        Notices.cancel(this,old.id,old.step);
        sendBroadcast(new Intent("id.maminder.app.RING_CHANGED").setPackage(getPackageName()));
        if(signals.isEmpty()){releaseAudio();stopSelf();}
    }
    @Override public void onDestroy(){
        handler.removeCallbacksAndMessages(null);releaseAudio();
        for(Signal s:signals.values())Notices.cancel(this,s.id,s.step);
        signals.clear(); live=null;super.onDestroy();
    }
    @Override public IBinder onBind(Intent i){return null;}
}
