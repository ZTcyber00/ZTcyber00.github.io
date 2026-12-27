package com.tasyc.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.PowerSettingsNew
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Smartphone
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tasyc.app.TasycViewModel
import com.tasyc.app.data.PcFullSpecs
import com.tasyc.app.data.PhoneFullSpecs
import com.tasyc.app.data.PhoneSpecsCollector
import kotlinx.coroutines.delay
import java.util.Locale

@Composable
fun SpecsScreen(
    vm: TasycViewModel,
    onRequestShutdownDialog: () -> Unit,
) {
    var selectedTarget by remember { mutableIntStateOf(0) } // 0 = PC, 1 = Telefon
    val pcSpecs by vm.pcSpecs.collectAsState()
    val pcError by vm.pcSpecsError.collectAsState()
    val phoneSpecs by vm.phoneSpecs.collectAsState()

    LaunchedEffect(selectedTarget) {
        while (true) {
            if (selectedTarget == 0) {
                vm.refreshPcSpecs(false)
            } else {
                vm.refreshPhoneSpecs()
            }
            delay(3000L)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(TasycColors.BgMain)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // PC / Telefon Selector + Refresh
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SingleChoiceSegmentedButtonRow(modifier = Modifier.weight(1f)) {
                SegmentedButton(
                    selected = selectedTarget == 0,
                    onClick = {
                        selectedTarget = 0
                        vm.refreshPcSpecs(true)
                    },
                    shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                    colors = SegmentedButtonDefaults.colors(
                        activeContainerColor = TasycColors.Accent,
                        activeContentColor = Color(0xFF05101C),
                        inactiveContainerColor = TasycColors.BgSec,
                        inactiveContentColor = TasycColors.TextMain,
                    ),
                    icon = { Icon(Icons.Default.Computer, contentDescription = null, modifier = Modifier.size(18.dp)) },
                ) {
                    Text("Bilgisayar (PC)", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
                SegmentedButton(
                    selected = selectedTarget == 1,
                    onClick = {
                        selectedTarget = 1
                        vm.refreshPhoneSpecs()
                    },
                    shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                    colors = SegmentedButtonDefaults.colors(
                        activeContainerColor = TasycColors.Accent,
                        activeContentColor = Color(0xFF05101C),
                        inactiveContainerColor = TasycColors.BgSec,
                        inactiveContentColor = TasycColors.TextMain,
                    ),
                    icon = { Icon(Icons.Default.Smartphone, contentDescription = null, modifier = Modifier.size(18.dp)) },
                ) {
                    Text("Telefon", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
            }
            IconButton(
                onClick = {
                    if (selectedTarget == 0) vm.refreshPcSpecs(true) else vm.refreshPhoneSpecs()
                },
            ) {
                Icon(Icons.Default.Refresh, contentDescription = "Yenile", tint = TasycColors.AccentLight)
            }
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (selectedTarget == 0) {
                PcSpecsContent(
                    specs = pcSpecs,
                    error = pcError,
                    onRetry = { vm.refreshPcSpecs(true) },
                    onShutdown = onRequestShutdownDialog,
                )
            } else {
                PhoneSpecsContent(specs = phoneSpecs)
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PcSpecsContent(
    specs: PcFullSpecs?,
    error: String?,
    onRetry: () -> Unit,
    onShutdown: () -> Unit,
) {
    if (specs == null) {
        SectionCard(title = "PC Bağlantısı Bekleniyor") {
            Text(
                text = error ?: "Bilgisayar özellikleri yükleniyor...",
                color = TasycColors.TextSec,
                fontSize = 13.sp,
            )
            Button(
                onClick = onRetry,
                colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Accent),
            ) {
                Text("Tekrar Dene", color = Color(0xFF05101C), fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    // Quick Live Summary + Shutdown button
    SectionCard(
        title = "${specs.hostname} • Canlı Özet",
        badge = "Çalışma: ${PhoneSpecsCollector.formatUptime(specs.uptimeSeconds)}",
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MiniGaugeCard(
                label = "CPU",
                value = "${specs.cpuPercent.toInt()}%",
                sub = specs.cpuTempC?.let { "${it}°C" } ?: "${specs.cpuCoresPhysical}C/${specs.cpuCoresLogical}T",
                percent = specs.cpuPercent.toFloat(),
                modifier = Modifier.weight(1f),
            )
            MiniGaugeCard(
                label = "RAM",
                value = "${specs.ramPercent.toInt()}%",
                sub = "${specs.ramUsedGb}/${specs.ramTotalGb} GB",
                percent = specs.ramPercent.toFloat(),
                modifier = Modifier.weight(1f),
            )
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val gpu = specs.gpus.firstOrNull()
            MiniGaugeCard(
                label = "GPU",
                value = gpu?.busyPercent?.let { "$it%" } ?: (gpu?.vramTotalGb?.let { "${it}GB" } ?: "--"),
                sub = gpu?.temps?.get("edge")?.let { "${it}°C" } ?: (gpu?.vramTotalGb?.let { "${it} GB VRAM" } ?: "--"),
                percent = (gpu?.busyPercent ?: gpu?.vramPercent?.toInt() ?: 0).toFloat(),
                modifier = Modifier.weight(1f),
            )
            val mainPart = specs.partitions.firstOrNull()
            val mainDisk = specs.physicalDisks.firstOrNull()
            MiniGaugeCard(
                label = "SSD / DİSK",
                value = mainPart?.let { "${it.percent.toInt()}%" } ?: "--",
                sub = mainDisk?.let { "${it.sizeGb} GB ${it.mediaType}" } ?: "--",
                percent = (mainPart?.percent ?: 0.0).toFloat(),
                modifier = Modifier.weight(1f),
            )
        }

        Button(
            onClick = onShutdown,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = TasycColors.Danger, contentColor = Color.White),
            shape = RoundedCornerShape(8.dp),
        ) {
            Icon(Icons.Default.PowerSettingsNew, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.size(8.dp))
            Text("Bilgisayarı Tamamen Kapat", fontWeight = FontWeight.Bold)
        }
    }

    // CPU
    SectionCard(title = "İşlemci (CPU)", badge = "${specs.cpuArch} • ${specs.cpuVendor}") {
        SpecRow("İşlemci Adı", specs.cpuModel)
        SpecRow("Çekirdek / İş Parçacığı", "${specs.cpuCoresPhysical} Fiziksel / ${specs.cpuCoresLogical} Mantıksal")
        SpecRow(
            "Frekans (Anlık / Min / Maks)",
            "${specs.cpuFreqMhz ?: "--"} / ${specs.cpuFreqMinMhz ?: "--"} / ${specs.cpuFreqMaxMhz ?: "--"} MHz"
        )
        if (specs.cpuCache.isNotEmpty()) {
            SpecRow("Önbellek (Cache)", specs.cpuCache.entries.joinToString(" | ") { "${it.key}: ${it.value}" })
        }
        if (specs.cpuVirt.isNotBlank()) SpecRow("Sanallaştırma", specs.cpuVirt)
        if (specs.cpuLoadAvg.isNotEmpty()) SpecRow("Sistem Yükü (1/5/15dk)", specs.cpuLoadAvg.joinToString(" / "))
        specs.cpuTempC?.let { SpecRow("CPU Sıcaklığı", "$it °C") }

        if (specs.cpuPerCore.isNotEmpty()) {
            Text("Çekirdek Kullanımları", color = TasycColors.TextSec, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                specs.cpuPerCore.forEachIndexed { idx, pct ->
                    Column(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(TasycColors.BgSoft)
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                    ) {
                        Text("C$idx: ${pct.toInt()}%", color = TasycColors.TextMain, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }

    // GPU & Displays
    SectionCard(title = "Ekran Kartı (GPU) & Monitörler", badge = "${specs.gpus.size} GPU") {
        if (specs.gpus.isEmpty()) {
            SpecRow("GPU", "Tespit edilemedi")
        } else {
            specs.gpus.forEachIndexed { i, gpu ->
                SpecRow("GPU #${i + 1} Model", gpu.name)
                if (gpu.driver.isNotBlank()) SpecRow("Sürücü / Üretici", "${gpu.driver} (${gpu.vendor})")
                gpu.vramTotalGb?.let { total ->
                    val used = gpu.vramUsedGb?.let { "$it / " } ?: ""
                    val pct = gpu.vramPercent?.let { " (%$it)" } ?: ""
                    SpecRow("VRAM", "$used$total GB$pct")
                }
                gpu.busyPercent?.let { SpecRow("GPU Kullanımı", "%$it") }
                if (gpu.temps.isNotEmpty()) {
                    SpecRow("GPU Sıcaklıkları", gpu.temps.entries.joinToString(" • ") { "${it.key}: ${it.value}°C" })
                }
            }
        }
        specs.displays.forEachIndexed { i, d ->
            val p = if (d.isPrimary) " (Birincil)" else ""
            SpecRow("Ekran #${i + 1}$p", "${d.name} — ${d.width} × ${d.height}")
        }
    }

    // RAM
    SectionCard(title = "Bellek (RAM & Swap)", badge = "${specs.ramTotalGb} GB") {
        SpecRow("Toplam RAM", "${specs.ramTotalGb} GB")
        SpecRow("Kullanılan RAM", "${specs.ramUsedGb} GB (%${specs.ramPercent})")
        SpecRow("Kullanılabilir / Boş", "${specs.ramAvailableGb} GB / ${specs.ramFreeGb} GB")
        SpecRow("Önbellek + Tampon", "${specs.ramCachedGb} GB")
        SpecRow(
            "Swap (Takas Alanı)",
            if (specs.swapTotalGb > 0) "${specs.swapUsedGb} / ${specs.swapTotalGb} GB (%${specs.swapPercent})" else "Kapalı / Yok"
        )
        specs.ramTempC?.let { SpecRow("RAM Sıcaklığı", "$it °C") }
        specs.ramModules.forEach { m ->
            val spd = m.speedMhz?.let { " @ $it MHz" } ?: ""
            SpecRow(m.slot.ifBlank { "RAM Modülü" }, "${m.sizeGb} GB$spd (${m.manufacturer} ${m.partNumber})".trim())
        }
    }

    // Storage (Physical SSD/HDD + Partitions)
    SectionCard(
        title = "Depolama (SSD / NVMe / HDD)",
        badge = "Oku: ${specs.diskReadMb} MB • Yaz: ${specs.diskWriteMb} MB",
    ) {
        specs.physicalDisks.forEachIndexed { i, d ->
            SpecRow("Fiziksel Disk #${i + 1}", "${d.model} (${d.mediaType})")
            val extra = buildList {
                add("${d.sizeGb} GB")
                if (d.transport.isNotBlank()) add(d.transport)
                if (d.serial.isNotBlank()) add("SN: ${d.serial}")
                d.tempC?.let { add("${it}°C") }
            }.joinToString(" • ")
            SpecRow("/dev/${d.name}", extra)
        }
        specs.partitions.forEach { p ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(TasycColors.BgSoft)
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${p.mountpoint} (${p.fstype})", color = TasycColors.TextMain, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Text("${p.usedGb} / ${p.totalGb} GB (%${p.percent})", color = TasycColors.AccentLight, fontSize = 12.sp)
                }
                UsageBar(p.percent.toFloat())
                Text("Aygıt: ${p.device} • Boş: ${p.freeGb} GB", color = TasycColors.TextSec, fontSize = 11.sp)
            }
        }
    }

    // Motherboard & BIOS
    SectionCard(title = "Anakart & BIOS") {
        SpecRow("Sistem Üreticisi", specs.sysVendor.ifBlank { "--" })
        SpecRow("Sistem Modeli", specs.productName.ifBlank { "--" })
        SpecRow("Anakart Üreticisi", specs.boardVendor.ifBlank { "--" })
        SpecRow("Anakart Modeli", specs.boardName.ifBlank { "--" })
        SpecRow("BIOS Üreticisi", specs.biosVendor.ifBlank { "--" })
        SpecRow("BIOS Sürümü / Tarihi", "${specs.biosVersion.ifBlank { "--" }} (${specs.biosDate.ifBlank { "--" }})")
    }

    // Software & OS
    SectionCard(title = "Yazılım & İşletim Sistemi", badge = specs.osFamily) {
        SpecRow("İşletim Sistemi", specs.distro)
        SpecRow("Çekirdek (Kernel)", specs.kernel)
        SpecRow("Tam Sürüm", specs.osVersion)
        SpecRow("Masaüstü / Oturum", "${specs.desktopEnv} (${specs.sessionType})")
        SpecRow("Kabuk (Shell)", specs.shell)
        SpecRow("Bilgisayar / Kullanıcı", "${specs.hostname} / ${specs.username}")
        SpecRow("Açılış Zamanı", specs.bootTime)
        SpecRow("Aktif Süreç Sayısı", "${specs.processCount}")
        if (specs.packages.isNotEmpty()) {
            SpecRow("Kurulu Paketler", specs.packages.entries.joinToString(" • ") { "${it.key}: ${it.value}" })
        }
        specs.runtimes.forEach { (k, v) ->
            SpecRow(k, v)
        }
    }

    // Network, Audio, Temperatures
    SectionCard(
        title = "Ağ, Ses & Sıcaklık Sensörleri",
        badge = "↑ ${specs.netSentMb} MB • ↓ ${specs.netRecvMb} MB",
    ) {
        SpecRow("Yerel IPv4", specs.localIp)
        specs.netInterfaces.forEach { n ->
            val st = if (n.isUp) "AKTİF" else "KAPALI"
            val spd = if (n.speedMbps > 0) " • ${n.speedMbps} Mbps" else ""
            SpecRow(n.name, "$st$spd • ${n.ipv4.ifBlank { "--" }} • ${n.mac}")
        }
        specs.pciNetDevices.forEachIndexed { i, dev -> SpecRow("Ağ Kartı #${i + 1}", dev) }
        specs.audioDevices.forEachIndexed { i, dev -> SpecRow("Ses Kartı #${i + 1}", dev) }
        if (specs.temperatures.isNotEmpty()) {
            Text("Tüm Sıcaklık Sensörleri", color = TasycColors.TextSec, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                specs.temperatures.forEach { t ->
                    val col = when {
                        t.currentC >= 85.0 -> TasycColors.Danger
                        t.currentC >= 70.0 -> TasycColors.Warn
                        else -> TasycColors.Success
                    }
                    Text(
                        text = "${t.chip}/${t.label}: ${t.currentC}°C",
                        color = col,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(TasycColors.BgSoft)
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun PhoneSpecsContent(specs: PhoneFullSpecs) {
    var showAllSensors by remember { mutableStateOf(false) }

    SectionCard(title = "${specs.deviceTitle} • Canlı Özet", badge = "Telefon") {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MiniGaugeCard(
                label = "RAM",
                value = "${specs.ramPercent.toInt()}%",
                sub = specs.ramSummary,
                percent = specs.ramPercent,
                modifier = Modifier.weight(1f),
            )
            MiniGaugeCard(
                label = "DEPOLAMA",
                value = "${specs.storagePercent.toInt()}%",
                sub = specs.storageSummary,
                percent = specs.storagePercent,
                modifier = Modifier.weight(1f),
            )
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MiniGaugeCard(
                label = "PİL",
                value = "%${specs.batteryPercent}",
                sub = String.format(Locale.US, "%.1f°C", specs.batteryTempC),
                percent = specs.batteryPercent.toFloat(),
                modifier = Modifier.weight(1f),
            )
            MiniGaugeCard(
                label = "İŞLEMCİ",
                value = "SoC",
                sub = specs.cpuSummary,
                percent = 0f,
                modifier = Modifier.weight(1f),
            )
        }
    }

    SectionCard(title = "Cihaz Kimliği") {
        specs.identityRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "İşlemci (SoC / CPU)") {
        specs.cpuRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Bellek (RAM & Swap)") {
        specs.ramRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Dahili Depolama") {
        specs.storageRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Pil & Güç") {
        specs.batteryRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Ekran") {
        specs.displayRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Kamera Donanımı") {
        specs.cameraRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Yazılım & Android OS") {
        specs.softwareRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Ağ & Donanım Özellikleri") {
        specs.networkRows.forEach { SpecRow(it.label, it.value) }
    }
    SectionCard(title = "Sensörler", badge = "${specs.sensors.size} adet") {
        val visible = if (showAllSensors) specs.sensors else specs.sensors.take(8)
        visible.forEachIndexed { idx, s ->
            SpecRow("#${idx + 1}", s)
        }
        if (specs.sensors.size > 8) {
            OutlinedButton(
                onClick = { showAllSensors = !showAllSensors },
                modifier = Modifier.fillMaxWidth(),
                border = BorderStroke(1.dp, TasycColors.Border),
            ) {
                Text(
                    if (showAllSensors) "Daha Az Göster" else "Tüm Sensörleri Göster (${specs.sensors.size})",
                    color = TasycColors.AccentLight,
                )
            }
        }
    }
}

@Composable
private fun MiniGaugeCard(
    label: String,
    value: String,
    sub: String,
    percent: Float,
    modifier: Modifier = Modifier,
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = TasycColors.BgSoft),
        border = BorderStroke(1.dp, TasycColors.Border),
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(label, color = TasycColors.TextSec, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(value, color = TasycColors.TextMain, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
            }
            if (percent > 0f) UsageBar(percent)
            Text(sub, color = TasycColors.TextSec, fontSize = 11.sp, maxLines = 1)
        }
    }
}
