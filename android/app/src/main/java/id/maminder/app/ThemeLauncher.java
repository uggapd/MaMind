package id.maminder.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;

// Launcher entries are finite Android resources. The in-app logo uses the exact theme.
final class ThemeLauncher {
    private static final String[] LABELS={"Giok","Samudra","Nila","Anggrek","Terakota","Kopi","Merah","Jingga","Emas","Lumut","Toska","Biru","Ungu","Mawar","Abu","Hitam"};
    private static final int[] COLORS={0xff28664D,0xff16627F,0xff5152A3,0xff8E477B,0xffA14630,0xff745239,0xffBA2934,0xffAF4C06,0xff886900,0xff558011,0xff05786F,0xff2458B7,0xff763DB0,0xffAC386B,0xff595E66,0xff1B1C20};
    private static final int ON=PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    private static final int OFF=PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
    private static final int KEEP=PackageManager.DONT_KILL_APP;
    private static int closest(int rgb) {
        float[] target=new float[3], candidate=new float[3];
        Color.colorToHSV(rgb,target);
        int bestIndex=0;double best=Double.MAX_VALUE;
        for(int i=0;i<COLORS.length;i++){
            if(rgb==COLORS[i])return i;
            Color.colorToHSV(COLORS[i],candidate);
            double angle=Math.abs(target[0]-candidate[0]);
            double h=Math.min(angle,360-angle)/55;
            double s=candidate[1]-target[1],v=candidate[2]-target[2];
            double score=h*h*target[1]*candidate[1]+s*s*.55+v*v*.52;
            if(score<best){bestIndex=i;best=score;}
        }
        return bestIndex;
    }
    static synchronized boolean apply(Context ctx,String hex){
        if(hex==null||!hex.matches("#[a-fA-F0-9]{6}"))return false;
        try{
            int pick=closest(Color.parseColor(hex));
            PackageManager pm=ctx.getPackageManager();
            List<ComponentName> on=new ArrayList<>(),off=new ArrayList<>();
            for(int i=0;i<LABELS.length;i++){
                ComponentName alias=new ComponentName(ctx,"id.maminder.app.Icon"+LABELS[i]);
                int setting=pm.getComponentEnabledSetting(alias);
                boolean active=setting==ON||(setting==PackageManager.COMPONENT_ENABLED_STATE_DEFAULT&&i==0);
                if(i==pick&&!active)on.add(alias);
                if(i!=pick&&active)off.add(alias);
            }
            if(on.isEmpty()&&off.isEmpty())return true;
            if(Build.VERSION.SDK_INT>=33)applyBatch(pm,on,off);
            else{
                // Enable the replacement first so even an interrupted update leaves an entry.
                for(ComponentName n:on)pm.setComponentEnabledSetting(n,ON,KEEP);
                for(ComponentName n:off)pm.setComponentEnabledSetting(n,OFF,KEEP);
            }
            return true;
        }catch(RuntimeException e){return false;}
    }
    @android.annotation.TargetApi(33)
    private static void applyBatch(PackageManager pm,List<ComponentName> on,List<ComponentName> off){
        List<PackageManager.ComponentEnabledSetting> changes=new ArrayList<>();
        for(ComponentName n:on)changes.add(new PackageManager.ComponentEnabledSetting(n,ON,KEEP));
        for(ComponentName n:off)changes.add(new PackageManager.ComponentEnabledSetting(n,OFF,KEEP));
        pm.setComponentEnabledSettings(changes);
    }
}
