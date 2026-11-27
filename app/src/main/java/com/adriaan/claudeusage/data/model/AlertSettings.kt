package com.adriaan.claudeusage.data.model

/**
 * User-configured usage alerts. Each threshold is a percent-consumed value (0..100);
 * a notification fires once per window when usage reaches it.
 */
data class AlertSettings(
    val sessionEnabled: Boolean = false,
    val sessionThreshold: Int = DEFAULT_THRESHOLD,
    val weeklyEnabled: Boolean = false,
    val weeklyThreshold: Int = DEFAULT_THRESHOLD
) {
    val anyEnabled: Boolean get() = sessionEnabled || weeklyEnabled

    /** Active threshold for this window, or null if alerts are off for its group. */
    fun thresholdFor(limit: UsageLimit): Int? = when (limit.group) {
        UsageLimit.GROUP_SESSION -> sessionThreshold.takeIf { sessionEnabled }
        UsageLimit.GROUP_WEEKLY -> weeklyThreshold.takeIf { weeklyEnabled }
        else -> null
    }

    companion object {
        const val DEFAULT_THRESHOLD = 80
        const val MIN_THRESHOLD = 10
        const val MAX_THRESHOLD = 100
        const val STEP = 5

        fun clamp(value: Int): Int = value.coerceIn(MIN_THRESHOLD, MAX_THRESHOLD)
    }
}
