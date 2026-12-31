package com.mohamedatefdesign.sohba

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/**
 * What a browser does and the WebView does not: share, save a file, print and
 * fill the screen. Without these the page's own buttons do nothing at all.
 */
@CapacitorPlugin(name = "SohbaPhone")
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
}
