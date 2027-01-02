package id.maminder.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.io.*;
import android.util.Base64;

public class MainActivity extends Activity {
    static final String HOME="https://mamind.vercel.app";
    private static final String PAGE=HOME+"/__android/index.html";
    private ValueCallback<Uri[]> fileCallback;
    private FileOutputStream stream;
    private File pendingFile;
    private String documentName;
    private volatile boolean exporting;
    private MediaPlayer previewPlayer;
    private void chooseFiles(ValueCallback<Uri[]> callback,boolean multiple){
        if(fileCallback!=null)fileCallback.onReceiveValue(null);
        fileCallback=callback;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
        try{startActivityForResult(pick,44);}catch(Exception e){fileCallback=null;callback.onReceiveValue(null);message("Pemilih berkas tidak tersedia.");}
    }
    private void receiveFiles(Intent intent){
        if(fileCallback==null)return;
        List<Uri> files=new ArrayList<>();
        if(intent!=null){
            ClipData clip=intent.getClipData();
            if(clip!=null)for(int i=0;i<clip.getItemCount();i++){
                Uri u=clip.getItemAt(i).getUri();if(u!=null&&"content".equals(u.getScheme()))files.add(u);
            }else if(intent.getData()!=null&&"content".equals(intent.getData().getScheme()))files.add(intent.getData());
        }
        fileCallback.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));fileCallback=null;
    }
    private void saveDocument(Uri uri){
        final File file=pendingFile;
        if(file==null){exporting=false;return;}
        new Thread(()->{
            try{
                if(uri==null||!"content".equals(uri.getScheme()))return;
                try(InputStream in=new FileInputStream(file);OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    byte[] buf=new byte[65536];int n;
                    while((n=in.read(buf))!=-1)out.write(buf,0,n);
                }
                runOnUiThread(()->message("Berkas disimpan."));
            }catch(Exception e){runOnUiThread(()->message("Berkas gagal disimpan."));}
            finally{file.delete();pendingFile=null;exporting=false;}
        },"MaMindersExport").start();
    }
    private static final int NOTIFS=21, VOICE=22, LOC=23, ALL_PERMS=24;
    private GeolocationPermissions.Callback pendingGeoCb;
    private String pendingGeoOrigin;
    private WebView web;
    private GoogleSession google;
    void detachProfile(){
        ready=false;
        Planner.prefs(this).unregisterOnSharedPreferenceChangeListener(listener);
        web.removeJavascriptInterface("Device");web.removeJavascriptInterface("MaMindNative");
    }
    private boolean ready;
    private String pendingOpen="",pendingVoice=null,pendingVoiceStatus="";
    private boolean pendingOpenVoice=false, pendingSkipSplash=false;
    private SpeechRecognizer continuousSr;
    private boolean continuousVoiceActive=false;
    private final Handler voiceHandler=new Handler(Looper.getMainLooper());
    private final SharedPreferences.OnSharedPreferenceChangeListener listener=(p,k)->{
        if(Planner.STATE.equals(k))runOnUiThread(()->js("window.deviceRefresh?.()"));
    };
    private void releasePreviewPlayer(){
        if(previewPlayer!=null){
            try{previewPlayer.stop();}catch(Exception ignored){}
            try{previewPlayer.release();}catch(Exception ignored){}
            previewPlayer=null;
        }
    }
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        if(b!=null){pendingVoice=b.getString("voice");pendingVoiceStatus=b.getString("voiceStatus","");}
        Notices.channels(this);
        google=new GoogleSession(this);
        FrameLayout container=new FrameLayout(this);
        container.setBackgroundColor(Color.rgb(243,246,242));
        if(Build.VERSION.SDK_INT>=35) container.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;
        });
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(0xfff3f6f2);getWindow().setNavigationBarColor(0xfff3f6f2);
        web=new WebView(this);container.addView(web);setContentView(container);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);s.setDomStorageEnabled(true);s.setDatabaseEnabled(true);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setMediaPlaybackRequiresUserGesture(false);s.setGeolocationEnabled(true);
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams fp){
                if(!PAGE.equals(v.getUrl()))return false;
                chooseFiles(cb,fp.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request){
                runOnUiThread(()->{
                    if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)request.grant(request.getResources());
                    else request.deny();
                });
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback){
                runOnUiThread(()->{
                    if(locationPermission()){callback.invoke(origin,true,false);return;}
                    pendingGeoCb=callback;pendingGeoOrigin=origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOC);
                });
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                String u=req.getUrl().toString();
                if(req.isForMainFrame()&&PAGE.equals(u)){
                    try{
                        Map<String,String> headers=new HashMap<>();
                        headers.put("Content-Security-Policy","default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'self' https://www.googleapis.com https://*.googleapis.com https://*.firebaseapp.com blob:; font-src 'self' data: blob:; style-src 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' data: blob:; base-uri 'none'; form-action 'none'");
                        headers.put("Cache-Control","no-store");
                        return new WebResourceResponse("text/html","UTF-8",200,"OK",headers,getAssets().open("index.html"));
                    }catch(IOException ignored){}
                }
                if(!req.isForMainFrame()&&u.startsWith(HOME+"/__android/")){
                    String rel=u.substring((HOME+"/__android/").length());
                    int qi=rel.indexOf('?');if(qi>=0)rel=rel.substring(0,qi);
                    if(!rel.contains("..")&&(rel.startsWith("fonts/")||rel.startsWith("audio/"))){
                        try{
                            String mime=rel.endsWith(".woff2")?"font/woff2":rel.endsWith(".mp3")?"audio/mpeg":rel.endsWith(".wav")?"audio/wav":"application/octet-stream";
                            Map<String,String> ah=new HashMap<>();ah.put("Cache-Control","max-age=86400");
                            return new WebResourceResponse(mime,null,200,"OK",ah,getAssets().open(rel));
                        }catch(IOException ignored){}
                    }
                }
                if(!req.isForMainFrame()&&u.startsWith("https://www.googleapis.com/"))return null;
                if(!req.isForMainFrame()&&u.startsWith(HOME+"/api/")&&GoogleSession.profile(MainActivity.this).isEmpty())return null;
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                return !PAGE.equals(req.getUrl().toString());
            }
            @Override public void onPageFinished(WebView v,String url){
                if(PAGE.equals(url)){ready=true;deliver();}
            }
        });
        web.addJavascriptInterface(new Bridge(),"Device");
        web.addJavascriptInterface(new NativeBridge(),"MaMindNative");
        readOpen(getIntent());
        Planner.prefs(this).registerOnSharedPreferenceChangeListener(listener);
        web.loadUrl(PAGE);
    }
    private void readOpen(Intent i) {
        String id=i.getStringExtra("id");pendingOpen=(id!=null&&id.length()<160)?id:"";
        if("voice".equals(i.getStringExtra("action"))){pendingOpenVoice=true;pendingSkipSplash=true;i.removeExtra("action");}
        if(i.getBooleanExtra("skipSplash",false)){pendingSkipSplash=true;i.removeExtra("skipSplash");}
    }
    @Override public void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);readOpen(i);deliver();}
    @Override public void onStart(){super.onStart();google.observe();}
    @Override public void onStop(){google.pauseObserver();super.onStop();}
    @Override public void onResume(){
        super.onResume();google.refreshAccount();if(!google.active())return;Planner.reset(this);StudyTimer.restore(this);js("window.deviceRefresh?.()");deliver();
    }
    @Override public void onSaveInstanceState(Bundle b){
        super.onSaveInstanceState(b);b.putString("voice",pendingVoice);b.putString("voiceStatus",pendingVoiceStatus);
    }
    @Override public void onDestroy(){
        stopContinuousVoiceInternal();
        releasePreviewPlayer();
        Planner.prefs(this).unregisterOnSharedPreferenceChangeListener(listener);
        if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}
        try{if(stream!=null)stream.close();}catch(IOException ignored){}
        if(!exporting&&pendingFile!=null)pendingFile.delete();
        ready=false;if(web!=null){web.removeJavascriptInterface("Device");web.removeJavascriptInterface("MaMindNative");web.destroy();}google.stop();super.onDestroy();
    }
    void js(String code){if(ready)web.evaluateJavascript(code,null);}
    private void deliver(){
        if(!ready)return;
        if(!pendingOpen.isEmpty()){js("window.openAgenda("+JSONObject.quote(pendingOpen)+")");pendingOpen="";getIntent().removeExtra("id");}
        if(pendingSkipSplash){pendingSkipSplash=false;js("window._mmSkipSplash=true;if(window.mmDismissSplashNow)window.mmDismissSplashNow();");}
        if(pendingOpenVoice){pendingOpenVoice=false;js("window.mmOpenSmartVoice&&window.mmOpenSmartVoice({mode:'auto',autoStart:true})");}
        if(pendingVoice!=null){
            js("window.gotVoice("+JSONObject.quote(pendingVoice)+","+JSONObject.quote(pendingVoiceStatus)+")");
            pendingVoice=null;pendingVoiceStatus="";
        }
    }
    @Override public void onBackPressed(){
        if(!ready){super.onBackPressed();return;}
        web.evaluateJavascript("window.androidBack()",value->{if(!"true".equals(value))finish();});
    }
    private void message(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    private void access(String which){
        Uri pkg=Uri.parse("package:"+getPackageName());
        try{
            if(which.equals("exact") && Build.VERSION.SDK_INT>=31 && !Planner.exact(this)){
                startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,pkg));
            } else if(which.equals("full") && Build.VERSION.SDK_INT>=34){
                startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,pkg));
            } else if(which.equals("location")){
                if(locationPermission())return;
                if(Planner.prefs(this).getBoolean("askedLoc",false)&&!shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION)){
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg));
                }else{
                    Planner.prefs(this).edit().putBoolean("askedLoc",true).apply();
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOC);
                }
            } else if(which.equals("microphone")){
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)return;
                if(Planner.prefs(this).getBoolean("askedMic",false)&&!shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)){
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg));
                }else{
                    Planner.prefs(this).edit().putBoolean("askedMic",true).apply();
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},435);
                }
            } else if(which.equals("notifications")){
                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED
                    && (!Planner.prefs(this).getBoolean("asked",false)||shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))){
                    Planner.prefs(this).edit().putBoolean("asked",true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFS);
                }else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));
            }
        }catch(ActivityNotFoundException e){message("Buka pengaturan aplikasi MaMind di HP.");}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code==LOC&&pendingGeoCb!=null){pendingGeoCb.invoke(pendingGeoOrigin,locationPermission(),false);pendingGeoCb=null;pendingGeoOrigin=null;}
        if(code==ALL_PERMS){js("window.mmPermsUpdated?.()");}
        if(code==34&&calendarPermission())js("window.calendarReady?.()");js("window.deviceRefresh?.()");
    }
    private void requestAllStartupPermissions(){
        List<String> req=new ArrayList<>();
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
            req.add(Manifest.permission.POST_NOTIFICATIONS);
            Planner.prefs(this).edit().putBoolean("asked",true).apply();
        }
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            req.add(Manifest.permission.RECORD_AUDIO);
            Planner.prefs(this).edit().putBoolean("askedMic",true).apply();
        }
        if(!locationPermission()){
            req.add(Manifest.permission.ACCESS_FINE_LOCATION);
            req.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            Planner.prefs(this).edit().putBoolean("askedLoc",true).apply();
        }
        if(!req.isEmpty()){
            requestPermissions(req.toArray(new String[0]),ALL_PERMS);
        }else{
            js("window.mmPermsUpdated?.()");
        }
    }
    private void openAssistantSettingsPage(){
        try{
            startActivity(new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS));
        }catch(Exception e){
            try{
                startActivity(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS));
            }catch(Exception ex){
                message("Buka Setelan HP -> Aplikasi Default -> Asisten Digital -> pilih MaMind.");
            }
        }
    }
    private void startContinuousVoiceInternal(){
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            access("microphone");
            js("window._mmVoiceChunk?.('',true,'Izinkan mikrofon terlebih dahulu.')");
            return;
        }
        if(!SpeechRecognizer.isRecognitionAvailable(this)){
            js("window._mmVoiceChunk?.('',true,'Pengenal suara tidak tersedia di perangkat ini.')");
            return;
        }
        stopContinuousVoiceInternal();
        continuousVoiceActive=true;
        launchContinuousSession();
    }
    private void launchContinuousSession(){
        if(!continuousVoiceActive||isFinishing()||isDestroyed())return;
        try{
            if(continuousSr!=null){
                try{continuousSr.destroy();}catch(Exception ignored){}
                continuousSr=null;
            }
            continuousSr=SpeechRecognizer.createSpeechRecognizer(this);
            continuousSr.setRecognitionListener(new RecognitionListener(){
                @Override public void onReadyForSpeech(Bundle params){}
                @Override public void onBeginningOfSpeech(){}
                @Override public void onRmsChanged(float rmsdB){}
                @Override public void onBufferReceived(byte[] buffer){}
                @Override public void onEndOfSpeech(){}
                @Override public void onEvent(int eventType,Bundle params){}
                @Override public void onPartialResults(Bundle partial){
                    if(!continuousVoiceActive||partial==null)return;
                    ArrayList<String> list=partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if(list!=null&&!list.isEmpty()&&list.get(0)!=null){
                        js("window._mmVoiceChunk?.("+JSONObject.quote(list.get(0))+",false,'')");
                    }
                }
                @Override public void onResults(Bundle results){
                    if(results!=null){
                        ArrayList<String> list=results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if(list!=null&&!list.isEmpty()&&list.get(0)!=null&&!list.get(0).trim().isEmpty()){
                            js("window._mmVoiceChunk?.("+JSONObject.quote(list.get(0).trim())+",true,'')");
                        }
                    }
                    if(continuousVoiceActive){
                        voiceHandler.removeCallbacksAndMessages(null);
                        voiceHandler.postDelayed(MainActivity.this::launchContinuousSession,140);
                    }
                }
                @Override public void onError(int error){
                    if(!continuousVoiceActive)return;
                    if(error==SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS){
                        stopContinuousVoiceInternal();
                        js("window._mmVoiceChunk?.('',true,'Izin mikrofon diperlukan.')");
                        return;
                    }
                    // Restart silently on silence/no-match so user can pause & think freely!
                    int delay=(error==SpeechRecognizer.ERROR_RECOGNIZER_BUSY)?350:160;
                    voiceHandler.removeCallbacksAndMessages(null);
                    voiceHandler.postDelayed(MainActivity.this::launchContinuousSession,delay);
                }
            });
            Intent it=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"id-ID")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS,4500L)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS,3500L);
            continuousSr.startListening(it);
        }catch(Exception e){
            stopContinuousVoiceInternal();
            js("window._mmVoiceChunk?.('',true,'Gagal memulai mikrofon.')");
        }
    }
    private void stopContinuousVoiceInternal(){
        continuousVoiceActive=false;
        voiceHandler.removeCallbacksAndMessages(null);
        if(continuousSr!=null){
            try{continuousSr.stopListening();}catch(Exception ignored){}
            try{continuousSr.cancel();}catch(Exception ignored){}
            try{continuousSr.destroy();}catch(Exception ignored){}
            continuousSr=null;
        }
    }
    private void dictate(){
        Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"id-ID").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1)
            .putExtra(RecognizerIntent.EXTRA_PROMPT,"Sebutkan kelompok, agenda, dan tenggat");
        try{startActivityForResult(i,VOICE);}
        catch(ActivityNotFoundException e){pendingVoice="";pendingVoiceStatus="Pengenal suara belum tersedia. Gunakan mikrofon papan ketik.";deliver();}
    }
    @Override public void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==GoogleSession.DRIVE){google.driveResult(result,data);return;}
        if(code==44){receiveFiles(result==RESULT_OK?data:null);return;}
        if(code==45){saveDocument(result==RESULT_OK&&data!=null?data.getData():null);return;}
        if(code==46){if(result==RESULT_OK)js("window.connectedAccount?.()");return;}
        if(result==RESULT_OK&&data!=null&&code>=30&&code<=32&&data.getData()!=null)fileResult(code,data.getData());
        if(code==33&&result==RESULT_OK&&data!=null){
            Uri u=data.getParcelableExtra(android.media.RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
            if(u!=null)js("window.gotSound("+JSONObject.quote(u.toString())+")");
        }
        if(code!=VOICE)return;
        ArrayList<String> words=data==null?null:data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        pendingVoice=result==RESULT_OK&&words!=null&&!words.isEmpty()?words.get(0):"";
        pendingVoiceStatus=pendingVoice.isEmpty()?"Belum ada ucapan yang diterima. Coba lagi.":"Periksa ucapan, lalu ketuk Gunakan ucapan.";
        deliver();
    }
    private void pick(int req){
        Intent i=new Intent(req==31?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType(req==31?"application/json":"*/*");
        if(req==31)i.putExtra(Intent.EXTRA_TITLE,"MaMind-"+java.time.LocalDate.now()+".json");
        try{startActivityForResult(i,req);}catch(Exception e){message("Pemilih berkas tidak tersedia.");}
    }
    private void fileResult(int code,Uri uri){
        if(!"content".equals(uri.getScheme()))return;
        try{
            if(code==30){
                getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                String name="Lampiran";
                try(android.database.Cursor q=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
                    if(q!=null&&q.moveToFirst())name=q.getString(0);
                }
                js("window.gotFile("+JSONObject.quote(uri.toString())+","+JSONObject.quote(name)+")");
            }else if(code==31){
                JSONObject backup=Planner.state(this);backup.remove("links");
                for(String key:new String[]{"tasks","series","profiles"}){
                    JSONArray rows=Plan.arr(backup,key);
                    for(int i=0;i<rows.length();i++){
                        JSONObject row=rows.getJSONObject(i);
                        if(key.equals("series"))row=row.getJSONObject("seed");
                        row.remove("files");row.remove("linkId");row.remove("snooze");
                        JSONObject rule=key.equals("profiles")?row:Plan.obj(row,"rules");
                        if(!"bell".equals(rule.optString("tone")))rule.put("tone","");
                    }
                }
                String data=backup.put("backupFormat","MaMinders-1").toString();
                try(java.io.OutputStream o=getContentResolver().openOutputStream(uri,"wt")){o.write(data.getBytes("UTF-8"));}
                message("Cadangan berhasil dibuat.");
            }else if(code==32){
                try(java.io.InputStream in=getContentResolver().openInputStream(uri);java.io.ByteArrayOutputStream buf=new java.io.ByteArrayOutputStream()){
                    byte[] bytes=new byte[8192];int n;
                    while((n=in.read(bytes))>0){if(buf.size()+n>8000000)throw new Exception();buf.write(bytes,0,n);}
                    JSONObject s=new JSONObject(buf.toString("UTF-8"));
                    if(!"MaMinders-1".equals(s.optString("backupFormat")))throw new Exception();
                    js("window.offerImport("+JSONObject.quote(s.toString())+")");
                }
            }
        }catch(Exception e){message("Berkas tidak bisa diakses atau formatnya tidak sesuai.");}
    }
    private void openLink(String raw){
        try{
            Uri u=Uri.parse(raw);
            if(!"https".equals(u.getScheme())&&!"http".equals(u.getScheme())&&!"content".equals(u.getScheme()))return;
            Intent i=new Intent(Intent.ACTION_VIEW,u);
            if("content".equals(u.getScheme())){
                boolean ok=false;
                for(UriPermission p:getContentResolver().getPersistedUriPermissions())if(p.getUri().equals(u)&&p.isReadPermission())ok=true;
                if(!ok){message("Pilih kembali lampiran di perangkat ini.");return;}
                i.setDataAndType(u,getContentResolver().getType(u)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }startActivity(i);
        }catch(Exception e){message("Tidak dapat membuka berkas atau tautan.");}
    }
    private boolean locationPermission(){return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
    private boolean calendarPermission(){return checkSelfPermission(Manifest.permission.READ_CALENDAR)==PackageManager.PERMISSION_GRANTED&&checkSelfPermission(Manifest.permission.WRITE_CALENDAR)==PackageManager.PERMISSION_GRANTED;}
    private final class Bridge{
        @JavascriptInterface public String loginReport(){return google.loginReport();}
        @JavascriptInterface public String googleProfile(){return google.info();}
        @JavascriptInterface public void googleAction(int id,String op,String rev,String body){
            runOnUiThread(()->google.dispatch(id,op,rev,body));
        }
        @JavascriptInterface public boolean setBrand(String colour){
            return ThemeLauncher.apply(MainActivity.this,colour);
        }
        @JavascriptInterface public String clock(){return StudyTimer.data(MainActivity.this);}
        @JavascriptInterface public void clockSave(String raw){StudyTimer.update(MainActivity.this,raw);}
        @JavascriptInterface public void connect(){runOnUiThread(()->startActivityForResult(new Intent(MainActivity.this,ConnectActivity.class),46));}
        @JavascriptInterface public void disconnect(){runOnUiThread(()->CookieManager.getInstance().removeAllCookies(null));}
        @JavascriptInterface public boolean startDownload(String name){
            if(exporting)return false;
            try{
                if(stream!=null)stream.close();if(pendingFile!=null)pendingFile.delete();
                pendingFile=File.createTempFile("transfer",".tmp",getCacheDir());
                stream=new FileOutputStream(pendingFile);documentName=new File(name).getName();return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public boolean downloadPiece(String data){
            try{if(data.length()>300000)return false;stream.write(Base64.decode(data,Base64.NO_WRAP));return true;}
            catch(Exception e){return false;}
        }
        @JavascriptInterface public void finishDownload(){
            try{stream.close();stream=null;exporting=true;}catch(Exception e){return;}
            runOnUiThread(()->{
                try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,documentName),45);}
                catch(Exception e){saveDocument(null);message("Pilih tempat penyimpanan sekali lagi.");}
            });
        }
        @JavascriptInterface public String preview(String task,String cfg){
            try{return Plan.preview(new JSONObject(task),new JSONObject(cfg),System.currentTimeMillis(),java.time.ZoneId.systemDefault()).toString();}
            catch(Exception e){return "null";}
        }
        @JavascriptInterface public void pickFile(int n){if(n>=30&&n<=32)runOnUiThread(()->pick(n));}
        @JavascriptInterface public void open(String u){runOnUiThread(()->openLink(u));}
        @JavascriptInterface public void share(String text){
            runOnUiThread(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Kirim salinan")));
        }
        @JavascriptInterface public void sound(){
            runOnUiThread(()->{
                try{startActivityForResult(new Intent(android.media.RingtoneManager.ACTION_RINGTONE_PICKER)
                    .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_TYPE,android.media.RingtoneManager.TYPE_ALARM)
                    .putExtra(android.media.RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT,false),33);}
                catch(Exception e){message("Pemilih nada tidak tersedia.");}
            });
        }
        @JavascriptInterface public String calendar(String op,int calendarId,String row){
            if(!calendarPermission()){
                if(op.startsWith("auto"))return "error";
                runOnUiThread(()->requestPermissions(new String[]{Manifest.permission.READ_CALENDAR,Manifest.permission.WRITE_CALENDAR},34));
                return "permission";
            }
            try{
                if("list".equals(op))return CalendarLink.list(getContentResolver());
                if("rows".equals(op)||"autoRows".equals(op))return CalendarLink.rows(getContentResolver(),calendarId);
                if(("put".equals(op)||"autoPut".equals(op))&&CalendarLink.put(getContentResolver(),calendarId,new JSONObject(row)))return "ok";
            }catch(Exception e){android.util.Log.w("MaMind","Kalender tidak dapat diakses",e);}
            return "error";
        }

        @JavascriptInterface public String load(){if(!google.active())return "{\"tasks\":[]}";return Planner.prefs(MainActivity.this).getString(Planner.STATE,"{\"tasks\":[]}");}
        @JavascriptInterface public String save(String old,String next){
            try{synchronized(Planner.class){if(!google.active())return "";return Planner.save(MainActivity.this,old,next);}}
            catch(Exception e){runOnUiThread(()->message("Agenda gagal disimpan. Coba lagi."));return "";}
        }
        @JavascriptInterface public String accessStatus(){
            try{return new JSONObject().put("microphone",checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED).put("location",locationPermission()).put("notifications",Notices.allowed(MainActivity.this,Notices.RING)&&Notices.allowed(MainActivity.this,Notices.VISUAL))
                .put("board",true).put("error",Planner.prefs(MainActivity.this).getBoolean("planError",false)).put("exact",Planner.exact(MainActivity.this)).put("full",Notices.full(MainActivity.this)).toString();}
            catch(JSONException e){return "{}";}
        }
        @JavascriptInterface public void permission(String which){runOnUiThread(()->access(which));}
        @JavascriptInterface public void speak(){runOnUiThread(()->dictate());}
        @JavascriptInterface public boolean test(){
            if(!Planner.exact(MainActivity.this)||!Notices.allowed(MainActivity.this,Notices.RING))return false;
            Planner.clearTask(MainActivity.this,Planner.task(MainActivity.this,Planner.TEST));
            return Planner.handle(MainActivity.this,Planner.TEST,"test","snooze",60000);
        }
    }

    private final class NativeBridge{
        @JavascriptInterface public void haptic(String type){
            RingService.vibrateWithStrength(MainActivity.this,type);
        }
        @JavascriptInterface public void setVibrateStrength(String level){
            ExtraScheduler.setVibrateStrength(MainActivity.this,level);
            RingService.vibrateWithStrength(MainActivity.this,"preview");
        }
        @JavascriptInterface public void syncExtraSchedules(String json){
            ExtraScheduler.saveFromJs(MainActivity.this,json);
        }
        @JavascriptInterface public String consumeRemovedAlarms(){
            return ExtraScheduler.consumeRemovedAlarms(MainActivity.this);
        }
        @JavascriptInterface public void playAlarmTone(String kind,String toneId,boolean loop){
            runOnUiThread(()->{
                releasePreviewPlayer();
                try{
                    int resId=RingService.resolveRawTone(MainActivity.this,kind,toneId);
                    AudioAttributes attr=new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
                    MediaPlayer mp=new MediaPlayer();
                    mp.setAudioAttributes(attr);
                    AssetFileDescriptor afd=getResources().openRawResourceFd(resId);
                    mp.setDataSource(afd.getFileDescriptor(),afd.getStartOffset(),afd.getLength());
                    afd.close();
                    mp.setLooping(loop);
                    mp.prepare();
                    mp.setVolume(1.0f,1.0f);
                    mp.start();
                    previewPlayer=mp;
                }catch(Exception ignored){}
            });
        }
        @JavascriptInterface public void duckAlarmTone(float level){
            final float vol=Math.max(0.03f,Math.min(1.0f,level));
            runOnUiThread(()->{
                try{if(previewPlayer!=null&&previewPlayer.isPlaying())previewPlayer.setVolume(vol,vol);}
                catch(Exception ignored){}
            });
        }
        @JavascriptInterface public void stopAlarmTone(){
            runOnUiThread(MainActivity.this::releasePreviewPlayer);
        }
        @JavascriptInterface public void playDragSfx(String kind,int step){
            // Intentionally silent while dragging; only completion SFX plays on full release.
        }
        @JavascriptInterface public void requestAllPermissions(){
            runOnUiThread(MainActivity.this::requestAllStartupPermissions);
        }
        @JavascriptInterface public void openAssistantSettings(){
            runOnUiThread(MainActivity.this::openAssistantSettingsPage);
        }
        @JavascriptInterface public void startContinuousVoice(){
            runOnUiThread(MainActivity.this::startContinuousVoiceInternal);
        }
        @JavascriptInterface public void stopContinuousVoice(){
            runOnUiThread(MainActivity.this::stopContinuousVoiceInternal);
        }
        @JavascriptInterface public void playDoneSfx(String kind){
            RingService.playAlarmDoneSfx(MainActivity.this,kind);
        }
        @JavascriptInterface public void testRing(String kind){
            runOnUiThread(()->ExtraScheduler.triggerTestRing(MainActivity.this,kind));
        }
        @JavascriptInterface public void testNotif(){
            runOnUiThread(()->ExtraScheduler.triggerTestNotif(MainActivity.this));
        }
    }
}
