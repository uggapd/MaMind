package id.maminder.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class VoiceWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        Intent i = new Intent(context, MainActivity.class)
            .putExtra("action", "voice")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(
            context, 702, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        for (int id : ids) {
            RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.voice_widget);
            rv.setOnClickPendingIntent(R.id.voice_widget_root, pi);
            mgr.updateAppWidget(id, rv);
        }
    }
}
