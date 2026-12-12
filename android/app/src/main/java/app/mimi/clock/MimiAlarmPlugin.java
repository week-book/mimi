package app.mimi.clock;

import android.app.NotificationManager;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

/**
 * Мост между приложением (JS) и «настоящим будильником» на Android.
 * Описание методов: app/utils/mimiAlarm.ts.
 */
@CapacitorPlugin(name = "MimiAlarm")
public class MimiAlarmPlugin extends Plugin {
    private static MimiAlarmPlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    private static JSObject ringingState() {
        JSObject o = new JSObject();
        Alarm a = AlarmService.ringing;
        o.put("ringing", a != null);
        // без звонка это про последний закончившийся: приложение решает, чей экран закрыть
        o.put("kind", a != null ? (a.isTimer() ? "timer" : "alarm") : AlarmService.lastRingKind);
        if (a != null) {
            o.put("id", a.id);
            o.put("label", a.label);
            o.put("hour", a.hour);
            o.put("minute", a.minute);
            o.put("snoozeMinutes", a.snoozeMinutes);
            o.put("openedByRing", AlarmService.openedApp());
        } else {
            o.put("openedByRing", AlarmService.lastRingOpenedApp);
        }
        return o;
    }

    /** Сервис сообщает: что-то зазвонило или звонок кончился. Приложение откроет или закроет экран звонка. */
    static void emitChanged() {
        MimiAlarmPlugin p = instance;
        if (p == null) return;
        p.notifyListeners("ringingChanged", ringingState());
        if (AlarmService.ringing == null) {
            Activity activity = p.getActivity();
            if (activity instanceof MainActivity) {
                final boolean keep = AlarmService.lastRingOpenedApp;
                activity.runOnUiThread(() -> ((MainActivity) activity).endRingMode(keep));
            }
        }
    }

    private void sendToService(String action) {
        Context c = getContext();
        c.startService(new Intent(c, AlarmService.class).setAction(action));
    }

    @PluginMethod
    public void sync(PluginCall call) {
        try {
            AlarmStore.setHour12(getContext(), Boolean.TRUE.equals(call.getBoolean("hour12", false)));
            int count = AlarmStore.sync(getContext(), call.getString("alarms", "[]"));
            JSObject r = new JSObject();
            r.put("count", count);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Не удалось поставить будильники: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getRinging(PluginCall call) {
        call.resolve(ringingState());
    }

    @PluginMethod
    public void dismiss(PluginCall call) {
        sendToService(AlarmService.ACTION_DISMISS);
        call.resolve();
    }

    @PluginMethod
    public void snooze(PluginCall call) {
        sendToService(AlarmService.ACTION_SNOOZE);
        call.resolve();
    }

    @PluginMethod
    public void leaveApp(PluginCall call) {
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            activity.runOnUiThread(() -> ((MainActivity) activity).leaveApp());
        }
        call.resolve();
    }

    @PluginMethod
    public void setTimer(PluginCall call) {
        Long endAt = call.getLong("endAt");
        if (endAt == null) {
            call.reject("Не указан конечный момент таймера");
            return;
        }
        AlarmStore.setTimer(getContext(), endAt, Math.max(0, call.getInt("seconds", 0)));
        call.resolve();
    }

    @PluginMethod
    public void cancelTimer(PluginCall call) {
        AlarmStore.cancelTimer(getContext());
        call.resolve();
    }

    @PluginMethod
    public void consumeFired(PluginCall call) {
        JSONArray fired = AlarmStore.consumeFired(getContext());
        JSArray ids = new JSArray();
        for (int i = 0; i < fired.length(); i++) ids.put(fired.optInt(i));
        JSObject r = new JSObject();
        r.put("ids", ids);
        call.resolve(r);
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        boolean fullScreen = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            fullScreen = nm == null || nm.canUseFullScreenIntent();
        }
        JSObject r = new JSObject();
        r.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
        r.put("fullScreenIntent", fullScreen);
        call.resolve(r);
    }

    @PluginMethod
    public void openFullScreenIntentSettings(PluginCall call) {
        Context c = getContext();
        Intent i = Build.VERSION.SDK_INT >= 34
                ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + c.getPackageName()))
                : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context c = getContext();
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName())
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void scheduleTest(PluginCall call) {
        int seconds = Math.max(3, call.getInt("seconds", 10));
        AlarmStore.scheduleSnooze(getContext(), Alarm.TEST_ID, System.currentTimeMillis() + seconds * 1000L);
        call.resolve();
    }
}
