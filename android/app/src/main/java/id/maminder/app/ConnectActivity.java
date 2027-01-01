package id.maminder.app;
import android.app.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;

/** Web authentication uses a separate view with no native JavaScript interface. */
public class ConnectActivity extends Activity {
    private WebView auth;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout stack=new LinearLayout(this);
        stack.setOrientation(LinearLayout.VERTICAL);
        stack.setFitsSystemWindows(true);
        Button cancel=new Button(this);
        cancel.setText("Kembali ke MaMinders");
        cancel.setOnClickListener(v->finish());stack.addView(cancel);
        auth=new WebView(this);
        WebSettings settings=auth.getSettings();settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        auth.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                return !"https".equals(req.getUrl().getScheme());
            }
            @Override public void onPageFinished(WebView v,String url){
                if(url.equals(MainActivity.HOME+"/connected")||url.equals(MainActivity.HOME+"/")){
                    v.evaluateJavascript("document.querySelector('meta[name=account]')?.content.length===64",value->{
                        if("true".equals(value)){CookieManager.getInstance().flush();setResult(RESULT_OK);finish();}
                    });
                }
            }
        });
        stack.addView(auth,new LinearLayout.LayoutParams(-1,0,1));setContentView(stack);
        auth.loadUrl(MainActivity.HOME+"/connected");
    }
    @Override public void onDestroy(){if(auth!=null)auth.destroy();super.onDestroy();}
}
