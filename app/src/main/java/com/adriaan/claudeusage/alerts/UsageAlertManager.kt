package com.adriaan.claudeusage.alerts

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.adriaan.claudeusage.MainActivity
import com.adriaan.claudeusage.R
import com.adriaan.claudeusage.data.model.AlertSettings
import com.adriaan.claudeusage.data.model.UsageLimit
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Duration
import java.time.Instant

// Separate store from "session" so alert settings survive sign-out (clearSession wipes that file).
private val Context.alertStore: DataStore<Preferences> by preferencesDataStore(name = "alerts")

/**
 * Persists alert thresholds and posts a notification when a usage window crosses its threshold.
 * Each (window, reset time, threshold) combination notifies at most once, so the 15-minute
 * background refresh doesn't spam the user.
 */
class UsageAlertManager(context: Context) {

    private val appContext = context.applicationContext
    private val store = appContext.alertStore

    val settings: Flow<AlertSettings> = store.data.map { prefs ->
        AlertSettings(
            sessionEnabled = prefs[KEY_SESSION_ENABLED] ?: false,
            sessionThreshold = prefs[KEY_SESSION_THRESHOLD] ?: AlertSettings.DEFAULT_THRESHOLD,
            weeklyEnabled = prefs[KEY_WEEKLY_ENABLED] ?: false,
            weeklyThreshold = prefs[KEY_WEEKLY_THRESHOLD] ?: AlertSettings.DEFAULT_THRESHOLD
        )
    }

    suspend fun saveSettings(settings: AlertSettings) {
        store.edit { prefs ->
            prefs[KEY_SESSION_ENABLED] = settings.sessionEnabled
            prefs[KEY_SESSION_THRESHOLD] = AlertSettings.clamp(settings.sessionThreshold)
            prefs[KEY_WEEKLY_ENABLED] = settings.weeklyEnabled
            prefs[KEY_WEEKLY_THRESHOLD] = AlertSettings.clamp(settings.weeklyThreshold)
        }
    }

    /** Check fresh limits against thresholds and notify for any newly crossed window. */
    suspend fun evaluate(limits: List<UsageLimit>) = evaluateLock.withLock {
        val current = settings.first()
        if (!current.anyEnabled || limits.isEmpty()) return@withLock

        val alreadySent = store.data.first()[KEY_SENT] ?: emptySet()
        val sent = mutableSetOf<String>()

        for (limit in limits) {
            val threshold = current.thresholdFor(limit) ?: continue
            if (limit.percent < threshold) continue

            val key = dedupeKey(limit, threshold)
            // Only mark as sent once actually posted — if notifications are blocked,
            // retry on the next refresh after the user grants permission.
            if (key in alreadySent || postNotification(limit, threshold)) {
                sent += key
            }
        }

        // Keys for expired windows drop out naturally, keeping the set small.
        store.edit { it[KEY_SENT] = sent }
    }

    fun hasNotificationPermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(
                appContext, Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission") // Guarded by hasNotificationPermission()
    private fun postNotification(limit: UsageLimit, threshold: Int): Boolean {
        val manager = NotificationManagerCompat.from(appContext)
        if (!hasNotificationPermission() || !manager.areNotificationsEnabled()) return false

        createChannel(appContext)

        val openApp = PendingIntent.getActivity(
            appContext,
            0,
            Intent(appContext, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val body = buildString {
            append("${limit.percent}% used (alert set at $threshold%).")
            resetCountdown(limit.resetsAt)?.let { append(" Resets in $it.") }
        }

        val notification = NotificationCompat.Builder(appContext, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("${limit.title} usage alert")
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .build()

        // One notification slot per window kind — a newer alert replaces the older one.
        manager.notify(NOTIFICATION_ID_BASE + limit.kind.hashCode(), notification)
        return true
    }

    private fun dedupeKey(limit: UsageLimit, threshold: Int) =
        "${limit.kind}|${limit.resetsAt.orEmpty()}|$threshold"

    private fun resetCountdown(iso: String?): String? = try {
        iso?.let {
            val remaining = Duration.between(Instant.now(), Instant.parse(it))
            if (remaining.isNegative) null
            else {
                val days = remaining.toDays()
                val hours = remaining.toHours() % 24
                val minutes = remaining.toMinutes() % 60
                when {
                    days > 0 -> "${days}d ${hours}h"
                    hours > 0 -> "${hours}h ${minutes}m"
                    else -> "${minutes.coerceAtLeast(1)}m"
                }
            }
        }
    } catch (e: Exception) {
        null
    }

    companion object {
        const val CHANNEL_ID = "usage_alerts"
        private const val NOTIFICATION_ID_BASE = 1000

        private val KEY_SESSION_ENABLED = booleanPreferencesKey("session_alert_enabled")
        private val KEY_SESSION_THRESHOLD = intPreferencesKey("session_alert_threshold")
        private val KEY_WEEKLY_ENABLED = booleanPreferencesKey("weekly_alert_enabled")
        private val KEY_WEEKLY_THRESHOLD = intPreferencesKey("weekly_alert_threshold")
        private val KEY_SENT = stringSetPreferencesKey("sent_alerts")

        // Worker and UI may refresh at the same moment; serialise so an alert can't post twice.
        private val evaluateLock = Mutex()

        fun createChannel(context: Context) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Usage alerts",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Notifies when session or weekly usage reaches your threshold"
            }
            context.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(channel)
        }
    }
}
