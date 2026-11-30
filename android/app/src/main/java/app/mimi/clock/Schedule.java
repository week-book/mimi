package app.mimi.clock;

import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

/**
 * Чистая логика расписания: ничего от Android (ни Context, ни Log), поэтому запускается обычным JUnit.
 * Часовой пояс приходит параметром: в приложении это TimeZone.getDefault(), в тестах любой.
 */
final class Schedule {
    private Schedule() {}

    /**
     * Ближайшее срабатывание строго после from; -1, если не найдено.
     * Тот же алгоритм: nextOccurrence в app/utils/alarms.ts. Общие векторы: tests/vectors/next-occurrence.json,
     * их читают и Vitest, и ScheduleVectorsTest. Поменяешь здесь, а там нет, тест упадёт.
     */
    static long nextTrigger(Alarm a, long from, TimeZone tz) {
        Calendar base = Calendar.getInstance(tz);
        base.setTimeInMillis(from);
        for (int i = 0; i < 8; i++) {
            Calendar t = (Calendar) base.clone();
            t.add(Calendar.DAY_OF_YEAR, i);
            t.set(Calendar.HOUR_OF_DAY, a.hour);
            t.set(Calendar.MINUTE, a.minute);
            t.set(Calendar.SECOND, 0);
            t.set(Calendar.MILLISECOND, 0);
            long at = firstOccurrence(t.getTimeInMillis(), tz);
            if (at <= from) continue;
            int iso = (t.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1; // Вс(1) → 7, Пн(2) → 1
            if (a.ringsOn(iso)) return at;
        }
        return -1;
    }

    /**
     * Смена часового пояса и одноразовые будильники. Решение: вариант А, «07:30 там, где я сейчас».
     * Одноразовый хранит абсолютный момент oneShotAt, поэтому после смены пояса его надо пересчитать,
     * иначе «07:30 в Стокгольме» прозвенит в 14:30 по Токио. Так же ведёт себя браузерная версия
     * (она каждый тик считает по настенным часам) и повторяющиеся будильники (их пересчитывает scheduleAll).
     *
     * Трогает только включённые и ещё не звонившие одноразовые, у которых момент в будущем: прошедший
     * (телефон был выключен) не воскрешаем, его отметит пропущенным scheduleAll. Возвращает true, если что-то поменялось.
     */
    static boolean rebaseOneShots(List<Alarm> list, long now, TimeZone tz) {
        boolean changed = false;
        for (Alarm a : list) {
            if (!a.isOneShot() || !a.enabled || a.fired) continue;
            if (a.oneShotAt <= now) continue;
            long at = nextTrigger(a, now, tz);
            if (at > 0 && at != a.oneShotAt) {
                a.oneShotAt = at;
                changed = true;
            }
        }
        return changed;
    }

    /**
     * Ночью, когда часы переводят назад, одно и то же местное время бывает дважды (02:30 и ещё раз 02:30).
     * Calendar для такого времени берёт второе (по зимнему времени), а приложение и векторы договорились
     * звонить один раз, в первое. Если ms оказался вторым вхождением, возвращает первое, иначе ms.
     * Весной (времени нет вовсе) Calendar сдвигает вперёд сам: 02:30 → 03:30, это и нужно.
     * Только Calendar и TimeZone, без java.time: он есть лишь с Android 8, а minSdk у нас 24.
     */
    static long firstOccurrence(long ms, TimeZone tz) {
        long lookBack = 3 * 3600_000L; // переводы часов длиннее трёх часов не бывают
        int offsetNow = tz.getOffset(ms);
        int offsetBefore = tz.getOffset(ms - lookBack);
        int delta = offsetBefore - offsetNow; // > 0 только при переводе назад
        if (delta <= 0 || delta > lookBack) return ms;
        long earlier = ms - delta;
        // то же местное время, но ещё по прежнему (летнему) смещению: значит, это было первое вхождение
        return tz.getOffset(earlier) == offsetBefore ? earlier : ms;
    }
}
