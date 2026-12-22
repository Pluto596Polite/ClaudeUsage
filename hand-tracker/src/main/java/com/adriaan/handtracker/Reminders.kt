package com.adriaan.handtracker

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** Keeps exactly one alarm set, for the next reminder due. Each alarm sets the one after it. */
object Reminders {
    const val DUE = "com.adriaan.handtracker.DUE"
    const val SNOOZED = "com.adriaan.handtracker.SNOOZED"
    const val MIDNIGHT = "com.adriaan.handtracker.MIDNIGHT"

    fun next(settings: JSONObject, now: LocalDateTime): LocalDateTime? =
        settings.optJSONArray("reminders").objects().filter { it.optBoolean("on") }.mapNotNull { r ->
            val time = try { LocalTime.parse(r.optString("time")) } catch (_: Exception) { return@mapNotNull null }
            val days = r.optJSONArray("days") ?: return@mapNotNull null
            val set = (0 until days.length()).map(days::optInt) // 0 is Sunday
            (0L..7L).map { now.toLocalDate().plusDays(it).atTime(time) }
                .firstOrNull { it.isAfter(now) && it.dayOfWeek.value % 7 in set }
        }.minOrNull()

    fun schedule(context: Context) {
        val now = LocalDateTime.now()
        val due = next(Store(context).settings(), now)
        if (due == null) alarms(context).cancel(intent(context, DUE)) else exact(context, due, DUE)
        // Turns the widget over to the new day. A few minutes late is fine.
        alarms(context).set(AlarmManager.RTC, millis(now.toLocalDate().plusDays(1).atTime(0, 1)), intent(context, MIDNIGHT))
    }

    fun snooze(context: Context) {
        val minutes = Store(context).settings().optLong("snooze", 30).coerceIn(1, 720)
        exact(context, LocalDateTime.now().plusMinutes(minutes), SNOOZED)
    }

    fun canBeExact(context: Context) = Build.VERSION.SDK_INT < 31 || alarms(context).canScheduleExactAlarms()

    private fun exact(context: Context, at: LocalDateTime, action: String) {
        val am = alarms(context)
        if (canBeExact(context)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis(at), intent(context, action))
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, millis(at), intent(context, action))
    }

    private fun millis(t: LocalDateTime) = t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    private fun alarms(context: Context) = context.getSystemService(AlarmManager::class.java)
    private fun intent(context: Context, action: String) = PendingIntent.getBroadcast(
        context, 0, Intent(context, AlarmReceiver::class.java).setAction(action),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}

/** Alarms, plus the system events that wipe or shift them (restart, app update, clock change). */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val store = Store(context)
        when (intent.action) {
            Reminders.DUE -> {
                val skip = store.settings().optLong("skip", 0)
                val ago = store.today().minutesAgo
                if (skip == 0L || ago == null || ago !in 0 until skip) QuickLog.remind(context)
            }
            Reminders.SNOOZED -> QuickLog.remind(context)
        }
        Reminders.schedule(context)
        QuickLog.refresh(context)
    }
}
