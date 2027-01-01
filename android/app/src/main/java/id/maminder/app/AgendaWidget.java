package id.maminder.app;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.time.*;
import java.util.*;
import org.json.*;
public class AgendaWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){try{refresh(c,Planner.state(c));}catch(Exception ignored){}}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle b){onUpdate(c,m,new int[]{id});}
    static void refresh(Context c,JSONObject s){
        AppWidgetManager manager=AppWidgetManager.getInstance(c);
        for(int widget:manager.getAppWidgetIds(new ComponentName(c,AgendaWidget.class))){
            int height=manager.getAppWidgetOptions(widget).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
            int capacity=height<135?1:height<208?3:6;
            RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.agenda_widget);
            List<JSONObject> list=Notices.active(s);StringBuilder out=new StringBuilder();
            String id="";int late=0,shown=0;
            for(JSONObject t:list){
                if(Plan.at(t,"due",ZoneId.systemDefault())<System.currentTimeMillis()){late++;continue;}
                if(shown++>=capacity)break;
                if(id.isEmpty())id=t.optString("id");else out.append("\n");
                LocalDateTime d=LocalDateTime.parse(t.optString("due"));
                out.append(d.toLocalDate().equals(LocalDate.now())?d.toLocalTime().toString():d.format(Notices.DATE)).append("   ").append(t.optString("title"));
            }
            if(out.length()==0)out.append(late>0?late+" agenda terlambat":"Belum ada jadwal");
            if(late>0&&shown>0&&capacity>1)out.append("\n").append(late).append(" terlambat");
            view.setTextViewText(R.id.tasks,out.toString());view.setOnClickPendingIntent(R.id.open,Planner.show(c,"_home"));
            view.setOnClickPendingIntent(R.id.tasks,Planner.show(c,capacity==1&&!id.isEmpty()?id:"_all"));
            view.setOnClickPendingIntent(R.id.voice,Planner.show(c,"_voice"));view.setOnClickPendingIntent(R.id.add,Planner.show(c,"_new"));
            manager.updateAppWidget(widget,view);
        }
    }
}
