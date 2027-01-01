package id.maminder.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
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
        final String id,step,kind,title,subtitle,clock,tone,sholatName,city;
        final boolean routine,adzanSound;
        Runnable timeout;
        Signal(String id,String step,String kind,String title,String subtitle,String clock,
               String tone,String sholatName,String city,boolean routine,boolean adzanSound){
            this.id=id;this.step=step;this.kind=kind;this.title=title;this.subtitle=subtitle;
            this.clock=clock;this.tone=tone;this.sholatName=sholatName;this.city=city;
            this.routine=routine;this.adzanSound=adzanSound;
        }
    }

    @Override public void onCreate(){super.onCreate();live=this;Notices.channels(this);}

    static void dismiss(Context c,String id,String step) {
        Runnable stop=()->{if(live!=null)live.remove(Planner.key(id,step));};
        if(Looper.myLooper()==Looper.getMainLooper())stop.run();else new Handler(Looper.getMainLooper()).post(stop);
    }

    static boolean ringing(String id,String step){return live!=null && live.signals.containsKey(Planner.key(id,step));}

    static void setDuck(float level) {
        final float vol=Math.max(0.05f,Math.min(1.0f,level));
        Runnable r=()->{
            try{if(live!=null&&live.player!=null&&live.player.isPlaying())live.player.setVolume(vol,vol);}
            catch(Exception ignored){}
        };
        if(Looper.myLooper()==Looper.getMainLooper())r.run();else new Handler(Looper.getMainLooper()).post(r);
    }

    static void stopImmediate() {
        Runnable r=()->{if(live!=null)live.releaseAudio();};
        if(Looper.myLooper()==Looper.getMainLooper())r.run();else new Handler(Looper.getMainLooper()).post(r);
    }

    private void startFg(int notifId, Notification note){
        if(Build.VERSION.SDK_INT>=29)startForeground(notifId,note,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(notifId,note);
    }

    private Notification buildNote(Signal s){
        if("alarm".equals(s.kind)||"sholat".equals(s.kind)){
            return Notices.makeExtra(this,s.kind,s.id,s.step,s.title,s.subtitle,s.clock,s.tone,s.sholatName,s.city,s.routine,true);
        }
        return Notices.make(this,s.id,s.step,true);
    }

    @Override public int onStartCommand(Intent i,int flags,int startId){
        if(i==null){stopSelf();return START_NOT_STICKY;}
        String id=i.getStringExtra("id"),step=i.getStringExtra("step");
        if(id==null||step==null){stopSelf();return START_NOT_STICKY;}
        String kind=i.getStringExtra("kind");
        if(kind==null)kind=Planner.TEST.equals(id)?"test":"agenda";
        String key=Planner.key(id,step);

        boolean isExtra="alarm".equals(kind)||"sholat".equals(kind);
        JSONObject task=isExtra?null:Planner.task(this,id);
        String title=i.getStringExtra("title");
        if(title==null)title=task!=null?task.optString("title","Pengingat MaMind"):"Pengingat MaMind";
        String subtitle=i.getStringExtra("subtitle");if(subtitle==null)subtitle="";
        String clock=i.getStringExtra("clock");if(clock==null)clock="";
        String tone=i.getStringExtra("tone");if(tone==null)tone="";
        String sholatName=i.getStringExtra("sholatName");if(sholatName==null)sholatName="";
        String city=i.getStringExtra("city");if(city==null)city="";
        String group=i.getStringExtra("group");if(group==null)group=task!=null?Notices.groupName(this,task):"";
        boolean routine=i.getBooleanExtra("routine",false);
        boolean adzanSound=i.getBooleanExtra("adzanSound",true);

        Signal s=new Signal(id,step,kind,title,subtitle,clock,tone,sholatName,city,routine,adzanSound);
        Notification note=buildNote(s);
        if(foreground==null){
            startFg(Planner.notificationId(this,id,step),note);foreground=key;
        }else Notices.post(this,id,step,note);

        Signal old=signals.put(key,s);
        if(old!=null && old.timeout!=null)handler.removeCallbacks(old.timeout);

        if(!isExtra){
            if(task==null||(!Planner.TEST.equals(id)&&(!Plan.active(task)||!task.optString("due").equals(i.getStringExtra("due"))||
                  (!step.equals("aLater")&&!step.equals("due")&&!Plan.steps(task).contains(step))))){
                remove(key);return START_NOT_STICKY;
            }
        }

        // Wake the screen and launch RingActivity directly as well as fullScreenIntent
        Notices.wakeScreenBriefly(this,12000);
        try{
            Intent screen=new Intent(this,RingActivity.class)
                .setData(Planner.uri("ring",id,step))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",subtitle).putExtra("clock",clock)
                .putExtra("tone",tone).putExtra("sholatName",sholatName).putExtra("city",city)
                .putExtra("routine",routine).putExtra("group",group);
            startActivity(screen);
        }catch(Exception ignored){}

        if(signals.size()==1 && player==null){
            JSONObject r=task!=null?Plan.obj(task,"rules"):new JSONObject();
            play(kind,tone,adzanSound,r);
        }

        int duration=Planner.TEST.equals(id)?1:("sholat".equals(kind)?5:10);
        if(!isExtra&&!Planner.TEST.equals(id)&&task!=null){
            JSONObject r=Plan.obj(task,"rules");
            duration=r.optInt("duration",5);
        }
        if(duration>0){
            s.timeout=()->remove(key);handler.postDelayed(s.timeout,duration*60000L);
        }
        return START_NOT_STICKY;
    }

    static int resolveRawTone(Context c, String kind, String tone){
        String clean=tone==null?"":tone.trim().replaceAll("[^a-zA-Z0-9_]","").toLowerCase(Locale.ROOT);
        if(!clean.isEmpty()){
            int res=c.getResources().getIdentifier(clean,"raw",c.getPackageName());
            if(res!=0)return res;
        }
        String saved=ExtraScheduler.toneFor(c,"test".equals(kind)?"alarm":kind);
        if(saved!=null&&!saved.isEmpty()){
            int res=c.getResources().getIdentifier(saved.replaceAll("[^a-zA-Z0-9_]","").toLowerCase(Locale.ROOT),"raw",c.getPackageName());
            if(res!=0)return res;
        }
        if("sholat".equals(kind))return R.raw.sholat_adzan_utama;
        if("agenda".equals(kind))return R.raw.agenda_xylophone;
        return R.raw.alarm_win11;
    }

    private void play(String kind, String tone, boolean adzanSound, JSONObject r){
        AudioAttributes attr=new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        boolean loop=!"sholat".equals(kind);

        try {
            player=new MediaPlayer();
            player.setAudioAttributes(attr);
            if("sholat".equals(kind)&&!adzanSound){
                AssetFileDescriptor afd=getResources().openRawResourceFd(R.raw.notif_mamind);
                player.setDataSource(afd.getFileDescriptor(),afd.getStartOffset(),afd.getLength());
                afd.close();
                loop=false;
            } else if(tone!=null && tone.startsWith("content://")){
                player.setDataSource(this,Uri.parse(tone));
            } else {
                int resId=resolveRawTone(this,kind,tone);
                AssetFileDescriptor afd=getResources().openRawResourceFd(resId);
                player.setDataSource(afd.getFileDescriptor(),afd.getStartOffset(),afd.getLength());
                afd.close();
            }
            player.prepare();
        } catch(Exception e){
            try{if(player!=null)player.release();}catch(Exception ignored){}
            player=MediaPlayer.create(this,R.raw.alarm,attr,0);
        }
        if(player!=null){
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setLooping(loop);
            player.setVolume(1.0f,1.0f);
            player.start();
        }
        vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);
        if(vibrator!=null && vibrator.hasVibrator()&&!"off".equals(r.optString("vibrate"))){
            long[] pat="sholat".equals(kind)?new long[]{0,280,400,280,2200}:
                ("short".equals(r.optString("vibrate"))?new long[]{0,150,1300}:new long[]{0,400,200,400,1500});
            vibrator.vibrate(VibrationEffect.createWaveform(pat,0),attr);
        }
    }

    private void releaseAudio(){
        if(player!=null){try{player.stop();}catch(Exception ignored){}try{player.release();}catch(Exception ignored){}player=null;}
        if(vibrator!=null){try{vibrator.cancel();}catch(Exception ignored){}vibrator=null;}
    }

    private void remove(String key){
        Signal old=signals.remove(key);
        if(old==null)return;
        if(old.timeout!=null)handler.removeCallbacks(old.timeout);
        if(key.equals(foreground)) {
            stopForeground(STOP_FOREGROUND_REMOVE);foreground=null;
            if(!signals.isEmpty()){
                Signal next=signals.values().iterator().next(); foreground=Planner.key(next.id,next.step);
                startFg(Planner.notificationId(this,next.id,next.step),buildNote(next));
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
