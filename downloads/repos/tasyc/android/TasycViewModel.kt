package com.tasyc.app

import android.app.Application
import android.content.Context
import androidx.compose.ui.graphics.ImageBitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tasyc.app.data.ConnectionConfig
import com.tasyc.app.data.DeckItem
import com.tasyc.app.data.DisplayInfo
import com.tasyc.app.data.HeyZeroWakeWordManager
import com.tasyc.app.data.MediaSessionInfo
import com.tasyc.app.data.PcFullSpecs
import com.tasyc.app.data.PhoneAgentExecutor
import com.tasyc.app.data.PhoneFullSpecs
import com.tasyc.app.data.PhoneSpecsCollector
import com.tasyc.app.data.TasycClient
import com.tasyc.app.data.TransferFile
import com.tasyc.app.data.ZeroActionBadge
import com.tasyc.app.data.ZeroAudioRecorder
import com.tasyc.app.data.ZeroChatSummary
import com.tasyc.app.data.ZeroHealthInfo
import com.tasyc.app.data.ZeroMessage
import com.tasyc.app.data.ZeroOrbState
import com.tasyc.app.data.ZeroTarget
import com.tasyc.app.data.ZeroTtsPlayer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.WebSocket
import org.json.JSONObject
import java.util.UUID

class TasycViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences("tasyc_prefs", Context.MODE_PRIVATE)

    private val _config = MutableStateFlow(
        ConnectionConfig(
            host = prefs.getString("host", "192.168.1.103") ?: "192.168.1.103",
            port = prefs.getInt("port", 8765),
            token = prefs.getString("token", "YOUR_PAIRING_TOKEN") ?: "YOUR_PAIRING_TOKEN",
            useUsb = prefs.getBoolean("use_usb", false),
        )
    )
    val config: StateFlow<ConnectionConfig> = _config.asStateFlow()

    val client = TasycClient { _config.value }

    private val _connected = MutableStateFlow(false)
    val connected: StateFlow<Boolean> = _connected.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    private val _pcSpecs = MutableStateFlow<PcFullSpecs?>(null)
    val pcSpecs: StateFlow<PcFullSpecs?> = _pcSpecs.asStateFlow()

    private val _pcSpecsError = MutableStateFlow<String?>(null)
    val pcSpecsError: StateFlow<String?> = _pcSpecsError.asStateFlow()

    private val _phoneSpecs = MutableStateFlow(PhoneSpecsCollector.collect(application))
    val phoneSpecs: StateFlow<PhoneFullSpecs> = _phoneSpecs.asStateFlow()

    private val _displays = MutableStateFlow<List<DisplayInfo>>(emptyList())
    val displays: StateFlow<List<DisplayInfo>> = _displays.asStateFlow()

    private val _mediaSessions = MutableStateFlow<List<MediaSessionInfo>>(emptyList())
    val mediaSessions: StateFlow<List<MediaSessionInfo>> = _mediaSessions.asStateFlow()

    private val _deckItems = MutableStateFlow<List<DeckItem>>(emptyList())
    val deckItems: StateFlow<List<DeckItem>> = _deckItems.asStateFlow()

    private val _transferFiles = MutableStateFlow<List<TransferFile>>(emptyList())
    val transferFiles: StateFlow<List<TransferFile>> = _transferFiles.asStateFlow()

    private val _clipboardText = MutableStateFlow("")
    val clipboardText: StateFlow<String> = _clipboardText.asStateFlow()

    // Desktop mirror state (inside Fare & Klavye)
    private val _screenActive = MutableStateFlow(false)
    val screenActive: StateFlow<Boolean> = _screenActive.asStateFlow()

    private val _screenMonitorIndex = MutableStateFlow(1)
    val screenMonitorIndex: StateFlow<Int> = _screenMonitorIndex.asStateFlow()

    private val _screenFrame = MutableStateFlow<ImageBitmap?>(null)
    val screenFrame: StateFlow<ImageBitmap?> = _screenFrame.asStateFlow()

    private val _screenStatus = MutableStateFlow("Kapalı")
    val screenStatus: StateFlow<String> = _screenStatus.asStateFlow()

    private val _screenFps = MutableStateFlow(0)
    val screenFps: StateFlow<Int> = _screenFps.asStateFlow()

    // Input socket state
    private val _inputReady = MutableStateFlow(false)
    val inputReady: StateFlow<Boolean> = _inputReady.asStateFlow()

    // Shutdown countdown state
    private val _shutdownCountdown = MutableStateFlow<Int?>(null)
    val shutdownCountdown: StateFlow<Int?> = _shutdownCountdown.asStateFlow()
    private var countdownJob: Job? = null

    // Camera bridge state
    private val _cameraStreaming = MutableStateFlow(false)
    val cameraStreaming: StateFlow<Boolean> = _cameraStreaming.asStateFlow()

    private val _cameraStatus = MutableStateFlow("Kapalı")
    val cameraStatus: StateFlow<String> = _cameraStatus.asStateFlow()

    // Zero AI state
    private val zeroRecorder = ZeroAudioRecorder(application)
    private val zeroTtsPlayer = ZeroTtsPlayer(application)
    private var amplitudeJob: Job? = null

    private val _zeroOnline = MutableStateFlow(false)
    val zeroOnline: StateFlow<Boolean> = _zeroOnline.asStateFlow()

    private val _zeroHealth = MutableStateFlow<ZeroHealthInfo?>(null)
    val zeroHealth: StateFlow<ZeroHealthInfo?> = _zeroHealth.asStateFlow()

    private val _zeroChats = MutableStateFlow<List<ZeroChatSummary>>(emptyList())
    val zeroChats: StateFlow<List<ZeroChatSummary>> = _zeroChats.asStateFlow()

    private val _zeroActiveChatId = MutableStateFlow<String?>(null)
    val zeroActiveChatId: StateFlow<String?> = _zeroActiveChatId.asStateFlow()

    private val _zeroMessages = MutableStateFlow<List<ZeroMessage>>(emptyList())
    val zeroMessages: StateFlow<List<ZeroMessage>> = _zeroMessages.asStateFlow()

    private val _zeroPhoneMessages = MutableStateFlow<List<ZeroMessage>>(emptyList())
    val zeroPhoneMessages: StateFlow<List<ZeroMessage>> = _zeroPhoneMessages.asStateFlow()

    private val _zeroTarget = MutableStateFlow(ZeroTarget.PC)
    val zeroTarget: StateFlow<ZeroTarget> = _zeroTarget.asStateFlow()

    private val _zeroMode = MutableStateFlow(prefs.getString("zero_mode", "assistant") ?: "assistant")
    val zeroMode: StateFlow<String> = _zeroMode.asStateFlow()

    private val _zeroVoice = MutableStateFlow(prefs.getString("zero_voice", "emel") ?: "emel")
    val zeroVoice: StateFlow<String> = _zeroVoice.asStateFlow()

    private val _zeroAutoSpeak = MutableStateFlow(prefs.getBoolean("zero_auto_speak", true))
    val zeroAutoSpeak: StateFlow<Boolean> = _zeroAutoSpeak.asStateFlow()

    private val _zeroOrbState = MutableStateFlow(ZeroOrbState.IDLE)
    val zeroOrbState: StateFlow<ZeroOrbState> = _zeroOrbState.asStateFlow()

    private val _zeroAmplitude = MutableStateFlow(0f)
    val zeroAmplitude: StateFlow<Float> = _zeroAmplitude.asStateFlow()

    private val _zeroStatusText = MutableStateFlow("Konuşmak için küreye dokunun")
    val zeroStatusText: StateFlow<String> = _zeroStatusText.asStateFlow()

    private val _heyZeroEnabled = MutableStateFlow(prefs.getBoolean("hey_zero_enabled", true))
    val heyZeroEnabled: StateFlow<Boolean> = _heyZeroEnabled.asStateFlow()

    private val _heyZeroListening = MutableStateFlow(false)
    val heyZeroListening: StateFlow<Boolean> = _heyZeroListening.asStateFlow()

    private val heyZeroManager: HeyZeroWakeWordManager = HeyZeroWakeWordManager(
        context = application,
        onWakeDetected = { cmdAfterWake, transcript ->
            if (!cmdAfterWake.isNullOrBlank()) {
                _zeroStatusText.value = "🟢 Hey Zero: \"$cmdAfterWake\""
                sendZeroTextCommand(cmdAfterWake)
            } else {
                _zeroOrbState.value = ZeroOrbState.LISTENING
                _zeroStatusText.value = "🟢 Hey Zero algılandı! Komutunuzu söyleyin..."
            }
        },
        onFollowUpCommand = { cmd ->
            _zeroStatusText.value = "🟢 Komut: \"$cmd\""
            sendZeroTextCommand(cmd)
        },
        onListeningChanged = { active, awaitingCmd ->
            _heyZeroListening.value = active
            if (awaitingCmd) {
                _zeroOrbState.value = ZeroOrbState.LISTENING
                _zeroStatusText.value = "🟢 Dinliyor — komutunuzu söyleyin..."
            } else if (active && _zeroOrbState.value == ZeroOrbState.IDLE) {
                val tgt = if (_zeroTarget.value == ZeroTarget.PHONE) "Telefon" else "PC"
                _zeroStatusText.value = "🟢 \"Hey Zero\" aktif ($tgt)"
            } else if (!active && _zeroOrbState.value == ZeroOrbState.LISTENING && !zeroRecorder.isRecording) {
                _zeroOrbState.value = ZeroOrbState.IDLE
            }
        },
        onStatusNote = { note ->
            _zeroStatusText.value = note
        },
    )

    private var telemetryWs: WebSocket? = null
    private var inputWs: WebSocket? = null
    private var screenWs: WebSocket? = null
    private var cameraWs: WebSocket? = null

    init {
        connectAll()
        if (_heyZeroEnabled.value && heyZeroManager.hasMicPermission()) {
            heyZeroManager.start()
        }
    }

    fun clearMessage() {
        _statusMessage.value = null
    }

    fun showMessage(msg: String) {
        _statusMessage.value = msg
    }

    fun updateConfig(host: String, port: Int, token: String, useUsb: Boolean) {
        val clean = ConnectionConfig(
            host = host.trim().ifBlank { "192.168.1.103" },
            port = port.coerceIn(1, 65535),
            token = token.trim(),
            useUsb = useUsb,
        )
        _config.value = clean
        prefs.edit()
            .putString("host", clean.host)
            .putInt("port", clean.port)
            .putString("token", clean.token)
            .putBoolean("use_usb", clean.useUsb)
            .apply()
        connectAll()
    }

    fun toggleUsbMode(useUsb: Boolean) {
        val cur = _config.value
        updateConfig(cur.host, cur.port, cur.token, useUsb)
    }

    fun connectAll() {
        telemetryWs?.close(1000, "reconnect")
        telemetryWs = client.openTelemetrySocket { isOpen ->
            _connected.value = isOpen
            if (isOpen) {
                refreshPcSpecs(true)
                refreshControlData()
            }
        }
        reconnectInputSocket()
        refreshPcSpecs(false)
    }

    fun disconnectAll() {
        stopScreenMirror()
        stopCameraStream()
        inputWs?.close(1000, "disconnect")
        inputWs = null
        _inputReady.value = false
        telemetryWs?.close(1000, "disconnect")
        telemetryWs = null
        _connected.value = false
        viewModelScope.launch {
            client.disconnectPhone()
            showMessage("PC bağlantısı kesildi.")
        }
    }

    fun reconnectInputSocket() {
        inputWs?.close(1000, "reconnect")
        inputWs = client.openInputSocket { ready ->
            _inputReady.value = ready
        }
    }

    private fun ensureInputWs(): WebSocket {
        val current = inputWs
        if (current != null && _inputReady.value) return current
        val created = client.openInputSocket { ready -> _inputReady.value = ready }
        inputWs = created
        return created
    }

    fun sendMouseMove(dx: Int, dy: Int) {
        if (dx == 0 && dy == 0) return
        val json = JSONObject().put("type", "move").put("dx", dx).put("dy", dy).toString()
        ensureInputWs().send(json)
    }

    fun sendMouseClick(button: String) {
        val json = JSONObject().put("type", "click").put("button", button).toString()
        ensureInputWs().send(json)
    }

    fun sendMouseScroll(delta: Int) {
        val json = JSONObject().put("type", "scroll").put("delta", delta).toString()
        ensureInputWs().send(json)
    }

    fun sendKeyboardText(text: String) {
        if (text.isEmpty()) return
        val json = JSONObject().put("type", "text").put("text", text).toString()
        ensureInputWs().send(json)
    }

    fun sendSpecialKey(key: String) {
        val json = JSONObject().put("type", "key").put("key", key).toString()
        ensureInputWs().send(json)
    }

    // --- Desktop Screen Mirror (integrated into Fare & Klavye) ---

    fun startScreenMirror(monitorIndex: Int = _screenMonitorIndex.value) {
        _screenMonitorIndex.value = monitorIndex
        screenWs?.close(1000, "restart")
        _screenActive.value = true
        _screenFps.value = 0
        screenWs = client.openScreenSocket(
            scope = viewModelScope,
            monitorIndex = monitorIndex,
            onFrame = { img, fps ->
                _screenFrame.value = img
                _screenFps.value = fps
                _screenStatus.value = if (fps > 0) "Canlı • $fps FPS" else "Canlı"
            },
            onStatus = { st ->
                _screenStatus.value = st
            },
        )
    }

    fun stopScreenMirror() {
        screenWs?.close(1000, "stopped")
        screenWs = null
        _screenActive.value = false
        _screenStatus.value = "Kapalı"
        _screenFps.value = 0
    }

    fun switchScreenMonitor(monitorIndex: Int) {
        _screenMonitorIndex.value = monitorIndex
        if (_screenActive.value) {
            startScreenMirror(monitorIndex)
        }
    }

    // --- Specs ---

    fun refreshPcSpecs(forceRefresh: Boolean = false) {
        viewModelScope.launch {
            client.fetchPcFullSpecs(forceRefresh)
                .onSuccess {
                    _pcSpecs.value = it
                    _pcSpecsError.value = null
                    _connected.value = true
                    if (it.displays.isNotEmpty()) _displays.value = it.displays
                }
                .onFailure {
                    _pcSpecsError.value = it.message ?: "PC'ye ulaşılamadı"
                }
        }
    }

    fun refreshPhoneSpecs() {
        viewModelScope.launch(Dispatchers.Default) {
            _phoneSpecs.value = PhoneSpecsCollector.collect(getApplication())
        }
    }

    // --- Power & Session ---

    fun runSessionAction(action: String, okText: String) {
        viewModelScope.launch {
            client.postSessionAction(action)
                .onSuccess { showMessage(okText) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun shutdownPc(delaySeconds: Int) {
        viewModelScope.launch {
            client.shutdownPc(delaySeconds)
                .onSuccess { msg ->
                    showMessage(msg)
                    startCountdown(delaySeconds)
                }
                .onFailure { showMessage("Kapatma hatası: ${it.message}") }
        }
    }

    fun rebootPc(delaySeconds: Int) {
        viewModelScope.launch {
            client.rebootPc(delaySeconds)
                .onSuccess { msg ->
                    showMessage(msg)
                    startCountdown(delaySeconds)
                }
                .onFailure { showMessage("Yeniden başlatma hatası: ${it.message}") }
        }
    }

    fun cancelShutdownPc() {
        countdownJob?.cancel()
        _shutdownCountdown.value = null
        viewModelScope.launch {
            client.cancelShutdownPc()
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("İptal hatası: ${it.message}") }
        }
    }

    private fun startCountdown(seconds: Int) {
        countdownJob?.cancel()
        if (seconds <= 0) {
            _shutdownCountdown.value = null
            return
        }
        countdownJob = viewModelScope.launch {
            for (left in seconds downTo 1) {
                _shutdownCountdown.value = left
                delay(1000L)
            }
            _shutdownCountdown.value = null
        }
    }

    // --- Control Data (Media, Deck, Displays) ---

    fun refreshControlData() {
        viewModelScope.launch {
            client.fetchDisplays().onSuccess { _displays.value = it }
            client.fetchMediaSessions().onSuccess { _mediaSessions.value = it }
            client.fetchDeckItems().onSuccess { _deckItems.value = it }
        }
    }

    fun setDisplayMode(mode: String) {
        viewModelScope.launch {
            client.setDisplayMode(mode)
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun sendMediaAction(action: String, sessionId: String? = null) {
        viewModelScope.launch {
            client.sendMediaAction(action, sessionId)
                .onFailure { showMessage("Medya hatası: ${it.message}") }
        }
    }

    fun triggerDeck(id: String) {
        viewModelScope.launch {
            client.triggerDeckItem(id)
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    // --- Camera & Phone Bridge ---

    fun startCameraStream() {
        cameraWs?.close(1000, "restart")
        _cameraStreaming.value = true
        _cameraStatus.value = "Bağlanıyor..."
        cameraWs = client.openCameraSocket { ok, status ->
            _cameraStreaming.value = ok
            _cameraStatus.value = status
        }
    }

    fun stopCameraStream() {
        cameraWs?.close(1000, "stop")
        cameraWs = null
        _cameraStreaming.value = false
        _cameraStatus.value = "Kapalı"
    }

    fun publishCameraJpeg(bytes: ByteArray) {
        if (_cameraStreaming.value) {
            client.sendCameraFrame(cameraWs, bytes)
        }
    }

    fun launchCameraDesktop() {
        viewModelScope.launch {
            client.launchCameraDesktop()
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun closeCameraDesktop() {
        viewModelScope.launch {
            client.closeCameraDesktop()
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun launchPhoneDesktop(turnScreenOff: Boolean, record: Boolean) {
        viewModelScope.launch {
            client.launchPhoneDesktop(turnScreenOff, record)
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun closePhoneDesktop() {
        viewModelScope.launch {
            client.closePhoneDesktop()
                .onSuccess { showMessage(it) }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    fun takePhoneScreenshot() {
        viewModelScope.launch {
            client.takePhoneScreenshotOnPc()
                .onSuccess { showMessage("Ekran görüntüsü PC'ye kaydedildi: $it") }
                .onFailure { showMessage("Hata: ${it.message}") }
        }
    }

    // --- Transfer & Clipboard ---

    fun pullClipboard(onReceived: ((String) -> Unit)? = null) {
        viewModelScope.launch {
            client.getClipboard()
                .onSuccess {
                    _clipboardText.value = it
                    onReceived?.invoke(it)
                    showMessage("PC panosu alındı ve telefon panosuna kopyalandı.")
                }
                .onFailure { showMessage("Pano hatası: ${it.message}") }
        }
    }

    fun downloadFileFromPc(filename: String, onBytes: (ByteArray) -> Unit) {
        viewModelScope.launch {
            showMessage("İndiriliyor: $filename")
            client.downloadFile(filename)
                .onSuccess { bytes -> onBytes(bytes) }
                .onFailure { showMessage("İndirme hatası: ${it.message}") }
        }
    }

    fun pushClipboard(text: String) {
        viewModelScope.launch {
            client.setClipboard(text)
                .onSuccess { showMessage("PC panosuna gönderildi.") }
                .onFailure { showMessage("Pano hatası: ${it.message}") }
        }
    }

    fun refreshTransferFiles() {
        viewModelScope.launch {
            client.listTransferFiles()
                .onSuccess { _transferFiles.value = it }
                .onFailure { showMessage("Dosyalar alınamadı: ${it.message}") }
        }
    }

    fun uploadFileToPc(filename: String, bytes: ByteArray) {
        viewModelScope.launch {
            client.uploadFile(filename, bytes)
                .onSuccess {
                    showMessage("PC'ye yüklendi: $it")
                    refreshTransferFiles()
                }
                .onFailure { showMessage("Yükleme hatası: ${it.message}") }
        }
    }

    // --- Zero AI Voice Assistant ---

    fun setZeroTarget(target: ZeroTarget) {
        _zeroTarget.value = target
        if (_heyZeroEnabled.value && _zeroOrbState.value == ZeroOrbState.IDLE) {
            val tgt = if (target == ZeroTarget.PHONE) "Telefon" else "PC"
            _zeroStatusText.value = "🟢 \"Hey Zero\" aktif ($tgt)"
        }
    }

    fun setHeyZeroEnabled(enabled: Boolean) {
        _heyZeroEnabled.value = enabled
        prefs.edit().putBoolean("hey_zero_enabled", enabled).apply()
        if (enabled) {
            if (heyZeroManager.hasMicPermission()) {
                if (_zeroOrbState.value == ZeroOrbState.IDLE) {
                    heyZeroManager.start()
                }
                showMessage("🟢 \"Hey Zero\" aktif edildi (PC & Telefon).")
            } else {
                showMessage("Hey Zero için mikrofon izni gerekli.")
            }
        } else {
            heyZeroManager.stop()
            if (_zeroOrbState.value == ZeroOrbState.IDLE) {
                _zeroStatusText.value = "Konuşmak için küreye dokunun"
            }
            showMessage("⚪ \"Hey Zero\" kapatıldı.")
        }
    }

    fun onAppForegroundChanged(inForeground: Boolean) {
        if (!_heyZeroEnabled.value) return
        if (inForeground) {
            if (heyZeroManager.hasMicPermission() && _zeroOrbState.value == ZeroOrbState.IDLE) {
                heyZeroManager.start()
            }
        } else {
            heyZeroManager.pause()
        }
    }

    private fun resumeHeyZeroIfNeeded() {
        if (_heyZeroEnabled.value && heyZeroManager.hasMicPermission()) {
            val tgt = if (_zeroTarget.value == ZeroTarget.PHONE) "Telefon" else "PC"
            _zeroStatusText.value = "🟢 \"Hey Zero\" aktif ($tgt)"
            heyZeroManager.resume(550L)
        } else {
            _zeroStatusText.value = "Hazır • Konuşmak için dokunun"
        }
    }

    fun clearZeroPhoneMessages() {
        _zeroPhoneMessages.value = emptyList()
    }

    fun setZeroMode(mode: String) {
        _zeroMode.value = mode
        prefs.edit().putString("zero_mode", mode).apply()
    }

    fun setZeroVoice(voice: String) {
        _zeroVoice.value = voice
        prefs.edit().putString("zero_voice", voice).apply()
    }

    fun setZeroAutoSpeak(enabled: Boolean) {
        _zeroAutoSpeak.value = enabled
        prefs.edit().putBoolean("zero_auto_speak", enabled).apply()
        if (!enabled) stopZeroSpeaking()
    }

    fun refreshZeroHealthAndChats(loadMessagesIfEmpty: Boolean = true) {
        viewModelScope.launch {
            client.zeroHealth()
                .onSuccess { h ->
                    _zeroHealth.value = h
                    _zeroOnline.value = h.ok
                    if (_zeroOrbState.value == ZeroOrbState.ERROR) {
                        _zeroOrbState.value = ZeroOrbState.IDLE
                        _zeroStatusText.value = "Konuşmak için küreye dokunun"
                    }
                }
                .onFailure { err ->
                    _zeroOnline.value = false
                    _zeroStatusText.value = "Zero erişilemiyor: ${err.message}"
                }

            client.zeroListChats()
                .onSuccess { chats ->
                    _zeroChats.value = chats
                    val currentId = _zeroActiveChatId.value
                    val chosen = chats.firstOrNull { it.id == currentId } ?: chats.firstOrNull()
                    if (chosen != null && (currentId == null || (loadMessagesIfEmpty && _zeroMessages.value.isEmpty()))) {
                        selectZeroChat(chosen.id)
                    }
                }
        }
    }

    fun selectZeroChat(chatId: String) {
        _zeroActiveChatId.value = chatId
        viewModelScope.launch {
            client.zeroGetChatMessages(chatId)
                .onSuccess { msgs ->
                    _zeroMessages.value = msgs
                }
                .onFailure { err ->
                    showMessage("Sohbet yüklenemedi: ${err.message}")
                }
        }
    }

    fun createNewZeroChat() {
        viewModelScope.launch {
            client.zeroCreateChat(title = "Tasyc Sohbeti", mode = _zeroMode.value)
                .onSuccess { created ->
                    _zeroActiveChatId.value = created.id
                    _zeroMessages.value = emptyList()
                    refreshZeroHealthAndChats(loadMessagesIfEmpty = false)
                    showMessage("Yeni Zero sohbeti açıldı.")
                }
                .onFailure { err ->
                    showMessage("Sohbet açılamadı: ${err.message}")
                }
        }
    }

    fun stopZeroSpeaking() {
        zeroTtsPlayer.stop()
        if (_zeroOrbState.value == ZeroOrbState.SPEAKING) {
            _zeroOrbState.value = ZeroOrbState.IDLE
            resumeHeyZeroIfNeeded()
        }
    }

    fun toggleZeroRecording() {
        if (_zeroOrbState.value == ZeroOrbState.THINKING) return
        if (_zeroOrbState.value == ZeroOrbState.SPEAKING) {
            stopZeroSpeaking()
            return
        }
        if (zeroRecorder.isRecording) {
            finishZeroRecordingAndSend()
        } else {
            startZeroRecording()
        }
    }

    private fun startZeroRecording() {
        heyZeroManager.pause()
        zeroTtsPlayer.stop()
        zeroRecorder.start()
            .onSuccess {
                _zeroOrbState.value = ZeroOrbState.LISTENING
                _zeroStatusText.value = "Dinliyor... Bitirmek için tekrar dokunun"
                amplitudeJob?.cancel()
                amplitudeJob = viewModelScope.launch {
                    while (zeroRecorder.isRecording) {
                        _zeroAmplitude.value = zeroRecorder.readNormalizedAmplitude()
                        delay(70L)
                    }
                    _zeroAmplitude.value = 0f
                }
            }
            .onFailure { err ->
                _zeroOrbState.value = ZeroOrbState.ERROR
                _zeroStatusText.value = "Mikrofon başlatılamadı: ${err.message}"
                showMessage("Mikrofon hatası: ${err.message}")
            }
    }

    private fun finishZeroRecordingAndSend() {
        amplitudeJob?.cancel()
        _zeroAmplitude.value = 0f
        val recResult = zeroRecorder.stopAndReadBase64()
        recResult.onFailure { err ->
            _zeroOrbState.value = ZeroOrbState.IDLE
            _zeroStatusText.value = err.message ?: "Ses kaydedilemedi"
            return
        }
        val (audioB64, mimeType) = recResult.getOrThrow()
        val target = _zeroTarget.value
        _zeroOrbState.value = ZeroOrbState.THINKING
        _zeroStatusText.value = if (target == ZeroTarget.PHONE) "Zero telefon komutunu analiz ediyor..." else "Zero sesini analiz ediyor..."

        viewModelScope.launch {
            if (target == ZeroTarget.PHONE) {
                val ctx = kotlinx.coroutines.withContext(Dispatchers.Default) {
                    PhoneAgentExecutor.buildPhoneContext(getApplication())
                }
                client.zeroPhoneAudio(
                    audioBase64 = audioB64,
                    mimeType = mimeType,
                    mode = _zeroMode.value,
                    phoneContext = ctx,
                    history = _zeroPhoneMessages.value,
                ).onSuccess { res ->
                    _zeroOnline.value = true
                    if (res.silent) {
                        _zeroOrbState.value = ZeroOrbState.IDLE
                        _zeroStatusText.value = "Sessizlik algılandı, tekrar konuşun"
                        return@onSuccess
                    }
                    val execNotes = if (res.phoneActions.isNotEmpty()) {
                        PhoneAgentExecutor.executeActions(getApplication(), res.phoneActions)
                    } else emptyList()
                    val badges = res.phoneActions.map { ZeroActionBadge(it.tool, it.args.toString().take(80)) }
                    val userText = res.userTranscript.ifBlank { "🎙️ [Sesli komut]" }
                    val replyText = res.reply.ifBlank { execNotes.joinToString(" • ").ifBlank { "Tamamlandı." } }
                    _zeroPhoneMessages.value = _zeroPhoneMessages.value + listOf(
                        ZeroMessage(id = UUID.randomUUID().toString(), role = "user", text = userText),
                        ZeroMessage(
                            id = UUID.randomUUID().toString(),
                            role = "model",
                            text = replyText,
                            actions = badges,
                            engineUsed = res.engineUsed,
                        ),
                    )
                    if (_zeroAutoSpeak.value && replyText.isNotBlank()) {
                        speakZeroText(replyText)
                    } else {
                        _zeroOrbState.value = ZeroOrbState.IDLE
                        resumeHeyZeroIfNeeded()
                    }
                }.onFailure { err ->
                    _zeroOrbState.value = ZeroOrbState.ERROR
                    _zeroStatusText.value = "Telefon Zero hatası: ${err.message}"
                    showMessage("Zero telefon ses hatası: ${err.message}")
                    heyZeroManager.resume(1200L)
                }
                return@launch
            }

            client.zeroSendAudio(
                audioBase64 = audioB64,
                mimeType = mimeType,
                chatId = _zeroActiveChatId.value,
                mode = _zeroMode.value,
            ).onSuccess { res ->
                _zeroOnline.value = true
                if (res.silent) {
                    _zeroOrbState.value = ZeroOrbState.IDLE
                    _zeroStatusText.value = "Sessizlik algılandı, tekrar konuşun"
                    heyZeroManager.resume(700L)
                    return@onSuccess
                }
                val userText = res.userTranscript.ifBlank { "🎙️ [Sesli komut]" }
                val newMsgs = _zeroMessages.value + listOf(
                    ZeroMessage(id = UUID.randomUUID().toString(), role = "user", text = userText),
                    ZeroMessage(
                        id = UUID.randomUUID().toString(),
                        role = "model",
                        text = res.reply.ifBlank { "Tamamlandı." },
                        actions = res.actions,
                        generatedImages = res.generatedImages,
                        engineUsed = res.engineUsed,
                    ),
                )
                _zeroMessages.value = newMsgs
                refreshZeroHealthAndChats(loadMessagesIfEmpty = false)
                if (_zeroAutoSpeak.value && res.reply.isNotBlank()) {
                    speakZeroText(res.reply)
                } else {
                    _zeroOrbState.value = ZeroOrbState.IDLE
                    resumeHeyZeroIfNeeded()
                }
            }.onFailure { err ->
                _zeroOrbState.value = ZeroOrbState.ERROR
                _zeroStatusText.value = "Hata: ${err.message}"
                showMessage("Zero ses hatası: ${err.message}")
                heyZeroManager.resume(1200L)
            }
        }
    }

    fun sendZeroTextCommand(rawText: String) {
        val text = rawText.trim()
        if (text.isEmpty() || _zeroOrbState.value == ZeroOrbState.THINKING) return
        heyZeroManager.pause()
        stopZeroSpeaking()
        if (zeroRecorder.isRecording) {
            amplitudeJob?.cancel()
            zeroRecorder.cancel()
        }

        val target = _zeroTarget.value
        if (target == ZeroTarget.PHONE) {
            _zeroPhoneMessages.value = _zeroPhoneMessages.value + ZeroMessage(
                id = UUID.randomUUID().toString(),
                role = "user",
                text = text,
            )
            _zeroOrbState.value = ZeroOrbState.THINKING
            _zeroStatusText.value = "Zero telefonda uyguluyor..."

            viewModelScope.launch {
                val ctx = kotlinx.coroutines.withContext(Dispatchers.Default) {
                    PhoneAgentExecutor.buildPhoneContext(getApplication())
                }
                client.zeroPhoneCommand(
                    text = text,
                    mode = _zeroMode.value,
                    phoneContext = ctx,
                    history = _zeroPhoneMessages.value,
                ).onSuccess { res ->
                    _zeroOnline.value = true
                    val execNotes = if (res.phoneActions.isNotEmpty()) {
                        PhoneAgentExecutor.executeActions(getApplication(), res.phoneActions)
                    } else emptyList()
                    val badges = res.phoneActions.map { ZeroActionBadge(it.tool, it.args.toString().take(80)) }
                    val reply = res.reply.ifBlank { execNotes.joinToString(" • ").ifBlank { "Tamamlandı." } }
                    _zeroPhoneMessages.value = _zeroPhoneMessages.value + ZeroMessage(
                        id = UUID.randomUUID().toString(),
                        role = "model",
                        text = reply,
                        actions = badges,
                        engineUsed = res.engineUsed,
                    )
                    if (_zeroAutoSpeak.value && reply.isNotBlank()) {
                        speakZeroText(reply)
                    } else {
                        _zeroOrbState.value = ZeroOrbState.IDLE
                        resumeHeyZeroIfNeeded()
                    }
                }.onFailure { err ->
                    val offline = PhoneAgentExecutor.tryOfflineFallback(getApplication(), text)
                    if (offline != null) {
                        _zeroPhoneMessages.value = _zeroPhoneMessages.value + ZeroMessage(
                            id = UUID.randomUUID().toString(),
                            role = "model",
                            text = offline.first,
                            actions = offline.second,
                            engineUsed = "offline-local",
                        )
                        _zeroOrbState.value = ZeroOrbState.IDLE
                        resumeHeyZeroIfNeeded()
                    } else {
                        _zeroOrbState.value = ZeroOrbState.ERROR
                        _zeroStatusText.value = "Hata: ${err.message}"
                        showMessage("Zero telefon komutu hatası: ${err.message}")
                        heyZeroManager.resume(1200L)
                    }
                }
            }
            return
        }

        _zeroMessages.value = _zeroMessages.value + ZeroMessage(
            id = UUID.randomUUID().toString(),
            role = "user",
            text = text,
        )
        _zeroOrbState.value = ZeroOrbState.THINKING
        _zeroStatusText.value = "Zero düşünüyor..."

        viewModelScope.launch {
            client.zeroSendCommand(
                text = text,
                chatId = _zeroActiveChatId.value,
                mode = _zeroMode.value,
            ).onSuccess { res ->
                _zeroOnline.value = true
                val reply = res.reply.ifBlank { "Tamamlandı." }
                _zeroMessages.value = _zeroMessages.value + ZeroMessage(
                    id = UUID.randomUUID().toString(),
                    role = "model",
                    text = reply,
                    actions = res.actions,
                    generatedImages = res.generatedImages,
                    engineUsed = res.engineUsed,
                )
                refreshZeroHealthAndChats(loadMessagesIfEmpty = false)
                if (_zeroAutoSpeak.value && reply.isNotBlank()) {
                    speakZeroText(reply)
                } else {
                    _zeroOrbState.value = ZeroOrbState.IDLE
                    resumeHeyZeroIfNeeded()
                }
            }.onFailure { err ->
                _zeroOrbState.value = ZeroOrbState.ERROR
                _zeroStatusText.value = "Hata: ${err.message}"
                showMessage("Zero komut hatası: ${err.message}")
                heyZeroManager.resume(1200L)
            }
        }
    }

    fun speakZeroText(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        heyZeroManager.pause()
        viewModelScope.launch {
            _zeroOrbState.value = ZeroOrbState.SPEAKING
            _zeroStatusText.value = "Zero konuşuyor (${if (_zeroVoice.value == "ahmet") "Ahmet" else "Emel"})..."
            client.zeroSynthesizeTts(clean, _zeroVoice.value)
                .onSuccess { mp3 ->
                    zeroTtsPlayer.playMp3(
                        mp3Bytes = mp3,
                        onStart = {
                            _zeroOrbState.value = ZeroOrbState.SPEAKING
                        },
                        onFinished = {
                            if (_zeroOrbState.value == ZeroOrbState.SPEAKING) {
                                _zeroOrbState.value = ZeroOrbState.IDLE
                                resumeHeyZeroIfNeeded()
                            }
                        },
                        onError = { msg ->
                            _zeroOrbState.value = ZeroOrbState.IDLE
                            _zeroStatusText.value = msg
                            heyZeroManager.resume(800L)
                        },
                    )
                }
                .onFailure { err ->
                    _zeroOrbState.value = ZeroOrbState.IDLE
                    _zeroStatusText.value = "TTS hatası: ${err.message}"
                    heyZeroManager.resume(800L)
                }
        }
    }

    override fun onCleared() {
        heyZeroManager.stop()
        amplitudeJob?.cancel()
        zeroRecorder.cancel()
        zeroTtsPlayer.stop()
        stopScreenMirror()
        stopCameraStream()
        inputWs?.close(1000, "cleared")
        telemetryWs?.close(1000, "cleared")
        super.onCleared()
    }
}
