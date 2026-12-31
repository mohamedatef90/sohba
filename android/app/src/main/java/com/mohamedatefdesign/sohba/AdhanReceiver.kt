package com.mohamedatefdesign.sohba

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/** an alarm went off: either the adhan itself or the reminder before it */
class AdhanReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val prayer = intent.getStringExtra("prayer") ?: ""
        val voiceName = intent.getStringExtra("voiceName") ?: ""

        AdhanNotifier.createChannels(context)
        if (intent.getStringExtra("kind") == "remind") {
            // held back by a sleeping phone: say the minutes that are really left, or nothing
            val left = (intent.getLongExtra("adhanAt", 0L) - System.currentTimeMillis() + 30_000L) / 60_000L
            if (left > 0) AdhanNotifier.reminder(context, prayer, left.toInt(), voiceName)
        } else {
            val svc = Intent(context, AdhanService::class.java)
                .putExtra("prayer", prayer)
                .putExtra("voice", intent.getStringExtra("voice"))
                .putExtra("voiceName", voiceName)
            try {
                ContextCompat.startForegroundService(context, svc)
            } catch (e: Exception) {
                Log.e("SohbaAdhan", "cannot start the adhan service: ${e.message}")
            }
        }

        // the next days are topped up from the stored plan, app open or not
        try {
            AdhanScheduler.arm(context)
        } catch (e: Exception) {
            Log.e("SohbaAdhan", "top-up failed: ${e.message}")
        }
    }
}
