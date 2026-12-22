package com.adriaan.handtracker

import android.content.Context
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import java.util.UUID

/** The log: one small JSON file per day, shared by the app screen, the widget and notifications. */
class Store(context: Context) {
    private val dir = File(context.filesDir, "days").apply { mkdirs() }
    private val settingsFile = AtomicFile(File(context.filesDir, "settings.json"))

    private fun file(date: String): AtomicFile {
        require(DATE.matches(date)) { "bad date" }
        return AtomicFile(File(dir, "$date.json"))
    }

    private fun read(f: AtomicFile): JSONObject? =
        try { JSONObject(String(f.readFully())) } catch (_: Exception) { null }

    /** A day on the 0 to 5 scale. The first version saved 0 to 10, without a scale mark. */
    private fun readDay(date: String): JSONObject? = read(file(date))?.also { day ->
        if (day.optInt("scale") != 5) {
            for ((list, key) in listOf("checks" to "pain", "spots" to "level"))
                for (x in day.optJSONArray(list).objects()) x.put(key, (x.optInt(key).coerceIn(0, 10) + 1) / 2)
            day.put("scale", 5)
        }
    }

    private fun write(f: AtomicFile, json: JSONObject) {
        val out = f.startWrite()
        try {
            out.write(json.toString().toByteArray())
            f.finishWrite(out)
        } catch (e: Exception) {
            f.failWrite(out)
            throw e
        }
    }

    fun day(date: String): JSONObject? = synchronized(LOCK) { readDay(date) }

    fun settings(): JSONObject = synchronized(LOCK) { read(settingsFile) ?: JSONObject() }

    fun saveSettings(json: String) = synchronized(LOCK) { write(settingsFile, JSONObject(json)) }

    private fun dates() = dir.list().orEmpty().map { it.removeSuffix(".json") }.filter(DATE::matches).sorted()

    fun loadAll(): String = synchronized(LOCK) {
        val days = JSONObject()
        for (d in dates()) readDay(d)?.let { days.put(d, it) }
        JSONObject().put("days", days).put("settings", settings()).toString()
    }

    /** Returns "" when saved, or the stored day when something else changed it since [expect]. */
    fun save(date: String, json: String, expect: String): String = synchronized(LOCK) {
        val now = readDay(date)
        if (now != null && now.optString("updated") != expect) return now.toString()
        write(file(date), JSONObject(json))
        ""
    }

    fun remove(date: String) = synchronized(LOCK) { file(date).delete() }

    private fun change(at: LocalDateTime, edit: (JSONObject) -> Unit) = synchronized(LOCK) {
        val date = at.toLocalDate().toString()
        val day = readDay(date) ?: JSONObject().put("date", date).put("scale", 5)
        for (k in listOf("checks", "spots", "activities", "signs")) if (day.optJSONArray(k) == null) day.put(k, JSONArray())
        edit(day)
        day.put("updated", "${System.currentTimeMillis()}-${id()}")
        write(file(date), day)
    }

    /** Logs a timed reading. A second tap within two minutes corrects the first. */
    fun logPain(pain: Int, at: LocalDateTime = LocalDateTime.now()) = change(at) { day ->
        val checks = day.getJSONArray("checks")
        val last = checks.optJSONObject(checks.length() - 1)
        val age = last?.let { minutesSince(it, at) }
        if (last != null && age != null && age in 0..1) last.put("pain", pain)
        else checks.put(JSONObject().put("id", id()).put("at", at.toLocalTime().toString().take(5)).put("pain", pain))
    }

    /** Adds the activity to the day, or takes it off again if no details were filled in. */
    fun toggleActivity(name: String, at: LocalDateTime = LocalDateTime.now()) = change(at) { day ->
        val list = day.getJSONArray("activities")
        val i = (0 until list.length()).firstOrNull { list.getJSONObject(it).optString("name").equals(name, true) }
        if (i == null) {
            list.put(JSONObject().put("id", id()).put("name", name).put("mins", JSONObject.NULL).put("effort", "Medium"))
        } else {
            val a = list.getJSONObject(i)
            if (a.isNull("mins") && a.optString("effort") == "Medium") list.remove(i)
        }
    }

    data class Today(val pain: Int?, val time: String, val activities: Set<String>, val minutesAgo: Long?)

    fun today(now: LocalDateTime = LocalDateTime.now()): Today {
        val day = day(now.toLocalDate().toString()) ?: return Today(null, "", emptySet(), null)
        val last = day.optJSONArray("checks").objects().lastOrNull { it.optString("at").isNotEmpty() }
        return Today(
            last?.optInt("pain"), last?.optString("at").orEmpty(),
            day.optJSONArray("activities").objects().map { it.optString("name").lowercase() }.toSet(),
            last?.let { minutesSince(it, now) },
        )
    }

    /** The names to offer: the user's picks, or else the most used lately, topped up with presets. */
    fun quickActivities(max: Int): List<String> = synchronized(LOCK) {
        val picked = settings().optJSONArray("quick")
        if (picked != null && picked.length() > 0) return (0 until picked.length()).map(picked::getString).take(max)
        val used = LinkedHashMap<String, Pair<String, Int>>()
        for (d in dates().takeLast(30)) for (a in read(file(d))?.optJSONArray("activities").objects()) {
            val n = a.optString("name")
            if (n.isNotBlank()) used.merge(n.lowercase(), n to 1) { x, _ -> n to x.second + 1 }
        }
        val names = used.values.sortedByDescending { it.second }.map { it.first }
        (names + PRESETS.filter { it.lowercase() !in used }).take(max)
    }

    companion object {
        private val LOCK = Any()
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")
        val PRESETS = listOf("Typing", "Phone use", "Lifting", "Driving", "Cooking", "Rested hand")

        private fun id() = UUID.randomUUID().toString().take(8)

        private fun minutesSince(check: JSONObject, now: LocalDateTime): Long? =
            try { ChronoUnit.MINUTES.between(LocalTime.parse(check.optString("at")), now.toLocalTime().truncatedTo(ChronoUnit.MINUTES)) }
            catch (_: Exception) { null }
    }
}

fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull(::optJSONObject)
