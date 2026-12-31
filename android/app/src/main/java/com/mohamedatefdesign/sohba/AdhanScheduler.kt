package com.mohamedatefdesign.sohba

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray

/**
 * Arms the adhan with AlarmManager.setExactAndAllowWhileIdle: exact, and it
 * fires in Doze. Not setAlarmClock: the system shows that one as an alarm, with
 * a clock in the status bar and the next prayer as the phone's "next alarm".
 *
 * The stored plan is about a year long, but only the next WINDOW_MS is armed.
 * Every alarm that fires tops the window up, so the adhan goes on without the
 * app being opened; a window of days means one lost alarm does not end it.
 */
object AdhanScheduler {
    const val ACTION_FIRE = "sohba.adhan.FIRE"
    private const val TAG = "SohbaAdhan"
    private const val DAY_MS = 24 * 60 * 60 * 1000L
    private const val WINDOW_MS = 3 * DAY_MS
    /** this close to the end of the plan, ask for the app to be opened */
    private const val LOW_MS = 14 * DAY_MS
    /** codeFor never gives a negative code, so this is only ever the test */
    private const val TEST_CODE = -1

    private fun alarmManager(ctx: Context) = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canScheduleExact(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager(ctx).canScheduleExactAlarms()

    /** one request code per instant, unique for 11 days: far more than the window */
    private fun codeFor(at: Long, kind: String): Int {
        val base = ((at / 1000L) % 1_000_000L).toInt()
        return base * 2 + if (kind == "adhan") 0 else 1
    }

    private fun fireIntent(ctx: Context) = Intent(ctx, AdhanReceiver::class.java).setAction(ACTION_FIRE)

    private fun set(ctx: Context, code: Int, at: Long, fire: Intent, whileIdle: Boolean = true) {
        val op = PendingIntent.getBroadcast(
            ctx, code, fire, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        if (whileIdle) alarmManager(ctx).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op)
        else alarmManager(ctx).setExact(AlarmManager.RTC_WAKEUP, at, op)
    }

    /**
     * Before Android 12 a dozing phone lets an app through once in nine minutes:
     * a reminder closer than that would hold the adhan itself back. There the
     * reminder waits for the phone to wake, and AdhanReceiver drops a late one.
     */
    private fun remindWhileIdle(offset: Int) = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S || offset >= 10

    /** takes back what is still ahead. one that is due now is on its way: leave it */
    private fun disarm(ctx: Context, now: Long) {
        val armed = AdhanStore.armed(ctx)
        for (i in 0 until armed.length()) {
            val e = armed.optJSONArray(i) ?: continue
            if (e.optLong(0) <= now) continue
            PendingIntent.getBroadcast(
                ctx, codeFor(e.optLong(0), e.optString(1)), fireIntent(ctx),
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            )?.let { alarmManager(ctx).cancel(it) }
        }
        AdhanStore.saveArmed(ctx, JSONArray())
    }

    /**
     * Makes the system hold exactly the next days of the stored plan. Safe to
     * call at any time: after a new plan, an alarm, a reboot or a clock change.
     * Returns how many alarms the system accepted.
     */
    @Synchronized
    fun arm(ctx: Context): Int {
        val now = System.currentTimeMillis()
        disarm(ctx, now)
        val plan = AdhanStore.plan(ctx) ?: return 0
        val adhans = plan.optJSONArray("adhans") ?: return 0
        if (!canScheduleExact(ctx)) {
            Log.w(TAG, "exact alarms are not allowed; nothing armed")
            return 0
        }
        val offset = plan.optInt("offset", 0)
        val armed = JSONArray()
        try {
            for (i in 0 until adhans.length()) {
                val e = adhans.optJSONArray(i) ?: continue
                val at = e.optLong(0)
                if (at <= now) continue
                if (at > now + WINDOW_MS) break
                val prayer = e.optString(1)
                val fajr = prayer == "fajr"
                val fire = {
                    fireIntent(ctx)
                        .putExtra("prayer", prayer)
                        .putExtra("voice", plan.optString(if (fajr) "fajr" else "voice"))
                        .putExtra("voiceName", plan.optString(if (fajr) "fajrName" else "voiceName"))
                        .putExtra("minutes", offset)
                }
                set(ctx, codeFor(at, "adhan"), at, fire().putExtra("kind", "adhan"))
                armed.put(JSONArray().put(at).put("adhan"))
                val before = at - offset * 60_000L
                if (offset > 0 && before > now) {
                    set(ctx, codeFor(before, "remind"), before, fire().putExtra("kind", "remind").putExtra("adhanAt", at), remindWhileIdle(offset))
                    armed.put(JSONArray().put(before).put("remind"))
                }
            }
        } catch (ex: SecurityException) {
            Log.w(TAG, "system refused an exact alarm: ${ex.message}")
        }
        AdhanStore.saveArmed(ctx, armed)
        if (lastAt(adhans) - now < LOW_MS && AdhanStore.firstWarning(ctx)) AdhanNotifier.planEnding(ctx)
        return armed.length()
    }

    @Synchronized
    fun cancelAll(ctx: Context) {
        disarm(ctx, System.currentTimeMillis())
        AdhanStore.clearPlan(ctx)
    }

    /** the last adhan the phone knows about, 0 for none */
    fun lastAt(adhans: JSONArray?): Long =
        if (adhans == null || adhans.length() == 0) 0 else adhans.optJSONArray(adhans.length() - 1)?.optLong(0) ?: 0

    /** the in-app test: one alarm beside the real ones, never instead of them */
    fun armTest(ctx: Context, at: Long, prayer: String, voice: String, voiceName: String): Boolean {
        if (!canScheduleExact(ctx)) return false
        return try {
            set(
                ctx, TEST_CODE, at,
                fireIntent(ctx).putExtra("kind", "adhan").putExtra("prayer", prayer)
                    .putExtra("voice", voice).putExtra("voiceName", voiceName)
            )
            true
        } catch (ex: SecurityException) {
            Log.w(TAG, "test alarm refused: ${ex.message}")
            false
        }
    }
}
