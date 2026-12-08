package com.zoya.virtualcompanion;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.text.TextUtils;

import java.net.URLEncoder;

public class ZoyaAutomationService extends Service {
    private static final String CHANNEL_ID = "zoya_automation_channel";
    private static final int FG_NOTIFICATION_ID = 8001;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();
        Notification fg = buildNotification(
            "ज़ोया ऑटोमेशन सक्रिय",
            "निर्धारित काम चलाया जा रहा है",
            new Intent(this, MainActivity.class)
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(FG_NOTIFICATION_ID, fg, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(FG_NOTIFICATION_ID, fg);
        }

        if (intent != null) {
            String title = intent.getStringExtra("title");
            String message = intent.getStringExtra("message");
            String targetApp = intent.getStringExtra("targetApp");
            String phoneOrTarget = intent.getStringExtra("phoneOrTarget");

            Intent actionIntent = buildTargetActionIntent(targetApp, phoneOrTarget, message);
            String notifTitle = TextUtils.isEmpty(title) ? "ज़ोया ऑटोमेशन रिमाइंडर" : title;
            String notifBody = TextUtils.isEmpty(message) ? "निर्धारित समय हो गया है" : message;

            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.notify((int) (System.currentTimeMillis() % 100000), buildNotification(notifTitle, notifBody, actionIntent));
            }

            if (!TextUtils.isEmpty(targetApp) && ZoyaAccessibilityService.getInstance() != null) {
                try {
                    actionIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(actionIntent);
                } catch (Exception ignored) {
                }
            }
        }

        stopSelf();
        return START_NOT_STICKY;
    }

    private Intent buildTargetActionIntent(String targetApp, String phone, String message) {
        if ("WhatsApp".equalsIgnoreCase(targetApp) && !TextUtils.isEmpty(phone)) {
            try {
                String digits = phone.replaceAll("\\D", "");
                if (digits.length() == 10) {
                    digits = "91" + digits;
                }
                String encoded = URLEncoder.encode(message == null ? "" : message, "UTF-8");
                return new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://wa.me/" + digits + "?text=" + encoded)
                );
            } catch (Exception ignored) {
            }
        }
        return new Intent(this, MainActivity.class);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "ज़ोया ऑटोमेशन और रिमाइंडर",
                NotificationManager.IMPORTANCE_HIGH
            );
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private Notification buildNotification(String title, String body, Intent tapIntent) {
        PendingIntent pi = PendingIntent.getActivity(
            this,
            (int) (System.currentTimeMillis() & 0xffff),
            tapIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        Notification.Builder builder =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        return builder
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build();
    }
}
