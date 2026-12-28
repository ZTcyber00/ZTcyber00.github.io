package com.tasyc.app.data

import android.graphics.BitmapFactory
import android.os.Build
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class TasycClient(
    private val configProvider: () -> ConnectionConfig,
) {
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .pingInterval(15, TimeUnit.SECONDS)
        .build()

    private val zeroHttpClient = httpClient.newBuilder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(95, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private val octetMedia = "application/octet-stream".toMediaType()

    private fun reqBuilder(path: String): Request.Builder {
        val cfg = configProvider()
        return Request.Builder()
            .url("${cfg.httpBase}$path")
            .header("X-PCC-Token", cfg.token)
            .header("Authorization", "Bearer ${cfg.token}")
    }

    private fun encode(s: String): String = URLEncoder.encode(s, "UTF-8")

    suspend fun checkHealth(): Result<Boolean> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/health").get().build()
            httpClient.newCall(req).execute().use { resp ->
                resp.isSuccessful
            }
        }
    }

    suspend fun fetchPcFullSpecs(refresh: Boolean = false): Result<PcFullSpecs> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/system/specs?refresh=$refresh").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                parseFullSpecs(JSONObject(body))
            }
        }
    }

    suspend fun postSessionAction(action: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/session/$action")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("message", "İşlem tamamlandı")
            }
        }
    }

    suspend fun shutdownPc(delaySeconds: Int = 3): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().put("delay_seconds", delaySeconds).toString()
            val req = reqBuilder("/api/v1/session/shutdown")
                .post(payload.toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("message", "Bilgisayar kapatılıyor...")
            }
        }
    }

    suspend fun rebootPc(delaySeconds: Int = 3): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().put("delay_seconds", delaySeconds).toString()
            val req = reqBuilder("/api/v1/session/reboot")
                .post(payload.toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("message", "Bilgisayar yeniden başlatılıyor...")
            }
        }
    }

    suspend fun cancelShutdownPc(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/session/shutdown/cancel")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("message", "İptal edildi")
            }
        }
    }

    suspend fun fetchDisplays(): Result<List<DisplayInfo>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/displays").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                parseDisplays(JSONObject(body).optJSONArray("displays"))
            }
        }
    }

    suspend fun setDisplayMode(mode: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/displays/mode/$mode")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "Ekran modu değiştirildi")
            }
        }
    }

    suspend fun fetchMediaSessions(): Result<List<MediaSessionInfo>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/media/sessions").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                val arr = JSONObject(body).optJSONArray("sessions") ?: JSONArray()
                List(arr.length()) { i ->
                    val o = arr.getJSONObject(i)
                    MediaSessionInfo(
                        id = o.optString("id"),
                        label = o.optString("label"),
                        title = o.optString("title"),
                        artist = o.optString("artist"),
                        status = o.optString("status"),
                    )
                }
            }
        }
    }

    suspend fun sendMediaAction(action: String, sessionId: String? = null): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val query = if (!sessionId.isNullOrBlank()) "?session_id=${encode(sessionId)}" else ""
            val req = reqBuilder("/api/v1/media/$action$query")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
            }
        }
    }

    suspend fun fetchDeckItems(): Result<List<DeckItem>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/deck/items").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                val arr = JSONObject(body).optJSONArray("items") ?: JSONArray()
                List(arr.length()) { i ->
                    val o = arr.getJSONObject(i)
                    DeckItem(
                        id = o.optString("id"),
                        label = o.optString("label"),
                        kind = o.optString("kind"),
                        target = o.optString("target"),
                        category = o.optString("category"),
                    )
                }
            }
        }
    }

    suspend fun triggerDeckItem(id: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/deck/trigger/${encode(id)}")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "Çalıştırıldı")
            }
        }
    }

    suspend fun getClipboard(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/clipboard").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                JSONObject(body).optString("text", "")
            }
        }
    }

    suspend fun setClipboard(text: String): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject().put("text", text).toString()
            val req = reqBuilder("/api/v1/clipboard")
                .post(payload.toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
            }
        }
    }

    suspend fun listTransferFiles(): Result<List<TransferFile>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/files/list").get().build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                val arr = JSONObject(body).optJSONArray("files") ?: JSONArray()
                List(arr.length()) { i ->
                    val o = arr.getJSONObject(i)
                    TransferFile(
                        name = o.optString("name"),
                        size = o.optLong("size"),
                        modified = o.optLong("modified"),
                    )
                }
            }
        }
    }

    suspend fun uploadFile(filename: String, data: ByteArray): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/files/upload?filename=${encode(filename)}")
                .post(data.toRequestBody(octetMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("filename", filename)
            }
        }
    }

    suspend fun downloadFile(filename: String): Result<ByteArray> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/files/download?filename=${encode(filename)}").get().build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) error("HTTP ${resp.code}")
                resp.body?.bytes() ?: error("Boş dosya")
            }
        }
    }

    suspend fun launchPhoneDesktop(turnScreenOff: Boolean, record: Boolean): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("turn_screen_off", turnScreenOff)
                .put("record", record)
                .toString()
            val req = reqBuilder("/api/v1/phone/launch-desktop")
                .post(payload.toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "Başlatıldı")
            }
        }
    }

    suspend fun closePhoneDesktop(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/phone/close-desktop")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "Pencere kapatıldı")
            }
        }
    }

    suspend fun takePhoneScreenshotOnPc(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/phone/screenshot")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("filename", "Kaydedildi")
            }
        }
    }

    suspend fun launchCameraDesktop(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/camera/launch-desktop")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "PC Kamera başlatıldı")
            }
        }
    }

    suspend fun closeCameraDesktop(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/camera/close-desktop")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error("HTTP ${resp.code}: $body")
                JSONObject(body).optString("output", "PC Kamera kapatıldı")
            }
        }
    }

    suspend fun disconnectPhone(): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/phone/disconnect")
                .post("{}".toRequestBody(jsonMedia))
                .build()
            httpClient.newCall(req).execute().close()
        }
    }

    // --- Zero AI Voice Assistant Proxy ---

    suspend fun zeroHealth(): Result<ZeroHealthInfo> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/zero/health").get().build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                val o = JSONObject(body)
                ZeroHealthInfo(
                    ok = o.optBoolean("ok", true),
                    model = o.optString("model", "Gemini"),
                    voice = o.optString("voice", "emel"),
                    projectCount = o.optInt("projectCount", 0),
                    hasApiKey = o.optBoolean("hasApiKey", false),
                )
            }
        }
    }

    suspend fun zeroListChats(): Result<List<ZeroChatSummary>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/zero/chats").get().build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                val arr = JSONObject(body).optJSONArray("chats") ?: JSONArray()
                List(arr.length()) { i ->
                    val o = arr.getJSONObject(i)
                    ZeroChatSummary(
                        id = o.optString("id"),
                        title = o.optString("title", "Sohbet"),
                        mode = o.optString("mode", "assistant"),
                        messageCount = o.optInt("messageCount", 0),
                        lastMessage = o.optString("lastMessage", ""),
                    )
                }
            }
        }
    }

    suspend fun zeroCreateChat(title: String = "Yeni Sohbet", mode: String = "assistant"): Result<ZeroChatSummary> =
        withContext(Dispatchers.IO) {
            runCatching {
                val payload = JSONObject().put("title", title).put("mode", mode).toString()
                val req = reqBuilder("/api/v1/zero/chats")
                    .post(payload.toRequestBody(jsonMedia))
                    .build()
                zeroHttpClient.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) error(extractError(body, resp.code))
                    val c = JSONObject(body).getJSONObject("chat")
                    ZeroChatSummary(
                        id = c.optString("id"),
                        title = c.optString("title", title),
                        mode = c.optString("mode", mode),
                        messageCount = 0,
                        lastMessage = "",
                    )
                }
            }
        }

    suspend fun zeroGetChatMessages(chatId: String): Result<List<ZeroMessage>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = reqBuilder("/api/v1/zero/chats/${encode(chatId)}").get().build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                val chat = JSONObject(body).optJSONObject("chat") ?: JSONObject()
                val msgs = chat.optJSONArray("messages") ?: JSONArray()
                List(msgs.length()) { i ->
                    val m = msgs.getJSONObject(i)
                    ZeroMessage(
                        id = m.optString("id", "msg_$i"),
                        role = m.optString("role", "model"),
                        text = m.optString("text", ""),
                    )
                }
            }
        }
    }

    suspend fun zeroSendCommand(
        text: String,
        chatId: String?,
        mode: String,
    ): Result<ZeroCommandResult> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("text", text)
                .put("mode", mode)
            if (!chatId.isNullOrBlank()) payload.put("chatId", chatId)
            val req = reqBuilder("/api/v1/zero/command")
                .post(payload.toString().toRequestBody(jsonMedia))
                .build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                parseZeroCommandResult(JSONObject(body))
            }
        }
    }

    suspend fun zeroSendAudio(
        audioBase64: String,
        mimeType: String,
        chatId: String?,
        mode: String,
    ): Result<ZeroCommandResult> = withContext(Dispatchers.IO) {
        runCatching {
            val audioObj = JSONObject()
                .put("data", audioBase64)
                .put("mimeType", mimeType)
            val payload = JSONObject()
                .put("audioData", audioObj)
                .put("mode", mode)
            if (!chatId.isNullOrBlank()) payload.put("chatId", chatId)
            val req = reqBuilder("/api/v1/zero/audio")
                .post(payload.toString().toRequestBody(jsonMedia))
                .build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                parseZeroCommandResult(JSONObject(body))
            }
        }
    }

    suspend fun zeroPhoneCommand(
        text: String,
        mode: String,
        phoneContext: JSONObject,
        history: List<ZeroMessage>,
    ): Result<ZeroPhoneResult> = withContext(Dispatchers.IO) {
        runCatching {
            val histArr = JSONArray().apply {
                history.takeLast(8).forEach { m ->
                    put(JSONObject().put("role", m.role).put("text", m.text.take(500)))
                }
            }
            val payload = JSONObject()
                .put("text", text)
                .put("mode", mode)
                .put("phoneContext", phoneContext)
                .put("history", histArr)
            val req = reqBuilder("/api/v1/zero/phone/command")
                .post(payload.toString().toRequestBody(jsonMedia))
                .build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                parseZeroPhoneResult(JSONObject(body))
            }
        }
    }

    suspend fun zeroPhoneAudio(
        audioBase64: String,
        mimeType: String,
        mode: String,
        phoneContext: JSONObject,
        history: List<ZeroMessage>,
    ): Result<ZeroPhoneResult> = withContext(Dispatchers.IO) {
        runCatching {
            val histArr = JSONArray().apply {
                history.takeLast(8).forEach { m ->
                    put(JSONObject().put("role", m.role).put("text", m.text.take(500)))
                }
            }
            val payload = JSONObject()
                .put("audioData", JSONObject().put("data", audioBase64).put("mimeType", mimeType))
                .put("mode", mode)
                .put("phoneContext", phoneContext)
                .put("history", histArr)
            val req = reqBuilder("/api/v1/zero/phone/audio")
                .post(payload.toString().toRequestBody(jsonMedia))
                .build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) error(extractError(body, resp.code))
                parseZeroPhoneResult(JSONObject(body))
            }
        }
    }

    private fun parseZeroPhoneResult(o: JSONObject): ZeroPhoneResult {
        val arr = o.optJSONArray("phoneActions") ?: JSONArray()
        val actions = List(arr.length()) { i ->
            val item = arr.optJSONObject(i) ?: JSONObject()
            PhoneAgentAction(
                tool = item.optString("tool", ""),
                args = item.optJSONObject("args") ?: JSONObject(),
            )
        }.filter { it.tool.isNotBlank() }
        return ZeroPhoneResult(
            ok = o.optBoolean("ok", true),
            userTranscript = o.optString("userTranscript", ""),
            reply = o.optString("reply", ""),
            silent = o.optBoolean("silent", false),
            phoneActions = actions,
            engineUsed = o.optString("engineUsed", ""),
        )
    }

    suspend fun zeroSynthesizeTts(text: String, voice: String): Result<ByteArray> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = JSONObject()
                .put("text", text.take(900))
                .put("voice", voice)
                .toString()
            val req = reqBuilder("/api/v1/zero/tts")
                .post(payload.toRequestBody(jsonMedia))
                .build()
            zeroHttpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    val body = resp.body?.string().orEmpty()
                    error(extractError(body, resp.code))
                }
                resp.body?.bytes() ?: ByteArray(0)
            }
        }
    }

    private fun extractError(body: String, code: Int): String {
        return try {
            val o = JSONObject(body)
            o.optString("detail").ifBlank { o.optString("error").ifBlank { "HTTP $code" } }
        } catch (_: Exception) {
            body.ifBlank { "HTTP $code" }
        }
    }

    private fun parseZeroCommandResult(o: JSONObject): ZeroCommandResult {
        val actionsArr = o.optJSONArray("actions") ?: JSONArray()
        val actions = List(actionsArr.length()) { i ->
            val a = actionsArr.optJSONObject(i) ?: JSONObject()
            val tool = a.optString("tool", a.optString("name", "tool"))
            val args = a.optJSONObject("args")?.toString() ?: ""
            ZeroActionBadge(tool = tool, argsSummary = args.take(90))
        }
        val cmdsArr = o.optJSONArray("clientCommands") ?: JSONArray()
        val images = buildList {
            for (i in 0 until cmdsArr.length()) {
                val c = cmdsArr.optJSONObject(i) ?: continue
                if (c.optString("type") == "show_generated_image") {
                    val dataUrl = c.optString("dataUrl")
                    if (dataUrl.isNotBlank()) {
                        add(
                            ZeroGeneratedImage(
                                fileName = c.optString("fileName", "zero_resim.png"),
                                dataUrl = dataUrl,
                            )
                        )
                    }
                }
            }
        }
        return ZeroCommandResult(
            ok = o.optBoolean("ok", true),
            userTranscript = o.optString("userTranscript", ""),
            reply = o.optString("reply", ""),
            silent = o.optBoolean("silent", false),
            actions = actions,
            generatedImages = images,
            engineUsed = o.optString("engineUsed", ""),
        )
    }

    // --- WebSockets ---

    fun openTelemetrySocket(
        onState: (Boolean) -> Unit,
    ): WebSocket {
        val cfg = configProvider()
        val model = encode("${Build.MANUFACTURER} ${Build.MODEL}")
        val ip = encode(PhoneSpecsCollector.getLocalIpv4())
        val url = "${cfg.wsBase}/ws/telemetry?token=${encode(cfg.token)}&device_model=$model&device_ip=$ip"
        return httpClient.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    onState(true)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    onState(false)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    onState(false)
                }
            },
        )
    }

    fun openInputSocket(
        onState: (Boolean) -> Unit,
    ): WebSocket {
        val cfg = configProvider()
        val url = "${cfg.wsBase}/ws/input?token=${encode(cfg.token)}"
        return httpClient.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    onState(true)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    onState(false)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    onState(false)
                }
            },
        )
    }

    fun openScreenSocket(
        scope: CoroutineScope,
        monitorIndex: Int,
        onFrame: (ImageBitmap, Int) -> Unit,
        onStatus: (String) -> Unit,
    ): WebSocket {
        val cfg = configProvider()
        val url = "${cfg.wsBase}/ws/screen?token=${encode(cfg.token)}&monitor_index=$monitorIndex"
        val decoding = AtomicBoolean(false)
        var frameCount = 0
        var lastFpsTs = System.currentTimeMillis()
        var currentFps = 0

        onStatus("Bağlanıyor...")
        return httpClient.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    onStatus("Canlı")
                }

                override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
                    if (!decoding.compareAndSet(false, true)) return
                    val raw = bytes.toByteArray()
                    scope.launch(Dispatchers.Default) {
                        try {
                            val bmp = BitmapFactory.decodeByteArray(raw, 0, raw.size)
                            if (bmp != null) {
                                frameCount++
                                val now = System.currentTimeMillis()
                                if (now - lastFpsTs >= 1000L) {
                                    currentFps = frameCount
                                    frameCount = 0
                                    lastFpsTs = now
                                }
                                onFrame(bmp.asImageBitmap(), currentFps)
                            }
                        } catch (_: Exception) {
                        } finally {
                            decoding.set(false)
                        }
                    }
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    onStatus("Kapalı")
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    onStatus("Bağlantı hatası: ${t.message ?: "kesildi"}")
                }
            },
        )
    }

    fun openCameraSocket(
        onState: (Boolean, String) -> Unit,
    ): WebSocket {
        val cfg = configProvider()
        val url = "${cfg.wsBase}/ws/camera?token=${encode(cfg.token)}"
        return httpClient.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    onState(true, "Kamera PC'ye canlı yayınlanıyor")
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    onState(false, "Kamera yayını durduruldu")
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    onState(false, "Kamera hatası: ${t.message ?: "bağlantı kesildi"}")
                }
            },
        )
    }

    fun sendCameraFrame(ws: WebSocket?, jpegBytes: ByteArray) {
        if (ws == null) return
        if (ws.queueSize() > 512_000L) return
        ws.send(jpegBytes.toByteString())
    }

    private fun parseDisplays(arr: JSONArray?): List<DisplayInfo> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            DisplayInfo(
                id = o.optString("id"),
                name = o.optString("name"),
                width = o.optInt("width", 1920),
                height = o.optInt("height", 1080),
                isPrimary = o.optBoolean("is_primary", false),
            )
        }
    }

    private fun parseFullSpecs(root: JSONObject): PcFullSpecs {
        val cpu = root.optJSONObject("cpu") ?: JSONObject()
        val ram = root.optJSONObject("ram") ?: JSONObject()
        val storage = root.optJSONObject("storage") ?: JSONObject()
        val mb = root.optJSONObject("motherboard") ?: JSONObject()
        val sw = root.optJSONObject("software") ?: JSONObject()
        val net = root.optJSONObject("network") ?: JSONObject()

        val perCoreArr = cpu.optJSONArray("per_core_percent") ?: JSONArray()
        val perCore = List(perCoreArr.length()) { perCoreArr.optDouble(it, 0.0) }

        val loadArr = cpu.optJSONArray("load_avg") ?: JSONArray()
        val loadAvg = List(loadArr.length()) { loadArr.optDouble(it, 0.0) }

        val cacheObj = cpu.optJSONObject("cache") ?: JSONObject()
        val cacheMap = buildMap {
            val keys = cacheObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                put(k.uppercase(), cacheObj.optString(k))
            }
        }

        val ramModArr = ram.optJSONArray("modules") ?: JSONArray()
        val ramModules = List(ramModArr.length()) { i ->
            val o = ramModArr.getJSONObject(i)
            PcRamModule(
                slot = o.optString("slot"),
                manufacturer = o.optString("manufacturer"),
                partNumber = o.optString("part_number"),
                sizeGb = o.optDouble("size_gb", 0.0),
                speedMhz = if (o.isNull("speed_mhz")) null else o.optInt("speed_mhz"),
            )
        }

        val gpusArr = root.optJSONArray("gpus") ?: JSONArray()
        val gpus = List(gpusArr.length()) { i ->
            val o = gpusArr.getJSONObject(i)
            val tempsObj = o.optJSONObject("temps") ?: JSONObject()
            val tMap = buildMap {
                val keys = tempsObj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    put(k, tempsObj.optDouble(k))
                }
            }
            PcGpuInfo(
                name = o.optString("name", "GPU"),
                vendor = o.optString("vendor"),
                driver = o.optString("driver"),
                vramTotalGb = if (o.isNull("vram_total_gb")) null else o.optDouble("vram_total_gb"),
                vramUsedGb = if (o.isNull("vram_used_gb")) null else o.optDouble("vram_used_gb"),
                vramPercent = if (o.isNull("vram_percent")) null else o.optDouble("vram_percent"),
                busyPercent = if (o.isNull("busy_percent")) null else o.optInt("busy_percent"),
                temps = tMap,
            )
        }

        val physArr = storage.optJSONArray("physical_disks") ?: JSONArray()
        val physDisks = List(physArr.length()) { i ->
            val o = physArr.getJSONObject(i)
            PcPhysicalDisk(
                name = o.optString("name"),
                model = o.optString("model"),
                mediaType = o.optString("media_type"),
                transport = o.optString("transport"),
                sizeGb = o.optDouble("size_gb", 0.0),
                serial = o.optString("serial"),
                tempC = if (o.isNull("temp_c")) null else o.optDouble("temp_c"),
            )
        }

        val partArr = storage.optJSONArray("partitions") ?: JSONArray()
        val partitions = List(partArr.length()) { i ->
            val o = partArr.getJSONObject(i)
            PcPartition(
                device = o.optString("device"),
                mountpoint = o.optString("mountpoint"),
                fstype = o.optString("fstype"),
                totalGb = o.optDouble("total_gb", 0.0),
                usedGb = o.optDouble("used_gb", 0.0),
                freeGb = o.optDouble("free_gb", 0.0),
                percent = o.optDouble("percent", 0.0),
            )
        }

        val diskIo = storage.optJSONObject("io") ?: JSONObject()

        val pkgObj = sw.optJSONObject("packages") ?: JSONObject()
        val packages = buildMap {
            val keys = pkgObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                put(k, pkgObj.optInt(k))
            }
        }

        val rtObj = sw.optJSONObject("runtimes") ?: JSONObject()
        val runtimes = buildMap {
            val keys = rtObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                put(k, rtObj.optString(k))
            }
        }

        val nicArr = net.optJSONArray("interfaces") ?: JSONArray()
        val nics = List(nicArr.length()) { i ->
            val o = nicArr.getJSONObject(i)
            PcNetInterface(
                name = o.optString("name"),
                isUp = o.optBoolean("is_up"),
                speedMbps = o.optInt("speed_mbps"),
                ipv4 = o.optString("ipv4"),
                mac = o.optString("mac"),
                sentMb = o.optDouble("bytes_sent_mb", 0.0),
                recvMb = o.optDouble("bytes_recv_mb", 0.0),
            )
        }

        val pciNetArr = net.optJSONArray("pci_devices") ?: JSONArray()
        val pciNet = List(pciNetArr.length()) { pciNetArr.optString(it) }

        val audioArr = root.optJSONArray("audio_devices") ?: JSONArray()
        val audio = List(audioArr.length()) { audioArr.optString(it) }

        val tempObj = root.optJSONObject("temperatures") ?: JSONObject()
        val temps = buildList {
            val keys = tempObj.keys()
            while (keys.hasNext()) {
                val chip = keys.next()
                val arr = tempObj.optJSONArray(chip) ?: continue
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        PcTempSensor(
                            chip = chip,
                            label = o.optString("label", chip),
                            currentC = o.optDouble("current", 0.0),
                        )
                    )
                }
            }
        }

        return PcFullSpecs(
            hostname = root.optString("hostname", "PC"),
            localIp = root.optString("local_ip", "--"),
            uptimeSeconds = root.optLong("uptime_seconds", 0L),
            bootTime = root.optString("boot_time", "--"),
            cpuModel = cpu.optString("model", "--"),
            cpuVendor = cpu.optString("vendor", ""),
            cpuArch = cpu.optString("architecture", ""),
            cpuCoresPhysical = cpu.optInt("cores_physical", 0),
            cpuCoresLogical = cpu.optInt("cores_logical", 0),
            cpuPercent = cpu.optDouble("percent", 0.0),
            cpuPerCore = perCore,
            cpuFreqMhz = if (cpu.isNull("freq_mhz")) null else cpu.optDouble("freq_mhz"),
            cpuFreqMinMhz = if (cpu.isNull("freq_min_mhz")) null else cpu.optDouble("freq_min_mhz"),
            cpuFreqMaxMhz = if (cpu.isNull("freq_max_mhz")) null else cpu.optDouble("freq_max_mhz"),
            cpuCache = cacheMap,
            cpuVirt = cpu.optString("virtualization", ""),
            cpuLoadAvg = loadAvg,
            cpuTempC = if (cpu.isNull("temp_c")) null else cpu.optDouble("temp_c"),
            ramTotalGb = ram.optDouble("total_gb", 0.0),
            ramUsedGb = ram.optDouble("used_gb", 0.0),
            ramAvailableGb = ram.optDouble("available_gb", 0.0),
            ramFreeGb = ram.optDouble("free_gb", 0.0),
            ramCachedGb = ram.optDouble("cached_gb", 0.0),
            ramPercent = ram.optDouble("percent", 0.0),
            swapTotalGb = ram.optDouble("swap_total_gb", 0.0),
            swapUsedGb = ram.optDouble("swap_used_gb", 0.0),
            swapPercent = ram.optDouble("swap_percent", 0.0),
            ramTempC = if (ram.isNull("temp_c")) null else ram.optDouble("temp_c"),
            ramModules = ramModules,
            gpus = gpus,
            displays = parseDisplays(root.optJSONArray("displays")),
            physicalDisks = physDisks,
            partitions = partitions,
            diskReadMb = diskIo.optDouble("read_mb", 0.0),
            diskWriteMb = diskIo.optDouble("write_mb", 0.0),
            sysVendor = mb.optString("sys_vendor", ""),
            productName = mb.optString("product_name", ""),
            boardVendor = mb.optString("board_vendor", ""),
            boardName = mb.optString("board_name", ""),
            biosVendor = mb.optString("bios_vendor", ""),
            biosVersion = mb.optString("bios_version", ""),
            biosDate = mb.optString("bios_date", ""),
            distro = sw.optString("distro", "--"),
            osFamily = sw.optString("os_family", ""),
            kernel = sw.optString("kernel", "--"),
            osVersion = sw.optString("os_version", ""),
            username = sw.optString("username", ""),
            desktopEnv = sw.optString("desktop_env", ""),
            sessionType = sw.optString("session_type", ""),
            shell = sw.optString("shell", ""),
            pythonVersion = sw.optString("python_version", ""),
            processCount = sw.optInt("process_count", 0),
            packages = packages,
            runtimes = runtimes,
            netSentMb = net.optDouble("bytes_sent_mb", 0.0),
            netRecvMb = net.optDouble("bytes_recv_mb", 0.0),
            netInterfaces = nics,
            pciNetDevices = pciNet,
            audioDevices = audio,
            temperatures = temps,
        )
    }
}
