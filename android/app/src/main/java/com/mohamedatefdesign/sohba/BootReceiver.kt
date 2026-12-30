package com.mohamedatefdesign.sohba

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * The stored alarms are absolute instants, so a reboot or a clock change only
 * needs them armed again; the times themselves do not change.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Log.i("SohbaAdhan", "re-arming after ${intent.action}")
        try {
            AdhanScheduler.rearm(context)
        } catch (e: Exception) {
            Log.e("SohbaAdhan", "re-arm failed: ${e.message}")
        }
    }
}
