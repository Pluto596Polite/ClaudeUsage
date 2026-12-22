package com.adriaan.handtracker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews

/** The pain scale and activity buttons, drawn in the notification drawer and on the home screen. */
object QuickLog {
    const val REMINDER = 1
    const val PINNED = 2
    private const val CH_REMIND = "reminders"
    private const val CH_PINNED = "pinned"

    private val PAIN = intArrayOf(R.id.p0, R.id.p1, R.id.p2, R.id.p3, R.id.p4, R.id.p5)
    private val SCALE = intArrayOf(R.drawable.s0, R.drawable.s1, R.drawable.s2, R.drawable.s3, R.drawable.s4, R.drawable.s5)
    private val BAR = intArrayOf(R.drawable.n0, R.drawable.n1, R.drawable.n2, R.drawable.n3, R.drawable.n4, R.drawable.n5)
    private val BAR_ON = intArrayOf(R.drawable.n0_on, R.drawable.n1_on, R.drawable.n2_on, R.drawable.n3_on, R.drawable.n4_on, R.drawable.n5_on)
    private val ACTS = intArrayOf(R.id.a0, R.id.a1, R.id.a2, R.id.a3, R.id.a4, R.id.a5)

    private fun notes(context: Context) = context.getSystemService(NotificationManager::class.java)

    fun channels(context: Context) = notes(context).createNotificationChannels(listOf(
        NotificationChannel(CH_REMIND, context.getString(R.string.ch_reminders), NotificationManager.IMPORTANCE_HIGH),
        NotificationChannel(CH_PINNED, context.getString(R.string.ch_pinned), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) },
    ))

    fun status(t: Store.Today): String = when {
        t.pain == null -> "How does your hand feel?"
        t.pain >= 4 -> "Pain ${t.pain}: sudden, pale or cold? Get help"
        t.pain == 0 -> "No pain, logged ${t.time}"
        else -> "Pain ${t.pain}, logged ${t.time}"
    }

    fun views(context: Context, layout: Int): RemoteViews {
        val store = Store(context)
        val today = store.today()
        val note = layout == R.layout.notification // quieter than the widget, to sit well among other notifications
        val rv = RemoteViews(context.packageName, layout)
        rv.setTextViewText(R.id.status, status(today))
        PAIN.forEachIndexed { i, v ->
            // Highlight only a fresh reading, so an old one doesn't look like the answer to a new reminder.
            val on = today.pain == i && (today.minutesAgo ?: 99) in 0..9
            rv.setInt(v, "setBackgroundResource", if (note) (if (on) BAR_ON else BAR)[i] else if (on) R.drawable.btn_on else SCALE[i])
            rv.setTextColor(v, context.getColor(if (i < 3 || on && !note) R.color.on_ink else R.color.white))
            rv.setContentDescription(v, if (i == 0) "Log no pain" else "Log pain $i of 5")
            rv.setOnClickPendingIntent(v, action(context, "pain", "$i"))
        }
        val names = store.quickActivities(ACTS.size)
        ACTS.forEachIndexed { i, v ->
            val name = names.getOrNull(i)
            rv.setViewVisibility(v, if (name == null) View.INVISIBLE else View.VISIBLE)
            if (name != null) {
                val on = name.lowercase() in today.activities
                rv.setTextViewText(v, name)
                rv.setInt(v, "setBackgroundResource", if (note) (if (on) R.drawable.chip_on else R.drawable.chip) else if (on) R.drawable.btn_on else R.drawable.btn)
                rv.setTextColor(v, context.getColor(if (!on) R.color.ink else if (note) R.color.chip_on_ink else R.color.on_ink))
                rv.setContentDescription(v, if (on) "$name, logged today. Tap to remove" else "Log $name")
                rv.setOnClickPendingIntent(v, action(context, "activity", name))
            }
        }
        rv.setOnClickPendingIntent(R.id.open, openApp(context))
        return rv
    }

    private fun build(context: Context, id: Int): Notification {
        val big = views(context, R.layout.notification)
        val reminder = id == REMINDER
        big.setViewVisibility(R.id.snooze, if (reminder) View.VISIBLE else View.GONE)
        big.setViewVisibility(R.id.done, if (reminder) View.VISIBLE else View.GONE)
        big.setOnClickPendingIntent(R.id.snooze, action(context, "snooze", ""))
        big.setOnClickPendingIntent(R.id.done, action(context, "done", ""))
        return Notification.Builder(context, if (reminder) CH_REMIND else CH_PINNED)
            .setSmallIcon(R.drawable.ic_note)
            .setColor(context.getColor(R.color.brand))
            .setContentTitle(context.getString(if (reminder) R.string.remind_title else R.string.pinned_title))
            .setContentText(status(Store(context).today()))
            .setStyle(Notification.DecoratedCustomViewStyle())
            .setCustomBigContentView(big)
            .setContentIntent(openApp(context))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(true)
            .setShowWhen(reminder)
            .setOngoing(!reminder)
            .build()
    }

    fun remind(context: Context) {
        channels(context)
        notes(context).cancel(REMINDER) // so an unanswered earlier one alerts again
        notes(context).notify(REMINDER, build(context, REMINDER))
    }

    /** Redraws every surface that is showing. */
    fun refresh(context: Context) {
        channels(context)
        val nm = notes(context)
        if (nm.activeNotifications.any { it.id == REMINDER }) nm.notify(REMINDER, build(context, REMINDER))
        if (Store(context).settings().optBoolean("pinned")) nm.notify(PINNED, build(context, PINNED)) else nm.cancel(PINNED)
        val wm = AppWidgetManager.getInstance(context) ?: return
        val ids = wm.getAppWidgetIds(ComponentName(context, QuickWidget::class.java))
        if (ids.isNotEmpty()) wm.updateAppWidget(ids, views(context, R.layout.widget))
    }

    fun dismiss(context: Context) = notes(context).cancel(REMINDER)

    /** The data address keeps each button's pending intent distinct. */
    private fun action(context: Context, kind: String, value: String) = PendingIntent.getBroadcast(
        context, 0, Intent(context, QuickReceiver::class.java).setData(Uri.fromParts("quick", kind, value)),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    private fun openApp(context: Context) = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}

class QuickReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val uri = intent.data ?: return
        val value = uri.fragment.orEmpty()
        val store = Store(context)
        when (uri.schemeSpecificPart) {
            "pain" -> store.logPain(value.toIntOrNull()?.takeIf { it in 0..5 } ?: return)
            "activity" -> if (value.isNotBlank()) store.toggleActivity(value)
            "snooze" -> { Reminders.snooze(context); QuickLog.dismiss(context); return }
            "done" -> { QuickLog.dismiss(context); return }
        }
        QuickLog.refresh(context)
        MainActivity.changed()
    }
}

class QuickWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        manager.updateAppWidget(ids, QuickLog.views(context, R.layout.widget))
        Reminders.schedule(context)
    }
}
