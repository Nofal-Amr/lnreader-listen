package com.margelo.nitro.nitrotts

import android.content.Intent
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class VonkaiConnectModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "VonkaiConnect"
    @ReactMethod
    fun open() {
        val activity = context.currentActivity ?: return
        activity.runOnUiThread {
            activity.startActivity(Intent(activity, VonkaiConnectActivity::class.java))
        }
    }
}
