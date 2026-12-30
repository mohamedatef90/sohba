package com.mohamedatefdesign.sohba;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // the adhan plugin lives in this app module, so it is registered here
        registerPlugin(AdhanPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
