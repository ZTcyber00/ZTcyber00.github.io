package com.tasyc.app.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale

class ZeroAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: ZeroAccessibilityService? = null
            private set

        val isRunning: Boolean
            get() = instance != null
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // On-demand queries via instance methods keep CPU & battery overhead near zero
    }

    override fun onInterrupt() {
        // No-op
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun collectVisibleTexts(maxItems: Int = 40): List<String> {
        val root = rootInActiveWindow ?: return emptyList()
        val results = LinkedHashSet<String>()
        fun traverse(node: AccessibilityNodeInfo?) {
            if (node == null || results.size >= maxItems) return
            val txt = node.text?.toString()?.trim()
            val desc = node.contentDescription?.toString()?.trim()
            if (!txt.isNullOrBlank() && txt.length <= 80) results.add(txt)
            if (!desc.isNullOrBlank() && desc.length <= 80) results.add(desc)
            for (i in 0 until node.childCount) {
                traverse(node.getChild(i))
            }
        }
        try {
            traverse(root)
        } catch (_: Exception) {
        }
        return results.toList()
    }

    fun clickByText(target: String): Boolean {
        val needle = target.trim().lowercase(Locale("tr", "TR"))
        if (needle.isBlank()) return false
        val root = rootInActiveWindow ?: return false

        var exactMatch: AccessibilityNodeInfo? = null
        var partialMatch: AccessibilityNodeInfo? = null

        fun search(node: AccessibilityNodeInfo?) {
            if (node == null || exactMatch != null) return
            val txt = node.text?.toString()?.trim()?.lowercase(Locale("tr", "TR")).orEmpty()
            val desc = node.contentDescription?.toString()?.trim()?.lowercase(Locale("tr", "TR")).orEmpty()
            if (txt == needle || desc == needle) {
                exactMatch = node
                return
            }
            if (partialMatch == null && (txt.contains(needle) || desc.contains(needle))) {
                partialMatch = node
            }
            for (i in 0 until node.childCount) {
                search(node.getChild(i))
            }
        }

        search(root)
        val matched = exactMatch ?: partialMatch ?: return false

        // Walk up to find a clickable parent
        var clickable: AccessibilityNodeInfo? = matched
        while (clickable != null && !clickable.isClickable) {
            clickable = clickable.parent
        }
        if (clickable != null && clickable.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
            return true
        }

        // Fallback: dispatch tap gesture at node center
        val rect = Rect()
        matched.getBoundsInScreen(rect)
        if (rect.width() > 0 && rect.height() > 0) {
            val cx = rect.exactCenterX()
            val cy = rect.exactCenterY()
            return dispatchTap(cx, cy)
        }
        return false
    }

    fun dispatchTap(x: Float, y: Float): Boolean {
        val path = Path().apply { moveTo(x, y) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 60L)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    fun scrollDirection(direction: String): Boolean {
        val dm = resources.displayMetrics
        val w = dm.widthPixels.toFloat()
        val h = dm.heightPixels.toFloat()
        val path = Path()
        when (direction.lowercase(Locale.US)) {
            "down" -> {
                path.moveTo(w * 0.5f, h * 0.72f)
                path.lineTo(w * 0.5f, h * 0.28f)
            }
            "up" -> {
                path.moveTo(w * 0.5f, h * 0.28f)
                path.lineTo(w * 0.5f, h * 0.72f)
            }
            "left" -> {
                path.moveTo(w * 0.80f, h * 0.5f)
                path.lineTo(w * 0.20f, h * 0.5f)
            }
            "right" -> {
                path.moveTo(w * 0.20f, h * 0.5f)
                path.lineTo(w * 0.80f, h * 0.5f)
            }
            else -> return false
        }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 320L)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    fun typeTextIntoFocused(text: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return false
        val args = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
        }
        return focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
    }

    fun performGlobal(action: String): Boolean {
        val code = when (action.lowercase(Locale.US)) {
            "back" -> GLOBAL_ACTION_BACK
            "home" -> GLOBAL_ACTION_HOME
            "recents" -> GLOBAL_ACTION_RECENTS
            "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
            "quick_settings" -> GLOBAL_ACTION_QUICK_SETTINGS
            "screenshot" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) GLOBAL_ACTION_TAKE_SCREENSHOT else return false
            "lock_screen" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) GLOBAL_ACTION_LOCK_SCREEN else return false
            else -> return false
        }
        return performGlobalAction(code)
    }
}
