package com.sonyra.player.bridge

import android.net.Uri
import android.util.Log
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import com.sonyra.player.BuildConfig
import com.sonyra.player.update.GitHubUpdateManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Origin-restricted WebMessage bridge between the local React UI
 * (https://appassets.androidplatform.net) and Kotlin Android host APIs.
 *
 * Security invariants:
 * - Only accepts messages from main-frame origin https://appassets.androidplatform.net.
 * - Closed command allowlist; unknown commands are rejected cleanly.
 * - Zero evaluateJavascript / javascript: URL injection.
 */
class SonyraWebBridge(
    private val hostCallbacks: HostCallbacks,
    private val updateManager: GitHubUpdateManager,
    private val scope: CoroutineScope
) : WebViewCompat.WebMessageListener {

    interface HostCallbacks {
        fun onWebHydrated(version: String)
        fun onSetSystemBarAppearance(backgroundHex: String, isDark: Boolean)
        fun onWebBackHandled(handled: Boolean)
        fun getCurrentInsetsDp(): InsetsDp
    }

    data class InsetsDp(
        val top: Int,
        val bottom: Int,
        val left: Int,
        val right: Int
    )

    companion object {
        const val JS_OBJECT_NAME = "sonyraHost"
        const val ALLOWED_ORIGIN = "https://appassets.androidplatform.net"
        private const val TAG = "SONYRA"
    }

    @Volatile
    private var replyProxy: JavaScriptReplyProxy? = null

    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        replyProxy: JavaScriptReplyProxy
    ) {
        if (!isMainFrame || sourceOrigin.toString() != ALLOWED_ORIGIN) {
            Log.w(TAG, "Rejected bridge message from untrusted origin=$sourceOrigin mainFrame=$isMainFrame")
            return
        }

        this.replyProxy = replyProxy

        val raw = message.data ?: return
        val envelope = try {
            JSONObject(raw)
        } catch (e: Exception) {
            Log.w(TAG, "Ignored malformed bridge JSON: ${e.message}")
            return
        }

        val type = envelope.optString("type", "")
        val id = envelope.optString("id", "").takeIf { it.isNotBlank() && it != "null" }
        val payload = envelope.optJSONObject("payload") ?: JSONObject()

        when (type) {
            "bridge.init" -> {
                Log.i(TAG, "SONYRA WebView bridge initialized (webVersion=${payload.optString("webVersion", "unknown")})")
                pushInsets(hostCallbacks.getCurrentInsetsDp())
                if (id != null) sendResponse(replyProxy, id, true, JSONObject().put("connected", true))
            }

            "bridge.webReady" -> {
                val version = payload.optString("version", BuildConfig.VERSION_NAME)
                Log.i(TAG, "SONYRA web app hydrated (v$version)")
                pushInsets(hostCallbacks.getCurrentInsetsDp())
                hostCallbacks.onWebHydrated(version)
                if (id != null) sendResponse(replyProxy, id, true, JSONObject().put("acknowledged", true))
            }

            "system.setBarAppearance" -> {
                val bgHex = payload.optString("backgroundHex", "#E8ECF2")
                val isDark = payload.optBoolean("isDark", false)
                hostCallbacks.onSetSystemBarAppearance(bgHex, isDark)
                if (id != null) sendResponse(replyProxy, id, true, JSONObject())
            }

            "system.backHandled" -> {
                val handled = payload.optBoolean("handled", false)
                hostCallbacks.onWebBackHandled(handled)
            }

            "app.getVersionInfo" -> {
                val info = JSONObject().apply {
                    put("versionName", BuildConfig.VERSION_NAME)
                    put("versionCode", BuildConfig.VERSION_CODE)
                    put("applicationId", BuildConfig.APPLICATION_ID)
                    put("platform", "android")
                    put("updateRepoConfigured", updateManager.isRepoConfigured())
                    put("updateRepo", updateManager.getConfiguredRepo())
                }
                if (id != null) sendResponse(replyProxy, id, true, info)
            }

            "app.checkForUpdate" -> {
                if (id == null) return
                scope.launch(Dispatchers.Main) {
                    val result = updateManager.checkForUpdate()
                    sendResponse(replyProxy, id, true, result.toJson())
                }
            }

            "app.downloadAndInstallUpdate" -> {
                if (id == null) return
                val downloadUrl = payload.optString("downloadUrl", "").trim()
                val version = payload.optString("version", "").trim()
                val assetName = payload.optString("assetName", "").ifBlank { null }
                scope.launch(Dispatchers.Main) {
                    val finalProgress = updateManager.downloadAndInstallApk(
                        downloadUrl = downloadUrl,
                        version = version,
                        assetName = assetName,
                        onProgress = { progress ->
                            pushEvent("app.updateProgress", progress.toJson())
                        }
                    )
                    sendResponse(replyProxy, id, true, finalProgress.toJson())
                }
            }

            else -> {
                Log.w(TAG, "Rejected unknown bridge command: $type")
                if (id != null) {
                    sendResponse(replyProxy, id, false, error = "Unsupported bridge command: $type")
                }
            }
        }
    }

    fun pushInsets(insets: InsetsDp) {
        val payload = JSONObject().apply {
            put("top", insets.top)
            put("bottom", insets.bottom)
            put("left", insets.left)
            put("right", insets.right)
        }
        pushEvent("system.insetsChanged", payload)
    }

    fun dispatchBackPressed(): Boolean {
        val proxy = replyProxy ?: return false
        val msg = JSONObject().apply {
            put("type", "system.backPressed")
            put("payload", JSONObject())
        }
        return try {
            proxy.postMessage(msg.toString())
            true
        } catch (e: Exception) {
            Log.w(TAG, "Failed to dispatch back event to WebView: ${e.message}")
            false
        }
    }

    private fun pushEvent(type: String, payload: JSONObject) {
        val proxy = replyProxy ?: return
        val msg = JSONObject().apply {
            put("type", type)
            put("payload", payload)
        }
        scope.launch(Dispatchers.Main) {
            try {
                proxy.postMessage(msg.toString())
            } catch (e: Exception) {
                Log.w(TAG, "Failed to push bridge event '$type': ${e.message}")
            }
        }
    }

    private fun sendResponse(
        proxy: JavaScriptReplyProxy,
        id: String,
        ok: Boolean,
        payload: JSONObject? = null,
        error: String? = null
    ) {
        val msg = JSONObject().apply {
            put("type", "response")
            put("id", id)
            put("ok", ok)
            if (payload != null) put("payload", payload)
            if (error != null) put("error", error)
        }
        scope.launch(Dispatchers.Main) {
            try {
                proxy.postMessage(msg.toString())
            } catch (e: Exception) {
                Log.w(TAG, "Failed to send bridge response '$id': ${e.message}")
            }
        }
    }
}
