package com.adriaan.handtracker

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Base64
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import kotlin.concurrent.thread

/** Hosts the bundled screens (src/main/assets) and gives them the phone's storage and reminders. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var picking: ValueCallback<Array<Uri>>? = null
    @Volatile private var insets = "[0,0,false]"
    private val pending get() = File(cacheDir, "export.tmp")

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = true
        web.addJavascriptInterface(Bridge(), "Native")
        web.webViewClient = object : WebViewClient() {
            // Only the bundled page runs here.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, done: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                picking?.onReceiveValue(null)
                picking = done
                val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                if (!launch(pick, PICK)) { picking = null; done.onReceiveValue(null) }
                return true
            }
        }
        val root = FrameLayout(this)
        root.setBackgroundColor(getColor(R.color.ground))
        root.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        if (Build.VERSION.SDK_INT >= 30) {
            // Draw behind the system bars; the page leaves room for them.
            window.setDecorFitsSystemWindows(false)
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = Color.TRANSPARENT
            window.isNavigationBarContrastEnforced = false
            root.setOnApplyWindowInsetsListener { v, all ->
                val bars = all.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                val keyboard = all.getInsets(WindowInsets.Type.ime()).bottom
                v.setPadding(bars.left, 0, bars.right, keyboard)
                val d = resources.displayMetrics.density
                insets = "[${(bars.top / d).toInt()},${if (keyboard > 0) 0 else (bars.bottom / d).toInt()},${keyboard > 0}]"
                js("window.onInsets && onInsets(...$insets)")
                WindowInsets.CONSUMED
            }
            barIcons()
        } else root.fitsSystemWindows = true
        setContentView(root)
        web.loadUrl("file:///android_asset/index.html")
        live = this
        Reminders.schedule(this)
        QuickLog.refresh(this)
    }

    /** Dark icons on the light navigation bar, light ones at night. The status bar always sits on green. */
    private fun barIcons() {
        if (Build.VERSION.SDK_INT < 30) return
        val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        val nav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.decorView.windowInsetsController?.setSystemBarsAppearance(if (night) 0 else nav, nav or WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS)
    }

    override fun onConfigurationChanged(config: Configuration) {
        super.onConfigurationChanged(config)
        barIcons()
    }

    override fun onResume() {
        super.onResume()
        js("window.onStatus && onStatus()")
    }

    override fun onDestroy() {
        if (live === this) live = null
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("window.goBack ? goBack() : false") { if (it != "true") finish() }
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    private fun launch(intent: Intent, code: Int): Boolean =
        try { startActivityForResult(intent, code); true } catch (_: ActivityNotFoundException) { false }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        val uri = data?.data?.takeIf { result == RESULT_OK }
        when (code) {
            PICK -> { picking?.onReceiveValue(uri?.let { arrayOf(it) }); picking = null }
            SAVE -> thread {
                val ok = uri != null && try {
                    contentResolver.openOutputStream(uri, "wt")!!.use { out -> pending.inputStream().use { it.copyTo(out) } }
                    true
                } catch (_: Exception) { false }
                pending.delete()
                runOnUiThread { if (!isDestroyed) js("onFileSaved($ok)") }
            }
        }
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        val denied = results.firstOrNull() == PackageManager.PERMISSION_DENIED
        // Android stops asking after two refusals; only its settings page works then.
        if (denied && Build.VERSION.SDK_INT >= 33 && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) openNoteSettings()
        QuickLog.refresh(this)
        js("onStatus()")
    }

    private fun openNoteSettings() =
        startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))

    /** Called from the page's script, off the main thread. */
    @Suppress("unused")
    inner class Bridge {
        private val store = Store(this@MainActivity)

        @JavascriptInterface fun insets(): String = this@MainActivity.insets

        @JavascriptInterface fun loadAll(): String = store.loadAll()

        @JavascriptInterface fun save(date: String, json: String, expect: String): String =
            store.save(date, json, expect).also { if (it.isEmpty() && date == LocalDate.now().toString()) redraw() }

        @JavascriptInterface fun remove(date: String) { store.remove(date); redraw() }

        @JavascriptInterface fun saveSettings(json: String) {
            store.saveSettings(json)
            Reminders.schedule(this@MainActivity)
            redraw()
        }

        @JavascriptInterface fun status(): String = JSONObject()
            .put("notify", getSystemService(NotificationManager::class.java).areNotificationsEnabled())
            .put("exact", Reminders.canBeExact(this@MainActivity)).toString()

        @JavascriptInterface fun askNotify() = runOnUiThread {
            if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 0) else openNoteSettings()
        }

        @JavascriptInterface fun askExact() = runOnUiThread {
            if (Build.VERSION.SDK_INT >= 31) launch(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName")), OTHER)
        }

        @JavascriptInterface fun test() = QuickLog.remind(this@MainActivity)

        @JavascriptInterface fun sound() = runOnUiThread { openNoteSettings() }

        @JavascriptInterface fun addWidget(): Boolean {
            val wm = getSystemService(AppWidgetManager::class.java)
            return wm.isRequestPinAppWidgetSupported && wm.requestPinAppWidget(ComponentName(this@MainActivity, QuickWidget::class.java), null, null)
        }

        @JavascriptInterface fun saveFile(name: String, mime: String, base64: String) {
            pending.writeBytes(Base64.decode(base64, Base64.DEFAULT))
            runOnUiThread {
                val ok = launch(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name), SAVE)
                if (!ok) js("onFileSaved(false)")
            }
        }

        private fun redraw() = QuickLog.refresh(this@MainActivity)
    }

    companion object {
        private const val PICK = 1
        private const val SAVE = 2
        private const val OTHER = 3
        @SuppressLint("StaticFieldLeak") // cleared in onDestroy
        private var live: MainActivity? = null

        /** Tells an open screen that the widget or a notification logged something today. */
        fun changed() { live?.js("window.onNativeChange && onNativeChange('${LocalDate.now()}')") }
    }
}
