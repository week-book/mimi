package app.mimi.clock;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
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
            setRingMode(true);
        }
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
