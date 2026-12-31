package com.mohamedatefdesign.sohba

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * The prayer times the web app worked out, kept on the device: about a year of
 * them, as absolute instants, so nothing here needs the prayer maths or the
 * timezone. Only the next few days are ever armed (see AdhanScheduler).
 *
 * Device-protected storage: a phone that restarts at night can still sound fajr
 * before anyone unlocks it. It holds prayer times and a voice, nothing private.
 */
object AdhanStore {
    private const val PREFS = "sohba_adhan"
    private const val PLAN = "plan"
    private const val ARMED = "armed"
    private const val WARNED = "warned"

    private fun prefs(ctx: Context) =
        ctx.createDeviceProtectedStorageContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** {adhans: [[at, prayer]], offset, voice, voiceName, fajr, fajrName} */
    fun savePlan(ctx: Context, plan: JSONObject) {
        prefs(ctx).edit().putString(PLAN, plan.toString()).remove(WARNED).apply()
    }

    fun plan(ctx: Context): JSONObject? = try {
        prefs(ctx).getString(PLAN, null)?.let { JSONObject(it) }
    } catch (e: Exception) {
        null
    }

    fun clearPlan(ctx: Context) = prefs(ctx).edit().remove(PLAN).remove(WARNED).apply()

    /** what the system is holding now: [[at, kind]] */
    fun saveArmed(ctx: Context, armed: JSONArray) =
        prefs(ctx).edit().putString(ARMED, armed.toString()).apply()

    fun armed(ctx: Context): JSONArray = try {
        JSONArray(prefs(ctx).getString(ARMED, null) ?: "[]")
    } catch (e: Exception) {
        JSONArray()
    }

    /** true once for each plan */
    fun firstWarning(ctx: Context): Boolean {
        val p = prefs(ctx)
        if (p.getBoolean(WARNED, false)) return false
        p.edit().putBoolean(WARNED, true).apply()
        return true
    }
}
