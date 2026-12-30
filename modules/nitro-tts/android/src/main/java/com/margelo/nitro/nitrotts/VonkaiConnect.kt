package com.margelo.nitro.nitrotts

import android.os.Handler
import android.os.Looper
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.security.MessageDigest
import java.security.cert.X509Certificate
import java.util.concurrent.Executors
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager

/** One explicitly paired computer. All playback commands are delivered on the store's owner thread. */
internal object VonkaiConnect {
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private const val LIMIT = 16 * 1024 * 1024
    @Volatile private var connection: Link? = null
    private var attempt = 0L
    private var connecting = false
    private var serial = 0L
    private var pending: Pending? = null
    private var timeout: Runnable? = null
    private data class Pending(val number: Long, val done: () -> Unit)
    private class Link(val socket: SSLSocket) {
        val output = DataOutputStream(socket.outputStream)
        val input = DataInputStream(socket.inputStream)
        fun write(type: Int, payload: ByteArray = ByteArray(0)) {
            output.writeByte(type)
            output.writeInt(payload.size)
            output.write(payload)
            output.flush()
        }
    }
    fun connected() = connection != null
    fun status() = if (connected()) "Connected to PC" else if (connecting) "Connecting…" else "Not connected"
    private data class Pairing(val ip: String, val port: Int, val fingerprint: ByteArray, val secret: ByteArray)
    private fun parse(code: String): Pairing {
        val parts = code.trim().split('|')
        require(parts.size == 5 && parts[0] == "VKC1") { "Invalid Vonkai pairing code." }
        require(parts[1].matches(Regex("""[0-9]{1,3}(\.[0-9]{1,3}){3}"""))) { "Invalid local address." }
        val address = InetAddress.getByName(parts[1])
        require(address.isSiteLocalAddress) { "Use a private Wi-Fi address." }
        val port = parts[2].toIntOrNull()
        require(port != null && port in 1024..65535) { "Invalid port." }
        fun hex(s: String): ByteArray {
            require(s.matches(Regex("[a-fA-F0-9]{64}"))) { "Invalid pairing data." }
            return s.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        }
        return Pairing(parts[1], port, hex(parts[3]), hex(parts[4]))
    }
    fun connect(code: String, result: (String?) -> Unit) {
        if (connecting || connected()) { result("Disconnect the current PC first."); return }
        val pair = try { parse(code) } catch (e: Exception) { result(e.message); return }
        connecting = true
        val token = ++attempt
        Thread {
            var link: Link? = null
            var raw: Socket? = null
            try {
                val trust = object : X509TrustManager {
                    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
                    override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) = error("Client certificates not supported")
                    override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
                        val hash = MessageDigest.getInstance("SHA-256").digest(chain.first().encoded)
                        if (!MessageDigest.isEqual(hash, pair.fingerprint)) throw java.security.cert.CertificateException("PC fingerprint mismatch")
                    }
                }
                val context = SSLContext.getInstance("TLS")
                context.init(null, arrayOf(trust), null)
                val tcp = Socket()
                raw = tcp
                tcp.connect(InetSocketAddress(pair.ip, pair.port), 8000)
                tcp.soTimeout = 15000
                val tls = context.socketFactory.createSocket(tcp, pair.ip, pair.port, true) as SSLSocket
                tls.enabledProtocols = tls.supportedProtocols.filter { it == "TLSv1.2" || it == "TLSv1.3" }.toTypedArray()
                tls.startHandshake()
                val active = Link(tls)
                link = active
                active.write(1, pair.secret)
                require(active.input.readUnsignedByte() == 1 && active.input.readInt() == 0) { "PC rejected pairing." }
                main.post {
                    if (attempt != token) { active.socket.close(); return@post }
                    connecting = false
                    TtsPlaybackStore.pauseForRemoteRoute("Connected to PC. Press Play to listen there.")
                    connection = active
                    result(null)
                }
                while (true) {
                    val type = active.input.readUnsignedByte()
                    val size = active.input.readInt()
                    require(size in 0..64)
                    val body = ByteArray(size)
                    active.input.readFully(body)
                    when (type) {
                        4 -> main.post {
                            if (connection != active || !TtsPlaybackStore.hasQueue()) return@post
                            runCatching {
                                when (body.toString(Charsets.UTF_8)) {
                                    "play" -> if (TtsPlaybackStore.snapshot().state != TtsPlaybackState.PLAYING) TtsPlaybackStore.play()
                                    "pause" -> TtsPlaybackStore.pause()
                                    "next" -> TtsPlaybackStore.skipNext()
                                    "previous" -> TtsPlaybackStore.skipPrevious()
                                }
                            }
                        }
                        5 -> if (size == 0) queue(active, 6)
                        7 -> if (size == 8) {
                            val number = java.nio.ByteBuffer.wrap(body).long
                            main.post {
                                if (connection != active || pending?.number != number) return@post
                                val done = pending?.done
                                clearPending()
                                done?.invoke()
                            }
                        }
                        else -> error("Unsupported PC message")
                    }
                }
            } catch (_: Exception) {
                main.post {
                    if (attempt != token) return@post
                    if (connection == link && link != null) disconnect()
                    else { connecting = false; result("Could not connect. Check Wi-Fi and the pairing code.") }
                }
            } finally { runCatching { link?.socket?.close() ?: raw?.close() } }
        }.apply { name = "VonkaiConnect"; isDaemon = true }.start()
    }
    private fun queue(link: Link, type: Int, bytes: ByteArray = ByteArray(0)) {
        worker.execute {
            try { if (connection == link) link.write(type, bytes) }
            catch (_: Exception) { main.post { if (connection == link) disconnect() } }
        }
    }
    fun play(file: File, done: () -> Unit) {
        val link = connection ?: run { file.delete(); return }
        val number = ++serial
        clearPending()
        pending = Pending(number, done)
        val task = Runnable { if (pending?.number == number) disconnect() }
        timeout = task
        main.postDelayed(task, 240_000)
        worker.execute {
            try {
                require(file.length() in 44L..LIMIT.toLong())
                val bytes = file.readBytes()
                val payload = java.nio.ByteBuffer.allocate(8 + bytes.size).putLong(number).put(bytes).array()
                if (connection == link) link.write(2, payload)
            } catch (_: Exception) {
                main.post { if (connection == link && pending?.number == number) disconnect() }
            } finally { file.delete() }
        }
    }
    private fun clearPending() { timeout?.let { main.removeCallbacks(it) }; timeout = null; pending = null }
    fun cancel() {
        clearPending()
        connection?.let { queue(it, 3) }
    }
    fun disconnect() {
        attempt++
        connecting = false
        val old = connection
        if (old != null) TtsPlaybackStore.pauseForRemoteRoute("PC disconnected. Press Play to resume on phone.")
        connection = null
        clearPending()
        // Close immediately off the main thread, even if a transfer is blocked.
        if (old != null) Thread { runCatching { old.socket.close() } }.start()
    }
}
