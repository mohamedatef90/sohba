package com.mohamedatefdesign.sohba

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONArray

/**
 * The bridge between the web app, which works out the prayer times, and
 * Android, which is the only thing that can ring with the app closed.
 */
@CapacitorPlugin(
    name = "SohbaAdhan",
    permissions = [
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])
    ]
)
class AdhanPlugin : Plugin() {

    private fun ctx(): Context = context

    @PluginMethod
    fun status(call: PluginCall) {
        val ret = JSObject()
        val nm = NotificationManagerCompat.from(ctx())
        ret.put("notifications", nm.areNotificationsEnabled())
        ret.put("exactAlarms", AdhanScheduler.canScheduleExact(ctx()))
        val pm = ctx().getSystemService(Context.POWER_SERVICE) as PowerManager
        ret.put("batteryOptimised", !pm.isIgnoringBatteryOptimizations(ctx().packageName))
        ret.put("scheduled", AdhanStore.load(ctx()).length())
        ret.put("sdk", Build.VERSION.SDK_INT)
        ret.put("brand", Build.MANUFACTURER.lowercase())
        ret.put("model", Build.MODEL)
        call.resolve(ret)
    }

    /** events: [{at, kind, prayer, voice, voiceName, minutes}] */
    @PluginMethod
    fun schedule(call: PluginCall) {
        val events = call.getArray("events") ?: JSArray()
        val now = System.currentTimeMillis()
        val armed = AdhanScheduler.schedule(ctx(), JSONArray(events.toString()), now)
        val ret = JSObject()
        ret.put("armed", armed)
        ret.put("exactAlarms", AdhanScheduler.canScheduleExact(ctx()))
        call.resolve(ret)
    }

    @PluginMethod
    fun cancelAll(call: PluginCall) {
        AdhanScheduler.cancelAll(ctx())
        AdhanStore.clear(ctx())
        call.resolve()
    }

    @PluginMethod
    fun requestNotifications(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val ret = JSObject()
            ret.put("granted", NotificationManagerCompat.from(ctx()).areNotificationsEnabled())
            call.resolve(ret)
            return
        }
        if (getPermissionState("notifications") == com.getcapacitor.PermissionState.GRANTED) {
            val ret = JSObject()
            ret.put("granted", true)
            call.resolve(ret)
            return
        }
        requestPermissionForAlias("notifications", call, "notificationsCallback")
    }

    @PermissionCallback
    private fun notificationsCallback(call: PluginCall) {
        val ret = JSObject()
        ret.put("granted", getPermissionState("notifications") == com.getcapacitor.PermissionState.GRANTED)
        call.resolve(ret)
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val which = call.getString("which") ?: ""
        val activity = activity ?: run { call.reject("no activity"); return }
        try {
            when (which) {
                "notifications" -> {
                    val i = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, ctx().packageName)
                    activity.startActivity(i)
                }
                "exact" -> {
                    val i = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
                        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${ctx().packageName}"))
                    else
                        Intent(Settings.ACTION_SETTINGS)
                    activity.startActivity(i)
                }
                "battery" -> {
                    val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx().packageName}"))
                    activity.startActivity(i)
                }
                "batteryList" -> {
                    activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                }
                "appInfo" -> {
                    activity.startActivity(
                        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx().packageName}"))
                    )
                }
                else -> {
                    // autostart screens are per brand and can be missing: fall back
                    if (!openAutostart(activity)) {
                        activity.startActivity(
                            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx().packageName}"))
                        )
                    }
                }
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject("cannot open $which: ${e.message}")
        }
    }

    private fun openAutostart(activity: android.app.Activity): Boolean {
        val brand = Build.MANUFACTURER.lowercase()
        val candidates = when {
            brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco") -> listOf(
                "com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity"
            )
            brand.contains("oppo") || brand.contains("realme") || brand.contains("oneplus") -> listOf(
                "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
                "com.coloros.safecenter" to "com.coloros.safecenter.startupapp.StartupAppListActivity",
                "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity"
            )
            brand.contains("vivo") || brand.contains("iqoo") -> listOf(
                "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
                "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"
            )
            brand.contains("samsung") -> listOf(
                "com.samsung.android.lool" to "com.samsung.android.sm.ui.battery.BatteryActivity",
                "com.samsung.android.sm" to "com.samsung.android.sm.ui.battery.BatteryActivity"
            )
            brand.contains("infinix") || brand.contains("tecno") || brand.contains("itel") -> listOf(
                "com.transsion.phonemaster" to "com.cyin.himgr.autostart.AutoStartActivity"
            )
            else -> emptyList()
        }
        for ((pkg, cls) in candidates) {
            try {
                activity.startActivity(Intent().setClassName(pkg, cls).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return true
            } catch (e: Exception) {
                // try the next one
            }
        }
        return false
    }

    /** a real adhan in `seconds`, so the device test does not need a prayer time */
    @PluginMethod
    fun test(call: PluginCall) {
        val seconds = call.getInt("seconds") ?: 30
        val voice = call.getString("voice") ?: "afasy"
        val voiceName = call.getString("voiceName") ?: ""
        val at = System.currentTimeMillis() + seconds * 1000L
        // one alarm on top of the real schedule, never instead of it
        val armed = AdhanScheduler.armOnce(ctx(), at, call.getString("prayer") ?: "dhuhr", voice, voiceName)
        val ret = JSObject()
        ret.put("armed", if (armed) 1 else 0)
        ret.put("at", at)
        call.resolve(ret)
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        val i = Intent(ctx(), AdhanService::class.java).setAction(AdhanService.ACTION_STOP)
        ctx().startService(i)
        call.resolve()
    }
}
