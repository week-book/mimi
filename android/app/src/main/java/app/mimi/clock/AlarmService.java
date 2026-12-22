package app.mimi.clock;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;

import org.json.JSONObject;

/**
 * Сам звонок. Работает как foreground-сервис, поэтому Android не убивает его, пока играет мелодия.
 *  - звук идёт по каналу будильника (USAGE_ALARM): громкость «Будильник», работает в режиме «Не беспокоить»;
 *  - уведомление с полноэкранным интентом открывает экран звонка поверх заблокированного экрана;
 *  - кнопки в уведомлении («Выключить», «Отложить на N мин») работают и на разблокированном телефоне;
 *  - через 10 минут без ответа звонок замолкает, остаётся уведомление «Пропущенный будильник».
 */
public class AlarmService extends Service {
    static final String ACTION_START = "app.mimi.clock.RING_START";
    static final String ACTION_DISMISS = "app.mimi.clock.RING_DISMISS";
    static final String ACTION_SNOOZE = "app.mimi.clock.RING_SNOOZE";
    static final String EXTRA_ALARM = "alarm";
    /** Метка для MainActivity: её открыли из-за звонка, показать поверх экрана блокировки */
    static final String EXTRA_RING = "mimi_ring";

    // Настройки канала нельзя поменять после создания, поэтому в id есть версия
    private static final String CHANNEL_RING = "mimi-alarm-ring-v1";
    private static final String CHANNEL_MISSED = "mimi-alarm-missed-v1";
    private static final int NOTIF_RING = 7001;
    private static final int NOTIF_MISSED = 7002;

    private static final long RING_LIMIT_MS = 10 * 60_000L;
    private static final long GENTLE_RAMP_MS = 60_000L;
    private static final long GENTLE_VIBRATION_DELAY_MS = 30_000L;
    private static final float GENTLE_MIN_VOLUME = 0.05f;

    private static final String TAG = "MimiAlarm";

    /** Что звонит прямо сейчас (null, если тишина). Читает MimiAlarmPlugin. */
    static volatile Alarm ringing = null;

    /** Приложение уже было на экране, когда начался звонок: человек сам в нём */
    static volatile boolean appWasOpenAtStart = false;
    /** MainActivity открыли из-за звонка (полноэкранный интент или нажатие на уведомление) */
    static volatile boolean ringIntentSeen = false;
    /** Для последнего закончившегося звонка: приложение вынес на экран сам звонок */
    static volatile boolean lastRingOpenedApp = false;
    /** Чем звонил последний звонок: «alarm» или «timer». Приложение по этому решает, чей экран закрывать. */
    static volatile String lastRingKind = "alarm";

    /** Звонит прямо сейчас, и приложение открыл он сам, а не человек */
    static boolean openedApp() {
        return ringing != null && ringIntentSeen && !appWasOpenAtStart;
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private AudioFocusRequest focusRequest;
    private long startedAt;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();

        if (ACTION_DISMISS.equals(action)) {
            stopRinging(false);
            return START_NOT_STICKY;
        }
        if (ACTION_SNOOZE.equals(action)) {
            Alarm a = ringing;
            // у таймера «отложить» нет: «Ещё раз» делает приложение
            if (a != null && !a.isTimer()) {
                AlarmStore.scheduleSnooze(this, a.id, System.currentTimeMillis() + a.snoozeMinutes * 60_000L);
            }
            stopRinging(false);
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(action)) {
            Alarm a = null;
            try {
                a = Alarm.fromJson(new JSONObject(intent.getStringExtra(EXTRA_ALARM)));
            } catch (Exception e) {
                Log.e(TAG, "звонок без данных будильника", e);
            }
            if (a == null) {
                // сервис запущен как foreground, Android требует показать уведомление, даже если звонить нечего
                createChannels();
                ServiceCompat.startForeground(this, NOTIF_RING, buildRingNotification(Alarm.test()),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                stopRinging(false);
                return START_NOT_STICKY;
            }
            startRinging(a);
        }
        return START_NOT_STICKY;
    }

    /* ---------- звонок ---------- */

    private void startRinging(Alarm a) {
        releaseHardware(); // если уже что-то звонило, начинаем заново
        handler.removeCallbacksAndMessages(null);

        appWasOpenAtStart = MainActivity.isResumed();
        ringIntentSeen = false;
        lastRingOpenedApp = false;
        lastRingKind = a.isTimer() ? "timer" : "alarm";
        ringing = a;
        startedAt = SystemClock.elapsedRealtime();

        createChannels();
        ServiceCompat.startForeground(this, NOTIF_RING, buildRingNotification(a),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mimi:alarm");
            wakeLock.acquire(RING_LIMIT_MS + 30_000L);
        }

        startSound(a);
        if (a.gentle) handler.postDelayed(this::startVibration, GENTLE_VIBRATION_DELAY_MS);
        else startVibration();

        handler.postDelayed(() -> stopRinging(true), RING_LIMIT_MS);
        MimiAlarmPlugin.emitChanged();
    }

    private static final AudioAttributes ALARM_AUDIO = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();

    private void startSound(Alarm a) {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(ALARM_AUDIO)
                        .build();
                am.requestAudioFocus(focusRequest);
            }

            player = new MediaPlayer();
            player.setAudioAttributes(ALARM_AUDIO);
            AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.morning_bell);
            player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            player.setLooping(true);
            float start = a.gentle ? GENTLE_MIN_VOLUME : 1f;
            player.setVolume(start, start);
            player.prepare();
            player.start();

            if (a.gentle) handler.post(volumeRamp);
        } catch (Exception e) {
            // без мелодии остаются вибрация и экран: лучше так, чем тишина
            Log.e(TAG, "не удалось включить мелодию", e);
        }
    }

    /** Плавное пробуждение: громкость растёт минуту, медленно в начале и быстрее к концу */
    private final Runnable volumeRamp = new Runnable() {
        @Override
        public void run() {
            if (player == null) return;
            float f = Math.min(1f, (SystemClock.elapsedRealtime() - startedAt) / (float) GENTLE_RAMP_MS);
            float v = GENTLE_MIN_VOLUME + (1f - GENTLE_MIN_VOLUME) * f * f;
            try {
                player.setVolume(v, v);
            } catch (IllegalStateException e) {
                return;
            }
            if (f < 1f) handler.postDelayed(this, 500);
        }
    };

    @SuppressWarnings("deprecation")
    private void startVibration() {
        if (ringing == null) return;
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = {0, 700, 900};
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), ALARM_AUDIO);
        } else {
            vibrator.vibrate(pattern, 0, ALARM_AUDIO);
        }
    }

    /** Останавливает звук, вибрацию и блокировку сна */
    private void releaseHardware() {
        if (player != null) {
            try {
                player.stop();
            } catch (IllegalStateException ignored) {
            }
            player.release();
            player = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
        if (focusRequest != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) am.abandonAudioFocusRequest(focusRequest);
            focusRequest = null;
        }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }

    private void stopRinging(boolean missed) {
        handler.removeCallbacksAndMessages(null);
        releaseHardware();
        Alarm a = ringing;
        lastRingOpenedApp = openedApp();
        ringing = null;
        ringIntentSeen = false;

        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        if (missed && a != null) postMissed(a);
        MimiAlarmPlugin.emitChanged();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        releaseHardware();
        if (ringing != null) {
            lastRingOpenedApp = openedApp();
            ringing = null;
            ringIntentSeen = false;
            MimiAlarmPlugin.emitChanged();
        }
        super.onDestroy();
    }

    /* ---------- уведомления ---------- */

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel ring = new NotificationChannel(CHANNEL_RING, "Звонок будильника", NotificationManager.IMPORTANCE_HIGH);
        ring.setDescription("Мими звонит, пока ты не проснёшься");
        ring.setSound(null, null); // звук и вибрацию ведёт сам сервис
        ring.enableVibration(false);
        ring.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ring);

        NotificationChannel missed = new NotificationChannel(CHANNEL_MISSED, "Пропущенные будильники", NotificationManager.IMPORTANCE_DEFAULT);
        missed.setDescription("Если будильник прозвенел, а ты не ответила");
        nm.createNotificationChannel(missed);
    }

    private PendingIntent openApp(boolean ring) {
        Intent open = new Intent(this, MainActivity.class)
                .putExtra(EXTRA_RING, ring)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, ring ? 1 : 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent serviceAction(String action, int requestCode) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        return PendingIntent.getService(this, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private String clock(Alarm a) {
        if (AlarmStore.hour12(this)) {
            int h = a.hour % 12 == 0 ? 12 : a.hour % 12;
            return String.format(java.util.Locale.US, "%d:%02d %s", h, a.minute, a.hour < 12 ? "AM" : "PM");
        }
        return String.format(java.util.Locale.US, "%02d:%02d", a.hour, a.minute);
    }

    private Notification buildRingNotification(Alarm a) {
        PendingIntent open = openApp(true);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_RING)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(open)
                .setFullScreenIntent(open, true);
        if (a.isTimer()) {
            // «Ещё раз» есть только на экране приложения: перезапуск таймера ведёт приложение
            return b.setContentTitle("Таймер")
                    .setContentText("Время вышло · " + TimerText.duration(a.timerSeconds))
                    .addAction(0, "Готово", serviceAction(ACTION_DISMISS, 11))
                    .build();
        }
        String title = a.label == null || a.label.isEmpty() ? "Будильник" : a.label;
        return b.setContentTitle(title)
                .setContentText(clock(a) + " · Пора вставать")
                .addAction(0, "Выключить", serviceAction(ACTION_DISMISS, 11))
                .addAction(0, "Отложить на " + a.snoozeMinutes + " мин", serviceAction(ACTION_SNOOZE, 12))
                .build();
    }

    private void postMissed(Alarm a) {
        try {
            NotificationManagerCompat nm = NotificationManagerCompat.from(this);
            if (!nm.areNotificationsEnabled()) return;
            Notification n = new NotificationCompat.Builder(this, CHANNEL_MISSED)
                    .setSmallIcon(R.drawable.ic_stat_alarm)
                    .setContentTitle(a.isTimer() ? "Пропущенный таймер" : "Пропущенный будильник")
                    .setContentText(a.isTimer()
                            ? TimerText.duration(a.timerSeconds)
                            : clock(a) + (a.label == null || a.label.isEmpty() ? "" : " · " + a.label))
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setContentIntent(openApp(false))
                    .setAutoCancel(true)
                    .build();
            nm.notify(NOTIF_MISSED, n);
        } catch (SecurityException e) {
            Log.w(TAG, "нет разрешения на уведомления", e);
        }
    }
}
