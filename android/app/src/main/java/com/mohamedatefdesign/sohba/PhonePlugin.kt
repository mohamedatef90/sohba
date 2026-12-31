package com.mohamedatefdesign.sohba

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.Settings
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.location.LocationManagerCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.ResolvableApiException
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.LocationSettingsRequest
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.io.File

/**
 * What a browser does and the WebView does not: share, save a file, print,
 * fill the screen, and ask Android for permissions and the location. Without these the page's own buttons do nothing at all.
 */
@CapacitorPlugin(
    name = "SohbaPhone",
    permissions = [
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS]),
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION])
    ]
)
class PhonePlugin : Plugin() {

    /** {text} or {files: [{name, mime, data}]}, data in base64 */
    @PluginMethod
    fun share(call: PluginCall) {
        val text = call.getString("text")
        val files = call.getArray("files")
        val send = Intent(Intent.ACTION_SEND)
        try {
            if (files != null && files.length() > 0) {
                val dir = File(context.cacheDir, "share").apply { deleteRecursively(); mkdirs() }
                val uris = ArrayList<Uri>()
                for (i in 0 until files.length()) {
                    val f = files.getJSONObject(i)
                    // the name only: never a path out of the folder
                    val out = File(dir, File(f.getString("name")).name)
                    out.writeBytes(Base64.decode(f.getString("data"), Base64.DEFAULT))
                    uris.add(FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", out))
                }
                send.type = files.getJSONObject(0).getString("mime")
                if (uris.size == 1) send.putExtra(Intent.EXTRA_STREAM, uris[0])
                else send.setAction(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
                send.clipData = ClipData.newRawUri(null, uris[0]).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } else {
                send.setType("text/plain").putExtra(Intent.EXTRA_TEXT, text ?: "")
            }
            activity.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            call.resolve()
        } catch (e: Exception) {
            call.reject("cannot share: ${e.message}")
        }
    }

    /** {name, mime, data}: the system's own "save as" screen */
    @PluginMethod
    fun save(call: PluginCall) {
        val ask = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime") ?: "application/octet-stream")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name") ?: "sohba")
        try {
            startActivityForResult(call, ask, "saved")
        } catch (e: Exception) {
            call.reject("cannot save: ${e.message}")
        }
    }

    /** saved is true only once the bytes are written */
    @ActivityCallback
    private fun saved(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("saved", false))
            return
        }
        try {
            val bytes = Base64.decode(call.getString("data") ?: "", Base64.DEFAULT)
            context.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
            call.resolve(JSObject().put("saved", true))
        } catch (e: Exception) {
            call.reject("cannot write the file: ${e.message}")
        }
    }

    /** {name, paper: 'A4' | 'A5'}: the page as its print stylesheet draws it */
    @PluginMethod
    fun print(call: PluginCall) {
        val name = call.getString("name") ?: "sohba"
        val size = if (call.getString("paper") == "A5") PrintAttributes.MediaSize.ISO_A5 else PrintAttributes.MediaSize.ISO_A4
        activity.runOnUiThread {
            try {
                (activity.getSystemService(Context.PRINT_SERVICE) as PrintManager).print(
                    name,
                    bridge.webView.createPrintDocumentAdapter(name),
                    PrintAttributes.Builder().setMediaSize(size).build()
                )
                call.resolve()
            } catch (e: Exception) {
                call.reject("cannot print: ${e.message}")
            }
        }
    }

    /** {on}: landscape without the system bars, and back */
    @PluginMethod
    fun fullscreen(call: PluginCall) {
        val on = call.getBoolean("on") ?: false
        activity.runOnUiThread {
            activity.requestedOrientation =
                if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            WindowCompat.getInsetsController(activity.window, activity.window.decorView).apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (on) hide(WindowInsetsCompat.Type.systemBars()) else show(WindowInsetsCompat.Type.systemBars())
            }
            call.resolve()
        }
    }

    private fun has(permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    /** the approximate location is enough: the prayer times and the city need no more */
    private fun mayLocate() = has(Manifest.permission.ACCESS_COARSE_LOCATION)

    /** the first open: Android shows its own two questions, one after the other */
    @PluginMethod
    fun askPermissions(call: PluginCall) {
        val ask = ArrayList<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !has(Manifest.permission.POST_NOTIFICATIONS)) ask.add("notifications")
        if (!mayLocate()) ask.add("location")
        call.data.put("locationAsked", ask.contains("location"))
        if (ask.isEmpty()) asked(call) else requestPermissionForAliases(ask.toTypedArray(), call, "asked")
    }

    @PermissionCallback
    private fun asked(call: PluginCall) {
        call.resolve(
            JSObject()
                .put("notifications", NotificationManagerCompat.from(context).areNotificationsEnabled())
                .put("location", mayLocate())
                .put("locationAsked", call.getBoolean("locationAsked") ?: false)
        )
    }

    /** {state: 'ok', lat, lon}, or why not: 'denied', 'off' (the phone's switch), 'none' */
    @PluginMethod
    fun locate(call: PluginCall) {
        if (mayLocate()) find(call) else requestPermissionForAlias("location", call, "located")
    }

    @PermissionCallback
    private fun located(call: PluginCall) {
        if (mayLocate()) find(call) else miss(call, "denied")
    }

    private fun miss(call: PluginCall, why: String) = call.resolve(JSObject().put("state", why))

    private fun found(call: PluginCall, at: Location) =
        call.resolve(JSObject().put("state", "ok").put("lat", at.latitude).put("lon", at.longitude))

    /** Google's own "turn on location accuracy?" question, answered without leaving the app */
    private lateinit var accuracy: ActivityResultLauncher<IntentSenderRequest>
    private var asking: PluginCall? = null

    override fun load() {
        accuracy = bridge.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
            // yes or no, look with what the phone has now
            asking?.let { search(it) }
            asking = null
        }
    }

    /**
     * With "location accuracy" off a phone has the GPS alone, which finds nothing
     * indoors. Google's service says so, and offers the switch; a phone without
     * that service goes on with Android's own sources.
     */
    private fun find(call: PluginCall) {
        val need = LocationSettingsRequest.Builder()
            .addLocationRequest(LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 1000).build())
            .setAlwaysShow(true)
            .build()
        LocationServices.getSettingsClient(context).checkLocationSettings(need)
            .addOnSuccessListener { search(call) }
            .addOnFailureListener { e ->
                if (e !is ResolvableApiException || asking != null) return@addOnFailureListener search(call)
                asking = call
                try {
                    accuracy.launch(IntentSenderRequest.Builder(e.resolution).build())
                } catch (x: Exception) {
                    asking = null
                    search(call)
                }
            }
    }

    /** every source at once, the first answer wins */
    @SuppressLint("MissingPermission") // mayLocate() was asked first, and a refusal is caught
    private fun search(call: PluginCall) {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        if (!LocationManagerCompat.isLocationEnabled(lm)) return miss(call, "off")
        val main = Handler(Looper.getMainLooper())
        val google = LocationServices.getFusedLocationProviderClient(context)
        main.post {
            val sources = lm.getProviders(true).filter { it != LocationManager.PASSIVE_PROVIDER }
            var last = lm.getProviders(true)
                .mapNotNull { try { lm.getLastKnownLocation(it) } catch (e: SecurityException) { null } }
                .maxByOrNull { it.time }
            fun age() = last?.let { System.currentTimeMillis() - it.time } ?: Long.MAX_VALUE
            if (age() < FRESH) return@post found(call, last!!)

            val stop = CancellationSignal()
            val stopGoogle = CancellationTokenSource()
            val said = ArrayList<String>()
            var done = false
            // Android's sources, and Google's by network and by GPS
            var waiting = sources.size + 2
            fun end(at: Location?) {
                if (done) return
                done = true
                stop.cancel()
                stopGoogle.cancel()
                // nothing new: where he was today is still his city
                val best = at ?: last?.takeIf { age() < TODAY }
                if (best != null) return found(call, best)
                // which sources there were and what each said: a "none" from a phone
                // that is not here cannot be explained without it
                val may = if (has(Manifest.permission.ACCESS_FINE_LOCATION)) "precise" else "approximate"
                call.resolve(JSObject().put("state", "none").put("why", "$may; on: ${sources.joinToString(",")}; ${said.joinToString(", ")}"))
            }
            fun answer(who: String, at: Location?, error: Exception? = null) {
                if (done) return
                if (at == null) said.add("$who ${error?.let { (it as? ApiException)?.statusCode?.toString() ?: it.javaClass.simpleName } ?: "empty"}")
                waiting -= 1
                if (at != null || waiting == 0) end(at)
            }
            main.postDelayed({ end(null) }, WAIT)

            google.lastLocation.addOnSuccessListener { at: Location? ->
                if (at == null || at.time <= (last?.time ?: 0)) return@addOnSuccessListener
                last = at
                if (age() < FRESH) end(at)
            }
            for ((who, how) in listOf("g-net" to Priority.PRIORITY_BALANCED_POWER_ACCURACY, "g-gps" to Priority.PRIORITY_HIGH_ACCURACY)) {
                val ask = CurrentLocationRequest.Builder().setPriority(how).setMaxUpdateAgeMillis(FRESH).setDurationMillis(WAIT).build()
                google.getCurrentLocation(ask, stopGoogle.token)
                    .addOnSuccessListener { at: Location? -> answer(who, at) }
                    .addOnFailureListener { answer(who, null, it) }
            }
            for (source in sources) {
                try {
                    LocationManagerCompat.getCurrentLocation(lm, source, stop, ContextCompat.getMainExecutor(context)) { at: Location? -> answer(source, at) }
                } catch (e: Exception) {
                    // a source can be refused with the approximate permission alone
                    answer(source, null, e)
                }
            }
        }
    }

    /** {which: 'location' | 'app'}: the phone's location switch, or this app's permissions */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        try {
            activity.startActivity(
                if (call.getString("which") == "location") Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
            )
            call.resolve()
        } catch (e: Exception) {
            call.reject("cannot open settings: ${e.message}")
        }
    }

    private companion object {
        const val FRESH = 10 * 60 * 1000L
        const val TODAY = 24 * 60 * 60 * 1000L
        const val WAIT = 40 * 1000L
    }
}
