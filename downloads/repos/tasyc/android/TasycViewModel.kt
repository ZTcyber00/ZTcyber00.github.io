package com.tasyc.app

import android.app.Application
import android.content.Context
import androidx.compose.ui.graphics.ImageBitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tasyc.app.data.ConnectionConfig
import com.tasyc.app.data.DeckItem
import com.tasyc.app.data.DisplayInfo
import com.tasyc.app.data.MediaSessionInfo
import com.tasyc.app.data.PcFullSpecs
import com.tasyc.app.data.PhoneFullSpecs
import com.tasyc.app.data.PhoneSpecsCollector
import com.tasyc.app.data.TasycClient
import com.tasyc.app.data.TransferFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.WebSocket
import org.json.JSONObject

class TasycViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = application.getSharedPreferences("tasyc_prefs", Context.MODE_PRIVATE)

    private val _config = MutableStateFlow(
        ConnectionConfig(
            host = prefs.getString("host", "192.168.1.103") ?: "192.168.1.103",
            port = prefs.getInt("port", 8765),
            token = prefs.getString("token", "mUYBeolXnSIt9KMF2xn-S0EUbnCtAiRp") ?: "mUYBeolXnSIt9KMF2xn-S0EUbnCtAiRp",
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

    private var telemetryWs: WebSocket? = null
    private var inputWs: WebSocket? = null
    private var screenWs: WebSocket? = null
    private var cameraWs: WebSocket? = null

    init {
        connectAll()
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

    fun launchPhoneDesktop(turnScreenOff: Boolean, record: Boolean) {
        viewModelScope.launch {
            client.launchPhoneDesktop(turnScreenOff, record)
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

    fun pullClipboard() {
        viewModelScope.launch {
            client.getClipboard()
                .onSuccess {
                    _clipboardText.value = it
                    showMessage("PC panosu alındı.")
                }
                .onFailure { showMessage("Pano hatası: ${it.message}") }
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

    override fun onCleared() {
        stopScreenMirror()
        stopCameraStream()
        inputWs?.close(1000, "cleared")
        telemetryWs?.close(1000, "cleared")
        super.onCleared()
    }
}
