package app.mimi.clock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;

/**
 * Те же векторы, что и у Vitest (tests/vectors/next-occurrence.json): будильник + момент from → ожидаемое
 * срабатывание. Если Schedule.nextTrigger разойдётся с nextOccurrence в app/utils/alarms.ts, один из двух
 * наборов тестов упадёт. Формат файла описан в нём самом.
 */
public class ScheduleVectorsTest {
    /** Пояса, которые прогоняет npm run test:tz. Случаи с tz «any» проверяются в каждом из них. */
    private static final String[] ZONES = {"Europe/Stockholm", "Asia/Tokyo", "America/New_York", "Pacific/Auckland"};

    private static JSONArray loadCases() throws Exception {
        String path = System.getProperty("mimi.vectors", "../../tests/vectors/next-occurrence.json");
        File f = new File(path);
        assertTrue("Не нашёл файл с векторами: " + f.getAbsolutePath(), f.isFile());
        String text = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
        return new JSONObject(text).getJSONArray("cases");
    }

    /** «…Z» это абсолютный момент, иначе местное «настенное» время в поясе zone. */
    static long parse(String s, ZoneId zone) {
        if (s.endsWith("Z")) return Instant.parse(s).toEpochMilli();
        LocalDateTime local = LocalDateTime.parse(s); // понимает и «…THH:mm», и «…THH:mm:ss»
        return local.atZone(zone).toInstant().toEpochMilli();
    }

    private static Alarm alarmOf(JSONObject o) throws Exception {
        JSONArray d = o.getJSONArray("days");
        int[] days = new int[d.length()];
        for (int i = 0; i < days.length; i++) days[i] = d.getInt(i);
        return new Alarm(1, o.getInt("hour"), o.getInt("minute"), "", days, true, true, 10);
    }

    @Test
    public void fileHasExpectedShape() throws Exception {
        JSONArray cases = loadCases();
        assertTrue("векторов должно быть больше 20", cases.length() > 20);
        boolean midnight = false, sunday = false, zoned = false;
        for (int i = 0; i < cases.length(); i++) {
            JSONObject c = cases.getJSONObject(i);
            JSONObject al = c.getJSONObject("alarm");
            if (al.getInt("hour") == 0 && al.getInt("minute") == 0) midnight = true;
            JSONArray days = al.getJSONArray("days");
            for (int k = 0; k < days.length(); k++) if (days.getInt(k) == 7) sunday = true;
            String tz = c.getString("tz");
            if (!tz.equals("any")) {
                zoned = true;
                assertTrue(c.getString("name") + ": пояса «" + tz + "» нет в ZONES", java.util.Arrays.asList(ZONES).contains(tz));
            }
        }
        assertTrue("нужен случай на полночь", midnight);
        assertTrue("нужен случай на воскресенье", sunday);
        assertTrue("нужен случай со сменой времени", zoned);
    }

    @Test
    public void everyVectorMatches() throws Exception {
        JSONArray cases = loadCases();
        List<String> failures = new ArrayList<>();
        int checked = 0;

        for (int i = 0; i < cases.length(); i++) {
            JSONObject c = cases.getJSONObject(i);
            String tz = c.getString("tz");
            List<String> zones = new ArrayList<>();
            if (tz.equals("any")) zones.addAll(java.util.Arrays.asList(ZONES));
            else zones.add(tz);

            Alarm alarm = alarmOf(c.getJSONObject("alarm"));
            for (String zone : zones) {
                ZoneId zid = ZoneId.of(zone);
                long from = parse(c.getString("from"), zid);
                long got = Schedule.nextTrigger(alarm, from, TimeZone.getTimeZone(zone));
                long want = c.isNull("expected") ? -1 : parse(c.getString("expected"), zid);
                checked++;
                if (got != want) {
                    failures.add(c.getString("name") + " [" + zone + "]: ждали " + fmt(want) + ", получили " + fmt(got));
                }
            }
        }
        assertEquals("Расхождения с векторами (проверено " + checked + "):\n" + String.join("\n", failures),
                0, failures.size());
    }

    private static String fmt(long ms) {
        return ms < 0 ? "нет срабатывания" : Instant.ofEpochMilli(ms).toString();
    }
}
