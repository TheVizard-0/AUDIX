package com.sonyra.player

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.sonyra.player.bridge.SonyraWebBridge
import com.sonyra.player.update.GitHubUpdateManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import java.io.ByteArrayInputStream

/**
 * SONYRA Android WebView Host Activity.
 *
 * Serves the exact bundled React + TypeScript offline frontend strictly from local
 * APK assets (`assets/web/`) via AndroidX WebViewAssetLoader at
 * `https://appassets.androidplatform.net/index.html`.
 *
 * Security & offline invariants:
 * - Never loads any remote website (including Vercel previews).
 * - Blocks all non-appassets.androidplatform.net requests and navigations inside WebView.
 * - Attaches an origin-locked WebMessageListener bridge ("sonyraHost") for safe-area
 *   insets, Android back navigation, status/navigation bar theme syncing, installed
 *   version reporting, and strictly manual GitHub Releases update checks.
 */
class SonyraActivity : AppCompatActivity(), SonyraWebBridge.HostCallbacks {

    companion object {
        private const val TAG = "SONYRA"
        private const val APP_ASSETS_HOST = "appassets.androidplatform.net"
        private const val ENTRY_URL = "https://$APP_ASSETS_HOST/index.html"
        private const val BACK_FALLBACK_TIMEOUT_MS = 350L
    }

    private val activityScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mainHandler = Handler(Looper.getMainLooper())

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var webBridge: SonyraWebBridge
    private lateinit var updateManager: GitHubUpdateManager

    private var currentInsetsDp = SonyraWebBridge.InsetsDp(0, 0, 0, 0)
    private var pendingFileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackTimeout: Runnable? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = pendingFileChooserCallback
        pendingFileChooserCallback = null
        if (callback == null) return@registerForActivityResult

        val uris = if (result.resultCode == Activity.RESULT_OK) {
            extractChosenUris(result.data)
        } else {
            null
        }
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        Log.i(
            TAG,
            "SonyraActivity.onCreate starting (sdk=${Build.VERSION.SDK_INT}, version=${BuildConfig.VERSION_NAME}, build=${BuildConfig.VERSION_CODE}, appId=${BuildConfig.APPLICATION_ID})"
        )

        // Edge-to-edge layout: WebView receives exact WindowInsets as CSS safe-area variables
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#E8ECF2"))
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(Color.TRANSPARENT)
        }

        rootContainer.addView(webView)
        setContentView(rootContainer)

        updateManager = GitHubUpdateManager(applicationContext)
        webBridge = SonyraWebBridge(
            hostCallbacks = this,
            updateManager = updateManager,
            scope = activityScope
        )

        assetLoader = buildOfflineAssetLoader()
        configureWebView()
        setupInsetsListener()
        setupBackNavigation()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            Log.i(TAG, "SONYRA WebView loading local offline bundle: $ENTRY_URL")
            webView.loadUrl(ENTRY_URL)
        }

        Log.i(TAG, "SonyraActivity.onCreate completed")
    }

    private fun buildOfflineAssetLoader(): WebViewAssetLoader {
        val rawAssetsHandler = WebViewAssetLoader.AssetsPathHandler(this)
        val webRootHandler = WebViewAssetLoader.PathHandler { path ->
            val sanitized = path.trimStart('/')
            val assetRelativePath = when {
                sanitized.isEmpty() -> "web/index.html"
                else -> "web/$sanitized"
            }
            rawAssetsHandler.handle(assetRelativePath)
        }

        val loader = WebViewAssetLoader.Builder()
            .setDomain(APP_ASSETS_HOST)
            .addPathHandler("/", webRootHandler)
            .build()

        Log.i(TAG, "SONYRA WebViewAssetLoader ready (origin=https://$APP_ASSETS_HOST, root=assets/web/)")
        return loader
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT

            // Hardened local-only WebView settings
            allowFileAccess = false
            allowContentAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                safeBrowsingEnabled = false
            }
            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(this, false)
            }
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                webView,
                SonyraWebBridge.JS_OBJECT_NAME,
                setOf(SonyraWebBridge.ALLOWED_ORIGIN),
                webBridge
            )
            Log.i(TAG, "SONYRA WebMessageListener attached for ${SonyraWebBridge.ALLOWED_ORIGIN}")
        } else {
            Log.w(TAG, "WebViewFeature.WEB_MESSAGE_LISTENER is unavailable on this WebView version")
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val uri = request.url
                if (uri.scheme == "https" && uri.host == APP_ASSETS_HOST) {
                    val response = assetLoader.shouldInterceptRequest(uri)
                    if (response != null) {
                        return response
                    }
                    Log.w(TAG, "SONYRA local asset not found: ${uri.path}")
                    return WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        404,
                        "Not Found",
                        emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }

                // Strictly block all external network requests from WebView
                Log.w(TAG, "SONYRA WebView blocked external request: $uri")
                return WebResourceResponse(
                    "text/plain",
                    "utf-8",
                    403,
                    "Offline Blocked",
                    emptyMap(),
                    ByteArrayInputStream(ByteArray(0))
                )
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url
                val isLocalOrigin = uri.scheme == "https" && uri.host == APP_ASSETS_HOST
                if (!isLocalOrigin) {
                    Log.w(TAG, "SONYRA WebView blocked external navigation: $uri")
                    return true
                }
                return false
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                Log.i(TAG, "SONYRA WebView page finished: $url")
                webBridge.pushInsets(currentInsetsDp)
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    Log.e(
                        TAG,
                        "SONYRA WebView main-frame error: code=${error.errorCode} desc=${error.description} url=${request.url}"
                    )
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                val msg = "[WebConsole:${consoleMessage.messageLevel()}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                when (consoleMessage.messageLevel()) {
                    ConsoleMessage.MessageLevel.ERROR -> Log.e(TAG, msg)
                    ConsoleMessage.MessageLevel.WARNING -> Log.w(TAG, msg)
                    else -> Log.d(TAG, msg)
                }
                return true
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFileChooserCallback?.onReceiveValue(null)
                pendingFileChooserCallback = filePathCallback

                return try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(
                            Intent.EXTRA_ALLOW_MULTIPLE,
                            fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                        )
                        val acceptTypes = fileChooserParams.acceptTypes
                            ?.filter { it.isNotBlank() && it.contains("/") }
                            ?.toTypedArray()
                        if (!acceptTypes.isNullOrEmpty()) {
                            putExtra(Intent.EXTRA_MIME_TYPES, acceptTypes)
                        }
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to open Android document picker: ${e.message}", e)
                    pendingFileChooserCallback = null
                    filePathCallback.onReceiveValue(null)
                    false
                }
            }
        }
    }

    private fun setupInsetsListener() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { _, windowInsets ->
            val bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            currentInsetsDp = SonyraWebBridge.InsetsDp(
                top = (bars.top / density).toInt(),
                bottom = (bars.bottom / density).toInt(),
                left = (bars.left / density).toInt(),
                right = (bars.right / density).toInt()
            )
            webBridge.pushInsets(currentInsetsDp)
            windowInsets
        }
        ViewCompat.requestApplyInsets(rootContainer)
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                cancelPendingBackTimeout()
                val dispatched = webBridge.dispatchBackPressed()
                if (!dispatched) {
                    moveTaskToBack(true)
                    return
                }
                val fallback = Runnable {
                    pendingBackTimeout = null
                    moveTaskToBack(true)
                }
                pendingBackTimeout = fallback
                mainHandler.postDelayed(fallback, BACK_FALLBACK_TIMEOUT_MS)
            }
        })
    }

    private fun cancelPendingBackTimeout() {
        pendingBackTimeout?.let { mainHandler.removeCallbacks(it) }
        pendingBackTimeout = null
    }

    private fun extractChosenUris(data: Intent?): Array<Uri>? {
        if (data == null) return null
        val clipData = data.clipData
        if (clipData != null && clipData.itemCount > 0) {
            return Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
        }
        val singleUri = data.data
        return if (singleUri != null) arrayOf(singleUri) else null
    }

    // ---- SonyraWebBridge.HostCallbacks ----

    override fun onWebHydrated(version: String) {
        // Re-push insets right after hydration to ensure CSS vars are applied
        webBridge.pushInsets(currentInsetsDp)
    }

    override fun onSetSystemBarAppearance(backgroundHex: String, isDark: Boolean) {
        runOnUiThread {
            try {
                val parsedColor = Color.parseColor(backgroundHex)
                rootContainer.setBackgroundColor(parsedColor)
            } catch (_: IllegalArgumentException) {
                // Keep existing canvas color if malformed
            }
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.isAppearanceLightStatusBars = !isDark
            controller.isAppearanceLightNavigationBars = !isDark
        }
    }

    override fun onWebBackHandled(handled: Boolean) {
        runOnUiThread {
            cancelPendingBackTimeout()
            if (!handled) {
                moveTaskToBack(true)
            }
        }
    }

    override fun getCurrentInsetsDp(): SonyraWebBridge.InsetsDp = currentInsetsDp

    // ---- Lifecycle ----

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        Log.i(TAG, "SonyraActivity.onResume")
        super.onResume()
        webView.onResume()
        ViewCompat.requestApplyInsets(rootContainer)
    }

    override fun onPause() {
        Log.i(TAG, "SonyraActivity.onPause")
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        Log.i(TAG, "SonyraActivity.onDestroy")
        cancelPendingBackTimeout()
        pendingFileChooserCallback?.onReceiveValue(null)
        pendingFileChooserCallback = null
        activityScope.cancel()
        rootContainer.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }
}
