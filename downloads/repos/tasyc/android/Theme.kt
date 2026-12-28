package com.tasyc.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object TasycColors {
    val BgMain = Color(0xFF080D19)
    val BgSec = Color(0xFF0D1627)
    val BgCard = Color(0xFF111D30)
    val BgSoft = Color(0xFF0A1220)
    val Border = Color(0xFF1B3047)
    val Accent = Color(0xFF16A6D8)
    val AccentLight = Color(0xFF38BDF8)
    val TextMain = Color(0xFFE8EEF7)
    val TextSec = Color(0xFF8C9BB0)
    val Success = Color(0xFF22C58B)
    val Warn = Color(0xFFF59E0B)
    val Danger = Color(0xFFEF5350)
}

private val TasycDarkScheme = darkColorScheme(
    primary = TasycColors.Accent,
    onPrimary = Color(0xFF05101C),
    secondary = TasycColors.AccentLight,
    background = TasycColors.BgMain,
    surface = TasycColors.BgCard,
    surfaceVariant = TasycColors.BgSec,
    onBackground = TasycColors.TextMain,
    onSurface = TasycColors.TextMain,
    onSurfaceVariant = TasycColors.TextSec,
    outline = TasycColors.Border,
    error = TasycColors.Danger,
)

@Composable
fun TasycTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TasycDarkScheme,
        content = content,
    )
}

@Composable
fun SectionCard(
    title: String,
    badge: String? = null,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = TasycColors.BgCard),
        border = BorderStroke(1.dp, TasycColors.Border),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = title.uppercase(),
                    color = TasycColors.AccentLight,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.6.sp,
                )
                if (!badge.isNullOrBlank()) {
                    Text(
                        text = badge,
                        color = TasycColors.TextSec,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
            HorizontalDivider(color = TasycColors.Border)
            content()
        }
    }
}

@Composable
fun SpecRow(label: String, value: String) {
    if (value.isBlank()) return
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(7.dp))
            .background(TasycColors.BgSoft)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top,
    ) {
        Text(
            text = label,
            color = TasycColors.TextSec,
            fontSize = 12.sp,
            modifier = Modifier.weight(0.42f),
        )
        Text(
            text = value,
            color = TasycColors.TextMain,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(0.58f),
        )
    }
}

@Composable
fun UsageBar(percent: Float, modifier: Modifier = Modifier) {
    val clamped = (percent / 100f).coerceIn(0f, 1f)
    val barColor = when {
        percent >= 88f -> TasycColors.Danger
        percent >= 70f -> TasycColors.Warn
        else -> TasycColors.Accent
    }
    LinearProgressIndicator(
        progress = { clamped },
        modifier = modifier
            .fillMaxWidth()
            .height(7.dp)
            .clip(RoundedCornerShape(99.dp)),
        color = barColor,
        trackColor = TasycColors.BgSoft,
    )
}
