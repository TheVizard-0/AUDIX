package com.sonyra.player

import android.app.NativeActivity
import android.os.Bundle
import android.util.Log

/**
 * SONYRA NativeActivity entrypoint.
 *
 * Explicitly preloads `libc++_shared` before `NativeActivity.onCreate` dlopens
 * `libsonyra_app.so`, preventing linker namespace failures on Android devices where
 * native C++ dependencies are dynamically linked, and logs clear diagnostics to logcat
 * under the `SONYRA` tag.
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
        Log.i(TAG, "SonyraActivity.onCreate starting")
        try {
            super.onCreate(savedInstanceState)
        } catch (t: Throwable) {
            Log.e(TAG, "SonyraActivity.onCreate failed: ${t.message}", t)
            throw t
        }
    }
}
