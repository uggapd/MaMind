package id.maminder.app;

import android.app.*;
import android.content.*;
import android.os.Build;
import org.json.*;
import java.time.*;
import java.util.*;

/** Native scheduler for Standalone Alarms and Kemenag RI Sholat 5 Waktu (+ Pra-Adzan). */
final class ExtraScheduler {
    private static final String PREF_ALARMS = "extra_alarms";
    private static final String PREF_SHOLAT = "extra_sholat";
    private static final String PREF_TONES = "extra_tones";
    private static final String PREF_SNOOZE = "extra_snooze";
    private static final String PREF_REMOVED = "removed_alarms";
    private static final String PREF_FIRED = "fired_extras";
    private static final String PREF_USER = "extra_user_name";
    private static final String PREF_THEME = "extra_theme_color";
    private static final String PREF_VIB = "extra_vib_strength";
    private static final String PREF_EXPIRE = "extra_alarm_expire";
    static final String ID_EXTRA_ALARM = "_extra_alarm";
    static final String ID_EXTRA_PRE = "_extra_pre";

    static synchronized void saveFromJs(Context c, String rawJson) {
        try {
            JSONObject obj = new JSONObject(rawJson);
            SharedPreferences.Editor ed = Planner.prefs(c).edit();
            if (obj.has("alarms")) ed.putString(PREF_ALARMS, obj.getJSONArray("alarms").toString());
            if (obj.has("sholat")) ed.putString(PREF_SHOLAT, obj.getJSONObject("sholat").toString());
            if (obj.has("tones")) ed.putString(PREF_TONES, obj.getJSONObject("tones").toString());
            if (obj.has("userName")) ed.putString(PREF_USER, obj.optString("userName", ""));
            if (obj.has("themeColor")) ed.putString(PREF_THEME, obj.optString("themeColor", "#246348"));
            if (obj.has("vibrateStrength")) ed.putString(PREF_VIB, obj.optString("vibrateStrength", "medium"));
            ed.apply();
            scheduleAll(c);
        } catch (Exception e) {
            android.util.Log.w("MaMind", "Gagal simpan jadwal tambahan", e);
        }
    }

        static synchronized boolean syncAlarmsFromCloud(Context c, JSONArray cloudAlarms) {
        if (cloudAlarms == null) return false;
        try {
            SharedPreferences p = Planner.prefs(c);
            Set<String> removed = new HashSet<>();
            JSONArray remArr = new JSONArray(p.getString(PREF_REMOVED, "[]"));
            for (int i = 0; i < remArr.length(); i++) {
                String id = remArr.optString(i, "");
                if (!id.isEmpty()) removed.add(id);
            }
            JSONArray filtered = new JSONArray();
            for (int i = 0; i < cloudAlarms.length(); i++) {
                JSONObject a = cloudAlarms.optJSONObject(i);
                if (a != null && !removed.contains(a.optString("id", ""))) {
                    filtered.put(a);
                }
            }
            String prev = p.getString(PREF_ALARMS, "[]");
            String next = filtered.toString();
            if (!prev.equals(next)) {
                p.edit().putString(PREF_ALARMS, next).apply();
                return true;
            }
        } catch (Exception e) {
            android.util.Log.w("MaMind", "syncAlarmsFromCloud error", e);
        }
        return false;
    }

    static synchronized String consumeRemovedAlarms(Context c) {
        SharedPreferences p = Planner.prefs(c);
        String out = p.getString(PREF_REMOVED, "[]");
        if (!"[]".equals(out)) p.edit().putString(PREF_REMOVED, "[]").apply();
        return out;
    }

    static synchronized void markAlarmRemoved(Context c, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        try {
            SharedPreferences p = Planner.prefs(c);
            JSONArray list = new JSONArray(p.getString(PREF_ALARMS, "[]"));
            JSONArray next = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject a = list.optJSONObject(i);
                if (a != null && !alarmId.equals(a.optString("id"))) next.put(a);
            }
            JSONArray rem = new JSONArray(p.getString(PREF_REMOVED, "[]"));
            rem.put(alarmId);
            p.edit().putString(PREF_ALARMS, next.toString()).putString(PREF_REMOVED, rem.toString()).apply();
            clearAlarmExpiry(c, alarmId);
            scheduleAll(c);
        } catch (Exception ignored) {}
    }

    static String userName(Context c) { return Planner.prefs(c).getString(PREF_USER, ""); }
    static String themeColor(Context c) { String v = Planner.prefs(c).getString(PREF_THEME, "#246348"); return (v == null || v.isEmpty()) ? "#246348" : v; }
    static String vibrateStrength(Context c) { String v = Planner.prefs(c).getString(PREF_VIB, "medium"); return (v == null || v.isEmpty()) ? "medium" : v; }
    static void setVibrateStrength(Context c, String level) { Planner.prefs(c).edit().putString(PREF_VIB, level == null ? "medium" : level).apply(); }
    static synchronized void recordAlarmExpiry(Context c, String alarmId, long expireAt) {
        if (alarmId == null || alarmId.isEmpty()) return;
        try {
            SharedPreferences p = Planner.prefs(c);
            JSONObject ex = new JSONObject(p.getString(PREF_EXPIRE, "{}"));
            ex.put(alarmId, expireAt);
            p.edit().putString(PREF_EXPIRE, ex.toString()).apply();
        } catch (Exception ignored) {}
    }
    static synchronized void clearAlarmExpiry(Context c, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        try {
            SharedPreferences p = Planner.prefs(c);
            JSONObject ex = new JSONObject(p.getString(PREF_EXPIRE, "{}"));
            if (ex.has(alarmId)) { ex.remove(alarmId); p.edit().putString(PREF_EXPIRE, ex.toString()).apply(); }
        } catch (Exception ignored) {}
    }

    static String toneFor(Context c, String kind) {
        try {
            JSONObject t = new JSONObject(Planner.prefs(c).getString(PREF_TONES, "{}"));
            String v = t.optString(kind, "");
            if (!v.isEmpty()) return v;
        } catch (Exception ignored) {}
        if ("sholat".equals(kind)) return "sholat_adzan_utama";
        if ("agenda".equals(kind)) return "agenda_xylophone";
        if ("notif".equals(kind)) return "notif_mamind";
        return "alarm_win11";
    }

    static JSONObject sholatCfg(Context c) {
        try {
            String raw = Planner.prefs(c).getString(PREF_SHOLAT, "");
            if (!raw.isEmpty()) return new JSONObject(raw);
        } catch (Exception ignored) {}
        try {
            return new JSONObject()
                .put("enabled", true).put("city", "Bandung")
                .put("lat", -6.9175).put("lon", 107.6191).put("tz", 7)
                .put("preMinutes", 5).put("adzanSound", true);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static synchronized void snoozeExtra(Context c, String kind, String id, String title, String subtitle,
                                         String clock, String tone, String sholatName, String city,
                                         boolean routine, boolean adzanSound, long delayMs) {
        try {
            SharedPreferences p = Planner.prefs(c);
            JSONArray arr = new JSONArray(p.getString(PREF_SNOOZE, "[]"));
            long when = System.currentTimeMillis() + delayMs;
            JSONObject item = new JSONObject()
                .put("when", when)
                .put("kind", kind)
                .put("id", id)
                .put("step", "aSnooze")
                .put("title", title)
                .put("subtitle", subtitle)
                .put("clock", clock)
                .put("tone", tone)
                .put("sholatName", sholatName)
                .put("city", city)
                .put("routine", routine)
                .put("adzanSound", adzanSound)
                .put("fkey", "snz_" + id + "_" + when);
            arr.put(item);
            p.edit().putString(PREF_SNOOZE, arr.toString()).apply();
            if ("alarm".equals(kind) && !routine) recordAlarmExpiry(c, id, when + 30L * Plan.MIN);
            scheduleAll(c);
        } catch (Exception ignored) {}
    }

    // Astronomical Kemenag RI formula (identical to sholat_v081.js)
    static LinkedHashMap<String, String> computeSholat(LocalDate date, double lat, double lon, int tz) {
        double d2r = Math.PI / 180.0, r2d = 180.0 / Math.PI;
        int y = date.getYear(), m = date.getMonthValue(), dayNum = date.getDayOfMonth();
        double jd = Math.floor(365.25 * (y + 4716))
            + Math.floor(30.6001 * (m <= 2 ? m + 13 : m + 1))
            + dayNum - 1524.5 - (m <= 2 ? 365 : 0);
        double D = jd - 2451545.0;
        double g = (357.529 + 0.98560028 * D) % 360.0;
        double q = (280.459 + 0.98564736 * D) % 360.0;
        double L = (q + 1.915 * Math.sin(g * d2r) + 0.020 * Math.sin(2.0 * g * d2r)) % 360.0;
        double e = 23.439 - 0.00000036 * D;
        double ra = Math.atan2(Math.cos(e * d2r) * Math.sin(L * d2r), Math.cos(L * d2r)) * r2d / 15.0;
        double decl = Math.asin(Math.max(-1.0, Math.min(1.0, Math.sin(e * d2r) * Math.sin(L * d2r)))) * r2d;
        double eqt = q / 15.0 - (((ra % 24.0) + 24.0) % 24.0);
        double fixedEqt = eqt > 12.0 ? eqt - 24.0 : (eqt < -12.0 ? eqt + 24.0 : eqt);
        double noon = 12.0 + tz - lon / 15.0 - fixedEqt;

        double asrAngle = -Math.atan(1.0 / (1.0 + Math.tan(Math.abs(lat - decl) * d2r))) * r2d;
        LinkedHashMap<String, String> out = new LinkedHashMap<>();
        out.put("Subuh", fmtHM(noon - hourAngle(20.0, lat, decl) + 2.0 / 60.0));
        out.put("Dzuhur", fmtHM(noon + 2.0 / 60.0));
        out.put("Ashar", fmtHM(noon + hourAngle(asrAngle, lat, decl) + 2.0 / 60.0));
        out.put("Maghrib", fmtHM(noon + hourAngle(0.833, lat, decl) + 2.0 / 60.0));
        out.put("Isya", fmtHM(noon + hourAngle(18.0, lat, decl) + 2.0 / 60.0));
        return out;
    }

    private static double hourAngle(double angle, double lat, double decl) {
        double d2r = Math.PI / 180.0, r2d = 180.0 / Math.PI;
        double val = (-Math.sin(angle * d2r) - Math.sin(lat * d2r) * Math.sin(decl * d2r))
            / (Math.cos(lat * d2r) * Math.cos(decl * d2r));
        return Math.acos(Math.max(-1.0, Math.min(1.0, val))) * r2d / 15.0;
    }

    private static String fmtHM(double hrs) {
        int total = (int) Math.round((((hrs % 24.0) + 24.0) % 24.0) * 60.0);
        int hh = (total / 60) % 24;
        int mm = total % 60;
        return String.format(Locale.ROOT, "%02d:%02d", hh, mm);
    }

    static synchronized void scheduleAll(Context c) {
        try {
            long now = System.currentTimeMillis();
            ZoneId z = ZoneId.systemDefault();
            LocalDate today = LocalDate.now(z);
            SharedPreferences p = Planner.prefs(c);

            JSONObject fired = new JSONObject(p.getString(PREF_FIRED, "{}"));
            // Prune fired records older than 36 hours
            JSONObject cleanFired = new JSONObject();
            Iterator<String> it = fired.keys();
            while (it.hasNext()) {
                String k = it.next();
                long ts = fired.optLong(k, 0);
                if (now - ts < 36L * 3600000L) cleanFired.put(k, ts);
            }
            fired = cleanFired;

            List<JSONObject> dueNow = new ArrayList<>();
            long nextAudible = Long.MAX_VALUE;
            long nextPre = Long.MAX_VALUE;

            // 1. Snoozed extras
            JSONArray snoozes = new JSONArray(p.getString(PREF_SNOOZE, "[]"));
            JSONArray keepSnoozes = new JSONArray();
            for (int i = 0; i < snoozes.length(); i++) {
                JSONObject s = snoozes.optJSONObject(i);
                if (s == null) continue;
                long when = s.optLong("when", 0);
                if (when <= now) {
                    if (now - when < 10 * Plan.MIN) dueNow.add(s);
                } else {
                    keepSnoozes.put(s);
                    nextAudible = Math.min(nextAudible, when);
                }
            }
            p.edit().putString(PREF_SNOOZE, keepSnoozes.toString()).apply();

            // 1b. Auto-delete one-time alarms 30 minutes after ringing (if user slept through)
            JSONObject expMap = new JSONObject(p.getString(PREF_EXPIRE, "{}"));
            List<String> toRemove = new ArrayList<>();
            Iterator<String> eit = expMap.keys();
            while (eit.hasNext()) {
                String aid = eit.next();
                long expAt = expMap.optLong(aid, 0);
                if (expAt > 0 && expAt <= now) toRemove.add(aid);
                else if (expAt > now) nextPre = Math.min(nextPre, expAt);
            }
            if (!toRemove.isEmpty()) {
                JSONArray curList = new JSONArray(p.getString(PREF_ALARMS, "[]"));
                JSONArray keptList = new JSONArray();
                Set<String> remSet = new HashSet<>(toRemove);
                for (int i = 0; i < curList.length(); i++) {
                    JSONObject a = curList.optJSONObject(i);
                    if (a != null && !remSet.contains(a.optString("id"))) keptList.put(a);
                }
                JSONArray remArr = new JSONArray(p.getString(PREF_REMOVED, "[]"));
                for (String aid : toRemove) { remArr.put(aid); expMap.remove(aid); }
                p.edit().putString(PREF_ALARMS, keptList.toString())
                    .putString(PREF_REMOVED, remArr.toString())
                    .putString(PREF_EXPIRE, expMap.toString()).apply();
            }

            // 2. Standalone Alarms (scan today through +7 days)
            JSONArray alarms = new JSONArray(p.getString(PREF_ALARMS, "[]"));
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject a = alarms.optJSONObject(i);
                if (a == null || !a.optBoolean("enabled", false)) continue;
                String id = a.optString("id", "");
                String timeStr = a.optString("time", "");
                if (id.isEmpty() || timeStr.length() < 5) continue;
                String[] parts = timeStr.split(":");
                if (parts.length < 2) continue;
                int hh = Integer.parseInt(parts[0]), mm = Integer.parseInt(parts[1]);
                boolean routine = a.optBoolean("routine", false);
                String dateFilter = a.optString("date", "");
                JSONArray days = a.optJSONArray("days");
                String label = a.optString("label", "Alarm");
                String tone = a.optString("tone", "");
                if (tone.isEmpty()) tone = toneFor(c, "alarm");

                for (int dOff = 0; dOff <= 7; dOff++) {
                    LocalDate d = today.plusDays(dOff);
                    if (!routine && !dateFilter.isEmpty() && !dateFilter.equals(d.toString())) continue;
                    if (routine && days != null && days.length() > 0) {
                        int jsDow = d.getDayOfWeek().getValue() % 7;
                        boolean match = false;
                        for (int j = 0; j < days.length(); j++) {
                            if (days.optInt(j, -1) == jsDow) { match = true; break; }
                        }
                        if (!match) continue;
                    }
                    long when = d.atTime(hh, mm).atZone(z).toInstant().toEpochMilli();
                    String fkey = "alm_" + id + "_" + d + "_" + timeStr;
                    if (when <= now) {
                        if (now - when < 5 * Plan.MIN && !fired.has(fkey)) {
                            fired.put(fkey, now);
                            if (!routine) {
                                long expAt = when + 30L * Plan.MIN;
                                recordAlarmExpiry(c, id, expAt);
                                nextPre = Math.min(nextPre, expAt);
                            }
                            dueNow.add(new JSONObject()
                                .put("kind", "alarm").put("id", id).put("step", "aExtra")
                                .put("title", label).put("subtitle", routine ? "Alarm Rutin" : "Alarm")
                                .put("clock", timeStr).put("tone", tone)
                                .put("sholatName", "").put("city", "")
                                .put("routine", routine).put("adzanSound", true));
                        } else if (!routine && now - when >= 30 * Plan.MIN && now - when < 24L * 3600000L && fired.has(fkey)) {
                            markAlarmRemoved(c, id);
                        }
                    } else {
                        nextAudible = Math.min(nextAudible, when);
                        break;
                    }
                }
            }

            // 3. Sholat 5 Waktu (today & tomorrow)
            JSONObject sc = sholatCfg(c);
            if (sc.optBoolean("enabled", true)) {
                String city = sc.optString("city", "Bandung");
                double lat = sc.optDouble("lat", -6.9175);
                double lon = sc.optDouble("lon", 107.6191);
                int tz = sc.optInt("tz", 7);
                int preMin = sc.optInt("preMinutes", 5);
                boolean adzanSound = sc.optBoolean("adzanSound", true);
                String sholatTone = toneFor(c, "sholat");

                for (int dOff = 0; dOff <= 1; dOff++) {
                    LocalDate d = today.plusDays(dOff);
                    LinkedHashMap<String, String> times = computeSholat(d, lat, lon, tz);
                    for (Map.Entry<String, String> entry : times.entrySet()) {
                        String name = entry.getKey();
                        String hm = entry.getValue();
                        String[] parts = hm.split(":");
                        long atAdzan = d.atTime(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]))
                            .atZone(z).toInstant().toEpochMilli();

                        // 3a. Pra-Adzan heads-up notification
                        if (preMin > 0) {
                            long atPre = atAdzan - preMin * Plan.MIN;
                            String pkey = "sh_pre_" + d + "_" + name;
                            if (atPre <= now) {
                                if (now - atPre < 4 * Plan.MIN && now < atAdzan && !fired.has(pkey)) {
                                    fired.put(pkey, now);
                                    dueNow.add(new JSONObject()
                                        .put("kind", "sholat_pre").put("id", "sholat_pre_" + name).put("step", "vPre")
                                        .put("title", preMin + " menit lagi Adzan " + name)
                                        .put("subtitle", "Jadwal " + hm.replace(':', '.') + " · " + city + " · Siap-siap wudhu yuk!")
                                        .put("clock", hm).put("tone", "notif_mamind")
                                        .put("sholatName", name).put("city", city)
                                        .put("routine", true).put("adzanSound", false));
                                }
                            } else {
                                nextPre = Math.min(nextPre, atPre);
                            }
                        }

                        // 3b. Adzan exact time
                        String akey = "sh_adz_" + d + "_" + name;
                        if (atAdzan <= now) {
                            if (now - atAdzan < 5 * Plan.MIN && !fired.has(akey)) {
                                fired.put(akey, now);
                                dueNow.add(new JSONObject()
                                    .put("kind", "sholat").put("id", "sholat_" + name).put("step", "aSholat")
                                    .put("title", "Waktu Sholat " + name)
                                    .put("subtitle", city + " · Kemenag RI")
                                    .put("clock", hm).put("tone", sholatTone)
                                    .put("sholatName", name).put("city", city)
                                    .put("routine", true).put("adzanSound", adzanSound));
                            }
                        } else {
                            nextAudible = Math.min(nextAudible, atAdzan);
                        }
                    }
                }
            }

            p.edit().putString(PREF_FIRED, fired.toString()).apply();

            armExtra(c, ID_EXTRA_ALARM, "aExtra", nextAudible, true);
            armExtra(c, ID_EXTRA_PRE, "vPre", nextPre, false);

            for (JSONObject ev : dueNow) fireEvent(c, ev);
        } catch (Exception e) {
            android.util.Log.e("MaMind", "ExtraScheduler error", e);
        }
    }

    private static void armExtra(Context c, String id, String step, long when, boolean alarmClock) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        Intent it = new Intent(c, ReminderReceiver.class).setAction("fire_extra")
            .setData(Planner.uri("fire_extra", id, step))
            .putExtra("id", id).putExtra("step", step);
        if (when == Long.MAX_VALUE) {
            PendingIntent old = PendingIntent.getBroadcast(c, 0, it, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (old != null) { am.cancel(old); old.cancel(); }
            return;
        }
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (Planner.exact(c)) {
            try {
                if (alarmClock) am.setAlarmClock(new AlarmManager.AlarmClockInfo(when, Planner.show(c, "")), pi);
                else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
                return;
            } catch (SecurityException ignored) {}
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);
    }

    private static void fireEvent(Context c, JSONObject ev) {
        String kind = ev.optString("kind", "alarm");
        String id = ev.optString("id", "extra");
        String step = ev.optString("step", "aExtra");
        String title = ev.optString("title", "Pengingat MaMind");
        String subtitle = ev.optString("subtitle", "");
        String clock = ev.optString("clock", "");
        String tone = ev.optString("tone", "");
        String sholatName = ev.optString("sholatName", "");
        String city = ev.optString("city", "");
        boolean routine = ev.optBoolean("routine", false);
        boolean adzanSound = ev.optBoolean("adzanSound", true);

        if ("sholat_pre".equals(kind)) {
            if (Notices.allowed(c, Notices.SHOLAT_PRE)) {
                Notices.wakeScreenBriefly(c, 6000);
                Notices.post(c, id, step, Notices.makeExtra(c, kind, id, step, title, subtitle, clock, tone, sholatName, city, routine, false));
            }
            return;
        }

        if (Notices.allowed(c, Notices.RING)) {
            Intent svc = new Intent(c, RingService.class)
                .putExtra("id", id).putExtra("step", step).putExtra("due", "")
                .putExtra("kind", kind).putExtra("title", title).putExtra("subtitle", subtitle)
                .putExtra("clock", clock).putExtra("tone", tone)
                .putExtra("sholatName", sholatName).putExtra("city", city)
                .putExtra("routine", routine).putExtra("adzanSound", adzanSound);
            try {
                c.startForegroundService(svc);
                return;
            } catch (RuntimeException e) {
                android.util.Log.w("MaMind", "RingService dibatasi sistem", e);
            }
        }
        if (Notices.allowed(c, Notices.VISUAL)) {
            Notices.wakeScreenBriefly(c, 6000);
            Notices.post(c, id, step, Notices.makeExtra(c, kind, id, step, title, subtitle, clock, tone, sholatName, city, routine, true));
        }
    }

    static void triggerTestRing(Context c, String kind) {
        try {
            String k = (kind == null || kind.isEmpty()) ? "alarm" : kind;
            JSONObject sc = sholatCfg(c);
            String city = sc.optString("city", "Bandung");
            String nowClk = String.format(Locale.ROOT, "%02d:%02d",
                LocalTime.now().getHour(), LocalTime.now().getMinute());
            String title = "sholat".equals(k) ? "Waktu Sholat Maghrib"
                : ("agenda".equals(k) ? "Presentasi Tugas Besar" : "Bangun Pagi");
            String sub = "sholat".equals(k) ? (city + " · Kemenag RI")
                : ("agenda".equals(k) ? "Akademik · Tenggat sekarang" : "Alarm Rutin");
            String tone = toneFor(c, k);
            Intent svc = new Intent(c, RingService.class)
                .putExtra("id", "_preview_" + k)
                .putExtra("step", "aPreview")
                .putExtra("due", "")
                .putExtra("kind", "sholat".equals(k) ? "sholat" : ("agenda".equals(k) ? "agenda" : "alarm"))
                .putExtra("title", title)
                .putExtra("subtitle", sub)
                .putExtra("clock", nowClk)
                .putExtra("tone", tone)
                .putExtra("sholatName", "sholat".equals(k) ? "Maghrib" : "")
                .putExtra("city", "sholat".equals(k) ? city : "")
                .putExtra("group", "agenda".equals(k) ? "Akademik" : "")
                .putExtra("routine", true)
                .putExtra("adzanSound", true)
                .putExtra("preview", true);
            c.startForegroundService(svc);
        } catch (Exception e) {
            android.util.Log.w("MaMind", "triggerTestRing error", e);
        }
    }

    static void triggerTestNotif(Context c) {
        try {
            String id = "_preview_notif";
            String step = "vPreview";
            Notices.wakeScreenBriefly(c, 5000);
            Notification n = Notices.makePreviewAgendaNotif(c, id, step);
            Notices.post(c, id, step, n);
        } catch (Exception e) {
            android.util.Log.w("MaMind", "triggerTestNotif error", e);
        }
    }
}
