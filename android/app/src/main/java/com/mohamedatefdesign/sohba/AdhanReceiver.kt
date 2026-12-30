package com.mohamedatefdesign.sohba

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.content.ContextCompat

/** an alarm went off: either the adhan itself or the reminder before it */
class AdhanReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val kind = intent.getStringExtra("kind") ?: "adhan"
        val prayer = intent.getStringExtra("prayer") ?: ""
        val voice = intent.getStringExtra("voice") ?: "afasy"
        val minutes = intent.getIntExtra("minutes", 10)
        val voiceName = intent.getStringExtra("voiceName") ?: ""

        AdhanNotifier.createChannels(context)
        // keep the store honest: what already sounded is not re-armed after a reboot
        AdhanStore.prune(context, System.currentTimeMillis())

        if (kind == "adhan") {
            val svc = Intent(context, AdhanService::class.java).apply {
                action = AdhanService.ACTION_PLAY
                putExtra("prayer", prayer)
                putExtra("voice", voice)
                putExtra("voiceName", voiceName)
            }
            try {
                ContextCompat.startForegroundService(context, svc)
            } catch (e: Exception) {
                Log.e("SohbaAdhan", "cannot start the adhan service: ${e.message}")
            }
        } else {
            AdhanNotifier.reminder(context, prayer, minutes, voiceName)
        }
    }
}
