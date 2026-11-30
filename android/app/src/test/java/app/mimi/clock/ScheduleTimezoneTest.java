package app.mimi.clock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TimeZone;

/**
 * Смена часового пояса. Решение (вариант А): одноразовый будильник «07:30» звонит в 07:30 там, где ты сейчас,
 * а не в тот же абсолютный момент. Повторяющиеся так и работали (их пересчитывает scheduleAll), браузерная версия тоже.
 */
public class ScheduleTimezoneTest {
    private static final String STOCKHOLM = "Europe/Stockholm";
    private static final String TOKYO = "Asia/Tokyo";
    private static final String NEW_YORK = "America/New_York";

    private static long at(String zone, String local) {
        return LocalDateTime.parse(local).atZone(ZoneId.of(zone)).toInstant().toEpochMilli();
    }

    private static TimeZone tz(String zone) {
        return TimeZone.getTimeZone(zone);
    }

    private static Alarm oneShot(int hour, int minute, long oneShotAt) {
        Alarm a = new Alarm(1, hour, minute, "", new int[0], true, true, 10);
        a.oneShotAt = oneShotAt;
        return a;
    }

    private static List<Alarm> listOf(Alarm... alarms) {
        return new ArrayList<>(Arrays.asList(alarms));
    }

    @Test
    public void oneShotMovesToLocalTimeInNewZone() {
        // поставлен в Стокгольме на завтра 07:30; прилетели в Токио, там сейчас 2026-06-15 22:00
        Alarm a = oneShot(7, 30, at(STOCKHOLM, "2026-06-16T07:30"));
        long now = at(TOKYO, "2026-06-15T22:00");

        boolean changed = Schedule.rebaseOneShots(listOf(a), now, tz(TOKYO));

        assertTrue(changed);
        assertEquals(at(TOKYO, "2026-06-16T07:30"), a.oneShotAt);
        // вариант Б (старое поведение) звонил бы в 14:30 по Токио
        assertTrue(a.oneShotAt != at(STOCKHOLM, "2026-06-16T07:30"));
    }

    @Test
    public void oneShotMovesWestToo() {
        Alarm a = oneShot(7, 30, at(STOCKHOLM, "2026-06-16T07:30"));
        long now = at(NEW_YORK, "2026-06-15T15:00"); // в Стокгольме это 21:00 того же дня

        assertTrue(Schedule.rebaseOneShots(listOf(a), now, tz(NEW_YORK)));
        assertEquals(at(NEW_YORK, "2026-06-16T07:30"), a.oneShotAt);
    }

    @Test
    public void oneShotStaysWhenZoneDidNotReallyChange() {
        Alarm a = oneShot(7, 30, at(STOCKHOLM, "2026-06-16T07:30"));
        long now = at(STOCKHOLM, "2026-06-15T22:00");

        assertFalse(Schedule.rebaseOneShots(listOf(a), now, tz(STOCKHOLM)));
        assertEquals(at(STOCKHOLM, "2026-06-16T07:30"), a.oneShotAt);
    }

    @Test
    public void oneShotRingsTodayIfLocalTimeIsStillAhead() {
        // в новом поясе 07:30 ещё не наступило сегодня: звонит сегодня, а не завтра
        Alarm a = oneShot(7, 30, at(STOCKHOLM, "2026-06-16T07:30"));
        long now = at(TOKYO, "2026-06-16T05:00");

        assertTrue(Schedule.rebaseOneShots(listOf(a), now, tz(TOKYO)));
        assertEquals(at(TOKYO, "2026-06-16T07:30"), a.oneShotAt);
    }

    @Test
    public void disabledFiredAndPastOneShotsAreLeftAlone() {
        long now = at(TOKYO, "2026-06-15T22:00");
        long original = at(STOCKHOLM, "2026-06-16T07:30");

        Alarm disabled = oneShot(7, 30, original);
        disabled.enabled = false;

        Alarm fired = oneShot(7, 30, original);
        fired.fired = true;

        // момент уже в прошлом (телефон был выключен): не воскрешаем, scheduleAll отметит его пропущенным
        long past = at(STOCKHOLM, "2026-06-14T07:30");
        Alarm missed = oneShot(7, 30, past);

        assertFalse(Schedule.rebaseOneShots(listOf(disabled, fired, missed), now, tz(TOKYO)));
        assertEquals(original, disabled.oneShotAt);
        assertEquals(original, fired.oneShotAt);
        assertEquals(past, missed.oneShotAt);
    }

    @Test
    public void repeatingAlarmsAreNotTouched() {
        long now = at(TOKYO, "2026-06-15T22:00");
        Alarm weekdays = new Alarm(2, 7, 30, "", new int[]{1, 2, 3, 4, 5}, true, true, 10);
        weekdays.oneShotAt = 0;
        // одноразовый, который превратили в повторяющийся, мог оставить в oneShotAt момент из будущего
        long stale = at(STOCKHOLM, "2026-06-16T07:30");
        Alarm converted = new Alarm(3, 7, 30, "", new int[]{6, 7}, true, true, 10);
        converted.oneShotAt = stale;

        assertFalse(Schedule.rebaseOneShots(listOf(weekdays, converted), now, tz(TOKYO)));
        assertEquals(0L, weekdays.oneShotAt);
        assertEquals(stale, converted.oneShotAt);
    }

    @Test
    public void weekdayAlarmRingsAtLocalTimeOfCurrentZone() {
        // «по будням» не хранит момент, а считается от «сейчас»: после смены пояса звонит по новому местному времени
        Alarm weekdays = new Alarm(2, 7, 30, "", new int[]{1, 2, 3, 4, 5}, true, true, 10);
        long now = at(TOKYO, "2026-06-15T22:00"); // понедельник

        assertEquals(at(TOKYO, "2026-06-16T07:30"), Schedule.nextTrigger(weekdays, now, tz(TOKYO)));
        assertEquals(at(STOCKHOLM, "2026-06-16T07:30"), Schedule.nextTrigger(weekdays, now, tz(STOCKHOLM)));
    }

    @Test
    public void rebaseAcrossDstNightKeepsFirstOccurrence() {
        // одноразовый на 02:30 в ночь на 25 октября (время бывает дважды): после пересчёта звонит в первое 02:30
        Alarm a = oneShot(2, 30, at("Asia/Tokyo", "2026-10-26T09:30"));
        long now = at(TOKYO, "2026-10-25T05:00"); // в Стокгольме 22:00 24 октября
        assertTrue(Schedule.rebaseOneShots(listOf(a), now, tz(STOCKHOLM)));
        assertEquals(java.time.Instant.parse("2026-10-25T00:30:00Z").toEpochMilli(), a.oneShotAt);
    }

    @Test
    public void firstOccurrenceOnlyChangesRepeatedLocalTime() {
        long ordinary = at(STOCKHOLM, "2026-06-15T07:30");
        assertEquals(ordinary, Schedule.firstOccurrence(ordinary, tz(STOCKHOLM)));
        // зона без перевода часов
        long tokyo = at(TOKYO, "2026-10-25T02:30");
        assertEquals(tokyo, Schedule.firstOccurrence(tokyo, tz(TOKYO)));
        // весной времени нет, и Calendar сам сдвигает вперёд: firstOccurrence это не трогает
        long afterGap = java.time.Instant.parse("2026-03-29T01:30:00Z").toEpochMilli(); // 03:30 в Стокгольме
        assertEquals(afterGap, Schedule.firstOccurrence(afterGap, tz(STOCKHOLM)));
        // второе вхождение 02:30 (01:30Z) → первое (00:30Z)
        long second = java.time.Instant.parse("2026-10-25T01:30:00Z").toEpochMilli();
        assertEquals(java.time.Instant.parse("2026-10-25T00:30:00Z").toEpochMilli(), Schedule.firstOccurrence(second, tz(STOCKHOLM)));
    }
}
