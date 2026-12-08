package com.zoya.virtualcompanion;

import android.graphics.Color;
import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ZoyaAgentPlugin.class);
        super.onCreate(savedInstanceState);

        if (getWindow() != null) {
            int darkBg = Color.parseColor("#0A0C10");
            getWindow().getDecorView().setBackgroundColor(darkBg);
            getWindow().setStatusBarColor(darkBg);
            getWindow().setNavigationBarColor(darkBg);
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false);
                controller.setAppearanceLightNavigationBars(false);
            }
        }
    }
}
