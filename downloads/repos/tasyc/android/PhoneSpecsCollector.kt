package com.tasyc.app.data

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.File
import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

object PhoneSpecsCollector {

    fun collect(context: Context): PhoneFullSpecs {
        val identityRows = buildIdentityRows()
        val (cpuSummary, cpuRows) = buildCpuInfo()
        val (ramPct, ramSummary, ramRows) = buildRamInfo(context)
        val (stPct, stSummary, storageRows) = buildStorageInfo()
        val (batPct, batTemp, batSummary, batteryRows) = buildBatteryInfo(context)
        val displayRows = buildDisplayInfo(context)
        val cameraRows = buildCameraInfo(context)
        val softwareRows = buildSoftwareInfo()
        val networkRows = buildNetworkAndFeaturesInfo(context)
        val sensors = buildSensorList(context)

        val title = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}"
        return PhoneFullSpecs(
            deviceTitle = title,
            ramPercent = ramPct,
            ramSummary = ramSummary,
            storagePercent = stPct,
            storageSummary = stSummary,
            batteryPercent = batPct,
            batteryTempC = batTemp,
            batterySummary = batSummary,
            cpuSummary = cpuSummary,
            identityRows = identityRows,
            cpuRows = cpuRows,
            ramRows = ramRows,
            storageRows = storageRows,
            batteryRows = batteryRows,
            displayRows = displayRows,
            cameraRows = cameraRows,
            softwareRows = softwareRows,
            networkRows = networkRows,
            sensors = sensors,
        )
    }

    fun getLocalIpv4(): String {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            for (iface in interfaces) {
                if (!iface.isUp || iface.isLoopback) continue
                for (addr in iface.inetAddresses) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        return addr.hostAddress ?: continue
                    }
                }
            }
            ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun buildIdentityRows(): List<KeyValueRow> {
        val rows = mutableListOf(
            KeyValueRow("Üretici", Build.MANUFACTURER),
            KeyValueRow("Marka", Build.BRAND),
            KeyValueRow("Model", Build.MODEL),
            KeyValueRow("Cihaz / Kod Adı", "${Build.DEVICE} (${Build.PRODUCT})"),
            KeyValueRow("Donanım / Kart", "${Build.HARDWARE} / ${Build.BOARD}"),
            KeyValueRow("Bootloader", Build.BOOTLOADER.ifBlank { "--" }),
            KeyValueRow("Parmak İzi", Build.FINGERPRINT),
        )
        return rows
    }

    private fun buildCpuInfo(): Pair<String, List<KeyValueRow>> {
        val cores = Runtime.getRuntime().availableProcessors()
        val abis = Build.SUPPORTED_ABIS.joinToString(", ")
        val socModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}".trim()
        } else {
            ""
        }

        var procHardware = ""
        var procModel = ""
        try {
            File("/proc/cpuinfo").readLines().forEach { line ->
                val parts = line.split(":", limit = 2)
                if (parts.size == 2) {
                    val key = parts[0].trim().lowercase(Locale.US)
                    val value = parts[1].trim()
                    if (key == "hardware" && procHardware.isBlank()) procHardware = value
                    if (key == "model name" && procModel.isBlank()) procModel = value
                }
            }
        } catch (_: Exception) {
        }

        val cpuName = listOf(socModel, procHardware, procModel, Build.HARDWARE)
            .firstOrNull { it.isNotBlank() && !it.equals("unknown", ignoreCase = true) }
            ?: "ARM İşlemci"

        val freqValues = mutableListOf<String>()
        var maxKhzGlobal = 0L
        var minKhzGlobal = Long.MAX_VALUE
        for (i in 0 until cores) {
            val cur = readLongFile("/sys/devices/system/cpu/cpu$i/cpufreq/scaling_cur_freq")
            val max = readLongFile("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_max_freq")
            val min = readLongFile("/sys/devices/system/cpu/cpu$i/cpufreq/cpuinfo_min_freq")
            if (max != null && max > maxKhzGlobal) maxKhzGlobal = max
            if (min != null && min in 1 until minKhzGlobal) minKhzGlobal = min
            if (cur != null) {
                freqValues.add("C$i: ${cur / 1000} MHz")
            }
        }

        val rows = mutableListOf(
            KeyValueRow("İşlemci / SoC", cpuName),
            KeyValueRow("Çekirdek Sayısı", "$cores Çekirdek"),
            KeyValueRow("Mimari (ABI)", abis),
        )
        if (maxKhzGlobal > 0) {
            val minText = if (minKhzGlobal < Long.MAX_VALUE) "${minKhzGlobal / 1000} MHz" else "--"
            rows.add(KeyValueRow("Frekans Aralığı", "$minText — ${maxKhzGlobal / 1000} MHz"))
        }
        if (freqValues.isNotEmpty()) {
            rows.add(KeyValueRow("Anlık Çekirdek Hızları", freqValues.joinToString(" • ")))
        }

        return "$cpuName ($cores Çekirdek)" to rows
    }

    private fun buildRamInfo(context: Context): Triple<Float, String, List<KeyValueRow>> {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mi = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mi)

        val totalGb = mi.totalMem / (1024.0 * 1024.0 * 1024.0)
        val availGb = mi.availMem / (1024.0 * 1024.0 * 1024.0)
        val usedGb = (totalGb - availGb).coerceAtLeast(0.0)
        val pct = if (totalGb > 0) ((usedGb / totalGb) * 100.0).toFloat() else 0f

        var swapTotalGb = 0.0
        var swapFreeGb = 0.0
        var cachedGb = 0.0
        try {
            File("/proc/meminfo").readLines().forEach { line ->
                val parts = line.trim().split(Regex("\\s+"))
                if (parts.size >= 2) {
                    val kb = parts[1].toLongOrNull() ?: return@forEach
                    when (parts[0]) {
                        "SwapTotal:" -> swapTotalGb = kb / (1024.0 * 1024.0)
                        "SwapFree:" -> swapFreeGb = kb / (1024.0 * 1024.0)
                        "Cached:" -> cachedGb = kb / (1024.0 * 1024.0)
                    }
                }
            }
        } catch (_: Exception) {
        }

        val rows = mutableListOf(
            KeyValueRow("Toplam RAM", String.format(Locale.US, "%.2f GB", totalGb)),
            KeyValueRow("Kullanılan RAM", String.format(Locale.US, "%.2f GB (%%%.1f)", usedGb, pct)),
            KeyValueRow("Kullanılabilir RAM", String.format(Locale.US, "%.2f GB", availGb)),
            KeyValueRow("Önbellek (Cached)", String.format(Locale.US, "%.2f GB", cachedGb)),
            KeyValueRow(
                "Swap / ZRAM",
                if (swapTotalGb > 0) String.format(Locale.US, "%.2f / %.2f GB", (swapTotalGb - swapFreeGb).coerceAtLeast(0.0), swapTotalGb)
                else "Yok / Kapalı"
            ),
            KeyValueRow("Düşük Bellek Uyarısı", if (mi.lowMemory) "Evet" else "Hayır"),
        )
        val summary = String.format(Locale.US, "%.2f / %.2f GB", usedGb, totalGb)
        return Triple(pct, summary, rows)
    }

    private fun buildStorageInfo(): Triple<Float, String, List<KeyValueRow>> {
        val stat = StatFs(Environment.getDataDirectory().path)
        val totalBytes = stat.totalBytes
        val availBytes = stat.availableBytes
        val usedBytes = (totalBytes - availBytes).coerceAtLeast(0L)

        val totalGb = totalBytes / (1024.0 * 1024.0 * 1024.0)
        val usedGb = usedBytes / (1024.0 * 1024.0 * 1024.0)
        val availGb = availBytes / (1024.0 * 1024.0 * 1024.0)
        val pct = if (totalBytes > 0) ((usedBytes.toDouble() / totalBytes.toDouble()) * 100.0).toFloat() else 0f

        val rows = listOf(
            KeyValueRow("Dahili Toplam Alan", String.format(Locale.US, "%.1f GB", totalGb)),
            KeyValueRow("Kullanılan Alan", String.format(Locale.US, "%.1f GB (%%%.1f)", usedGb, pct)),
            KeyValueRow("Boş Alan", String.format(Locale.US, "%.1f GB", availGb)),
            KeyValueRow("Veri Dizini", Environment.getDataDirectory().path),
        )
        val summary = String.format(Locale.US, "%.1f / %.1f GB", usedGb, totalGb)
        return Triple(pct, summary, rows)
    }

    private data class BatteryResult(
        val pct: Int,
        val tempC: Double,
        val summary: String,
        val rows: List<KeyValueRow>,
    )

    private fun buildBatteryInfo(context: Context): BatteryResult {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (level >= 0 && scale > 0) ((level * 100f) / scale).roundToInt() else 0
        val tempC = (intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
        val voltageMv = intent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val tech = intent?.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY) ?: "--"
        val status = when (intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1)) {
            BatteryManager.BATTERY_STATUS_CHARGING -> "Şarj Oluyor"
            BatteryManager.BATTERY_STATUS_FULL -> "Tam Dolu"
            BatteryManager.BATTERY_STATUS_DISCHARGING -> "Deşarj Oluyor"
            BatteryManager.BATTERY_STATUS_NOT_CHARGING -> "Şarj Olmuyor"
            else -> "Bilinmiyor"
        }
        val plugged = when (intent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
            BatteryManager.BATTERY_PLUGGED_AC -> "Adaptör (AC)"
            BatteryManager.BATTERY_PLUGGED_USB -> "USB Kablo"
            BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Kablosuz"
            else -> "Pilde"
        }
        val health = when (intent?.getIntExtra(BatteryManager.EXTRA_HEALTH, -1)) {
            BatteryManager.BATTERY_HEALTH_GOOD -> "İyi"
            BatteryManager.BATTERY_HEALTH_OVERHEAT -> "Aşırı Isınmış"
            BatteryManager.BATTERY_HEALTH_DEAD -> "Ölü"
            BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "Yüksek Voltaj"
            BatteryManager.BATTERY_HEALTH_COLD -> "Soğuk"
            else -> "Bilinmiyor"
        }

        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val chargeCounterUah = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        val currentNowUa = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW)

        val rows = mutableListOf(
            KeyValueRow("Pil Yüzdesi", "%$pct"),
            KeyValueRow("Durum / Kaynak", "$status ($plugged)"),
            KeyValueRow("Pil Sağlığı", health),
            KeyValueRow("Sıcaklık", String.format(Locale.US, "%.1f °C", tempC)),
            KeyValueRow("Voltaj", "${voltageMv} mV"),
            KeyValueRow("Teknoloji", tech),
        )
        if (chargeCounterUah > 0) {
            rows.add(KeyValueRow("Anlık Şarj Miktarı", "${chargeCounterUah / 1000} mAh"))
        }
        if (currentNowUa != Int.MIN_VALUE && currentNowUa != 0) {
            rows.add(KeyValueRow("Anlık Akım", "${currentNowUa / 1000} mA"))
        }

        val summary = "%$pct • $status • ${String.format(Locale.US, "%.1f°C", tempC)}"
        return BatteryResult(pct, tempC, summary, rows)
    }

    private fun buildDisplayInfo(context: Context): List<KeyValueRow> {
        val dm = context.resources.displayMetrics
        val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        var realW = dm.widthPixels
        var realH = dm.heightPixels
        var refreshHz = 60f
        var hdrText = "Standart"

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val bounds = wm.currentWindowMetrics.bounds
                realW = bounds.width()
                realH = bounds.height()
                val disp = context.display
                if (disp != null) {
                    refreshHz = disp.refreshRate
                    val hdrTypes = disp.hdrCapabilities?.supportedHdrTypes
                    if (hdrTypes != null && hdrTypes.isNotEmpty()) {
                        hdrText = "HDR Destekli (${hdrTypes.size} profil)"
                    }
                }
            } else {
                @Suppress("DEPRECATION")
                val disp = wm.defaultDisplay
                val realDm = DisplayMetrics()
                @Suppress("DEPRECATION")
                disp.getRealMetrics(realDm)
                realW = realDm.widthPixels
                realH = realDm.heightPixels
                refreshHz = disp.refreshRate
            }
        } catch (_: Exception) {
        }

        return listOf(
            KeyValueRow("Çözünürlük", "$realW × $realH px"),
            KeyValueRow("Yenileme Hızı", String.format(Locale.US, "%.0f Hz", refreshHz)),
            KeyValueRow("Yoğunluk (DPI)", "${dm.densityDpi} dpi (${String.format(Locale.US, "%.2fx", dm.density)})"),
            KeyValueRow("HDR Desteği", hdrText),
        )
    }

    private fun buildCameraInfo(context: Context): List<KeyValueRow> {
        val rows = mutableListOf<KeyValueRow>()
        try {
            val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            rows.add(KeyValueRow("Toplam Kamera Modülü", "${cm.cameraIdList.size}"))
            for (id in cm.cameraIdList) {
                val ch = cm.getCameraCharacteristics(id)
                val facing = when (ch.get(CameraCharacteristics.LENS_FACING)) {
                    CameraCharacteristics.LENS_FACING_BACK -> "Arka"
                    CameraCharacteristics.LENS_FACING_FRONT -> "Ön"
                    else -> "Harici"
                }
                val rect = ch.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)
                val mp = if (rect != null) {
                    val m = (rect.width().toLong() * rect.height().toLong()) / 1_000_000.0
                    String.format(Locale.US, "%.1f MP (%dx%d)", m, rect.width(), rect.height())
                } else {
                    "Aktif"
                }
                val flash = if (ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true) " • Flaşlı" else ""
                rows.add(KeyValueRow("Kamera #$id ($facing)", "$mp$flash"))
            }
        } catch (_: Exception) {
            rows.add(KeyValueRow("Kamera", "Bilgi okunamadı"))
        }
        return rows
    }

    private fun buildSoftwareInfo(): List<KeyValueRow> {
        val uptimeSec = SystemClock.elapsedRealtime() / 1000L
        val kernelFull = try {
            File("/proc/version").readText().trim().take(120)
        } catch (_: Exception) {
            System.getProperty("os.version") ?: "--"
        }
        val patch = Build.VERSION.SECURITY_PATCH
        return listOf(
            KeyValueRow("İşletim Sistemi", "Android ${Build.VERSION.RELEASE}"),
            KeyValueRow("API Seviyesi", "API ${Build.VERSION.SDK_INT}"),
            KeyValueRow("Güvenlik Yaması", patch.ifBlank { "--" }),
            KeyValueRow("Derleme (Build)", Build.DISPLAY),
            KeyValueRow("Çekirdek (Kernel)", System.getProperty("os.version") ?: "--"),
            KeyValueRow("Kernel Detay", kernelFull),
            KeyValueRow("Çalışma Süresi", formatUptime(uptimeSec)),
            KeyValueRow("Dil / Zaman Dilimi", "${Locale.getDefault().displayName} • ${TimeZone.getDefault().id}"),
        )
    }

    private fun buildNetworkAndFeaturesInfo(context: Context): List<KeyValueRow> {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val activeNet = cm.activeNetwork
        val caps = cm.getNetworkCapabilities(activeNet)
        val transport = when {
            caps == null -> "Bağlı Değil"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Mobil Veri (Hücresel)"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            else -> "Diğer"
        }
        val pm = context.packageManager
        val features = buildList {
            if (pm.hasSystemFeature(PackageManager.FEATURE_WIFI)) add("Wi-Fi")
            if (pm.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH)) add("Bluetooth")
            if (pm.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) add("BLE")
            if (pm.hasSystemFeature(PackageManager.FEATURE_NFC)) add("NFC")
            if (pm.hasSystemFeature(PackageManager.FEATURE_USB_HOST)) add("USB OTG")
            if (pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)) add("Parmak İzi")
            if (pm.hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS)) add("GPS")
            if (pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) add("Hücresel")
        }.joinToString(", ")

        val downKbps = caps?.linkDownstreamBandwidthKbps ?: 0
        val upKbps = caps?.linkUpstreamBandwidthKbps ?: 0

        return listOf(
            KeyValueRow("Aktif Bağlantı", transport),
            KeyValueRow("Yerel IPv4", getLocalIpv4().ifBlank { "--" }),
            KeyValueRow("Bağlantı Hızı (Tahmini)", if (downKbps > 0) "↓ ${downKbps / 1000} Mbps / ↑ ${upKbps / 1000} Mbps" else "--"),
            KeyValueRow("Donanım Özellikleri", features.ifBlank { "--" }),
        )
    }

    private fun buildSensorList(context: Context): List<String> {
        return try {
            val sm = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
            sm.getSensorList(Sensor.TYPE_ALL)
                .map { "${it.name} (${it.vendor})" }
                .distinct()
                .take(40)
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun readLongFile(path: String): Long? {
        return try {
            File(path).readText().trim().toLongOrNull()
        } catch (_: Exception) {
            null
        }
    }

    fun formatUptime(seconds: Long): String {
        val d = seconds / 86400
        val h = (seconds % 86400) / 3600
        val m = (seconds % 3600) / 60
        return when {
            d > 0 -> "${d}g ${h}s ${m}dk"
            h > 0 -> "${h}s ${m}dk"
            else -> "${m}dk ${seconds % 60}sn"
        }
    }
}
