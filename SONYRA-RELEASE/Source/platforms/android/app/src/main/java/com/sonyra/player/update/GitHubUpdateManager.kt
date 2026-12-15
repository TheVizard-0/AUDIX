package com.sonyra.player.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import com.sonyra.player.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Strictly manual GitHub Releases update checker and official Android installer handoff.
 *
 * Policy guarantees:
 * - Never runs on app launch, resume, or on a background timer.
 * - Executes network I/O ONLY when explicitly requested by the user in Settings.
 * - Enforces HTTPS and an explicit GitHub host allowlist on every request and redirect hop.
 * - Hands downloaded APKs to Android's system package installer via FileProvider so the
 *   user must explicitly approve installation.
 */
class GitHubUpdateManager(private val context: Context) {

    companion object {
        private const val TAG = "SONYRA"
        private const val CONNECT_TIMEOUT_MS = 12_000
        private const val READ_TIMEOUT_MS = 20_000
        private const val MAX_REDIRECTS = 5
        private val REPO_SLUG_REGEX = Regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")

        private val ALLOWED_DOWNLOAD_HOSTS = setOf(
            "github.com",
            "api.github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "github-releases.githubusercontent.com"
        )
    }

    data class UpdateCheckPayload(
        val status: String,
        val currentVersion: String,
        val latestVersion: String? = null,
        val releaseName: String? = null,
        val releaseNotes: String? = null,
        val publishedAt: String? = null,
        val downloadUrl: String? = null,
        val assetName: String? = null,
        val assetSizeBytes: Long? = null,
        val message: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("status", status)
            put("currentVersion", currentVersion)
            if (latestVersion != null) put("latestVersion", latestVersion)
            if (releaseName != null) put("releaseName", releaseName)
            if (releaseNotes != null) put("releaseNotes", releaseNotes)
            if (publishedAt != null) put("publishedAt", publishedAt)
            if (downloadUrl != null) put("downloadUrl", downloadUrl)
            if (assetName != null) put("assetName", assetName)
            if (assetSizeBytes != null) put("assetSizeBytes", assetSizeBytes)
            put("message", message)
        }
    }

    data class InstallProgressPayload(
        val stage: String,
        val progressPercent: Int,
        val downloadedBytes: Long = 0L,
        val totalBytes: Long = 0L,
        val message: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("stage", stage)
            put("progressPercent", progressPercent)
            put("downloadedBytes", downloadedBytes)
            put("totalBytes", totalBytes)
            put("message", message)
        }
    }

    fun getConfiguredRepo(): String = BuildConfig.GITHUB_RELEASES_REPO.trim()

    fun isRepoConfigured(): Boolean = REPO_SLUG_REGEX.matches(getConfiguredRepo())

    suspend fun checkForUpdate(): UpdateCheckPayload = withContext(Dispatchers.IO) {
        val currentVersion = BuildConfig.VERSION_NAME
        val repo = getConfiguredRepo()

        if (!REPO_SLUG_REGEX.matches(repo)) {
            return@withContext UpdateCheckPayload(
                status = "not-configured",
                currentVersion = currentVersion,
                message = "No GitHub Releases repository was configured for this build. Build with SONYRA_GITHUB_REPO=owner/repo to enable manual update checks."
            )
        }

        val apiUrl = "https://api.github.com/repos/$repo/releases/latest"
        Log.i(TAG, "Manual update check requested against $apiUrl")

        try {
            val conn = openSecureConnection(apiUrl, accept = "application/vnd.github+json")
            try {
                val code = conn.responseCode
                if (code == 404) {
                    return@withContext UpdateCheckPayload(
                        status = "up-to-date",
                        currentVersion = currentVersion,
                        message = "No published GitHub Releases were found yet for $repo."
                    )
                }
                if (code !in 200..299) {
                    return@withContext UpdateCheckPayload(
                        status = "offline-or-error",
                        currentVersion = currentVersion,
                        message = "GitHub Releases returned HTTP $code. Please try again later."
                    )
                }

                val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                val json = JSONObject(body)
                val tagName = json.optString("tag_name", "").trim()
                val latestVersion = normalizeVersion(tagName)
                val releaseName = json.optString("name", tagName).trim()
                val releaseNotes = json.optString("body", "").trim().take(1200)
                val publishedAt = json.optString("published_at", "").trim()

                if (latestVersion.isBlank()) {
                    return@withContext UpdateCheckPayload(
                        status = "offline-or-error",
                        currentVersion = currentVersion,
                        message = "Latest GitHub Release did not include a valid version tag."
                    )
                }

                val apkAsset = selectApkAsset(json.optJSONArray("assets"))
                val isNewer = compareVersions(latestVersion, currentVersion) > 0

                if (!isNewer) {
                    return@withContext UpdateCheckPayload(
                        status = "up-to-date",
                        currentVersion = currentVersion,
                        latestVersion = latestVersion,
                        releaseName = releaseName,
                        publishedAt = publishedAt,
                        message = "Installed version v$currentVersion is already the latest release."
                    )
                }

                val downloadUrl = apkAsset?.optString("browser_download_url", "")?.takeIf { isAllowedHttpsUrl(it) }
                val assetName = apkAsset?.optString("name", "")?.ifBlank { null }
                val assetSize = apkAsset?.optLong("size", 0L)?.takeIf { it > 0L }

                if (downloadUrl == null) {
                    return@withContext UpdateCheckPayload(
                        status = "update-available",
                        currentVersion = currentVersion,
                        latestVersion = latestVersion,
                        releaseName = releaseName,
                        releaseNotes = releaseNotes,
                        publishedAt = publishedAt,
                        message = "Version v$latestVersion is available on GitHub Releases, but no installable APK asset was attached to the release."
                    )
                }

                UpdateCheckPayload(
                    status = "update-available",
                    currentVersion = currentVersion,
                    latestVersion = latestVersion,
                    releaseName = releaseName,
                    releaseNotes = releaseNotes,
                    publishedAt = publishedAt,
                    downloadUrl = downloadUrl,
                    assetName = assetName,
                    assetSizeBytes = assetSize,
                    message = "SONYRA v$latestVersion is available. Tap below to download and install using Android's system installer."
                )
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Manual update check failed: ${e.message}")
            UpdateCheckPayload(
                status = "offline-or-error",
                currentVersion = currentVersion,
                message = "Could not reach GitHub Releases. SONYRA remains fully functional offline."
            )
        }
    }

    suspend fun downloadAndInstallApk(
        downloadUrl: String,
        version: String,
        assetName: String?,
        onProgress: (InstallProgressPayload) -> Unit
    ): InstallProgressPayload = withContext(Dispatchers.IO) {
        if (!isAllowedHttpsUrl(downloadUrl)) {
            return@withContext InstallProgressPayload(
                stage = "error",
                progressPercent = 0,
                message = "Blocked update download: URL is not an allowed HTTPS GitHub Releases host."
            )
        }

        val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
        // Clean previous cached update APKs
        updatesDir.listFiles()?.forEach { it.delete() }

        val safeName = (assetName ?: "SONYRA-${normalizeVersion(version)}.apk")
            .replace(Regex("[^A-Za-z0-9._-]"), "_")
            .let { if (it.endsWith(".apk", ignoreCase = true)) it else "$it.apk" }
        val targetFile = File(updatesDir, safeName)

        onProgress(
            InstallProgressPayload(
                stage = "downloading",
                progressPercent = 0,
                message = "Connecting to GitHub Releases…"
            )
        )

        try {
            val conn = openSecureConnection(downloadUrl, accept = "application/octet-stream")
            try {
                val code = conn.responseCode
                if (code !in 200..299) {
                    return@withContext InstallProgressPayload(
                        stage = "error",
                        progressPercent = 0,
                        message = "APK download failed with HTTP $code."
                    )
                }

                val totalBytes = conn.contentLengthLong.coerceAtLeast(0L)
                var downloaded = 0L
                var lastReportedPct = -1

                conn.inputStream.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            val pct = if (totalBytes > 0L) {
                                ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                            } else {
                                0
                            }
                            if (pct != lastReportedPct && (pct - lastReportedPct >= 5 || pct == 100)) {
                                lastReportedPct = pct
                                onProgress(
                                    InstallProgressPayload(
                                        stage = "downloading",
                                        progressPercent = pct,
                                        downloadedBytes = downloaded,
                                        totalBytes = totalBytes,
                                        message = if (totalBytes > 0L) {
                                            "Downloading APK ($pct%)…"
                                        } else {
                                            "Downloading APK (${downloaded / 1024} KB)…"
                                        }
                                    )
                                )
                            }
                        }
                    }
                }
            } finally {
                conn.disconnect()
            }

            onProgress(
                InstallProgressPayload(
                    stage = "verifying",
                    progressPercent = 100,
                    downloadedBytes = targetFile.length(),
                    totalBytes = targetFile.length(),
                    message = "Verifying downloaded APK package…"
                )
            )

            if (!isValidApkZipHeader(targetFile)) {
                targetFile.delete()
                return@withContext InstallProgressPayload(
                    stage = "error",
                    progressPercent = 0,
                    message = "Downloaded file failed APK archive integrity check and was discarded."
                )
            }

            withContext(Dispatchers.Main) {
                launchAndroidPackageInstaller(targetFile)
            }
        } catch (e: Exception) {
            targetFile.delete()
            Log.e(TAG, "APK update download failed: ${e.message}", e)
            InstallProgressPayload(
                stage = "error",
                progressPercent = 0,
                message = "Download interrupted: ${e.message ?: "Network error"}"
            )
        }
    }

    private fun launchAndroidPackageInstaller(apkFile: File): InstallProgressPayload {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            val settingsIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(settingsIntent)
            return InstallProgressPayload(
                stage = "permission-required",
                progressPercent = 100,
                downloadedBytes = apkFile.length(),
                totalBytes = apkFile.length(),
                message = "Enable \"Allow from this source\" for SONYRA in Android settings, then tap Download & Install again."
            )
        }

        val contentUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(installIntent)
        Log.i(TAG, "Launched official Android installer for ${apkFile.name}")
        return InstallProgressPayload(
            stage = "installer-launched",
            progressPercent = 100,
            downloadedBytes = apkFile.length(),
            totalBytes = apkFile.length(),
            message = "Official Android installer opened. Review and confirm installation."
        )
    }

    private fun openSecureConnection(initialUrl: String, accept: String): HttpURLConnection {
        var currentUrl = initialUrl
        var redirects = 0

        while (redirects <= MAX_REDIRECTS) {
            if (!isAllowedHttpsUrl(currentUrl)) {
                throw SecurityException("Disallowed update host: $currentUrl")
            }
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                requestMethod = "GET"
                setRequestProperty("Accept", accept)
                setRequestProperty("User-Agent", "SONYRA-Android/${BuildConfig.VERSION_NAME}")
            }
            val status = conn.responseCode
            if (status in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect without Location header")
                }
                currentUrl = URL(URL(currentUrl), location).toString()
                redirects++
                continue
            }
            return conn
        }
        throw IllegalStateException("Too many redirects while contacting GitHub Releases")
    }

    private fun isAllowedHttpsUrl(urlStr: String): Boolean {
        return try {
            val uri = Uri.parse(urlStr)
            val scheme = uri.scheme?.lowercase()
            val host = uri.host?.lowercase()
            scheme == "https" && host != null && ALLOWED_DOWNLOAD_HOSTS.contains(host)
        } catch (_: Exception) {
            false
        }
    }

    private fun selectApkAsset(assets: JSONArray?): JSONObject? {
        if (assets == null || assets.length() == 0) return null
        val apkAssets = mutableListOf<JSONObject>()
        for (i in 0 until assets.length()) {
            val item = assets.optJSONObject(i) ?: continue
            val name = item.optString("name", "")
            if (name.endsWith(".apk", ignoreCase = true)) {
                apkAssets.add(item)
            }
        }
        if (apkAssets.isEmpty()) return null

        // Prefer signed release APK, then standard SONYRA.apk, then any non-unsigned APK
        return apkAssets.firstOrNull { it.optString("name").equals("SONYRA-release.apk", ignoreCase = true) }
            ?: apkAssets.firstOrNull { it.optString("name").equals("SONYRA.apk", ignoreCase = true) }
            ?: apkAssets.firstOrNull { !it.optString("name").contains("unsigned", ignoreCase = true) }
            ?: apkAssets.first()
    }

    private fun isValidApkZipHeader(file: File): Boolean {
        if (!file.isFile || file.length() < 1024L) return false
        return try {
            file.inputStream().use { stream ->
                val header = ByteArray(4)
                stream.read(header) == 4 &&
                    header[0] == 0x50.toByte() &&
                    header[1] == 0x4B.toByte() &&
                    header[2] == 0x03.toByte() &&
                    header[3] == 0x04.toByte()
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun normalizeVersion(raw: String): String {
        return raw.trim().removePrefix("v").removePrefix("V")
    }

    private fun compareVersions(a: String, b: String): Int {
        val partsA = normalizeVersion(a).substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }
        val partsB = normalizeVersion(b).substringBefore('-').split('.').map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(partsA.size, partsB.size)
        for (i in 0 until maxLen) {
            val va = partsA.getOrElse(i) { 0 }
            val vb = partsB.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }
}
