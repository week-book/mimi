package app.mimi.clock;

/**
 * Тексты звонка таймера. Чистая логика без Android, поэтому проверяется обычным JUnit.
 * Тот же срок словами, что у formatDuration в app/utils/countdown.ts: «10 мин», «1 ч 30 мин», «45 с».
 */
final class TimerText {
    private TimerText() {}

    static String duration(int totalSeconds) {
        int t = Math.max(0, totalSeconds);
        int h = t / 3600;
        int m = (t % 3600) / 60;
        int s = t % 60;
        StringBuilder out = new StringBuilder();
        if (h > 0) out.append(h).append(" ч");
        if (m > 0) out.append(out.length() > 0 ? " " : "").append(m).append(" мин");
        if (s > 0 || out.length() == 0) out.append(out.length() > 0 ? " " : "").append(s).append(" с");
        return out.toString();
    }
}
