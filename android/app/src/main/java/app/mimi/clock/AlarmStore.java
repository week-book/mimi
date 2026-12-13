package app.mimi.clock;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.TimeZone;

/**
 * Копия списка будильников на стороне Android и всё, что связано с расписанием.
 * Приложение (JS) главное: оно присылает весь список через MimiAlarmPlugin.sync().
 * Копия нужна, чтобы будильники работали, когда приложение закрыто: после звонка
 * надо поставить следующий, а после перезагрузки телефона заново расставить все.
 */
final class AlarmStore {
    static final String ACTION_FIRE = "app.mimi.clock.ALARM_FIRE";
    static final String EXTRA_ID = "id";
    static final String EXTRA_SNOOZE = "snooze";

    private static final String TAG = "MimiAlarm";
    private static final String PREFS = "mimi_alarms";
    private static final String K_ALARMS = "alarms"; // JSON-массив будильников
    private static final String K_SNOOZE = "snooze"; // JSON-объект {"id": момент_в_мс} отложенных звонков
    private static final String K_FIRED = "fired"; // JSON-массив id одноразовых, о которых приложение ещё не знает

    private static final String K_TIMER = "timer"; // JSON-объект {"endAt": момент_в_мс, "seconds": срок} или пусто
    /** Свой код запроса для таймера: коды будильников id*2 и id*2+1 с ним не пересекаются */
    private static final int TIMER_REQUEST = -7;

    private static final String K_HOUR12 = "hour12"; // формат времени для уведомлений

    private AlarmStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /* ---------- чтение и запись ---------- */

    static void setHour12(Context c, boolean hour12) {
        prefs(c).edit().putBoolean(K_HOUR12, hour12).apply();
    }

    /** Пока приложение ничего не присылало, берём системный переключатель «24-часовой формат» */
    static boolean hour12(Context c) {
        return prefs(c).getBoolean(K_HOUR12, !android.text.format.DateFormat.is24HourFormat(c));
    }

    static synchronized List<Alarm> load(Context c) {
        List<Alarm> list = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs(c).getString(K_ALARMS, "[]"));
            for (int i = 0; i < arr.length(); i++) list.add(Alarm.fromJson(arr.getJSONObject(i)));
        } catch (JSONException e) {
            Log.e(TAG, "список будильников повреждён", e);
        }
        return list;
    }

    private static void save(Context c, List<Alarm> list) {
        JSONArray arr = new JSONArray();
        try {
            for (Alarm a : list) arr.put(a.toJson());
        } catch (JSONException e) {
            Log.e(TAG, "не удалось сохранить будильники", e);
            return;
        }
        prefs(c).edit().putString(K_ALARMS, arr.toString()).apply();
    }

    private static Alarm findIn(List<Alarm> list, int id) {
        for (Alarm a : list) if (a.id == id) return a;
        return null;
    }

    static synchronized Alarm find(Context c, int id) {
        if (id == Alarm.TEST_ID) return Alarm.test();
        return findIn(load(c), id);
    }

    private static JSONObject loadSnooze(Context c) {
        try {
            return new JSONObject(prefs(c).getString(K_SNOOZE, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static void saveSnooze(Context c, JSONObject o) {
        prefs(c).edit().putString(K_SNOOZE, o.toString()).apply();
    }

    private static void addFired(Context c, int id) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString(K_FIRED, "[]"));
            arr.put(id);
            prefs(c).edit().putString(K_FIRED, arr.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** id одноразовых будильников, которые отзвонили без ведома приложения. После вызова список пустеет. */
    static synchronized JSONArray consumeFired(Context c) {
        JSONArray arr;
        try {
            arr = new JSONArray(prefs(c).getString(K_FIRED, "[]"));
        } catch (JSONException e) {
            arr = new JSONArray();
        }
        prefs(c).edit().putString(K_FIRED, "[]").apply();
        return arr;
    }

    /* ---------- таймер ---------- */

    /** Ставит таймер на конечный момент (мс от эпохи). Прежний таймер заменяется: он один. */
    static synchronized void setTimer(Context c, long endAt, int seconds) {
        JSONObject o = new JSONObject();
        try {
            o.put("endAt", endAt);
            o.put("seconds", seconds);
        } catch (JSONException e) {
            return;
        }
        prefs(c).edit().putString(K_TIMER, o.toString()).apply();
        if (endAt > System.currentTimeMillis()) setClock(c, TIMER_REQUEST, Alarm.TIMER_ID, true, endAt);
        else cancelClock(c, TIMER_REQUEST);
    }

    /** Снимает таймер, если он ещё не сработал */
    static synchronized void cancelTimer(Context c) {
        prefs(c).edit().remove(K_TIMER).apply();
        cancelClock(c, TIMER_REQUEST);
    }

    /** Таймер из хранилища: {endAt, seconds} или null */
    private static JSONObject loadTimer(Context c) {
        try {
            String raw = prefs(c).getString(K_TIMER, null);
            return raw == null ? null : new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    /** После перезагрузки телефона: будильник таймера пропал вместе со всеми, ставим заново, если время ещё не вышло */
    private static void scheduleTimer(Context c, long now) {
        JSONObject t = loadTimer(c);
        if (t == null) return;
        long endAt = t.optLong("endAt", 0);
        if (endAt > now) setClock(c, TIMER_REQUEST, Alarm.TIMER_ID, true, endAt);
        else cancelTimer(c); // время вышло, пока телефон был выключен: не звоним задним числом
    }

    /* ---------- синхронизация с приложением ---------- */

    /** Принимает весь список из приложения и заново расставляет системные будильники. Возвращает их число. */
    static synchronized int sync(Context c, String json) throws JSONException {
        long now = System.currentTimeMillis();
        List<Alarm> old = load(c);
        JSONArray arr = new JSONArray(json);
        List<Alarm> next = new ArrayList<>();

        for (int i = 0; i < arr.length(); i++) {
            Alarm a = Alarm.fromJson(arr.getJSONObject(i));
            Alarm prev = findIn(old, a.id);
            boolean sameOneShot = prev != null && prev.isOneShot() && a.isOneShot()
                    && prev.hour == a.hour && prev.minute == a.minute;

            if (sameOneShot && prev.fired && a.enabled) {
                // приложение ещё не знает, что он прозвенел: не включаем его заново
                a.enabled = false;
                a.fired = true;
            } else if (a.enabled && a.isOneShot()) {
                // не двигаем момент, если одноразовый не менялся
                a.oneShotAt = sameOneShot && prev.enabled && prev.oneShotAt > now ? prev.oneShotAt : nextTrigger(a, now);
            }
            // пользователь выключил будильник, пока он «отложен»: откладывание тоже отменяется.
            // (Одноразовый после звонка выключается сам, prev.enabled у него уже false: его откладывание остаётся.)
            if (prev != null && prev.enabled && !a.enabled) {
                cancelClock(c, a.id * 2 + 1);
                removeSnooze(c, a.id);
            }
            next.add(a);
        }

        for (Alarm o : old) {
            if (findIn(next, o.id) == null) {
                cancelClock(c, o.id * 2);
                cancelClock(c, o.id * 2 + 1);
                removeSnooze(c, o.id);
            }
        }
        save(c, next);
        scheduleAll(c);
        return next.size();
    }

    /* ---------- расписание ---------- */

    /** Ближайшее срабатывание строго после from в поясе телефона; -1, если не найдено. Сам расчёт: Schedule.nextTrigger */
    static long nextTrigger(Alarm a, long from) {
        return Schedule.nextTrigger(a, from, TimeZone.getDefault());
    }

    /** Расставляет все включённые будильники и отложенные звонки. Зовётся после sync и после перезагрузки. */
    static synchronized void scheduleAll(Context c) {
        long now = System.currentTimeMillis();
        List<Alarm> list = load(c);
        boolean changed = false;

        for (Alarm a : list) {
            cancelClock(c, a.id * 2);
            if (!a.enabled) continue;
            long at = a.isOneShot() ? a.oneShotAt : nextTrigger(a, now);
            if (a.isOneShot() && at <= now) {
                // время прошло, пока телефон был выключен: пропущенный одноразовый не звонит «завтра»
                a.enabled = false;
                a.fired = true;
                addFired(c, a.id);
                changed = true;
                continue;
            }
            if (at > 0) setClock(c, a.id * 2, a.id, false, at);
        }
        if (changed) save(c, list);

        JSONObject snooze = loadSnooze(c);
        boolean snoozeChanged = false;
        Iterator<String> keys = snooze.keys();
        List<String> drop = new ArrayList<>();
        while (keys.hasNext()) {
            String key = keys.next();
            int id = Integer.parseInt(key);
            long at = snooze.optLong(key, 0);
            Alarm a = findIn(list, id);
            boolean alive = id == Alarm.TEST_ID || a != null; // выключенные пользователем убирает sync()
            if (alive && at > now) setClock(c, id * 2 + 1, id, true, at);
            else {
                cancelClock(c, id * 2 + 1);
                drop.add(key);
            }
        }
        for (String key : drop) {
            snooze.remove(key);
            snoozeChanged = true;
        }
        if (snoozeChanged) saveSnooze(c, snooze);

        scheduleTimer(c, now);
    }

    /**
     * Сменился часовой пояс. Одноразовые будильники пересчитываются на «то же время по местным часам»
     * (Schedule.rebaseOneShots), потом всё расставляется заново. При перезагрузке и смене времени так не делаем:
     * там абсолютный момент должен остаться прежним.
     */
    static synchronized void onTimezoneChanged(Context c) {
        List<Alarm> list = load(c);
        if (Schedule.rebaseOneShots(list, System.currentTimeMillis(), TimeZone.getDefault())) save(c, list);
        scheduleAll(c);
    }

    /** Откладывает звонок: сработает в момент at, даже если приложение закрыто */
    static synchronized void scheduleSnooze(Context c, int alarmId, long at) {
        JSONObject snooze = loadSnooze(c);
        try {
            snooze.put(String.valueOf(alarmId), at);
        } catch (JSONException e) {
            return;
        }
        saveSnooze(c, snooze);
        setClock(c, alarmId * 2 + 1, alarmId, true, at);
    }

    private static void removeSnooze(Context c, int alarmId) {
        JSONObject snooze = loadSnooze(c);
        if (snooze.has(String.valueOf(alarmId))) {
            snooze.remove(String.valueOf(alarmId));
            saveSnooze(c, snooze);
        }
    }

    /**
     * Будильник сработал (вызывает AlarmReceiver). Возвращает будильник, который надо звонить, или null.
     * Заодно ставит следующее срабатывание повторяющегося и «закрывает» одноразовый.
     */
    static synchronized Alarm onFired(Context c, int id, boolean wasSnooze) {
        if (id == Alarm.TIMER_ID) {
            JSONObject t = loadTimer(c);
            if (t == null) return null; // таймер сняли или сбросили, пока будильник ехал
            prefs(c).edit().remove(K_TIMER).apply();
            return Alarm.timer(t.optInt("seconds", 0));
        }
        List<Alarm> list = load(c);
        Alarm a = id == Alarm.TEST_ID ? Alarm.test() : findIn(list, id);
        if (a == null) return null;

        if (wasSnooze) {
            removeSnooze(c, id);
            return a;
        }
        if (!a.enabled) return null;
        if (a.isOneShot()) {
            a.enabled = false;
            a.fired = true;
            addFired(c, id);
            save(c, list);
        } else {
            long at = nextTrigger(a, System.currentTimeMillis());
            if (at > 0) setClock(c, a.id * 2, a.id, false, at);
        }
        return a;
    }

    /* ---------- AlarmManager ---------- */

    private static PendingIntent fireIntent(Context c, int requestCode, int alarmId, boolean snooze, int flags) {
        Intent i = new Intent(c, AlarmReceiver.class)
                .setAction(ACTION_FIRE)
                .setData(Uri.parse("mimi://alarm/" + requestCode)) // отличает один будильник от другого
                .putExtra(EXTRA_ID, alarmId)
                .putExtra(EXTRA_SNOOZE, snooze);
        return PendingIntent.getBroadcast(c, requestCode, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * Ставит именно «будильник» (setAlarmClock): Android считает его будильником, значок в статус-баре,
     * срабатывает в Doze, не требует разрешения на точные будильники.
     */
    private static void setClock(Context c, int requestCode, int alarmId, boolean snooze, long at) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent show = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent showPi = PendingIntent.getActivity(c, 0, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi),
                    fireIntent(c, requestCode, alarmId, snooze, PendingIntent.FLAG_UPDATE_CURRENT));
        } catch (SecurityException e) {
            Log.e(TAG, "Android не дал поставить будильник", e);
        }
    }

    private static void cancelClock(Context c, int requestCode) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = fireIntent(c, requestCode, 0, false, PendingIntent.FLAG_NO_CREATE);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }
}
