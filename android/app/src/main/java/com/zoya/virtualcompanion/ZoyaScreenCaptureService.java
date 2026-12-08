package com.zoya.virtualcompanion;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Base64;
import android.util.DisplayMetrics;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

public class ZoyaScreenCaptureService extends Service {
    public static final String ACTION_START = "com.zoya.virtualcompanion.ACTION_START_CAPTURE";
    public static final String ACTION_STOP = "com.zoya.virtualcompanion.ACTION_STOP_CAPTURE";
    public static final String EXTRA_RESULT_CODE = "resultCode";
    public static final String EXTRA_DATA = "data";

    private static final String CHANNEL_ID = "zoya_screen_channel";
    private static final int NOTIFICATION_ID = 7001;

    private static volatile ZoyaScreenCaptureService activeInstance;
    private static volatile boolean captureActive = false;

    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private int captureWidth = 720;
    private int captureHeight = 1280;
    private final Object frameLock = new Object();
    private volatile String lastEncodedFrame = null;

    public static boolean isActive() {
        return captureActive && activeInstance != null;
    }

    public static class ScreenFrame {
        public final String base64;
        public final int width;
        public final int height;

        public ScreenFrame(String base64, int width, int height) {
            this.base64 = base64;
            this.width = width;
            this.height = height;
        }
    }

    public static ScreenFrame grabLatestFrame() {
        ZoyaScreenCaptureService inst = activeInstance;
        if (inst == null || !captureActive) {
            return null;
        }
        return inst.captureCurrentBitmapBase64();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        if (ACTION_STOP.equals(intent.getAction())) {
            cleanupProjection();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_START.equals(intent.getAction())) {
            int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED);
            Intent resultData = getParcelableIntentCompat(intent, EXTRA_DATA);
            if (resultCode != Activity.RESULT_OK || resultData == null) {
                stopSelf();
                return START_NOT_STICKY;
            }

            createNotificationChannel();
            Notification notification = buildNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }

            startProjection(resultCode, resultData);
        }

        return START_NOT_STICKY;
    }

    @SuppressWarnings("deprecation")
    private Intent getParcelableIntentCompat(Intent src, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return src.getParcelableExtra(key, Intent.class);
        }
        return src.getParcelableExtra(key);
    }

    private void startProjection(int resultCode, Intent resultData) {
        cleanupProjection();
        MediaProjectionManager manager =
            (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (manager == null) {
            stopSelf();
            return;
        }

        mediaProjection = manager.getMediaProjection(resultCode, resultData);
        if (mediaProjection == null) {
            stopSelf();
            return;
        }

        mediaProjection.registerCallback(
            new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    cleanupProjection();
                    stopSelf();
                }
            },
            new Handler(Looper.getMainLooper())
        );

        DisplayMetrics metrics = Resources.getSystem().getDisplayMetrics();
        int maxDim = 720;
        float scale = Math.min(1f, (float) maxDim / Math.max(metrics.widthPixels, 1));
        captureWidth = Math.max(360, Math.round(metrics.widthPixels * scale));
        captureHeight = Math.max(480, Math.round(metrics.heightPixels * scale));
        int densityDpi = Math.max(120, metrics.densityDpi);

        imageReader = ImageReader.newInstance(
            captureWidth,
            captureHeight,
            PixelFormat.RGBA_8888,
            2
        );

        virtualDisplay = mediaProjection.createVirtualDisplay(
            "ZoyaScreenVision",
            captureWidth,
            captureHeight,
            densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader.getSurface(),
            null,
            null
        );

        activeInstance = this;
        captureActive = true;
    }

    private ScreenFrame captureCurrentBitmapBase64() {
        synchronized (frameLock) {
            if (imageReader == null) {
                return null;
            }
            Image image = null;
            try {
                image = imageReader.acquireLatestImage();
                if (image == null) {
                    if (lastEncodedFrame != null) {
                        return new ScreenFrame(lastEncodedFrame, captureWidth, captureHeight);
                    }
                    return null;
                }

                Image.Plane[] planes = image.getPlanes();
                if (planes == null || planes.length == 0) {
                    return null;
                }
                ByteBuffer buffer = planes[0].getBuffer();
                int pixelStride = planes[0].getPixelStride();
                int rowStride = planes[0].getRowStride();
                int rowPadding = rowStride - pixelStride * captureWidth;

                Bitmap fullBitmap = Bitmap.createBitmap(
                    captureWidth + rowPadding / Math.max(pixelStride, 1),
                    captureHeight,
                    Bitmap.Config.ARGB_8888
                );
                fullBitmap.copyPixelsFromBuffer(buffer);
                Bitmap cropped = Bitmap.createBitmap(fullBitmap, 0, 0, captureWidth, captureHeight);
                if (cropped != fullBitmap) {
                    fullBitmap.recycle();
                }

                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                cropped.compress(Bitmap.CompressFormat.JPEG, 65, baos);
                cropped.recycle();

                String encoded = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                lastEncodedFrame = encoded;
                return new ScreenFrame(encoded, captureWidth, captureHeight);
            } catch (Exception ignored) {
                if (lastEncodedFrame != null) {
                    return new ScreenFrame(lastEncodedFrame, captureWidth, captureHeight);
                }
                return null;
            } finally {
                if (image != null) {
                    try {
                        image.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
    }

    private void cleanupProjection() {
        captureActive = false;
        activeInstance = null;
        lastEncodedFrame = null;

        synchronized (frameLock) {
            if (virtualDisplay != null) {
                try {
                    virtualDisplay.release();
                } catch (Exception ignored) {
                }
                virtualDisplay = null;
            }
            if (imageReader != null) {
                try {
                    imageReader.close();
                } catch (Exception ignored) {
                }
                imageReader = null;
            }
            if (mediaProjection != null) {
                try {
                    mediaProjection.stop();
                } catch (Exception ignored) {
                }
                mediaProjection = null;
            }
        }
    }

    @Override
    public void onDestroy() {
        cleanupProjection();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        super.onDestroy();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "ज़ोया स्क्रीन देखना",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("स्क्रीन शेयरिंग सक्रिय होने पर दिखता है");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private Notification buildNotification() {
        Intent launchIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        Notification.Builder builder =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        return builder
            .setContentTitle("ZOYA स्क्रीन देख रही है")
            .setContentText("बंद करने के लिए ऐप में Permissions खोलें")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build();
    }
}
