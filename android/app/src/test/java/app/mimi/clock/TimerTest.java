package app.mimi.clock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

/** Звонок таймера (Спринт 27): тексты и то, как он едет в сервис звонка и обратно. Сам AlarmManager в JUnit не запустить. */
public class TimerTest {
    @Test
    public void durationWords() {
        assertEquals("10 мин", TimerText.duration(600));
        assertEquals("1 мин", TimerText.duration(60));
        assertEquals("1 ч", TimerText.duration(3600));
        assertEquals("1 ч 30 мин", TimerText.duration(5400));
        assertEquals("45 с", TimerText.duration(45));
        assertEquals("1 мин 30 с", TimerText.duration(90));
        assertEquals("2 ч 5 мин 10 с", TimerText.duration(2 * 3600 + 5 * 60 + 10));
        assertEquals("23 ч 59 мин 59 с", TimerText.duration(24 * 3600 - 1));
    }

    @Test
    public void durationIsNeverEmpty() {
        assertEquals("0 с", TimerText.duration(0));
        assertEquals("0 с", TimerText.duration(-5));
    }

    @Test
    public void timerIsNotAnAlarm() {
        Alarm t = Alarm.timer(600);
        assertTrue(t.isTimer());
        assertEquals(Alarm.TIMER_ID, t.id);
        assertEquals(600, t.timerSeconds);
        assertFalse(t.gentle);
        assertTrue("у таймера нет дней", t.isOneShot());
        assertFalse(Alarm.test().isTimer());
    }

    @Test
    public void timerIdNeverCollidesWithListIds() {
        // приложение выдаёт id от 1 до 2 000 000 000 (app/composables/useAlarms.ts)
        assertTrue(Alarm.TIMER_ID > 2_000_000_000);
    }

    @Test
    public void timerSurvivesTheTripToTheRingService() throws Exception {
        // сервис получает звонок JSON-строкой в Intent
        Alarm back = Alarm.fromJson(new JSONObject(Alarm.timer(1500).toJson().toString()));
        assertTrue(back.isTimer());
        assertEquals(1500, back.timerSeconds);
    }

    @Test
    public void ordinaryAlarmHasNoTimerSeconds() throws Exception {
        Alarm a = Alarm.fromJson(new JSONObject("{\"id\":3,\"hour\":7,\"minute\":30}"));
        assertFalse(a.isTimer());
        assertEquals(0, a.timerSeconds);
    }
}
