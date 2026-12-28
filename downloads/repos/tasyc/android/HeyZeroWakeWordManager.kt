package com.tasyc.app.data

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import java.util.Locale

class HeyZeroWakeWordManager(
    private val context: Context,
    private val onWakeDetected: (commandAfterWake: String?, fullTranscript: String) -> Unit,
    private val onFollowUpCommand: (commandText: String) -> Unit,
    private val onListeningChanged: (active: Boolean, awaitingCommand: Boolean) -> Unit,
    private val onStatusNote: (String) -> Unit,
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var enabled = false
    private var paused = false
    private var awaitingCommand = false
    private var awaitingSinceMs = 0L
    private var isListeningNow = false
    private var consecutiveErrors = 0

    private val wakeRegex = Regex(
        pattern = """(?:\b(?:hey|ey|hay|merhaba|selam)\s+(?:zero|ziro|zera|zira|sero|ciro|siro|zoro)\b|\b(?:zero|ziro)\b)[\s,:.!?-]*""",
        options = setOf(RegexOption.IGNORE_CASE),
    )

    private val restartRunnable = Runnable {
        if (enabled && !paused) {
            startSessionOnMain()
        }
    }

    fun isAvailable(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

    fun hasMicPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun start() {
        mainHandler.post {
            if (!hasMicPermission()) {
                enabled = false
                onListeningChanged(false, false)
                onStatusNote("Hey Zero için mikrofon izni gerekli")
                return@post
            }
            if (!isAvailable()) {
                enabled = false
                onListeningChanged(false, false)
                onStatusNote("Bu cihazda ses tanıma servisi bulunamadı")
                return@post
            }
            enabled = true
            paused = false
            awaitingCommand = false
            consecutiveErrors = 0
            startSessionOnMain()
        }
    }

    fun stop() {
        mainHandler.post {
            enabled = false
            paused = false
            awaitingCommand = false
            mainHandler.removeCallbacks(restartRunnable)
            destroyRecognizerOnMain()
            onListeningChanged(false, false)
        }
    }

    fun pause() {
        mainHandler.post {
            paused = true
            awaitingCommand = false
            mainHandler.removeCallbacks(restartRunnable)
            destroyRecognizerOnMain()
            onListeningChanged(false, false)
        }
    }

    fun resume(delayMs: Long = 450L) {
        mainHandler.post {
            if (!enabled) return@post
            paused = false
            mainHandler.removeCallbacks(restartRunnable)
            mainHandler.postDelayed(restartRunnable, delayMs)
        }
    }

    private fun playWakeBeep() {
        try {
            val tg = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 75)
            tg.startTone(ToneGenerator.TONE_PROP_BEEP, 130)
            mainHandler.postDelayed({ runCatching { tg.release() } }, 220L)
        } catch (_: Exception) {
        }
    }

    private fun createIntent(): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR")
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "tr-TR")
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
        putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L)
    }

    private fun startSessionOnMain() {
        if (!enabled || paused || !hasMicPermission()) return
        if (awaitingCommand && System.currentTimeMillis() - awaitingSinceMs > 12_000L) {
            awaitingCommand = false
        }
        destroyRecognizerOnMain()
        try {
            val rec = SpeechRecognizer.createSpeechRecognizer(context)
            rec.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    isListeningNow = true
                    consecutiveErrors = 0
                    onListeningChanged(true, awaitingCommand)
                }

                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {
                    isListeningNow = false
                }

                override fun onError(error: Int) {
                    isListeningNow = false
                    if (!enabled || paused) return
                    consecutiveErrors++
                    if (awaitingCommand && (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)) {
                        awaitingCommand = false
                    }
                    val backoffMs = when {
                        error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> 450L
                        error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> 1100L
                        consecutiveErrors >= 4 -> 2200L
                        else -> 800L
                    }
                    onListeningChanged(true, awaitingCommand)
                    scheduleRestart(backoffMs)
                }

                override fun onResults(results: Bundle?) {
                    isListeningNow = false
                    if (!enabled || paused) return
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
                    handleRecognized(matches)
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    // Wait for final result so full one-shot commands ("Hey Zero, feneri aç") aren't cut off
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            recognizer = rec
            rec.startListening(createIntent())
        } catch (e: Exception) {
            isListeningNow = false
            onStatusNote("Hey Zero dinleyici hatası: ${e.message}")
            scheduleRestart(2000L)
        }
    }

    private fun handleRecognized(matches: List<String>) {
        val primary = matches.firstOrNull()?.trim().orEmpty()
        if (primary.isBlank()) {
            scheduleRestart(400L)
            return
        }

        // If we already heard "Hey Zero" and are awaiting the command sentence:
        if (awaitingCommand) {
            awaitingCommand = false
            val cleaned = stripLeadingWakeWord(primary).ifBlank { primary }
            pause()
            onFollowUpCommand(cleaned)
            return
        }

        // Check all candidate transcriptions for wake word
        for (candidate in matches) {
            val match = wakeRegex.find(candidate)
            if (match != null) {
                val after = candidate.substring(match.range.last + 1).trim()
                playWakeBeep()
                if (after.length >= 2) {
                    // One-shot: "Hey Zero, feneri aç"
                    pause()
                    onWakeDetected(after, candidate)
                } else {
                    // Wake-only: "Hey Zero" -> immediately capture follow-up command!
                    awaitingCommand = true
                    awaitingSinceMs = System.currentTimeMillis()
                    onWakeDetected(null, candidate)
                    scheduleRestart(250L)
                }
                return
            }
        }

        scheduleRestart(400L)
    }

    private fun stripLeadingWakeWord(text: String): String {
        val m = wakeRegex.find(text) ?: return text.trim()
        return if (m.range.first <= 2) {
            text.substring(m.range.last + 1).trim()
        } else {
            text.trim()
        }
    }

    private fun scheduleRestart(delayMs: Long) {
        if (!enabled || paused) return
        mainHandler.removeCallbacks(restartRunnable)
        mainHandler.postDelayed(restartRunnable, delayMs)
    }

    private fun destroyRecognizerOnMain() {
        val rec = recognizer
        recognizer = null
        isListeningNow = false
        if (rec != null) {
            try {
                rec.cancel()
            } catch (_: Exception) {
            }
            try {
                rec.destroy()
            } catch (_: Exception) {
            }
        }
    }
}
