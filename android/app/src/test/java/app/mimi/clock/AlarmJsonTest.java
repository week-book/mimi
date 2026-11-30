package app.mimi.clock;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.util.TimeZone;

/**
 * Разбор будильника из JSON (то, что присылает приложение через MimiAlarmPlugin.sync и что лежит в SharedPreferences).
 * Проверяется только то, что одинаково у org.json из тестового classpath и у Android: пустые и отсутствующие поля,
 * лишние поля, круг «разобрали → записали → разобрали».
 */
public class AlarmJsonTest {
    private static Alarm parse(String json) throws JSONException {
        return Alarm.fromJson(new JSONObject(json));
    }

    @Test
    public void parsesFullRecord() throws Exception {
        Alarm a = parse("{\"id\":3,\"hour\":7,\"minute\":30,\"label\":\"Работа\",\"days\":[1,2,3,4,5],"
                + "\"enabled\":false,\"gentle\":false,\"snoozeMinutes\":15,\"oneShotAt\":1781500000000,\"fired\":true}");
        assertEquals(3, a.id);
        assertEquals(7, a.hour);
        assertEquals(30, a.minute);
        assertEquals("Работа", a.label);
        assertArrayEquals(new int[]{1, 2, 3, 4, 5}, a.days);
        assertFalse(a.enabled);
        assertFalse(a.gentle);
        assertEquals(15, a.snoozeMinutes);
        assertEquals(1781500000000L, a.oneShotAt);
        assertTrue(a.fired);
        assertFalse(a.isOneShot());
    }

    @Test
    public void emptyDaysMeansOneShot() throws Exception {
        Alarm a = parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":[]}");
        assertEquals(0, a.days.length);
        assertTrue(a.isOneShot());
        for (int day = 1; day <= 7; day++) assertTrue("одноразовый звонит в любой день: " + day, a.ringsOn(day));
    }

    @Test
    public void missingDaysMeansOneShot() throws Exception {
        Alarm a = parse("{\"id\":1,\"hour\":7,\"minute\":0}");
        assertEquals(0, a.days.length);
        assertTrue(a.isOneShot());
    }

    @Test
    public void nullDaysMeansOneShot() throws Exception {
        Alarm a = parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":null}");
        assertTrue(a.isOneShot());
    }

    @Test
    public void missingOptionalFieldsGetDefaults() throws Exception {
        Alarm a = parse("{\"id\":4,\"hour\":6,\"minute\":45}");
        assertEquals("", a.label);
        assertTrue("enabled по умолчанию включён", a.enabled);
        assertTrue("gentle по умолчанию включён", a.gentle);
        assertEquals(10, a.snoozeMinutes);
        assertEquals(0L, a.oneShotAt);
        assertFalse(a.fired);
    }

    @Test
    public void unknownFieldsAreIgnored() throws Exception {
        Alarm a = parse("{\"id\":2,\"hour\":8,\"minute\":15,\"days\":[6,7],\"color\":\"pink\",\"nested\":{\"x\":1},\"future\":[1,2]}");
        assertEquals(2, a.id);
        assertEquals(8, a.hour);
        assertEquals(15, a.minute);
        assertArrayEquals(new int[]{6, 7}, a.days);
    }

    @Test
    public void missingRequiredFieldsThrow() {
        String[] broken = {
                "{\"hour\":7,\"minute\":0}",   // нет id
                "{\"id\":1,\"minute\":0}",     // нет hour
                "{\"id\":1,\"hour\":7}",       // нет minute
                "{}",
        };
        for (String json : broken) {
            try {
                parse(json);
                fail("ждали JSONException для " + json);
            } catch (JSONException expected) {
                // так и должно быть: AlarmStore.load ловит его и пишет в лог
            }
        }
    }

    @Test
    public void nonNumericDayThrows() {
        try {
            parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":[1,\"пн\"]}");
            fail("ждали JSONException");
        } catch (JSONException expected) {
            // так и должно быть
        }
    }

    @Test
    public void roundTripKeepsEverything() throws Exception {
        Alarm a = new Alarm(9, 22, 5, "Вечер", new int[]{5, 6}, true, false, 5);
        a.oneShotAt = 1781500000000L;
        a.fired = true;
        Alarm b = Alarm.fromJson(a.toJson());
        assertEquals(a.id, b.id);
        assertEquals(a.hour, b.hour);
        assertEquals(a.minute, b.minute);
        assertEquals(a.label, b.label);
        assertArrayEquals(a.days, b.days);
        assertEquals(a.enabled, b.enabled);
        assertEquals(a.gentle, b.gentle);
        assertEquals(a.snoozeMinutes, b.snoozeMinutes);
        assertEquals(a.oneShotAt, b.oneShotAt);
        assertEquals(a.fired, b.fired);
    }

    @Test
    public void ringsOnMatchesListedDaysOnly() throws Exception {
        Alarm a = parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":[1,3,7]}");
        for (int day = 1; day <= 7; day++) {
            assertEquals("день " + day, day == 1 || day == 3 || day == 7, a.ringsOn(day));
        }
    }

    /** Как в Спринте 9 для TS (nextOccurrence → null): дни вне 1-7 никогда не звонят, и Java тоже отвечает «нет». */
    @Test
    public void daysOutsideOneToSevenNeverRing() throws Exception {
        TimeZone tz = TimeZone.getTimeZone("Europe/Stockholm");
        long from = 1781500000000L;
        assertEquals(-1L, Schedule.nextTrigger(parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":[0]}"), from, tz));
        assertEquals(-1L, Schedule.nextTrigger(parse("{\"id\":1,\"hour\":7,\"minute\":0,\"days\":[8]}"), from, tz));
    }
}
