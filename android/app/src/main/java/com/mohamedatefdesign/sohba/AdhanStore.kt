package com.mohamedatefdesign.sohba

import android.content.Context
import org.json.JSONArray

/**
 * The alarms the web app worked out, kept on the device.
 *
 * The times are absolute instants, so nothing here needs to know the prayer
 * maths or the timezone: re-arming them after a reboot gives the same moment.
 */
object AdhanStore {
    private const val PREFS = "sohba_adhan"
    private const val KEY = "events"

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun save(ctx: Context, events: JSONArray) {
        prefs(ctx).edit().putString(KEY, events.toString()).apply()
    }

    fun load(ctx: Context): JSONArray {
        val raw = prefs(ctx).getString(KEY, null) ?: return JSONArray()
        return try {
            JSONArray(raw)
        } catch (e: Exception) {
            JSONArray()
        }
    }

    /** drops what has already sounded, and returns what is left */
    fun prune(ctx: Context, now: Long): JSONArray {
        val all = load(ctx)
        val keep = JSONArray()
        for (i in 0 until all.length()) {
            val e = all.optJSONObject(i) ?: continue
            if (e.optLong("at") > now - 60_000L) keep.put(e)
        }
        save(ctx, keep)
        return keep
    }

    fun clear(ctx: Context) {
        prefs(ctx).edit().remove(KEY).apply()
    }
}
