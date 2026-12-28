package com.tasyc.app.data

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.Settings
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import com.tasyc.app.service.ZeroAccessibilityService
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class PhoneAgentAction(
    val tool: String,
    val args: JSONObject,
)

object PhoneAgentExecutor {

    @Volatile
    private var torchEnabled: Boolean = false

    fun buildPhoneContext(context: Context): JSONObject {
        val specs = PhoneSpecsCollector.collect(context)
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val maxVol = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val curVol = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        val volPct = ((curVol * 100f) / maxVol).toInt()

        val apps = getInstalledAppLabels(context).map { it.first }.distinct().sorted().take(80)
        val a11y = ZeroAccessibilityService.instance
        val screenTexts = a11y?.collectVisibleTexts(35) ?: emptyList()

        val nowStr = SimpleDateFormat("dd.MM.yyyy HH:mm (EEEE)", Locale("tr", "TR")).format(Date())

        return JSONObject().apply {
            put("deviceModel", specs.deviceTitle)
            put("batteryPercent", specs.batteryPercent)
            put("batteryStatus", specs.batterySummary)
            put("batteryTempC", specs.batteryTempC)
            put("ramSummary", specs.ramSummary)
            put("storageSummary", specs.storageSummary)
            put("mediaVolumePercent", volPct)
            put("networkType", specs.networkRows.firstOrNull()?.value ?: "Bilinmiyor")
            put("accessibilityEnabled", ZeroAccessibilityService.isRunning)
            put("localTime", nowStr)
            put("installedApps", JSONArray(apps))
            put("screenTexts", JSONArray(screenTexts))
        }
    }

    fun executeActions(context: Context, actions: List<PhoneAgentAction>): List<String> {
        val notes = mutableListOf<String>()
        for (act in actions) {
            val res = runCatching { executeSingle(context, act.tool, act.args) }
                .getOrElse { "Hata (${act.tool}): ${it.message}" }
            if (res.isNotBlank()) notes.add(res)
        }
        return notes
    }

    private fun executeSingle(context: Context, tool: String, args: JSONObject): String {
        return when (tool) {
            "open_app" -> openApp(context, args.optString("app_name"))
            "toggle_flashlight" -> toggleFlashlight(context, args.optString("state", "toggle"))
            "control_volume" -> controlVolume(
                context = context,
                stream = args.optString("stream", "media"),
                action = args.optString("action", "set"),
                percent = args.optInt("percent", 50),
            )
            "media_control" -> controlPhoneMedia(context, args.optString("action", "play_pause"))
            "set_alarm" -> setAlarm(
                context = context,
                hour = args.optInt("hour", 8),
                minute = args.optInt("minute", 0),
                message = args.optString("message", "Zero Alarmı"),
            )
            "set_timer" -> setTimer(
                context = context,
                seconds = args.optInt("seconds", 60),
                message = args.optString("message", "Zero Zamanlayıcı"),
            )
            "make_call" -> makeCall(context, args.optString("contact_or_number"))
            "send_whatsapp" -> sendWhatsApp(
                context = context,
                contactOrNumber = args.optString("contact_or_number"),
                message = args.optString("message"),
            )
            "send_sms" -> sendSms(
                context = context,
                contactOrNumber = args.optString("contact_or_number"),
                message = args.optString("message"),
            )
            "play_youtube" -> playYouTube(context, args.optString("query"))
            "search_web" -> searchWeb(context, args.optString("query"))
            "open_url" -> openUrl(context, args.optString("url"))
            "open_maps" -> openMaps(context, args.optString("query"), args.optBoolean("navigate", false))
            "open_settings" -> openSettings(context, args.optString("section", "main"))
            "set_brightness" -> setBrightness(context, args.optInt("percent", 50))
            "screen_action" -> runScreenAction(context, args)
            "copy_clipboard" -> copyClipboard(context, args.optString("text"))
            else -> ""
        }
    }

    private fun getInstalledAppLabels(context: Context): List<Pair<String, String>> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = pm.queryIntentActivities(intent, 0)
        return resolved.mapNotNull { ri ->
            val pkg = ri.activityInfo?.packageName ?: return@mapNotNull null
            val label = ri.loadLabel(pm)?.toString()?.trim().orEmpty()
            if (label.isBlank()) null else label to pkg
        }
    }

    private fun openApp(context: Context, rawName: String): String {
        val query = rawName.trim().lowercase(Locale("tr", "TR"))
        if (query.isBlank()) return "Uygulama adı belirtilmedi"

        val aliasMap = mapOf(
            "ayarlar" to "settings",
            "hesap makinesi" to "calculator",
            "kamera" to "camera",
            "galeri" to "gallery",
            "fotoğraflar" to "photos",
            "tarayıcı" to "chrome",
            "haritalar" to "maps",
            "harita" to "maps",
            "mesajlar" to "messages",
            "rehber" to "contacts",
            "saat" to "clock",
            "dosyalar" to "files",
            "müzik" to "music",
        )
        val altQuery = aliasMap[query] ?: query

        val apps = getInstalledAppLabels(context)
        val matched = apps.firstOrNull { (label, _) ->
            label.lowercase(Locale("tr", "TR")) == query || label.lowercase(Locale.US) == altQuery
        } ?: apps.firstOrNull { (label, pkg) ->
            val low = label.lowercase(Locale("tr", "TR"))
            low.contains(query) || low.contains(altQuery) || pkg.lowercase(Locale.US).contains(altQuery)
        }

        if (matched != null) {
            val launch = context.packageManager.getLaunchIntentForPackage(matched.second)
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launch)
                return "${matched.first} açıldı"
            }
        }
        return "$rawName uygulaması bulunamadı"
    }

    private fun toggleFlashlight(context: Context, state: String): String {
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val backFlashId = cm.cameraIdList.firstOrNull { id ->
            val ch = cm.getCameraCharacteristics(id)
            ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true &&
                ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
        } ?: cm.cameraIdList.firstOrNull { id ->
            cm.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        } ?: return "Flaş bulunamadı"

        val desired = when (state.lowercase(Locale.US)) {
            "on" -> true
            "off" -> false
            else -> !torchEnabled
        }
        cm.setTorchMode(backFlashId, desired)
        torchEnabled = desired
        return if (desired) "Fener açıldı" else "Fener kapatıldı"
    }

    private fun controlVolume(context: Context, stream: String, action: String, percent: Int): String {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val streamType = when (stream.lowercase(Locale.US)) {
            "ring" -> AudioManager.STREAM_RING
            "alarm" -> AudioManager.STREAM_ALARM
            else -> AudioManager.STREAM_MUSIC
        }
        val maxVol = audio.getStreamMaxVolume(streamType).coerceAtLeast(1)
        when (action.lowercase(Locale.US)) {
            "set" -> {
                val target = ((percent.coerceIn(0, 100) / 100f) * maxVol).toInt().coerceIn(0, maxVol)
                audio.setStreamVolume(streamType, target, AudioManager.FLAG_SHOW_UI)
                return "Ses %$percent yapıldı"
            }
            "up" -> {
                audio.adjustStreamVolume(streamType, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI)
                return "Ses artırıldı"
            }
            "down" -> {
                audio.adjustStreamVolume(streamType, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI)
                return "Ses azaltıldı"
            }
            "mute" -> {
                audio.adjustStreamVolume(streamType, AudioManager.ADJUST_MUTE, AudioManager.FLAG_SHOW_UI)
                return "Ses kapatıldı"
            }
            "unmute" -> {
                audio.adjustStreamVolume(streamType, AudioManager.ADJUST_UNMUTE, AudioManager.FLAG_SHOW_UI)
                return "Ses açıldı"
            }
        }
        return ""
    }

    private fun controlPhoneMedia(context: Context, action: String): String {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val keyCode = when (action.lowercase(Locale.US)) {
            "play_pause" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "prev" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
            else -> return ""
        }
        val now = SystemClock.uptimeMillis()
        audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
        audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
        return "Medya: $action"
    }

    private fun setAlarm(context: Context, hour: Int, minute: Int, message: String): String {
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour.coerceIn(0, 23))
            putExtra(AlarmClock.EXTRA_MINUTES, minute.coerceIn(0, 59))
            putExtra(AlarmClock.EXTRA_MESSAGE, message)
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return String.format(Locale.US, "Alarm kuruldu: %02d:%02d", hour, minute)
    }

    private fun setTimer(context: Context, seconds: Int, message: String): String {
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds.coerceAtLeast(1))
            putExtra(AlarmClock.EXTRA_MESSAGE, message)
            putExtra(AlarmClock.EXTRA_SKIP_UI, false)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Zamanlayıcı başlatıldı (${seconds} sn)"
    }

    private fun resolveContactNumber(context: Context, contactOrNumber: String): String {
        val clean = contactOrNumber.trim()
        val digits = clean.filter { it.isDigit() || it == '+' }
        if (digits.length >= 7) return digits

        if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return clean
        }
        val needle = clean.lowercase(Locale("tr", "TR"))
        context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
            ),
            null,
            null,
            null,
        )?.use { cursor ->
            var partialNum: String? = null
            while (cursor.moveToNext()) {
                val name = cursor.getString(0)?.trim()?.lowercase(Locale("tr", "TR")).orEmpty()
                val num = cursor.getString(1)?.trim().orEmpty()
                if (name == needle && num.isNotBlank()) return num
                if (partialNum == null && name.contains(needle) && num.isNotBlank()) {
                    partialNum = num
                }
            }
            if (partialNum != null) return partialNum
        }
        return clean
    }

    private fun makeCall(context: Context, contactOrNumber: String): String {
        val target = resolveContactNumber(context, contactOrNumber)
        val digits = target.filter { it.isDigit() || it == '+' }
        if (digits.length < 3) return "Kişi/numara bulunamadı: $contactOrNumber (Rehber iznini kontrol edin)"
        val hasCallPerm = ContextCompat.checkSelfPermission(context, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED
        val action = if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL
        val intent = Intent(action, Uri.parse("tel:${Uri.encode(digits)}")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Aranıyor: $digits"
    }

    private fun sendWhatsApp(context: Context, contactOrNumber: String, message: String): String {
        val resolved = resolveContactNumber(context, contactOrNumber)
        var digits = resolved.filter { it.isDigit() }
        if (digits.startsWith("0") && digits.length == 11) {
            digits = "90" + digits.substring(1)
        } else if (digits.length == 10 && digits.startsWith("5")) {
            digits = "90$digits"
        }
        val encMsg = URLEncoder.encode(message, "UTF-8")
        val url = if (digits.length >= 10) {
            "https://api.whatsapp.com/send?phone=$digits&text=$encMsg"
        } else {
            "https://api.whatsapp.com/send?text=$encMsg"
        }
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "WhatsApp mesajı hazırlandı"
    }

    private fun sendSms(context: Context, contactOrNumber: String, message: String): String {
        val resolved = resolveContactNumber(context, contactOrNumber)
        val digits = resolved.filter { it.isDigit() || it == '+' }
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$digits")).apply {
            putExtra("sms_body", message)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "SMS ekranı açıldı"
    }

    private fun playYouTube(context: Context, query: String): String {
        val enc = URLEncoder.encode(query.trim(), "UTF-8")
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=$enc")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "YouTube araması açıldı: $query"
    }

    private fun searchWeb(context: Context, query: String): String {
        val enc = URLEncoder.encode(query.trim(), "UTF-8")
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=$enc")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Google araması açıldı"
    }

    private fun openUrl(context: Context, rawUrl: String): String {
        val url = if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) rawUrl else "https://$rawUrl"
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Açıldı: $url"
    }

    private fun openMaps(context: Context, query: String, navigate: Boolean): String {
        val enc = URLEncoder.encode(query.trim(), "UTF-8")
        val uri = if (navigate) Uri.parse("google.navigation:q=$enc") else Uri.parse("geo:0,0?q=$enc")
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
        } catch (_: Exception) {
            openUrl(context, "https://www.google.com/maps/search/?api=1&query=$enc")
        }
        return if (navigate) "Navigasyon başlatıldı: $query" else "Haritalar açıldı: $query"
    }

    private fun openSettings(context: Context, section: String): String {
        val action = when (section.lowercase(Locale.US)) {
            "wifi" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS
            "internet" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else Settings.ACTION_WIRELESS_SETTINGS
            "volume" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS
            "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "display" -> Settings.ACTION_DISPLAY_SETTINGS
            "battery" -> Settings.ACTION_BATTERY_SAVER_SETTINGS
            "sound" -> Settings.ACTION_SOUND_SETTINGS
            "location" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
            "accessibility" -> Settings.ACTION_ACCESSIBILITY_SETTINGS
            "developer" -> Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        return "Ayarlar açıldı: $section"
    }

    private fun setBrightness(context: Context, percent: Int): String {
        if (!Settings.System.canWrite(context)) {
            val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${context.packageName}")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            return "Parlaklık ayarı için 'Sistem ayarlarını değiştir' izni gerekli"
        }
        val value = ((percent.coerceIn(5, 100) / 100f) * 255f).toInt().coerceIn(10, 255)
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, value)
        return "Parlaklık %$percent yapıldı"
    }

    private fun runScreenAction(context: Context, args: JSONObject): String {
        val svc = ZeroAccessibilityService.instance
        if (svc == null) {
            openSettings(context, "accessibility")
            return "Ekran kontrolü için Erişilebilirlik → 'Tasyc Zero Kontrol' açılmalı"
        }
        val act = args.optString("action").lowercase(Locale.US)
        return when (act) {
            "click_text" -> {
                val target = args.optString("target")
                if (svc.clickByText(target)) "Tıklandı: $target" else "Ekranda bulunamadı: $target"
            }
            "scroll" -> {
                val dir = args.optString("direction", "down")
                if (svc.scrollDirection(dir)) "Kaydırıldı: $dir" else "Kaydırılamadı"
            }
            "type_text" -> {
                val txt = args.optString("text")
                if (svc.typeTextIntoFocused(txt)) "Yazıldı: $txt" else "Aktif yazı alanı bulunamadı"
            }
            else -> {
                if (svc.performGlobal(act)) "Ekran eylemi: $act" else "Desteklenmeyen eylem: $act"
            }
        }
    }

    private fun copyClipboard(context: Context, text: String): String {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("Zero", text))
        return "Telefon panosuna kopyalandı"
    }

    /** Fast local offline fallback if PC Zero server is temporarily unreachable. */
    fun tryOfflineFallback(context: Context, text: String): Pair<String, List<ZeroActionBadge>>? {
        val low = text.trim().lowercase(Locale("tr", "TR"))
        return when {
            low.contains("fener") && low.contains("kapa") -> {
                val r = toggleFlashlight(context, "off")
                r to listOf(ZeroActionBadge("toggle_flashlight", "off"))
            }
            low.contains("fener") -> {
                val r = toggleFlashlight(context, "on")
                r to listOf(ZeroActionBadge("toggle_flashlight", "on"))
            }
            low.contains("şarj") || low.contains("pil") -> {
                val s = PhoneSpecsCollector.collect(context)
                "Pil seviyen %${s.batteryPercent}, durum: ${s.batterySummary}." to listOf(ZeroActionBadge("get_phone_status", "pil"))
            }
            low.contains("depolama") || low.contains("boş yer") -> {
                val s = PhoneSpecsCollector.collect(context)
                "Telefon depolama durumun ${s.storageSummary} (doluluk %${s.storagePercent.toInt()})." to listOf(ZeroActionBadge("get_phone_status", "depolama"))
            }
            low.contains("wifi") || low.contains("wi-fi") -> {
                openSettings(context, "wifi")
                "Wi-Fi ayarlarını açtım." to listOf(ZeroActionBadge("open_settings", "wifi"))
            }
            low.contains("bluetooth") -> {
                openSettings(context, "bluetooth")
                "Bluetooth ayarlarını açtım." to listOf(ZeroActionBadge("open_settings", "bluetooth"))
            }
            low.endsWith(" aç") || low.endsWith("'ı aç") || low.endsWith("'i aç") || low.endsWith("'u aç") -> {
                val appName = low.replace(Regex("('ı|'i|'u|'ü|ı|i)?\\s*aç$"), "").trim()
                if (appName.isNotBlank()) {
                    val r = openApp(context, appName)
                    r to listOf(ZeroActionBadge("open_app", appName))
                } else null
            }
            else -> null
        }
    }
}
