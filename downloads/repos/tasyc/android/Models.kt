package com.tasyc.app.data

data class ConnectionConfig(
    val host: String = "192.168.1.103",
    val port: Int = 8765,
    val token: String = "YOUR_PAIRING_TOKEN",
    val useUsb: Boolean = false,
) {
    val activeHost: String get() = if (useUsb) "127.0.0.1" else host.trim()
    val httpBase: String get() = "http://$activeHost:$port"
    val wsBase: String get() = "ws://$activeHost:$port"
}

data class KeyValueRow(
    val label: String,
    val value: String,
)

data class PcGpuInfo(
    val name: String,
    val vendor: String,
    val driver: String,
    val vramTotalGb: Double?,
    val vramUsedGb: Double?,
    val vramPercent: Double?,
    val busyPercent: Int?,
    val temps: Map<String, Double>,
)

data class PcPhysicalDisk(
    val name: String,
    val model: String,
    val mediaType: String,
    val transport: String,
    val sizeGb: Double,
    val serial: String,
    val tempC: Double?,
)

data class PcPartition(
    val device: String,
    val mountpoint: String,
    val fstype: String,
    val totalGb: Double,
    val usedGb: Double,
    val freeGb: Double,
    val percent: Double,
)

data class PcRamModule(
    val slot: String,
    val manufacturer: String,
    val partNumber: String,
    val sizeGb: Double,
    val speedMhz: Int?,
)

data class PcNetInterface(
    val name: String,
    val isUp: Boolean,
    val speedMbps: Int,
    val ipv4: String,
    val mac: String,
    val sentMb: Double,
    val recvMb: Double,
)

data class PcTempSensor(
    val chip: String,
    val label: String,
    val currentC: Double,
)

data class PcFullSpecs(
    val hostname: String,
    val localIp: String,
    val uptimeSeconds: Long,
    val bootTime: String,
    // CPU
    val cpuModel: String,
    val cpuVendor: String,
    val cpuArch: String,
    val cpuCoresPhysical: Int,
    val cpuCoresLogical: Int,
    val cpuPercent: Double,
    val cpuPerCore: List<Double>,
    val cpuFreqMhz: Double?,
    val cpuFreqMinMhz: Double?,
    val cpuFreqMaxMhz: Double?,
    val cpuCache: Map<String, String>,
    val cpuVirt: String,
    val cpuLoadAvg: List<Double>,
    val cpuTempC: Double?,
    // RAM
    val ramTotalGb: Double,
    val ramUsedGb: Double,
    val ramAvailableGb: Double,
    val ramFreeGb: Double,
    val ramCachedGb: Double,
    val ramPercent: Double,
    val swapTotalGb: Double,
    val swapUsedGb: Double,
    val swapPercent: Double,
    val ramTempC: Double?,
    val ramModules: List<PcRamModule>,
    // GPU & Displays
    val gpus: List<PcGpuInfo>,
    val displays: List<DisplayInfo>,
    // Storage
    val physicalDisks: List<PcPhysicalDisk>,
    val partitions: List<PcPartition>,
    val diskReadMb: Double,
    val diskWriteMb: Double,
    // Motherboard & BIOS
    val sysVendor: String,
    val productName: String,
    val boardVendor: String,
    val boardName: String,
    val biosVendor: String,
    val biosVersion: String,
    val biosDate: String,
    // Software
    val distro: String,
    val osFamily: String,
    val kernel: String,
    val osVersion: String,
    val username: String,
    val desktopEnv: String,
    val sessionType: String,
    val shell: String,
    val pythonVersion: String,
    val processCount: Int,
    val packages: Map<String, Int>,
    val runtimes: Map<String, String>,
    // Network & Audio & Temps
    val netSentMb: Double,
    val netRecvMb: Double,
    val netInterfaces: List<PcNetInterface>,
    val pciNetDevices: List<String>,
    val audioDevices: List<String>,
    val temperatures: List<PcTempSensor>,
)

data class PhoneFullSpecs(
    val deviceTitle: String,
    val ramPercent: Float,
    val ramSummary: String,
    val storagePercent: Float,
    val storageSummary: String,
    val batteryPercent: Int,
    val batteryTempC: Double,
    val batterySummary: String,
    val cpuSummary: String,
    val identityRows: List<KeyValueRow>,
    val cpuRows: List<KeyValueRow>,
    val ramRows: List<KeyValueRow>,
    val storageRows: List<KeyValueRow>,
    val batteryRows: List<KeyValueRow>,
    val displayRows: List<KeyValueRow>,
    val cameraRows: List<KeyValueRow>,
    val softwareRows: List<KeyValueRow>,
    val networkRows: List<KeyValueRow>,
    val sensors: List<String>,
)

data class DisplayInfo(
    val id: String,
    val name: String,
    val width: Int,
    val height: Int,
    val isPrimary: Boolean,
)

data class MediaSessionInfo(
    val id: String,
    val label: String,
    val title: String,
    val artist: String,
    val status: String,
)

data class DeckItem(
    val id: String,
    val label: String,
    val kind: String,
    val target: String,
    val category: String,
)

data class TransferFile(
    val name: String,
    val size: Long,
    val modified: Long,
)

enum class ZeroOrbState {
    IDLE,
    LISTENING,
    THINKING,
    SPEAKING,
    ERROR,
}

data class ZeroHealthInfo(
    val ok: Boolean,
    val model: String,
    val voice: String,
    val projectCount: Int,
    val hasApiKey: Boolean,
)

data class ZeroChatSummary(
    val id: String,
    val title: String,
    val mode: String,
    val messageCount: Int,
    val lastMessage: String,
)

data class ZeroActionBadge(
    val tool: String,
    val argsSummary: String,
)

data class ZeroGeneratedImage(
    val fileName: String,
    val dataUrl: String,
)

data class ZeroMessage(
    val id: String,
    val role: String, // "user" or "model"
    val text: String,
    val actions: List<ZeroActionBadge> = emptyList(),
    val generatedImages: List<ZeroGeneratedImage> = emptyList(),
    val engineUsed: String = "",
)

enum class ZeroTarget {
    PC,
    PHONE,
}

data class ZeroPhoneResult(
    val ok: Boolean,
    val userTranscript: String,
    val reply: String,
    val silent: Boolean,
    val phoneActions: List<PhoneAgentAction>,
    val engineUsed: String,
)

data class ZeroCommandResult(
    val ok: Boolean,
    val userTranscript: String,
    val reply: String,
    val silent: Boolean,
    val actions: List<ZeroActionBadge>,
    val generatedImages: List<ZeroGeneratedImage>,
    val engineUsed: String,
)
