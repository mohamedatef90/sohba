package com.mohamedatefdesign.sohba;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** see lib/back.ts: "handled" (something was open), "home", or "go" */
    private static final String ASK_PAGE = "window.sohbaBack ? window.sohbaBack() : 'go'";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // these plugins live in this app module, so they are registered here
        registerPlugin(AdhanPlugin.class);
        registerPlugin(PhonePlugin.class);
        super.onCreate(savedInstanceState);

        // Capacitor leaves the back button to the system, which closes the app
        // from any screen. the page is asked first: an open sheet closes, a
        // screen goes to the one before it, and only home leaves
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() == null ? null : getBridge().getWebView();
                if (web == null) {
                    moveTaskToBack(true);
                    return;
                }
                web.evaluateJavascript(ASK_PAGE, (answer) -> {
                    if ("\"handled\"".equals(answer)) return;
                    if (!"\"home\"".equals(answer) && web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
