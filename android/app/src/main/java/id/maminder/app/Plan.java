package id.maminder.app;

import java.time.*;
import java.time.temporal.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.json.*;

/** All times in a task are wall-clock times. Only the scheduler uses epoch millis. */
final class Plan {
    static final ZoneId WIB=ZoneId.of("Asia/Jakarta");
    static final DateTimeFormatter FORMAT=DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm",Locale.ROOT);
    static final long MIN=60000;
    static final List<String> STEPS=Arrays.asList("d3","d1","a60","a15","due");
    static JSONObject cfg(JSONObject s){return obj(s,"cfg");}
    static JSONObject obj(JSONObject o,String k){JSONObject j=o.optJSONObject(k);return j==null?new JSONObject():j;}
    static JSONArray arr(JSONObject o,String k){JSONArray a=o.optJSONArray(k);return a==null?new JSONArray():a;}
    static boolean active(JSONObject t){return t!=null&&!t.optBoolean("done")&&!t.optBoolean("cancel")&&!t.optString("due").isEmpty();}
    static boolean audible(String step){return step!=null&&(step.startsWith("a")||step.equals("test"));}
    static boolean audible(JSONObject t,String step){
        if(audible(step))return true;
        return "due".equals(step)&&t!=null&&t.optBoolean("alarm",true);
    }
    static int minutes(String step){
        switch(step){
            case "d3":return 4320;
            case "d1":return 1440;
            case "due":return 0;
            default:return Integer.parseInt(step.substring(1));
        }
    }
    static long at(String due,String step,ZoneId z){
        return LocalDateTime.parse(due).minusMinutes(minutes(step)).atZone(z).toInstant().toEpochMilli();
    }
    static long at(JSONObject t,String step,ZoneId z){
        if(step.startsWith("c"))return at(arr(t,"checks").optJSONObject(Integer.parseInt(step.substring(1))).optString("due"),"due",z);
        if(step.equals("begin"))return at(t.optString("begin"),"due",z);
        return at(t.optString("due"),step,z);
    }
    static Set<String> steps(JSONObject t) {
        Set<String> out=new LinkedHashSet<>();
        if(!active(t))return out;
        JSONObject r=t.optJSONObject("rules");
        if(r==null){
            out.add("d3");out.add("d1");
            if(t.optBoolean("alarm",true)){out.add("a60");out.add("a15");}
        }else for(String k:new String[]{"v","a"}){
            JSONArray a=arr(r,k);
            for(int i=0;i<a.length();i++){
                int m=a.optInt(i,-1);if((m>0||m==0&&k.equals("a"))&&m<=525600)out.add(k+m);
            }
        }
        if(!t.optString("begin").isEmpty())out.add("begin");
        int trip=t.optInt("trip"),prep=t.optInt("prep");
        if(trip>0)out.add("t"+trip);
        if(prep>0)out.add("p"+(trip+prep));
        JSONArray list=arr(t,"checks");
        for(int i=0;i<list.length();i++){
            JSONObject item=list.optJSONObject(i);
            if(item!=null&&!item.optBoolean("ok")&&!item.optString("due").isEmpty())out.add("c"+i);
        }
        if(!out.contains("a0"))out.add("due");return out;
    }
    static boolean quiet(JSONObject cfg,JSONObject task,long when,ZoneId z){
        if(task!=null&&task.optBoolean("override"))return false;
        if(cfg.optBoolean("focus")&&(task==null||!"high".equals(task.optString("priority"))))return true;
        if(!cfg.optBoolean("quiet"))return false;
        LocalTime time=Instant.ofEpochMilli(when).atZone(z).toLocalTime();
        LocalTime start=LocalTime.parse(cfg.optString("from","22:00")),end=LocalTime.parse(cfg.optString("to","06:00"));
        return start.isBefore(end)?!time.isBefore(start)&&time.isBefore(end):!time.isBefore(start)||time.isBefore(end);
    }
    static String fmt(long when,ZoneId z){return Instant.ofEpochMilli(when).atZone(z).format(FORMAT);}
    static JSONArray preview(JSONObject t,JSONObject cfg,long now,ZoneId z)throws JSONException{
        List<JSONObject> lines=new ArrayList<>();
        for(String key:steps(t)){
            long when=at(t,key,z);
            boolean aud=audible(t,key);
            boolean silent=aud&&quiet(cfg,t,when,z);
            if(when>now)lines.add(new JSONObject().put("key",key).put("at",fmt(when,z)).put("sound",aud&&!silent).put("quiet",silent).put("label",what(key,t)));
        }
        Collections.sort(lines,Comparator.comparing(x->x.optString("at")));return new JSONArray(lines);
    }
    static String what(String step,JSONObject t){
        if(step.equals("begin"))return "Mulai mengerjakan";
        if(step.startsWith("c"))return "Ceklis · "+arr(t,"checks").optJSONObject(Integer.parseInt(step.substring(1))).optString("name");
        if(step.equals("test"))return "Uji alarm MaMind";
        if(step.startsWith("t"))return "Waktunya berangkat";
        if(step.startsWith("p"))return "Mulai bersiap";
        if(step.equals("due")||step.equals("due_late"))return "Tenggat";
        if(step.equals("later")||step.equals("aLater"))return "Pengingat lanjutan";
        return audible(t,step)?"Alarm":"Notifikasi";
    }
    static String label(String step){return step.equals("test")?"Uji alarm MaMind":step.equals("due")?"Tenggat sekarang":"Pengingat MaMind";}
    static String remaining(long delta){
        long n=(Math.abs(delta)+MIN-1)/MIN;
        if(n<=1&&delta<=0)return "Tenggat sekarang";
        String s=n>=1440?n/1440+" hari"+(n%1440>=60?" "+n%1440/60+" jam":""):n>=60?n/60+" jam"+(n%60!=0?" "+n%60+" menit":""):n+" menit";
        return delta>0?s+" lagi":"Terlambat "+s;
    }
    static long nextSummary(long now){return summary(now,new JSONObject(),false);}
    static long summary(long now,JSONObject cfg,boolean night){
        ZoneId zone=cfg.optBoolean("localWeek")||night?ZoneId.systemDefault():WIB;
        ZonedDateTime local=Instant.ofEpochMilli(now).atZone(zone);
        LocalTime time=LocalTime.parse(cfg.optString(night?"nightTime":"weekTime",night?"21:00":"07:00"));
        ZonedDateTime next=night?local.with(time):local.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(cfg.optInt("weekDay",7)))).with(time);
        return (next.isAfter(local)?next:night?next.plusDays(1):next.plusWeeks(1)).toInstant().toEpochMilli();
    }
    static LocalDate next(LocalDate d,LocalDate base,JSONObject s){
        int every=Math.max(1,Math.min(s.optInt("every",1),365));
        switch(s.optString("freq")){
            case "weekly":return d.plusWeeks(every);
            case "monthly":case "end":
                LocalDate m=d.withDayOfMonth(1).plusMonths(every);
                return m.withDayOfMonth("end".equals(s.optString("freq"))?m.lengthOfMonth():Math.min(base.getDayOfMonth(),m.lengthOfMonth()));
            case "days":
                String days=s.optString("days","");
                for(int i=1;i<=7;i++)if(days.contains(""+d.plusDays(i).getDayOfWeek().getValue()))return d.plusDays(i);
                return d.plusWeeks(1);
            default:return d.plusDays(every);
        }
    }
    static String shift(String t,long days){return t.isEmpty()?"":LocalDateTime.parse(t).plusDays(days).format(FORMAT);}
    // Materialise a rolling window plus the next occurrence. This also runs after reboot.
    static int expand(JSONObject s,LocalDate today)throws JSONException{
        JSONArray series=arr(s,"series"),tasks=s.getJSONArray("tasks");int n=0;
        for(int i=0;i<series.length();i++){
            JSONObject r=series.getJSONObject(i),seed=r.getJSONObject("seed");String due=seed.getString("due");
            LocalDate base=LocalDateTime.parse(due).toLocalDate(),last=LocalDate.parse(r.getString("last"));
            LocalDate limit=today.plusDays(45);
            if(last.isAfter(limit))continue;
            for(int guard=0;guard<4096;guard++){
                LocalDate d=next(last,base,r);
                if(!r.optString("until").isEmpty()&&d.isAfter(LocalDate.parse(r.optString("until"))))break;
                long offset=ChronoUnit.DAYS.between(base,d);
                JSONObject t=new JSONObject(seed.toString());
                t.put("id",r.getString("id")+"_"+d).put("slot",d.toString()).put("seriesId",r.getString("id")).put("due",shift(due,offset)).put("begin",shift(seed.optString("begin"),offset)).put("done",false).put("cancel",false);
                t.remove("linkId");t.remove("history");t.remove("laterSound");t.remove("doneAt");t.remove("snooze");
                JSONArray checks=arr(t,"checks");
                for(int j=0;j<checks.length();j++){JSONObject item=checks.getJSONObject(j);item.put("ok",false).put("due",shift(item.optString("due"),offset));}
                tasks.put(t);r.put("last",d.toString());last=d;n++;
                if(d.isAfter(limit))break;
            }
        }
        return n;
    }
}
