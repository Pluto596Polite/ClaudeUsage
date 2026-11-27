package com.adriaan.claudeusage.ui.component

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.adriaan.claudeusage.data.model.AlertSettings
import kotlin.math.roundToInt

/** Edit session (5-hour) and weekly alert thresholds. Changes apply only on Save. */
@Composable
fun AlertSettingsDialog(
    initial: AlertSettings,
    onDismiss: () -> Unit,
    onSave: (AlertSettings) -> Unit
) {
    var draft by remember { mutableStateOf(initial) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Usage alerts") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "Get notified when usage reaches a threshold. Checked on every refresh (background refresh runs about every 15 minutes).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                ThresholdRow(
                    label = "5-hour session",
                    enabled = draft.sessionEnabled,
                    threshold = draft.sessionThreshold,
                    onEnabledChange = { draft = draft.copy(sessionEnabled = it) },
                    onThresholdChange = { draft = draft.copy(sessionThreshold = it) }
                )
                HorizontalDivider()
                ThresholdRow(
                    label = "Weekly",
                    enabled = draft.weeklyEnabled,
                    threshold = draft.weeklyThreshold,
                    onEnabledChange = { draft = draft.copy(weeklyEnabled = it) },
                    onThresholdChange = { draft = draft.copy(weeklyThreshold = it) }
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(draft) }) { Text("Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
private fun ThresholdRow(
    label: String,
    enabled: Boolean,
    threshold: Int,
    onEnabledChange: (Boolean) -> Unit,
    onThresholdChange: (Int) -> Unit
) {
    val range = AlertSettings.MIN_THRESHOLD..AlertSettings.MAX_THRESHOLD
    // Slider "steps" = number of stops between the two ends.
    val steps = (range.last - range.first) / AlertSettings.STEP - 1

    Column {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Medium)
                Text(
                    text = if (enabled) "Alert at $threshold%" else "Off",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Switch(checked = enabled, onCheckedChange = onEnabledChange)
        }
        Slider(
            value = threshold.toFloat(),
            onValueChange = { onThresholdChange(AlertSettings.clamp(it.roundToInt())) },
            valueRange = range.first.toFloat()..range.last.toFloat(),
            steps = steps,
            enabled = enabled,
            colors = SliderDefaults.colors(),
            modifier = Modifier.padding(top = 4.dp)
        )
    }
}
