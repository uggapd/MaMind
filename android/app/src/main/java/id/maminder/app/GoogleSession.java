package id.maminder.app;

import android.accounts.Account;
import android.app.Activity;
import android.content.*;
import android.os.CancellationSignal;
import androidx.credentials.*;
import androidx.credentials.exceptions.*;
import com.google.android.libraries.identity.googleid.*;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import com.google.firebase.auth.*;
import com.google.firebase.firestore.*;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** The Android activity owns Firebase credentials. The UI can only access its own agenda. */
final class GoogleSession {
    static final int DRIVE=607;
    private static final String DRIVE_FILE="https://www.googleapis.com/auth/drive.file";
    private final MainActivity activity;
    private final FirebaseAuth auth=FirebaseAuth.getInstance();
    private final CredentialManager credentials;
    private final String uid;
    private volatile JSONObject direct;
    private final FirebaseWire wire;
    private volatile boolean stopped;
    private static final java.util.concurrent.ExecutorService io=java.util.concurrent.Executors.newFixedThreadPool(3);
    private int driveRequest=-1;
    private volatile boolean switching=false;
    private CancellationSignal cancel;
    private int loginId=-1;
    private boolean verifying, usingSheet;
    // The WebView can miss evaluateJavascript during a lifecycle transition.
    // Cache only a whitelisted status for this Activity, never credentials.
    private volatile String loginReport="";
    String loginReport(){return loginReport;}
    private void report(int id,String kind,String value){
        loginReport=id+"|"+kind+"|"+value;
    }
    private void loginError(int n,int status,String text){
        report(n,"error",text);
        reply(n,status,text);
    }
    private final android.os.Handler timer=new android.os.Handler(android.os.Looper.getMainLooper());
    private final FirebaseAuth.AuthStateListener observer=a->refreshAccount();
    private final Runnable overdue=()->{
        int n=loginId;
        if(n<0 || !active())return;
        if(verifying){
            fail(n,"F-TIME • Firebase belum menjawab. Periksa jaringan lalu coba lagi.");
        }else{
            CancellationSignal old=cancel;
            fail(n,"G-TIME • Google belum merespons. Coba metode masuk lainnya.");
            if(old!=null)old.cancel();
        }
    };

    static String profile(Context c){
        return c.getSharedPreferences("mmSession",Context.MODE_PRIVATE).getString("active","");
    }
    static String key(String id){
        if(id.isEmpty())return "";
        try{
            byte[] bytes=MessageDigest.getInstance("SHA-256").digest(id.getBytes(StandardCharsets.UTF_8));
            StringBuilder s=new StringBuilder();
            for(byte b:bytes)s.append(String.format(Locale.US,"%02x",b&255));
            return s.toString();
        }catch(Exception e){throw new IllegalStateException(e);}
    }
    GoogleSession(MainActivity a){
        activity=a;
        credentials=CredentialManager.create(a);
        FirebaseUser user=auth.getCurrentUser();
        direct=AccountVault.load(a);
        wire=new FirebaseWire(a.getString(R.string.project_id),a.getString(R.string.google_api_key),
            a.getString(R.string.google_app_id),a.getPackageName(),certificate(a));
        uid=direct!=null?direct.optString("uid"):user==null?"":user.getUid();
        if(!profile(a).equals(key(uid)))selectProfile(key(uid));
    }
    @SuppressWarnings("deprecation")
    static String certificate(Context c){
        try{
            byte[] sig=c.getPackageManager().getPackageInfo(c.getPackageName(),android.content.pm.PackageManager.GET_SIGNATURES).signatures[0].toByteArray();
            StringBuilder out=new StringBuilder();
            for(byte v:MessageDigest.getInstance("SHA-1").digest(sig))out.append(String.format(Locale.ROOT,"%02X",v&255));
            return out.toString();
        }catch(Exception ex){return "";}
    }
    void observe(){auth.addAuthStateListener(observer);}
    void pauseObserver(){auth.removeAuthStateListener(observer);}
    void refreshAccount(){
        if(stopped||direct!=null||switching||activity.isDestroyed()||activity.isFinishing())return;
        FirebaseUser current=auth.getCurrentUser();
        String next=current==null?"":current.getUid();
        if(!next.equals(uid)){
            if(loginId>=0)stage(loginId,"P");
            restart(key(next));
        }
    }
    void stop(){
        stopped=true;
        pauseObserver();
        timer.removeCallbacks(overdue);
        loginId=-1;
        if(cancel!=null)cancel.cancel();
    }
    boolean active(){return !stopped && !switching && !activity.isDestroyed() && profile(activity).equals(key(uid));}
    private void selectProfile(String id){
        synchronized(Planner.class){
            activity.getSharedPreferences("mmSession",Context.MODE_PRIVATE).edit().putString("active",id).commit();
            activity.getSystemService(android.app.NotificationManager.class).cancelAll();
            Planner.reset(activity);
            StudyTimer.restore(activity);
        }
    }
    private void restart(String id){
        if(switching||activity.isDestroyed()||activity.isFinishing())return;
        switching=true;
        timer.removeCallbacks(overdue);
        activity.detachProfile();
        selectProfile(id);
        activity.recreate();
    }
    String info(){
        if(direct!=null){
            try{return new JSONObject().put("owner",key(uid)).put("name",direct.getString("email")).toString();}
            catch(Exception e){return "{}";}
        }
        FirebaseUser u=auth.getCurrentUser();
        if(uid.isEmpty()||u==null||!uid.equals(u.getUid()))return "{}";
        try{return new JSONObject().put("owner",key(uid)).put("name",u.getEmail()).toString();}
        catch(Exception ex){return "{}";}
    }
    private void reply(int n,int status,String data){
        if(active())activity.js("window.mmResult?.("+n+","+status+","+JSONObject.quote(data)+")");
    }
    private void fail(int n,String message){
        if(n!=loginId)return;
        timer.removeCallbacks(overdue);
        loginId=-1;
        verifying=false;
        loginError(n,401,message);
    }
    private void stage(int n,String code){
        report(n,"stage",code);
        if(active())activity.js("window.mmLoginStage?.("+n+","+JSONObject.quote(code)+")");
    }
    private static String code(Exception e){
        String c=e instanceof FirebaseAuthException ? ((FirebaseAuthException)e).getErrorCode() : e.getClass().getSimpleName();
        return c!=null&&c.matches("[a-zA-Z0-9_-]{1,80}")?c:"UNKNOWN";
    }
    private void login(int n,boolean alternate){
        refreshAccount();
        if(!active())return;
        if(!uid.isEmpty()){loginError(n,409,"Keluar sebelum memilih akun lain.");return;}
        if(loginId>=0){
            loginError(n,409,"Login masih berjalan. Tunggu hasilnya.");
            return;
        }
        loginId=n;
        usingSheet=alternate;
        if(!alternate){
            loginWeb(n);
            return;
        }
        cancel=new CancellationSignal();
        stage(n,"G2");
        timer.postDelayed(overdue,60000);
        try{
            String client=activity.getString(R.string.default_web_client_id);
            GetCredentialRequest req=new GetCredentialRequest.Builder()
                .addCredentialOption(new GetSignInWithGoogleOption.Builder(client).build())
                .build();
            credentials.getCredentialAsync(activity,req,cancel,command->timer.post(command),
                new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
                    @Override public void onError(GetCredentialException error){
                        if(n!=loginId||verifying)return;
                        String note=error instanceof GetCredentialCancellationException ?
                            "Proses masuk berhenti. Anda bisa mencoba lagi." :
                            "Coba tombol Masuk dengan Google di atas.";
                        fail(n,"G2 • "+code(error)+" • "+note);
                    }
                    @Override public void onResult(GetCredentialResponse response){
                        if(n!=loginId||!active()||verifying||activity.isFinishing())return;
                        final String token;
                        try{
                            Credential item=response.getCredential();
                            if(!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(item.getType())){
                                fail(n,"T-TYPE • Jenis kredensial tidak sesuai.");return;
                            }
                            token=GoogleIdTokenCredential.createFrom(item.getData()).getIdToken();
                        }catch(Exception e){fail(n,"T • "+code(e)+" • MaMinders gagal membaca identitas Google.");return;}
                        verifying=true;
                        stage(n,"F");
                        timer.removeCallbacks(overdue);
                        timer.postDelayed(overdue,30000);
                        io.execute(()->{
                            try{
                                JSONObject session=wire.signIn(token);
                                timer.post(()->{
                                    if(n!=loginId||!active()||activity.isFinishing())return;
                                    try{
                                        AccountVault.save(activity,session);
                                        stage(n,"P");
                                        restart(key(session.getString("uid")));
                                    }catch(Exception e){fail(n,"P-STORE • Gagal menyimpan sesi di HP. Periksa ruang penyimpanan.");}
                                });
                            }catch(Exception e){
                                String why=e instanceof FirebaseWire.Failure?((FirebaseWire.Failure)e).tag:code(e);
                                timer.post(()->fail(n,"F • "+why+" • Verifikasi gagal. Periksa koneksi lalu coba lagi."));
                            }
                        });
                    }
                });
        }catch(Exception e){fail(n,"G2 • "+code(e)+" • MaMinders gagal membuka pemilih akun.");}
    }
    private void loginWeb(int n){
        cancel=null;
        stage(n,"G");
        timer.postDelayed(overdue,120000);
        try{
            OAuthProvider.Builder provider=OAuthProvider.newBuilder("google.com");
            provider.addCustomParameter("prompt","select_account");
            com.google.android.gms.tasks.Task<AuthResult> pending=auth.getPendingAuthResult();
            com.google.android.gms.tasks.Task<AuthResult> task=pending!=null
                ? pending
                : auth.startActivityForSignInWithProvider(activity,provider.build());
            task.addOnSuccessListener(activity,result->{
                if(n!=loginId||!active()||activity.isFinishing())return;
                FirebaseUser user=result!=null?result.getUser():auth.getCurrentUser();
                if(user==null){
                    fail(n,"F • Akun Google belum terbaca. Coba lagi.");
                    return;
                }
                stage(n,"P");
                timer.removeCallbacks(overdue);
                loginId=-1;
                verifying=false;
                restart(key(user.getUid()));
            }).addOnFailureListener(activity,e->{
                if(n!=loginId||verifying)return;
                fail(n,"G • "+code(e)+" • Proses masuk browser berhenti. Coba lagi.");
            });
        }catch(Exception e){
            fail(n,"G • "+code(e)+" • MaMinders gagal membuka browser login.");
        }
    }
    private void remote(int n,String operation,String revision,String body){
        io.execute(()->{
            try{
                JSONObject session=direct;
                if(session==null||!correct())return;
                if(session.getLong("until")<System.currentTimeMillis()+120000){
                    JSONObject updated=wire.renew(session);
                    synchronized(AccountVault.class){
                        if(!correct()||direct!=session)return;
                        AccountVault.save(activity,updated);direct=updated;session=updated;
                    }
                }
                if(!correct())return;
                String response=wire.agenda(session,operation,revision,body);
                timer.post(()->{if(correct())reply(n,200,response);});
            }catch(Exception e){
                int status=e instanceof FirebaseWire.Failure?((FirebaseWire.Failure)e).status:503;
                timer.post(()->reply(n,status==400?401:status,"Periksa sesi dan jaringan."));
            }
        });
    }
    private boolean correct(){
        if(direct!=null)return active()&&!uid.isEmpty();
        FirebaseUser u=auth.getCurrentUser();
        return !uid.isEmpty()&&u!=null&&uid.equals(u.getUid())&&active();
    }
    private void drive(int n) {
        if(driveRequest>=0){reply(n,409,"Selesaikan permintaan Drive sebelumnya.");return;}
        driveRequest=n;
        AuthorizationRequest request=AuthorizationRequest.builder()
            .setAccount(new Account(direct!=null?direct.optString("email"):auth.getCurrentUser().getEmail(),"com.google"))
            .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_FILE))).build();
        Identity.getAuthorizationClient(activity).authorize(request)
            .addOnSuccessListener(res->{
                if(!correct())return;
                try{
                    if(res.hasResolution()){
                        activity.startIntentSenderForResult(res.getPendingIntent().getIntentSender(),DRIVE,null,0,0,0);
                    }else finishDrive(res);
                }catch(Exception e){finishDrive(null);}
            }).addOnFailureListener(e->finishDrive(null));
    }
    void driveResult(int code,Intent data){
        try{
            finishDrive(code==Activity.RESULT_OK?Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data):null);
        }catch(Exception e){finishDrive(null);}
    }
    private void finishDrive(AuthorizationResult res){
        int n=driveRequest;driveRequest=-1;
        if(n<0||!correct())return;
        if(res==null||res.getAccessToken()==null)reply(n,403,"Akses Drive belum diberikan.");
        else reply(n,200,res.getAccessToken());
    }
    void dispatch(int n,String operation,String revision,String body){
        try{
            if(!active())return;
            if("login".equals(operation)||"loginSheet".equals(operation)){
                login(n,"loginSheet".equals(operation));return;
            }
            if(!correct()){reply(n,401,"Silakan masuk lagi.");return;}
            if("logout".equals(operation)){
                synchronized(AccountVault.class){direct=null;AccountVault.clear(activity);}
                auth.signOut();
                credentials.clearCredentialStateAsync(new ClearCredentialStateRequest(),null,activity::runOnUiThread,
                    new CredentialManagerCallback<Void,ClearCredentialException>(){
                        @Override public void onResult(Void value){}
                        @Override public void onError(ClearCredentialException e){}
                    });
                restart("");return;
            }
            if("drive".equals(operation)){drive(n);return;}
            if(direct!=null){remote(n,operation,revision,body);return;}
            FirebaseFirestore db=FirebaseFirestore.getInstance();
            DocumentReference ref=db.collection("accounts").document(uid).collection("maminders").document("agenda");
            if("read".equals(operation)){
                ref.get(Source.SERVER).addOnSuccessListener(snapshot->{
                    if(!correct())return;
                    try{
                        JSONObject result=new JSONObject();
                        if(snapshot.exists()){
                            result.put("hash",snapshot.getString("revision"));
                            result.put("data",new JSONObject(snapshot.getString("state")));
                        }else result.put("hash","").put("data",JSONObject.NULL);
                        reply(n,200,result.toString());
                    }catch(Exception e){reply(n,422,"Format agenda belum dikenali.");}
                }).addOnFailureListener(e->reply(n,503,"Agenda belum tersinkron."));
                return;
            }
            if(!"write".equals(operation)||body.getBytes(StandardCharsets.UTF_8).length>850000){
                reply(n,413,"Ukuran agenda melebihi batas.");return;
            }
            String next=UUID.randomUUID().toString();
            db.runTransaction(tx->{
                DocumentSnapshot previous=tx.get(ref);
                if(!correct()||!revision.equals(previous.exists()?previous.getString("revision"):"new"))return false;
                Map<String,String> fields=new HashMap<>();fields.put("revision",next);fields.put("state",body);
                tx.set(ref,fields);return true;
            }).addOnSuccessListener(saved->reply(n,saved?200:409,next))
              .addOnFailureListener(e->reply(n,503,"Penyimpanan tertunda."));
        }catch(Exception e){reply(n,500,"Periksa konfigurasi dan layanan Google.");}
    }
}
