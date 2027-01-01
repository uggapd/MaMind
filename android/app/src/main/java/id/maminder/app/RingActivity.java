package id.maminder.app;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.JSONObject;

public class RingActivity extends Activity{
    private String id,step;
    private final BroadcastReceiver changes=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent i){if(!RingService.ringing(id,step))finish();}
    };
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON|
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        IntentFilter filter=new IntentFilter("id.maminder.app.RING_CHANGED");
        if(Build.VERSION.SDK_INT>=33)registerReceiver(changes,filter,Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(changes,filter);
        show(getIntent());
    }
    @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);show(i);}
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String s,int size){
        TextView v=new TextView(this);v.setText(s);v.setTextColor(0xfff3f6f2);v.setTextSize(size);v.setPadding(0,0,0,dp(12));return v;
    }
    private void show(Intent i){
        id=i.getStringExtra("id");step=i.getStringExtra("step");
        JSONObject t=id==null?null:Planner.task(this,id);
        if(t==null||t.optBoolean("done")||!RingService.ringing(id,step)){finish();return;}
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER_VERTICAL);
        box.setPadding(dp(24),dp(40),dp(24),dp(40));box.setBackgroundColor(0xff295e49);
        box.addView(text("MaMind",18));box.addView(text(Notices.heading(t,step,Planner.config(this)),23));
        TextView title=text(t.optString("title"),36);title.setTypeface(Typeface.DEFAULT,Typeface.BOLD);box.addView(title);
        if(!t.optString("due").isEmpty())box.addView(text(java.time.LocalDateTime.parse(t.optString("due")).format(Notices.DATE),22));
        if(!id.equals(Planner.TEST)&&System.currentTimeMillis()+Planner.config(this).optInt("snooze",10)*Plan.MIN>Plan.at(t,"due",java.time.ZoneId.systemDefault()))
            box.addView(text("Tunda favorit melewati tenggat.",16));
        add(box,"Matikan alarm","skip");add(box,"Tunda "+Planner.config(this).optInt("snooze",10)+" menit","snooze");
        if(!id.equals(Planner.TEST)){
            Button other=new Button(this);other.setText("Pilih waktu tunda");other.setAllCaps(false);
            other.setOnClickListener(v->{
                java.time.LocalTime now=java.time.LocalTime.now().plusMinutes(10);
                new TimePickerDialog(this,(picker,h,m)->{
                    java.time.ZonedDateTime current=java.time.ZonedDateTime.now();
                    java.time.ZonedDateTime target=current.withHour(h).withMinute(m).withSecond(0).withNano(0);
                    if(!target.isAfter(current))target=target.plusDays(1);
                    long delta=target.toInstant().toEpochMilli()-System.currentTimeMillis();
                    new AlertDialog.Builder(this).setTitle("Tunda hingga "+target.format(Notices.DATE)+"?")
                        .setMessage(target.toInstant().toEpochMilli()>Plan.at(t,"due",java.time.ZoneId.systemDefault())?"Waktu ini melewati tenggat.":"Tenggat tetap sama.")
                        .setNegativeButton("Batal",null).setPositiveButton("Tunda",(d,w)->{if(Planner.handle(this,id,step,"snooze",delta))finish();}).show();
                },now.getHour(),now.getMinute(),true).show();
            });box.addView(other);add(box,"Tandai selesai","done");
        }
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.addView(box);setContentView(scroll);
    }
    private void add(LinearLayout box,String label,String action){
        Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(19);
        b.setOnClickListener(v->{sendBroadcast(Planner.intent(this,action,id,step));finish();});box.addView(b);
    }
    @Override public void onDestroy(){unregisterReceiver(changes);super.onDestroy();}
}
