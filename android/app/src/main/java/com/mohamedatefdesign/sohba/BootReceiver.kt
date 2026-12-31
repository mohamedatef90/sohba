package com.mohamedatefdesign.sohba

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * A reboot drops every alarm, and a clock change moves "now" past or before
 * some of them. The stored instants are still right: arm from them again.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Log.i("SohbaAdhan", "re-arming after ${intent.action}")
        try {
            AdhanScheduler.arm(context)
        } catch (e: Exception) {
            Log.e("SohbaAdhan", "re-arm failed: ${e.message}")
        }
    }
}
