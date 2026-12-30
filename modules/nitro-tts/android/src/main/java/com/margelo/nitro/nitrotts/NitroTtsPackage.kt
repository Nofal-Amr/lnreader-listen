package com.margelo.nitro.nitrotts

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.module.model.ReactModuleInfo

class NitroTtsPackage : BaseReactPackage() {
    override fun getModule(
        name: String,
        reactContext: ReactApplicationContext,
    ): NativeModule? = if (name == "VonkaiConnect") VonkaiConnectModule(reactContext) else null

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
        ReactModuleInfoProvider {
            mapOf("VonkaiConnect" to ReactModuleInfo("VonkaiConnect", VonkaiConnectModule::class.java.name, false, false, false, false))
        }

    companion object {
        init {
            NitroTtsOnLoad.initializeNative()
        }
    }
}
