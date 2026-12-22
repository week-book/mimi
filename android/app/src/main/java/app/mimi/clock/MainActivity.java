package app.mimi.clock;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Если JS не позвал leaveApp (например, кадр не показался), сворачиваемся сами */
    private static final long FAREWELL_FALLBACK_MS = 10_000L;

    private static volatile boolean resumed = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable fallbackLeave = this::leaveApp;

    /** Приложение сейчас на экране и активно (не свёрнуто, не за блокировкой) */
    static boolean isResumed() {
        return resumed;
    }

    @Override
    public void onResume() {
        super.onResume();
        resumed = true;
    }

    @Override
    public void onPause() {
        resumed = false;
        super.onPause();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MimiAlarmPlugin.class); // до super.onCreate, иначе Capacitor плагин не увидит
        super.onCreate(savedInstanceState);
        handleRingIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleRingIntent(intent);
    }

    /** Нас открыло уведомление звонящего будильника: показываемся поверх экрана блокировки и включаем экран */
    private void handleRingIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(AlarmService.EXTRA_RING, false) && AlarmService.ringing != null) {
            AlarmService.ringIntentSeen = true;
            setRingMode(true);
        }
    }

    /**
     * Звонок кончился. Если приложение открыл сам звонок, остаёмся поверх блокировки до прощального кадра:
     * его покажет страница и сама позовёт leaveApp. Иначе всё как обычно.
     */
    void endRingMode(boolean keepForFarewell) {
        handler.removeCallbacks(fallbackLeave);
        if (keepForFarewell) handler.postDelayed(fallbackLeave, FAREWELL_FALLBACK_MS);
        else setRingMode(false);
    }

    /** После прощального кадра: обычное поведение окна и свернуть приложение (человек вернётся туда, откуда пришёл) */
    void leaveApp() {
        handler.removeCallbacks(fallbackLeave);
        setRingMode(false);
        moveTaskToBack(true);
    }

    /** Пока звонит будильник: поверх блокировки, экран включён и не гаснет. Звонок кончился: всё как обычно. */
    @SuppressWarnings("deprecation")
    void setRingMode(boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
        } else {
            int flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD;
            if (on) getWindow().addFlags(flags);
            else getWindow().clearFlags(flags);
        }
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
