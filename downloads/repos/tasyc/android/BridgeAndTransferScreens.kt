package com.tasyc.app.ui

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import java.io.File
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.tasyc.app.TasycViewModel
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

@Composable
fun BridgeScreen(vm: TasycViewModel) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraStreaming by vm.cameraStreaming.collectAsState()
    val cameraStatus by vm.cameraStatus.collectAsState()

    var useFrontCamera by remember { mutableStateOf(false) }
    var turnScreenOff by remember { mutableStateOf(false) }
    var recordVideo by remember { mutableStateOf(false) }
    var hasCamPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }

    val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasCamPerm = granted
        if (granted) vm.startCameraStream()
    }

    val cameraExecutor = remember { Executors.newSingleThreadExecutor() }

    DisposableEffect(cameraStreaming, useFrontCamera, hasCamPerm) {
        var provider: ProcessCameraProvider? = null
        if (cameraStreaming && hasCamPerm) {
            val future = ProcessCameraProvider.getInstance(context)
            future.addListener({
                try {
                    provider = future.get()
                    provider?.unbindAll()
                    val analysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()
                    var lastSent = 0L
                    analysis.setAnalyzer(cameraExecutor) { image ->
                        val now = System.currentTimeMillis()
                        if (now - lastSent >= 66L) {
                            lastSent = now
                            yuvToJpeg(image, 65)?.let { vm.publishCameraJpeg(it) }
                        }
                        image.close()
                    }
                    val selector = if (useFrontCamera) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                    provider?.bindToLifecycle(lifecycleOwner, selector, analysis)
                } catch (e: Exception) {
                    vm.showMessage("Kamera başlatılamadı: ${e.message}")
                    vm.stopCameraStream()
                }
            }, ContextCompat.getMainExecutor(context))
        }
        onDispose {
            try {
                provider?.unbindAll()
            } catch (_: Exception) {
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            vm.stopCameraStream()
            cameraExecutor.shutdown()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TasycColors.BgMain)
            .padding(horizontal = 14.dp, vertical = 10.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionCard(title = "PC Kamerası (Telefon → PC)", badge = cameraStatus) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        if (cameraStreaming) {
                            vm.stopCameraStream()
                        } else if (hasCamPerm) {
                            vm.startCameraStream()
                        } else {
                            permLauncher.launch(Manifest.permission.CAMERA)
                        }
                    },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (cameraStreaming) TasycColors.Danger else TasycColors.Accent,
                        contentColor = if (cameraStreaming) Color.White else Color(0xFF05101C),
                    ),
                ) {
                    Icon(
                        if (cameraStreaming) Icons.Default.VideocamOff else Icons.Default.Videocam,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(modifier = Modifier.size(6.dp))
                    Text(if (cameraStreaming) "Kamerayı Durdur" else "Kamerayı Başlat", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { useFrontCamera = !useFrontCamera },
                    border = BorderStroke(1.dp, TasycColors.Border),
                ) {
                    Icon(Icons.Default.Cameraswitch, contentDescription = "Kamera Değiştir", modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text(if (useFrontCamera) "Ön" else "Arka", fontSize = 12.sp)
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { vm.launchCameraDesktop() },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.dp, TasycColors.Border),
                ) {
                    Text("PC Penceresini Aç", fontSize = 12.sp)
                }
                OutlinedButton(
                    onClick = { vm.closeCameraDesktop() },
                    border = BorderStroke(1.dp, TasycColors.Danger),
                ) {
                    Icon(Icons.Default.Close, contentDescription = null, tint = TasycColors.Danger, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text("Kapat", color = TasycColors.Danger, fontSize = 12.sp)
                }
            }
        }

        SectionCard(title = "Tel Kontrol (PC → Telefon / scrcpy)") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = turnScreenOff, onCheckedChange = { turnScreenOff = it })
                Text("Yansıtırken telefon ekranını kapat", color = TasycColors.TextMain, fontSize = 13.sp)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = recordVideo, onCheckedChange = { recordVideo = it })
                Text("MP4 video kaydı al", color = TasycColors.TextMain, fontSize = 13.sp)
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { vm.launchPhoneDesktop(turnScreenOff, recordVideo) },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
                ) {
                    Icon(Icons.Default.PhoneAndroid, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.size(6.dp))
                    Text("Pencereyi Başlat", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
                Button(
                    onClick = { vm.closePhoneDesktop() },
                    colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Danger, contentColor = Color.White),
                ) {
                    Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text("Kapat", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
            OutlinedButton(
                onClick = { vm.takePhoneScreenshot() },
                modifier = Modifier.fillMaxWidth(),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) {
                Text("Telefon Ekran Görüntüsünü PC'ye Kaydet")
            }
        }
    }
}

@Composable
fun TransferAndSettingsScreen(vm: TasycViewModel) {
    val context = LocalContext.current
    val cfg by vm.config.collectAsState()
    val connected by vm.connected.collectAsState()
    val clipText by vm.clipboardText.collectAsState()
    val files by vm.transferFiles.collectAsState()

    var hostField by remember(cfg.host) { mutableStateOf(cfg.host) }
    var portField by remember(cfg.port) { mutableStateOf(cfg.port.toString()) }
    var tokenField by remember(cfg.token) { mutableStateOf(cfg.token) }
    var useUsb by remember(cfg.useUsb) { mutableStateOf(cfg.useUsb) }
    var clipDraft by remember(clipText) { mutableStateOf(clipText) }

    LaunchedEffect(connected) {
        if (connected) vm.refreshTransferFiles()
    }

    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            val name = queryFileName(context, uri) ?: "dosya_${System.currentTimeMillis()}"
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes != null) {
                vm.uploadFileToPc(name, bytes)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TasycColors.BgMain)
            .padding(horizontal = 14.dp, vertical = 10.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionCard(
            title = "PC Bağlantı Ayarları",
            badge = if (connected) "BAĞLI" else "BAĞLI DEĞİL",
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Kablolu USB Modu (127.0.0.1)", color = TasycColors.TextMain, fontSize = 13.sp)
                Switch(checked = useUsb, onCheckedChange = { useUsb = it })
            }
            if (!useUsb) {
                OutlinedTextField(
                    value = hostField,
                    onValueChange = { hostField = it },
                    label = { Text("PC IP Adresi") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            OutlinedTextField(
                value = portField,
                onValueChange = { portField = it },
                label = { Text("Port") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = tokenField,
                onValueChange = { tokenField = it },
                label = { Text("Eşleştirme Token'ı (.pcc_token)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        vm.updateConfig(
                            host = hostField,
                            port = portField.toIntOrNull() ?: 8765,
                            token = tokenField,
                            useUsb = useUsb,
                        )
                        vm.showMessage("Bağlantı güncellendi.")
                    },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
                ) {
                    Text("Kaydet ve Bağlan", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { vm.disconnectAll() },
                    border = BorderStroke(1.dp, TasycColors.Danger),
                ) {
                    Text("Kes", color = TasycColors.Danger)
                }
            }
        }

        SectionCard(title = "Pano Senkronizasyonu") {
            OutlinedTextField(
                value = clipDraft,
                onValueChange = { clipDraft = it },
                label = { Text("Pano Metni") },
                minLines = 2,
                maxLines = 4,
                modifier = Modifier.fillMaxWidth(),
            )
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        vm.pullClipboard { fetched ->
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            if (fetched.isNotBlank()) {
                                cm.setPrimaryClip(ClipData.newPlainText("Tasyc", fetched))
                            }
                        }
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text("PC'den Al", fontSize = 12.sp)
                }
                Button(
                    onClick = { vm.pushClipboard(clipDraft) },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
                ) {
                    Icon(Icons.Default.ContentPaste, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text("PC'ye Gönder", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        SectionCard(title = "Dosya Transferi (Telefon ↔ PC)", badge = "${files.size} dosya") {
            Button(
                onClick = { filePicker.launch(arrayOf("*/*")) },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
            ) {
                Icon(Icons.Default.UploadFile, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.size(6.dp))
                Text("Telefondan PC'ye Dosya Gönder", fontWeight = FontWeight.Bold)
            }
            files.take(12).forEach { f ->
                val kb = f.size / 1024
                val sizeLabel = if (kb > 1024) "${kb / 1024} MB" else "$kb KB"
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(f.name, color = TasycColors.TextMain, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                        Text(sizeLabel, color = TasycColors.TextSec, fontSize = 11.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            vm.downloadFileFromPc(f.name) { bytes ->
                                val saved = saveToDownloads(context, f.name, bytes)
                                vm.showMessage(if (saved) "İndirildi: Downloads/Tasyc/${f.name}" else "Dosya kaydedilemedi")
                            }
                        },
                        border = BorderStroke(1.dp, TasycColors.Accent),
                    ) {
                        Text("İndir", fontSize = 11.sp, color = TasycColors.AccentLight)
                    }
                }
            }
        }
        Spacer(modifier = Modifier.height(16.dp))
    }
}

private fun queryFileName(context: Context, uri: Uri): String? {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
        if (c.moveToFirst()) return c.getString(0)
    }
    return uri.lastPathSegment
}

private fun saveToDownloads(context: Context, filename: String, bytes: ByteArray): Boolean {
    return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, filename)
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Tasyc")
            }
            val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
            context.contentResolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return false
            true
        } else {
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Tasyc")
            dir.mkdirs()
            File(dir, filename).writeBytes(bytes)
            true
        }
    } catch (_: Exception) {
        false
    }
}

private fun yuvToJpeg(image: ImageProxy, quality: Int): ByteArray? {
    return try {
        val yBuf = image.planes[0].buffer
        val uBuf = image.planes[1].buffer
        val vBuf = image.planes[2].buffer
        val ySize = yBuf.remaining()
        val uSize = uBuf.remaining()
        val vSize = vBuf.remaining()
        val nv21 = ByteArray(ySize + uSize + vSize)
        yBuf.get(nv21, 0, ySize)
        vBuf.get(nv21, ySize, vSize)
        uBuf.get(nv21, ySize + vSize, uSize)
        val yuv = YuvImage(nv21, ImageFormat.NV21, image.width, image.height, null)
        val out = ByteArrayOutputStream()
        yuv.compressToJpeg(Rect(0, 0, image.width, image.height), quality, out)
        out.toByteArray()
    } catch (_: Exception) {
        null
    }
}
