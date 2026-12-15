package dev.goygoy.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.widget.Toast;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Keeps the in-memory Go WhatsApp WebSocket alive while the user switches to
 * WhatsApp to approve the pairing code or waits for background history sync.
 */
public final class LinkService extends Service {
    public static final String ACTION_START = "dev.goygoy.app.LINK_START";
    public static final String ACTION_STOP = "dev.goygoy.app.LINK_STOP";
    public static final String ACTION_COPY_CODE = "dev.goygoy.app.LINK_COPY_CODE";
    public static final String ACTION_DISCONNECT = "dev.goygoy.app.LINK_DISCONNECT";

    private static final String CH_SYNC = "goygoy_link_sync";
    private static final String CH_ALERT = "goygoy_link_alert";
    private static final int NOTIF_ONGOING = 1001;
    private static final int NOTIF_READY = 1002;
    private static final long WAKELOCK_MS = 10 * 60 * 1000L;

    // Notification actions, activity commands and system timeouts must not
    // race one another when replacing or closing the single in-memory session.
    static final ExecutorService commands = Executors.newSingleThreadExecutor();
    private static volatile boolean active;
    private volatile int generation;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final NumberFormat trFmt = NumberFormat.getIntegerInstance(new Locale("tr", "TR"));
    private ScheduledExecutorService poller;
    private PowerManager.WakeLock wakeLock;
    private NotificationManager nm;
    private volatile String currentCode = "";
    private long codeExpiresAt;
    private String lastKey = "";
    private boolean notifiedReady = false;
    private boolean foregroundStarted = false;

    public static boolean isActive() {
        return active;
    }

    public static void start(Context ctx) {
        Intent intent = new Intent(ctx, LinkService.class).setAction(ACTION_START);
        try {
            ContextCompat.startForegroundService(ctx.getApplicationContext(), intent);
        } catch (RuntimeException ignored) {
            // Android 12+ background FGS restriction fallback if called unexpectedly.
        }
    }

    public static void stop(Context ctx) {
        if (!active) return;
        try {
            ctx.getApplicationContext().startService(new Intent(ctx, LinkService.class).setAction(ACTION_STOP));
        } catch (RuntimeException ignored) { }
    }

    @Override public void onCreate() {
        super.onCreate();
        nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        ensureChannels();
    }

    private void ensureChannels() {
        if (nm == null) return;
        NotificationChannel sync = new NotificationChannel(
                CH_SYNC, "WhatsApp senkronizasyonu", NotificationManager.IMPORTANCE_LOW);
        sync.setDescription("Bağlantı ve sohbet geçmişi eşitleme durumu.");
        sync.setShowBadge(false);
        nm.createNotificationChannel(sync);

        NotificationChannel alert = new NotificationChannel(
                CH_ALERT, "Eşleştirme kodu ve bildirimler", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("Eşleştirme ve senkronizasyon durumu.");
        nm.createNotificationChannel(alert);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_COPY_CODE.equals(action)) {
            if (foregroundStarted) copyCodeToClipboard();
            else stopSelfResult(startId);
            return START_NOT_STICKY;
        }
        if (ACTION_DISCONNECT.equals(action)) {
            if (!foregroundStarted) {
                startInForeground(buildSyncNotification("Bağlantı kesiliyor…", "", 0, 0, true, false));
            }
            disconnectAndStop();
            return START_NOT_STICKY;
        }
        if (ACTION_STOP.equals(action)) {
            shutdownCleanly();
            return START_NOT_STICKY;
        }

        generation++;
        currentCode = "";
        active = true;
        notifiedReady = false;
        if (!foregroundStarted) {
            startInForeground(buildSyncNotification(
                    "WhatsApp’a bağlanılıyor…",
                    "Kod hazır olduğunda bildirimden kopyalayabilirsin.",
                    0, 0, true, true));
        }
        holdWakeLock();
        ensurePoller();
        return START_NOT_STICKY;
    }

    private void startInForeground(Notification notification) {
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0;
        ServiceCompat.startForeground(this, NOTIF_ONGOING, notification, type);
        foregroundStarted = true;
    }

    private void ensurePoller() {
        if (poller != null && !poller.isShutdown()) return;
        poller = Executors.newSingleThreadScheduledExecutor();
        poller.scheduleWithFixedDelay(this::pollStatus, 250, 1200, TimeUnit.MILLISECONDS);
    }

    private void pollStatus() {
        if (!active) return;
        int version = generation;
        try {
            byte[] raw = NativeLink.call("{\"action\":\"status\"}".getBytes(StandardCharsets.UTF_8));
            if (raw == null) throw new IllegalStateException();
            JSONObject st = new JSONObject(new String(raw, StandardCharsets.UTF_8));
            mainHandler.post(() -> {
                if (active && version == generation && foregroundStarted) applyStatus(st);
            });
        } catch (Exception | LinkageError unavailable) {
            mainHandler.post(() -> {
                if (active && version == generation) shutdownCleanly();
            });
        }
    }

    private void applyStatus(JSONObject st) {
        String status = st.optString("status", "idle");

        if ("idle".equals(status) || "error".equals(status)) {
            currentCode = "";
            shutdownCleanly();
            return;
        }

        if ("connecting".equals(status)) {
            currentCode = "";
            holdWakeLock();
            updateOngoing("connecting", buildSyncNotification(
                    "WhatsApp’a bağlanılıyor…",
                    "Arka planda bağlantı açık tutuluyor.",
                    0, 0, true, true));
            return;
        }

        if ("qr".equals(status)) {
            String code = st.optString("pairCode", "");
            currentCode = code;
            codeExpiresAt = st.optLong("codeExpiresAt");
            holdWakeLock();
            if (!code.isEmpty()) {
                updateOngoing("qr", buildPairNotification());
            }
            return;
        }

        if ("connected".equals(status)) {
            currentCode = "";
            String syncState = st.optString("syncState", "waiting");
            boolean older = st.optBoolean("fetchingOlder", false);
            int chats = st.optInt("chatCount", 0);
            int msgs = st.optInt("totalSyncedMessages", 0);
            int progress = st.optInt("syncProgress", 0);
            String problem = st.optString("error", "");
            if (!problem.isEmpty() && !older) {
                releaseWakeLock();
                updateOngoing("paused:" + problem, buildSyncNotification(
                        "Bağlantıyı kontrol et", problem, 0, 0, false, true));
                return;
            }

            if (older) {
                holdWakeLock();
                JSONObject hp = st.optJSONObject("historyProgress");
                int cur = hp != null ? hp.optInt("current", 0) : 0;
                int tot = hp != null ? Math.max(1, hp.optInt("total", 1)) : 1;
                String text = trFmt.format(cur) + " / " + trFmt.format(tot) + " sohbet · " + trFmt.format(msgs) + " mesaj";
                updateOngoing("older:" + cur + ":" + tot + ":" + msgs,
                        buildSyncNotification("Eski mesajlar çekiliyor…", text, tot, cur, false, true));
                return;
            }

            if ("complete".equals(syncState)) {
                releaseWakeLock();
                String text = trFmt.format(chats) + " sohbet · " + trFmt.format(msgs) + " mesaj hazır";
                updateOngoing("done:" + chats + ":" + msgs,
                        buildSyncNotification("Sohbetlerini seçebilirsin", text, 0, 0, false, true));
                if (!notifiedReady && !MainActivity.isForeground()) {
                    notifiedReady = true;
                    notifyReadyAlert(chats, msgs);
                }
                return;
            }

            holdWakeLock();
            if ("waiting".equals(syncState)) {
                updateOngoing("waiting", buildSyncNotification(
                        "Sohbet geçmişi bekleniyor…",
                        "Bağlantı kuruldu. WhatsApp’tan ilk paketler alınıyor.",
                        0, 0, true, true));
            } else {
                int pct = Math.max(10, Math.min(95, progress > 0 ? progress : 25));
                String text = trFmt.format(chats) + " sohbet · " + trFmt.format(msgs) + " mesaj eşitleniyor";
                updateOngoing("sync:" + pct + ":" + chats + ":" + msgs,
                        buildSyncNotification("Senkronizasyon devam ediyor…", text, 100, pct, false, true));
            }
        }
    }

    private void updateOngoing(String key, Notification notif) {
        if (key.equals(lastKey) || nm == null) return;
        lastKey = key;
        try { nm.notify(NOTIF_ONGOING, notif); } catch (SecurityException ignored) { }
    }

    private PendingIntent openAppIntent(int reqCode) {
        Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, reqCode, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent serviceActionIntent(String action, int reqCode) {
        Intent i = new Intent(this, LinkService.class).setAction(action);
        return PendingIntent.getService(this, reqCode, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildPairNotification() {
        NotificationCompat.Action copy = new NotificationCompat.Action.Builder(
                0, "Kodu kopyala", serviceActionIntent(ACTION_COPY_CODE, 2))
                .setAuthenticationRequired(true).build();
        return new NotificationCompat.Builder(this, CH_ALERT)
                .setSmallIcon(R.drawable.ic_stat_goygoy)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
                .setColor(0xffb395ff)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setContentTitle("Eşleştirme kodun hazır")
                .setContentText("Kodu kopyalayıp WhatsApp’ta Bağlı cihazlar bölümüne gir.")
                .setContentIntent(openAppIntent(1))
                .addAction(copy)
                .addAction(0, "İptal", serviceActionIntent(ACTION_DISCONNECT, 3))
                .build();
    }

    private Notification buildSyncNotification(String title, String text, int max, int progress, boolean indet, boolean withDisconnect) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_SYNC)
                .setSmallIcon(R.drawable.ic_stat_goygoy)
                .setColor(0xffb395ff)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(openAppIntent(4));
        if (indet || max > 0) {
            b.setProgress(max, progress, indet);
        }
        if (withDisconnect) {
            b.addAction(0, "Bağlantıyı kes", serviceActionIntent(ACTION_DISCONNECT, 5));
        }
        return b.build();
    }

    private void notifyReadyAlert(int chats, int msgs) {
        if (nm == null) return;
        Notification n = new NotificationCompat.Builder(this, CH_ALERT)
                .setSmallIcon(R.drawable.ic_stat_goygoy)
                .setColor(0xffcbff4c)
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentTitle("Sohbet senkronizasyonu tamamlandı!")
                .setContentText(trFmt.format(chats) + " sohbet · " + trFmt.format(msgs) + " mesaj hazır. Sohbetlerini seç.")
                .setContentIntent(openAppIntent(6))
                .build();
        try { nm.notify(NOTIF_READY, n); } catch (SecurityException ignored) { }
    }

    private void copyCodeToClipboard() {
        boolean copied = active && System.currentTimeMillis() < codeExpiresAt
                && PairingClipboard.copy(this, currentCode);
        if (!copied || Build.VERSION.SDK_INT < 33)
            Toast.makeText(this, copied ? "Kod kopyalandı" : "Güncel kodu Goygoy’dan kontrol et.",
                    Toast.LENGTH_SHORT).show();
    }

    private void disconnectAndStop() {
        active = false;
        currentCode = "";
        int version = ++generation;
        commands.execute(() -> {
            disconnectNative();
            mainHandler.post(() -> {
                if (version == generation) shutdownCleanly();
            });
        });
    }

    private static void disconnectNative() {
        try {
            NativeLink.call("{\"action\":\"disconnect\"}".getBytes(StandardCharsets.UTF_8));
        } catch (RuntimeException | LinkageError ignored) { }
    }

    private synchronized void holdWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Goygoy:LinkSync");
                wakeLock.setReferenceCounted(false);
            }
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(WAKELOCK_MS);
        }
    }

    private synchronized void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (RuntimeException ignored) { }
        }
    }

    private void shutdownCleanly() {
        generation++;
        active = false;
        currentCode = "";
        lastKey = "";
        releaseWakeLock();
        if (poller != null) {
            poller.shutdownNow();
            poller = null;
        }
        if (nm != null) {
            nm.cancel(NOTIF_ONGOING);
            nm.cancel(NOTIF_READY);
        }
        if (foregroundStarted) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            foregroundStarted = false;
        }
        stopSelf();
    }

    @Override public void onTimeout(int startId, int fgsType) {
        commands.execute(LinkService::disconnectNative);
        shutdownCleanly();
    }

    @Override public void onTaskRemoved(Intent rootIntent) {
        disconnectAndStop();
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        shutdownCleanly();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }
}
