package com.tasyc.app.data

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import java.io.File

class ZeroAudioRecorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var outputFile: File? = null

    val isRecording: Boolean get() = recorder != null

    fun start(): Result<Unit> = runCatching {
        cancel()
        val file = File(context.cacheDir, "zero_voice_${System.currentTimeMillis()}.m4a")
        val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(context)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        rec.setAudioSource(MediaRecorder.AudioSource.MIC)
        rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        rec.setAudioSamplingRate(16000)
        rec.setAudioEncodingBitRate(64000)
        rec.setAudioChannels(1)
        rec.setOutputFile(file.absolutePath)
        rec.prepare()
        rec.start()
        recorder = rec
        outputFile = file
    }

    fun readNormalizedAmplitude(): Float {
        val rec = recorder ?: return 0f
        return try {
            (rec.maxAmplitude / 18000f).coerceIn(0f, 1f)
        } catch (_: Exception) {
            0f
        }
    }

    fun stopAndReadBase64(): Result<Pair<String, String>> = runCatching {
        val rec = recorder ?: error("Aktif ses kaydı yok.")
        val file = outputFile ?: error("Ses dosyası bulunamadı.")
        recorder = null
        outputFile = null
        try {
            rec.stop()
        } finally {
            try {
                rec.reset()
                rec.release()
            } catch (_: Exception) {
            }
        }
        val bytes = try {
            if (!file.exists() || file.length() < 800L) {
                error("Ses kaydı çok kısa, lütfen konuşup tekrar deneyin.")
            }
            file.readBytes()
        } finally {
            file.delete()
        }
        val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
        b64 to "audio/mp4"
    }

    fun cancel() {
        val rec = recorder
        recorder = null
        if (rec != null) {
            try {
                rec.stop()
            } catch (_: Exception) {
            }
            try {
                rec.reset()
                rec.release()
            } catch (_: Exception) {
            }
        }
        outputFile?.delete()
        outputFile = null
    }
}

class ZeroTtsPlayer(private val context: Context) {
    private var player: MediaPlayer? = null
    private var tempFile: File? = null

    fun playMp3(
        mp3Bytes: ByteArray,
        onStart: () -> Unit,
        onFinished: () -> Unit,
        onError: (String) -> Unit,
    ) {
        stop()
        if (mp3Bytes.isEmpty()) {
            onFinished()
            return
        }
        try {
            val file = File(context.cacheDir, "zero_tts_${System.currentTimeMillis()}.mp3")
            file.writeBytes(mp3Bytes)
            tempFile = file

            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(file.absolutePath)
                setOnPreparedListener {
                    onStart()
                    it.start()
                }
                setOnCompletionListener {
                    stop()
                    onFinished()
                }
                setOnErrorListener { _, what, extra ->
                    stop()
                    onError("Ses oynatma hatası ($what/$extra)")
                    true
                }
                prepareAsync()
            }
            player = mp
        } catch (e: Exception) {
            stop()
            onError(e.message ?: "Ses oynatılamadı")
        }
    }

    fun stop() {
        val mp = player
        player = null
        if (mp != null) {
            try {
                if (mp.isPlaying) mp.stop()
            } catch (_: Exception) {
            }
            try {
                mp.reset()
                mp.release()
            } catch (_: Exception) {
            }
        }
        tempFile?.delete()
        tempFile = null
    }
}
