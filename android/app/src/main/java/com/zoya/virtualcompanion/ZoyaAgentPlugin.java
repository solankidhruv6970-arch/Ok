package com.zoya.virtualcompanion;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ZoyaAgent")
public class ZoyaAgentPlugin extends Plugin {

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        boolean micGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED;

        boolean cameraGranted = ContextCompat.checkSelfPermission(
            ctx,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED;

        boolean accessibilityEnabled = ZoyaAccessibilityService.isServiceEnabled(ctx);
        boolean screenCaptureActive = ZoyaScreenCaptureService.isActive();

        boolean exactAlarmsAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarmsAllowed = am != null && am.canScheduleExactAlarms();
        }

        boolean batteryIgnored = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryIgnored = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject res = new JSObject();
        res.put("isNative", true);
        res.put("micGranted", micGranted);
        res.put("cameraGranted", cameraGranted);
        res.put("accessibilityEnabled", accessibilityEnabled);
        res.put("screenCaptureActive", screenCaptureActive);
        res.put("exactAlarmsAllowed", exactAlarmsAllowed);
        res.put("batteryOptimizationIgnored", batteryIgnored);
        call.resolve(res);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void requestScreenCapture(PluginCall call) {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getContext()
                .getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mpm == null) {
                JSObject res = new JSObject();
                res.put("granted", false);
                call.resolve(res);
                return;
            }
            Intent captureIntent = mpm.createScreenCaptureIntent();
            startActivityForResult(call, captureIntent, "handleScreenCaptureResult");
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("granted", false);
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void handleScreenCaptureResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        JSObject res = new JSObject();
        if (result != null && result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            Intent svcIntent = new Intent(getContext(), ZoyaScreenCaptureService.class);
            svcIntent.setAction(ZoyaScreenCaptureService.ACTION_START);
            svcIntent.putExtra(ZoyaScreenCaptureService.EXTRA_RESULT_CODE, result.getResultCode());
            svcIntent.putExtra(ZoyaScreenCaptureService.EXTRA_DATA, result.getData());
            ContextCompat.startForegroundService(getContext(), svcIntent);
            res.put("granted", true);
        } else {
            res.put("granted", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void stopScreenCapture(PluginCall call) {
        try {
            Intent svcIntent = new Intent(getContext(), ZoyaScreenCaptureService.class);
            svcIntent.setAction(ZoyaScreenCaptureService.ACTION_STOP);
            getContext().startService(svcIntent);
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("stopped", true);
        call.resolve(res);
    }

    @PluginMethod
    public void captureScreenFrame(PluginCall call) {
        ZoyaScreenCaptureService.ScreenFrame frame = ZoyaScreenCaptureService.grabLatestFrame();
        JSObject res = new JSObject();
        if (frame != null && frame.base64 != null) {
            res.put("base64", frame.base64);
            res.put("mimeType", "image/jpeg");
            res.put("width", frame.width);
            res.put("height", frame.height);
        } else {
            res.put("error", "स्क्रीन फ्रेम उपलब्ध नहीं है।");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void tap(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        float x = call.getDouble("x", 0.0).floatValue();
        float y = call.getDouble("y", 0.0).floatValue();
        svc.performTap(x, y, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void swipe(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        float x1 = call.getDouble("x1", 0.0).floatValue();
        float y1 = call.getDouble("y1", 0.0).floatValue();
        float x2 = call.getDouble("x2", 0.0).floatValue();
        float y2 = call.getDouble("y2", 0.0).floatValue();
        long durationMs = call.getInt("durationMs", 300);
        svc.performSwipe(x1, y1, x2, y2, durationMs, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void scroll(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String direction = call.getString("direction", "down");
        svc.performScroll(direction, (ok, error) -> resolveActionResult(call, ok, error));
    }

    @PluginMethod
    public void typeText(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String text = call.getString("text", "");
        boolean ok = svc.performTypeText(text);
        resolveActionResult(call, ok, ok ? null : "टाइप करने के लिए कोई सक्रिय बॉक्स नहीं मिला।");
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        String name = call.getString("name", "");
        String launchedPkg = ZoyaAccessibilityService.openInstalledApp(getContext(), name);
        JSObject res = new JSObject();
        if (launchedPkg != null) {
            res.put("ok", true);
            res.put("packageName", launchedPkg);
        } else {
            res.put("ok", false);
            res.put("error", name + " ऐप फोन में नहीं मिला।");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void globalAction(PluginCall call) {
        ZoyaAccessibilityService svc = ZoyaAccessibilityService.getInstance();
        if (svc == null) {
            resolveActionError(call, "एक्सेसिबिलिटी टच सेवा चालू नहीं है।");
            return;
        }
        String action = call.getString("action", "back");
        boolean ok = svc.performNavigationAction(action);
        resolveActionResult(call, ok, ok ? null : "नेविगेशन एक्शन नहीं चल पाया।");
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(
                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getContext().getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getContext().getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                JSObject res = new JSObject();
                res.put("opened", true);
                call.resolve(res);
            } catch (Exception inner) {
                JSObject res = new JSObject();
                res.put("opened", false);
                call.resolve(res);
            }
        }
    }

    @PluginMethod
    public void scheduleAutomation(PluginCall call) {
        Context ctx = getContext();
        String id = call.getString("id", String.valueOf(System.currentTimeMillis()));
        String title = call.getString("title", "ज़ोया ऑटोमेशन");
        String message = call.getString("message", "");
        String targetApp = call.getString("targetApp", "WhatsApp");
        String phoneOrTarget = call.getString("phoneOrTarget", "");
        long triggerAtMillis = call.getDouble("triggerAtMillis", (double) System.currentTimeMillis()).longValue();

        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            resolveActionError(call, "AlarmManager उपलब्ध नहीं है।");
            return;
        }

        Intent intent = new Intent(ctx, ZoyaAutomationReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("title", title);
        intent.putExtra("message", message);
        intent.putExtra("targetApp", targetApp);
        intent.putExtra("phoneOrTarget", phoneOrTarget);

        PendingIntent pi = PendingIntent.getBroadcast(
            ctx,
            Math.abs(id.hashCode()),
            intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
            resolveActionResult(call, true, null);
        } catch (Exception e) {
            resolveActionError(call, e.getMessage());
        }
    }

    @PluginMethod
    public void cancelAutomation(PluginCall call) {
        Context ctx = getContext();
        String id = call.getString("id", "");
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null && !id.isEmpty()) {
            Intent intent = new Intent(ctx, ZoyaAutomationReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                Math.abs(id.hashCode()),
                intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            );
            am.cancel(pi);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    private void resolveActionResult(PluginCall call, boolean ok, String error) {
        JSObject res = new JSObject();
        res.put("ok", ok);
        if (error != null) {
            res.put("error", error);
        }
        call.resolve(res);
    }

    private void resolveActionError(PluginCall call, String error) {
        resolveActionResult(call, false, error);
    }
}
