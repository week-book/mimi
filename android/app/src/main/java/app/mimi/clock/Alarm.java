package app.mimi.clock;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;

/** Один будильник. Поля id…snoozeMinutes приходят из приложения (app/types/index.ts), остальные ведёт Android. */
final class Alarm {
    /** Служебный id для кнопки «Проверить звонок»: такого будильника в списке нет */
    static final int TEST_ID = 0;
    /** Служебный id таймера: он звонит тем же сервисом, но в списке будильников его нет (id там не больше 2 млрд) */
    static final int TIMER_ID = Integer.MAX_VALUE;

    final int id;
    final int hour;
    final int minute;
    final String label;
    /** Дни недели по ISO: 1 = Пн … 7 = Вс. Пустой массив = «один раз». */
    final int[] days;
    boolean enabled;
    final boolean gentle;
    final int snoozeMinutes;

    /** Для одноразового: момент, на который он поставлен. Нужен, чтобы после перезагрузки телефона не звонить «завтра» */
    long oneShotAt = 0;
    /** Одноразовый уже прозвенел (приложение об этом ещё не узнало) */
    boolean fired = false;
    /** Только у таймера: на сколько секунд он был поставлен (для текста «Время вышло · 10 мин») */
    int timerSeconds = 0;

    Alarm(int id, int hour, int minute, String label, int[] days, boolean enabled, boolean gentle, int snoozeMinutes) {
        this.id = id;
        this.hour = hour;
        this.minute = minute;
        this.label = label;
        this.days = days;
        this.enabled = enabled;
        this.gentle = gentle;
        this.snoozeMinutes = snoozeMinutes;
    }

    static Alarm fromJson(JSONObject o) throws JSONException {
        JSONArray d = o.optJSONArray("days");
        int[] days = new int[d == null ? 0 : d.length()];
        for (int i = 0; i < days.length; i++) days[i] = d.getInt(i);
        Alarm a = new Alarm(
                o.getInt("id"),
                o.getInt("hour"),
                o.getInt("minute"),
                o.optString("label", ""),
                days,
                o.optBoolean("enabled", true),
                o.optBoolean("gentle", true),
                o.optInt("snoozeMinutes", 10));
        a.oneShotAt = o.optLong("oneShotAt", 0);
        a.fired = o.optBoolean("fired", false);
        a.timerSeconds = o.optInt("timerSeconds", 0);
        return a;
    }

    JSONObject toJson() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("hour", hour);
        o.put("minute", minute);
        o.put("label", label);
        JSONArray d = new JSONArray();
        for (int day : days) d.put(day);
        o.put("days", d);
        o.put("enabled", enabled);
        o.put("gentle", gentle);
        o.put("snoozeMinutes", snoozeMinutes);
        o.put("oneShotAt", oneShotAt);
        o.put("fired", fired);
        o.put("timerSeconds", timerSeconds);
        return o;
    }

    /** Пробный звонок: время в уведомлении — «сейчас» */
    static Alarm test() {
        Calendar c = Calendar.getInstance();
        return new Alarm(TEST_ID, c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), "Проверка звонка",
                new int[0], true, false, 5);
    }

    /** Звонок таймера: без дней, без отложить, мелодия сразу на полной громкости */
    static Alarm timer(int seconds) {
        Calendar c = Calendar.getInstance();
        Alarm a = new Alarm(TIMER_ID, c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), "Таймер",
                new int[0], true, false, 0);
        a.timerSeconds = seconds;
        return a;
    }

    boolean isTimer() {
        return id == TIMER_ID;
    }

    boolean isOneShot() {
        return days.length == 0;
    }

    boolean ringsOn(int isoDay) {
        if (days.length == 0) return true;
        for (int d : days) if (d == isoDay) return true;
        return false;
    }
}
