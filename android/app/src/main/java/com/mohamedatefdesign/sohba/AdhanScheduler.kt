package com.mohamedatefdesign.sohba

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray

/**
 * Arms the adhan with AlarmManager.setAlarmClock: the same class of alarm the
 * clock app uses, so it survives Doze and battery saving. Anything weaker can
 * arrive an hour late on Android 12 and later.
 */
object AdhanScheduler {
    const val ACTION_FIRE = "sohba.adhan.FIRE"
    private const val TAG = "SohbaAdhan"

    fun alarmManager(ctx: Context) = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canScheduleExact(ctx: Context): Boolean {
        val am = alarmManager(ctx)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) am.canScheduleExactAlarms() else true
    }

    /** one request code per instant, so cancelling is exact and repeatable */
    private fun codeFor(at: Long, kind: String): Int {
        val base = ((at / 1000L) % 1_000_000L).toInt()
        return base * 2 + if (kind == "adhan") 0 else 1
    }

    private fun pendingIntent(
        ctx: Context,
        at: Long,
        kind: String,
        prayer: String,
        voice: String,
        voiceName: String = "",
        minutes: Int = 0
    ): PendingIntent {
        val intent = Intent(ctx, AdhanReceiver::class.java).apply {
            action = ACTION_FIRE
            putExtra("kind", kind)
            putExtra("prayer", prayer)
            putExtra("voice", voice)
            putExtra("voiceName", voiceName)
            putExtra("minutes", minutes)
            putExtra("at", at)
        }
        return PendingIntent.getBroadcast(
            ctx,
            codeFor(at, kind),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /**
     * Replaces everything that was armed. Returns how many alarms the system
     * accepted, so the app can say so instead of guessing.
     */
    fun schedule(ctx: Context, events: JSONArray, now: Long): Int {
        cancelAll(ctx)
        if (!canScheduleExact(ctx)) {
            Log.w(TAG, "exact alarms are not allowed; nothing armed")
            return 0
        }
        val am = alarmManager(ctx)
        var armed = 0
        for (i in 0 until events.length()) {
            val e = events.optJSONObject(i) ?: continue
            val at = e.optLong("at")
            if (at <= now) continue
            val kind = e.optString("kind", "adhan")
            val prayer = e.optString("prayer", "")
            val voice = e.optString("voice", "afasy")
            val pi = pendingIntent(ctx, at, kind, prayer, voice, e.optString("voiceName", ""), e.optInt("minutes", 0))
            try {
                val show = PendingIntent.getActivity(
                    ctx,
                    codeFor(at, kind),
                    Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), pi)
                armed++
            } catch (ex: SecurityException) {
                Log.w(TAG, "system refused an exact alarm: ${ex.message}")
                break
            }
        }
        AdhanStore.save(ctx, events)
        return armed
    }

    /**
     * A single alarm that is not part of the schedule: the in-app test uses it,
     * and it must not wipe the real adhans the way a full schedule does.
     */
    fun armOnce(ctx: Context, at: Long, prayer: String, voice: String, voiceName: String): Boolean {
        if (at <= System.currentTimeMillis()) return false
        if (!canScheduleExact(ctx)) return false
        val pi = pendingIntent(ctx, at, "adhan", prayer, voice, voiceName, 0)
        return try {
            val show = PendingIntent.getActivity(
                ctx,
                codeFor(at, "adhan"),
                Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager(ctx).setAlarmClock(AlarmManager.AlarmClockInfo(at, show), pi)
            true
        } catch (ex: SecurityException) {
            Log.w(TAG, "test alarm refused: ${ex.message}")
            false
        }
    }

    fun cancelAll(ctx: Context) {
        val am = alarmManager(ctx)
        val all = AdhanStore.load(ctx)
        for (i in 0 until all.length()) {
            val e = all.optJSONObject(i) ?: continue
            am.cancel(pendingIntent(ctx, e.optLong("at"), e.optString("kind", "adhan"), "", ""))
        }
    }

    /** after a reboot or a clock change: the stored instants are still right */
    fun rearm(ctx: Context) {
        val now = System.currentTimeMillis()
        val left = AdhanStore.prune(ctx, now)
        if (left.length() == 0) return
        val am = alarmManager(ctx)
        if (!canScheduleExact(ctx)) return
        for (i in 0 until left.length()) {
            val e = left.optJSONObject(i) ?: continue
            val at = e.optLong("at")
            if (at <= now) continue
            val kind = e.optString("kind", "adhan")
            val pi = pendingIntent(ctx, at, kind, e.optString("prayer", ""), e.optString("voice", "afasy"))
            val show = PendingIntent.getActivity(
                ctx,
                codeFor(at, kind),
                Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            try {
                am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), pi)
            } catch (ex: SecurityException) {
                Log.w(TAG, "rearm refused: ${ex.message}")
                break
            }
        }
    }
}
