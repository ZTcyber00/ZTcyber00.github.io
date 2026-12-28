package com.tasyc.app.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.provider.Settings
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AccessibilityNew
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Contacts
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Smartphone
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.tasyc.app.TasycViewModel
import com.tasyc.app.data.ZeroGeneratedImage
import com.tasyc.app.data.ZeroMessage
import com.tasyc.app.data.ZeroOrbState
import com.tasyc.app.data.ZeroTarget
import com.tasyc.app.service.ZeroAccessibilityService

private val PC_QUICK_COMMANDS = listOf(
    "Chrome'a geç",
    "Yeni sekme aç",
    "Sistem bilgisi",
    "Notlarım",
)

private val PHONE_QUICK_COMMANDS = listOf(
    "Feneri aç",
    "Pil ve depolama",
    "WhatsApp'ı aç",
    "5 dk zamanlayıcı",
    "YouTube aç",
)

private val ZERO_MODES = listOf(
    "fast" to "Hızlı Komut",
    "assistant" to "Genel",
    "mentor" to "Kod Mentoru",
)

@Composable
fun ZeroAiScreen(vm: TasycViewModel) {
    val context = LocalContext.current
    var subTab by remember { mutableIntStateOf(0) } // 0 = Sesli, 1 = Mesajlaşma
    var showChatPicker by remember { mutableStateOf(false) }

    val zeroTarget by vm.zeroTarget.collectAsState()
    val zeroOnline by vm.zeroOnline.collectAsState()
    val zeroChats by vm.zeroChats.collectAsState()
    val activeChatId by vm.zeroActiveChatId.collectAsState()

    var hasMicPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        )
    }
    var hasContactsPerm by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        )
    }

    val micPermLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasMicPerm = granted
        if (granted) {
            vm.toggleZeroRecording()
        } else {
            vm.showMessage("Sesli komut için mikrofon izni gerekli.")
        }
    }

    val phonePermsLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        hasContactsPerm = res[Manifest.permission.READ_CONTACTS] == true
        vm.showMessage(if (hasContactsPerm) "Rehber & arama izinleri aktif." else "Bazı izinler verilmedi.")
    }

    LaunchedEffect(Unit) {
        vm.refreshZeroHealthAndChats(loadMessagesIfEmpty = true)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TasycColors.BgMain)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // 1. Top Target Selector: Bilgisayar (PC) | Telefon
        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            SegmentedButton(
                selected = zeroTarget == ZeroTarget.PC,
                onClick = { vm.setZeroTarget(ZeroTarget.PC) },
                shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                colors = SegmentedButtonDefaults.colors(
                    activeContainerColor = TasycColors.Accent,
                    activeContentColor = Color(0xFF05101C),
                    inactiveContainerColor = TasycColors.BgSec,
                    inactiveContentColor = TasycColors.TextMain,
                ),
                icon = { Icon(Icons.Default.Computer, contentDescription = null, modifier = Modifier.size(16.dp)) },
            ) {
                Text("Zero • PC", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            SegmentedButton(
                selected = zeroTarget == ZeroTarget.PHONE,
                onClick = { vm.setZeroTarget(ZeroTarget.PHONE) },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                colors = SegmentedButtonDefaults.colors(
                    activeContainerColor = TasycColors.Accent,
                    activeContentColor = Color(0xFF05101C),
                    inactiveContainerColor = TasycColors.BgSec,
                    inactiveContentColor = TasycColors.TextMain,
                ),
                icon = { Icon(Icons.Default.Smartphone, contentDescription = null, modifier = Modifier.size(16.dp)) },
            ) {
                Text("Zero • Telefon", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
        }

        // 2. Sub-tab bar matching PC Kontrol's FilterChip style (Sesli | Mesajlaşma)
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    Triple(0, "Sesli", Icons.Default.Mic),
                    Triple(1, "Mesajlaşma", Icons.AutoMirrored.Filled.Chat),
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

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(if (zeroOnline) TasycColors.Success else TasycColors.Warn)
                )
                Text(
                    text = if (zeroOnline) "Aktif" else "Çevrimdışı",
                    color = TasycColors.TextSec,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        // 3. Phone Permissions Strip (only visible when Telefon mode is selected)
        if (zeroTarget == ZeroTarget.PHONE) {
            val a11yActive = ZeroAccessibilityService.isRunning
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (a11yActive) TasycColors.Success.copy(alpha = 0.16f) else TasycColors.Warn.copy(alpha = 0.16f))
                        .border(1.dp, if (a11yActive) TasycColors.Success else TasycColors.Warn, RoundedCornerShape(8.dp))
                        .clickable {
                            context.startActivity(
                                Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                        }
                        .padding(horizontal = 9.dp, vertical = 5.dp),
                ) {
                    Icon(
                        Icons.Default.AccessibilityNew,
                        contentDescription = null,
                        tint = if (a11yActive) TasycColors.Success else TasycColors.Warn,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = if (a11yActive) "Ekran Kontrolü: AÇIK" else "Ekran Kontrolü Aç (Erişilebilirlik)",
                        color = if (a11yActive) TasycColors.Success else TasycColors.Warn,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                if (!hasContactsPerm) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(TasycColors.BgSec)
                            .border(1.dp, TasycColors.Border, RoundedCornerShape(8.dp))
                            .clickable {
                                phonePermsLauncher.launch(
                                    arrayOf(Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE)
                                )
                            }
                            .padding(horizontal = 9.dp, vertical = 5.dp),
                    ) {
                        Icon(Icons.Default.Contacts, contentDescription = null, tint = TasycColors.AccentLight, modifier = Modifier.size(14.dp))
                        Text("Rehber & Arama İzni Ver", color = TasycColors.AccentLight, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        when (subTab) {
            0 -> ZeroVoiceOnlyTab(
                vm = vm,
                target = zeroTarget,
                onOrbClick = {
                    if (hasMicPerm) {
                        vm.toggleZeroRecording()
                    } else {
                        micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                },
            )
            1 -> ZeroChatTab(
                vm = vm,
                target = zeroTarget,
                onOpenChatPicker = { showChatPicker = true },
            )
        }
    }

    if (showChatPicker && zeroTarget == ZeroTarget.PC) {
        AlertDialog(
            onDismissRequest = { showChatPicker = false },
            containerColor = TasycColors.BgCard,
            title = {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Zero Ortak Sohbetleri", color = TasycColors.TextMain, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    IconButton(
                        onClick = {
                            showChatPicker = false
                            vm.createNewZeroChat()
                        },
                    ) {
                        Icon(Icons.Default.Add, contentDescription = "Yeni Sohbet", tint = TasycColors.AccentLight)
                    }
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (zeroChats.isEmpty()) {
                        Text("Kayıtlı Zero sohbeti bulunamadı.", color = TasycColors.TextSec, fontSize = 13.sp)
                    } else {
                        zeroChats.take(10).forEach { c ->
                            val isSelected = c.id == activeChatId
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        showChatPicker = false
                                        vm.selectZeroChat(c.id)
                                    },
                                colors = CardDefaults.cardColors(
                                    containerColor = if (isSelected) TasycColors.Accent.copy(alpha = 0.2f) else TasycColors.BgSoft,
                                ),
                                border = BorderStroke(1.dp, if (isSelected) TasycColors.Accent else TasycColors.Border),
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Text(
                                        text = c.title,
                                        color = TasycColors.TextMain,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = "${c.messageCount} mesaj • ${c.lastMessage.ifBlank { c.mode }}",
                                        color = TasycColors.TextSec,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showChatPicker = false }) {
                    Text("Kapat", color = TasycColors.AccentLight)
                }
            },
        )
    }
}

@Composable
private fun ZeroVoiceOnlyTab(
    vm: TasycViewModel,
    target: ZeroTarget,
    onOrbClick: () -> Unit,
) {
    val mode by vm.zeroMode.collectAsState()
    val voice by vm.zeroVoice.collectAsState()
    val autoSpeak by vm.zeroAutoSpeak.collectAsState()
    val orbState by vm.zeroOrbState.collectAsState()
    val amplitude by vm.zeroAmplitude.collectAsState()
    val statusText by vm.zeroStatusText.collectAsState()
    val heyZeroEnabled by vm.heyZeroEnabled.collectAsState()

    val infinite = rememberInfiniteTransition(label = "zero_voice_orb")
    val pulse by infinite.animateFloat(
        initialValue = 0.93f,
        targetValue = 1.10f,
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = when (orbState) {
                    ZeroOrbState.LISTENING -> 580
                    ZeroOrbState.THINKING -> 820
                    ZeroOrbState.SPEAKING -> 680
                    else -> 2000
                },
                easing = FastOutSlowInEasing,
            ),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pulse",
    )
    val smoothAmp by animateFloatAsState(
        targetValue = if (orbState == ZeroOrbState.LISTENING) amplitude else 0f,
        animationSpec = tween(80),
        label = "amp",
    )

    val (primaryCol, glowCol) = when (orbState) {
        ZeroOrbState.LISTENING -> TasycColors.Danger to Color(0xFFFF6B6B)
        ZeroOrbState.THINKING -> Color(0xFF8B5CF6) to Color(0xFFC084FC)
        ZeroOrbState.SPEAKING -> TasycColors.Success to Color(0xFF34D399)
        ZeroOrbState.ERROR -> TasycColors.Warn to TasycColors.Danger
        ZeroOrbState.IDLE -> if (target == ZeroTarget.PHONE) Color(0xFF10B981) to Color(0xFF34D399) else TasycColors.Accent to TasycColors.AccentLight
    }

    val outerScale = pulse + (smoothAmp * 0.30f)

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.SpaceBetween,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        SectionCard(title = if (target == ZeroTarget.PHONE) "Telefon Sesli Ayarları" else "PC Sesli Ayarları") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                FilterChip(
                    selected = voice == "emel",
                    onClick = { vm.setZeroVoice("emel") },
                    label = { Text("Emel (Türkçe)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                    modifier = Modifier.weight(1f),
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = TasycColors.Accent,
                        selectedLabelColor = Color(0xFF05101C),
                        containerColor = TasycColors.BgSoft,
                        labelColor = TasycColors.TextSec,
                    ),
                )
                FilterChip(
                    selected = voice == "ahmet",
                    onClick = { vm.setZeroVoice("ahmet") },
                    label = { Text("Ahmet (Türkçe)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                    modifier = Modifier.weight(1f),
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = TasycColors.Accent,
                        selectedLabelColor = Color(0xFF05101C),
                        containerColor = TasycColors.BgSoft,
                        labelColor = TasycColors.TextSec,
                    ),
                )
                IconButton(
                    onClick = { vm.setZeroAutoSpeak(!autoSpeak) },
                    modifier = Modifier
                        .size(38.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(TasycColors.BgSoft)
                        .border(1.dp, TasycColors.Border, RoundedCornerShape(8.dp)),
                ) {
                    Icon(
                        if (autoSpeak) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
                        contentDescription = "Sesli Okuma",
                        tint = if (autoSpeak) TasycColors.AccentLight else TasycColors.TextSec,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                FilterChip(
                    selected = heyZeroEnabled,
                    onClick = { vm.setHeyZeroEnabled(!heyZeroEnabled) },
                    label = {
                        Text(
                            if (heyZeroEnabled) "🟢 Hey Zero: AÇIK" else "⚪ Hey Zero: KAPALI",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = TasycColors.Success.copy(alpha = 0.22f),
                        selectedLabelColor = TasycColors.Success,
                        containerColor = TasycColors.BgSoft,
                        labelColor = TasycColors.TextSec,
                    ),
                )
                ZERO_MODES.forEach { (key, label) ->
                    FilterChip(
                        selected = mode == key,
                        onClick = { vm.setZeroMode(key) },
                        label = { Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = TasycColors.Accent,
                            selectedLabelColor = Color(0xFF05101C),
                            containerColor = TasycColors.BgSoft,
                            labelColor = TasycColors.TextSec,
                        ),
                    )
                }
            }
        }

        // Center Pure Voice Stage (No chat messages!)
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.size(200.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(172.dp)
                        .scale(outerScale)
                        .clip(CircleShape)
                        .background(
                            Brush.radialGradient(
                                colors = listOf(glowCol.copy(alpha = 0.34f), Color.Transparent)
                            )
                        )
                )
                Box(
                    modifier = Modifier
                        .size(138.dp)
                        .scale(1f + smoothAmp * 0.16f)
                        .clip(CircleShape)
                        .background(glowCol.copy(alpha = 0.14f))
                        .border(1.dp, glowCol.copy(alpha = 0.35f), CircleShape)
                )
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(104.dp)
                        .clip(CircleShape)
                        .background(Brush.linearGradient(colors = listOf(primaryCol, glowCol)))
                        .border(2.dp, Color.White.copy(alpha = 0.28f), CircleShape)
                        .clickable(enabled = orbState != ZeroOrbState.THINKING, onClick = onOrbClick),
                ) {
                    when (orbState) {
                        ZeroOrbState.THINKING -> CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 3.5.dp,
                            modifier = Modifier.size(36.dp),
                        )
                        ZeroOrbState.LISTENING -> Icon(
                            Icons.Default.Stop,
                            contentDescription = "Kaydı Bitir",
                            tint = Color.White,
                            modifier = Modifier.size(40.dp),
                        )
                        ZeroOrbState.SPEAKING -> Icon(
                            Icons.Default.GraphicEq,
                            contentDescription = "Konuşuyor",
                            tint = Color(0xFF05101C),
                            modifier = Modifier.size(42.dp),
                        )
                        else -> Icon(
                            Icons.Default.Mic,
                            contentDescription = "Konuş",
                            tint = Color(0xFF05101C),
                            modifier = Modifier.size(42.dp),
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            Text(
                text = when (orbState) {
                    ZeroOrbState.LISTENING -> "DİNLİYOR"
                    ZeroOrbState.THINKING -> if (target == ZeroTarget.PHONE) "TELEFONDA UYGULANIYOR" else "ZERO DÜŞÜNÜYOR"
                    ZeroOrbState.SPEAKING -> "ZERO KONUŞUYOR"
                    ZeroOrbState.ERROR -> "HATA"
                    ZeroOrbState.IDLE -> if (target == ZeroTarget.PHONE) "ZERO TELEFON ASİSTANI" else "ZERO PC ASİSTANI"
                },
                color = glowCol,
                fontSize = 13.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 1.1.sp,
            )

            Spacer(modifier = Modifier.height(5.dp))

            Text(
                text = statusText,
                color = TasycColors.TextSec,
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(horizontal = 24.dp),
            )

            if (orbState == ZeroOrbState.SPEAKING) {
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedButton(
                    onClick = { vm.stopZeroSpeaking() },
                    border = BorderStroke(1.dp, TasycColors.Danger),
                ) {
                    Icon(Icons.Default.Stop, contentDescription = null, tint = TasycColors.Danger, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.size(6.dp))
                    Text("Konuşmayı Durdur", color = TasycColors.Danger, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun ZeroChatTab(
    vm: TasycViewModel,
    target: ZeroTarget,
    onOpenChatPicker: () -> Unit,
) {
    val zeroChats by vm.zeroChats.collectAsState()
    val activeChatId by vm.zeroActiveChatId.collectAsState()
    val pcMessages by vm.zeroMessages.collectAsState()
    val phoneMessages by vm.zeroPhoneMessages.collectAsState()
    val mode by vm.zeroMode.collectAsState()
    val orbState by vm.zeroOrbState.collectAsState()

    val messages = if (target == ZeroTarget.PHONE) phoneMessages else pcMessages
    val quickCommands = if (target == ZeroTarget.PHONE) PHONE_QUICK_COMMANDS else PC_QUICK_COMMANDS

    var inputText by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size, target) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    val activeChatTitle = if (target == ZeroTarget.PHONE) {
        "Telefon Kontrol Sohbeti"
    } else {
        zeroChats.firstOrNull { it.id == activeChatId }?.title ?: "Ortak Sohbet"
    }

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Chat header bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(TasycColors.BgCard)
                .border(1.dp, TasycColors.Border, RoundedCornerShape(10.dp))
                .padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(6.dp))
                    .clickable(enabled = target == ZeroTarget.PC) { onOpenChatPicker() }
                    .padding(vertical = 4.dp, horizontal = 2.dp),
            ) {
                Icon(
                    if (target == ZeroTarget.PHONE) Icons.Default.Smartphone else Icons.Default.Forum,
                    contentDescription = null,
                    tint = TasycColors.AccentLight,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = activeChatTitle,
                    color = TasycColors.TextMain,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                val currentModeLabel = when (mode) {
                    "fast" -> "Hızlı"
                    "mentor" -> "Kod"
                    else -> "Genel"
                }
                Text(
                    text = currentModeLabel,
                    color = Color(0xFF05101C),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(TasycColors.Accent)
                        .clickable {
                            val idx = ZERO_MODES.indexOfFirst { it.first == mode }.coerceAtLeast(0)
                            vm.setZeroMode(ZERO_MODES[(idx + 1) % ZERO_MODES.size].first)
                        }
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                )
                if (target == ZeroTarget.PHONE) {
                    IconButton(
                        onClick = { vm.clearZeroPhoneMessages() },
                        modifier = Modifier.size(30.dp),
                    ) {
                        Icon(Icons.Default.DeleteOutline, contentDescription = "Temizle", tint = TasycColors.TextSec, modifier = Modifier.size(17.dp))
                    }
                } else {
                    IconButton(
                        onClick = { vm.refreshZeroHealthAndChats(loadMessagesIfEmpty = false) },
                        modifier = Modifier.size(30.dp),
                    ) {
                        Icon(Icons.Default.Refresh, contentDescription = "Yenile", tint = TasycColors.TextSec, modifier = Modifier.size(17.dp))
                    }
                }
            }
        }

        // Top: Text Command Input Bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = inputText,
                onValueChange = { inputText = it },
                placeholder = {
                    Text(
                        if (target == ZeroTarget.PHONE) "Telefona komut yaz (örn: Feneri aç)..." else "PC'ye komut veya mesaj yaz...",
                        fontSize = 13.sp,
                        color = TasycColors.TextSec,
                    )
                },
                singleLine = true,
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(10.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = TasycColors.Accent,
                    unfocusedBorderColor = TasycColors.Border,
                    focusedContainerColor = TasycColors.BgCard,
                    unfocusedContainerColor = TasycColors.BgCard,
                    focusedTextColor = TasycColors.TextMain,
                    unfocusedTextColor = TasycColors.TextMain,
                ),
            )
            IconButton(
                onClick = {
                    val trimmed = inputText.trim()
                    if (trimmed.isNotEmpty()) {
                        inputText = ""
                        vm.sendZeroTextCommand(trimmed)
                    }
                },
                enabled = orbState != ZeroOrbState.THINKING && inputText.isNotBlank(),
                modifier = Modifier
                    .size(48.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (inputText.isNotBlank()) TasycColors.Accent else TasycColors.BgCard),
            ) {
                if (orbState == ZeroOrbState.THINKING) {
                    CircularProgressIndicator(color = TasycColors.AccentLight, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                } else {
                    Icon(
                        Icons.AutoMirrored.Filled.Send,
                        contentDescription = "Gönder",
                        tint = if (inputText.isNotBlank()) Color(0xFF05101C) else TasycColors.TextSec,
                    )
                }
            }
        }

        // Right under input: Quick Auto-Send Command Chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            quickCommands.forEach { cmd ->
                Text(
                    text = cmd,
                    color = TasycColors.TextMain,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(TasycColors.BgSec)
                        .border(1.dp, TasycColors.Border, RoundedCornerShape(8.dp))
                        .clickable(enabled = orbState != ZeroOrbState.THINKING) { vm.sendZeroTextCommand(cmd) }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }

        // Full-Height Chat History Stream
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(TasycColors.BgSoft)
                .border(1.dp, TasycColors.Border, RoundedCornerShape(12.dp)),
        ) {
            if (messages.isEmpty()) {
                Column(
                    modifier = Modifier.align(Alignment.Center).padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = TasycColors.AccentLight, modifier = Modifier.size(28.dp))
                    Text(
                        if (target == ZeroTarget.PHONE) "Zero Telefon Asistanı Hazır" else "Zero PC Mesajlaşma Hazır",
                        color = TasycColors.TextMain,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                    )
                    Text(
                        if (target == ZeroTarget.PHONE) {
                            "Uygulama açma, fener, ses, alarm, WhatsApp/arama, harita ve ekran tıklama komutları verebilirsiniz."
                        } else {
                            "Yukarıdan mesaj yazabilir veya hızlı komutlara dokunabilirsiniz."
                        },
                        color = TasycColors.TextSec,
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center,
                    )
                }
            } else {
                LazyColumn(
                    state = listState,
                    contentPadding = PaddingValues(10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    items(messages, key = { it.id }) { msg ->
                        ZeroMessageBubble(
                            message = msg,
                            onSpeak = { vm.speakZeroText(msg.text) },
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ZeroMessageBubble(
    message: ZeroMessage,
    onSpeak: () -> Unit,
) {
    val isUser = message.role == "user"
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start,
    ) {
        Card(
            modifier = Modifier.widthIn(max = 310.dp),
            shape = RoundedCornerShape(
                topStart = 12.dp,
                topEnd = 12.dp,
                bottomStart = if (isUser) 12.dp else 4.dp,
                bottomEnd = if (isUser) 4.dp else 12.dp,
            ),
            colors = CardDefaults.cardColors(
                containerColor = if (isUser) TasycColors.Accent.copy(alpha = 0.22f) else TasycColors.BgCard,
            ),
            border = BorderStroke(
                1.dp,
                if (isUser) TasycColors.Accent.copy(alpha = 0.6f) else TasycColors.Border,
            ),
        ) {
            Column(
                modifier = Modifier.padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (isUser) "Sen" else "Zero AI",
                        color = if (isUser) TasycColors.AccentLight else TasycColors.Success,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    if (!isUser && message.text.isNotBlank()) {
                        Icon(
                            Icons.AutoMirrored.Filled.VolumeUp,
                            contentDescription = "Sesli Oku",
                            tint = TasycColors.TextSec,
                            modifier = Modifier
                                .size(16.dp)
                                .clickable { onSpeak() },
                        )
                    }
                }

                if (message.actions.isNotEmpty()) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        message.actions.forEach { act ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(TasycColors.BgSoft)
                                    .border(1.dp, TasycColors.Accent.copy(alpha = 0.45f), RoundedCornerShape(6.dp))
                                    .padding(horizontal = 6.dp, vertical = 3.dp),
                            ) {
                                Icon(Icons.Default.Build, contentDescription = null, tint = TasycColors.AccentLight, modifier = Modifier.size(11.dp))
                                Text(act.tool, color = TasycColors.AccentLight, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                if (message.text.isNotBlank()) {
                    Text(
                        text = message.text,
                        color = TasycColors.TextMain,
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                    )
                }

                message.generatedImages.forEach { img ->
                    GeneratedImageCard(img)
                }

                if (message.engineUsed.isNotBlank()) {
                    Text(
                        text = "Motor: ${message.engineUsed}",
                        color = TasycColors.TextSec,
                        fontSize = 10.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun GeneratedImageCard(img: ZeroGeneratedImage) {
    val bitmap: ImageBitmap? = remember(img.dataUrl) {
        try {
            val base64Part = img.dataUrl.substringAfter(",", img.dataUrl)
            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        } catch (_: Exception) {
            null
        }
    }
    if (bitmap != null) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Image(
                bitmap = bitmap,
                contentDescription = img.fileName,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(180.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .border(1.dp, TasycColors.Border, RoundedCornerShape(8.dp)),
            )
            Text(
                text = "🎨 ${img.fileName}",
                color = TasycColors.AccentLight,
                fontSize = 11.sp,
            )
        }
    }
}
