package com.mohamedatefdesign.sohba

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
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
        private const val TAG = "SohbaAdhan"
        private const val MAX_MS = 12 * 60 * 1000L
        /** how long the notification stays when the recording cannot sound */
        private const val SILENT_MS = 60_000L
    }

    // USAGE_ALARM is the route that rings through silent mode
    private val sound = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build()

    private val main = Handler(Looper.getMainLooper())
    private val finish = Runnable { stopSelf() }
    private var player: MediaPlayer? = null
    private var wake: PowerManager.WakeLock? = null
    private var focus: AudioFocusRequest? = null

    private val audio get() = getSystemService(AUDIO_SERVICE) as AudioManager

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null || intent.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }

        AdhanNotifier.createChannels(this)
        val notif = AdhanNotifier.adhanNotification(
            this, intent.getStringExtra("prayer") ?: "", intent.getStringExtra("voiceName") ?: ""
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(AdhanNotifier.ADHAN_NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        } else {
            startForeground(AdhanNotifier.ADHAN_NOTIFICATION_ID, notif)
        }

        release()
        wake = (getSystemService(POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sohba:adhan")
            .apply {
                setReferenceCounted(false)
                acquire(MAX_MS)
            }

        // on a call, or refused the speaker: the notification says it, silently
        if (!takeFocus() || !play(intent.getStringExtra("voice") ?: "afasy")) main.postDelayed(finish, SILENT_MS)
        return START_NOT_STICKY
    }

    private fun takeFocus(): Boolean {
        if (audio.mode != AudioManager.MODE_NORMAL) return false
        val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(sound)
            .setOnAudioFocusChangeListener({ change ->
                // a call or another player takes over: the adhan ends, it does not
                // come back minutes later. a short beep (duck) does not end it
                if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) stopSelf()
            }, main)
            .build()
        if (audio.requestAudioFocus(request) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false
        focus = request
        return true
    }

    private fun play(voice: String): Boolean {
        val path = "public/audio/adhan/$voice.mp3"
        val mp = MediaPlayer()
        return try {
            mp.setAudioAttributes(sound)
            assets.openFd(path).use { mp.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            mp.setOnCompletionListener { stopSelf() }
            mp.setOnErrorListener { _, what, extra ->
                Log.e(TAG, "player error $what/$extra")
                stopSelf()
                true
            }
            mp.prepare()
            mp.start()
            player = mp
            true
        } catch (e: Exception) {
            Log.e(TAG, "cannot play $path: ${e.message}")
            mp.release()
            false
        }
    }

    private fun release() {
        main.removeCallbacks(finish)
        player?.release()
        player = null
        focus?.let { audio.abandonAudioFocusRequest(it) }
        focus = null
        wake?.let { if (it.isHeld) it.release() }
        wake = null
    }

    override fun onDestroy() {
        release()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
