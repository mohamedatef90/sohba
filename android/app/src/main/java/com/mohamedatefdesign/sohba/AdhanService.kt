package com.mohamedatefdesign.sohba

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/**
 * Plays the adhan recording with the app closed.
 *
 * It runs as a foreground service of type mediaPlayback: Android 14 refuses any
 * other type here, and the ongoing notification is what lets the user stop it.
 */
class AdhanService : Service() {
    companion object {
        const val ACTION_STOP = "sohba.adhan.STOP"
        const val ACTION_PLAY = "sohba.adhan.PLAY"
        private const val TAG = "SohbaAdhan"
        private const val MAX_MS = 12 * 60 * 1000
    }

    private var player: MediaPlayer? = null
    private var wake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopEverything()
            return START_NOT_STICKY
        }

        val prayer = intent?.getStringExtra("prayer") ?: ""
        val voice = intent?.getStringExtra("voice") ?: "afasy"
        val voiceName = intent?.getStringExtra("voiceName") ?: ""

        AdhanNotifier.createChannels(this)
        val notif = AdhanNotifier.adhanNotification(this, prayer, voiceName)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                AdhanNotifier.ADHAN_NOTIFICATION_ID,
                notif,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
        } else {
            startForeground(AdhanNotifier.ADHAN_NOTIFICATION_ID, notif)
        }

        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sohba:adhan").apply {
            setReferenceCounted(false)
            acquire(MAX_MS.toLong())
        }

        play(voice)
        return START_NOT_STICKY
    }

    private fun play(voice: String) {
        stopPlayer()
        val path = "public/audio/adhan/$voice.mp3"
        try {
            val fd = assets.openFd(path)
            val mp = MediaPlayer()
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    // USAGE_ALARM is the route that rings through silent mode
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            mp.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
            mp.setOnCompletionListener { stopEverything() }
            mp.setOnErrorListener { _, what, extra ->
                Log.e(TAG, "player error $what/$extra")
                stopEverything()
                true
            }
            mp.prepare()
            mp.start()
            player = mp
            fd.close()
        } catch (e: Exception) {
            Log.e(TAG, "cannot play $path: ${e.message}")
            // the notification stays up so the user still knows the prayer came in
            android.os.Handler(mainLooper).postDelayed({ stopEverything() }, 60_000L)
        }
    }

    private fun stopPlayer() {
        try {
            player?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (e: Exception) {
            // already gone
        }
        player = null
    }

    private fun stopEverything() {
        stopPlayer()
        try {
            wake?.let { if (it.isHeld) it.release() }
        } catch (e: Exception) {
            // nothing held
        }
        wake = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION") stopForeground(true)
        }
        stopSelf()
    }

    override fun onDestroy() {
        stopPlayer()
        try {
            wake?.let { if (it.isHeld) it.release() }
        } catch (e: Exception) {
            // nothing held
        }
        super.onDestroy()
    }
}
