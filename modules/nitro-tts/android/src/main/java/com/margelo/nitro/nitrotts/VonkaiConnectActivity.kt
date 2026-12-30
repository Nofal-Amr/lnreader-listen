package com.margelo.nitro.nitrotts

import android.os.Build
import android.widget.Toast
import androidx.activity.ComponentActivity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.graphics.Color
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

class VonkaiConnectActivity : ComponentActivity() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var status: TextView
    private lateinit var scan: Button
    private lateinit var pair: Button
    private lateinit var disconnect: Button
    private lateinit var code: EditText
    private val scanner = registerForActivityResult(ScanContract()) { result ->
        val contents = result.contents
        if (!contents.isNullOrBlank()) {
            connect(contents)
        } else {
            showScannerFallback("Scan cancelled or unavailable.")
        }
    }
    private val refresh = object : Runnable {
        override fun run() {
            val connected = VonkaiConnect.connected()
            status.text = VonkaiConnect.status()
            scan.isEnabled = !connected
            pair.isEnabled = !connected
            disconnect.isEnabled = connected
            handler.postDelayed(this, 1000)
        }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
            setBackgroundColor(Color.rgb(22, 25, 30))
        }
        fun label(text: String, size: Float = 16f): TextView = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = size; this.text = text
            setPadding(0, 12, 0, 12); layout.addView(this)
        }
        fun button(text: String, click: () -> Unit): Button = Button(this).apply {
            this.text = text; setOnClickListener { click() }; layout.addView(this)
        }
        label("Vonkai Connect", 26f)
        label("Open Vonkai Connect on your PC and join the same private Wi-Fi. Scan its QR, then return to your novel and press Play.")
        status = label(VonkaiConnect.status(), 19f)
        scan = button("Scan PC QR") {
            openScanner()
        }
        code = EditText(this).apply {
            hint = "Paste pairing code"
            setTextColor(Color.WHITE); setHintTextColor(Color.LTGRAY); setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            layout.addView(this)
        }
        pair = button("Connect with code") { connect(code.text.toString()) }
        disconnect = button("Disconnect PC") { VonkaiConnect.disconnect(); status.text = VonkaiConnect.status() }
        button("Back to Vonkai") { finish() }
        label("Preview: same local Android voice, encrypted audio only. Re-pair for a new PC session. PC resume starts at the current speech segment.")
        setContentView(layout)
    }
    private fun openScanner() {
        // ZXing's bundled decoder requires API 24; Android 23 can still pair by code.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            showScannerFallback("QR scanning requires Android 7 or later.")
            return
        }
        try {
            scanner.launch(
                ScanOptions()
                    .setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                    .setPrompt("Scan the QR shown in Vonkai Connect on your PC")
                    .setBeepEnabled(false)
                    .setOrientationLocked(false),
            )
        } catch (_: Exception) {
            showScannerFallback("Could not open the scanner.")
        } catch (_: LinkageError) {
            showScannerFallback("Scanner unavailable on this device.")
        }
    }
    private fun showScannerFallback(message: String) {
        Toast.makeText(this, "$message Paste the PC pairing code instead.", Toast.LENGTH_LONG).show()
        code.requestFocus()
    }
    private fun connect(value: String) {
        VonkaiConnect.connect(value) { error ->
            if (!isFinishing && !isDestroyed) {
                if (error != null) android.widget.Toast.makeText(this, error, android.widget.Toast.LENGTH_LONG).show()
                status.text = error ?: "Connected. Return to your novel and press Play."
                code.text.clear()
            }
        }
    }
    override fun onStart() { super.onStart(); handler.post(refresh) }
    override fun onStop() { handler.removeCallbacks(refresh); super.onStop() }
}
