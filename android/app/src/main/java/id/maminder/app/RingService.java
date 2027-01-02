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
        final String id,step,kind,title,subtitle,clock,tone,sholatName,city,group;
        final boolean routine,adzanSound,preview;
        Runnable timeout;
        Signal(String id,String step,String kind,String title,String subtitle,String clock,
               String tone,String sholatName,String city,String group,boolean routine,boolean adzanSound,boolean preview){
            this.id=id;this.step=step;this.kind=kind;this.title=title;this.subtitle=subtitle;
            this.clock=clock;this.tone=tone;this.sholatName=sholatName;this.city=city;this.group=group;
            this.routine=routine;this.adzanSound=adzanSound;this.preview=preview;
        }
    }

    @Override public void onCreate(){super.onCreate();live=this;Notices.channels(this);}

    static void dismiss(Context c,String id,String step) {
        Runnable stop=()->{if(live!=null)live.remove(Planner.key(id,step));};
        if(Looper.myLooper()==Looper.getMainLooper())stop.run();else new Handler(Looper.getMainLooper()).post(stop);
    }

    static boolean ringing(String id,String step){return live!=null && live.signals.containsKey(Planner.key(id,step));}

    static void setDuck(float level) {
        final float vol=Math.max(0.03f,Math.min(1.0f,level));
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

    /** Shared vibration helper respecting user's vibration strength setting (off / soft / medium / strong). */
    static void vibrateWithStrength(Context c, String type) {
        try {
            String str = ExtraScheduler.vibrateStrength(c);
            if ("off".equals(str)) return;
            Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            int amp = "soft".equals(str) ? 75 : ("strong".equals(str) ? 255 : 170);
            float durMul = "soft".equals(str) ? 0.75f : ("strong".equals(str) ? 1.35f : 1.0f);

            if ("success".equals(type)) {
                long[] t = new long[]{0, Math.round(30 * durMul), 24, Math.round(50 * durMul)};
                if (v.hasAmplitudeControl()) v.vibrate(VibrationEffect.createWaveform(t, new int[]{0, amp, 0, amp}, -1));
                else v.vibrate(VibrationEffect.createWaveform(t, -1));
            } else if ("hit".equals(type)) {
                v.vibrate(VibrationEffect.createOneShot(Math.round(20 * durMul), amp));
            } else if ("preview".equals(type)) {
                long[] t = new long[]{0, Math.round(90 * durMul), 60, Math.round(110 * durMul)};
                if (v.hasAmplitudeControl()) v.vibrate(VibrationEffect.createWaveform(t, new int[]{0, amp, 0, amp}, -1));
                else v.vibrate(VibrationEffect.createWaveform(t, -1));
            } else {
                v.vibrate(VibrationEffect.createOneShot(Math.round(12 * durMul), Math.max(40, amp - 30)));
            }
        } catch (Exception ignored) {}
    }

    /** Shared USAGE_ALARM SFX drag tone — clearly audible regardless of Media volume! */
    static void playAlarmDragSfx(String kind, int stepIndex) {
        final double[] notes = "sholat".equals(kind)
            ? new double[]{392.0, 440.0, 493.88, 587.33, 659.25, 783.99}
            : new double[]{523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66};
        final double freq = notes[Math.max(0, Math.min(notes.length - 1, stepIndex))];
        new Thread(() -> playSineBurstAlarm(new double[]{freq, freq * 2.0}, 105, 0.82f)).start();
    }

    /** Shared USAGE_ALARM completion SFX — checks res/raw first, then assets/audio, then rich fallback chord! */
    static void playAlarmDoneSfx(Context c, String kind) {
        String key = "sholat".equals(kind) ? "sholat" : ("agenda".equals(kind) ? "agenda" : "alarm");
        String resName = "sfx_" + key + "_done";
        AudioAttributes attr = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

        // 1. Try res/raw/sfx_{kind}_done
        try {
            int resId = c.getResources().getIdentifier(resName, "raw", c.getPackageName());
            if (resId != 0) {
                AssetFileDescriptor afd = c.getResources().openRawResourceFd(resId);
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(attr);
                mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
                mp.setVolume(1.0f, 1.0f);
                mp.setOnCompletionListener(MediaPlayer::release);
                mp.prepare();
                mp.start();
                return;
            }
        } catch (Exception ignored) {}

        // 2. Try assets/audio/sfx_{kind}_done.mp3
        try {
            AssetFileDescriptor afd = c.getAssets().openFd("audio/" + resName + ".mp3");
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(attr);
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            mp.setVolume(1.0f, 1.0f);
            mp.setOnCompletionListener(MediaPlayer::release);
            mp.prepare();
            mp.start();
            return;
        } catch (Exception ignored) {}

        // 3. Rich fallback chime per category on USAGE_ALARM (loud & distinct)
        final double[] chord = "sholat".equals(key)
            ? new double[]{392.0, 493.88, 587.33, 783.99}
            : ("agenda".equals(key)
                ? new double[]{587.33, 880.0, 1174.66}
                : new double[]{523.25, 659.25, 783.99, 1046.5});
        final int gapMs = "sholat".equals(key) ? 85 : 55;
        new Thread(() -> {
            for (double f : chord) {
                playSineBurstAlarm(new double[]{f, f * 1.5}, 150, 0.85f);
                try { Thread.sleep(gapMs); } catch (InterruptedException ignored) {}
            }
        }).start();
    }

    private static void playSineBurstAlarm(double[] freqs, int durMs, float amp) {
        int sr = 22050;
        int n = sr * durMs / 1000;
        short[] pcm = new short[n];
        for (int i = 0; i < n; i++) {
            double t = i / (double) sr;
            double attack = Math.min(1.0, i / (sr * 0.008));
            double decay = Math.pow(1.0 - (i / (double) n), 1.6);
            double env = attack * decay;
            double s = Math.sin(2.0 * Math.PI * freqs[0] * t);
            if (freqs.length > 1) s = s * 0.78 + Math.sin(2.0 * Math.PI * freqs[1] * t) * 0.22;
            pcm[i] = (short) Math.max(-32767, Math.min(32767, s * env * amp * 32767));
        }
        try {
            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sr)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(n * 2)
                .setTransferMode(AudioTrack.MODE_STATIC).build();
            track.write(pcm, 0, n);
            track.play();
            Thread.sleep(durMs + 35);
            track.release();
        } catch (Exception ignored) {}
    }

    private void startFg(int notifId, Notification note){
        if(Build.VERSION.SDK_INT>=29)startForeground(notifId,note,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(notifId,note);
    }

    private Notification buildNote(Signal s){
        if("alarm".equals(s.kind)||"sholat".equals(s.kind)||s.preview){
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
        boolean preview=i.getBooleanExtra("preview",false);
        String key=Planner.key(id,step);

        boolean isExtra="alarm".equals(kind)||"sholat".equals(kind)||preview;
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

        // Collision handling (preempt): if another alarm is currently ringing, cleanly stop it so the latest takes over!
        if (!signals.isEmpty() && !signals.containsKey(key)) {
            List<String> prevKeys = new ArrayList<>(signals.keySet());
            for (String pk : prevKeys) {
                Signal ps = signals.remove(pk);
                if (ps != null) {
                    if (ps.timeout != null) handler.removeCallbacks(ps.timeout);
                    Notices.cancel(this, ps.id, ps.step);
                }
            }
            releaseAudio();
            foreground = null;
        }

        Signal s=new Signal(id,step,kind,title,subtitle,clock,tone,sholatName,city,group,routine,adzanSound,preview);
        Notification note=buildNote(s);
        startFg(Planner.notificationId(this,id,step),note);
        foreground=key;

        Signal old=signals.put(key,s);
        if(old!=null && old.timeout!=null)handler.removeCallbacks(old.timeout);

        if(!isExtra){
            if(task==null||(!Planner.TEST.equals(id)&&(!Plan.active(task)||!task.optString("due").equals(i.getStringExtra("due"))||
                  (!step.equals("aLater")&&!step.equals("due")&&!Plan.steps(task).contains(step))))){
                remove(key);return START_NOT_STICKY;
            }
        }

        Notices.wakeScreenBriefly(this,12000);
        try{
            Intent screen=new Intent(this,RingActivity.class)
                .setData(Planner.uri("ring",id,step))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("id",id).putExtra("step",step).putExtra("kind",kind)
                .putExtra("title",title).putExtra("subtitle",subtitle).putExtra("clock",clock)
                .putExtra("tone",tone).putExtra("sholatName",sholatName).putExtra("city",city)
                .putExtra("routine",routine).putExtra("group",group).putExtra("preview",preview);
            startActivity(screen);
        }catch(Exception ignored){}

        releaseAudio();
        JSONObject r=task!=null?Plan.obj(task,"rules"):new JSONObject();
        play(kind,tone,adzanSound,r);

        int duration=Planner.TEST.equals(id)||preview?2:("sholat".equals(kind)?5:10);
        if(!isExtra&&!Planner.TEST.equals(id)&&task!=null){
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
        String vibPref = ExtraScheduler.vibrateStrength(this);
        vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);
        if(vibrator!=null && vibrator.hasVibrator() && !"off".equals(vibPref) && !"off".equals(r.optString("vibrate"))){
            int amp = "soft".equals(vibPref) ? 85 : ("strong".equals(vibPref) ? 255 : 175);
            long[] pat="sholat".equals(kind)?new long[]{0,280,400,280,2200}:
                ("soft".equals(vibPref)?new long[]{0,220,320,220,1700}:
                ("strong".equals(vibPref)?new long[]{0,520,180,520,1100}:new long[]{0,400,200,400,1500}));
            int[] amps=new int[]{0,amp,0,amp,0};
            if(vibrator.hasAmplitudeControl())vibrator.vibrate(VibrationEffect.createWaveform(pat,amps,0),attr);
            else vibrator.vibrate(VibrationEffect.createWaveform(pat,0),attr);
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
