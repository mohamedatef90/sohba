package com.mohamedatefdesign.sohba

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager

object AdhanNotifier {
    const val CH_ADHAN = "adhan"
    const val CH_REMIND = "adhan-reminder"
    const val ADHAN_NOTIFICATION_ID = 4201
    private const val REMINDER_NOTIFICATION_ID = 4202
    private const val PLAN_NOTIFICATION_ID = 4203

    private val PRAYER_NAMES = mapOf(
        "fajr" to "الفجر", "dhuhr" to "الظهر", "asr" to "العصر",
        "maghrib" to "المغرب", "isha" to "العشاء"
    )

    fun prayerName(key: String) = PRAYER_NAMES[key] ?: "الصلاة"

    fun createChannels(ctx: Context) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        // the adhan channel makes no sound of its own: the service plays the
        // recording, which is the whole point
        val adhan = NotificationChannel(CH_ADHAN, "الأذان", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "أذان الصلوات الخمس"
            setSound(null, null)
            enableVibration(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
        }
        val remind = NotificationChannel(CH_REMIND, "تنبيه قبل الأذان", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "تنبيه قبل الأذان بالدقايق اللي تختارها"
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            setSound(uri, attrs)
            enableVibration(true)
        }
        nm.createNotificationChannel(adhan)
        nm.createNotificationChannel(remind)
    }

    private fun openApp(ctx: Context): PendingIntent = PendingIntent.getActivity(
        ctx, 0,
        Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun stopIntent(ctx: Context): PendingIntent = PendingIntent.getService(
        ctx, 1,
        Intent(ctx, AdhanService::class.java).setAction(AdhanService.ACTION_STOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    /** the ongoing notification the foreground service owns while it plays */
    fun adhanNotification(ctx: Context, prayer: String, voiceName: String): Notification {
        val b = Notification.Builder(ctx, CH_ADHAN)
        return b
            .setContentTitle("أذان ${prayerName(prayer)}")
            .setContentText(voiceName)
            .setSmallIcon(R.drawable.ic_stat_adhan)
            .setContentIntent(openApp(ctx))
            .setOngoing(true)
            .setAutoCancel(false)
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(android.R.drawable.ic_media_pause, "إيقاف", stopIntent(ctx))
            .build()
    }

    fun reminder(ctx: Context, prayer: String, minutes: Int, voiceName: String) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val b = Notification.Builder(ctx, CH_REMIND)
        val n = b
            .setContentTitle("أذان ${prayerName(prayer)} بعد ${minutesText(minutes)}")
            .setContentText(voiceName)
            .setSmallIcon(R.drawable.ic_stat_adhan)
            .setContentIntent(openApp(ctx))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setTimeoutAfter(minutes * 60_000L)
            .build()
        // gone by itself once the prayer is in: the adhan's own notification takes over
        nm.notify(REMINDER_NOTIFICATION_ID, n)
    }

    private fun minutesText(n: Int) = when (n) {
        1 -> "دقيقة"
        2 -> "دقيقتين"
        in 3..10 -> "$n دقايق"
        else -> "$n دقيقة"
    }

    /** the year of stored times is nearly over: only the app can work out more */
    fun planEnding(ctx: Context) {
        createChannels(ctx)
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(
            PLAN_NOTIFICATION_ID,
            Notification.Builder(ctx, CH_REMIND)
                .setContentTitle("افتح صُحبة علشان الأذان يكمّل")
                .setContentText("المواعيد المحفوظة على الموبايل قربت تخلص.")
                .setSmallIcon(R.drawable.ic_stat_adhan)
                .setContentIntent(openApp(ctx))
                .setAutoCancel(true)
                .build()
        )
    }
}
