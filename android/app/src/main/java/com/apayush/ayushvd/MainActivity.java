package com.apayush.ayushvd;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AyushNativeEnginePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
