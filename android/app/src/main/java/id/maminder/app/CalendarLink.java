package id.maminder.app;

import android.content.*;
import android.database.Cursor;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import java.util.*;
import java.time.*;
import org.json.*;

/** Only events carrying the MaMinders identifier are eligible. No automatic uploads. */
final class CalendarLink {
    static String list(ContentResolver r)throws JSONException {
        JSONArray out=new JSONArray();
        try(Cursor q=r.query(Calendars.CONTENT_URI,new String[]{Calendars._ID,Calendars.CALENDAR_DISPLAY_NAME,Calendars.ACCOUNT_NAME},
            Calendars.CALENDAR_ACCESS_LEVEL+">=500 AND "+Calendars.VISIBLE+"=1",null,null)){
            if(q!=null)while(q.moveToNext())out.put(new JSONObject().put("id",q.getLong(0)).put("name",q.getString(1)+" · "+q.getString(2)));
        }return out.toString();
    }
    static String rows(ContentResolver r,long cal)throws JSONException{
        JSONArray out=new JSONArray();
        try(Cursor q=r.query(Events.CONTENT_URI,new String[]{Events._ID,Events.TITLE,Events.DTSTART,Events.DESCRIPTION},
            Events.CALENDAR_ID+"=? AND "+Events.DELETED+"=0 AND "+Events.DESCRIPTION+" LIKE ?",
            new String[]{String.valueOf(cal),"MaMinders/%"},Events.DTSTART+" DESC")){
            if(q!=null)while(q.moveToNext()){
                String marker=q.getString(3),name=q.getString(1);
                if(name==null||marker==null||!marker.matches("MaMinders/[a-zA-Z0-9_-]{1,120}"))continue;
                out.put(new JSONObject().put("key",marker.substring("MaMinders/".length())).put("event",q.getLong(0))
                  .put("title",name.replaceFirst("^\\[Selesai\\] ","")).put("done",name.startsWith("[Selesai] "))
                  .put("due",Plan.fmt(q.getLong(2),ZoneId.systemDefault())));
            }
        }return out.toString();
    }
    static boolean put(ContentResolver r,long cal,JSONObject t)throws JSONException{
        String key=t.getString("key");if(!key.matches("[a-zA-Z0-9_-]{1,120}"))return false;
        String marker="MaMinders/"+key;ZoneId zone=ZoneId.systemDefault();
        long start=Plan.at(t.getString("due"),"due",zone);
        ContentValues v=new ContentValues();
        v.put(Events.TITLE,(t.optBoolean("done")?"[Selesai] ":"")+t.getString("title"));
        v.put(Events.DTSTART,start);v.put(Events.DTEND,start+900000);v.put(Events.EVENT_TIMEZONE,zone.getId());
        if(t.optLong("event")>0)
            return r.update(Events.CONTENT_URI,v,Events._ID+"=? AND "+Events.CALENDAR_ID+"=? AND "+Events.DESCRIPTION+"=?",
                new String[]{t.optString("event"),String.valueOf(cal),marker})==1;
        v.put(Events.CALENDAR_ID,cal);v.put(Events.DESCRIPTION,marker);
        return r.insert(Events.CONTENT_URI,v)!=null;
    }
}
