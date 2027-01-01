package id.maminder.app;
import android.content.*;
public class ResetReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){Notices.channels(c);Planner.reset(c);StudyTimer.restore(c);}
}
