package com.sonyra.player

import android.app.NativeActivity
import android.os.Build
import android.os.Bundle
import android.util.Log
import java.io.File

/**
 * SONYRA NativeActivity entrypoint.
 *
 * Explicitly preloads `libc++_shared` before `NativeActivity.onCreate` dlopens
 * `libsonyra_app.so`, logs ABI / native library inventory and Activity lifecycle
 * transitions under the `SONYRA` logcat tag, and surfaces startup failures cleanly.
 */
class SonyraActivity : NativeActivity() {

    companion object {
        private const val TAG = "SONYRA"

        init {
            try {
                System.loadLibrary("c++_shared")
                Log.i(TAG, "Preloaded libc++_shared.so")
            } catch (e: UnsatisfiedLinkError) {
                Log.w(TAG, "libc++_shared.so preload skipped: ${e.message}")
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val nativeDirPath = applicationInfo.nativeLibraryDir
        val nativeLibs = File(nativeDirPath).listFiles()
            ?.map { "${it.name}(${it.length()}B)" }
            ?.sorted()
            ?.joinToString(", ")
            ?: "<none>"

        Log.i(
            TAG,
            "SonyraActivity.onCreate starting (sdk=${Build.VERSION.SDK_INT}, abis=${Build.SUPPORTED_ABIS.joinToString(",")}, nativeDir=$nativeDirPath, libs=[$nativeLibs])"
        )
        try {
            System.loadLibrary("c++_shared")
            Log.i(TAG, "SONYRA libc++_shared loaded")
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "SONYRA libc++_shared load failed: ${e.message}", e)
            throw e
        }
        try {
            System.loadLibrary("sonyra_app")
            Log.i(TAG, "SONYRA native library loaded")
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "SONYRA native library load failed: ${e.message}", e)
            throw e
        }
        try {
            super.onCreate(savedInstanceState)
            Log.i(TAG, "SonyraActivity.onCreate completed")
        } catch (t: Throwable) {
            Log.e(TAG, "SonyraActivity.onCreate failed: ${t.message}", t)
            throw t
        }
    }

    override fun onStart() {
        Log.i(TAG, "SonyraActivity.onStart")
        super.onStart()
    }

    override fun onResume() {
        Log.i(TAG, "SonyraActivity.onResume")
        super.onResume()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        Log.i(TAG, "SonyraActivity.onWindowFocusChanged(hasFocus=$hasFocus)")
        super.onWindowFocusChanged(hasFocus)
    }

    override fun onPause() {
        Log.i(TAG, "SonyraActivity.onPause")
        super.onPause()
    }

    override fun onStop() {
        Log.i(TAG, "SonyraActivity.onStop")
        super.onStop()
    }

    override fun onDestroy() {
        Log.i(TAG, "SonyraActivity.onDestroy")
        super.onDestroy()
    }
}
