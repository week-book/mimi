package app.mimi.clock;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import androidx.core.content.ContextCompat;

/**
 * Принимает два вида событий:
 *  - сработал будильник (его поставил AlarmManager): запускаем сервис со звонком;
 *  - телефон перезагрузился, обновили приложение, сменили время или часовой пояс: расставляем будильники заново.
 */
public class AlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "MimiAlarm";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;

        if (AlarmStore.ACTION_FIRE.equals(action)) {
            int id = intent.getIntExtra(AlarmStore.EXTRA_ID, -1);
            boolean snooze = intent.getBooleanExtra(AlarmStore.EXTRA_SNOOZE, false);
            if (id < 0) return;

            Alarm alarm = AlarmStore.onFired(context, id, snooze);
            if (alarm == null) return;
            try {
                Intent start = new Intent(context, AlarmService.class)
                        .setAction(AlarmService.ACTION_START)
                        .putExtra(AlarmService.EXTRA_ALARM, alarm.toJson().toString());
                ContextCompat.startForegroundService(context, start);
            } catch (Exception e) {
                Log.e(TAG, "не удалось запустить звонок", e);
            }
            return;
        }

        if (Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            AlarmStore.onTimezoneChanged(context);
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)) {
            AlarmStore.scheduleAll(context);
        }
    }
}
