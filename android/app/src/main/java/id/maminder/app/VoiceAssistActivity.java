package id.maminder.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Transparent entry point so Android allows registering MaMind as the system
 * Digital Assistant app (long-press Power button / corner swipe -> Smart Voice).
 */
public class VoiceAssistActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent launch = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("action", "voice")
            .putExtra("skipSplash", true);
        startActivity(launch);
        finish();
        overridePendingTransition(0, 0);
    }
}
