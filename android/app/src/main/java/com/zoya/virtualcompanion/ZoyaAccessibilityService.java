package com.zoya.virtualcompanion;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Resources;
import android.graphics.Path;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class ZoyaAccessibilityService extends AccessibilityService {
    private static volatile ZoyaAccessibilityService instance;
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    public interface ActionCallback {
        void onComplete(boolean ok, String error);
    }

    public static ZoyaAccessibilityService getInstance() {
        return instance;
    }

    public static boolean isServiceEnabled(Context context) {
        if (instance != null) {
            return true;
        }
        try {
            int enabled = Settings.Secure.getInt(
                context.getContentResolver(),
                Settings.Secure.ACCESSIBILITY_ENABLED,
                0
            );
            if (enabled != 1) {
                return false;
            }
            String settingValue = Settings.Secure.getString(
                context.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(settingValue)) {
                return false;
            }
            String expectedFlat = context.getPackageName() + "/" + ZoyaAccessibilityService.class.getName();
            String expectedShort = context.getPackageName() + "/." + ZoyaAccessibilityService.class.getSimpleName();
            for (String service : settingValue.split(":")) {
                if (service.equalsIgnoreCase(expectedFlat) || service.equalsIgnoreCase(expectedShort)) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // Event stream kept lightweight; active control runs on voice demand.
    }

    @Override
    public void onInterrupt() {
        // Required override
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }

    private float clampX(float rawX) {
        DisplayMetrics dm = Resources.getSystem().getDisplayMetrics();
        float x = (rawX > 0f && rawX <= 1.0f) ? rawX * dm.widthPixels : rawX;
        return Math.max(1f, Math.min(dm.widthPixels - 2f, x));
    }

    private float clampY(float rawY) {
        DisplayMetrics dm = Resources.getSystem().getDisplayMetrics();
        float y = (rawY > 0f && rawY <= 1.0f) ? rawY * dm.heightPixels : rawY;
        return Math.max(1f, Math.min(dm.heightPixels - 2f, y));
    }

    public void performTap(float rawX, float rawY, ActionCallback callback) {
        float x = clampX(rawX);
        float y = clampY(rawY);
        Path path = new Path();
        path.moveTo(x, y);

        GestureDescription.Builder builder = new GestureDescription.Builder();
        builder.addStroke(new GestureDescription.StrokeDescription(path, 0, 60));

        dispatchGestureOnMain(builder.build(), callback);
    }

    public void performSwipe(
        float rawX1,
        float rawY1,
        float rawX2,
        float rawY2,
        long durationMs,
        ActionCallback callback
    ) {
        float x1 = clampX(rawX1);
        float y1 = clampY(rawY1);
        float x2 = clampX(rawX2);
        float y2 = clampY(rawY2);
        long safeDuration = Math.max(80L, Math.min(2000L, durationMs));

        Path path = new Path();
        path.moveTo(x1, y1);
        path.lineTo(x2, y2);

        GestureDescription.Builder builder = new GestureDescription.Builder();
        builder.addStroke(new GestureDescription.StrokeDescription(path, 0, safeDuration));

        dispatchGestureOnMain(builder.build(), callback);
    }

    public void performScroll(String direction, ActionCallback callback) {
        DisplayMetrics dm = Resources.getSystem().getDisplayMetrics();
        float w = dm.widthPixels;
        float h = dm.heightPixels;
        String dir = direction == null ? "down" : direction.trim().toLowerCase(Locale.ROOT);

        float x1 = w * 0.5f;
        float y1 = h * 0.7f;
        float x2 = w * 0.5f;
        float y2 = h * 0.28f;

        if ("up".equals(dir)) {
            y1 = h * 0.28f;
            y2 = h * 0.72f;
        } else if ("left".equals(dir)) {
            x1 = w * 0.2f;
            x2 = w * 0.8f;
            y1 = h * 0.5f;
            y2 = h * 0.5f;
        } else if ("right".equals(dir)) {
            x1 = w * 0.8f;
            x2 = w * 0.2f;
            y1 = h * 0.5f;
            y2 = h * 0.5f;
        }

        performSwipe(x1, y1, x2, y2, 320L, callback);
    }

    private void dispatchGestureOnMain(GestureDescription gesture, ActionCallback callback) {
        mainHandler.post(() -> {
            try {
                boolean dispatched = dispatchGesture(
                    gesture,
                    new GestureResultCallback() {
                        @Override
                        public void onCompleted(GestureDescription gestureDescription) {
                            callback.onComplete(true, null);
                        }

                        @Override
                        public void onCancelled(GestureDescription gestureDescription) {
                            callback.onComplete(false, "जेस्चर बीच में रुक गया।");
                        }
                    },
                    null
                );
                if (!dispatched) {
                    callback.onComplete(false, "सिस्टम ने टच जेस्चर स्वीकार नहीं किया।");
                }
            } catch (Exception e) {
                callback.onComplete(false, e.getMessage());
            }
        });
    }

    public boolean performTypeText(String text) {
        if (text == null) {
            return false;
        }
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return false;
        }
        AccessibilityNodeInfo target = findFocusedEditableNode(root);
        if (target == null) {
            target = findFirstEditableNode(root);
        }
        if (target == null) {
            return false;
        }
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        return target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
    }

    private AccessibilityNodeInfo findFocusedEditableNode(AccessibilityNodeInfo root) {
        AccessibilityNodeInfo focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (focused != null && focused.isEditable()) {
            return focused;
        }
        return null;
    }

    private AccessibilityNodeInfo findFirstEditableNode(AccessibilityNodeInfo node) {
        if (node == null) {
            return null;
        }
        if (node.isEditable() && node.isVisibleToUser()) {
            return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo child = node.getChild(i);
            AccessibilityNodeInfo found = findFirstEditableNode(child);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    public boolean performNavigationAction(String action) {
        if (action == null) {
            return false;
        }
        String norm = action.trim().toLowerCase(Locale.ROOT);
        if ("back".equals(norm)) {
            return performGlobalAction(GLOBAL_ACTION_BACK);
        }
        if ("home".equals(norm)) {
            return performGlobalAction(GLOBAL_ACTION_HOME);
        }
        if ("recents".equals(norm)) {
            return performGlobalAction(GLOBAL_ACTION_RECENTS);
        }
        return false;
    }

    public static String openInstalledApp(Context context, String rawName) {
        if (context == null || TextUtils.isEmpty(rawName)) {
            return null;
        }
        String query = rawName.trim().toLowerCase(Locale.ROOT);
        PackageManager pm = context.getPackageManager();

        Map<String, String> knownPackages = new HashMap<>();
        knownPackages.put("whatsapp", "com.whatsapp");
        knownPackages.put("youtube", "com.google.android.youtube");
        knownPackages.put("instagram", "com.instagram.android");
        knownPackages.put("insta", "com.instagram.android");
        knownPackages.put("chrome", "com.android.chrome");
        knownPackages.put("spotify", "com.spotify.music");
        knownPackages.put("maps", "com.google.android.apps.maps");
        knownPackages.put("google maps", "com.google.android.apps.maps");
        knownPackages.put("gmail", "com.google.android.gm");
        knownPackages.put("settings", "com.android.settings");

        String directPkg = knownPackages.get(query);
        if (directPkg != null) {
            Intent directIntent = pm.getLaunchIntentForPackage(directPkg);
            if (directIntent != null) {
                directIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(directIntent);
                return directPkg;
            }
        }

        Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
        mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> apps;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            apps = pm.queryIntentActivities(mainIntent, PackageManager.ResolveInfoFlags.of(0));
        } else {
            apps = pm.queryIntentActivities(mainIntent, 0);
        }

        String matchedPackage = null;
        for (ResolveInfo info : apps) {
            if (info.activityInfo == null) continue;
            CharSequence labelSeq = info.loadLabel(pm);
            String label = labelSeq != null ? labelSeq.toString().toLowerCase(Locale.ROOT) : "";
            String pkg = info.activityInfo.packageName.toLowerCase(Locale.ROOT);
            if (label.equals(query) || pkg.equals(query)) {
                matchedPackage = info.activityInfo.packageName;
                break;
            }
            if (matchedPackage == null && (label.contains(query) || pkg.contains(query))) {
                matchedPackage = info.activityInfo.packageName;
            }
        }

        if (matchedPackage != null) {
            Intent launchIntent = pm.getLaunchIntentForPackage(matchedPackage);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(launchIntent);
                return matchedPackage;
            }
        }
        return null;
    }
}
