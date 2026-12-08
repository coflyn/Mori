package com.mori.downloader;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import java.util.concurrent.atomic.AtomicInteger;

/** "Download complete / failed" notifications shared by the app and Quick Save. */
final class MoriNotifications {
    private static final String CHANNEL_ID = "mori_download_complete";
    private static final String OLD_SHARE_CHANNEL_ID = "mori_download";
    private static final AtomicInteger NEXT_ID = new AtomicInteger(4000);

    private MoriNotifications() {}

    private static NotificationManager manager(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, ctx.getString(R.string.notif_channel_complete), NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription(ctx.getString(R.string.notif_channel_complete_desc));
            nm.createNotificationChannel(ch);
            nm.deleteNotificationChannel(OLD_SHARE_CHANNEL_ID);
        }
        return nm;
    }

    static void showComplete(Context ctx, String text, PendingIntent contentIntent) {
        show(ctx, android.R.drawable.stat_sys_download_done, ctx.getString(R.string.notif_complete), text, contentIntent);
    }

    static void showFailed(Context ctx, String text, PendingIntent contentIntent) {
        show(ctx, android.R.drawable.stat_notify_error, ctx.getString(R.string.notif_failed), text, contentIntent);
    }

    private static void show(Context ctx, int icon, String title, String text, PendingIntent contentIntent) {
        try {
            NotificationManager nm = manager(ctx);
            if (nm == null) return;
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                    .setSmallIcon(icon)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setAutoCancel(true);
            if (contentIntent != null) b.setContentIntent(contentIntent);
            nm.notify(NEXT_ID.getAndIncrement(), b.build());
        } catch (Exception ignored) {}
    }
}
