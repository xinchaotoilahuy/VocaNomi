package com.vocanomi.app;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(VocaUpdatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
