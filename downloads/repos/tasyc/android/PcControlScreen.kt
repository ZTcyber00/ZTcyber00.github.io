package com.tasyc.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Keyboard
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Monitor
import androidx.compose.material.icons.filled.Mouse
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PowerSettingsNew
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.VolumeDown
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tasyc.app.TasycViewModel
import kotlin.math.roundToInt

@Composable
fun PcControlScreen(
    vm: TasycViewModel,
    onRequestShutdownDialog: () -> Unit,
    onRequestRebootDialog: () -> Unit,
) {
    var subTab by remember { mutableIntStateOf(0) } // 0 = Fare & Klavye + Masaüstü İzleme, 1 = Güç & Oturum, 2 = Medya & Deck

    LaunchedEffect(Unit) {
        vm.refreshControlData()
    }

    // Stop desktop mirror cleanly when navigating away from Fare & Klavye tab
    DisposableEffect(subTab) {
        onDispose {
            if (subTab == 0) {
                vm.stopScreenMirror()
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TasycColors.BgMain)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Sub-tab selector
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf(
                Triple(0, "Fare & Klavye", Icons.Default.Mouse),
                Triple(1, "Güç & Ekran", Icons.Default.PowerSettingsNew),
                Triple(2, "Medya & Deck", Icons.Default.MusicNote),
            ).forEach { (idx, label, icon) ->
                FilterChip(
                    selected = subTab == idx,
                    onClick = { subTab = idx },
                    label = { Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                    leadingIcon = { Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = TasycColors.Accent,
                        selectedLabelColor = Color(0xFF05101C),
                        selectedLeadingIconColor = Color(0xFF05101C),
                        containerColor = TasycColors.BgSec,
                        labelColor = TasycColors.TextMain,
                    ),
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            when (subTab) {
                0 -> MouseKeyboardAndScreenSection(vm)
                1 -> PowerAndDisplaySection(
                    vm = vm,
                    onRequestShutdownDialog = onRequestShutdownDialog,
                    onRequestRebootDialog = onRequestRebootDialog,
                )
                2 -> MediaAndDeckSection(vm)
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MouseKeyboardAndScreenSection(vm: TasycViewModel) {
    val screenActive by vm.screenActive.collectAsState()
    val screenFrame by vm.screenFrame.collectAsState()
    val screenStatus by vm.screenStatus.collectAsState()
    val monitorIdx by vm.screenMonitorIndex.collectAsState()
    val displays by vm.displays.collectAsState()
    val inputReady by vm.inputReady.collectAsState()

    var sensitivity by remember { mutableFloatStateOf(1.6f) }
    var expandedPreview by remember { mutableStateOf(false) }
    var textInput by remember { mutableStateOf("") }

    // 1. Integrated Live Desktop Mirror (inside Fare & Klavye!)
    SectionCard(
        title = "Masaüstü İzleme (Canlı Ekran)",
        badge = screenStatus,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Button(
                onClick = {
                    if (screenActive) vm.stopScreenMirror() else vm.startScreenMirror(monitorIdx)
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (screenActive) TasycColors.Danger else TasycColors.Accent,
                    contentColor = if (screenActive) Color.White else Color(0xFF05101C),
                ),
                modifier = Modifier.weight(1f),
            ) {
                Icon(
                    if (screenActive) Icons.Default.Stop else Icons.Default.Monitor,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
                Spacer(modifier = Modifier.size(6.dp))
                Text(
                    if (screenActive) "İzlemeyi Durdur" else "Masaüstünü İzle",
                    fontWeight = FontWeight.Bold,
                )
            }
            IconButton(onClick = { expandedPreview = !expandedPreview }) {
                Icon(
                    if (expandedPreview) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                    contentDescription = "Boyut",
                    tint = TasycColors.AccentLight,
                )
            }
        }

        if (displays.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                displays.forEachIndexed { idx, disp ->
                    val mIdx = idx + 1
                    FilterChip(
                        selected = monitorIdx == mIdx,
                        onClick = { vm.switchScreenMonitor(mIdx) },
                        label = { Text("Monitör $mIdx (${disp.name})", fontSize = 11.sp) },
                    )
                }
            }
        }

        val previewHeight = if (expandedPreview) 300.dp else 200.dp
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(previewHeight)
                .clip(RoundedCornerShape(10.dp))
                .background(Color(0xFF050912))
                .border(1.dp, TasycColors.Border, RoundedCornerShape(10.dp))
                .pointerInput(sensitivity) {
                    detectTapGestures(
                        onTap = { vm.sendMouseClick("left") },
                        onDoubleTap = { vm.sendMouseClick("double_left") },
                    )
                }
                .pointerInput(sensitivity) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        val dx = (dragAmount.x * sensitivity).roundToInt()
                        val dy = (dragAmount.y * sensitivity).roundToInt()
                        vm.sendMouseMove(dx, dy)
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            val frame = screenFrame
            if (screenActive && frame != null) {
                Image(
                    bitmap = frame,
                    contentDescription = "PC Masaüstü Akışı",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier.padding(16.dp),
                ) {
                    Icon(Icons.Default.Monitor, contentDescription = null, tint = TasycColors.TextSec, modifier = Modifier.size(32.dp))
                    Text(
                        text = if (screenActive) "Ekran akışı bekleniyor... (Wayland'da PC'de Paylaş'a basın)" else "Canlı ekranı görmek için 'Masaüstünü İzle'ye dokunun.",
                        color = TasycColors.TextSec,
                        fontSize = 12.sp,
                    )
                    Text(
                        text = "İpucu: Önizleme üzerinde sürükleyerek fareyi doğrudan oynatabilirsiniz.",
                        color = TasycColors.AccentLight,
                        fontSize = 11.sp,
                    )
                }
            }
        }
    }

    // 2. Precision Touchpad + Mouse Buttons
    SectionCard(
        title = "Dokunmatik Fare (Touchpad)",
        badge = if (inputReady) "Hazır" else "Bağlanıyor...",
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(155.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(TasycColors.BgSoft)
                .border(1.dp, TasycColors.Accent.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                .pointerInput(sensitivity) {
                    detectTapGestures(
                        onTap = { vm.sendMouseClick("left") },
                        onDoubleTap = { vm.sendMouseClick("double_left") },
                        onLongPress = { vm.sendMouseClick("right") },
                    )
                }
                .pointerInput(sensitivity) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        val dx = (dragAmount.x * sensitivity).roundToInt()
                        val dy = (dragAmount.y * sensitivity).roundToInt()
                        vm.sendMouseMove(dx, dy)
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Sürükle: Fare Hareketi • Dokun: Sol Tık • Uzun Bas: Sağ Tık",
                color = TasycColors.TextSec,
                fontSize = 11.sp,
            )
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            OutlinedButton(
                onClick = { vm.sendMouseClick("left") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) { Text("Sol Tık", fontSize = 12.sp) }
            OutlinedButton(
                onClick = { vm.sendMouseClick("double_left") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) { Text("Çift Tık", fontSize = 12.sp) }
            OutlinedButton(
                onClick = { vm.sendMouseClick("right") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) { Text("Sağ Tık", fontSize = 12.sp) }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedButton(
                onClick = { vm.sendMouseScroll(3) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) { Text("↑ Yukarı Kaydır", fontSize = 12.sp) }
            OutlinedButton(
                onClick = { vm.sendMouseScroll(-3) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) { Text("↓ Aşağı Kaydır", fontSize = 12.sp) }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text("Fare Hızı: ${String.format("%.1fx", sensitivity)}", color = TasycColors.TextSec, fontSize = 12.sp)
            Slider(
                value = sensitivity,
                onValueChange = { sensitivity = it },
                valueRange = 0.6f..3.5f,
                modifier = Modifier.weight(1f).padding(start = 12.dp),
                colors = SliderDefaults.colors(thumbColor = TasycColors.AccentLight, activeTrackColor = TasycColors.Accent),
            )
        }
    }

    // 3. Keyboard Input + Special Keys
    SectionCard(title = "Uzaktan Klavye") {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedTextField(
                value = textInput,
                onValueChange = { textInput = it },
                placeholder = { Text("PC'ye yazılacak metin...", fontSize = 13.sp) },
                singleLine = true,
                modifier = Modifier.weight(1f),
            )
            Button(
                onClick = {
                    if (textInput.isNotEmpty()) {
                        vm.sendKeyboardText(textInput)
                        textInput = ""
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
            ) {
                Icon(Icons.Default.Keyboard, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.size(4.dp))
                Text("Yaz", fontWeight = FontWeight.Bold)
            }
        }

        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            listOf(
                "Enter" to "enter",
                "⌫ Sil" to "backspace",
                "Tab" to "tab",
                "Esc" to "escape",
                "Boşluk" to "space",
                "Win/Super" to "win",
                "←" to "left",
                "↑" to "up",
                "↓" to "down",
                "→" to "right",
            ).forEach { (label, key) ->
                OutlinedButton(
                    onClick = { vm.sendSpecialKey(key) },
                    border = BorderStroke(1.dp, TasycColors.Border),
                ) {
                    Text(label, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun PowerAndDisplaySection(
    vm: TasycViewModel,
    onRequestShutdownDialog: () -> Unit,
    onRequestRebootDialog: () -> Unit,
) {
    val displays by vm.displays.collectAsState()

    SectionCard(title = "Güç Yönetimi (Tam Kapatma & Oturum)") {
        Button(
            onClick = onRequestShutdownDialog,
            modifier = Modifier.fillMaxWidth().height(48.dp),
            colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Danger, contentColor = Color.White),
            shape = RoundedCornerShape(10.dp),
        ) {
            Icon(Icons.Default.PowerSettingsNew, contentDescription = null)
            Spacer(modifier = Modifier.size(8.dp))
            Text("Bilgisayarı Tamamen Kapat", fontWeight = FontWeight.Bold, fontSize = 14.sp)
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = onRequestRebootDialog,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Warn, contentColor = Color(0xFF111827)),
            ) {
                Icon(Icons.Default.RestartAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.size(4.dp))
                Text("Yeniden Başlat", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = { vm.runSessionAction("sleep", "PC uyku moduna alınıyor...") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) {
                Text("Uyku Modu", fontSize = 12.sp)
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = { vm.runSessionAction("lock", "Oturum kilitlendi.") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) {
                Icon(Icons.Default.Lock, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.size(4.dp))
                Text("Oturumu Kilitle", fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = { vm.runSessionAction("screen-off", "Monitör kapatıldı.") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) {
                Text("Ekranı Kapat", fontSize = 12.sp)
            }
        }

        OutlinedButton(
            onClick = { vm.runSessionAction("wake-display", "Ekran uyandırıldı.") },
            modifier = Modifier.fillMaxWidth(),
            border = BorderStroke(1.dp, TasycColors.Border),
        ) {
            Text("Ekranı Uyandır", fontSize = 12.sp)
        }
    }

    SectionCard(title = "Monitörler & Yansıtma", badge = "${displays.size} Ekran") {
        displays.forEach { d ->
            SpecRow(d.name + if (d.isPrimary) " (Ana)" else "", "${d.width} × ${d.height}")
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Yalnızca PC" to "internal", "Yinele" to "clone", "Uzat" to "extend", "2. Ekran" to "external").forEach { (lbl, mode) ->
                OutlinedButton(
                    onClick = { vm.setDisplayMode(mode) },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(1.dp, TasycColors.Border),
                ) {
                    Text(lbl, fontSize = 10.sp, maxLines = 1)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MediaAndDeckSection(vm: TasycViewModel) {
    val sessions by vm.mediaSessions.collectAsState()
    val deckItems by vm.deckItems.collectAsState()

    SectionCard(title = "Ses & Medya Kontrolü") {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { vm.sendMediaAction("vol_down") }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.VolumeDown, contentDescription = "Ses Azalt")
            }
            OutlinedButton(onClick = { vm.sendMediaAction("vol_mute") }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.VolumeOff, contentDescription = "Sessiz")
            }
            OutlinedButton(onClick = { vm.sendMediaAction("vol_up") }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.VolumeUp, contentDescription = "Ses Artır")
            }
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { vm.sendMediaAction("prev") }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.SkipPrevious, contentDescription = "Önceki")
            }
            Button(
                onClick = { vm.sendMediaAction("play_pause") },
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
            ) {
                Icon(Icons.Default.PlayArrow, contentDescription = "Oynat/Duraklat")
            }
            OutlinedButton(onClick = { vm.sendMediaAction("next") }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.SkipNext, contentDescription = "Sonraki")
            }
        }
        sessions.forEach { s ->
            SpecRow("${s.label} (${s.status})", "${s.title} ${s.artist}".trim().ifBlank { "--" })
        }
    }

    SectionCard(title = "Stream Deck Kısayolları", badge = "${deckItems.size} öğe") {
        if (deckItems.isEmpty()) {
            Text("Stream Deck öğesi yok.", color = TasycColors.TextSec, fontSize = 12.sp)
        } else {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                deckItems.forEach { item ->
                    OutlinedButton(
                        onClick = { vm.triggerDeck(item.id) },
                        border = BorderStroke(1.dp, TasycColors.Border),
                    ) {
                        Text(item.label, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
