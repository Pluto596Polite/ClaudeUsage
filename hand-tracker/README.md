# Hand tracker

Android app for logging where a right hand hurts, on a 3D model, next to the day's activities.

- **Log**: tap the 3D hand, set level (1 to 5), kind and size. Add timed pain readings, activities, other signs, medicine and notes.
- **Reminders**: any times and weekdays, snooze, skip-if-logged. Log from the notification itself, from an always-there quick log in the drawer, or from the home screen widget.
- **Trends**: average pain on days with and without each activity, same day or next day, plus a heat map on the hand.
- **Export**: PDF, Excel, Markdown, CSV, and a JSON backup that can be restored.

The log stays on the phone. The app has no internet permission and is excluded from cloud backup.

## Layout

- `src/main/assets`: the screens, in plain HTML and JavaScript. No build step. `index.html` also opens in a desktop browser, minus reminders and the widget.
- `src/main/java`: storage, alarms, notifications, widget, and the WebView host. Android framework only.

## Build

    ./gradlew :hand-tracker:assembleDebug
    ./gradlew :hand-tracker:testDebugUnitTest

`gradle.properties` pins a JDK path. Override it with `-Dorg.gradle.java.home=...` if yours differs.

## How trends are judged

"Clear pattern so far" needs at least 5 days with and 5 without the activity, a gap of 0.3 points or more, and a 95% interval (Welch) that excludes zero. It shows a link, not a cause.
