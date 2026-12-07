package com.mori.downloader;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

public class DownloadForegroundService extends Service {
    public static final String ACTION_CANCEL = "com.mori.downloader.ACTION_CANCEL_DOWNLOAD";
    public static final String ACTION_RELEASE = "com.mori.downloader.ACTION_RELEASE_DOWNLOAD";
    public static final String EXTRA_OWNER = "owner";
    public static final String OWNER_SHARE = "share";
    private static final String CHANNEL_ID = "mori_download_channel";
    private static final int NOTIFICATION_ID = 1001;
    private PowerManager.WakeLock wakeLock;
    // Main app and each Quick Save job hold the service; it stops when none is left
    private boolean mainActive = false;
    private int shareJobs = 0;

    public static void release(Context ctx, String owner) {
        try {
            Intent i = new Intent(ctx.getApplicationContext(), DownloadForegroundService.class);
            i.setAction(ACTION_RELEASE);
            i.putExtra(EXTRA_OWNER, owner);
            ctx.getApplicationContext().startService(i);
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        try {
            PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (powerManager != null) {
                wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Mori::DownloadWakeLock");
                wakeLock.setReferenceCounted(false);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        boolean isShare = intent != null && OWNER_SHARE.equals(intent.getStringExtra(EXTRA_OWNER));
        if (ACTION_CANCEL.equals(action)) {
            stopDownloadsAndSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_RELEASE.equals(action)) {
            if (isShare) shareJobs = Math.max(0, shareJobs - 1);
            else mainActive = false;
            if (!mainActive && shareJobs == 0 && stopSelfResult(startId)) {
                stopForeground(true);
            }
            return START_NOT_STICKY;
        }
        if (isShare) shareJobs++;
        else mainActive = true;
        if (wakeLock != null) wakeLock.acquire(60 * 60 * 1000L);

        String title = intent != null && intent.hasExtra("title")
                ? intent.getStringExtra("title")
                : getString(R.string.notif_downloader_title);
        int progress = intent != null ? intent.getIntExtra("progress", -1) : -1;
        String detail = intent != null && intent.hasExtra("detail")
                ? intent.getStringExtra("detail")
                : getString(R.string.notif_downloading);
        if (detail == null || detail.isEmpty()) {
            detail = getString(R.string.notif_downloading);
        }

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        Intent cancelIntent = new Intent(this, DownloadForegroundService.class);
        cancelIntent.setAction(ACTION_CANCEL);
        PendingIntent cancelPendingIntent = PendingIntent.getService(this, 1, cancelIntent, pendingFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(detail)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setOngoing(true)
                .setProgress(100, Math.max(0, Math.min(100, progress)), progress < 0)
                .setContentIntent(openPendingIntent)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, getString(android.R.string.cancel), cancelPendingIntent)
                .build();

        try {
            startForeground(NOTIFICATION_ID, notification);
        } catch (Exception e) {
            stopDownloadsAndSelf();
            return START_NOT_STICKY;
        }

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, notification);
        }

        return START_NOT_STICKY;
    }

    private void stopDownloadsAndSelf() {
        MainActivity.triggerCancelFromNotification();
        ShareActivity.cancelActiveDownloads();
        mainActive = false;
        shareJobs = 0;
        stopForeground(true);
        stopSelf();
    }

    // Android 15+ limits dataSync to 6h/day: stop cleanly here (and when startForeground is refused)
    @Override
    public void onTimeout(int startId, int fgsType) {
        stopDownloadsAndSelf();
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {}
            wakeLock = null;
        }
        stopForeground(true);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    getString(R.string.notif_channel_download),
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription(getString(R.string.notif_channel_download_desc));
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
