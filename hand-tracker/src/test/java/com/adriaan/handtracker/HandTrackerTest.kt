package com.adriaan.handtracker

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.time.LocalDateTime

@RunWith(RobolectricTestRunner::class)
class HandTrackerTest {
    private val app: Context = RuntimeEnvironment.getApplication()
    private val store = Store(app)
    private val notes = app.getSystemService(NotificationManager::class.java)
    private val noon = LocalDateTime.of(2026, 3, 4, 12, 0) // a Wednesday

    private fun tap(kind: String, value: String) =
        QuickReceiver().onReceive(app, Intent().setData(Uri.fromParts("quick", kind, value)))

    private fun settings(reminders: String, more: String = "") = """{"reminders":[$reminders]$more}"""
    private val always = """{"time":"08:30","days":[0,1,2,3,4,5,6],"on":true}"""

    @Test fun `second tap within two minutes corrects the reading`() {
        store.logPain(5, noon)
        store.logPain(2, noon.plusMinutes(1))
        store.logPain(3, noon.plusMinutes(30))
        val checks = store.day("2026-03-04")!!.getJSONArray("checks").objects()
        assertEquals(listOf(2, 3), checks.map { it.getInt("pain") })
        assertEquals("12:30", checks[1].getString("at"))
    }

    @Test fun `activity toggles but keeps filled-in details`() {
        store.toggleActivity("Typing", noon)
        assertTrue("typing" in store.today(noon).activities)
        store.toggleActivity("typing", noon)
        assertTrue(store.today(noon).activities.isEmpty())
        store.save("2026-03-05", """{"updated":"a","activities":[{"id":"1","name":"Typing","mins":45,"effort":"Medium"}]}""", "")
        store.toggleActivity("Typing", noon.plusDays(1))
        assertTrue("typing" in store.today(noon.plusDays(1)).activities)
    }

    @Test fun `days on the old ten point scale are halved once`() {
        store.save("2026-03-04", """{"updated":"a","checks":[{"id":"1","at":"08:00","pain":7},{"id":"2","at":"09:00","pain":0}],"spots":[{"level":10},{"level":1}]}""", "")
        store.logPain(5, noon)
        val day = store.day("2026-03-04")!!
        assertEquals(listOf(4, 0, 5), day.getJSONArray("checks").objects().map { it.getInt("pain") })
        assertEquals(listOf(5, 1), day.getJSONArray("spots").objects().map { it.getInt("level") })
    }

    @Test fun `stale save is refused and hands back the stored day`() {
        assertEquals("", store.save("2026-03-04", """{"updated":"a"}""", ""))
        store.logPain(3, noon)
        val newer = store.save("2026-03-04", """{"updated":"b"}""", "a")
        assertEquals(3, JSONObject(newer).getJSONArray("checks").getJSONObject(0).getInt("pain"))
        assertEquals("", store.save("2026-03-04", """{"updated":"b"}""", JSONObject(newer).getString("updated")))
    }

    @Test fun `next reminder honours time, weekday and switch`() {
        fun next(r: String) = Reminders.next(JSONObject(settings(r)), noon)
        assertEquals(noon.plusDays(1).withHour(8).withMinute(30), next(always))
        assertEquals(LocalDateTime.of(2026, 3, 8, 9, 0), next("""{"time":"09:00","days":[0],"on":true}"""))
        assertEquals(LocalDateTime.of(2026, 3, 11, 9, 0), next("""{"time":"09:00","days":[3],"on":true}"""))
        assertEquals(LocalDateTime.of(2026, 3, 4, 20, 0), next("""$always,{"time":"20:00","days":[3],"on":true}"""))
        assertNull(next("""{"time":"20:00","days":[3],"on":false}"""))
        assertNull(next("""{"time":"20:00","days":[],"on":true}"""))
    }

    @Test fun `alarm shows the reminder and sets the next one`() {
        store.saveSettings(settings(always))
        AlarmReceiver().onReceive(app, Intent(Reminders.DUE))
        assertNotNull(shadowOf(notes).getNotification(QuickLog.REMINDER))
        val alarms = shadowOf(app.getSystemService(AlarmManager::class.java)).scheduledAlarms
        assertEquals(2, alarms.size) // reminder and midnight
        tap("done", "")
        assertNull(shadowOf(notes).getNotification(QuickLog.REMINDER))
    }

    @Test fun `reminder is skipped after a recent reading`() {
        store.saveSettings(settings(always, ""","skip":60"""))
        tap("pain", "2")
        AlarmReceiver().onReceive(app, Intent(Reminders.DUE))
        assertNull(shadowOf(notes).getNotification(QuickLog.REMINDER))
    }

    @Test fun `snooze clears the reminder and sets an alarm`() {
        QuickLog.remind(app)
        tap("snooze", "")
        assertNull(shadowOf(notes).getNotification(QuickLog.REMINDER))
        assertEquals(1, shadowOf(app.getSystemService(AlarmManager::class.java)).scheduledAlarms.size)
    }

    @Test fun `pinned quick log follows its setting`() {
        store.saveSettings(settings("", ""","pinned":true"""))
        QuickLog.refresh(app)
        assertNotNull(shadowOf(notes).getNotification(QuickLog.PINNED))
        store.saveSettings(settings("", ""","pinned":false"""))
        QuickLog.refresh(app)
        assertNull(shadowOf(notes).getNotification(QuickLog.PINNED))
    }

    @Test fun `chosen quick activities win over most used`() {
        store.toggleActivity("Knitting", noon)
        assertEquals("Knitting", store.quickActivities(6).first())
        store.saveSettings("""{"quick":["Gym"]}""")
        assertEquals(listOf("Gym"), store.quickActivities(6))
    }

    @Test fun `buttons log from both layouts`() {
        for ((layout, h) in listOf(R.layout.widget to 210, R.layout.notification to 256)) {
            val v = draw(layout, h, "light")
            assertTrue(v.findViewById<TextView>(R.id.p5).hasOnClickListeners())
            assertEquals("Typing", v.findViewById<TextView>(R.id.a0).text.toString())
        }
    }

    @Test @Config(qualifiers = "+night") fun `night layouts draw`() {
        draw(R.layout.widget, 210, "night"); draw(R.layout.notification, 256, "night")
    }

    /** Also saves a picture to build/pictures for a look by eye. */
    private fun draw(layout: Int, height: Int, name: String): View {
        RuntimeEnvironment.setFontScale(1.15f)
        tap("pain", "3"); store.save("2000-01-01", "{}", "")
        if ("typing" !in store.today().activities) tap("activity", "Typing")
        val v = QuickLog.views(app, layout).apply(app, FrameLayout(app))
        val dp = if (layout == R.layout.notification) 262 else 340 // a Samsung drawer leaves notifications this little
        val d = app.resources.displayMetrics.density
        v.measure(View.MeasureSpec.makeMeasureSpec((dp * d).toInt(), View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec((height * d).toInt(), if (layout == R.layout.widget) View.MeasureSpec.EXACTLY else View.MeasureSpec.AT_MOST))
        if (layout == R.layout.notification) assertTrue("fits the drawer", v.measuredHeight < 256 * d)
        v.layout(0, 0, v.measuredWidth, v.measuredHeight)
        for (id in intArrayOf(R.id.status, R.id.p0, R.id.a0, R.id.a1, R.id.a5, R.id.open)) {
            val t = v.findViewById<TextView>(id)
            assertEquals("${t.text} is cut off", 0, t.layout.getEllipsisCount(0))
            assertEquals("${t.text} wraps", 1, t.lineCount)
        }
        for ((x, y) in listOf(R.id.a0 to R.id.a1, R.id.a3 to R.id.a5, R.id.p0 to R.id.p5))
            assertEquals("row is level", v.findViewById<View>(x).top, v.findViewById<View>(y).top)
        val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        Canvas(b).apply { drawColor(app.getColor(R.color.ground)); v.draw(this) }
        val out = File("build/pictures").apply { mkdirs() }
        File(out, "${app.resources.getResourceEntryName(layout)}-$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return v
    }
}
