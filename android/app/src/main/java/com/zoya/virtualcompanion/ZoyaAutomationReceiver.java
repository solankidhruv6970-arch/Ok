package com.zoya.virtualcompanion;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class ZoyaAutomationReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        Intent serviceIntent = new Intent(context, ZoyaAutomationService.class);
        serviceIntent.putExtra("id", intent.getStringExtra("id"));
        serviceIntent.putExtra("title", intent.getStringExtra("title"));
        serviceIntent.putExtra("message", intent.getStringExtra("message"));
        serviceIntent.putExtra("targetApp", intent.getStringExtra("targetApp"));
        serviceIntent.putExtra("phoneOrTarget", intent.getStringExtra("phoneOrTarget"));

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception ignored) {
        }
    }
}
