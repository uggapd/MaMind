package id.maminder.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.DocumentReference;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.Source;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Lightweight native background cloud sync so agendas & alarms created on Laptop
 * are pulled from Firestore and armed in AlarmManager even while MaMind APK is closed.
 */
final class CloudSync {
    static final String ACTION_SYNC = "cloud_sync";
    private static final long SYNC_INTERVAL_MS = 3L * 60L * 1000L; // 3 minutes
    private static final String PREF_LAST_REV = "bg_last_cloud_rev";
    private static final String PREF_SYNCED_IDS = "bg_synced_task_ids";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();

    static void schedule(Context c) {
        try {
            if (!hasLoggedInSession(c)) {
                cancel(c);
                return;
            }
            AlarmManager am = c.getSystemService(AlarmManager.class);
            if (am == null) return;
            long when = System.currentTimeMillis() + SYNC_INTERVAL_MS;
            PendingIntent pi = pendingIntent(c, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (Planner.exact(c)) {
                try {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
                    return;
                } catch (SecurityException ignored) {}
            }
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
        } catch (Exception e) {
            android.util.Log.w("MaMind", "CloudSync.schedule error", e);
        }
    }

    static void cancel(Context c) {
        try {
            PendingIntent pi = pendingIntent(c, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (pi != null) {
                AlarmManager am = c.getSystemService(AlarmManager.class);
                if (am != null) am.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {}
    }

    private static PendingIntent pendingIntent(Context c, int flags) {
        Intent it = new Intent(c, ReminderReceiver.class)
            .setAction(ACTION_SYNC)
            .setData(Planner.uri(ACTION_SYNC, "_bg", "sync"));
        return PendingIntent.getBroadcast(c, 0, it, flags);
    }

    private static boolean hasLoggedInSession(Context c) {
        String prof = GoogleSession.profile(c);
        if (prof == null || prof.isEmpty()) return false;
        try {
            JSONObject direct = AccountVault.load(c);
            if (direct != null && prof.equals(GoogleSession.key(direct.optString("uid", "")))) return true;
        } catch (Exception ignored) {}
        try {
            FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
            if (u != null && prof.equals(GoogleSession.key(u.getUid()))) return true;
        } catch (Exception ignored) {}
        return false;
    }

    private static boolean isOnline(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network net = cm.getActiveNetwork();
            if (net == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    static void run(Context rawCtx, BroadcastReceiver.PendingResult pending) {
        final Context c = rawCtx.getApplicationContext();
        schedule(c); // Always arm next periodic check first so chain never breaks

        final AtomicBoolean done = new AtomicBoolean(false);
        Runnable finish = () -> {
            if (done.compareAndSet(false, true) && pending != null) {
                try { pending.finish(); } catch (Exception ignored) {}
            }
        };

        if (!isOnline(c) || !hasLoggedInSession(c)) {
            finish.run();
            return;
        }

        // Safety timeout so BroadcastReceiver PendingResult always finishes cleanly
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(finish, 9000L);

        final String activeProfile = GoogleSession.profile(c);

        // Path A: Direct Credential Manager session (AccountVault + FirebaseWire)
        JSONObject direct = null;
        try { direct = AccountVault.load(c); } catch (Exception ignored) {}
        if (direct != null) {
            final JSONObject sessionRef = direct;
            final String uid = sessionRef.optString("uid", "");
            if (uid.isEmpty() || !activeProfile.equals(GoogleSession.key(uid))) {
                finish.run();
                return;
            }
            IO.execute(() -> {
                try {
                    FirebaseWire wire = new FirebaseWire(
                        c.getString(R.string.project_id),
                        c.getString(R.string.google_api_key),
                        c.getString(R.string.google_app_id),
                        c.getPackageName(),
                        GoogleSession.certificate(c)
                    );
                    JSONObject session = sessionRef;
                    if (session.optLong("until", 0) < System.currentTimeMillis() + 120000L) {
                        session = wire.renew(session);
                        synchronized (AccountVault.class) {
                            AccountVault.save(c, session);
                        }
                    }
                    String raw = wire.agenda(session, "read", "", "");
                    if (raw != null && !raw.isEmpty()) {
                        JSONObject resp = new JSONObject(raw);
                        String rev = resp.optString("hash", "");
                        JSONObject data = resp.optJSONObject("data");
                        if (data != null) applyCloudState(c, activeProfile, rev, data);
                    }
                } catch (Exception e) {
                    android.util.Log.w("MaMind", "CloudSync(wire) skip: " + e.getMessage());
                } finally {
                    finish.run();
                }
            });
            return;
        }

        // Path B: FirebaseAuth browser OAuth session (FirebaseFirestore)
        try {
            FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
            if (u == null || !activeProfile.equals(GoogleSession.key(u.getUid()))) {
                finish.run();
                return;
            }
            DocumentReference ref = FirebaseFirestore.getInstance()
                .collection("accounts").document(u.getUid())
                .collection("maminders").document("agenda");
            ref.get(Source.SERVER)
                .addOnSuccessListener(snapshot -> {
                    IO.execute(() -> {
                        try {
                            if (snapshot != null && snapshot.exists()) {
                                String rev = snapshot.getString("revision");
                                String stateStr = snapshot.getString("state");
                                if (stateStr != null && !stateStr.isEmpty()) {
                                    applyCloudState(c, activeProfile, rev == null ? "" : rev, new JSONObject(stateStr));
                                }
                            }
                        } catch (Exception e) {
                            android.util.Log.w("MaMind", "CloudSync(fs) parse error", e);
                        } finally {
                            finish.run();
                        }
                    });
                })
                .addOnFailureListener(e -> finish.run());
        } catch (Exception e) {
            finish.run();
        }
    }

    private static void applyCloudState(Context c, String expectedProfile, String rev, JSONObject cloudState) {
        if (!expectedProfile.equals(GoogleSession.profile(c))) return;
        synchronized (Planner.class) {
            try {
                SharedPreferences prefs = Planner.prefs(c);
                String prevRev = prefs.getString(PREF_LAST_REV, "");
                if (!rev.isEmpty() && rev.equals(prevRev)) return;

                JSONObject localState = Planner.state(c);
                Map<String, JSONObject> localMap = safeIndex(localState);
                Map<String, JSONObject> cloudMap = safeIndex(cloudState);
                Set<String> prevSynced = loadIdSet(prefs.getString(PREF_SYNCED_IDS, "[]"));

                JSONArray mergedTasks = new JSONArray();
                List<JSONObject> toClear = new ArrayList<>();
                boolean changed = false;

                // 1. Merge all tasks present in cloud
                for (Map.Entry<String, JSONObject> entry : cloudMap.entrySet()) {
                    String id = entry.getKey();
                    JSONObject ct = entry.getValue();
                    JSONObject lt = localMap.get(id);
                    if (lt == null) {
                        // Brand-new task from Laptop/Web!
                        mergedTasks.put(ct);
                        changed = true;
                    } else if ((lt.optBoolean("done") || lt.optBoolean("cancel")) && Plan.active(ct)) {
                        // Preserve task that user just completed/canceled via HP notification
                        mergedTasks.put(lt);
                    } else {
                        if (!Planner.signature(lt).equals(Planner.signature(ct))) {
                            toClear.add(lt);
                            changed = true;
                        }
                        mergedTasks.put(ct);
                    }
                }

                // 2. Keep tasks created locally offline (not in prevSynced); clear tasks deleted on Laptop
                for (Map.Entry<String, JSONObject> entry : localMap.entrySet()) {
                    String id = entry.getKey();
                    if (!cloudMap.containsKey(id)) {
                        if (!prevSynced.contains(id)) {
                            mergedTasks.put(entry.getValue());
                        } else {
                            toClear.add(entry.getValue());
                            changed = true;
                        }
                    }
                }

                // Build merged root JSON (preserving any local fields missing in cloud)
                JSONObject merged = new JSONObject(cloudState.toString());
                merged.put("tasks", mergedTasks);
                if (!merged.has("cfg") && localState.has("cfg")) merged.put("cfg", localState.get("cfg"));
                if (!merged.has("catalog") && localState.has("catalog")) merged.put("catalog", localState.get("catalog"));
                if (!merged.has("profiles") && localState.has("profiles")) merged.put("profiles", localState.get("profiles"));

                // Sync standalone alarms from cloud if present
                JSONArray cloudAlarms = cloudState.optJSONArray("alarms");
                boolean alarmsChanged = false;
                if (cloudAlarms != null) {
                    alarmsChanged = ExtraScheduler.syncAlarmsFromCloud(c, cloudAlarms);
                }

                Plan.expand(merged, LocalDate.now());
                if (changed || !merged.toString().equals(localState.toString())) {
                    if (Planner.write(c, merged)) {
                        for (JSONObject prior : toClear) Planner.clearTask(c, prior);
                    }
                }

                JSONArray syncedIds = new JSONArray();
                for (String id : cloudMap.keySet()) syncedIds.put(id);
                prefs.edit()
                    .putString(PREF_LAST_REV, rev)
                    .putString(PREF_SYNCED_IDS, syncedIds.toString())
                    .apply();

                if (changed || alarmsChanged) {
                    Planner.reset(c);
                }
            } catch (Exception e) {
                android.util.Log.w("MaMind", "CloudSync.applyCloudState error", e);
            }
        }
    }

    private static Map<String, JSONObject> safeIndex(JSONObject s) {
        Map<String, JSONObject> m = new LinkedHashMap<>();
        JSONArray a = Plan.arr(s, "tasks");
        for (int i = 0; i < a.length(); i++) {
            JSONObject t = a.optJSONObject(i);
            if (t == null) continue;
            String id = t.optString("id", "");
            if (!id.isEmpty()) m.put(id, t);
        }
        return m;
    }

    private static Set<String> loadIdSet(String json) {
        Set<String> set = new HashSet<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                String id = a.optString(i, "");
                if (!id.isEmpty()) set.add(id);
            }
        } catch (JSONException ignored) {}
        return set;
    }
}
