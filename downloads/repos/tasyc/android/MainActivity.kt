package com.tasyc.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import com.tasyc.app.ui.BridgeScreen
import com.tasyc.app.ui.PcControlScreen
import com.tasyc.app.ui.SpecsScreen
import com.tasyc.app.ui.TasycColors
import com.tasyc.app.ui.TasycTheme
import com.tasyc.app.ui.TransferAndSettingsScreen
import com.tasyc.app.ui.ZeroAiScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            TasycTheme {
                TasycApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasycApp(vm: TasycViewModel = viewModel()) {
    var currentTab by remember { mutableIntStateOf(0) } // 0=PC Kontrol, 1=Zero AI, 2=Özellikler, 3=Kamera/Tel, 4=Aktarım/Ayarlar
    var powerDialogKind by remember { mutableStateOf<String?>(null) } // "shutdown" or "reboot"
    var selectedDelay by remember { mutableIntStateOf(3) }

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val connected by vm.connected.collectAsState()
    val cfg by vm.config.collectAsState()
    val statusMessage by vm.statusMessage.collectAsState()
    val shutdownCountdown by vm.shutdownCountdown.collectAsState()
    val heyZeroEnabled by vm.heyZeroEnabled.collectAsState()
    val heyZeroListening by vm.heyZeroListening.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }

    val wakeMicLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            vm.setHeyZeroEnabled(true)
        } else {
            vm.setHeyZeroEnabled(false)
        }
    }

    LaunchedEffect(Unit) {
        if (heyZeroEnabled && ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            wakeMicLauncher.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> vm.onAppForegroundChanged(true)
                Lifecycle.Event.ON_PAUSE -> vm.onAppForegroundChanged(false)
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(statusMessage) {
        val msg = statusMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            vm.clearMessage()
        }
    }

    Scaffold(
        containerColor = TasycColors.BgMain,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("TASYC", fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, color = TasycColors.AccentLight)
                        Text(
                            text = if (connected) "Bağlı • ${cfg.activeHost}:${cfg.port}" else "Bağlı Değil • ${cfg.activeHost}",
                            fontSize = 11.sp,
                            color = TasycColors.TextSec,
                        )
                    }
                },
                actions = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(end = 8.dp),
                    ) {
                        Text(
                            text = if (heyZeroEnabled) (if (heyZeroListening) "🟢 Hey Zero" else "🟡 Hey Zero") else "⚪ Hey Zero",
                            color = if (heyZeroEnabled) TasycColors.Success else TasycColors.TextSec,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(TasycColors.BgCard)
                                .clickable {
                                    if (!heyZeroEnabled && ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                                        wakeMicLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    } else {
                                        vm.setHeyZeroEnabled(!heyZeroEnabled)
                                    }
                                }
                                .padding(horizontal = 7.dp, vertical = 4.dp),
                        )
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .clip(CircleShape)
                                .background(if (connected) TasycColors.Success else TasycColors.Danger)
                        )
                        TextButton(onClick = { vm.toggleUsbMode(!cfg.useUsb) }) {
                            Text(
                                text = if (cfg.useUsb) "USB" else "Wi-Fi",
                                color = TasycColors.AccentLight,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp,
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = TasycColors.BgSec,
                    titleContentColor = TasycColors.TextMain,
                ),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = TasycColors.BgSec) {
                val items = listOf(
                    Triple(0, "PC Kontrol", Icons.Default.Computer),
                    Triple(1, "Zero AI", Icons.Default.AutoAwesome),
                    Triple(2, "Özellikler", Icons.Default.Info),
                    Triple(3, "Kamera", Icons.Default.Videocam),
                    Triple(4, "Aktarım", Icons.Default.Settings),
                )
                items.forEach { (idx, label, icon) ->
                    NavigationBarItem(
                        selected = currentTab == idx,
                        onClick = { currentTab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 10.sp, maxLines = 1) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = TasycColors.AccentLight,
                            selectedTextColor = TasycColors.AccentLight,
                            indicatorColor = TasycColors.Accent.copy(alpha = 0.18f),
                            unselectedIconColor = TasycColors.TextSec,
                            unselectedTextColor = TasycColors.TextSec,
                        ),
                    )
                }
            }
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            if (shutdownCountdown != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(TasycColors.Danger.copy(alpha = 0.22f))
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "PC ${shutdownCountdown} sn içinde kapatılıyor...",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                    )
                    Button(
                        onClick = { vm.cancelShutdownPc() },
                        colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent, contentColor = Color(0xFF05101C)),
                        shape = RoundedCornerShape(6.dp),
                    ) {
                        Text("İptal Et", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }

            Box(modifier = Modifier.weight(1f)) {
                when (currentTab) {
                    0 -> PcControlScreen(
                        vm = vm,
                        onRequestShutdownDialog = {
                            selectedDelay = 3
                            powerDialogKind = "shutdown"
                        },
                        onRequestRebootDialog = {
                            selectedDelay = 3
                            powerDialogKind = "reboot"
                        },
                    )
                    1 -> ZeroAiScreen(vm)
                    2 -> SpecsScreen(vm)
                    3 -> BridgeScreen(vm)
                    4 -> TransferAndSettingsScreen(vm)
                }
            }
        }
    }

    // Power Confirmation Dialog
    val dlgKind = powerDialogKind
    if (dlgKind != null) {
        val isShutdown = dlgKind == "shutdown"
        AlertDialog(
            onDismissRequest = { powerDialogKind = null },
            containerColor = TasycColors.BgCard,
            title = {
                Text(
                    if (isShutdown) "Bilgisayarı Tamamen Kapat" else "Bilgisayarı Yeniden Başlat",
                    color = TasycColors.TextMain,
                    fontWeight = FontWeight.Bold,
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        if (isShutdown) "Bilgisayarınız tamamen kapatılacak. Emin misiniz?"
                        else "Bilgisayarınız yeniden başlatılacak. Emin misiniz?",
                        color = TasycColors.TextSec,
                        fontSize = 13.sp,
                    )
                    Text("Gecikme Süresi:", color = TasycColors.TextMain, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(0 to "Hemen", 3 to "3 sn", 10 to "10 sn", 30 to "30 sn").forEach { (sec, lbl) ->
                            FilterChip(
                                selected = selectedDelay == sec,
                                onClick = { selectedDelay = sec },
                                label = { Text(lbl, fontSize = 11.sp) },
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        powerDialogKind = null
                        if (isShutdown) vm.shutdownPc(selectedDelay) else vm.rebootPc(selectedDelay)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isShutdown) TasycColors.Danger else TasycColors.Warn,
                        contentColor = if (isShutdown) Color.White else Color(0xFF111827),
                    ),
                ) {
                    Text(if (isShutdown) "Evet, Kapat" else "Evet, Yeniden Başlat", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { powerDialogKind = null }) {
                    Text("Vazgeç", color = TasycColors.TextSec)
                }
            },
        )
    }
}
